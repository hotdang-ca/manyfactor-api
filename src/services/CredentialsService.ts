import { Challenge } from '../entity/Challenge';
import { Credential } from "../entity/Credential"
import { EntityManager } from 'typeorm';

export class CredentialsService {
    constructor(private readonly db: EntityManager) {}

    public forUser(id: string) {
        return this.db.findOne(Credential, { where: { user: { id } }, relations: ['user'] });
    }

    public getById(id: string) {
        return this.db.findOne(Credential, { where: { id }, relations: ['user'] });
    }

    public async update(factor: Credential, changes: Partial<Credential>) {
        await this.db.transaction(async db => {
            await db.update(Credential, factor.id, changes);
            await db.delete(Challenge, { sub: factor.user.id });
        });
        return this.getById(factor.id);
    }

    public getByEmail(email: string) {
        return this.db.findOne(Credential, { where: { email }, relations: ['user'] });
    }
}

export function factorProfile(factor: Credential) {
    if (!factor) return null;
    const { id, email, sms, deviceId } = factor;
    return { id, email, sms, deviceId, hasYubikey: !!factor.yubikeyIdentifier, hasFido: !!factor.fidoPublicKey };
}
