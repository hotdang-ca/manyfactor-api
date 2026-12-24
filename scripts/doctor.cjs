const { spawnSync } = require('node:child_process');
const { testDatabaseUrl } = require('./test-db.cjs');

async function doctor() {
    const major = require('../package.json').engines.node.split('.')[0];
    if (process.versions.node.split('.')[0] !== major) throw new Error('Use Node ' + major + ' (nvm use)');
    console.log('Node ' + process.version);
    const deps = spawnSync(process.execPath, [process.env.npm_execpath, 'ls', '--depth=0'], { stdio: 'ignore' });
    if (deps.status !== 0) throw new Error('Check dependencies with npm ls or reinstall with npm ci');
    console.log('Dependencies installed');
    const url = testDatabaseUrl();
    const db = new (require('pg').Client)({ connectionString: url, connectionTimeoutMillis: 3000 });
    try {
        await db.connect();
        const { rows } = await db.query("SELECT current_setting('server_version') AS version, has_database_privilege(current_database(), 'CREATE') AS can_create");
        if (!rows[0].can_create) throw new Error();
        console.log('PostgreSQL ' + rows[0].version + ' ready for isolated schemas');
    } catch {
        throw new Error('Check test database connectivity and CREATE privileges');
    } finally {
        await db.end();
    }
}

doctor().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
