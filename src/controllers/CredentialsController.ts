import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import { Providers } from '../providers';

import { CredentialsService } from "../services/CredentialsService";
import { fidoResponseToCredentials } from "../utils/fido2-utils";

@boundClass
export class CredentialsController {
    constructor(private readonly credentialsService: CredentialsService,
                private readonly providers: Pick<Providers, 'verifyOtp'>) {}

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

        // console.log('update data', req.body);
        
        try {
            const { yubOtp, fido2 } = payload;

            if (yubOtp) {
                payload.yubikeyIdentifier = await this.providers.verifyOtp(yubOtp);
                delete payload.yubOtp;
            } else if (fido2) {
                const [credentialId, signCount, publicKey] = fidoResponseToCredentials(fido2);
                payload.fidoCredentialId = credentialId;
                payload.fidoPublicKey = publicKey;
                payload.fidoCounter = signCount;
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
}
