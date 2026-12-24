import { EntityManager } from 'typeorm';
import { Challenge } from "../entity/Challenge";
import { ChallengeType } from '../enums/ChallengeType';

export class ChallengeService {
    constructor(private readonly db: EntityManager) {}

    public async create(data: Challenge): Promise<Challenge> {
        // delete all existing
        const { destination } = data;

        await this.db.getRepository(Challenge)
            .createQueryBuilder()
            .delete()
            .from(Challenge)
            .where("destination = :destination", { destination })
            .execute();

        const created = this.db.getRepository(Challenge).create(data);
        const result = await this.db.getRepository(Challenge).save(created);

        return result;
    }

    public async getChallenge(principal: string, challenge: string): Promise<Challenge> {

        let challengeResponse: Challenge = await this.db.getRepository(Challenge).findOne(
            {
                where: [
                    { 
                        challenge,
                        destination: principal,
                    }
                ]
            }
        );

        if (!challengeResponse) {

            // maybe it's a yubikey?
            challengeResponse = await this.db.getRepository(Challenge).findOne(
                {
                    where: [
                        {
                            type: ChallengeType.YUBIKEYOTP,
                            destination: principal
                        }
                    ]
                }
            );

            if (!challengeResponse) {
                throw new Error('Did not find this challenge.');
            }
        }


        return challengeResponse;
    }

    public async remove(challenge: Challenge): Promise<void> {
        await this.db.getRepository(Challenge).delete(challenge.id);
        // TODO: we will remove the challenge, but we should log the event
        // TODO: remove, but based on the type
    }

    public async updateById(challengeId: string, updateData: Challenge): Promise<Challenge> {
        const challenge = await this.db.getRepository(Challenge).findOne({ where: { id: challengeId } });
        if (!challenge) {
            throw new Error("No such challenge");
        }

        this.db.getRepository(Challenge).merge(challenge, updateData);
        const result = await this.db.getRepository(Challenge).save(challenge);
        return result;
    }

    public async getByEmail(email: string): Promise<Challenge> {
        const challenge: Challenge = await this.db.getRepository(Challenge).findOne(
            {
                where: [
                    { destination: email }
                ],
            },
        );

        if (!challenge) {
            throw new Error('Failed Challenge Response');
        }

        return challenge;
    }

    public async getByChallengeId(challengeId: string): Promise<Challenge> {
        const challenge: Challenge = await this.db.getRepository(Challenge).findOneOrFail(
            {
                where: [
                    {
                        challenge: challengeId,
                        type: ChallengeType.FIDO,
                    },
                ],
            },
        );

        if (!challenge) {
            throw new Error('Failed Challenge Response');
        }

        return challenge;
    }

    public async getBySMS(sms: string): Promise<Challenge> {
        const challenge: Challenge = await this.db.getRepository(Challenge).findOne(
            {
                where: [
                    { destination: sms }
                ],
            },
        );

        if (!challenge) {
            throw new Error('Failed Challenge Response');
        }

        return challenge;
    }
}