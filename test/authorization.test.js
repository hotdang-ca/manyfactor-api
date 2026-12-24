const assert = require('node:assert/strict');
const { test } = require('node:test');
const { start, signedInUser } = require('./http');

const publicRoutes = [
    'GET /health',
    'POST /auth/signup', 'POST /auth/signin',
    'POST /challenges/new', 'POST /challenges/validate',
    'GET /challenges/fido2-challenge/:challengeId', 'POST /challenges/fido2-challenge',
    'POST /webhooks/incoming-email', 'POST /webhooks/incoming-sms', 'POST /webhooks/incoming-shared-sms',
    'GET /providers', 'GET /providers/:id', 'GET /providers/name/:name', 'GET /providers/number/:number',
];

test('each registered route has an explicit access policy exercised over HTTP', async t => {
    const number = '+12025550123';
    const api = await start(t, {
        available: async () => [{ phoneNumber: number }],
        purchase: async phoneNumber => ({ phoneNumber, sid: 'test' }),
        release: async () => true,
    });
    const owner = await signedInUser(api);
    const other = await signedInUser(api, 'other@example.org');
    const { id, credential } = owner.user;
    const checked = [];

    // For collections and shared searches, both signed-in Users have their own valid view.
    async function check(route, params, body, ownerStatus, otherStatus = [403, 404]) {
        const [method, template] = route.split(' ');
        const path = template.replace(/:(\w+)/g, (_, key) => {
            assert.ok(params[key], route + ' needs ' + key);
            return encodeURIComponent(params[key]);
        });
        const send = headers => api.http(path, body, headers, method);
        assert.equal((await send({})).status, 401, route + ' without a session');
        const foreign = await send(other.headers);
        assert.ok(otherStatus.includes(foreign.status), route + ' as another User returned ' + foreign.status);
        const own = await send(owner.headers);
        assert.equal(own.status, ownerStatus, route + ' as owner');
        checked.push(route);
        return { own, foreign };
    }

    const profiles = await check('GET /users', {}, undefined, 200, [200]);
    assert.deepEqual((await profiles.foreign.json()).users.map(u => u.id), [other.user.id]);
    assert.deepEqual((await profiles.own.json()).users.map(u => u.id), [id]);
    await check('PUT /users/:id', { id }, { firstName: 'Updated' }, 201);
    await check('PUT /auth/update/:id', { id: credential.id }, { sms: '2025550123' }, 201);
    const profile = await check('GET /users/:id', { id }, undefined, 200);
    const { user } = await profile.own.json();
    assert.equal(user.firstName, 'Updated');
    assert.equal(user.credential.sms, '2025550123');
    await check('GET /challenges/fido2-options/:userId', { userId: id }, undefined, 200);

    const created = await check('POST /devices', {}, { userId: id, name: 'Phone' }, 200);
    const { device } = await created.own.json();
    await check('GET /devices/:id', device, undefined, 200);
    await check('PUT /devices/:id', device, { name: 'Updated' }, 201);
    await check('DELETE /devices/:id', device, undefined, 204);

    const data = { name: 'QuickBooks', sourceType: 'email', source: 'in@example.org', destinationType: 'keep', destination: 'inbox' };
    const direct = await check('POST /redirects', {}, { ...data, user: id }, 200);
    const { redirect } = await direct.own.json();
    const nested = await check('POST /users/:id/redirects', { id }, { ...data, source: 'second@example.org' }, 200);
    await check('GET /users/:id/redirects', { id }, undefined, 200);
    await check('GET /redirects/:id', { id }, undefined, 200);
    await check('PUT /redirects/:id', redirect, { name: 'BankCorp Wire', destination: 'updated' }, 201);

    const deliver = body => api.request('/webhooks/incoming-email', { from: 'sender@example.org', to: data.source, body });
    await deliver('first');
    const inbox = await check('GET /webhooks', {}, undefined, 200, [200]);
    assert.deepEqual(await inbox.foreign.json(), {});
    const [message] = (await inbox.own.json())[redirect.id];
    await check('DELETE /webhooks/:id', message, undefined, 204);
    await deliver('second');
    const messages = await check('GET /webhooks/:id', redirect, undefined, 200);
    assert.deepEqual((await messages.own.json()).map(item => item.body), ['second']);
    await check('DELETE /redirects/:id', redirect, undefined, 204);
    await check('DELETE /users/:userId/redirects/:id', { userId: id, id: (await nested.own.json()).redirect.id }, undefined, 204);

    await check('GET /numbers/:region', { region: 'any' }, undefined, 200, [200]);
    // Fresh schemas have no shared numbers. Check the handler's empty result for both Users.
    const shared = await check('GET /numbers/shortcode/:shortCode', { shortCode: '123' }, undefined, 404, [404]);
    for (const response of [shared.own, shared.foreign]) {
        assert.deepEqual(await response.json(), { error: 'No available number.' });
    }
    await check('POST /numbers/purchase/:phoneNumber', { phoneNumber: number }, { sub: id }, 200);
    await check('DELETE /numbers/:phoneNumber', { phoneNumber: number }, undefined, 200);

    assert.deepEqual(api.registeredRoutes().sort(), [...publicRoutes, ...checked].sort());
});
