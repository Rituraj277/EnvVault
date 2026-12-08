# EnvVault JavaScript SDK

Node.js 22.13+ ESM client with TypeScript declarations, no runtime dependencies. Install from this repository (not published to npm):

```sh
npm install /path/to/EnvVault/sdk/javascript
```

```js
import { EnvVaultClient, EnvVaultError } from '@envvault/client';
const client = EnvVaultClient.fromEnv(); // ENVVAULT_URL and ENVVAULT_TOKEN
const environment = await client.getEnvironment();
// Pass individual values into your trusted application configuration.
// Never log environment or send it to a browser.
```

`new EnvVaultClient({url, token, timeoutMs: 30000})` configures a client explicitly. `getSecrets()` returns an array of `{name, value}` and `getEnvironment()` returns a null-prototype object. `EnvVaultError.status` is available for HTTP failures. Redirects are rejected; HTTP is allowed only on loopback. The service token grants read access to its entire environment. The SDK deliberately does not provide browser or management APIs.

Tests: `npm test` from this directory.
