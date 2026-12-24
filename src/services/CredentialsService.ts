import { Credential } from "../entity/Credential"
import { EntityManager } from 'typeorm';

export class CredentialsService {
    constructor(private readonly db: EntityManager) {}

    public async create(credentialData: Credential): Promise<Credential> {
        const created = this.db.getRepository(Credential).create(credentialData);
        const result = await this.db.getRepository(Credential).save(created);

        return result;
    }

    public async getById(credentialId: string): Promise<Credential> {
        const credential: Credential = await this.db.getRepository(Credential)
            .findOneOrFail({ where: { id: credentialId }, relations: [ 'user' ]});

        if (!credential) {
            throw new Error("No such credential.");
        }

        return credential;
    }

    public async updateById(credentialId: string, updateData: Credential): Promise<Credential> {
        const credential = await this.db.getRepository(Credential).findOne({ where: { id: credentialId } });
        if (!credential) {
            throw new Error("No such credential");
        }

        this.db.getRepository(Credential).merge(credential, updateData);
        const result = await this.db.getRepository(Credential).save(credential);
        return result;
    }

    public async getByEmail(email: string): Promise<Credential> {
        const credential: Credential = await this.db.getRepository(Credential).findOne(
            {
                where: [
                    { email }
                ],
                relations: ['user'],
            },
        );

        if (!credential) {
            throw new Error("No such credential.");
        }

        return credential;
    }
}