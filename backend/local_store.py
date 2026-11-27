"""
In-memory store for LOCAL_DEV mode (no Firebase/Firestore credentials).
Data is lost on server restart — for local testing only.
"""

from datetime import datetime
from typing import Dict, Any, List, Optional
import uuid
from .default_keys import present_keys_for_user, workspace_defaults_for_user

# Structure: { uid: { conv_id: { ...meta, messages: [...] } } }
_conversations: Dict[str, Dict[str, Dict]] = {}

# Structure: { uid: { keys, council_models, master_model } }
_settings: Dict[str, Dict] = {}


# ── Conversations ─────────────────────────────────────────────────────────────

def list_conversations(uid: str) -> List[Dict[str, Any]]:
    convs = _conversations.get(uid, {})
    result = [
        {
            "id": c["id"],
            "title": c.get("title", "New Chat"),
            "created_at": c.get("created_at", ""),
            "updated_at": c.get("updated_at", ""),
            "message_count": len(c.get("messages", [])),
        }
        for c in convs.values()
    ]
    result.sort(key=lambda x: x["updated_at"], reverse=True)
    return result


def create_conversation(uid: str, conv_id: str) -> Dict[str, Any]:
    now = datetime.utcnow().isoformat()
    data = {
        "id": conv_id,
        "title": "New Chat",
        "created_at": now,
        "updated_at": now,
        "messages": [],
    }
    _conversations.setdefault(uid, {})[conv_id] = data
    return {**data}


def get_conversation(uid: str, conv_id: str) -> Optional[Dict[str, Any]]:
    conv = _conversations.get(uid, {}).get(conv_id)
    if conv is None:
        return None
    return {**conv}


def update_conversation_title(uid: str, conv_id: str, title: str):
    conv = _conversations.get(uid, {}).get(conv_id)
    if conv:
        conv["title"] = title
        conv["updated_at"] = datetime.utcnow().isoformat()


def add_user_message(uid: str, conv_id: str, content: str) -> str:
    conv = _conversations.get(uid, {}).get(conv_id)
    if conv is None:
        return ""
    now = datetime.utcnow().isoformat()
    msg = {"role": "user", "content": content, "timestamp": now}
    conv["messages"].append(msg)
    conv["updated_at"] = now
    return str(uuid.uuid4())


def add_assistant_message(uid, conv_id, stage1, stage2, stage3) -> str:
    conv = _conversations.get(uid, {}).get(conv_id)
    if conv is None:
        return ""
    now = datetime.utcnow().isoformat()
    msg = {
        "role": "assistant",
        "content": stage3.get("response", ""),
        "stage1": stage1,
        "stage2": stage2,
        "stage3": stage3,
        "timestamp": now,
    }
    conv["messages"].append(msg)
    conv["updated_at"] = now
    return str(uuid.uuid4())


def delete_conversation(uid: str, conv_id: str) -> bool:
    if conv_id in _conversations.get(uid, {}):
        del _conversations[uid][conv_id]
        return True
    return False


# ── Settings ──────────────────────────────────────────────────────────────────

def get_user_settings(uid: str, email: Optional[str] = None) -> Dict[str, Any]:
    saved = _settings.get(uid, {
        "keys": {"groq": "", "gemini": "", "cerebras": "", "openrouter": ""},
        "council_models": [],
        "master_model": None,
    })
    return {
        **saved,
        "keys": present_keys_for_user(uid, email, saved.get("keys")),
        "workspace_defaults": workspace_defaults_for_user(uid, email),
    }


def save_user_settings(uid: str, settings: Dict[str, Any]) -> None:
    _settings[uid] = {**settings, "updated_at": datetime.utcnow().isoformat()}
    print(f"[LocalStore:{uid[:8]}] Saved settings — {len(settings.get('council_models', []))} council models.")

