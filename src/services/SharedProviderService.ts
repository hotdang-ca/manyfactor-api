import { SharedServiceProvider } from "../entity/SharedServiceProvider";
import { EntityManager } from "typeorm";

export class SharedProviderService {
    constructor(private readonly db: EntityManager) {}

    public async getAll(): Promise<SharedServiceProvider[]> {
        const allProviders: SharedServiceProvider[] = await this.db.getRepository(SharedServiceProvider).find();
        return allProviders;
    }

    public async getById(id: string): Promise<SharedServiceProvider> {
        const sharedProvider: SharedServiceProvider = await this.db.getRepository(SharedServiceProvider).findOne({ where: { id: id } });
        return sharedProvider;
    }

    public async getByName(name: string): Promise<SharedServiceProvider[]> {
        const sharedProviders: SharedServiceProvider[] = await this.db.getRepository(SharedServiceProvider)
            .createQueryBuilder('sharedProvider')
            .where('LOWER(sharedProvider.name) like :name', { name: `%${name.toLowerCase()}%`})
            .getMany();

        return sharedProviders;
    }

    public async getByNumber(number: string): Promise<SharedServiceProvider[]> {
        const sharedProviders: SharedServiceProvider[] = await this.db.getRepository(SharedServiceProvider)
            .createQueryBuilder('sharedProvider')
            .where('sharedProvider.phoneNumbers like :number', { number: `%${number}%`})
            .getMany();
        return sharedProviders;
    }
}