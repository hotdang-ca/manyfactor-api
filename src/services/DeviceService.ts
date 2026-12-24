import { EntityManager } from 'typeorm';
import { Device } from '../entity/Device';

type DeviceFields = Partial<Pick<Device, 'name' | 'firebaseToken'>>;

export class DeviceService {
    constructor(private readonly db: EntityManager) {}

    public create(userId: string, fields: DeviceFields) {
        return this.db.save(Device, { ...fields, userId });
    }

    public async updateById(id: string, userId: string, fields: DeviceFields) {
        await this.db.update(Device, { id, userId }, fields);
        return this.getById(id, userId);
    }

    public async removeById(id: string, userId: string) {
        return (await this.db.delete(Device, { id, userId })).affected;
    }

    public getById(id: string, userId: string) {
        return this.db.findOneBy(Device, { id, userId });
    }
}
