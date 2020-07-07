import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import { hotp } from 'otplib';
import * as Mailgun from 'mailgun-js';

import { ChallengeService } from "../services/ChallengeService";
import { ChallengeType } from "../enums/ChallengeType";

@boundClass
export class ChallengeController {
    private readonly challengeService: ChallengeService;
    private readonly mailgunApi: Mailgun.Mailgun;

    constructor(challengeService: ChallengeService) {
        this.challengeService = challengeService;
        
        this.mailgunApi = new Mailgun({
            apiKey: 'key-0c2e916be6b9ff6d2bc9edc4ae854236',
            domain: 'mg.hotdang.ca',
        });

        // TODO: twilio
    }

    /**
     * Create a Challenge record from req.body
     */
    public async create(req: Request, res: Response) {
        try {
            // get a token to store
            const [token, count] = this.getChallengeToken();
            
            const challenge = await this.challengeService.create({
                ...req.body,
                challenge: token,
                hotpCounter: count,
            });

            // send out challenge based on type
            switch (challenge.type) {
                case ChallengeType.EMAIL:
                    // TODO: refactor into own method
                    const data: Mailgun.messages.SendData = {
                        from: 'Manyfactor.io <manyfactor@mg.hotdang.ca>',
                        to: challenge.destination,
                        subject: 'Your Manyfactor.io One Time Password',
                        text: `${challenge.challenge} is your Manyfactor.io One Time Password`,
                    };

                    this.mailgunApi.messages().send(data, (error: Mailgun.Error, body: Mailgun.messages.SendResponse) => {
                        if (!error) {
                            return res.status(200).send({ status: 'ok', challenge }); // TODO: of course, don't send the whole challenge...
                        }
                        
                        console.error('Error sending mail: ', error.message);
                        return res.status(error.statusCode).json(error);
                    });
                    break;
                default:
                    throw new Error(`No configuration for challenge ${challenge.type}`);
            }
            
        } catch (e) {
            return res.status(400).json({ error: e.message });
        }
    }

    /**
     * Validate a challenge
     */
    public async validate(req: Request, res: Response) {
        try {
            const { challengeResponse, principal } = req.body;
            const challenge = await this.challengeService.getChallenge(principal, challengeResponse);
            // based on type, validate

            if (!challenge) {
                return res.status(400).json({ error: 'Failed challenge'});
            }

            switch (challenge.type) {
                case ChallengeType.EMAIL:
                    const valid = this.validateHotp(challenge.challenge, challenge.hotpCounter);
                    if (valid) {
                        // delete the challenge
                        await this.challengeService.remove(challenge);

                        return res.status(200).json({
                            status: 'success',
                            sub: challenge.sub,
                            principal: challenge.destination,
                        });
                    }

                    return res.status(400).json({ error: 'failed challenge'});
                default:
                    throw new Error(`No configuration for challenge ${challenge.type}`);
                }
        } catch (e) {
            return res.status(400).json({ error: e.message });
        }
    }

    // TODO: move to a separate controller
    private getChallengeToken(): [string, number] {
        const secret = 'KVKFKRCPNZQUYMLXOVYDSQKJKZDTSRLD';
        const counter = Math.floor(Math.random() * 1000);

        const token = hotp.generate(secret, counter);
        return [token, counter];
    }

    private validateHotp(token: string, counter: number): boolean {
        const secret = 'KVKFKRCPNZQUYMLXOVYDSQKJKZDTSRLD';
        const isValid = hotp.check(token, secret, counter);

        return isValid;
    }
}