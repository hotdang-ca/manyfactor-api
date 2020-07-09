import { getRepository } from 'typeorm';
import { Challenge } from "../entity/Challenge";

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

    public async getChallenge(principal: string, challenge: string): Promise<Challenge> {
        const challengeResponse: Challenge = await getRepository(Challenge).findOne(
            {
                where: [
                    { challenge, destination: principal }
                ]
            }
        );

        if (!challengeResponse) {
            throw new Error('Failed Challenge Response');
        }

        return challengeResponse;
    }

    public async remove(challenge: Challenge): Promise<void> {
        await getRepository(Challenge).delete(challenge.id);
        // TODO: we will remove the challenge, but we should log the event
        // TODO: remove, but based on the type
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