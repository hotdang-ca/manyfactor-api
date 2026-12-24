const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { trackPayload } = require('./confidentiality');
const { start, signup, signedInUser, denied } = require('./http');

test('GET /api/v1/health reports readiness', async t => {
    const { request } = await start(t);
    assert.deepEqual(await request('/health'), { status: 'ok' });
});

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
        name: 'Payroll', source, sourceType: 'email', destinationType: 'sms', destination: '2025550123',
    }, headers)).status, 200);
    const { marker: body, assertConfidential } = trackPayload(t, api.db);
    await request('/webhooks/incoming-email', { to: source, from: 'sender@example.org', body });
    assert.equal(deliveries.length, 1);
    assert.equal(deliveries[0].to, '+12025550123');
    assert.ok(deliveries[0].body.includes(body));
    await assertConfidential();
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
    const data = { name: 'QuickBooks', sourceType: 'email', source: 'in@example.org', destinationType: 'keep', destination: 'inbox' };
    const nested = '/users/' + user.id + '/redirects';
    assert.equal((await http(nested, data, other.headers)).status, 403);
    assert.equal((await http('/redirects', { ...data, user: user.id }, other.headers)).status, 403);
    const { redirect } = await (await http('/redirects', data, headers)).json();
    const path = '/redirects/' + redirect.id;
    const inbox = '/webhooks/' + redirect.id;
    const changes = { name: 'BankCorp Wire', destination: 'updated' };
    assert.equal((await http(path, changes, other.headers, 'PUT')).status, 404);
    assert.equal((await http(path, undefined, other.headers, 'DELETE')).status, 404);
    assert.equal((await http('/users/' + other.user.id + path, undefined, other.headers, 'DELETE')).status, 404);
    assert.equal((await http(path, changes, headers, 'PUT')).status, 201);
    await request('/webhooks/incoming-email', { from: 'sender@example.org', to: data.source, body: 'hello' });
    const read = async path => (await http(path, undefined, headers)).json();
    const [message] = (await read('/webhooks'))[redirect.id];
    assert.deepEqual(message, { id: message.id, name: 'BankCorp Wire', from: 'sender@example.org' });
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
    const data = { name: 'Payroll', source, sourceType: 'sms', destination: 'inbox', destinationType: 'keep' };
    assert.equal((await http('/redirects', data, other.headers)).status, 403);
    assert.equal((await http(path, undefined, other.headers, 'DELETE')).status, 404);
    const created = await http('/redirects', data, headers);
    assert.equal(created.status, 200);
    assert.equal((await http(path, undefined, headers, 'DELETE')).status, 409);
    const { redirect } = await created.json();
    assert.equal((await http('/redirects/' + redirect.id, undefined, headers, 'DELETE')).status, 204);
    assert.equal((await http(path, undefined, headers, 'DELETE')).status, 200);
});

test('Redirects require a name on create and update and retain the trimmed name', async t => {
    const api = await start(t);
    const { user, headers } = await signedInUser(api);
    const data = { sourceType: 'email', source: 'in@example.org', destinationType: 'keep', destination: 'inbox' };
    const create = name => api.http('/redirects', { ...data, name }, headers);
    for (const name of [undefined, ' \t ']) assert.equal((await create(name)).status, 400);
    const { redirect } = await (await create(' QuickBooks Online ')).json();
    assert.equal(redirect.name, 'QuickBooks Online');
    const update = name => api.http('/redirects/' + redirect.id, { name }, headers, 'PUT');
    for (const name of [undefined, ' \t ']) assert.equal((await update(name)).status, 400);
    assert.equal((await (await update(' BankCorp Wire ')).json()).redirect.name, 'BankCorp Wire');
    const list = await api.http('/users/' + user.id + '/redirects', undefined, headers);
    assert.equal((await list.json()).redirects[0].name, 'BankCorp Wire');
});

test('legacy Redirects keep their routing and gain visible names on upgrade', async t => {
    const api = await start(t);
    const { user, headers } = await signedInUser(api);
    // Recreate the legacy column layout in this test's isolated schema.
    await api.db.query('ALTER TABLE redirect DROP COLUMN name');
    await api.db.query('DELETE FROM migrations WHERE name = $1', ['RedirectName1798150000003']);
    const existing = await api.db.query(`INSERT INTO redirect (source, "sourceType", destination, "destinationType", "userId")
        VALUES ($1, 'email', 'inbox', 'keep', $3), ($2, 'email', 'inbox', 'keep', $3) RETURNING id, source`,
    ['billing@example.org', ' \t\n', user.id]);
    await api.db.runMigrations();
    const list = await api.http('/users/' + user.id + '/redirects', undefined, headers);
    const { redirects } = await list.json();
    for (const { id, source } of existing) {
        const redirect = redirects.find(row => row.id === id);
        assert.equal(redirect.source, source);
        assert.equal(redirect.destination, 'inbox');
        assert.equal(redirect.name, source.trim() || 'Redirect ' + id);
    }
});
