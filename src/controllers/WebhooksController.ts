import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import * as Mailgun from 'mailgun-js';

import { UsersService } from '../services/UsersService';
import { RedirectsService } from '../services/RedirectsService';
import { ChallengeType } from "../enums/ChallengeType";
import { WebhooksService } from "../services/WebhooksService";

interface TwilioPayload {
    To: string;
    Body: string;
    From: string;
}

@boundClass
export class WebhooksController {
    private readonly webhooksService: WebhooksService;
    private readonly usersService: UsersService;
    private readonly redirectsService: RedirectsService;
    private readonly mailgunApi: Mailgun.Mailgun;
    private readonly twilioClient: any;
    
    constructor(webhooksService: WebhooksService, usersService: UsersService, redirectsService: RedirectsService) {
        this.usersService = usersService;
        this.redirectsService = redirectsService;
        this.webhooksService = webhooksService;

        this.mailgunApi = new Mailgun({
            apiKey: 'key-0c2e916be6b9ff6d2bc9edc4ae854236',
            domain: 'mg.hotdang.ca',
        });

        this.twilioClient = require('twilio')('AC9af1a1d1e6cf90412707a5847ff031f1', 'bdc9dd0c55314f2a53fb83e568ac06a5', { 
            lazyLoading: true 
        });
    }

    // TODO: define a twilioPayload
    public async incomingSms(req: Request, res: Response) {
        const twilioPayload: TwilioPayload = req.body;
        const source = this.cleanSms(twilioPayload.To);
        const body = twilioPayload.Body;
        
        // do we have this number? return the redirect for this number
        try {
            const redirect = await this.redirectsService.getByIncomingSms(source);
            const { destination, destinationType } = redirect;
    
            if (destinationType === ChallengeType.EMAIL) {
                // send out as email
                const data = {
                    from: 'Manyfactor.io <manyfactor@mg.hotdang.ca>',
                    to: destination,
                    subject: 'ManyFactor.io redirected your SMS Authentication',
                    text: body,
                  };
    
                const self = this;
                this.mailgunApi.messages().send(data, function (error: Mailgun.Error, body: Mailgun.messages.SendResponse) {
                    // TODO: maybe log the message?
                    // TODO: maybe check for errors?
    
                    // tell twilio we're all good
                    return self.sendTwilioResponse(res);
                });
            } else if (destinationType === ChallengeType.SMS) {
                // send out as sms
            } else if (destinationType === ChallengeType.NOTIFICATION) {
                // send out as device notification
            } else {
                throw new Error(`Unhandled type: ${destinationType}`);                
            }
        } catch (e) {
            console.log('ERROR: ', e);
            return this.sendTwilioResponse(res);
        }
    }

    private cleanSms(incomingSms: string): string {
        // input: +1-306-580-9501
        // output: 3065809501
        
        const numberWithoutDashes = incomingSms.replace(/\-/g, '');
        const last10Digits = numberWithoutDashes.replace(/.*(?=[0-9]{10})/, '');
        return last10Digits;
    }

    private sendTwilioResponse(res: Response): void {
        const MessagingResponse = require('twilio').twiml.MessagingResponse;
        const webhookResponse = new MessagingResponse(); // an empty resposne
        res.end(webhookResponse.toString());
    }
}