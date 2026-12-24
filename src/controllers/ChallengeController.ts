import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import { hotp } from 'otplib';
import { AppConfig, Providers } from '../providers';
const { Fido2Lib } = require('fido2-lib');

import { ChallengeService } from "../services/ChallengeService";
import { ChallengeType } from "../enums/ChallengeType";
import { CredentialsService } from "../services/CredentialsService";
import { valiateFido2ChallengeResponse } from "../utils/fido2-utils";
import { NotificationService } from "../services/NotificationService";
import { FirebaseMessage } from "../models/FirebaseMessage";

@boundClass
export class ChallengeController {
    private readonly f2l: any;

    constructor(
        private readonly challengeService: ChallengeService,
        private readonly credentialsService: CredentialsService,
        private readonly notificationService: NotificationService,
        private readonly providers: Pick<Providers, 'sms' | 'email' | 'verifyOtp'>,
        private readonly config: AppConfig,
    ) {
        const fido2LibOptions = {
            timeout: 60 * 1000,
            rpId: config.rpId,
            rpName: `Manyfactor.io`,
            attestation: 'direct',
            cryptoParams: [ -7 ],
            authenticatorAttachment: 'cross-platform',
            authenticatorUserVerification: 'discouraged'
        };
        this.f2l = new Fido2Lib(fido2LibOptions);
    }

    /**
     * Create a Challenge record from req.body
     */
    public async create(req: Request, res: Response) {
        try {
            // get a token to store
            const [hotpOtp, count] = this.getChallengeToken();
            
            const challenge = await this.challengeService.create({
                ...req.body,
                challenge: hotpOtp,
                hotpCounter: count,
            });

            // send out challenge based on type
            switch (challenge.type) {
                case ChallengeType.YUBIKEYOTP:
                    // clear unnecessary challenge data
                    await this.challengeService.updateById(challenge.id, {
                        ...challenge,
                        challenge: ChallengeType.YUBIKEYOTP,
                        hotpCounter: 0,
                    });
                    return res.status(200).send({ status: 'ok' }); // TODO: of course, don't send the whole challenge...
                case ChallengeType.EMAIL:
                    await this.providers.email(challenge.destination, 'Your Manyfactor.io One Time Password',
                        `${challenge.challenge} is your Manyfactor.io One Time Password`);
                    return res.status(200).send({ status: 'ok', challenge });
                case ChallengeType.SMS:
                    await this.providers.sms('+1' + challenge.destination,
                        `${challenge.challenge} is your Manyfactor.io One Time Password`);
                    return res.status(200).send({ status: 'ok', challenge });
                case ChallengeType.DEVICE:
                    // lets just get a HOTP challenge for now. In the future, we can just use device acknowledgement
                    const otp = challenge.challenge;
                    const body = `${otp} is your Manyfactor.io One Time Password`;

                    await this.notificationService.sendMessage(
                        challenge.destination, 
                        new FirebaseMessage(body, 'Manyfactor.io Authenication'),
                        (response: any) => {
                            console.log('response', response);
                            return res.status(200).send({ status: 'ok', challenge });
                    }).catch((error: any) => {
                        console.error('Error sending notification: ', error);
                        throw new Error(error.message);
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
     * Validate a HOTP challenge
     */
    public async validate(req: Request, res: Response) {
        try {
            const { challengeResponse, principal } = req.body;

            const challenge = await this.challengeService.getChallenge(principal, challengeResponse);

            if (!challenge) {
                return res.status(400).json({ error: 'Failed challenge'});
            }


            switch (challenge.type) {
                case ChallengeType.YUBIKEYOTP:
                    if (!req.body.yubotp) {
                        throw new Error('Missing Yubikey OTP');
                    }

                    // we have an already-played yubikey otp in the database; compare against this user's credentials, and that it is valid.
                    const validYubikeyChallenge = await this.validateYubiOtp(req.body.yubotp, challenge.destination);

                    if (validYubikeyChallenge) {
                        await this.challengeService.remove(challenge);

                        return res.status(200).json({
                            status: 'success',
                            sub: challenge.sub,
                            principal: challenge.destination,
                        });
                    } else {
                        return res.status(401).json({
                            status: 'failed',
                            message: 'Yubikey identifiers did not match',
                        });
                    }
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
                case ChallengeType.DEVICE:
                    const validDeviceChallenge = this.validateHotp(challenge.challenge, challenge.hotpCounter);
                    if (validDeviceChallenge) {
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

    public async getFido2EnrollmentOptions(req: Request, res: Response) {
        const { userId } = req.params;
        // TODO: validate user?
        
        let registrationOptions = await this.f2l.attestationOptions();
        const b64encodedChallenge = Buffer.from(registrationOptions.challenge).toString('base64');

        // TODO: store the challenge... we'll have to verify later
        // console.log(`FIDO2 CHALLENGE: ${b64encodedChallenge}`);

        res.status(200).json({
            ...registrationOptions,
            challenge: b64encodedChallenge,
            user: {
                id: userId,
                name: userId, // this seems required
                displayName: 'You',
            },
            authenticatorSelectionCriteria: undefined,
            authenticatorSelection: {
                authenticatorAttachment: 'cross-platform', // TODO: make any type, or use 'platform' in a different endpoint
                userVerification: 'discouraged',
            }
        });
    }

    public async getFido2ChallengeOptions(req: Request, res: Response) {
        const assertionOptions = await this.f2l.assertionOptions();
        const b64encodedChallenge = Buffer.from(assertionOptions.challenge).toString('base64');
        
        const { challengeId } = req.params;
        const credentials = await this.credentialsService.getById(challengeId);

        // insert a challenge
        const challenge: any = {
            challenge: credentials.fidoCredentialId,
            destination: credentials.user.id,
            sub: credentials.email,
            type: ChallengeType.FIDO,
            hotpCounter: 0,
        };
        await this.challengeService.create({
            ...challenge,
        });

        return res.status(200).json({
            publicKey: {
                ...assertionOptions,
                challenge: b64encodedChallenge,
                 allowCredentials: [{ // if multiple keys, consider adding to the array
                    id: credentials.fidoCredentialId,
                    type: 'public-key',
                    transports: ['usb', 'ble', 'nfc'], // optional
                }],
            }
        });
    }

    public async validateFido2ChallengeResponse(req: Request, res: Response) {
        const { challengeResponse, principal, sub } = req.body;        
        const challenge = await this.challengeService.getByChallengeId(challengeResponse.id);
        // TODO: validation thingies

        const credential = await this.credentialsService.getByEmail(principal);
        if (!credential.fidoPublicKey)
            throw new Error("Could not read stored credential public key");

        const hash = valiateFido2ChallengeResponse(challengeResponse, this.config.rpId);

        await this.challengeService.remove(challenge);

        return res.status(200).json({
            status: 'success',
            sub: challenge.sub,
            principal: challenge.destination,
        });
    }

    // TODO: move to a separate controller
    private getChallengeToken(): [string, number] {
        const secret = this.config.hotpSecret;
        const counter = Math.floor(Math.random() * 1000);

        const hotpToken = hotp.generate(secret, counter);
        return [hotpToken, counter];
    }

    private validateHotp(token: string, counter: number): boolean {
        const secret = this.config.hotpSecret;
        const isValid = hotp.check(token, secret, counter);

        return isValid;
    }

    private async validateYubiOtp(otp: string, destination: string): Promise<boolean> {
        const identity = await this.providers.verifyOtp(otp);
        const credential = await this.credentialsService.getByEmail(destination);
        return !!identity && identity === credential.yubikeyIdentifier;
    }
}
