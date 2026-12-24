import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { Credential } from '../entity/Credential';
import { hotp } from 'otplib';
import { AppConfig, Providers } from '../providers';
import { Fido2 } from '../utils/fido2-utils';

import { ChallengeService } from "../services/ChallengeService";
import { ChallengeType } from "../enums/ChallengeType";
import { CredentialsService } from "../services/CredentialsService";

import { NotificationService } from "../services/NotificationService";
import { FirebaseMessage } from "../models/FirebaseMessage";

@boundClass
export class ChallengeController {
    constructor(
        private readonly challengeService: ChallengeService,
        private readonly credentialsService: CredentialsService,
        private readonly notificationService: NotificationService,
        private readonly providers: Pick<Providers, 'sms' | 'email' | 'verifyOtp'>,
        private readonly config: AppConfig,
        private readonly fido: Fido2,
        private readonly issue: (res: Response, sub: string, principal: string) => Response,
    ) {}

    private destination(type: ChallengeType, factor: Credential) {
        switch (type) {
            case ChallengeType.EMAIL: return factor.email;
            case ChallengeType.SMS: return factor.sms;
            case ChallengeType.DEVICE: return factor.deviceId;
            case ChallengeType.YUBIKEYOTP: return factor.yubikeyIdentifier && factor.email;
            case ChallengeType.FIDO: return factor.fidoPublicKey && factor.fidoCredentialId && factor.email;
        }
    }

    public async create(req: Request, res: Response) {
        const { type, sub } = req.body;
        if (!z.uuid().safeParse(sub).success || type === ChallengeType.FIDO) return res.sendStatus(400);
        const factor = await this.credentialsService.forUser(sub);
        const destination = factor && this.destination(type, factor);
        if (!destination || (req.body.destination !== undefined && req.body.destination !== destination)) {
            return res.sendStatus(400);
        }
        const hotpCounter = randomInt(2 ** 31);
        const challenge = type === ChallengeType.YUBIKEYOTP ? type : hotp.generate(this.config.hotpSecret, hotpCounter);
        const record = await this.challengeService.create({ type, destination, sub: factor.user.id, challenge, hotpCounter });
        const body = challenge + ' is your Manyfactor.io One Time Password';
        try {
            if (type === ChallengeType.EMAIL) {
                await this.providers.email(destination, 'Your Manyfactor.io One Time Password', body);
            } else if (type === ChallengeType.SMS) {
                await this.providers.sms('+1' + destination, body);
            } else if (type === ChallengeType.DEVICE) {
                await this.notificationService.sendMessage(destination, factor.user.id, new FirebaseMessage(body, 'Manyfactor.io Authentication'));
            }
        } catch {
            await this.challengeService.consume(record, factor);
            return res.sendStatus(502);
        }
        return res.json({ status: 'ok' });
    }

    public async validate(req: Request, res: Response) {
        const { sub, principal, challengeResponse, yubotp } = req.body;
        const failed = () => res.status(401).json({ status: 'failed' });
        if (!z.uuid().safeParse(sub).success || typeof challengeResponse !== 'string') return failed();
        const record = await this.challengeService.get(sub);
        if (!record || record.type === 'enrollment' || record.type === ChallengeType.FIDO || challengeResponse !== record.challenge) return failed();
        const factor = await this.credentialsService.forUser(sub);
        if (!factor || this.destination(record.type, factor) !== record.destination ||
            (principal !== record.destination && principal !== factor.email)) return failed();
        if (record.type === ChallengeType.YUBIKEYOTP) {
            if (!yubotp || typeof yubotp !== 'string') return failed();
            const identity = await this.providers.verifyOtp(yubotp).catch(() => '');
            if (!identity || identity !== factor.yubikeyIdentifier) return failed();
        } else if (!hotp.check(challengeResponse, this.config.hotpSecret, record.hotpCounter)) {
            return failed();
        }
        if (!await this.challengeService.consume(record, factor)) return failed();
        return this.issue(res, record.sub, record.destination);
    }

    public async getFido2EnrollmentOptions(req: Request, res: Response) {
        return res.json(await this.fido.enrollmentOptions(res.locals.jwt.sub));
    }

    public async getFido2ChallengeOptions(req: Request, res: Response) {
        if (!z.uuid().safeParse(req.params.challengeId).success) return res.sendStatus(404);
        const factor = await this.credentialsService.getById(req.params.challengeId);
        if (!factor?.user || !this.destination(ChallengeType.FIDO, factor)) return res.sendStatus(404);
        const options = await this.fido.assertionOptions();
        const { challenge } = options;
        await this.challengeService.create({
            challenge, destination: factor.email, sub: factor.user.id, type: ChallengeType.FIDO, hotpCounter: 0,
        });
        return res.json({ publicKey: {
            ...options, challenge, allowCredentials: [{ id: factor.fidoCredentialId, type: 'public-key' }],
        } });
    }

    public async validateFido2ChallengeResponse(req: Request, res: Response) {
        const { sub, principal, challengeResponse } = req.body;
        if (!z.uuid().safeParse(sub).success) return res.sendStatus(401);
        const record = await this.challengeService.get(sub);
        if (record?.type !== ChallengeType.FIDO || principal !== record.destination) return res.sendStatus(401);
        const factor = await this.credentialsService.forUser(sub);
        if (!factor || this.destination(record.type, factor) !== principal ||
            challengeResponse?.id !== factor.fidoCredentialId) return res.sendStatus(401);
        let counter: number;
        try {
            counter = await this.fido.verify(factor, record.challenge, challengeResponse);
        } catch {
            return res.sendStatus(401);
        }
        if (!await this.challengeService.consume(record, factor, counter)) return res.sendStatus(401);
        return this.issue(res, record.sub, record.destination);
    }
}
