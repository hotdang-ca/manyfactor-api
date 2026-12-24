import { AppConfig } from '../providers';
import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'

import { RedirectsService } from '../services/RedirectsService';
import { WebhooksService } from "../services/WebhooksService";
import { InMemoryStoreService } from "../services/InMemoryStoreService";
import { NotificationService } from '../services/NotificationService';

import { DestinationType } from "../enums/DestinationType";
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
        private readonly config: AppConfig,
     ) {
        this.redirectsService = redirectsService;
        this.webhooksService = webhooksService;
        this.inMemoryStoreService = inMemoryStoreService;
        this.notificationService = notificationService;
    }

    public async list(req: Request, res: Response) {
        const redirects = await this.redirectsService.getByUserId(res.locals.jwt.sub);
        return res.json(Object.fromEntries(redirects.map(({ id }) => [id, this.inMemoryStoreService.getMemory(id)])));
    }

    public async getById(req: Request, res: Response) {
        const redirects = await this.redirectsService.getByUserId(res.locals.jwt.sub);
        if (!redirects.some(r => r.id === req.params.id)) return res.sendStatus(404);
        return res.json(this.inMemoryStoreService.getMemory(req.params.id));
    }

    public async deleteById(req: Request, res: Response) {
        const redirects = await this.redirectsService.getByUserId(res.locals.jwt.sub);
        const deleted = redirects.some(r => this.inMemoryStoreService.deleteMemory(r.id, req.params.id));
        return res.sendStatus(deleted ? 204 : 404);
    }

    public async incomingEmail(req: Request, res: Response) {
        const smtpPayload: SmtpPayload = req.body;
        const { to, from } = smtpPayload;

        try {
            const regex = /([a-zA-Z0-9+._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/;

            const sanitizedToAddress = regex.exec(to)[0];
            if (!sanitizedToAddress) {
                return res.status(500).json({ error: 'Doesn\'t appear to be an email.' })
            }

            const redirect = await this.redirectsService.getByIncomingEmail(sanitizedToAddress);
            const order = this.config.orderRecipients.some(address => to.includes(address))
                || this.config.orderSenders.some(address => from.includes(address));
            await this.handleRedirect(redirect, smtpPayload, order);
            return res.status(200).json({status: 'ok'});
        } catch (e) {
            return res.status(500).send('Email redirect failed');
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
            return res.status(500).json({ error: 'SMS redirect failed' });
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
            return this.sendEmptyTwilioResponse(res);
        }
    }

    private cleanSms(incomingSms: string): string {
        const justTheNumbers = incomingSms.replace(/\D/g, '');
        const last10Digits = justTheNumbers.replace(/.*(?=[0-9]{10})/, '');
        return last10Digits;
    }

    private sendEmptyTwilioResponse(res: Response): void {
        res.end('<?xml version="1.0" encoding="UTF-8"?><Response/>');
    }

    private async handleRedirect(redirect: Redirect, payload: TwilioPayload | SharedSmsPayload | SmtpPayload, order = false): Promise<void> {
        const { id, destination, destinationType } = redirect;

        const from = 'From' in payload ? payload.From : payload.from;
        const body = 'Body' in payload ? payload.Body : payload.body;

        this.inMemoryStoreService.storeMemory(id, { from, body });
        
        if (destinationType === DestinationType.EMAIL) {
            await this.webhooksService.sendEmail(from, destination, body);
        } else if (destinationType === DestinationType.SMS) {
            await this.webhooksService.sendSms(destination, body);
        } else if (destinationType === DestinationType.DEVICE) {
            const text = order ? 'You just received an order!' : body;
            await this.notificationService.sendMessage(redirect.user.id, destination, new FirebaseMessage(text, 'Manyfactor.io redirect'));
        } else if (destinationType === DestinationType.KEEP) {
            // do nothing, we'll just keep it on the server
        } else {
            throw new Error(`Unhandled type: ${destinationType}`);                
        }
    }
}