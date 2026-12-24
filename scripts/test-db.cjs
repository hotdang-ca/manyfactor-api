const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { existsSync, readFileSync, writeFileSync, rmSync } = require('node:fs');
const { resolve } = require('node:path');

const file = resolve(__dirname, '../.env.test.generated');
const compose = ['compose', '--project-name', 'manyfactor-api-test', '-f', 'compose.test.yaml'];

function testDatabaseUrl() {
    const url = process.env.TEST_DATABASE_URL ||
        (existsSync(file) && readFileSync(file, 'utf8').trim());
    if (!url) throw new Error('Run npm run db:test:up or set TEST_DATABASE_URL');
    const parsed = new URL(url);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || !parsed.pathname.endsWith('_test')
        || parsed.searchParams.has('options')) {
        throw new Error('Use a dedicated *_test PostgreSQL database without URL options');
    }
    return url;
}

if (require.main === module) {
    // Reuse the generated password so a second up leaves an active test run intact.
    const password = existsSync(file)
        ? new URL(readFileSync(file, 'utf8').trim()).password
        : randomBytes(24).toString('hex');
    const env = { ...process.env, MF_TEST_PASSWORD: password };
    const run = (...args) => execFileSync('docker', [...compose, ...args], { env, encoding: 'utf8' });
    if (process.argv[2] === 'up') {
        run('up', '--wait', '--wait-timeout', '60');
        const address = run('port', 'postgres', '5432').trim();
        writeFileSync(file, 'postgres://postgres:' + password + '@' + address + '/manyfactor_test\n', { mode: 0o600 });
        console.log('Disposable PostgreSQL ready on ' + address);
        if (process.env.TEST_DATABASE_URL) console.warn('Exported TEST_DATABASE_URL takes precedence.');
    } else if (process.argv[2] === 'down') {
        run('down');
        rmSync(file, { force: true });
    } else {
        throw new Error('Expected up or down');
    }
}

module.exports = { testDatabaseUrl };
