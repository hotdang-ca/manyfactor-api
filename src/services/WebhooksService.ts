import { Providers } from '../providers';

export class WebhooksService {
    constructor(private readonly providers: Pick<Providers, 'sms' | 'email'>) {}

    public sendSms(destination: string, body: String, callback: (response: unknown) => void) {
        return this.providers.sms('+1' + destination, `ManyFactor.io redirected your Message:\n\n${body}`)
            .then(callback, () => callback('Error sending SMS'));
    }

    public sendEmail(from: string, destination: string, body: string, callback: (response: unknown) => void) {
        return this.providers.email(destination, `ManyFactor.io redirected a message from ${from}`, body)
            .then(callback, () => callback('Error sending email'));
    }
}
