import { localNumber, lockSource, numberVariants } from '../utils/redirect-source';
import { Providers } from '../providers';
import { Redirect } from '../entity/Redirect';
import { SourceType } from '../enums/SourceType';
import { EntityManager } from "typeorm";
import { PhoneNumber } from "../entity/PhoneNumber";


export class NumbersService {
    constructor(private readonly db: EntityManager,
                private readonly providers: Pick<Providers, 'available' | 'purchase' | 'release'>) {}

    public async findAvailableNumbers(options: Record<string, unknown>) {
        const numbers = await this.providers.available(options);
        return numbers[0] || { phoneNumber: undefined };
    }

    public purchase(number: string, sub: string) {
        return this.db.transaction(async db => {
            const source = localNumber(number);
            await lockSource(db, source);
            if (await db.existsBy(PhoneNumber, { phoneNumber: numberVariants(source) })) return null;
            const { sid, phoneNumber } = await this.providers.purchase(number);
            if (!sid || !phoneNumber || localNumber(phoneNumber) !== source) throw new Error('Purchase failed');
            await db.save(PhoneNumber, { sid, user: { id: sub }, phoneNumber });
            return phoneNumber;
        });
    }

    public release(phoneNumber: string, sub: string) {
        return this.db.transaction(async db => {
            const source = localNumber(phoneNumber);
            await lockSource(db, source);
            const number = await db.findOneBy(PhoneNumber, {
                phoneNumber: numberVariants(source), user: { id: sub },
            });
            if (!number) return null;
            if (await db.existsBy(Redirect, { sourceType: SourceType.SMS, source })) return 'in-use';
            const released = await this.providers.release(number.sid).catch(() => false);
            if (released) await db.delete(PhoneNumber, number.id);
            return released;
        });
    }
}
