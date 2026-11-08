"""Firebase Admin SDK initialization.

Reads credentials from environment variables — works both locally (.env)
and on Render (env vars set in dashboard).

Env vars needed (production):
  FIREBASE_PROJECT_ID
  FIREBASE_PRIVATE_KEY
  FIREBASE_CLIENT_EMAIL

If these are absent the module runs in LOCAL_DEV mode: auth is skipped and
a simple file-based Firestore mock is used so the app works without a
Firebase project.
"""

import os
import firebase_admin
from firebase_admin import credentials, firestore, auth as firebase_auth
from dotenv import load_dotenv

load_dotenv()

_app = None
_db = None

# ── Detect local-dev mode (no Firebase credentials present) ───────────────────
LOCAL_DEV = not (
    os.environ.get("FIREBASE_PROJECT_ID") and
    os.environ.get("FIREBASE_PRIVATE_KEY") and
    os.environ.get("FIREBASE_CLIENT_EMAIL")
)

if LOCAL_DEV:
    print("[Firebase] LOCAL_DEV mode — Firebase auth disabled, using in-memory store.")


def _init():
    global _app, _db
    if LOCAL_DEV or _app is not None:
        return

    private_key = os.environ["FIREBASE_PRIVATE_KEY"].replace("\\n", "\n")

    cred = credentials.Certificate({
        "type": "service_account",
        "project_id": os.environ["FIREBASE_PROJECT_ID"],
        "private_key_id": os.getenv("FIREBASE_PRIVATE_KEY_ID", ""),
        "private_key": private_key,
        "client_email": os.environ["FIREBASE_CLIENT_EMAIL"],
        "client_id": os.getenv("FIREBASE_CLIENT_ID", ""),
        "auth_uri": "https://accounts.google.com/o/oauth2/auth",
        "token_uri": "https://oauth2.googleapis.com/token",
    })

    _app = firebase_admin.initialize_app(cred)
    _db = firestore.client()
    print(f"[Firebase] Initialized — project: {os.environ['FIREBASE_PROJECT_ID']}")


def get_db():
    """Return the Firestore client (initializes on first call)."""
    _init()
    return _db


# ── LOCAL_DEV token: accept any non-empty string as uid ───────────────────────
_LOCAL_DEV_UID = "local-dev-user"

def verify_token(token: str) -> str:
    """
    Verify a Firebase ID token and return the user's uid.
    In LOCAL_DEV mode any non-empty token is accepted and returns a fixed uid.
    Raises ValueError if the token is invalid or expired.
    """
    return verify_token_claims(token)["uid"]


def verify_token_claims(token: str) -> dict:
    """Verify a token and return the claims needed for access decisions."""
    if LOCAL_DEV:
        if token:
            return {"uid": _LOCAL_DEV_UID, "email": None}
        raise ValueError("Empty token")

    _init()
    try:
        decoded = firebase_auth.verify_id_token(token)
        return {"uid": decoded["uid"], "email": decoded.get("email")}
    except Exception as e:
        raise ValueError(f"Invalid Firebase token: {e}")
