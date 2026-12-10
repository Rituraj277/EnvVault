"""Read-only, environment-scoped EnvVault client."""
from .client import EnvVaultClient, EnvVaultError

__version__ = "4.0.0"
__all__ = ["EnvVaultClient", "EnvVaultError"]
