import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'

import { UsersService } from '../services/UsersService';
import { RedirectsService } from '../services/RedirectsService';
import { WebhooksService } from "../services/WebhooksService";
import { InMemoryStoreService } from "../services/InMemoryStoreService";
import { NotificationService } from '../services/NotificationService';

import { DestinationType } from "../enums/DestinationType";
import { SharedProviderService } from "../services/SharedProviderService";
import { Redirect } from "../entity/Redirect";
import { FirebaseMessage } from "../models/FirebaseMessage";

interface TwilioPayload {
    To: string;
    Body: string;
    From: string;
}

interface SharedSmsPayload {
    to: string;
    from: string;
    body: string;
    // TODO: some sort of digital signature to verify it is from the app
}

interface SmtpPayload {
    to: string;
    from: string;
    body: string;
}

@boundClass
export class WebhooksController {
    private readonly webhooksService: WebhooksService;
    private readonly redirectsService: RedirectsService;
    private readonly inMemoryStoreService: InMemoryStoreService;
    private readonly notificationService: NotificationService;

    constructor(
        webhooksService: WebhooksService,
        redirectsService: RedirectsService,
        inMemoryStoreService: InMemoryStoreService,
        notificationService: NotificationService,
     ) {
        this.redirectsService = redirectsService;
        this.webhooksService = webhooksService;
        this.inMemoryStoreService = inMemoryStoreService;
        this.notificationService = notificationService;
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
                case DestinationType.DEVICE:
                    // TODO: should we actually pass this to handleredirect?
                    if (to.includes('living-shoot-valley@manyfactor.io') 
                        || to.includes('james+stonesthrow@hotdang.ca') 
                        || from.includes('living-shoot-valley@manyfactor.io')
                    ) { // TODO: maybe check against an array
                        this.notificationService.sendMessage(
                            destination,
                            new FirebaseMessage('You just received an order!', 'Manyfactor.io redirect'), (response: any) => {
                                console.log('Sent a Stone\'s Throw Notification', response);
                                return;
                            }, // TODO: put reference to the perferred notification sound here.
                        );
                    } else {
                        this.notificationService.sendMessage(
                            destination,
                            new FirebaseMessage(body, 'Manyfactor.io redirect'), (response: any) => {
                                console.log('response', response);
                                return;
                            }, // TODO: put reference to the perferred notification sound here.
                        );
                    }
                    break
                default:
                    return res.status(500).json({ error: `Unhandled type: ${destinationType}` })
            }

            return res.status(200).json({status: 'ok'});
        } catch (e) {
            console.log('ERROR: ', e);
            return res.status(500).send(e.message);
        }
    }

    public async incomingSharedSms(req: Request, res: Response) {
        const sharedSmsPayload: SharedSmsPayload = req.body;
        if (!sharedSmsPayload.to || !sharedSmsPayload.from || !sharedSmsPayload.body) {
            return res.status(400).json({ error: `Malformed request.`});
        }

        const sharedNumber = this.cleanSms(sharedSmsPayload.to);
        if (!sharedNumber) {
            return res.status(404).json({ error: 'We don\'t host that number here.'});
        }

        const { from } = sharedSmsPayload;
        const source = this.cleanSms(from);

        try {
            const redirect = await this.redirectsService.getSharedByIncomingSms(sharedNumber, source);
            await this.handleRedirect(redirect, sharedSmsPayload);
            return res.status(200).json({ status: 'success' });
        } catch (e) {
            console.log(e);
            return res.status(500).json({ error: `Error: ${e.message}`});
        }
    }

    public async incomingSms(req: Request, res: Response) {
        const twilioPayload: TwilioPayload = req.body;

        if (!twilioPayload.To || !twilioPayload.From || !twilioPayload.Body) {
            return res.status(500).json({ error: `Doesn\'t appear to be a Twilio message`});
        }

        const source = this.cleanSms(twilioPayload.To);

        if (!source) {
            return res.status(500).json({ error: 'Issue parsing which Twilio Number was used.'});
        }

        try {
            const redirect = await this.redirectsService.getByIncomingSms(source);
            await this.handleRedirect(redirect, twilioPayload);
            this.sendEmptyTwilioResponse(res);
        } catch (e) {
            console.log('ERROR: ', e);
            return this.sendEmptyTwilioResponse(res);
        }
    }

    private cleanSms(incomingSms: string): string {
        const justTheNumbers = incomingSms.replace(/\D/g, '');
        const last10Digits = justTheNumbers.replace(/.*(?=[0-9]{10})/, '');
        return last10Digits;
    }

    private sendEmptyTwilioResponse(res: Response): void {
        const MessagingResponse = require('twilio').twiml.MessagingResponse;
        const webhookResponse = new MessagingResponse(); // an empty resposne
        res.end(webhookResponse.toString());
    }

    private async handleRedirect(redirect: Redirect, payload: TwilioPayload | SharedSmsPayload): Promise<void> {
        const { id, destination, destinationType } = redirect;

        const from = (payload as TwilioPayload).From || (payload as SharedSmsPayload).from;
        const body = (payload as TwilioPayload).Body || (payload as SharedSmsPayload).body;

        this.inMemoryStoreService.storeMemory(id, { from, body });
        
        if (destinationType === DestinationType.EMAIL) {
            this.webhooksService.sendEmail(from, destination, body, (response: any) => {
                return;
            });
        } else if (destinationType === DestinationType.SMS) {
            this.webhooksService.sendSms(destination, body, (response: any) => {
                return;
            });
        } else if (destinationType === DestinationType.DEVICE) {
            // send out as device notification
            this.notificationService.sendMessage(destination, new FirebaseMessage(body, 'Manyfactor.io redirect'), (response: any) => {
                console.log('response', response);
                return;
            });
        } else if (destinationType === DestinationType.KEEP) {
            // do nothing, we'll just keep it on the server
        } else {
            throw new Error(`Unhandled type: ${destinationType}`);                
        }
    }
}