# OpenID Connect single sign-on

SSO is optional and disabled by default. V3 supports one confidential OpenID Connect provider configured by the operator. Local passwords remain available, including for account recovery from an IdP outage; this is not SSO-only enforcement. MFA can be enforced by the provider for its own login flow, but EnvVault does not implement local MFA or prevent local-password sign-in.

## Configure the provider

1. Finish initial EnvVault setup over HTTPS and set `APP_ORIGIN` to its exact HTTPS origin.
2. Register a confidential web application at your trusted IdP, with Authorization Code flow, PKCE S256, signed ID tokens, `openid` scope and redirect URI `APP_ORIGIN/api/auth/oidc/callback` (replace APP_ORIGIN with your actual origin). Disable implicit flows and wildcard redirects.
3. Supply `ENVVAULT_OIDC_ISSUER` (exact issuer claim, not discovery-document URL), `ENVVAULT_OIDC_CLIENT_ID` and `ENVVAULT_OIDC_CLIENT_SECRET` in the protected API environment. Select `ENVVAULT_OIDC_AUTH_METHOD=client_secret_basic` or `client_secret_post` to match the provider. Never put the client secret in the web container, source or browser.
4. Rebuild and restart EnvVault. The login page displays the single sign-on action after first-user setup.

## Explicit account binding

No automatic account creation or email-based linking occurs. First create the local account through administrator setup or a project invitation. Obtain the exact stable `sub` for the configured application from the verified identity provider administrator, then link the existing account using the privileged server command:

```sh
docker compose exec api npm run oidc:link -- link <existing-email> <verified-provider-subject>
```

The command refuses duplicate bindings. Do not use unverified email addresses, display names, or claims submitted by a user as provider subjects. Pairwise subjects may differ between applications, so verify the subject for this client. A user has at most one identity for the configured issuer.

To unlink and revoke all EnvVault sessions for that local account:

```sh
docker compose exec api npm run oidc:link -- unlink <existing-email>
```

Removal at the IdP does not automatically invalidate EnvVault's existing seven-day sessions; unlink the account and remove project access as appropriate. Local logout does not log out the identity provider.

## Protocol and operational safeguards

The server uses `openid-client` v6 for discovery, token exchange, issuer/audience/nonce checks and ID-token signature verification. Each flow generates independent state, nonce, PKCE verifier and a random browser binding. Only a hash of the browser binding is stored; the flow expires after five minutes and is consumed atomically before exchange. A Secure, HttpOnly, SameSite=Lax cookie permits the cross-site GET callback. The resulting normal session uses the existing SameSite=Strict cookie. The callback URL is constructed from the configured origin, never forwarded host headers. No provider tokens are persisted or sent to the browser.

Only enable a trusted HTTPS issuer. Restrict API egress to the intended IdP endpoints and the database as practical. Suppress proxy logging of callback query strings, cookies, authorization headers and response bodies. Test the configured provider's actual callback behavior, wrong state, replay, expired flow, unlinked subject and signature failures on a disposable instance before enabling real accounts. Provider integration has not been exercised in the release-authoring environment.

Reference: [openid-client documentation](https://github.com/panva/openid-client/tree/main/docs).
