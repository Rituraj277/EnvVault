# CLI and CI integration

The CLI is a standard-library Go program. Build it from `cli/` with `go build -o envvault .`. On Windows use `go build -o envvault.exe .`. The only runtime configuration is `ENVVAULT_URL` (instance origin) and `ENVVAULT_TOKEN` (the environment's service token). The latter is shown once by the owner's token creation dialog. Tokens grant access to all current values in their environment and cannot write values. Revoke unused tokens and use the shortest practical expiration.

```sh
envvault run -- npm run start
```

The CLI resolves the executable using the parent process's PATH, injects current secrets as environment variables, passes arguments directly without shell interpolation and propagates the child exit code. It refuses redirects, oversized exports and invalid variable names, and requires HTTPS except for loopback. `ENVVAULT_TOKEN` is reserved and never passed to the child. It does not print or persist plaintext values. A child process can still leak its environment; do not use untrusted commands. The operating system may limit the total environment size below the server's export limit.

## GitHub Actions

Once the repository is published with a reviewed release, build the CLI from a trusted, pinned revision and use a GitHub Actions environment secret for the service token. Restrict access to the deployment workflow and use a protected environment for production. The example assumes a separate Node application has been checked out at the workspace root and reviewed EnvVault source is at `.envvault-source/`.

```yaml
- uses: actions/setup-go@v5
  with:
    go-version: '1.22.x'
    cache: false
- name: Build reviewed CLI
  working-directory: .envvault-source/cli
  run: go build -o "$RUNNER_TEMP/envvault" .
- name: Deploy application
  env:
    ENVVAULT_URL: ${{ vars.ENVVAULT_URL }}
    ENVVAULT_TOKEN: ${{ secrets.ENVVAULT_TOKEN }}
  run: "$RUNNER_TEMP/envvault" run -- npm run deploy
```

Configure the instance URL and token yourself; do not embed live credentials in workflow files. The runner must be able to access the vault via its trusted HTTPS endpoint. The example is a guide, not a preconfigured hosted integration. Do not allow unreviewed pull requests to run commands with deployment secrets.

## Verification

Run `go test ./...` and `go vet ./...` in `cli/`. The tests cover origin validation, response handling, environment merging, token removal and redirect rejection. The API integration smoke test covers scoped tokens, expiration and revocation.
