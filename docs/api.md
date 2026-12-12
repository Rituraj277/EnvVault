# REST API

All routes start with `/api`. The browser reaches them through the Next.js same-origin proxy. JSON request bodies use `Content-Type: application/json`; all non-read requests must also have `Origin` equal to `APP_ORIGIN` and `X-EnvVault-Request: 1`. Authentication uses the issued session cookie except for the explicitly bearer-authenticated CLI endpoint. A direct local client must preserve that cookie and include the same headers. Responses use `Cache-Control: no-store`.

## Auth and health

| Method | Route | Request | Success |
| --- | --- | --- | --- |
| GET | `/health` | None | 200 `{status, version}` |
| GET | `/auth/status` | Optional cookie | 200 `{setupRequired, user, oidcEnabled}` |
| POST | `/auth/setup` | `{email,password,setupToken}` | 201 `{user}` and cookie |
| POST | `/auth/login` | `{email,password}` | 200 `{user}` and cookie |
| POST | `/auth/accept-invite` | `{token,password}` | 200 `{user}` and cookie |
| POST | `/auth/logout` | Cookie | 204, cookie cleared |
| GET | `/auth/sessions` | Cookie | 200 session metadata array, up to 100 |
| DELETE | `/auth/sessions/others` | Cookie | 204, other sessions revoked |
| DELETE | `/auth/sessions/:id` | Cookie | 204, selected other session revoked |
| POST | `/auth/password` | `{currentPassword,newPassword}` | 204, all sessions revoked and cookie cleared |
| POST | `/auth/oidc/start` | Optional cookie, origin headers | 200 `{url}`, flow cookie |
| GET | `/auth/oidc/callback` | Provider callback and flow cookie | 303 redirect to dashboard or generic failure |

`user` contains only `id` and `email`. Initial setup requires the server-generated token and succeeds only once. Log in after setup; additional accounts are created only by accepting an invitation. Existing accounts must supply their current password. No public password-reset endpoint exists. Password changes require the current local password and at least 12 characters for the new password. SSO is disabled unless configured and only linked identities can sign in; see [SSO](sso.md). Session expiry is seven days (absolute, not sliding).

## Projects and environments

Every route requires a valid cookie. Owners, editors and readers may list and retrieve projects they belong to. Project and environment mutations require the owner role. Signed-in users may create projects. All IDs are UUIDv4.

| Method | Route | Body | Success |
| --- | --- | --- | --- |
| GET | `/projects` | — | 200 project metadata array |
| POST | `/projects` | `{name,description?}` | 201 project; creates default environments |
| GET | `/projects/:projectId` | — | 200 project |
| PATCH | `/projects/:projectId` | `{name,description?}` | 200 project |
| DELETE | `/projects/:projectId` | — | 204; cascading deletion |
| GET | `/projects/:projectId/environments` | — | 200 environment array |
| POST | `/projects/:projectId/environments` | `{name,ownerOnlyWrites?}` | 201 environment |
| PATCH | `/projects/:projectId/environments/:environmentId` | `{name,ownerOnlyWrites?}` | 200 environment |
| DELETE | `/projects/:projectId/environments/:environmentId` | — | 204; cascading deletion |

Project names are trimmed, 1–80 characters; descriptions are at most 500 characters. Environment names are 1–64 lowercase letters, digits, underscores, or hyphens, starting with a letter or digit. Names are unique in their respective scope. Project metadata includes `role` and `_count.environments`; environment metadata includes `_count.secrets` and `ownerOnlyWrites`. The flag defaults to false and is preserved if omitted on update. When true, only owners may mutate secrets; existing project read access and service-token scope remain unchanged.

## Secrets

Base path: `/environments/:environmentId/secrets`. All operations check project membership and the environment/secret association. Readers may list, inspect version metadata and reveal current values; editors and owners may also modify or delete secrets. List, create and update return metadata only (`id`, `environmentId`, `name`, `createdAt`, `updatedAt`, `revision`, `rotatedAt`, `rotationDays`, `expiresAt`).

| Method | Route relative to base | Body | Success |
| --- | --- | --- | --- |
| GET | `/` | — | 200 metadata array |
| POST | `/` | `{name,value}` | 201 metadata |
| PATCH | `/:secretId` | `{value,expectedRevision?}` | 200 metadata |
| POST | `/:secretId/reveal` | — | 200 `{id,value}` |
| DELETE | `/:secretId` | — | 204 |
| GET | `/:secretId/versions?before=3` | Optional revision cursor | 200 version metadata, at most 100 |
| POST | `/:secretId/versions/:revision/rollback` | Optional `{expectedRevision}` | 200 new revision metadata |
| PATCH | `/:secretId/rotation` | `{days}` (1–3650 or `null`) | 200 metadata |
| PATCH | `/:secretId/expiry` | `{expiresAt}` (canonical UTC ISO timestamp or `null`; owner-only) | 200 metadata |

Variable names match `[A-Za-z_][A-Za-z0-9_]*` and are at most 128 characters. Values are UTF-8 text up to 16 KiB; empty and multiline values are accepted. NUL and invalid Unicode are rejected. Names are immutable: create a new variable and remove the old one to rename. The reveal operation is a POST to require the same origin protection as mutations.

Revision history contains no plaintext or ciphertext in its API response. Rollback creates a new revision rather than changing an old one; it does not reset the rotation clock. `rotationDays: null` disables reminders. Secret deletion removes its associated revisions. `expectedRevision` is optional for backward compatibility; if supplied, a mismatch returns 409 before changing the value. Expiration is opt-in: at or after `expiresAt`, reveal returns 410, even for the owner. The owner may clear the expiry with `null`; replacing a value or rolling back does not change it.

## Team and audit

Base path: `/projects/:projectId`. All endpoints below are owner-only. Invitations expire in 24 hours, are usable once and are tied to the email stored server-side. Issuing another invitation for the same email invalidates the previous token. Use `EDITOR` or `READER` as the role.

| Method | Route | Body | Success |
| --- | --- | --- | --- |
| GET | `/team` | — | 200 owner, members and pending invitations |
| POST | `/invitations` | `{email,role}` | 201 metadata and one-time `token` |
| DELETE | `/invitations/:id` | — | 204 |
| PATCH | `/members/:userId` | `{role}` | 200 member metadata |
| DELETE | `/members/:userId` | — | 204 |
| GET | `/audit?before=:eventId` | Optional cursor | 200 at most 100 audit events |

Audit entries include actor ID, action, target ID and timestamp. They record successful project-scoped operations, not failed authentication attempts. Project deletion cascades its audit data. These are application audit records, not immutable external security logs.

## Service tokens

Base path: `/environments/:environmentId/tokens`. Owner-only. Tokens are limited to a single environment and can read current values only. Token labels are 1–80 characters; lifetime is 1–365 days.

| Method | Route | Body | Success |
| --- | --- | --- | --- |
| GET | `/` | — | 200 metadata, no tokens or digests |
| POST | `/` | `{label,days}` | 201 metadata and one-time `token` |
| DELETE | `/:id` | — | 204 |

`GET /api/cli/secrets` accepts only `Authorization: Bearer <token>`, never a session cookie as a credential. It returns `{secrets:[{name,value}]}` with the current values for the token's environment (maximum 500 records and 12 MiB JSON). Expired or revoked tokens return 401. If any secret in the scope is expired, the entire export returns 409 and no values. On successful export, `lastUsedAt` and an audit event commit before returning values; `lastUsedAt` is null until the first successful export. Treat this response as highly sensitive; never log it.

## Errors

Responses contain `{statusCode,message}`. Validation may return an array of messages.

- `400`: malformed input or UUID.
- `401`: missing/expired session or incorrect credentials.
- `403`: insufficient role, invalid setup token or rejected request origin.
- `404`: resource not found or not accessible to the authenticated user.
- `409`: duplicate resource name, setup already completed, concurrent deletion, stale revision, or an environment with an expired variable.
- `410`: requested secret has expired.
- `429`: authentication limit exceeded.
- `500`: unexpected failure or decryption failure; no plaintext value is included.
- `503`: database unavailable on health check.

Do not log reveal responses, request bodies, cookies or the setup token. Never log invitation tokens, service tokens or CLI responses.

## V3 bulk secret import

`POST /environments/:environmentId/secrets/import` requires owner or editor access (owner only if environment writes are protected). JSON body:

```json
{"mode":"create","secrets":[{"name":"APP_MODE","value":"staging"}]}
```

`mode` is `create` (fails on any existing name) or `overwrite` (replaces existing values with encrypted revisions). Between 1 and 100 distinct valid names per request; the normal 128 KiB HTTP body limit and 16 KiB per-value limit apply. New writes cannot grow an environment beyond 500 secrets. Existing larger environments are retained but cannot add more until they are below the cap. The transaction either commits all entries and audit events or none. Success returns only `{created,updated}` counts. No plaintext is included in audit events. The browser parses its restricted dotenv syntax locally; the API accepts structured entries, not executable shell input.

The SDKs use the same read-only `/cli/secrets` endpoint as the CLI; service tokens cannot access account or project management APIs. Shared fixed-window caps return 429 for excessive authentication, OIDC and service-export attempts. These limits supplement, not replace, ingress-level abuse controls.
