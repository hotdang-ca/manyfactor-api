import type { Message } from 'firebase-admin/messaging';

export interface Providers {
    sms(to: string, body: string): Promise<void>;
    email(to: string, subject: string, text: string): Promise<unknown>;
    push(message: Message): Promise<string>;
    verifyOtp(otp: string): Promise<string>;
    available(options: Record<string, unknown>): Promise<{ phoneNumber: string }[]>;
    purchase(phoneNumber: string): Promise<{ sid: string; phoneNumber: string }>;
    release(sid: string): Promise<boolean>;
}

export interface AppConfig {
    payloadTtlMs?: number;
    jwtSecret: string;
    hotpSecret: string;
    rpId: string;
    orderRecipients: string[];
    orderSenders: string[];
}
