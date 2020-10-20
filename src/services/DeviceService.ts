import { getRepository } from "typeorm";
import { Device } from "../entity/Device";

export class DeviceService {
    constructor() {
        console.log('Device Service created.');

    }
    public async create(createData: Device): Promise<Device> {
        const created = getRepository(Device).create(createData);
        const result = await getRepository(Device).save(created);
        return result;
    }

    public async updateById(deviceId: string, updateData: Device): Promise<Device> {
        const device = await getRepository(Device).findOne(deviceId);
        if (!device) {
            throw new Error("No such redirect");
        }

        getRepository(Device).merge(device, {
            ...updateData,
        });

        const updated = await getRepository(Device).save(device);
        return updated;
    }

    public async removeById(deviceId: string): Promise<void> {
        await getRepository(Device).delete(deviceId);
    }

    public async getById(deviceId: string): Promise<Device> {
        return getRepository(Device).findOne(deviceId);
    }
}