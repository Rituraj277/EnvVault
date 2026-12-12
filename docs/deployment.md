# Deployment and recovery

## Configuration

Run `npm run keys` once to create `.env` with permissions restricted on POSIX systems. The file is excluded from Git and Docker build contexts. Do not replace an existing key version after storing values. See [rotation](key-rotation.md).

| Variable | Purpose |
| --- | --- |
| `POSTGRES_PASSWORD` | Independent generated hex database credential |
| `ENVVAULT_MASTER_KEY` | Original key, version 1; required when version 1 is active |
| `ENVVAULT_EXTRA_KEYS` | Optional JSON mapping of additional integer versions to independent hex keys |
| `ENVVAULT_ACTIVE_KEY_VERSION` | Key used for new writes, defaults to 1 |
| `ENVVAULT_OIDC_ISSUER` | Optional exact HTTPS issuer |
| `ENVVAULT_OIDC_CLIENT_ID` / `ENVVAULT_OIDC_CLIENT_SECRET` | Optional confidential client credentials |
| `ENVVAULT_OIDC_AUTH_METHOD` | `client_secret_basic` (default) or `client_secret_post` |
| `ENVVAULT_SETUP_TOKEN` | Random 32-byte hexadecimal one-time setup token |
| `APP_ORIGIN` | Exact public origin; HTTPS required outside loopback |
| `BIND_ADDRESS` | Host binding for the Next.js port; default `127.0.0.1` |
| `WEB_PORT` | Published dashboard port; default `3000` |
| `DATABASE_URL` | API-only Prisma URL; assembled by Compose |
| `API_HOST` / `PORT` | API bind address and port, set by Compose |

The Docker image runs application processes as the non-root `node` user. The database has no published port in the default configuration. The API is reachable by the web container only over the Compose network. Migrations run when the API starts. An instance health check exercises the database.

## TLS reverse proxy

For a server deployment, set `APP_ORIGIN` to your HTTPS domain. Keep `BIND_ADDRESS=127.0.0.1` for a reverse proxy running on the same host. Configure DNS and a valid certificate. Example Caddyfile, replacing the domain with your own:

```caddyfile
vault.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

Run `docker compose up -d --build` after configuration. Do not put credentials in proxy access logs or use a proxy that records request/response bodies. Keep the `Origin` header unchanged and forward all paths to Next.js. Do not publish port 3001 or 5432.

## Encrypted scheduled backups

Install `age` on the trusted Docker host. Generate an age identity on a separate trusted machine and retain its private key securely, apart from the vault and backups. Set `ENVVAULT_BACKUP_RECIPIENT` to the public recipient and optionally `ENVVAULT_BACKUP_DIR` to an access-controlled destination. Run `./scripts/backup.sh`. The script pipes the PostgreSQL custom dump into age, creates a private temporary file and publishes it only on success. No plaintext dump is written. Schedule the script via your host's cron or systemd timer if required, ensure the scheduler has Docker access, and monitor exit codes and backup retention. No scheduler is enabled automatically.

Decrypt and restore only on an isolated trusted host with the matching age identity and matching EnvVault encryption keyring. For example, using a shell with `set -o pipefail`, pipe `age -d -i <identity-file> <backup.dump.age>` directly into the `pg_restore` command below. Protect the private identity separately. Test that restoration and decryption work before relying on scheduled backups.

## Manual backup (unencrypted database archive)

From the repository directory on a trusted host:

```sh
umask 077
mkdir -p backups
docker compose exec -T db pg_dump -U envvault -d envvault -Fc > backups/envvault.dump
```

Back up all encryption key versions separately in an encrypted, access-controlled secret store. Also preserve the deployment configuration securely. Lost keys cannot be recovered from the dump. Test recovery periodically.

## Restore to an isolated instance

Use a new, empty instance with a matching schema/application version and the **matching** encryption keyring. Stop its application containers before restoring. Never execute restoration against a live vault without a separate verified backup. After starting its database, restore using:

```sh
docker compose stop api web
docker compose exec -T db pg_restore --exit-on-error --clean --if-exists --no-owner -U envvault -d envvault < backups/envvault.dump
```

Database dumps include session, invitation and service-token hashes. Revoke all restored credentials before exposing the restored instance (the following applies to V3 and V4 schemas):

```sh
docker compose exec -T db psql -U envvault -d envvault -c 'DELETE FROM "Session"; DELETE FROM "Invitation"; DELETE FROM "ServiceToken"; DELETE FROM "OidcFlow"; DELETE FROM "RateLimit";'
docker compose up -d api web
```

Review restored OIDC bindings and disable SSO until their validity is confirmed. Verify login, project metadata, and decryption using an authorized noncritical test secret before relying on the restored instance. Do not use `docker compose down -v` on a vault you intend to preserve; it deletes the database volume.

## Upgrades

For V1, V2 or V3 to V4, stop old API/web services, preserve `.env` and the existing database volume, then rebuild. V2 adds revision history without changing ciphertext; V3 adds OIDC and rate-limit tables. V4 adds nullable expiry and token usage timestamps plus a false-by-default protected-write flag. All migrations are additive. Back up and validate restoration before updating. Review dependency and migration changes, generate a lockfile and run the full CI suite. Rebuild and start with `docker compose up -d --build`. An incompatible schema change may require restoring a backup to roll back.

Do not roll back to V1/V2 after writing with key versions above 1. Do not run V3 or earlier against an upgraded vault relying on V4 expiry or protected-write policies: older binaries will ignore them. Restore the matching pre-upgrade backup and key configuration instead. Production deployments should generate a reviewed lockfile and pin container base images before rollout.


## Expired authentication artifact cleanup

After migration, use `docker compose exec -T api npm run maintenance -- --check` for a count-only preview. Use `docker compose exec -T api npm run maintenance -- --apply 500` for a bounded cleanup of at most 500 expired rows per supported table. Review the result, repeat if necessary, and schedule externally if appropriate. No scheduler is installed. The cleanup does not touch secrets, revision history or project audit events. See [lifecycle](lifecycle.md).
