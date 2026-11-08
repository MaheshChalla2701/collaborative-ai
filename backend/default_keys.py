"""Server-managed provider defaults for explicitly approved users.

Provider secrets stay in the backend environment. The frontend only receives
a non-secret marker so approved users can see that a workspace key is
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
    """Return whether a user is listed for shared workspace defaults."""
    if uid == "local-dev-user" and any(_configured_defaults().values()):
        return True
    allowed = _allowed_users()
    if not allowed:
        return False
    if "*" in allowed:
        return True
    identities = {uid.casefold()}
    if email:
        identities.add(email.casefold())
    return bool(identities & allowed)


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
