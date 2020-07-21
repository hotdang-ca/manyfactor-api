import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import * as yub from 'yub';

import { CredentialsService } from "../services/CredentialsService";
import { fidoResponseToCredentials } from "../utils/fido2-utils";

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

    constructor(credentialService: CredentialsService) {
        this.credentialsService = credentialService;

        this.yubClient.init('56223', 'D8aZKKSW2NsqspC0to7h/cPSZ7M=');
    }

    /**
     * Create a Credential record from req.body
     */
    public async create(req: Request, res: Response, next: any) {
        try {
            const credential = await this.credentialsService.create(req.body);
            return res.send({ credential });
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

        console.log('update data', req.body);
        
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
                console.log('identity: ', identity);
                // TODO: store identity, get updated credential and return

                // Don't actually return here... update, and return normally
                return res.status(200).json({ credential: {} });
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
        // const { email } = req.body;
        
        // if (!email) {
        //     return res.status(400).json({ error: 'You must specify a principal' });
        // }

        // // TODO: use mailgun to send out password reset URL
        // try {
        //     const resetToken = await this.credentialsService.forgot(email);
        //     const { identifier, id } = resetToken;
            
        //     // send mail
        //     const data: Mailgun.messages.SendData = {
        //         from: 'Gradfor <gradfor@mg.hotdang.ca>',
        //         to: identifier,
        //         subject: 'Help with your Password reset',
        //         text: `Hey! Gradfor here. Someone has requested a password reset. If this was you, simply click here:\n\nhttps://gradfor.hotdang.ca/reset/${id}\n\nIf this was not you, please disregard this email.\n\n - The team at Gradfor`,
        //     };
            
        //     this.mailgunApi.messages().send(data, (error: Mailgun.Error, body: Mailgun.messages.SendResponse) => {
        //         if (!error) {
        //             console.log(`issued reset token ${identifier} to ${id}`);
        //             return res.status(200).json({ id });
        //         }
                
        //         console.error('Error sending mail: ', error.message);
        //         return res.status(error.statusCode).json(error);
        //     });
        // } catch (e) {
        //     return res.status(401).json({ error: e.message });
        // }
    }
}