import { EntityManager } from 'typeorm';
import { Challenge } from '../entity/Challenge';
import { ChallengeType } from '../enums/ChallengeType';
import { Credential } from '../entity/Credential';
import { Device } from '../entity/Device';

type DeviceFields = Partial<Pick<Device, 'name' | 'firebaseToken'>>;

export class DeviceService {
    constructor(private readonly db: EntityManager) {}

    public create(userId: string, fields: DeviceFields) {
        return this.db.save(Device, { ...fields, userId });
    }

    public async updateById(id: string, userId: string, fields: DeviceFields) {
        return this.db.transaction(async db => {
            const { affected } = await db.update(Device, { id, userId }, fields);
            if (!affected) return null;
            if (fields.firebaseToken !== undefined) {
                await db.delete(Challenge, { sub: userId, type: ChallengeType.DEVICE, destination: id });
            }
            return db.findOneBy(Device, { id, userId });
        });
    }

    public async removeById(id: string, userId: string) {
        return this.db.transaction(async db => {
            const { affected } = await db.delete(Device, { id, userId });
            if (!affected) return false;
            const factor = await db.findOneBy(Credential, { user: { id: userId }, deviceId: id });
            if (factor) await db.update(Credential, factor.id, { deviceId: null });
            await db.delete(Challenge, { sub: userId, type: ChallengeType.DEVICE, destination: id });
            return true;
        });
    }

    public getById(id: string, userId: string) {
        return this.db.findOneBy(Device, { id, userId });
    }
}
