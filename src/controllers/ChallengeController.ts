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
    private readonly twilioClient: any;

    constructor(challengeService: ChallengeService) {
        this.challengeService = challengeService;
        
        this.mailgunApi = new Mailgun({
            apiKey: 'key-0c2e916be6b9ff6d2bc9edc4ae854236',
            domain: 'mg.hotdang.ca',
        });

        this.twilioClient = require('twilio')('AC9af1a1d1e6cf90412707a5847ff031f1', 'bdc9dd0c55314f2a53fb83e568ac06a5', { 
            lazyLoading: true 
        });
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
                    const emailData: Mailgun.messages.SendData = {
                        from: 'Manyfactor.io <manyfactor@mg.hotdang.ca>',
                        to: challenge.destination,
                        subject: 'Your Manyfactor.io One Time Password',
                        text: `${challenge.challenge} is your Manyfactor.io One Time Password`,
                    };

                    this.mailgunApi.messages().send(emailData, (error: Mailgun.Error, body: Mailgun.messages.SendResponse) => {
                        if (!error) {
                            return res.status(200).send({ status: 'ok', challenge }); // TODO: of course, don't send the whole challenge...
                        }
                        
                        console.error('Error sending mail: ', error.message);
                        return res.status(error.statusCode).json(error);
                    });
                    break;
                case ChallengeType.SMS:
                    this.twilioClient.messages
                        .create({
                            body: `${challenge.challenge} is your Manyfactor.io One Time Password`,
                            from: '+13069922727',
                            to: `+1${challenge.destination}`,
                        })
                        .then((messageResponse: any) => {
                            console.log(messageResponse);
                            // TODO: handle an error.
                            return res.status(200).send({ status: 'ok', challenge }); // TODO: of course, don't send the whole challenge...

                        })
                        .catch((error: any) => {
                            console.error('Error sending sms: ', error);
                            throw new Error(error.message);
                            // return res.status(error.statusCode).json(error);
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
                    const validEmailChallenge = this.validateHotp(challenge.challenge, challenge.hotpCounter);
                    if (validEmailChallenge) {
                        // delete the challenge
                        await this.challengeService.remove(challenge);

                        return res.status(200).json({
                            status: 'success',
                            sub: challenge.sub,
                            principal: challenge.destination,
                        });
                    }

                    return res.status(400).json({ error: 'failed challenge'});
                case ChallengeType.SMS:
                    const validSmsChallenge = this.validateHotp(challenge.challenge, challenge.hotpCounter);
                    if (validSmsChallenge) {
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