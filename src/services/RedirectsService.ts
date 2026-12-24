import { EphemeralPayloadStore } from './InMemoryStoreService';
import { TwoFactorRequest } from '../entity/TwoFactorRequest';
import { localNumber, lockSource, numberVariants } from '../utils/redirect-source';
import { Device } from '../entity/Device';
import { PhoneNumber } from '../entity/PhoneNumber';
import { DestinationType } from '../enums/DestinationType';
import { EntityManager } from 'typeorm';

import { Redirect } from '../entity/Redirect';
import { SourceType } from '../enums/SourceType';


export class RedirectsService {
    constructor(private readonly db: EntityManager, private readonly payloads: EphemeralPayloadStore) {}

    public async save(userId: string, fields: Partial<Redirect>, id?: string) {
        return this.db.transaction(async db => {
            const user = { id: userId };
            const existing = id && await db.findOne(Redirect, {
                where: { id, user }, lock: { mode: 'pessimistic_write', tables: ['redirect'] },
            });
            if (id && !existing) return null;
            const record = db.create(Redirect, { ...existing, ...fields, user });
            if (record.sourceType === SourceType.SMS) record.source = localNumber(record.source);
            const { source, sourceType, destination, destinationType } = record;
            if (destinationType === DestinationType.DEVICE && !await db.existsBy(Device, { id: destination, userId })) {
                return null;
            }
            // Serialize claims on the same incoming address, including concurrent creates.
            await lockSource(db, source);
            if (sourceType === SourceType.SMS && !await db.existsBy(PhoneNumber, {
                phoneNumber: numberVariants(source), user,
            })) return null;
            const others = await db.findBy(Redirect, { source, sourceType });
            const codes = record.sharedSecondarySource?.split(',').map(code => code.trim());
            if (sourceType === SourceType.SHARED_SMS && !codes?.every(code => /^[0-9]+$/.test(code))) return null;
            if (others.some(other => other.id !== id && (sourceType !== SourceType.SHARED_SMS ||
                codes.some(code => this.matches(other, code))))) return null;
            return db.save(record);
        });
    }

    public getByUserId(id: string) {
        return this.db.findBy(Redirect, { user: { id } });
    }

    public async removeById(id: string, userId: string) {
        const pending = await this.db.transaction(async db => {
            // Block new request foreign keys until the cascading delete commits.
            const redirect = await db.findOne(Redirect, {
                where: { id, user: { id: userId } }, lock: { mode: 'pessimistic_write', tables: ['redirect'] },
            });
            if (!redirect) return null;
            const held = await db.find(TwoFactorRequest, {
                select: { id: true }, where: { redirectId: id, status: 'held' },
            });
            await db.delete(Redirect, id);
            return held;
        });
        if (!pending) return false;
        for (const request of pending) this.payloads.delete(request.id);
        return true;
    }

    public getByIncomingSms(source: string) {
        return this.db.findOneOrFail(Redirect, { where: { sourceType: SourceType.SMS, source }, relations: ['user'] });
    }

    private matches(redirect: Redirect, code: string) {
        return redirect.sharedSecondarySource?.split(',').some(value => value.trim() === code);
    }

    public async getSharedByIncomingSms(source: string, code: string) {
        const records = await this.db.find(Redirect, {
            where: { sourceType: SourceType.SHARED_SMS, source }, relations: ['user'],
        });
        return records.find(record => this.matches(record, code));
    }

    public async getByIncomingShortcode(codes: string) {
        const records = await this.db.findBy(Redirect, { sourceType: SourceType.SHARED_SMS });
        return records.filter(record => codes.split(',').some(code => this.matches(record, code.trim())));
    }

    public async getByIncomingEmail(email: string): Promise<Redirect> {
        const redirect: Redirect = await this.db.getRepository(Redirect).findOne({
            relations: ['user'],
            where: [
                {
                    sourceType: SourceType.EMAIL,
                    source: email,
                }
            ]
        });

        if (!redirect) {
            throw new Error('No such redirect');
        }

        return redirect;
    }
}