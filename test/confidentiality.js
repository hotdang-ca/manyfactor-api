const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

function trackPayload(t, db) {
    // Keep the marker short enough to survive a JSON parser's truncated error excerpt.
    const marker = 'p' + randomBytes(4).toString('hex');
    const output = { stdout: '', stderr: '' };
    for (const name of Object.keys(output)) {
        t.mock.method(process[name], 'write', chunk => {
            output[name] += chunk.toString();
            return true;
        });
    }

    async function assertConfidential(response) {
        if (response) {
            assert.ok(!(await response.text()).includes(marker), 'Payload in HTTP response');
            assert.ok(!JSON.stringify([...response.headers]).includes(marker), 'Payload in HTTP headers');
        }
        const tables = await db.query('SELECT tablename FROM pg_tables WHERE schemaname = current_schema()');
        assert.ok(tables.length, 'Expected tables in the test schema');
        for (const { tablename } of tables) {
            const rows = await db.query('SELECT * FROM "' + tablename.replaceAll('"', '""') + '"');
            assert.ok(!JSON.stringify(rows).includes(marker), 'Payload in ' + tablename);
        }
        for (const [name, text] of Object.entries(output)) {
            assert.ok(!text.includes(marker), 'Payload in ' + name);
        }
    }
    return { marker, assertConfidential };
}

module.exports = { trackPayload };
