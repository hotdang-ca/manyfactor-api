import { getRepository } from 'typeorm';
import { Challenge } from "../entity/Challenge";
import { ChallengeType } from '../enums/ChallengeType';

export class ChallengeService {
    constructor() {
        console.log('Challenge Service created.');
    }

    public async create(data: Challenge): Promise<Challenge> {
        // delete all existing
        const { destination } = data;

        console.log(`Clearing existing challenges for ${destination}`)
        await getRepository(Challenge)
            .createQueryBuilder()
            .delete()
            .from(Challenge)
            .where("destination = :destination", { destination })
            .execute();

        const created = getRepository(Challenge).create(data);
        const result = await getRepository(Challenge).save(created);

        return result;
    }

    public async    getChallenge(principal: string, challenge: string): Promise<Challenge> {
        console.log('principal', principal);
        console.log('challenge', challenge);

        let challengeResponse: Challenge = await getRepository(Challenge).findOne(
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
            console.log('Maybe it is yubiKey?');

            // maybe it's a yubikey?
            challengeResponse = await getRepository(Challenge).findOne(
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

        // console.log('Found a challenge: ', challengeResponse);

        return challengeResponse;
    }

    public async remove(challenge: Challenge): Promise<void> {
        await getRepository(Challenge).delete(challenge.id);
        // TODO: we will remove the challenge, but we should log the event
        // TODO: remove, but based on the type
    }

    public async updateById(challengeId: string, updateData: Challenge): Promise<Challenge> {
        const challenge = await getRepository(Challenge).findOne(challengeId);
        if (!challenge) {
            throw new Error("No such challenge");
        }

        getRepository(Challenge).merge(challenge, updateData);
        const result = await getRepository(Challenge).save(challenge);
        return result;
    }

    public async getByEmail(email: string): Promise<Challenge> {
        const challenge: Challenge = await getRepository(Challenge).findOne(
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
        const challenge: Challenge = await getRepository(Challenge).findOneOrFail(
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
        const challenge: Challenge = await getRepository(Challenge).findOne(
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