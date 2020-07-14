import { getRepository } from 'typeorm';
import { Redirect } from '../entity/Redirect';

export class RedirectsService {
    constructor() {
        console.log('Redirects Service created.');
    }

    public async create(createData: Redirect): Promise<Redirect> {
        const created = getRepository(Redirect).create(createData);
        const result = await getRepository(Redirect).save(created);
        return result;
    }

    public async getByUserId(userId: string): Promise<Redirect[]> {
        const redirects = getRepository(Redirect).find({
            where: {
                user: { id: userId },
            }
        });
        return redirects;
    }

    public async removeById(id: string): Promise<void> {
        const result = await getRepository(Redirect).delete(id);
    }

    public async updateById(redirectId: string, updateData: Redirect): Promise<Redirect> {
        const redirect = await getRepository(Redirect).findOne(redirectId);
        if (!redirect) {
            throw new Error("No such redirect");
        }

        getRepository(Redirect).merge(redirect, {
            ...updateData,
        });

        const result = await getRepository(Redirect).save(redirect);
        return result;
    }
}