import { Credential } from "../entity/Credential"
import { getRepository } from 'typeorm';

export class CredentialsService {
    constructor() {
        console.log('Credentials Service created.');
    }

    public async create(credentialData: Credential): Promise<Credential> {
        const created = getRepository(Credential).create(credentialData);
        const result = await getRepository(Credential).save(created);

        return result;
    }

    public async getById(credentialId: string): Promise<Credential> {
        const credential: Credential = await getRepository(Credential).findOne(credentialId);
        if (!credential) {
            throw new Error("No such credential.");
        }

        return credential;
    }

    public async updateById(credentialId: string, updateData: Credential): Promise<Credential> {
        const credential = await getRepository(Credential).findOne(credentialId);
        if (!credential) {
            throw new Error("No such credential");
        }

        getRepository(Credential).merge(credential, updateData);

        const result = await getRepository(Credential).save(credential);
        console.log('updated credential', result);

        return result;
    }

    public async getByEmail(email: string): Promise<Credential> {
        const credential: Credential = await getRepository(Credential).findOne(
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