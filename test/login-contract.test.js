const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const login = require('./fixtures/login.json');
const { start, signedInUser } = require('./http');

const client = join(__dirname, '../../manyfactor-react');
test('the browser uses the verified login fixture', { skip: !existsSync(client) }, () => {
    const fixture = join(client, 'src/test/login.json');
    assert.deepEqual(JSON.parse(readFileSync(fixture, 'utf8')), login);
});

for (const type of ['email', 'sms', 'device']) {
    test(type + ' login matches the browser contract', async t => {
        const deliveries = new Map();
        const api = await start(t, {
            sms: async (to, text) => deliveries.set(to, text.split(' ')[0]),
            push: async message => deliveries.set(message.token, message.notification.body.split(' ')[0]),
        });
        const { email } = login.signin.credential;
        const { user, headers } = await signedInUser(api, email);
        const { device } = await (await api.http('/devices', { firebaseToken: 'phone' }, headers)).json();
        const sms = '2025550123';
        const update = await api.http('/auth/update/' + user.credential.id, { sms, deviceId: device.id }, headers, 'PUT');
        assert.equal(update.status, 201);
        const profile = await api.http('/users/' + user.id, { preferredLoginMethod: type }, headers, 'PUT');
        assert.equal(profile.status, 201);

        const expected = structuredClone(login);
        expected.signin.credential.id = user.credential.id;
        expected.signin.credential.user.id = user.id;
        expected.signin.credential.user.preferredLoginMethod = type;
        expected.validated.sub = user.id;
        expected.validated.principal = { email, sms, device: device.id }[type];
        assert.deepEqual(await api.request('/auth/signin', { email }), expected.signin);
        assert.deepEqual(await api.request('/challenges/new', { type, sub: user.id }), expected.created);
        const validate = challengeResponse => api.http('/challenges/validate', {
            principal: email, sub: user.id, challengeResponse,
        });
        const failure = await validate('invalid');
        assert.equal(failure.status, 401);
        assert.equal(failure.headers.has(login.tokenHeader), false);
        assert.deepEqual(await failure.json(), expected.failed);
        const code = { email: api.codes.get(email), sms: deliveries.get('+1' + sms), device: deliveries.get('phone') }[type];
        const success = await validate(code);
        assert.equal(success.status, 200);
        assert.ok(success.headers.get(login.tokenHeader));
        assert.deepEqual(await success.json(), expected.validated);
    });
}
