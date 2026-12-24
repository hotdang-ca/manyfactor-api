const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { start, signedInUser } = require('./http');

async function inbox(t, settings) {
    const api = await start(t, {
        purchase: async phoneNumber => ({ phoneNumber, sid: 'test' }),
    }, settings);
    const { headers } = await signedInUser(api);
    async function redirect(fields = {}) {
        const data = { sourceType: 'email', source: 'in@example.org', destinationType: 'keep', destination: 'inbox', ...fields };
        const response = await api.http('/redirects', data, headers);
        assert.equal(response.status, 200);
        return (await response.json()).redirect.id;
    }
    const read = async (id = '') => (await api.http('/webhooks/' + id, undefined, headers)).json();
    const send = body => api.request('/webhooks/incoming-email', { to: 'in@example.org', from: 'sender@example.org', body });
    const records = () => api.db.query('SELECT * FROM two_factor_request ORDER BY "receivedAt"');
    return { ...api, headers, redirect, read, send, records };
}

test('held email has durable metadata and a single-use body', async t => {
    const api = await inbox(t);
    const redirectId = await api.redirect();
    const body = randomUUID();
    await api.send(body);
    const [message] = (await api.read())[redirectId];
    assert.deepEqual(await api.records(), [{
        id: message.id, redirectId, sender: 'sender@example.org', sourceType: 'email',
        receivedAt: new Date(api.now()), expiresAt: new Date(api.now() + 600000), status: 'held',
    }]);
    const reads = await Promise.all([api.read(redirectId), api.read(redirectId)]);
    assert.equal(api.payload(message.id), undefined);
    assert.deepEqual(reads.flat(), [{ ...message, body }]);
    assert.equal((await api.records())[0].status, 'delivered');
});

test('the configured TTL expires at the exact deadline', async t => {
    const api = await inbox(t, { payloadTtlMs: 20000 });
    const id = await api.redirect();
    await api.send('first');
    api.advance(19999);
    assert.equal((await api.read())[id].length, 1);
    api.advance(1);
    assert.deepEqual(await api.read(id), []);
    assert.equal((await api.records())[0].status, 'expired');
});

test('a fresh app expires missing bodies and still serves new arrivals', async t => {
    const api = await inbox(t);
    const id = await api.redirect();
    await api.send('lost');
    await api.restart();
    assert.deepEqual(await api.read(), { [id]: [] });
    assert.equal((await api.records())[0].status, 'expired');
    await api.send('new');
    assert.deepEqual((await api.read(id)).map(message => message.body), ['new']);
});

test('deletion and default ten-minute expiry both remove held messages', async t => {
    const api = await inbox(t);
    const id = await api.redirect();
    await api.send('delete');
    const [message] = (await api.read())[id];
    const remove = () => api.http('/webhooks/' + message.id, undefined, api.headers, 'DELETE');
    assert.equal((await remove()).status, 204);
    assert.equal(api.payload(message.id), undefined);
    assert.equal((await remove()).status, 404);
    assert.deepEqual(await api.read(id), []);
    await api.send('expire');
    api.advance(599999);
    assert.equal((await api.read())[id].length, 1);
    api.advance(1);
    assert.deepEqual(await api.read(), { [id]: [] });
    assert.deepEqual((await api.records()).map(row => row.status), ['expired', 'expired']);
});

test('all three webhook sources keep bodies out of PostgreSQL and application output', async t => {
    const api = await inbox(t);
    const number = '2025550123';
    assert.equal((await api.http('/numbers/purchase/+1' + number, {}, api.headers)).status, 200);
    const sms = await api.redirect({ sourceType: 'sms', source: number });
    const shared = await api.redirect({ sourceType: 'shared-sms', source: '2025550124', sharedSecondarySource: '45678' });
    const email = await api.redirect();
    const forwarded = await api.redirect({ source: 'forward@example.org', destinationType: 'email', destination: 'member@example.org' });

    let output = '';
    for (const stream of [process.stdout, process.stderr]) {
        t.mock.method(stream, 'write', chunk => { output += chunk.toString(); return true; });
    }
    const marker = randomUUID();
    assert.equal((await api.http('/webhooks/incoming-sms', {
        To: '+1' + number, From: '+12025550125', Body: marker + 'sms',
    })).status, 200);
    await api.request('/webhooks/incoming-shared-sms', { to: '2025550124', from: '45678', body: marker + 'shared' });
    await api.send(marker + 'email');
    await api.request('/webhooks/incoming-email', {
        to: 'forward@example.org', from: 'sender@example.org', body: marker + 'forward',
    });

    const tables = await api.db.query('SELECT tablename FROM pg_tables WHERE schemaname = current_schema()');
    for (const { tablename } of tables) {
        const rows = await api.db.query('SELECT * FROM "' + tablename.replaceAll('"', '""') + '"');
        assert.ok(!JSON.stringify(rows).includes(marker), tablename);
    }
    const rows = await api.records();
    for (const [id, sourceType, sender, suffix] of [
        [sms, 'sms', '+12025550125', 'sms'], [shared, 'shared-sms', '45678', 'shared'],
        [email, 'email', 'sender@example.org', 'email'],
    ]) {
        const row = rows.find(r => r.redirectId === id);
        assert.equal(row.sourceType, sourceType);
        assert.equal(row.sender, sender);
        assert.deepEqual(await api.read(id), [{ id: row.id, from: sender, body: marker + suffix }]);
    }
    assert.deepEqual(await api.read(forwarded), []);
    assert.ok(!output.includes(marker));
    assert.equal(rows.find(r => r.redirectId === forwarded)?.status, 'delivered');
});

test('malformed webhook JSON does not expose body fragments in errors or logs', async t => {
    const api = await start(t);
    let errors = '';
    t.mock.method(process.stderr, 'write', chunk => { errors += chunk.toString(); return true; });
    const response = await api.http('/webhooks/incoming-email', '{"body":private}');
    assert.equal(response.status, 400);
    assert.ok(!(await response.text()).includes('private'));
    assert.ok(!errors.includes('private'));
});

test('a failed forward leaves an expired receipt without an inbox body', async t => {
    const api = await inbox(t);
    const id = await api.redirect({ destinationType: 'sms', destination: '2025550123' });
    const response = await api.http('/webhooks/incoming-email', {
        to: 'in@example.org', from: 'sender@example.org', body: randomUUID(),
    });
    assert.equal(response.status, 500);
    assert.equal((await api.records())[0]?.status, 'expired');
    assert.deepEqual(await api.read(id), []);
});

test('a rolled-back consume leaves the body available for retry', async t => {
    const api = await inbox(t);
    const id = await api.redirect();
    await api.send('retry');
    await api.db.query("ALTER TABLE two_factor_request ADD CONSTRAINT reject_delivery CHECK (status <> 'delivered')");
    assert.equal((await api.http('/webhooks/' + id, undefined, api.headers)).status, 500);
    await api.db.query('ALTER TABLE two_factor_request DROP CONSTRAINT reject_delivery');
    assert.deepEqual((await api.read(id)).map(message => message.body), ['retry']);
});

test('the eviction timer removes an idle body without an inbox read', async t => {
    const api = await inbox(t);
    await api.redirect();
    t.mock.timers.enable({ apis: ['setTimeout'] });
    await api.send('idle');
    const [{ id }] = await api.records();
    assert.equal(api.payload(id), 'idle');
    // Leave the application clock fixed to isolate scheduled eviction from lazy expiry.
    t.mock.timers.tick(600000);
    assert.equal(api.payload(id), undefined);
});

test('removing a Redirect wipes bodies belonging to its deleted records', async t => {
    const api = await inbox(t);
    const id = await api.redirect();
    await api.send('discard');
    const [message] = (await api.read())[id];
    assert.equal((await api.http('/redirects/' + id, undefined, api.headers, 'DELETE')).status, 204);
    assert.equal(api.payload(message.id), undefined);
    assert.deepEqual(await api.records(), []);
});
