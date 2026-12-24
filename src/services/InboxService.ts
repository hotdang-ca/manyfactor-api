import { randomUUID } from 'node:crypto';
import { EntityManager, In } from 'typeorm';
import { Redirect } from '../entity/Redirect';
import { TwoFactorRequest } from '../entity/TwoFactorRequest';
import { EphemeralPayloadStore } from './InMemoryStoreService';

export class InboxService {
    constructor(
        private readonly db: EntityManager,
        private readonly payloads: EphemeralPayloadStore,
        private readonly now: () => number,
        private readonly ttlMs = 600_000,
    ) {}

    async receive(redirect: Redirect, sender: string, body: string, forward?: () => Promise<void>) {
        const id = randomUUID();
        const time = this.now();
        if (forward) await forward();
        else this.payloads.put(id, body, this.ttlMs);
        try {
            await this.db.insert(TwoFactorRequest, {
                id, redirectId: redirect.id, sourceType: redirect.sourceType, sender,
                receivedAt: new Date(time), expiresAt: new Date(time + this.ttlMs), status: forward ? 'delivered' : 'held',
            });
        } catch (error) {
            this.payloads.delete(id);
            throw error;
        }
    }

    async list(ids: string[]) {
        const inbox: Record<string, { id: string; from: string }[]> = {};
        for (const id of ids) inbox[id] = [];
        const rows = await this.db.find(TwoFactorRequest, {
            where: { redirectId: In(ids), status: 'held' }, order: { receivedAt: 'ASC' },
        });
        const missing = [];
        for (const { id, sender, redirectId } of rows) {
            if (this.payloads.get(id) === undefined) missing.push(id);
            else inbox[redirectId].push({ id, from: sender });
        }
        if (missing.length) await this.db.update(TwoFactorRequest, { id: In(missing), status: 'held' }, { status: 'expired' });
        return inbox;
    }

    consume(redirectId: string) {
        return this.db.transaction(async db => {
            const rows = await db.find(TwoFactorRequest, {
                where: { redirectId, status: 'held' }, order: { receivedAt: 'ASC', id: 'ASC' },
                lock: { mode: 'pessimistic_write' },
            });
            const messages = [];
            for (const { id, sender } of rows) {
                const body = this.payloads.consume(id);
                const status = body === undefined ? 'expired' : 'delivered';
                await db.update(TwoFactorRequest, id, { status });
                if (body !== undefined) messages.push({ id, from: sender, body });
            }
            return messages;
        });
    }

    async delete(ids: string[], id: string) {
        if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return false;
        const result = await this.db.update(TwoFactorRequest,
            { id, redirectId: In(ids), status: 'held' }, { status: 'expired' });
        if (!result.affected) return false;
        return this.payloads.consume(id) !== undefined;
    }
}
