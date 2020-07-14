import { User } from "../entity/User"
import { getRepository } from 'typeorm';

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

        // if (user.recruiter) {
        //     created.recruiter = studentData.recruiter;
        // }

        const result = await getRepository(User).save(created);
        const newUser = getRepository(User).findOne(result.id, { relations: [ 'credential' ]});
        return newUser;
    }

    public async getById(userId: string): Promise<User> {
        const user: User = await getRepository(User)
            .findOne(userId,
                { 
                    relations: ['credential', 'redirects' ],
                }
            );
        if (!user) {
            throw new Error("No such user.");
        }

        return user;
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