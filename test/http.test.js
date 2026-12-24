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
    const app = createApp(db.manager, config, { ...providers, ...fakes }, () => time);
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => {
        server.close(resolve);
        server.closeAllConnections();
    }));
    const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
    async function http(path, body, headers = {}) {
        return fetch(base + path, {
            method: body ? 'POST' : 'GET',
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
    return { request, http, advance(ms) { time += ms; } };
}

test('GET /api/v1/health reports readiness', async t => {
    const { request } = await start(t);
    assert.deepEqual(await request('/health'), { status: 'ok' });
});

test('a User can be created with an email Auth Factor and read back', async t => {
    const { request } = await start(t);
    const email = 'test@example.org';
    const { credential } = await request('/auth/new', { email });
    assert.ok(credential.id);
    const { user } = await request('/users', { firstName: 'Test', lastName: 'User', credential: credential.id });
    assert.ok(user.id);
    const result = await request('/users/' + user.id);
    assert.equal(result.user.credential.email, email);
    assert.equal(result.user.credential.id, credential.id);
    assert.equal(result.user.preferredLoginMethod, 'email');
});

test('email Login Challenge uses the injected provider and sessions follow the app clock', async t => {
    const outbox = [];
    const { http, request, advance } = await start(t, {
        email: async (to, subject, text) => outbox.push({ to, text }),
    });
    const principal = 'member@example.org';
    const sub = randomUUID();
    await request('/challenges/new', { type: 'email', destination: principal, sub });
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].to, principal);
    const challengeResponse = outbox[0].text.split(' ')[0];
    const response = await http('/challenges/validate', { principal, sub, challengeResponse });
    assert.equal(response.status, 200);
    const headers = { 'X-Access-Token': response.headers.get('X-Access-Token') };
    assert.equal((await http('/users', undefined, headers)).status, 200);
    advance(30 * 60 * 1000);
    assert.equal((await http('/users', undefined, headers)).status, 401);
});

test('an email Redirect forwards via the fake SMS provider without logging the message', async t => {
    const deliveries = [];
    const { request } = await start(t, {
        sms: async (to, body) => {
            deliveries.push({ to, body });
            return { body };
        },
    });
    const { credential } = await request('/auth/new', { email: 'owner@example.org' });
    const { user } = await request('/users', { firstName: 'Test', lastName: 'Owner', credential: credential.id });
    const source = 'redirect@example.org';
    await request('/users/' + user.id + '/redirects', {
        source, sourceType: 'email', destinationType: 'sms', destination: '2025550123',
    });
    const log = t.mock.method(console, 'log', () => {});
    const body = randomUUID();
    await request('/webhooks/incoming-email', { to: source, from: 'sender@example.org', body });
    assert.equal(deliveries.length, 1);
    assert.equal(deliveries[0].to, '+12025550123');
    assert.ok(deliveries[0].body.includes(body));
    assert.ok(!log.mock.calls.some(call => JSON.stringify(call.arguments).includes(body)));
});

test('an invalid Yubico OTP returns the existing failed Login Challenge response', async t => {
    const { request, http } = await start(t, {
        verifyOtp: async () => { throw new Error('Invalid OTP'); },
    });
    const principal = 'member@example.org';
    await request('/challenges/new', { type: 'yubikey-otp', destination: principal, sub: randomUUID() });
    const response = await http('/challenges/validate', {
        principal, challengeResponse: 'yubikey-otp', yubotp: 'invalid',
    });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).status, 'failed');
});

test('number search reports an unavailable provider and keeps serving requests', async t => {
    const { http, request } = await start(t, {
        available: async () => { throw new Error('Provider unavailable'); },
    });
    const response = await http('/numbers/any');
    assert.equal(response.status, 502);
    assert.deepEqual(await request('/health'), { status: 'ok' });
});

test('a rejected route returns a generic error and leaves the API running', async t => {
    const { http, request } = await start(t);
    const response = await http('/devices/invalid-uuid');
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: 'Internal server error' });
    assert.deepEqual(await request('/health'), { status: 'ok' });
});
