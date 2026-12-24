const { test } = require('node:test');
const assert = require('node:assert/strict');
const { verify } = require('jsonwebtoken');
const { start, config, signedInUser } = require('./http');

async function enrollFido(api, { user, headers }) {
    const { generateKeyPairSync, randomBytes, createHash, sign } = require('node:crypto');
    const cbor = require('cbor');
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const { x, y } = publicKey.export({ format: 'jwk' });
    // Wait for all CBOR stream chunks on Node 26.
    const key = await cbor.encodeAsync(new Map([[1, 2], [3, -7], [-1, 1],
        [-2, Buffer.from(x, 'base64url')], [-3, Buffer.from(y, 'base64url')]]));
    const id = randomBytes(32);
    const hash = data => createHash('sha256').update(data).digest();
    const rp = hash(config.rpId);
    const clientData = (type, challenge) => Buffer.from(JSON.stringify({
        type, challenge, origin: 'https://' + config.rpId,
    }));
    const options = await (await api.http('/challenges/fido2-options/' + user.id, undefined, headers)).json();
    const authData = Buffer.concat([rp, Buffer.from([65]), Buffer.alloc(21), Buffer.from([id.length]), id, key]);
    const attestationObject = await cbor.encodeAsync({ fmt: 'none', attStmt: {}, authData });
    const fido2 = { id: id.toString('base64url'), response: {
        clientDataJSON: clientData('webauthn.create', Buffer.from(options.challenge, 'base64').toString('base64url')).toString('base64url'),
        attestationObject: attestationObject.toString('base64url'),
    } };
    assert.equal((await api.http('/auth/update/' + user.credential.id, { fido2 }, headers, 'PUT')).status, 201);
    assert.equal((await api.http('/auth/update/' + user.credential.id, { fido2 }, headers, 'PUT')).status, 400);
    let count = 0;
    return async () => {
        const { publicKey } = await api.request('/challenges/fido2-challenge/' + user.credential.id);
        const client = clientData('webauthn.get', publicKey.challenge);
        const data = Buffer.concat([rp, Buffer.from([1, 0, 0, 0, ++count])]);
        const response = {
            clientDataJSON: client.toString('base64url'),
            authenticatorData: data.toString('base64url'),
            signature: sign('sha256', Buffer.concat([data, hash(client)]), privateKey).toString('base64url'),
        };
        return (invalid = false) => api.http('/challenges/fido2-challenge', {
            sub: user.id, principal: user.credential.email,
            challengeResponse: { id: fido2.id, response: invalid ? { ...response, signature: '' } : response },
        });
    };
}

async function rejected(response) {
    assert.equal(response.status, 401);
    assert.equal(response.headers.has('x-access-token'), false);
}

for (const type of ['email', 'sms', 'yubikey-otp', 'device', 'fido']) {
    test(type + ' Login Challenges expire, issue one session and lapse on Auth Factor changes', async t => {
        const deliveries = new Map();
        const api = await start(t, {
            sms: async (to, body) => deliveries.set(to, body.split(' ')[0]),
            push: async message => deliveries.set(message.token, message.notification.body.split(' ')[0]),
            verifyOtp: async otp => otp === 'invalid' ? '' : 'enrolled-identifier',
        });
        const owner = await signedInUser(api);
        const { user, headers } = owner;
        const { email, id } = user.credential;
        const change = async fields => {
            assert.equal((await api.http('/auth/update/' + id, fields, headers, 'PUT')).status, 201);
        };
        const { device } = await (await api.http('/devices', { firebaseToken: 'phone' }, headers)).json();
        await change({ sms: '2025550123', deviceId: device.id, yubOtp: 'enroll' });
        assert.deepEqual(await api.request('/auth/signin', { email }), {
            credential: { id, email, user: { id: user.id, preferredLoginMethod: 'email' } },
        });

        let pushToken = 'phone';
        const begin = type === 'fido' ? await enrollFido(api, owner) : async () => {
            deliveries.clear();
            api.codes.clear();
            assert.deepEqual(await api.request('/challenges/new', { type, sub: user.id }), { status: 'ok' });
            const code = {
                email: api.codes.get(email), sms: deliveries.get('+12025550123'),
                device: deliveries.get(pushToken), 'yubikey-otp': type,
            }[type];
            assert.ok(code);
            return (invalid = false) => api.http('/challenges/validate', {
                sub: user.id, principal: email,
                challengeResponse: invalid && type !== 'yubikey-otp' ? 'invalid' : code,
                yubotp: invalid ? 'invalid' : 'verify',
            });
        };

        const validate = await begin();
        await rejected(await validate(true));
        api.advance(299999);
        const results = await Promise.all([validate(), validate()]);
        assert.deepEqual(results.map(r => r.status).sort(), [200, 401]);
        await rejected(results.find(r => r.status === 401));
        const token = results.find(r => r.ok).headers.get('x-access-token');
        const claims = verify(token, config.jwtSecret, {
            algorithms: ['HS256'], clockTimestamp: Math.floor(api.now() / 1000),
        });
        assert.equal(claims.sub, user.id);
        await rejected(await validate());

        const expired = await begin();
        api.advance(300000);
        await rejected(await expired());

        const pending = await begin();
        // Change a different factor so the old proof is otherwise still valid.
        await change(type === 'sms' ? { deviceId: null } : { sms: null });
        await rejected(await pending());

        if (type === 'device') {
            const path = '/devices/' + device.id;
            const beforeRotation = await begin();
            assert.equal((await api.http(path, { firebaseToken: 'replacement' }, headers, 'PUT')).status, 201);
            await rejected(await beforeRotation());
            pushToken = 'replacement';
            const beforeDeletion = await begin();
            assert.equal((await api.http(path, undefined, headers, 'DELETE')).status, 204);
            await rejected(await beforeDeletion());
        }
    });
}
