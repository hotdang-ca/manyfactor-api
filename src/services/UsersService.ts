import { Credential } from '../entity/Credential';
import { User } from "../entity/User"
import { EntityManager } from 'typeorm';
import { Device } from '../entity/Device';
import { factorProfile } from './CredentialsService';

export class UsersService {
    constructor(private readonly db: EntityManager) {}

    public signUp(email: string, firstName: string, lastName: string) {
        return this.db.transaction(async db => {
            const factor = await db.save(Credential, { email });
            return db.save(User, { firstName, lastName, credential: factor });
        });
    }

    public async getById(id: string) {
        const user = await this.db.findOne(User, {
            where: { id }, relations: ['credential', 'redirects', 'phoneNumbers', 'sharedPhoneNumbers'],
        });
        if (!user) return null;
        const devices = await this.db.find(Device, { where: { userId: id }, select: ['id', 'name'] });
        return { ...user, devices, credential: factorProfile(user.credential) };
    }

    public async updateById(id: string, changes: Partial<User>) {
        await this.db.update(User, id, changes);
        return this.db.findOneBy(User, { id });
    }
}
