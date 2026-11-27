"""Server-managed provider defaults for authenticated users.

Provider secrets stay in the backend environment. The frontend only receives
a non-secret marker so users can see that a workspace key is
available without exposing the key in the browser bundle.
"""

import os
from pathlib import Path
from typing import Dict, Optional

from dotenv import load_dotenv


WORKSPACE_DEFAULT_MARKER = "__workspace_default__"
PROVIDER_NAMES = ("groq", "gemini", "cerebras", "openrouter")

# Keep local development convenient while still keeping keys out of the Vite
# bundle. Production deployments should provide DEFAULT_*_KEY directly to the
# backend environment.
load_dotenv(Path(__file__).resolve().parents[1] / "frontend" / ".env.local")


def _configured_defaults() -> Dict[str, str]:
    return {
        provider: (
            os.getenv(f"DEFAULT_{provider.upper()}_KEY", "")
            or os.getenv(f"VITE_DEFAULT_{provider.upper()}_KEY", "")
        ).strip()
        for provider in PROVIDER_NAMES
    }


def _allowed_users() -> set[str]:
    raw_users = os.getenv("DEFAULT_API_KEY_USERS", "")
    return {value.strip().casefold() for value in raw_users.split(",") if value.strip()}


def user_has_workspace_defaults(uid: str, email: Optional[str] = None) -> bool:
    """Return whether an authenticated user may use shared workspace defaults.

    Defaults are available to all authenticated users when no allowlist is
    configured. Deployments can still restrict access by listing emails or
    UIDs in DEFAULT_API_KEY_USERS.
    """
    if not uid or not any(_configured_defaults().values()):
        return False
    allowed = _allowed_users()
    if not allowed:
        return True
    if "*" in allowed:
        return True
    identities = {uid.casefold()}
    if email:
        identities.add(email.casefold())
    return bool(identities & allowed)


def workspace_defaults_for_user(uid: str, email: Optional[str] = None) -> Dict[str, bool]:
    """Return provider availability without returning any provider secret."""
    can_use_defaults = user_has_workspace_defaults(uid, email)
    return {
        provider: bool(can_use_defaults and secret)
        for provider, secret in _configured_defaults().items()
    }


def present_keys_for_user(
    uid: str,
    email: Optional[str],
    saved_keys: Optional[Dict[str, str]],
) -> Dict[str, str]:
    """Return settings-safe keys, marking available shared defaults."""
    keys = {provider: (saved_keys or {}).get(provider, "") or "" for provider in PROVIDER_NAMES}
    if not user_has_workspace_defaults(uid, email):
        return {
            provider: "" if value == WORKSPACE_DEFAULT_MARKER else value
            for provider, value in keys.items()
        }

    for provider, secret in _configured_defaults().items():
        if secret and not keys[provider].strip():
            keys[provider] = WORKSPACE_DEFAULT_MARKER
    return keys


def effective_keys_for_user(
    uid: str,
    email: Optional[str],
    requested_keys: Optional[Dict[str, str]],
    saved_keys: Optional[Dict[str, str]] = None,
) -> Dict[str, str]:
    """Resolve request keys, replacing the marker with server-side secrets."""
    keys = {provider: (saved_keys or {}).get(provider, "") or "" for provider in PROVIDER_NAMES}
    for provider in PROVIDER_NAMES:
        if keys[provider] == WORKSPACE_DEFAULT_MARKER:
            keys[provider] = ""
    for provider, value in (requested_keys or {}).items():
        if provider in keys and value and value != WORKSPACE_DEFAULT_MARKER:
            keys[provider] = value

    if user_has_workspace_defaults(uid, email):
        for provider, secret in _configured_defaults().items():
            if secret and not keys[provider].strip():
                keys[provider] = secret
    return keys
