"""Bounded HTTP client; never writes secrets to disk or logs provider errors."""
import json
import os
import re
from urllib.error import HTTPError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

_MAX_BYTES = 12 * 1024 * 1024
_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]{0,127}\Z")
_TOKEN = re.compile(r"[a-f0-9]{64}\Z")


class EnvVaultError(Exception):
    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _endpoint(url: str) -> str:
    try:
        u = urlsplit(url)
        _ = u.port
        if (u.scheme not in ("http", "https") or not u.hostname or u.username is not None
                or u.password is not None or u.path not in ("", "/") or u.query or u.fragment
                or (u.scheme == "http" and u.hostname not in ("localhost", "127.0.0.1", "::1"))
                or any(ch.isspace() or ord(ch) < 32 for ch in url)):
            raise ValueError
        return urlunsplit((u.scheme, u.netloc, "/api/cli/secrets", "", ""))
    except (ValueError, TypeError, AttributeError):
        raise EnvVaultError("Use an HTTPS origin (HTTP is allowed only on loopback).") from None


class EnvVaultClient:
    def __init__(self, url: str, token: str, timeout: float = 30):
        self._url = _endpoint(url)
        if not isinstance(token, str) or not _TOKEN.fullmatch(token):
            raise EnvVaultError("Expected a 64-character service token.")
        if not isinstance(timeout, (int, float)) or not 0 < timeout <= 120:
            raise EnvVaultError("Invalid timeout.")
        self._token = token
        self._timeout = timeout
        self._opener = build_opener(_NoRedirect())

    @classmethod
    def from_env(cls):
        return cls(os.environ.get("ENVVAULT_URL", ""), os.environ.get("ENVVAULT_TOKEN", ""))

    def get_secrets(self) -> list[dict[str, str]]:
        request = Request(self._url, headers={"Accept": "application/json", "Authorization": "Bearer " + self._token})
        try:
            with self._opener.open(request, timeout=self._timeout) as response:
                raw = response.read(_MAX_BYTES + 1)
                if len(raw) > _MAX_BYTES:
                    raise EnvVaultError("Secret response too large.")
            data = json.loads(raw.decode("utf-8"))
            rows = data.get("secrets") if isinstance(data, dict) else None
            if not isinstance(rows, list) or len(rows) > 500:
                raise EnvVaultError("Invalid secret response.")
            result, seen = [], set()
            for row in rows:
                if not isinstance(row, dict):
                    raise EnvVaultError("Invalid secret response.")
                name, value = row.get("name"), row.get("value")
                if (not isinstance(name, str) or not _NAME.fullmatch(name) or name in seen
                        or not isinstance(value, str) or "\0" in value or len(value.encode("utf-8")) > 16384):
                    raise EnvVaultError("Invalid secret response.")
                seen.add(name)
                result.append({"name": name, "value": value})
            return result
        except HTTPError as exc:
            exc.close()
            raise EnvVaultError(f"EnvVault returned HTTP {exc.code}.", exc.code) from None
        except EnvVaultError:
            raise
        except Exception:  # Never propagate HTTP/parser exceptions that may contain response data.
            raise EnvVaultError("Unable to retrieve secrets.") from None

    def get_environment(self) -> dict[str, str]:
        return {row["name"]: row["value"] for row in self.get_secrets()}
