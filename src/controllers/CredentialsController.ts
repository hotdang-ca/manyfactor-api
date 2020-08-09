import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import Mailgun = require("mailgun-js");
import * as yub from 'yub';

import { CredentialsService } from "../services/CredentialsService";
import { fidoResponseToCredentials } from "../utils/fido2-utils";
import { MailgunService } from '../services/MailgunService';

export interface YubVerifyResponse {
    t: Date;
    otp: string;
    nonce: string;
    sl: string;
    status: 'OK' | 'BAD_OTP' | 'REPLAYED_OTP' ;
    signatureVerified: boolean;
    nonceVerified: boolean;
    identity: string;
    serial: number;
    valid: boolean;
}

interface FIDOCredentials {
    credentialId: string;
    signCount: number;
    publicKey: string;
};

@boundClass
export class CredentialsController {
    private readonly credentialsService: CredentialsService;
    private readonly yubClient: any = yub;
    private readonly mailgunService: MailgunService;

    constructor(credentialService: CredentialsService) {
        this.credentialsService = credentialService;
        this.mailgunService = MailgunService.getInstance();
        this.yubClient.init('56223', 'D8aZKKSW2NsqspC0to7h/cPSZ7M=');
    }

    /**
     * Create a Credential record from req.body
     */
    public async create(req: Request, res: Response, next: any) {
        const { email, firstName } = req.body;
        
        try {
            const credential = await this.credentialsService.create({
                ...req.body,
                firstName: undefined,
            });

            if (credential) {
                console.log(`sending email to ${firstName} at ${email}`);
                this.mailgunService.sendEmail(
                    email,
                    'Welcome to Manyfactor.io',
                    null,
                    null,
                    'welcome_email',
                    { firstName },
                    (_: Mailgun.Error, __: Mailgun.messages.SendResponse) => {
                        return res.send({ credential });
                    }
                );
            }
        } catch (e) {
            return res.status(400).json({ error: e.message });
        }
    }

    public async getById(req: Request, res: Response) {
        const { id } = req.params;

        try {
            const credential = await this.credentialsService.getById(id);
            return res.status(200).json({ credential });
        } catch (e) {
            return res.status(404).json({ error: e.message });
        }
    }

    public async updateById(req: Request, res: Response) {
        const { id } = req.params;
        let payload = req.body;

        // console.log('update data', req.body);
        
        try {
            const { yubOtp, fido2 } = payload;

            const yubiKeyPromise = new Promise<String>((resolve) => {
                this.yubClient.verify(yubOtp, async function(err: any, data: YubVerifyResponse) {
                    if (err) {
                        throw new Error(`YUBIKEY ERROR: ${err.message}`);
                    }
                    const yubikeyIdentifier = data.identity;
                    resolve(yubikeyIdentifier);
                });
            });
            
            const fido2Promise = new Promise<FIDOCredentials>((resolve) => {
                const [ credentialId, signCount, publicKey ] = fidoResponseToCredentials(fido2);
                resolve({
                    credentialId,
                    signCount,
                    publicKey,
                });
            });


            if (yubOtp) {
                const identity = await yubiKeyPromise;
                payload.yubOtp = undefined;           
                payload.yubikeyIdentifier = identity; 
            } else if (fido2) {
                const identity = await fido2Promise;
                payload.fidoCredentialId = identity.credentialId;
                payload.fidoPublicKey = identity.publicKey;
                payload.fidoCounter = identity.signCount;
            }

            const updated = await this.credentialsService.updateById(id, payload);
            return res.status(201).json({ credential: updated });
        } catch (e) {
            console.log('error', e);
            return res.status(404).json({ error: e.message });
        }
    }

    public async login(req: Request, res: Response) {
        const { email } = req.body;
        if (!email) {
            console.log('bad inputs.');
            return res.status(500).json({ error: 'Bad inputs' });
        }

        try {
            const credential = await this.credentialsService.getByEmail(email);
            
            if (!credential) {
                return res.status(404).json({ error: 'No such user.'});
            }

            return res.status(200).json({ credential });

        } catch (e) {
            return res.status(404).json({ error: e.message });
        }
    }

    public async forgot(req: Request, res: Response) {
        
    }
}