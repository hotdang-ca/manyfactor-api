import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'

import { UsersService } from '../services/UsersService';
import { RedirectsService } from '../services/RedirectsService';
import { ChallengeType } from "../enums/ChallengeType";
import { WebhooksService } from "../services/WebhooksService";
import { InMemoryStoreService } from "../services/InMemoryStoreService";
import { EntityRepository } from "typeorm";
import twilio = require("twilio");
import { DestinationType } from "../enums/DestinationType";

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
    private readonly inMemoryStoreService: InMemoryStoreService;
    
    constructor(webhooksService: WebhooksService, usersService: UsersService, redirectsService: RedirectsService, inMemoryStoreService: InMemoryStoreService) {
        this.usersService = usersService;
        this.redirectsService = redirectsService;
        this.webhooksService = webhooksService;
        this.inMemoryStoreService = inMemoryStoreService;
    }

    public async list(req: Request, res: Response) {
        return res.status(200).json(this.inMemoryStoreService.getAllMemories());
    }

    public async getById(req: Request, res: Response) {
        return res.status(200).json(this.inMemoryStoreService.getMemory(req.params.id));
    }

    public async deleteById(req: Request, res: Response) {
        return res.status(204).json(this.inMemoryStoreService.deleteMemory(req.params.id));
    }

    public async incomingEmail(req: Request, res: Response) {
        const smtpPayload: SmtpPayload = req.body;
        const { to, from, body } = smtpPayload;

        try {
            const regex = /([a-zA-Z0-9+._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/;

            const sanitizedToAddress = regex.exec(to)[0];
            if (!sanitizedToAddress) {
                return res.status(500).json({ error: 'Doesn\'t appear to be an email.' })
            }

            const redirect = await this.redirectsService.getByIncomingEmail(sanitizedToAddress);
            const { id, destination, destinationType } = redirect;
            
            this.inMemoryStoreService.storeMemory(id, { from, body });

            switch (destinationType) {
                case DestinationType.EMAIL:
                    this.webhooksService.sendEmail(from, destination, body, (response: any) => {
                        console.log('response', response);
                    });
                    break;
                case DestinationType.SMS: 
                    this.webhooksService.sendSms(destination, body, (response: any) => {
                        console.log('response', response);
                    });
                    break;
                case DestinationType.KEEP:
                    // We are just going to store it in memory (see this.inMemoryStoreService)
                    break;
                default:
                    return res.status(500).json({ error: `Unhandled type: ${destinationType}` })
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

        if (!twilioPayload.To || !twilioPayload.From || !twilioPayload.Body) {
            return res.status(500).json({ error: `Doesn\'t appear to be a Twilio message`});
        }

        
        const source = this.cleanSms(twilioPayload.To);

        if (!source) {
            return res.status(500).json({ error: 'Issue parsing which Twilio Number was used.'});
        }

        const from = twilioPayload.From;
        const body = twilioPayload.Body;
        
        try {
            const redirect = await this.redirectsService.getByIncomingSms(source);

            const { id, destination, destinationType } = redirect;
            this.inMemoryStoreService.storeMemory(id, { from, body });
            
            if (destinationType === DestinationType.EMAIL) {
                this.webhooksService.sendEmail(from, destination, body, (response: any) => {
                    this.sendEmptyTwilioResponse(res);
                });
            } else if (destinationType === DestinationType.SMS) {
                this.webhooksService.sendSms(destination, body, (response: any) => {
                    this.sendEmptyTwilioResponse(res);
                });
            } else if (destinationType === DestinationType.DEVICE) {
                // send out as device notification
            } else if (destinationType === DestinationType.KEEP) {
                // do nothing, we'll just keep it on the server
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