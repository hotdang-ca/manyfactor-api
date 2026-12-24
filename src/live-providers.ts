import { cert, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import twilio from 'twilio';
import Yub from 'yub';
import { Environment } from './config';
import { Providers } from './providers';

export function liveProviders(env: Environment): Providers {
    const phone = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);
    const account = env.FIREBASE_SERVICE_ACCOUNT;
    const firebase = initializeApp({ credential: cert({
        projectId: account.project_id,
        clientEmail: account.client_email,
        privateKey: account.private_key,
    }) });
    const yubico = new Yub(env.YUBICO_CLIENT_ID, env.YUBICO_SECRET);
    return {
        async sms(to, body) {
            await phone.messages.create({ from: env.TWILIO_FROM, to, body });
        },
        available: options => phone.availablePhoneNumbers('CA').local.list({
            ...options, smsEnabled: true, excludeAllAddressRequired: true,
        }),
        purchase: phoneNumber => phone.incomingPhoneNumbers.create({ phoneNumber, smsUrl: env.TWILIO_SMS_URL }),
        release: sid => phone.incomingPhoneNumbers(sid).remove(),
        push: message => getMessaging(firebase).send(message),
        async email(to, subject, text) {
            const response = await fetch('https://api.mailgun.net/v3/' + env.MAILGUN_DOMAIN + '/messages', {
                method: 'POST',
                headers: { Authorization: 'Basic ' + Buffer.from('api:' + env.MAILGUN_API_KEY).toString('base64') },
                body: new URLSearchParams({ from: env.MAILGUN_FROM, to, subject, text }),
                signal: AbortSignal.timeout(15000),
            });
            if (!response.ok) throw new Error('Mailgun delivery failed');
            return response.json();
        },
        verifyOtp: otp => new Promise<string>((resolve, reject) => {
            yubico.verify(otp, (error: Error, result: { valid: boolean; identity: string }) => {
                if (error || !result?.valid || !result.identity) return reject(new Error('Yubico verification failed'));
                resolve(result.identity);
            });
        }),
    };
}
