import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import { hotp } from 'otplib';
import * as Mailgun from 'mailgun-js';
import * as yub from 'yub';

var TextDecoder = require("util").TextDecoder;

const { Fido2Lib } = require('fido2-lib');

import { ChallengeService } from "../services/ChallengeService";
import { ChallengeType } from "../enums/ChallengeType";
import { YubVerifyResponse } from "./CredentialsController";
import { CredentialsService } from "../services/CredentialsService";
import { valiateFido2ChallengeResponse } from "../utils/fido2-utils";
import { NotificationService } from "../services/NotificationService";
import { FirebaseMessage } from "../models/FirebaseMessage";
import { DeviceService } from "../services/DeviceService";

@boundClass
export class ChallengeController {
    private readonly challengeService: ChallengeService;
    private readonly credentialsService: CredentialsService;
    private readonly mailgunApi: Mailgun.Mailgun;
    private readonly twilioClient: any;
    private readonly yubClient: any = yub;
    private readonly f2l: any;
    private readonly notificationService: NotificationService;
    
    private challengeBuffer = new Map();

    constructor(challengeService: ChallengeService, credentialsService: CredentialsService, notificationService: NotificationService) {
        this.challengeService = challengeService;
        this.credentialsService = credentialsService;
        this.notificationService = notificationService;
        
        this.mailgunApi = new Mailgun({
            apiKey: '***REMOVED***',
            domain: 'mg.manyfactor.io',
        });

        this.twilioClient = require('twilio')('***REMOVED***', '***REMOVED***', { 
            lazyLoading: true 
        });

        this.yubClient.init('56223', 'D8aZKKSW2NsqspC0to7h/cPSZ7M=');

        const fido2LibOptions = {
            timeout: 60 * 1000,
            rpId: process.env.HOSTNAME || 'localhost', // TODO: change to public-facing URL, eg, beta.manyfactor.io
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
                    // TODO: refactor into own method
                    const emailData: Mailgun.messages.SendData = {
                        from: 'Manyfactor.io <manyfactor@mg.manyfactor.io>',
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
                case ChallengeType.DEVICE:
                    // lets just get a HOTP challenge for now. In the future, we can just use device acknowledgement
                    const otp = challenge.challenge;
                    const body = `${otp} is your Manyfactor.io One Time Password`;

                    this.notificationService.sendMessage(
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

            console.log('challeng', challenge);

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
        var decoder = new TextDecoder('utf8');
        var b64encodedChallenge = btoa(decoder.decode(registrationOptions.challenge));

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
        const assertionOptions = await await this.f2l.assertionOptions();
        var decoder = new TextDecoder('utf8');
        var b64encodedChallenge = btoa(decoder.decode(assertionOptions.challenge));
        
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

        const hash = valiateFido2ChallengeResponse(challengeResponse);

        await this.challengeService.remove(challenge);

        return res.status(200).json({
            status: 'success',
            sub: challenge.sub,
            principal: challenge.destination,
        });
    }

    // TODO: move to a separate controller
    private getChallengeToken(): [string, number] {
        const secret = 'KVKFKRCPNZQUYMLXOVYDSQKJKZDTSRLD';
        const counter = Math.floor(Math.random() * 1000);

        const hotpToken = hotp.generate(secret, counter);
        return [hotpToken, counter];
    }

    private validateHotp(token: string, counter: number): boolean {
        const secret = 'KVKFKRCPNZQUYMLXOVYDSQKJKZDTSRLD';
        const isValid = hotp.check(token, secret, counter);

        return isValid;
    }

    private async validateYubiOtp(otp: string, destination: string): Promise<boolean> {
        const validatePromise = new Promise<boolean>((resolve, _) => {
            this.yubClient.verify(otp, async (err: any, data: YubVerifyResponse) => {
                if (err) {
                    console.log(`YUBIKEY VERIFY ERROR: An error: ${err.message}`);
                    resolve(false);
                    return;
                }
                
                if (!(data.status === 'OK') || !data.signatureVerified || !data.valid) {
                    console.log(`YUBIKEY VERIFY ERROR: bad key:`, data);
                    resolve(false);
                    return;
                }

                const cred = await this.credentialsService.getByEmail(destination);    
                if (!cred.yubikeyIdentifier) {
                    console.log('YUBIKEY VERIFY ERROR: no matching yubikey to credential');
                    resolve(false);
                    return;
                }
    
                const isMatch = cred.yubikeyIdentifier === data.identity;    
                if (!isMatch) {
                    console.log('Yubikeys are not the same identity as we have stored.');
                }
                resolve(isMatch);
            });
        });
        const result = await validatePromise;

        return result;
    }
}