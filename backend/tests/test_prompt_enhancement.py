import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from backend.prompt_enhancement import SYSTEM_PROMPT, enhance_prompt


def config():
    return SimpleNamespace(
        master_model={"id": "master", "provider": "groq"},
        council_models=[
            {"id": "master", "provider": "groq"},
            {"id": "fallback", "provider": "gemini"},
        ],
        keys={"groq": "groq-key", "gemini": "gemini-key"},
    )


class PromptEnhancementTests(unittest.IsolatedAsyncioTestCase):
    async def test_returns_only_enhanced_prompt_from_master(self):
        query = AsyncMock(return_value={"content": "  Explain caching with a practical example.  "})

        with patch("backend.prompt_enhancement.query_model", query):
            result = await enhance_prompt("explain cache", config())

        self.assertEqual(result, "Explain caching with a practical example.")
        call = query.await_args.kwargs
        self.assertEqual(call["model"], "master")
        self.assertEqual(call["messages"][0], {"role": "system", "content": SYSTEM_PROMPT})
        self.assertEqual(call["messages"][1], {"role": "user", "content": "explain cache"})

    async def test_falls_back_to_a_council_model(self):
        query = AsyncMock(side_effect=[None, {"content": "Enhanced by fallback"}])

        with patch("backend.prompt_enhancement.query_model", query):
            result = await enhance_prompt("draft", config())

        self.assertEqual(result, "Enhanced by fallback")
        self.assertEqual([call.kwargs["model"] for call in query.await_args_list], ["master", "fallback"])

    async def test_provider_error_text_is_not_returned_as_a_prompt(self):
        query = AsyncMock(side_effect=[
            {"content": "Gemini API blocked response: SAFETY"},
            {"content": "Safe fallback prompt"},
        ])

        with patch("backend.prompt_enhancement.query_model", query):
            result = await enhance_prompt("draft", config())

        self.assertEqual(result, "Safe fallback prompt")

    async def test_returns_none_when_no_configured_model_responds(self):
        with patch("backend.prompt_enhancement.query_model", AsyncMock(return_value=None)):
            result = await enhance_prompt("draft", config())

        self.assertIsNone(result)


if __name__ == "__main__":
    unittest.main()
