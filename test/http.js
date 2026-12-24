const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { InMemoryStoreService } = require('../dist/services/InMemoryStoreService');
const { createApp } = require('../dist/router');

const unexpected = async () => { throw new Error('Unexpected provider call'); };
const providers = {
    sms: unexpected, email: unexpected, push: unexpected, verifyOtp: unexpected,
    available: unexpected, purchase: unexpected, release: unexpected,
};
const config = { jwtSecret: randomUUID(), hotpSecret: randomUUID(), rpId: 'localhost', orderRecipients: [], orderSenders: [] };

function start(t, fakes = {}, settings = {}) {
    return startApp(t, fakes, settings, db => db.runMigrations());
}

function startBeforeMigration(t, name) {
    return startApp(t, {}, {}, async db => {
        const { MigrationExecutor } = require('typeorm');
        const executor = new MigrationExecutor(db);
        const pending = await executor.getPendingMigrations();
        const boundary = pending.findIndex(migration => migration.name === name);
        assert.notEqual(boundary, -1, `Unknown migration: ${name}`);
        for (const migration of pending.slice(0, boundary)) {
            await executor.executeMigration(migration);
        }
    });
}

async function startApp(t, fakes, settings, migrate) {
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
    await migrate(db);
    let time = Date.UTC(2026, 0, 1);
    const codes = new Map();
    const email = async (to, subject, text) => codes.set(to, text.split(' ')[0]);
    let app, base, server, payloads;
    function close() {
        return new Promise(resolve => {
            server.close(resolve);
            server.closeAllConnections();
        });
    }
    async function restart() {
        if (server) await close();
        payloads = new InMemoryStoreService(() => time);
        app = createApp(db.manager, { ...config, ...settings }, { ...providers, email, ...fakes }, () => time, payloads);
        server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
        base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
    }
    await restart();
    t.after(close);
    async function http(path, body, headers = {}, method = body ? 'POST' : 'GET') {
        return fetch(base + path, {
            method,
            headers: { 'Content-Type': 'application/json', ...headers },
            body: typeof body === 'string' ? body : JSON.stringify(body),
            signal: AbortSignal.timeout(5000),
        });
    }
    async function request(path, body) {
        const response = await http(path, body);
        assert.equal(response.status, 200);
        return response.json();
    }
    // Only the coverage check needs the Express 4 route inventory.
    function registeredRoutes() {
        return app._router.stack.flatMap(({ route, name }) => {
            assert.notEqual(name, 'router', 'Include mounted routers in the coverage inventory');
            if (!route) return [];
            return Object.keys(route.methods).map(method =>
                method.toUpperCase() + ' ' + route.path.replace(/^\/api\/v1/, '').replace(/\/$/, ''));
        });
    }
    return { db, restart, payload: id => payloads.get(id), codes, request, http, registeredRoutes, now: () => time, advance(ms) { time += ms; } };
}

const signup = (email = 'member@example.org') => ({ email, firstName: 'Test', lastName: 'User' });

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

module.exports = { start, startBeforeMigration, config, signup, signedInUser, denied };
