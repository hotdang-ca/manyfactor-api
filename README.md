# Manyfactor API

Use the system Node 26 runtime, npm and PostgreSQL 16. Run these commands in the API repository.

## Local setup

```sh
node --version
npm ci
cp .env.example .env
```

Supply real settings locally through the environment. Keep .env private. When using a local file, Node can load it with the commands below. Database commands require only DATABASE_URL. Run migrations before starting the server.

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

The old ormconfig.json is ignored. Replace any previously committed credentials before deployment. Run migrations before switching traffic. Existing sessions and outstanding Login Challenges are invalidated. Legacy devices have no trustworthy owner and must be registered again, then linked to the User's Auth Factor or Redirect.

## Browser authentication

Use the /api/v1 prefix. POST /auth/signup accepts email, firstName and lastName in one transaction. It replaces POST /auth/new and POST /users. POST /auth/signin with email returns the Auth Factor ID, email, User ID and preferred Auth Factor type.

POST /challenges/new with type and sub (the User ID). The API uses the enrolled destination. POST /challenges/validate with sub, principal (email) and challengeResponse. Login Challenges expire after five minutes and a newer Login Challenge replaces the previous one. Successful validation returns a 30-minute x-access-token response header. Send it on protected requests. The legacy FIDO2 flow expects the HTTPS origin at RP_ID.

GET /webhooks lists inbox metadata grouped by owned Redirect ID. GET /webhooks/:id consumes pending messages for a Redirect ID and DELETE /webhooks/:id takes a message ID. Delete a dedicated SMS Redirect before releasing its number.

## 2FA Request storage

Run one API instance per database. PostgreSQL stores sender, source type, Redirect ID, timestamps and status under a random request ID. Successful forwards and consumed messages are marked delivered. Inbox bodies stay in process RAM for up to ten minutes. Set PAYLOAD_TTL_MS to a positive integer up to 2147483647 to override this limit. Deletion discards the body and marks the request expired. Inbox reads also mark missing or timed-out bodies expired, including after a restart. Deleting a Redirect removes its metadata rows.

## Local checks

After `npm ci`, run these commands from the API repository. Docker Compose v2 starts a disposable PostgreSQL 16 database. The test server binds to a random loopback port and stores its generated connection URL in the ignored file `.env.test.generated`.

```sh
npm run db:test:up
npm run doctor
npm run check
npm run db:test:down
```

- `doctor` checks Node, installed dependencies, database connectivity and permission to create schemas.
- `check` runs ESLint, TypeScript and the full test suite. Run `npm run test:focused -- test/inbox.test.js` to build once and run selected test files.
- `db:test:down` removes the test container, its temporary data and the generated URL. The test Compose project is separate from the deployment stack.

An exported `TEST_DATABASE_URL` takes precedence over the generated URL. To use an existing PostgreSQL server, select a dedicated database ending in `_test` and omit the `options` query parameter. Its role needs permission to create schemas. Skip both Compose commands in this case.

Each HTTP test runs migrations in a fresh schema and drops that schema on completion. Tests use fake providers, an injectable clock and an ephemeral loopback HTTP port. Live provider settings are unnecessary.

For upgrade tests, use `const api = await startBeforeMigration(t, 'RedirectName1798150000003')` from `test/http.js` with the exact migration class name. It runs only the earlier migrations in a fresh schema. Seed legacy rows, then call `await api.db.runMigrations()` to apply all remaining migrations before exercising the current API. See the legacy Redirect test in `test/http.test.js`.

For webhook confidentiality tests, call `trackPayload(t, api.db)` from `test/confidentiality.js` before sending its marker through HTTP. Call `await assertConfidential(response)` to check the response, both output streams and every table in the test schema. Omit the response when the caller is authorized to receive the body.

## Login and authorization tests

Run `npm run check` with the test database available. For a focused run, use `npm run test:focused -- test/authorization.test.js test/login-lifecycle.test.js test/login-contract.test.js`.

- Register each new endpoint in `test/authorization.test.js`. Add a protected case with the expected owner and other User responses, or list an intentionally public route in `publicRoutes`. The test compares that inventory with the routes Express registers.
- Add each new Auth Factor to the lifecycle cases in `test/login-lifecycle.test.js`. The injected clock tests both sides of the five-minute expiry boundary.
- Keep `test/fixtures/login.json` and the browser's `src/test/login.json` in sync. The API tests check real HTTP responses and compare both fixtures when the two repositories are checked out side by side. In an API-only checkout only the file comparison skips.

## Continuous integration

On pushes and pull requests, GitHub Actions runs the checks against PostgreSQL 16, builds the Docker image and scans the checkout with Gitleaks. For events with a base commit it also scans the incoming commit range. The workflow reads the Node version from `.nvmrc`.
