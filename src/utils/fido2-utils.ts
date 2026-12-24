import { Credential } from '../entity/Credential';
import { ChallengeService } from '../services/ChallengeService';
const { Fido2Lib } = require('fido2-lib');

interface BrowserCredential {
    id: string;
    response: unknown;
}

function decodeId({ id, response }: BrowserCredential) {
    return { rawId: Uint8Array.from(Buffer.from(id, 'base64url')).buffer, response };
}

export class Fido2 {
    private readonly lib: any;

    constructor(private readonly rpId: string, private readonly challenges: ChallengeService) {
        this.lib = new Fido2Lib({
            timeout: 60000, rpId, rpName: 'Manyfactor.io', attestation: 'none',
            cryptoParams: [-7], authenticatorAttachment: 'cross-platform',
            authenticatorUserVerification: 'discouraged',
        });
    }

    private expectations(challenge: string) {
        return { challenge, origin: 'https://' + this.rpId, rpId: this.rpId, factor: 'either' };
    }

    async enrollmentOptions(sub: string) {
        const options = await this.lib.attestationOptions();
        const challenge = Buffer.from(options.challenge).toString('base64url');
        await this.challenges.create({ type: 'enrollment', sub, destination: sub, challenge, hotpCounter: 0 });
        return { ...options, challenge, user: { id: sub, name: sub, displayName: 'You' } };
    }

    async enroll(factor: Credential, response: BrowserCredential) {
        const record = await this.challenges.get(factor.user.id);
        if (record?.type !== 'enrollment') throw new Error('Missing enrollment');
        const result = await this.lib.attestationResult(decodeId(response), this.expectations(record.challenge));
        if (!await this.challenges.consume(record, factor)) throw new Error('Expired enrollment');
        return {
            fidoCredentialId: response.id,
            fidoPublicKey: result.authnrData.get('credentialPublicKeyPem'),
            fidoCounter: String(result.authnrData.get('counter')),
        };
    }

    async assertionOptions() {
        const options = await this.lib.assertionOptions();
        return { ...options, challenge: Buffer.from(options.challenge).toString('base64url') };
    }

    async verify(factor: Credential, challenge: string, response: BrowserCredential): Promise<number> {
        const result = await this.lib.assertionResult(decodeId(response), {
            ...this.expectations(challenge), publicKey: factor.fidoPublicKey,
            prevCounter: Number(factor.fidoCounter), userHandle: factor.user.id,
        });
        return result.authnrData.get('counter');
    }
}
