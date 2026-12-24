# Manyfactor API

Use Node 24, npm and PostgreSQL 16. Run these commands in the API repository.

## Local setup

```sh
nvm use
npm ci
cp .env.example .env
```

Supply real settings locally through the environment. Keep .env private. When using a local file, Node 24 can load it with the commands below. Database commands require only DATABASE_URL. Run migrations before starting the server.

```sh
npm run ts:build
node --env-file=.env node_modules/typeorm/cli.js migration:run -d dist/data-source.js
node --env-file=.env .
```

With exported variables, use npm run db:migrate and npm start. GET /api/v1/health returns HTTP 200 once the API starts. Docker Compose loads .env and uses the existing nginx-proxy network. Set DATABASE_URL to a host reachable from the container.

## Settings

- DATABASE_URL must include a PostgreSQL hostname and database name. PORT defaults to 3001.
- Use independent, randomly generated JWT_SECRET and HOTP_SECRET values of at least 32 and 20 characters respectively. RP_ID is the WebAuthn relying party hostname.
- Supply TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM in E.164 format and TWILIO_SMS_URL pointing to the public incoming SMS webhook.
- Supply MAILGUN_API_KEY, MAILGUN_DOMAIN and a sender address in MAILGUN_FROM.
- FIREBASE_SERVICE_ACCOUNT is the single-line JSON service account, including project_id, client_email and private_key. In .env use single quotes around the JSON to preserve escaped newlines.
- Supply YUBICO_CLIENT_ID and the base64 YUBICO_SECRET.
- Optional ORDER_RECIPIENTS and ORDER_SENDERS are comma-separated addresses for the existing custom order notification. Either list can trigger it. Empty lists disable this special case.

The old ormconfig.json is ignored. Replace any previously committed credentials before deployment. Authentication and authorization hardening is tracked in issue #19.

## HTTP tests

Use a dedicated PostgreSQL database whose name ends in _test. The role must be able to create schemas. Omit the options query parameter so the test harness controls the schema search path. Each test runs the migrations in its own randomly named schema and drops that schema on completion. Tests use fake providers, an injectable clock and an ephemeral loopback HTTP port. No live provider settings are needed.

```sh
createdb manyfactor_test
export TEST_DATABASE_URL=postgres://localhost:5432/manyfactor_test
npm run typecheck
npm test
```

For a single file after building, run node --test test/http.test.js or node --test test/startup.test.js.
