import os
import unittest
from unittest.mock import patch

from backend.default_keys import (
    WORKSPACE_DEFAULT_MARKER,
    effective_keys_for_user,
    present_keys_for_user,
    workspace_defaults_for_user,
)


class WorkspaceDefaultTests(unittest.TestCase):
    def test_defaults_are_available_to_all_authenticated_users_without_allowlist(self):
        with patch.dict(os.environ, {"DEFAULT_GROQ_KEY": "server-secret"}, clear=True):
            availability = workspace_defaults_for_user("user-1", "user@example.com")
            presented = present_keys_for_user("user-1", "user@example.com", None)
            effective = effective_keys_for_user(
                "user-1",
                "user@example.com",
                {"groq": WORKSPACE_DEFAULT_MARKER},
            )

        self.assertTrue(availability["groq"])
        self.assertEqual(presented["groq"], WORKSPACE_DEFAULT_MARKER)
        self.assertNotIn("server-secret", presented.values())
        self.assertEqual(effective["groq"], "server-secret")

    def test_explicit_allowlist_can_restrict_workspace_defaults(self):
        environment = {
            "DEFAULT_GROQ_KEY": "server-secret",
            "DEFAULT_API_KEY_USERS": "approved@example.com",
        }
        with patch.dict(os.environ, environment, clear=True):
            availability = workspace_defaults_for_user("user-2", "other@example.com")
            presented = present_keys_for_user(
                "user-2",
                "other@example.com",
                {"groq": WORKSPACE_DEFAULT_MARKER},
            )

        self.assertFalse(availability["groq"])
        self.assertEqual(presented["groq"], "")

    def test_personal_key_remains_selected_over_workspace_default(self):
        with patch.dict(os.environ, {"DEFAULT_GROQ_KEY": "server-secret"}, clear=True):
            presented = present_keys_for_user(
                "user-1",
                "user@example.com",
                {"groq": "personal-secret"},
            )
            effective = effective_keys_for_user(
                "user-1",
                "user@example.com",
                {"groq": "personal-secret"},
            )

        self.assertEqual(presented["groq"], "personal-secret")
        self.assertEqual(effective["groq"], "personal-secret")


if __name__ == "__main__":
    unittest.main()
