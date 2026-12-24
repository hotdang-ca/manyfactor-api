import { createPrivateKey } from 'node:crypto';
import { z } from 'zod';

const required = z.string().trim().min(1);
const postgres = z.url({ protocol: /^postgres(ql)?$/ }).refine(value => {
    const url = URL.parse(value);
    return !!url?.hostname && url.pathname.length > 1;
});
const addresses = z.string().optional().transform(value =>
    value ? value.split(',').map(item => item.trim()) : []).pipe(z.array(z.email()));
const firebase = required.transform((value, ctx) => {
    try {
        return JSON.parse(value);
    } catch {
        ctx.addIssue({ code: 'custom', message: 'Expected JSON' });
        return z.NEVER;
    }
}).pipe(z.object({
    project_id: required,
    client_email: z.email(),
    private_key: required.refine(value => {
        try { return createPrivateKey(value).asymmetricKeyType === 'rsa'; }
        catch { return false; }
    }),
}));

const environment = z.object({
    DATABASE_URL: postgres,
    PAYLOAD_TTL_MS: z.coerce.number().int().positive().max(2147483647).optional(),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    JWT_SECRET: required.min(32),
    HOTP_SECRET: required.min(20),
    RP_ID: z.hostname(),
    TWILIO_ACCOUNT_SID: z.string().regex(/^AC[0-9a-f]{32}$/i),
    TWILIO_AUTH_TOKEN: required,
    TWILIO_FROM: z.e164(),
    TWILIO_SMS_URL: z.httpUrl(),
    MAILGUN_API_KEY: required,
    MAILGUN_DOMAIN: z.hostname(),
    MAILGUN_FROM: z.email(),
    FIREBASE_SERVICE_ACCOUNT: firebase,
    YUBICO_CLIENT_ID: z.string().regex(/^\d+$/),
    YUBICO_SECRET: z.base64().min(1),
    ORDER_RECIPIENTS: addresses,
    ORDER_SENDERS: addresses,
});

export type Environment = z.infer<typeof environment>;

export function loadConfig(env: NodeJS.ProcessEnv): Environment {
    const result = environment.safeParse(env);
    if (!result.success) {
        const keys = result.error.issues.map(issue => issue.path.join('.'));
        throw new Error('Missing or invalid environment settings: ' + keys.join(', '));
    }
    return result.data;
}

export function migrationUrl(env: NodeJS.ProcessEnv) {
    const result = postgres.safeParse(env.DATABASE_URL);
    if (!result.success) throw new Error('Missing or invalid DATABASE_URL');
    return result.data;
}
