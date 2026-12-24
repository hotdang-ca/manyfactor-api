const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { createApp } = require('../dist/router');

const unexpected = async () => { throw new Error('Unexpected provider call'); };
const providers = {
    sms: unexpected, email: unexpected, push: unexpected, verifyOtp: unexpected,
    available: unexpected, purchase: unexpected, release: unexpected,
};
const config = { jwtSecret: randomUUID(), hotpSecret: randomUUID(), rpId: 'localhost', orderRecipients: [], orderSenders: [] };

async function start(t, fakes = {}) {
    const { database } = require('../dist/database');
    const url = require('../scripts/test-db.cjs').testDatabaseUrl();
    const schema = 'test_' + randomUUID().replaceAll('-', '');
    const db = await database(url, schema).initialize();
    t.after(async () => {
        try {
            await db.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
        } finally {
            await db.destroy();
        }
    });
    await db.query('CREATE SCHEMA "' + schema + '"');
    const [active] = await db.query('SELECT current_schema() AS name');
    assert.equal(active.name, schema);
    await db.runMigrations();
    let time = Date.UTC(2026, 0, 1);
    const codes = new Map();
    const email = async (to, subject, text) => codes.set(to, text.split(' ')[0]);
    const app = createApp(db.manager, config, { ...providers, email, ...fakes }, () => time);
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => {
        server.close(resolve);
        server.closeAllConnections();
    }));
    const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
    async function http(path, body, headers = {}, method = body ? 'POST' : 'GET') {
        return fetch(base + path, {
            method,
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(5000),
        });
    }
    async function request(path, body) {
        const response = await http(path, body);
        assert.equal(response.status, 200);
        return response.json();
    }
    return { codes, request, http, advance(ms) { time += ms; } };
}

test('GET /api/v1/health reports readiness', async t => {
    const { request } = await start(t);
    assert.deepEqual(await request('/health'), { status: 'ok' });
});

const signup = (email = 'member@example.org') => ({ email, firstName: 'Test', lastName: 'User' });

test('atomic signup creates one User with an email Auth Factor and public sign-in metadata', async t => {
    const { http, request } = await start(t);
    const data = signup();
    // PostgreSQL cannot persist a NUL in the User name. The email must remain available.
    assert.equal((await http('/auth/signup', { ...data, firstName: 'invalid\0name' })).status, 400);
    const { user } = await request('/auth/signup', data);
    assert.ok(user.id && user.credential.id);
    assert.equal(user.credential.email, data.email);
    assert.equal((await http('/auth/signup', data)).status, 409);
    assert.deepEqual(await request('/auth/signin', { email: data.email }), {
        credential: { id: user.credential.id, email: data.email, user: { id: user.id, preferredLoginMethod: 'email' } },
    });
});

async function signedInUser(api, email = signup().email) {
    const { user } = await api.request('/auth/signup', signup(email));
    const challenge = { type: 'email', destination: email, sub: user.id };
    assert.deepEqual(await api.request('/challenges/new', challenge), { status: 'ok' });
    const proof = { principal: email, sub: user.id, challengeResponse: api.codes.get(email) };
    const response = await api.http('/challenges/validate', proof);
    assert.equal(response.status, 200);
    const headers = { 'X-Access-Token': response.headers.get('X-Access-Token') };
    assert.ok(headers['X-Access-Token']);
    return { user, headers, challenge, proof };
}

async function denied(response) {
    assert.equal(response.headers.has('x-access-token'), false);
    assert.ok([400, 401, 403, 404].includes(response.status));
}

test('email Login Challenges bind the User, expire after five minutes and issue one session', async t => {
    const api = await start(t);
    const { http, request, advance } = api;
    const { user, headers, challenge, proof } = await signedInUser(api);
    const validate = body => http('/challenges/validate', body);
    await denied(await validate(proof));
    await denied(await http('/challenges/new', { ...challenge, destination: 'other@example.org' }));
    await request('/challenges/new', challenge);
    proof.challengeResponse = api.codes.get(proof.principal);
    await denied(await validate({ ...proof, challengeResponse: 'invalid' }));
    await denied(await validate({ ...proof, sub: randomUUID() }));
    advance(300000);
    await denied(await validate(proof));
    await request('/challenges/new', challenge);
    proof.challengeResponse = api.codes.get(proof.principal);
    const results = await Promise.all([validate(proof), validate(proof)]);
    assert.equal(results.filter(r => r.status === 200).length, 1);
    await denied(results.find(r => r.status !== 200));
    assert.equal((await http('/users/' + user.id, undefined, headers)).status, 200);
    advance(25 * 60000);
    assert.equal((await http('/users', undefined, headers)).status, 401);
    await denied(await http('/challenges/fido2-challenge', {}));
});

test('CORS allows and exposes the session header', async t => {
    const { http } = await start(t);
    const headers = { Origin: 'https://example.org', 'Access-Control-Request-Headers': 'x-access-token' };
    const preflight = await http('/users', undefined, headers, 'OPTIONS');
    assert.match(preflight.headers.get('access-control-allow-headers'), /x-access-token/i);
    assert.match((await http('/health', undefined, headers)).headers.get('access-control-expose-headers'), /x-access-token/i);
});

test('an email Redirect forwards via the fake SMS provider without logging the message', async t => {
    const deliveries = [];
    const api = await start(t, {
        sms: async (to, body) => {
            deliveries.push({ to, body });
            return { body };
        },
    });
    const { user, headers } = await signedInUser(api);
    const { request } = api;
    const source = 'redirect@example.org';
    assert.equal((await api.http('/users/' + user.id + '/redirects', {
        source, sourceType: 'email', destinationType: 'sms', destination: '2025550123',
    }, headers)).status, 200);
    const log = t.mock.method(console, 'log', () => {});
    const body = randomUUID();
    await request('/webhooks/incoming-email', { to: source, from: 'sender@example.org', body });
    assert.equal(deliveries.length, 1);
    assert.equal(deliveries[0].to, '+12025550123');
    assert.ok(deliveries[0].body.includes(body));
    assert.ok(!log.mock.calls.some(call => JSON.stringify(call.arguments).includes(body)));
});

test('an invalid Yubico OTP returns the existing failed Login Challenge response', async t => {
    const api = await start(t, {
        verifyOtp: async otp => otp === 'enroll' ? 'identifier' : '',
    });
    const { user, headers } = await signedInUser(api);
    const { id, email } = user.credential;
    assert.equal((await api.http('/auth/update/' + id, { yubOtp: 'enroll' }, headers, 'PUT')).status, 201);
    await api.request('/challenges/new', { type: 'yubikey-otp', destination: email, sub: user.id });
    const response = await api.http('/challenges/validate', {
        principal: email, sub: user.id, challengeResponse: 'yubikey-otp', yubotp: 'invalid',
    });
    assert.equal(response.headers.has('x-access-token'), false);
    assert.equal(response.status, 401);
    assert.equal((await response.json()).status, 'failed');
});

test('number search reports an unavailable provider and keeps serving requests', async t => {
    const api = await start(t, {
        available: async () => { throw new Error('Provider unavailable'); },
    });
    const { headers } = await signedInUser(api);
    const { request } = api;
    const response = await api.http('/numbers/any', undefined, headers);
    assert.equal(response.status, 502);
    assert.deepEqual(await request('/health'), { status: 'ok' });
});

test('a rejected route returns a generic error and leaves the API running', async t => {
    const api = await start(t);
    const { request } = api;
    const { headers } = await signedInUser(api);
    const response = await api.http('/devices/invalid-uuid', undefined, headers);
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: 'Internal server error' });
    assert.deepEqual(await request('/health'), { status: 'ok' });
});

test('protected routes require a session and profile and Auth Factor changes require ownership', async t => {
    const api = await start(t);
    const { http } = api;
    const { user, headers } = await signedInUser(api);
    const other = await signedInUser(api, 'other@example.org');
    const profile = '/users/' + user.id;
    const factor = '/auth/update/' + user.credential.id;
    const options = '/challenges/fido2-options/' + user.id;
    for (const path of ['/users', profile, profile + '/redirects', '/redirects/' + user.id, options,
        '/devices/' + randomUUID(), '/numbers/any', '/numbers/shortcode/123', '/webhooks', '/webhooks/' + randomUUID()]) {
        assert.equal((await http(path)).status, 401, path);
    }
    for (const [method, path] of [
        ['PUT', profile], ['PUT', factor], ['POST', '/devices'], ['POST', '/redirects'],
        ['POST', profile + '/redirects'], ['POST', '/numbers/purchase/123'], ['DELETE', '/numbers/123'],
        ['DELETE', profile + '/redirects/123'], ['DELETE', '/webhooks/123'], ['PUT', '/devices/123'],
        ['DELETE', '/devices/123'], ['PUT', '/redirects/123'], ['DELETE', '/redirects/123'],
    ]) assert.equal((await http(path, {}, {}, method)).status, 401, path);
    for (const path of [profile, options, profile + '/redirects', '/redirects/' + user.id]) {
        assert.equal((await http(path, undefined, headers)).status, 200);
        assert.ok([403, 404].includes((await http(path, undefined, other.headers)).status));
    }
    for (const [path, body] of [[profile, { firstName: 'Updated' }], [factor, { sms: '2025550123' }]]) {
        assert.ok([403, 404].includes((await http(path, body, other.headers, 'PUT')).status));
        assert.equal((await http(path, body, headers, 'PUT')).status, 201);
    }
    const { users } = await (await http('/users', undefined, headers)).json();
    assert.deepEqual(users.map(u => u.id), [user.id]);
    const result = await (await http(profile, undefined, headers)).json();
    assert.equal(result.user.firstName, 'Updated');
    assert.equal(result.user.credential.sms, '2025550123');
});

test('only the owner can manage a Device or enroll it as an Auth Factor', async t => {
    const api = await start(t);
    const { http } = api;
    const { user, headers } = await signedInUser(api);
    const other = await signedInUser(api, 'other@example.org');
    const { device } = await (await http('/devices', { name: 'Phone' }, headers)).json();
    const path = '/devices/' + device.id;
    for (const method of ['GET', 'PUT', 'DELETE']) {
        const response = await http(path, method === 'PUT' ? { name: 'Changed' } : undefined, other.headers, method);
        assert.equal(response.status, 404);
    }
    assert.equal((await http(path, undefined, headers)).status, 200);
    assert.equal((await http(path, { name: 'Changed' }, headers, 'PUT')).status, 201);
    const enroll = owner => http('/auth/update/' + owner.user.credential.id, { deviceId: device.id }, owner.headers, 'PUT');
    assert.equal((await enroll(other)).status, 404);
    assert.equal((await enroll({ user, headers })).status, 201);
    assert.equal((await http(path, undefined, headers, 'DELETE')).status, 204);
});

test('Redirect and inbox access follows the owner for both route forms', async t => {
    const api = await start(t);
    const { http, request } = api;
    const { user, headers } = await signedInUser(api);
    const other = await signedInUser(api, 'other@example.org');
    const data = { sourceType: 'email', source: 'in@example.org', destinationType: 'keep', destination: 'inbox' };
    const nested = '/users/' + user.id + '/redirects';
    assert.equal((await http(nested, data, other.headers)).status, 403);
    assert.equal((await http('/redirects', { ...data, user: user.id }, other.headers)).status, 403);
    const { redirect } = await (await http('/redirects', data, headers)).json();
    const path = '/redirects/' + redirect.id;
    const inbox = '/webhooks/' + redirect.id;
    const changes = { destination: 'updated' };
    assert.equal((await http(path, changes, other.headers, 'PUT')).status, 404);
    assert.equal((await http(path, undefined, other.headers, 'DELETE')).status, 404);
    assert.equal((await http('/users/' + other.user.id + path, undefined, other.headers, 'DELETE')).status, 404);
    assert.equal((await http(path, changes, headers, 'PUT')).status, 201);
    await request('/webhooks/incoming-email', { from: 'sender@example.org', to: data.source, body: 'hello' });
    const read = async path => (await http(path, undefined, headers)).json();
    const [message] = (await read('/webhooks'))[redirect.id];
    assert.deepEqual(message, { id: message.id, from: 'sender@example.org' });
    assert.deepEqual(await (await http('/webhooks', undefined, other.headers)).json(), {});
    assert.equal((await http(inbox, undefined, other.headers)).status, 404);
    const item = '/webhooks/' + message.id;
    assert.equal((await http(item, undefined, other.headers, 'DELETE')).status, 404);
    assert.deepEqual(await read(inbox), [{ ...message, body: 'hello' }]);
    assert.deepEqual(await read(inbox), []);
    await request('/webhooks/incoming-email', { from: 'sender@example.org', to: data.source, body: 'second' });
    const [second] = (await read('/webhooks'))[redirect.id];
    assert.equal((await http('/webhooks/' + second.id, undefined, headers, 'DELETE')).status, 204);
    assert.deepEqual(await read(inbox), []);
    assert.equal((await http(nested + '/' + redirect.id, undefined, headers, 'DELETE')).status, 204);
});

test('only the purchasing User can use and release a dedicated number', async t => {
    const api = await start(t, {
        purchase: async phoneNumber => ({ phoneNumber, sid: 'test' }),
        release: async sid => sid === 'test',
    });
    const { http } = api;
    const { headers } = await signedInUser(api);
    const other = await signedInUser(api, 'other@example.org');
    const source = '2025550123';
    const path = '/numbers/+1' + source;
    const purchase = '/numbers/purchase/+1' + source;
    assert.equal((await http(purchase, {}, headers)).status, 200);
    assert.equal((await http(purchase, {}, other.headers)).status, 403);
    const data = { source, sourceType: 'sms', destination: 'inbox', destinationType: 'keep' };
    assert.equal((await http('/redirects', data, other.headers)).status, 403);
    assert.equal((await http(path, undefined, other.headers, 'DELETE')).status, 404);
    const created = await http('/redirects', data, headers);
    assert.equal(created.status, 200);
    assert.equal((await http(path, undefined, headers, 'DELETE')).status, 409);
    const { redirect } = await created.json();
    assert.equal((await http('/redirects/' + redirect.id, undefined, headers, 'DELETE')).status, 204);
    assert.equal((await http(path, undefined, headers, 'DELETE')).status, 200);
});

test('an enrolled FIDO Auth Factor can complete a signed Login Challenge once', async t => {
    const { generateKeyPairSync, randomBytes, createHash, sign } = require('node:crypto');
    const cbor = require('cbor');
    const api = await start(t);
    const { user, headers } = await signedInUser(api);
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const { x, y } = publicKey.export({ format: 'jwk' });
    const key = cbor.encode(new Map([[1, 2], [3, -7], [-1, 1],
        [-2, Buffer.from(x, 'base64url')], [-3, Buffer.from(y, 'base64url')]]));
    const id = randomBytes(32);
    const hash = data => createHash('sha256').update(data).digest();
    const rp = hash(config.rpId);
    const clientData = (type, challenge) => Buffer.from(JSON.stringify({
        type, challenge, origin: 'https://' + config.rpId,
    }));
    const options = await (await api.http('/challenges/fido2-options/' + user.id, undefined, headers)).json();
    const authData = Buffer.concat([rp, Buffer.from([65]), Buffer.alloc(21), Buffer.from([id.length]), id, key]);
    const fido2 = { id: id.toString('base64url'), response: {
        clientDataJSON: clientData('webauthn.create', Buffer.from(options.challenge, 'base64').toString('base64url')).toString('base64url'),
        attestationObject: cbor.encode({ fmt: 'none', attStmt: {}, authData }).toString('base64url'),
    } };
    assert.equal((await api.http('/auth/update/' + user.credential.id, { fido2 }, headers, 'PUT')).status, 201);
    assert.equal((await api.http('/auth/update/' + user.credential.id, { fido2 }, headers, 'PUT')).status, 400);
    const { publicKey: optionsToSign } = await api.request('/challenges/fido2-challenge/' + user.credential.id);
    const client = clientData('webauthn.get', optionsToSign.challenge);
    const data = Buffer.concat([rp, Buffer.from([1, 0, 0, 0, 1])]);
    const response = {
        clientDataJSON: client.toString('base64url'),
        authenticatorData: data.toString('base64url'),
        signature: sign('sha256', Buffer.concat([data, hash(client)]), privateKey).toString('base64url'),
    };
    const validate = () => api.http('/challenges/fido2-challenge', {
        sub: user.id, principal: user.credential.email, challengeResponse: { id: fido2.id, response },
    });
    const { signature } = response;
    response.signature = '';
    await denied(await validate());
    response.signature = signature;
    const result = await validate();
    assert.equal(result.status, 200);
    assert.ok(result.headers.has('x-access-token'));
    await denied(await validate());
});

test('SMS, device and YubiKey Login Challenges use enrolled factors and the configured signing key', async t => {
    const { verify } = require('jsonwebtoken');
    const deliveries = new Map();
    const api = await start(t, {
        sms: async (to, body) => deliveries.set(to, body.split(' ')[0]),
        push: async message => deliveries.set(message.token, message.notification.body.split(' ')[0]),
        verifyOtp: async () => 'enrolled-identifier',
    });
    const { user, headers } = await signedInUser(api);
    const { device } = await (await api.http('/devices', { firebaseToken: 'phone' }, headers)).json();
    const fields = { sms: '2025550123', deviceId: device.id, yubOtp: 'enroll' };
    const update = await api.http('/auth/update/' + user.credential.id, fields, headers, 'PUT');
    assert.equal(update.status, 201);
    const { email, id } = user.credential;
    assert.deepEqual(await api.request('/auth/signin', { email }), {
        credential: { id, email, user: { id: user.id, preferredLoginMethod: 'email' } },
    });
    for (const [type, destination] of [['sms', '+12025550123'], ['yubikey-otp'], ['device', 'phone']]) {
        const start = () => api.request('/challenges/new', { type, sub: user.id });
        assert.deepEqual(await start(), { status: 'ok' });
        const validate = () => api.http('/challenges/validate', {
            sub: user.id, principal: email, challengeResponse: deliveries.get(destination) ?? type, yubotp: 'verify',
        });
        const result = await validate();
        assert.equal(result.status, 200);
        const claims = verify(result.headers.get('x-access-token'), config.jwtSecret, {
            algorithms: ['HS256'], clockTimestamp: Date.UTC(2026, 0, 1) / 1000,
        });
        assert.equal(claims.sub, user.id);
        await denied(await validate());
        await start();
        if (type === 'device') {
            assert.equal((await api.http('/devices/' + device.id, undefined, headers, 'DELETE')).status, 204);
        } else {
            api.advance(300000);
        }
        await denied(await validate());
    }
});
