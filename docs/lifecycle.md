# Lifecycle policies and maintenance

EnvVault 4 adds opt-in controls without changing V3 encryption or project membership. Existing environments start unprotected and existing secrets have no expiration. The new migration preserves all previous revisions and tokens.

## Protected environment writes

Open **Environment settings** and enable **Protect environment writes**. The project owner can change this setting. The server takes a project row lock before evaluating authorization, including for bulk imports and rollback.

| Operation | Owner | Editor, unprotected | Editor, protected | Reader |
| --- | --- | --- | --- | --- |
| List / reveal unexpired values | Yes | Yes | Yes | Yes |
| Create, replace, import, delete, roll back | Yes | Yes | No | No |
| Rotation reminders | Yes | Yes | No | No |
| Set expiry or protected-write flag | Yes | No | No | No |
| Create/revoke service tokens | Yes | No | No | No |

This is a write-control policy, not read isolation. Membership remains project-wide. Existing service tokens continue to read unexpired values within their scope.

## Expiration

From **History**, the owner can set an expiration date/time or clear it. The dashboard converts local time to a canonical UTC timestamp; the API expects the same format (`YYYY-MM-DDTHH:mm:ss.sssZ`) or JSON `null`.

- Reveal is blocked at or after that timestamp with HTTP 410.
- A service-token export is rejected as a whole with HTTP 409 when any variable has expired. It does not omit expired variables or return partial configuration.
- The encrypted value and its history remain stored. Replacement, rotation reminders and rollback do not extend expiration. Explicitly clear or renew the policy only after confirming the credential's real validity.
- The enforcement point is API access. Already-revealed values, running processes, clipboard history and external credentials cannot be recalled. This feature does not perform provider-side expiration or rotation.
- In an unprotected environment, an editor can delete and recreate variables; enable protected writes where expiry must be controlled exclusively by the owner.

## Concurrent revisions

The dashboard includes `expectedRevision` on value updates and rollback. If another operation replaced the secret first, the server returns HTTP 409 without updating ciphertext or adding a revision. Refresh the data, review current metadata and retry deliberately. The precondition remains optional for V3-compatible clients. Bulk overwrite is intentionally unconditional and atomic, and metadata-only policy updates do not increment value revision numbers.

## Service-token activity

Token list responses include `lastUsedAt`, initially `null`. A successful export updates this timestamp transactionally with its audit event. The timestamp does not prove that a downstream application consumed the values. Failed exports do not update it. The plaintext token is still returned only when created; hashes and values are excluded from list responses.

## Bounded cleanup

Run from an authorized maintenance host or from the API container after the fourth migration:

```sh
docker compose exec -T api npm run maintenance -- --check
docker compose exec -T api npm run maintenance -- --apply 500
```

`--check` returns eligible counts only; it does not change database rows. `--apply` deletes at most the supplied batch size per table (default 500, range 1–5000). Eligibility is computed using the database clock and a 24-hour grace period after expiry. A second expiry predicate is checked at deletion to avoid removing refreshed records. The command prints counts and cutoff only, not row contents, tokens or keys. A nonzero exit indicates failure. It does not delete accounts, projects, environments, secrets, secret versions, OIDC identity bindings or audit records. Run periodically only through a trusted operator-controlled scheduler; no scheduler is installed by default. Preserve verified encrypted backups and matching keyring configuration. For an isolated database restore or downgrade use the deployment guide; never rely on V4 policies while running a V3 or earlier binary.
