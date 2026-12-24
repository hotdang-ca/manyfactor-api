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
    const url = process.env.TEST_DATABASE_URL;
    assert.ok(url && new URL(url).pathname.endsWith('_test'), 'Set TEST_DATABASE_URL to a dedicated *_test database');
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
    await db.runMigrations();
    let time = Date.UTC(2026, 0, 1);
    const app = createApp(db.manager, config, { ...providers, ...fakes }, () => time);
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
    async function http(path, body, headers = {}) {
        return fetch(base + path, {
            method: body ? 'POST' : 'GET',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify(body),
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
