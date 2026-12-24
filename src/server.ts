import { once } from 'node:events';
import { loadConfig } from './config';
import { database } from './database';
import { liveProviders } from './live-providers';
import { createApp } from './router';

async function start() {
    const env = loadConfig(process.env);
    const providers = liveProviders(env);
    const db = await database(env.DATABASE_URL).initialize();
    try {
        const app = createApp(db.manager, {
            payloadTtlMs: env.PAYLOAD_TTL_MS,
            jwtSecret: env.JWT_SECRET,
            hotpSecret: env.HOTP_SECRET,
            rpId: env.RP_ID,
            orderRecipients: env.ORDER_RECIPIENTS,
            orderSenders: env.ORDER_SENDERS,
        }, providers);
        const server = app.listen(env.PORT);
        await once(server, 'listening');
        console.log('Manyfactor API listening on port ' + env.PORT);
        const stop = () => server.close(() => void db.destroy());
        process.once('SIGTERM', stop);
        process.once('SIGINT', stop);
    } catch (error) {
        await db.destroy();
        throw error;
    }
}

start().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
