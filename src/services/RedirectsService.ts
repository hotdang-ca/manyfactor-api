import { EntityManager, Like } from 'typeorm';

import { Redirect } from '../entity/Redirect';
import { ChallengeType } from '../enums/ChallengeType';
import { SourceType } from '../enums/SourceType';


export class RedirectsService {
    constructor(private readonly db: EntityManager) {}

    public async create(createData: Redirect): Promise<Redirect> {
        const created = this.db.getRepository(Redirect).create(createData);
        const result = await this.db.getRepository(Redirect).save(created);
        return result;
    }

    public async getByUserId(userId: string): Promise<Redirect[]> {
        const redirects = this.db.getRepository(Redirect).find({
            where: {
                user: { id: userId },
            }
        });
        return redirects;
    }

    public async removeById(id: string): Promise<void> {
        await this.db.getRepository(Redirect).delete(id);
    }

    public async updateById(redirectId: string, updateData: Redirect): Promise<Redirect> {
        const redirect = await this.db.getRepository(Redirect).findOne({ where: { id: redirectId } });
        if (!redirect) {
            throw new Error("No such redirect");
        }

        this.db.getRepository(Redirect).merge(redirect, {
            ...updateData,
        });

        const result = await this.db.getRepository(Redirect).save(redirect);
        return result;
    }

    public async getByIncomingSms(incomingSms: string): Promise<Redirect> {
        const redirect: Redirect = await this.db.getRepository(Redirect).findOne(
            {
                where: [
                    { 
                        sourceType: SourceType.SMS,
                        source: incomingSms,
                    }
                ]
            });
        
        if (!redirect) {
            throw new Error('No such redirect');
        }

        return redirect;
    }

    public async getSharedByIncomingSms(incomingSms: string, sharedSecondarySms: string): Promise<Redirect> {
        const redirect = await this.db.getRepository(Redirect).findOne({
            where: {
                sharedSecondarySource: Like(`%${sharedSecondarySms}%`),
                sourceType: SourceType.SHARED_SMS,
                source: incomingSms,
            },
        });

        if (!redirect) {
            throw new Error('No such redirect');
        }

        return redirect;
    }

    public async getByIncomingShortcode(sharedSecondarySms: string): Promise<Redirect[]> {
        const redirects: Redirect[] = await this.db.getRepository(Redirect).find({
            where: { sharedSecondarySource: Like(`%${sharedSecondarySms}%`) },
        });

        return redirects;
    }

    public async getByIncomingEmail(email: string): Promise<Redirect> {
        const redirect: Redirect = await this.db.getRepository(Redirect).findOne({
            where: [
                {
                    sourceType: SourceType.EMAIL,
                    source: email,
                }
            ]
        });

        if (!redirect) {
            throw new Error('No such redirect');
        }

        return redirect;
    }
}