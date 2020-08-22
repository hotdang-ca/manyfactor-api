import { SharedServiceProvider } from "../entity/SharedServiceProvider";
import { getRepository } from "typeorm";

export class SharedProviderService {
    constructor() {
        console.log('Shared Providers Service created.');
    }

    public async getAll(): Promise<SharedServiceProvider[]> {
        const allProviders: SharedServiceProvider[] = await getRepository(SharedServiceProvider).find();
        return allProviders;
    }

    public async getById(id: string): Promise<SharedServiceProvider> {
        const sharedProvider: SharedServiceProvider = await getRepository(SharedServiceProvider).findOne(id);
        return sharedProvider;
    }

    public async getByName(name: string): Promise<SharedServiceProvider[]> {
        const sharedProviders: SharedServiceProvider[] = await getRepository(SharedServiceProvider)
            .createQueryBuilder('sharedProvider')
            .where('LOWER(sharedProvider.name) like :name', { name: `%${name.toLowerCase()}%`})
            .getMany();

        return sharedProviders;
    }

    public async getByNumber(number: string): Promise<SharedServiceProvider[]> {
        const sharedProviders: SharedServiceProvider[] = await getRepository(SharedServiceProvider)
            .createQueryBuilder('sharedProvider')
            .where('sharedProvider.phoneNumbers like :number', { number: `%${number}%`})
            .getMany();
        return sharedProviders;
    }
}