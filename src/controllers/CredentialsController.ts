import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import { Providers } from '../providers';

import { DeviceService } from '../services/DeviceService';
import { Credential } from '../entity/Credential';
import { z } from 'zod';
import { CredentialsService, factorProfile } from "../services/CredentialsService";
import { Fido2 } from "../utils/fido2-utils";

@boundClass
export class CredentialsController {
    constructor(private readonly credentialsService: CredentialsService,
                private readonly fido: Fido2,
                private readonly devices: DeviceService,
                private readonly providers: Pick<Providers, 'verifyOtp'>) {}

    public async updateById(req: Request, res: Response) {
        const factor = await this.credentialsService.forUser(res.locals.jwt.sub);
        if (!factor || factor.id !== req.params.id) return res.sendStatus(404);
        const input = z.object({
            deviceId: z.uuid().nullable(),
            sms: z.string().regex(/^[0-9]{10}$/).nullable(),
            email: z.email(),
            yubOtp: z.string().min(1),
            fido2: z.object({ id: z.string(), response: z.object({
                attestationObject: z.string(), clientDataJSON: z.string(),
            }) }),
        }).partial().safeParse(req.body);
        if (!input.success || !Object.keys(input.data).length) return res.sendStatus(400);
        const { yubOtp, fido2, ...fields } = input.data;
        if (fields.deviceId && !await this.devices.getById(fields.deviceId, factor.user.id)) {
            return res.sendStatus(404);
        }
        const changes: Partial<Credential> = fields;
        try {
            if (yubOtp) {
                changes.yubikeyIdentifier = await this.providers.verifyOtp(yubOtp);
                if (!changes.yubikeyIdentifier) return res.sendStatus(400);
            }
            if (fido2) {
                Object.assign(changes, await this.fido.enroll(factor, fido2));
            }
            const updated = await this.credentialsService.update(factor, changes);
            return res.status(201).json({ credential: factorProfile(updated) });
        } catch {
            return res.sendStatus(400);
        }
    }

    public async login(req: Request, res: Response) {
        const { email } = req.body;
        if (typeof email !== 'string' || !email) return res.sendStatus(400);
        const credential = await this.credentialsService.getByEmail(email);
        if (!credential?.user) return res.sendStatus(404);
        const { id, preferredLoginMethod } = credential.user;
        return res.json({ credential: { id: credential.id, email, user: { id, preferredLoginMethod } } });
    }
}
