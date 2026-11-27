"""Prompt enhancement using the user's configured models."""

from typing import Any, Dict, List, Optional

from .providers import query_model


SYSTEM_PROMPT = """You improve user prompts before they are sent to an AI assistant.

Return only the enhanced prompt. Do not answer the prompt and do not add commentary.
Preserve the user's intent, language, facts, constraints, and requested output format.
Improve clarity, context, structure, and specificity where useful, but do not invent
requirements or assume facts the user did not provide. If the prompt is already clear,
make only light improvements."""


def _model_dict(model: Any) -> Dict[str, str]:
    return model.dict() if hasattr(model, "dict") else model


def _candidate_models(config: Any) -> List[Dict[str, str]]:
    """Return the master model followed by unique council fallbacks."""
    candidates = [_model_dict(config.master_model)]
    candidates.extend(_model_dict(model) for model in config.council_models)

    unique_candidates = []
    seen_ids = set()
    for candidate in candidates:
        model_id = candidate.get("id")
        if model_id and model_id not in seen_ids:
            unique_candidates.append(candidate)
            seen_ids.add(model_id)
    return unique_candidates[:3]


async def enhance_prompt(content: str, config: Any) -> Optional[str]:
    """Enhance a prompt with configured-model fallback, returning only prompt text."""
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": content},
    ]

    for candidate in _candidate_models(config):
        provider = candidate.get("provider")
        api_key = config.keys.get(provider, "")
        if not provider or not api_key:
            continue

        response = await query_model(
            model=candidate["id"],
            provider=provider,
            api_key=api_key,
            messages=messages,
            timeout=25.0,
        )
        enhanced = (response or {}).get("content", "").strip()
        provider_error = enhanced.startswith(("Gemini API Error:", "Gemini API blocked response:"))
        if enhanced and len(enhanced) <= 12000 and not provider_error:
            return enhanced

    return None
