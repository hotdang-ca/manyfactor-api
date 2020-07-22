import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'

import { UsersService } from '../services/UsersService';
import { RedirectsService } from '../services/RedirectsService';
import { ChallengeType } from "../enums/ChallengeType";
import { WebhooksService } from "../services/WebhooksService";

interface TwilioPayload {
    To: string;
    Body: string;
    From: string;
}

interface SmtpPayload {
    to: string;
    from: string;
    body: string;
}

@boundClass
export class WebhooksController {
    private readonly webhooksService: WebhooksService;
    private readonly usersService: UsersService;
    private readonly redirectsService: RedirectsService;
    private readonly twilioClient: any;
    
    constructor(webhooksService: WebhooksService, usersService: UsersService, redirectsService: RedirectsService) {
        this.usersService = usersService;
        this.redirectsService = redirectsService;
        this.webhooksService = webhooksService;

        this.twilioClient = require('twilio')('AC9af1a1d1e6cf90412707a5847ff031f1', 'bdc9dd0c55314f2a53fb83e568ac06a5', { 
            lazyLoading: true 
        });
    }

    public async incomingEmail(req: Request, res: Response) {
        const smtpPayload: SmtpPayload = req.body;
        const { to, from, body } = smtpPayload;

        console.log(to);
        console.log(from);
        console.log(body);
        
        try {
            const regex = /([a-zA-Z0-9+._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/;

            const sanitizedToAddress = regex.exec(to)[0];
            
            const redirect = await this.redirectsService.getByIncomingEmail(sanitizedToAddress);
            const { destination, destinationType } = redirect;

            switch (destinationType) {
                case ChallengeType.EMAIL:
                    this.webhooksService.sendEmail(from, destination, body, (response: any) => {
                        console.log('response', response);
                    });
                    break;
                case ChallengeType.SMS: 
                    this.webhooksService.sendSms(destination, body, (response: any) => {
                        console.log('response', response);
                    });
                    break;
                default:
                    throw new Error(`Unhandled type: ${destinationType}`);
            }

            return res.status(200).json({status: 'ok'});
        } catch (e) {
            console.log('ERROR: ', e);
            return res.status(500).send(e.message);
        }
    }

    // TODO: define a twilioPayload
    public async incomingSms(req: Request, res: Response) {
        const twilioPayload: TwilioPayload = req.body;
        const source = this.cleanSms(twilioPayload.To);
        const from = twilioPayload.From;
        const body = twilioPayload.Body;
        
        try {
            const redirect = await this.redirectsService.getByIncomingSms(source);
            const { destination, destinationType } = redirect;

            if (destinationType === ChallengeType.EMAIL) {
                this.webhooksService.sendEmail(from, destination, body, (response: any) => {
                    console.log('response', response);
                    this.sendEmptyTwilioResponse(res);
                });
            } else if (destinationType === ChallengeType.SMS) {
                this.webhooksService.sendSms(source, body, (response: any) => {
                    console.log('response', response);
                    this.sendEmptyTwilioResponse(res);
                });
            } else if (destinationType === ChallengeType.NOTIFICATION) {
                // send out as device notification
            } else {
                throw new Error(`Unhandled type: ${destinationType}`);                
            }
        } catch (e) {
            console.log('ERROR: ', e);
            return this.sendEmptyTwilioResponse(res);
        }
    }

    private cleanSms(incomingSms: string): string {
        const numberWithoutDashes = incomingSms.replace(/\-/g, '');
        const last10Digits = numberWithoutDashes.replace(/.*(?=[0-9]{10})/, '');
        return last10Digits;
    }

    private sendEmptyTwilioResponse(res: Response): void {
        const MessagingResponse = require('twilio').twiml.MessagingResponse;
        const webhookResponse = new MessagingResponse(); // an empty resposne
        res.end(webhookResponse.toString());
    }
}