# EnvVault 4.0.0 release verification

## Executed in the release-authoring environment

- Node.js 22.16: 26 dependency-independent API/core unit tests passed. The four V4 tests cover protected environment role decisions, exact expiry boundaries, strict UTC date parsing and optional revision preconditions.
- JavaScript SDK: 5 tests passed with local HTTP servers.
- Python SDK: 5 tests passed with local HTTP servers.
- Go 1.23.2: 4 CLI tests passed; `go vet` and native CLI compilation succeeded.
- TypeScript transpile/syntax diagnostics passed for 51 TS/TSX implementation files (not a full typecheck).
- JavaScript syntax, shell syntax, JSON, YAML and TOML parsing passed.
- All three previous SQL migrations were compared byte-for-byte with the V3 archive and remain unchanged. The fourth migration adds only nullable columns, one default-false flag and expiry indexes.

## Added integration coverage (not executed here)

The disposable API smoke test now checks stale revisions, protected editor writes across create/update/import/delete/rollback/rotation, owner-only expiry changes, 410 reveal rejection, 409 all-or-nothing export rejection, successful-only token usage timestamps, and bounded dry-run/apply maintenance without deleting active tokens or vault secrets. The browser test exercises the environment protection and expiration controls in addition to the previous V3 workflow. CI is configured to build the full application, apply the migrations, execute smoke and browser tests, check dependency advisories and test the offline rekey workflow.

## Unverified and release gates

An npm registry ping failed with DNS error `EAI_AGAIN`. The authoring environment does not contain the full dependency tree, a live PostgreSQL instance or Docker. A complete npm install, dependency lockfile, Prisma generation, dependency-aware typecheck, build, dependency audit, live V3-to-V4 migration, integration/browser tests, live OIDC provider flow and database maintenance/rekey/restore remain unverified. This release is not an independently audited or production-ready vault. Generate and review a dependency lockfile, execute full CI against a disposable instance, verify an upgrade on a copy of V3 data, test the configured identity provider and restoration procedure, and commission a security review before using critical credentials.

V4 is an additive source release. Do not run older binaries against a vault relying on new protection or expiry policies. No external KMS/HSM, local MFA, enforced SSO, external credential rotation, immutable audit ledger or automatic scheduler is claimed. See the lifecycle and security documentation for the exact threat model and limits.
