import { Providers } from '../providers';
import { EntityManager } from "typeorm";
import { PhoneNumber } from "../entity/PhoneNumber";


export class NumbersService {
    constructor(private readonly db: EntityManager,
                private readonly providers: Pick<Providers, 'available' | 'purchase' | 'release'>) {}

    public async findAvailableNumbers(options: Record<string, unknown>) {
        const numbers = await this.providers.available(options);
        return numbers[0] || { phoneNumber: undefined };
    }

    public async purchase(number: string, sub: string) {
        if (!sub) {
            throw new Error('No subscriber for number.');
        }

        const { sid, phoneNumber } = await this.providers.purchase(number);
        if (!sid || !phoneNumber) {
            throw new Error('Was not able to purchase a number.');
        }

        const createData = {
            sid,
            user: { id: sub },
            phoneNumber,
        };

        const created = this.db.getRepository(PhoneNumber).create(createData);
        await this.db.getRepository(PhoneNumber).save(created);

        return phoneNumber;
    }

    public async release(phoneNumber: string, sub: string) {
        // need SID

        // TODO: check that this number isn't used in any redirects
        const number = await this.db.getRepository(PhoneNumber).findOneOrFail({
            where: [
                { 
                    phoneNumber,
                    user: { id: sub },
                }
            ]
        });

        const { sid } = number;

        try {
            const result = await this.providers.release(sid);
            if (result) {
                await this.db.getRepository(PhoneNumber).delete(number.id);
            }

            return result;
        } catch (e) {
            return false;
        }
    }
}