import * as Mailgun from 'mailgun-js';

/**
 * I should do some non-controller things, really.
 */
export class WebhooksService {
    private readonly mailgunApi: Mailgun.Mailgun;

    constructor() {    
        this.mailgunApi = new Mailgun({
            apiKey: 'key-0c2e916be6b9ff6d2bc9edc4ae854236',
            domain: 'mg.hotdang.ca',
        });
        
        console.log('Webhooks Service created.');
    }

    public sendEmail(destination: string, body: string, callback: () => void) {
        // send out as email
        const data = {
            from: 'Manyfactor.io <manyfactor@mg.hotdang.ca>',
            to: destination,
            subject: 'ManyFactor.io redirected your SMS',
            text: body,
        };

        const self = this;
        this.mailgunApi.messages().send(data, function (error: Mailgun.Error, body: Mailgun.messages.SendResponse) {
            // TODO: maybe log the message?
            // TODO: maybe check for errors?
            // tell twilio we're all good
            callback();
        });
    }
}