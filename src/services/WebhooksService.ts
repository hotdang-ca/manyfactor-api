import * as Mailgun from 'mailgun-js';
import { MailgunService } from './MailgunService';

/**
 * I should do some non-controller things, really.
 */
export class WebhooksService {
    private readonly mailgunService: MailgunService;
    private readonly twilioClient: any;

    constructor() {    
        this.mailgunService = MailgunService.getInstance();

        this.twilioClient = require('twilio')('***REMOVED***', '***REMOVED***', { 
            lazyLoading: true 
        });

        console.log('Webhooks Service created.');
    }

    public sendSms(destination: string, body: String, callback: (response: any) => void) {
        // TODO: some magic parsing of content
        this.twilioClient.messages
            .create({
                body: `ManyFactor.io redirected your Message:\n\n${body}`,
                from: '+13069922727',
                to: `+1${destination}`,
            })
            .then((messageResponse: any) => {
                callback(messageResponse);
            })
            .catch((error: any) => {
                console.error('Error sending sms: ', error);
                throw new Error(error.message);
            });
    }

    public sendEmail(from: string, destination: string, body: string, callback: (response: any) => void) {
        // send out as email
        this.mailgunService.sendEmail(
            destination,
            `ManyFactor.io redirected a message from ${from}`,
            body,
            null,
            null,
            null,
            (_: Mailgun.Error, body: Mailgun.messages.SendResponse) => {
                // TODO: maybe log the message?
                // TODO: maybe check for errors?
                // tell twilio we're all good
                callback(body);
            }
        );
    }
}