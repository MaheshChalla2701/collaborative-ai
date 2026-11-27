import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from backend.answer_quality import (
    _parse_quality_scores,
    calculate_council_agreement,
    evaluate_answer_quality,
)


def config():
    return SimpleNamespace(
        master_model={"id": "master", "provider": "gemini"},
        council_models=[
            {"id": "one", "provider": "groq"},
            {"id": "two", "provider": "gemini"},
            {"id": "three", "provider": "openrouter"},
        ],
        keys={"groq": "groq-key", "gemini": "gemini-key", "openrouter": "openrouter-key"},
    )


STAGE1 = [
    {"model": "one", "response": "First reference"},
    {"model": "two", "response": "Second reference"},
    {"model": "three", "response": "Third reference"},
]
LABELS = {"Response A": "one", "Response B": "two", "Response C": "three"}


class AnswerQualityTests(unittest.TestCase):
    def test_parses_json_only_scores_and_clamps_bounds(self):
        scores = _parse_quality_scores(
            '```json\n{"relevance": 105, "factual_consistency": 82.4, "completeness": -3}\n```'
        )

        self.assertEqual(scores, {
            "relevance": 100,
            "factual_consistency": 82,
            "completeness": 0,
        })

    def test_rejects_missing_or_non_numeric_scores(self):
        self.assertIsNone(_parse_quality_scores('{"relevance": 90}'))
        self.assertIsNone(_parse_quality_scores(
            '{"relevance": "high", "factual_consistency": 80, "completeness": 70}'
        ))

    def test_council_agreement_reflects_top_choice_consensus(self):
        unanimous = [
            {"model": "one", "parsed_ranking": ["Response B", "Response A", "Response C"]},
            {"model": "two", "parsed_ranking": ["Response B", "Response C", "Response A"]},
            {"model": "three", "parsed_ranking": ["Response B", "Response A", "Response C"]},
        ]
        split = [
            {"model": "one", "parsed_ranking": ["Response A", "Response B", "Response C"]},
            {"model": "two", "parsed_ranking": ["Response B", "Response C", "Response A"]},
            {"model": "three", "parsed_ranking": ["Response C", "Response A", "Response B"]},
        ]

        self.assertEqual(calculate_council_agreement(STAGE1, unanimous, LABELS), 100)
        self.assertEqual(calculate_council_agreement(STAGE1, split, LABELS), 0)


class AnswerQualityAsyncTests(unittest.IsolatedAsyncioTestCase):
    async def test_evaluates_answer_dimensions_and_overall_quality(self):
        reviews = [
            {"model": "one", "parsed_ranking": ["Response B"]},
            {"model": "two", "parsed_ranking": ["Response B"]},
            {"model": "three", "parsed_ranking": ["Response B"]},
        ]
        evaluator = AsyncMock(return_value={
            "content": '{"relevance": 92, "factual_consistency": 84, "completeness": 88}'
        })

        with patch("backend.answer_quality.query_model", evaluator):
            quality = await evaluate_answer_quality(
                "Explain caching",
                "Caching stores reusable data.",
                "master",
                STAGE1,
                reviews,
                LABELS,
                config(),
            )

        self.assertEqual(quality, {
            "overall": 90,
            "level": "High",
            "relevance": 92,
            "factual_consistency": 84,
            "completeness": 88,
            "council_agreement": 100,
        })
        self.assertNotEqual(evaluator.await_args.kwargs["model"], "master")

    async def test_uses_fallback_when_an_evaluator_returns_invalid_json(self):
        evaluator = AsyncMock(side_effect=[
            {"content": "not json"},
            {"content": '{"relevance": 70, "factual_consistency": 65, "completeness": 60}'},
        ])

        with patch("backend.answer_quality.query_model", evaluator):
            quality = await evaluate_answer_quality(
                "Question",
                "Answer",
                "master",
                STAGE1,
                [],
                LABELS,
                config(),
            )

        self.assertIsNotNone(quality)
        self.assertEqual(evaluator.await_count, 2)


if __name__ == "__main__":
    unittest.main()
