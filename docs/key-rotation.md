# Encryption key rotation

V1/V2 ciphertext uses key version 1. V3 reads the exact key version recorded on each current secret and historical snapshot, and includes that version in authenticated associated data. New writes use the configured active version. A key version is immutable: never associate it with a different key.

## Maintenance procedure

1. Back up the database and securely preserve the original keyring independently. Test restoration using a disposable vault. Stop all API and web containers and all other database writers; start the database only if needed (`docker compose up -d db`).
2. Generate a fresh independent 32-byte hexadecimal key with `openssl rand -hex 32` in a private shell. In the protected `.env`, retain the existing `ENVVAULT_MASTER_KEY` and set `ENVVAULT_EXTRA_KEYS` to a JSON object mapping a new integer version (for example 2) to that newly generated key. Use single quotes around the JSON in the Compose dotenv file. Set `ENVVAULT_ACTIVE_KEY_VERSION=2`. Never paste real keys into issues, chat or version control.
3. Build V3 and apply its additive database migration first if upgrading. The following commands run a one-off operator container with the same configuration (not the normal API entrypoint):

```sh
docker compose build api web
docker compose run --rm --no-deps api npm run db:deploy
docker compose run --rm --no-deps api npm run rekey -- --check
docker compose run --rm --no-deps api npm run rekey -- --apply
docker compose run --rm --no-deps api npm run rekey -- --check
```

The tool verifies every encrypted record, re-encrypts old versions with fresh nonces and the active key, preserves IDs, revision numbers, rotation clocks and modification timestamps, and commits as one transaction. An error rolls back the transaction. This is intended for modest databases; large vaults require a tested migration strategy. The advisory lock coordinates rekey invocations, **not running API instances**: all application writers must remain stopped.

4. Test revealing and rolling back a disposable secret with the new key. Inspect key-version counts without reading any plaintext (as the database administrator):

```sql
SELECT "keyVersion", count(*) FROM "Secret" GROUP BY "keyVersion";
SELECT "keyVersion", count(*) FROM "SecretVersion" GROUP BY "keyVersion";
```

When all records use the active version, old keys may be removed from the live configuration (version 1 can be omitted by setting `ENVVAULT_MASTER_KEY=`). Retain old keys offline for as long as backups encrypted with them must be recoverable. Run the check again with the reduced keyring before restarting. Start the API and web with `docker compose up -d --build`.

A change of active key without rekeying is valid only while all required old keys remain available. Key migration does not rotate the external API keys/passwords stored as secret values. If a master key was compromised, independently revoke and rotate all affected credentials and assess historical backups. EnvVault does not implement external KMS/HSM integration.
