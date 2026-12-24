import { User } from "../entity/User"
import { EntityManager, In } from 'typeorm';
import { DestinationType } from "../enums/DestinationType";
import { Device } from "../entity/Device";

export class UsersService {
    constructor(private readonly db: EntityManager) {}

    public async all(): Promise<User[]> {
        const users = await this.db.getRepository(User).find();
        return users;
    }

    public async create(createData: User): Promise<User> {
        const created = this.db.getRepository(User).create(createData);

        const result = await this.db.getRepository(User).save(created);
        const newUser = this.db.getRepository(User).findOne({ where: { id: result.id }, relations: [ 'credential' ]});
        return newUser;
    }

    public async getById(userId: string): Promise<User | any> { // TODO: restrict this when we have a link to user and devices
        const user = await this.db.getRepository(User).findOne({
            where: { id: userId },
            relations: ['credential', 'redirects', 'phoneNumbers', 'sharedPhoneNumbers'],
        });
        if (!user) {
            throw new Error("No such user.");
        }

        const userDeviceRedirects = user.redirects.map((r) => r.destinationType === DestinationType.DEVICE ? r.destination : null);
        
        // TODO: link devices to user. In the meantime, we'll join the devices
        const userDevices: Device[] = await this.db.getRepository(Device).find({ where: { id: In(userDeviceRedirects.filter(Boolean)) } });
        if (user.credential?.deviceId) {
            const userLoginDevice: Device = await this.db.getRepository(Device).findOne({ where: { id: user.credential.deviceId } });
            userDevices.unshift(userLoginDevice);
        }
            
        return {
            ...user,
            devices: userDevices,
        };
    }

    public async updateById(userId: string, updateData: User): Promise<User> {
        const user = await this.db.getRepository(User).findOne({ where: { id: userId } });
        if (!user) {
            throw new Error("No such user");
        }

        this.db.getRepository(User).merge(user, {
            ...updateData,
        });

        const result = await this.db.getRepository(User).save(user);
        return result;
    }

    public async getByEmail(email: string): Promise<User> {
        // TODO: will need to search credential by email, get it's user

        const user: User = await this.db.getRepository(User).findOne(
            {
                where: [
                    { credential: { email } }
                ]
            });

        if (!user) {
            throw new Error("No such user.");
        }

        return user;
    }
}