const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

test('startup reports missing settings before opening connections', () => {
    const result = spawnSync(process.execPath, ['.'], { env: {}, encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 1);
    for (const name of ['DATABASE_URL', 'JWT_SECRET', 'HOTP_SECRET', 'TWILIO_ACCOUNT_SID',
        'MAILGUN_API_KEY', 'FIREBASE_SERVICE_ACCOUNT', 'YUBICO_CLIENT_ID']) {
        assert.ok(result.stderr.includes(name), name);
    }
});

test('invalid settings are identified without logging their contents', () => {
    const sample = 'invalid-private-value';
    const result = spawnSync(process.execPath, ['.'], {
        env: { DATABASE_URL: sample, FIREBASE_SERVICE_ACCOUNT: sample, TWILIO_FROM: sample, PORT: '65536' },
        encoding: 'utf8', timeout: 5000,
    });
    assert.equal(result.status, 1);
    assert.ok(!result.stderr.includes(sample));
    for (const key of ['DATABASE_URL', 'FIREBASE_SERVICE_ACCOUNT', 'TWILIO_FROM', 'PORT']) {
        assert.ok(result.stderr.includes(key), key);
    }
});
