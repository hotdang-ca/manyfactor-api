import { Providers } from '../providers';

export class WebhooksService {
    constructor(private readonly providers: Pick<Providers, 'sms' | 'email'>) {}

    public sendSms(destination: string, body: string) {
        return this.providers.sms('+1' + destination, `ManyFactor.io redirected your Message:\n\n${body}`);
    }

    public sendEmail(from: string, destination: string, body: string) {
        return this.providers.email(destination, `ManyFactor.io redirected a message from ${from}`, body);
    }
}
