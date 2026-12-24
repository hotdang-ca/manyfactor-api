import { EntityManager, MoreThan } from 'typeorm';
import { Challenge } from '../entity/Challenge';
import { Credential } from '../entity/Credential';
import { User } from '../entity/User';

export class ChallengeService {
    constructor(private readonly db: EntityManager, private readonly now: () => number) {}

    public async create(data: Pick<Challenge, 'type' | 'destination' | 'sub' | 'challenge' | 'hotpCounter'>) {
        return this.db.transaction(async db => {
            await db.findOneOrFail(User, { where: { id: data.sub }, lock: { mode: 'pessimistic_write' } });
            await db.delete(Challenge, { sub: data.sub });
            return db.save(Challenge, { ...data, expiresAt: new Date(this.now() + 5 * 60000) });
        });
    }

    public get(sub: string) {
        return this.db.findOneBy(Challenge, { sub, expiresAt: MoreThan(new Date(this.now())) });
    }

    public async consume(challenge: Challenge, credential: Credential, counter?: number) {
        return this.db.transaction(async db => {
            // A factor change during verification invalidates the proof.
            const current = await db.findOne(Credential, {
                where: { id: credential.id }, lock: { mode: 'pessimistic_write' },
            });
            if (!current || current.updatedAt.getTime() !== credential.updatedAt.getTime()) return false;
            const result = await db.delete(Challenge, {
                id: challenge.id, expiresAt: MoreThan(new Date(this.now())),
            });
            if (!result.affected) return false;
            if (counter !== undefined) {
                await db.update(Credential, current.id, { fidoCounter: String(counter) });
            }
            return true;
        });
    }
}
