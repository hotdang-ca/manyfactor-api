import { getRepository } from 'typeorm';
import * as Mailgun from 'mailgun-js';

import { Redirect } from '../entity/Redirect';
import { ChallengeType } from '../enums/ChallengeType';
import { SourceType } from '../enums/SourceType';


export class RedirectsService {
    private readonly mailgunApi: Mailgun.Mailgun;

    constructor() {
        console.log('Redirects Service created.');

        this.mailgunApi = new Mailgun({
            apiKey: 'key-0c2e916be6b9ff6d2bc9edc4ae854236',
            domain: 'mg.manyfactor.io',
        });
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
        await getRepository(Redirect).delete(id);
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

    public async getByIncomingSms(incomingSms: string): Promise<Redirect> {
        const redirect: Redirect = await getRepository(Redirect).findOne(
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
        const redirect: Redirect = await getRepository(Redirect).findOne(
            {
                where: [
                    {
                        sourceType: SourceType.SHARED_SMS,
                        source: incomingSms,
                        sharedSecondarySource: sharedSecondarySms, // this might need to be a LIKE %% search... or, when a provider has multiple numbers, we have to populate the table with those multiple numbers.
                    }
                ],
            }
        )

        if (!redirect) {
            throw new Error('No such redirect');
        }

        return redirect;
    }

    public async getByIncomingShortcode(sharedSecondarySms: string): Promise<Redirect[]> {
        const redirects: Redirect[] = await getRepository(Redirect).find({
            where: [
                {
                    sharedSecondarySource: sharedSecondarySms,
                }
            ],
        });

        return redirects;
    }

    public async getByIncomingEmail(email: string): Promise<Redirect> {
        const redirect: Redirect = await getRepository(Redirect).findOne({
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