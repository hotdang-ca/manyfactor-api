import { randomUUID } from 'node:crypto';
import { EntityManager, In } from 'typeorm';
import { Redirect } from '../entity/Redirect';
import { TwoFactorRequest } from '../entity/TwoFactorRequest';
import { EphemeralPayloadStore } from './InMemoryStoreService';

export interface IncomingMessage {
    redirect: Redirect;
    sender: string;
    body: string;
}

export class InboxService {
    constructor(
        private readonly db: EntityManager,
        private readonly payloads: EphemeralPayloadStore,
        private readonly now: () => number,
        private readonly ttlMs = 600_000,
    ) {}

    async receive({ redirect, sender, body }: IncomingMessage, forward?: () => Promise<void>) {
        const id = randomUUID();
        const time = this.now();
        if (!forward) this.payloads.put(id, body, this.ttlMs, time);
        try {
            await this.db.insert(TwoFactorRequest, {
                id, redirectId: redirect.id, sourceType: redirect.sourceType, sender,
                receivedAt: new Date(time), expiresAt: new Date(time + this.ttlMs), status: 'held',
            });
        } catch (error) {
            this.payloads.delete(id);
            throw error;
        }
        if (forward) {
            try {
                await forward();
            } catch (error) {
                await this.db.update(TwoFactorRequest, id, { status: 'expired' });
                throw error;
            }
            await this.db.update(TwoFactorRequest, id, { status: 'delivered' });
        }
    }

    private async available(db: EntityManager, rows: TwoFactorRequest[]) {
        const missing = [];
        const available = [];
        for (const row of rows) {
            if (this.payloads.has(row.id)) available.push(row);
            else missing.push(row.id);
        }
        if (missing.length) await db.update(TwoFactorRequest, { id: In(missing), status: 'held' }, { status: 'expired' });
        return available;
    }

    async list(redirects: Redirect[]) {
        const names = new Map(redirects.map(r => [r.id, r.name]));
        const ids = [...names.keys()];
        const inbox: Record<string, { id: string; from: string; name: string }[]> = {};
        for (const id of ids) inbox[id] = [];
        const rows = await this.db.find(TwoFactorRequest, {
            where: { redirectId: In(ids), status: 'held' }, order: { receivedAt: 'ASC' },
        });
        for (const { id, sender, redirectId } of await this.available(this.db, rows)) {
            inbox[redirectId].push({ id, from: sender, name: names.get(redirectId) });
        }
        return inbox;
    }

    async consume({ id: redirectId, name }: Redirect) {
        // Claim rows before wiping RAM so a rolled-back claim can be retried.
        const rows = await this.db.transaction(async db => {
            const held = await db.find(TwoFactorRequest, {
                where: { redirectId, status: 'held' }, order: { receivedAt: 'ASC', id: 'ASC' },
                lock: { mode: 'pessimistic_write' },
            });
            const live = await this.available(db, held);
            if (live.length) await db.update(TwoFactorRequest, live.map(row => row.id), { status: 'delivered' });
            return live;
        });
        const missing = [];
        const messages = [];
        for (const { id, sender } of rows) {
            const body = this.payloads.consume(id);
            if (body === undefined) missing.push(id);
            else messages.push({ id, from: sender, name, body });
        }
        if (missing.length) await this.db.update(TwoFactorRequest, missing, { status: 'expired' });
        return messages;
    }

    async delete(ids: string[], id: string) {
        if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return false;
        const result = await this.db.update(TwoFactorRequest,
            { id, redirectId: In(ids), status: 'held' }, { status: 'expired' });
        if (!result.affected) return false;
        const present = this.payloads.has(id);
        this.payloads.delete(id);
        return present;
    }
}
