import * as Mailgun from 'mailgun-js';

let instance: MailgunService;

export class MailgunService {
    private readonly mailgunApi: Mailgun.Mailgun;

    public static getInstance(): MailgunService {
        if (!instance) {
            const newInstance = new MailgunService();
        }

        return instance;
    }

    constructor() {
        if (instance) {
            throw new Error('Already an instance of MailgunService. Use getInstance() instead.');
        }

        instance = this;
        this.mailgunApi = new Mailgun({
            apiKey: '***REMOVED***',
            domain: 'mg.manyfactor.io',
        });

        console.log('A new Mailgun service was created.');
    }
    
    public sendEmail(
        to: string,
        subject: string,
        text: string | null,
        html: string | null,
        template: string | null,
        templatePayload: any | null,
        cb: (error: Mailgun.Error, body: Mailgun.messages.SendResponse) => void): void 
    {
        const plainEmailData: Mailgun.messages.SendData = {
            from: 'Manyfactor.io <manyfactor@mg.manyfactor.io>',
            to,
            subject,
        };

        if (text) {
            plainEmailData.text = text;
        }

        if (html) {
            plainEmailData.html = html;
        }

        if (template && templatePayload) {
            let variables:any = {};

            for (const element in templatePayload) {
                const key = `v:${element}`;
                const value = templatePayload[element];
                variables[key] = value;
            }

            const templateEmailData: Mailgun.messages.SendTemplateData = {
                ...plainEmailData,
                ...variables,
                template,
            }

            console.log(templateEmailData);

            this.mailgunApi.messages().send(templateEmailData, cb);
            return;
        }

        this.mailgunApi.messages().send(plainEmailData, cb);
    }
}

