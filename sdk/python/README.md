# EnvVault Python SDK

Python 3.10+ client, no runtime dependencies. Install from this repository (not published to PyPI):

```sh
python -m pip install /path/to/EnvVault/sdk/python
```

```python
from envvault import EnvVaultClient, EnvVaultError
client = EnvVaultClient.from_env()  # ENVVAULT_URL and ENVVAULT_TOKEN
configuration = client.get_environment()
# Use individual values in trusted application code; never print configuration.
```

`EnvVaultClient(url, token, timeout=30)` configures a client explicitly. `get_secrets()` returns a list of name/value dictionaries, and `get_environment()` returns a mapping. HTTP errors expose only status, not server response bodies. Redirects are blocked, and HTTPS is mandatory outside loopback. Use scoped, short-lived service tokens. The timeout applies to blocking network operations rather than a global transfer deadline.

Tests: `python -m unittest discover -s tests -v` from this directory.
