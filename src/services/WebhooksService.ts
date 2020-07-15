import * as Mailgun from 'mailgun-js';

/**
 * I should do some non-controller things, really.
 */
export class WebhooksService {
    private readonly mailgunApi: Mailgun.Mailgun;
    private readonly twilioClient: any;

    constructor() {    
        this.mailgunApi = new Mailgun({
            apiKey: 'key-0c2e916be6b9ff6d2bc9edc4ae854236',
            domain: 'mg.hotdang.ca',
        });
        
        this.twilioClient = require('twilio')('AC9af1a1d1e6cf90412707a5847ff031f1', 'bdc9dd0c55314f2a53fb83e568ac06a5', { 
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
        const data = {
            from: 'Manyfactor.io <manyfactor@mg.hotdang.ca>',
            to: destination,
            subject: `ManyFactor.io redirected a message from ${from}`,
            text: body,
        };

        const self = this;
        this.mailgunApi.messages().send(data, function (error: Mailgun.Error, body: Mailgun.messages.SendResponse) {
            // TODO: maybe log the message?
            // TODO: maybe check for errors?
            // tell twilio we're all good
            callback(body);
        });
    }
}