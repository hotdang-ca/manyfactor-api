import { User } from "../entity/User"
import { getRepository } from 'typeorm';
import { DestinationType } from "../enums/DestinationType";
import { Device } from "../entity/Device";

export class UsersService {
    constructor() {
        console.log('Users Service created.');
    }

    public async all(): Promise<User[]> {
        const users = await getRepository(User).find();
        return users;
    }

    public async create(createData: User): Promise<User> {
        const created = getRepository(User).create(createData);

        const result = await getRepository(User).save(created);
        const newUser = getRepository(User).findOne(result.id, { relations: [ 'credential' ]});
        return newUser;
    }

    public async getById(userId: string): Promise<User | any> { // TODO: restrict this when we have a link to user and devices
        const user: User = await getRepository(User)
            .findOne(userId,
                { 
                    relations: ['credential', 'redirects', 'phoneNumbers', 'sharedPhoneNumbers' ],
                }
            );
        if (!user) {
            throw new Error("No such user.");
        }

        const userDeviceRedirects = user.redirects.map((r) => r.destinationType === DestinationType.DEVICE ? r.destination : null);
        console.log('found user devices:', userDeviceRedirects);
        
        // TODO: link devices to user. In the meantime, we'll join the devices
        const userDevices: Device[] = await getRepository(Device).findByIds(userDeviceRedirects);
        if (user.credential.deviceId) {
            const userLoginDevice: Device = await getRepository(Device).findOne(user.credential.deviceId);
            userDevices.unshift(userLoginDevice);
        }
            
        return {
            ...user,
            devices: userDevices,
        };
    }

    public async updateById(userId: string, updateData: User): Promise<User> {
        const user = await getRepository(User).findOne(userId);
        if (!user) {
            throw new Error("No such user");
        }

        getRepository(User).merge(user, {
            ...updateData,
        });

        const result = await getRepository(User).save(user);
        return result;
    }

    public async getByEmail(email: string): Promise<User> {
        // TODO: will need to search credential by email, get it's user

        const user: User = await getRepository(User).findOne(
            {
                where: [
                    { email }
                ]
            });

        if (!user) {
            throw new Error("No such user.");
        }

        return user;
    }
}