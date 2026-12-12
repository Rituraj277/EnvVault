# Development and verification

## Requirements

Node 22.13+ (22 or 24 supported), npm 10+, Go 1.22+ for CLI, PostgreSQL 16 and Docker Compose v2. Install from the repository root. npm workspaces share a dependency installation.

- `npm run generate`: generates Prisma client from the checked-in schema.
- `npm test`: runs dependency-light Node test runner suites (encryption, tampering, context binding, scrypt, cookie parsing and rate limiter).
- `npm run test:cli`: tests the standard-library Go CLI.
- `npm run test:sdk`: JavaScript and Python SDK tests using local HTTP servers (Python 3.10+).
- `npm run test:browser`: Playwright Chromium UI smoke test on a fresh disposable instance; first run `npx playwright install chromium`.
- `npm run typecheck`: generates Prisma client then checks both applications.
- `npm run build`: builds API and web.
- `npm run db:deploy`: applies committed migrations.
- `npm run dev:api` and `npm run dev:web`: local servers; API source changes need a TypeScript rebuild (see README).

## Integration test

The test requires a fresh PostgreSQL database, generated client, valid server-side keys and a running API. It intentionally sets up an administrator and performs destructive CRUD operations on its own test resources. Never use it on a real vault. GitHub Actions provisions an isolated service, creates random keys, installs dependencies, builds, applies migrations, starts the API and web, then runs the test through the same-origin proxy.

For a disposable local instance, set `ENVVAULT_SMOKE_TEST=1`, ensure `DATABASE_URL`, `ENVVAULT_SETUP_TOKEN`, `APP_ORIGIN` are exported in the shell, and run:

```sh
SMOKE_API_URL=http://localhost:3000/api node scripts/smoke-test.mjs
```

The script checks setup, unauthorized access, origin rejection, duplicate-name rejection, metadata-only responses, encrypted storage, explicit reveal, cross-owner denial, invalid input, replacement nonce, encrypted version snapshots, rollback, reader/editor permissions, invitation single use, role removal, token expiry/revocation, audit data redaction, deletion, atomic imports, password changes and session revocation.

## Browser verification

Run `npm run test:browser` only with `ENVVAULT_SMOKE_TEST=1`, the disposable setup token, and a fresh running vault at `PLAYWRIGHT_BASE_URL` (defaults to http://localhost:3000). The test covers initial setup, project creation, import review, reveal/hide, account security and logout. Trace, video and screenshots are disabled because a vault can contain sensitive values. Do not run against a real instance.

## Database changes

Modify `apps/api/prisma/schema.prisma` and generate a development migration against a disposable PostgreSQL database:

```sh
npm exec -w @envvault/api -- prisma migrate dev --name describe_change
```

Review the generated SQL, commit the migration with the schema and run CI. Never run development migrations against production data.

## Contribution rules

Keep secret values out of logs, error messages, list responses, telemetry, URL query strings and tests using real data. Treat any change to encryption context or key derivation as a format migration requiring explicit compatibility tests. Extend role and scope checks whenever resources or access paths are added.
