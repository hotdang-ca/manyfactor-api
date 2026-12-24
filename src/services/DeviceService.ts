import { EntityManager } from "typeorm";
import { Device } from "../entity/Device";

export class DeviceService {
    constructor(private readonly db: EntityManager) {}
    public async create(createData: Device): Promise<Device> {
        const created = this.db.getRepository(Device).create(createData);
        const result = await this.db.getRepository(Device).save(created);
        return result;
    }

    public async updateById(deviceId: string, updateData: Device): Promise<Device> {
        const device = await this.db.getRepository(Device).findOne({ where: { id: deviceId } });
        if (!device) {
            throw new Error("No such redirect");
        }

        this.db.getRepository(Device).merge(device, {
            ...updateData,
        });

        const updated = await this.db.getRepository(Device).save(device);
        return updated;
    }

    public async removeById(deviceId: string): Promise<void> {
        await this.db.getRepository(Device).delete(deviceId);
    }

    public async getById(deviceId: string): Promise<Device> {
        return this.db.getRepository(Device).findOne({ where: { id: deviceId } });
    }
}