"""3-stage LLM Council orchestration."""

from typing import List, Dict, Any, Tuple, Optional
from .providers import query_models_parallel, query_model
from .firestore_memory import get_memory_prompt
from .answer_quality import evaluate_answer_quality


async def stage1_collect_responses(
    user_query: str,
    conversation_history: List[Dict[str, Any]] = None,
    uid: Optional[str] = None,
    config: Any = None
) -> List[Dict[str, Any]]:
    """
    Stage 1: Collect individual responses from all council models.
    """
    messages = []

    # Inject persistent memory as system prompt (per-user if uid provided)
    memory_prompt = get_memory_prompt(uid) if uid else None
    if memory_prompt:
        messages.append({"role": "system", "content": memory_prompt})

    # Add conversation history
    if conversation_history:
        for msg in conversation_history:
            if msg.get('role') == 'user':
                messages.append({"role": "user", "content": msg.get('content', '')})
            elif msg.get('role') == 'assistant' and msg.get('stage3'):
                messages.append({"role": "assistant", "content": msg['stage3'].get('response', '')})

    # Add current query
    messages.append({"role": "user", "content": user_query})

    # Query all council models in parallel
    models_config = [m.dict() for m in config.council_models]
    responses = await query_models_parallel(models_config, config.keys, messages)

    stage1_results = []
    for model, response in responses.items():
        if response is not None:
            stage1_results.append({
                "model": model,
                "response": response.get('content', '')
            })

    return stage1_results


async def stage2_collect_rankings(
    user_query: str,
    stage1_results: List[Dict[str, Any]],
    conversation_history: List[Dict[str, Any]] = None,
    config: Any = None
) -> Tuple[List[Dict[str, Any]], Dict[str, str]]:
    """
    Stage 2: Each model ranks the anonymized responses.
    """
    labels = [chr(65 + i) for i in range(len(stage1_results))]

    label_to_model = {
        f"Response {label}": result['model']
        for label, result in zip(labels, stage1_results)
    }

    responses_text = "\n\n".join([
        f"Response {label}:\n{result['response']}"
        for label, result in zip(labels, stage1_results)
    ])

    ranking_prompt = f"""You are evaluating different responses to the following question:

Question: {user_query}

Here are the responses from different models (anonymized):

{responses_text}

Your task:
1. First, evaluate each response individually. For each response, explain what it does well and what it does poorly.
2. Then, at the very end of your response, provide a final ranking.

IMPORTANT: Your final ranking MUST be formatted EXACTLY as follows:
- Start with the line "FINAL RANKING:" (all caps, with colon)
- Then list the responses from best to worst as a numbered list
- Each line should be: number, period, space, then ONLY the response label (e.g., "1. Response A")
- Do not add any other text or explanations in the ranking section

Example of the correct format for your ENTIRE response:

Response A provides good detail on X but misses Y...
Response B is accurate but lacks depth on Z...
Response C offers the most comprehensive answer...

FINAL RANKING:
1. Response C
2. Response A
3. Response B

Now provide your evaluation and ranking:"""

    messages = [{"role": "user", "content": ranking_prompt}]

    models_config = [m.dict() for m in config.council_models]
    responses = await query_models_parallel(models_config, config.keys, messages)

    stage2_results = []
    for model, response in responses.items():
        if response is not None:
            full_text = response.get('content', '')
            parsed = parse_ranking_from_text(full_text)
            stage2_results.append({
                "model": model,
                "ranking": full_text,
                "parsed_ranking": parsed
            })

    return stage2_results, label_to_model


async def stage3_synthesize_final(
    user_query: str,
    stage1_results: List[Dict[str, Any]],
    stage2_results: List[Dict[str, Any]],
    conversation_history: List[Dict[str, Any]] = None,
    uid: Optional[str] = None,
    config: Any = None
) -> Dict[str, Any]:
    """
    Stage 3: Chairman synthesizes final response with intelligent prompt budgeting
    and automatic fallback across models.
    """
    import asyncio

    if not stage1_results:
        return {
            "model": "error",
            "response": "No responses available to synthesize."
        }

    # ── 1. Calculate unbiased aggregate peer rankings (excluding self-ratings) ─
    labels = [chr(65 + i) for i in range(len(stage1_results))]
    label_to_model = {
        f"Response {label}": result['model']
        for label, result in zip(labels, stage1_results)
    }
    aggregate_rankings = calculate_aggregate_rankings(stage2_results, label_to_model)
    leaderboard_text = "\n".join([
        f"#{i+1}: {agg['model']} (Average Peer Rank: {agg['average_rank']}, votes: {agg['rankings_count']})"
        for i, agg in enumerate(aggregate_rankings)
    ])

    # ── 2. Format Stage 1 text (with per-model truncation to prevent HTTP 413) ──
    stage1_parts = []
    for r in stage1_results:
        resp = r.get('response', '').strip()
        if len(resp) > 2500:
            resp = resp[:2500] + "\n...[response trimmed for length]..."
        stage1_parts.append(f"Model: {r['model']}\nResponse: {resp}")
    stage1_text = "\n\n".join(stage1_parts)

    # ── 3. Format Stage 2 text (summarize/truncate long critiques) ───────────
    stage2_parts = []
    for r in stage2_results:
        rank_text = r.get('ranking', '').strip()
        if len(rank_text) > 1200:
            if "FINAL RANKING:" in rank_text:
                critique, final_rank = rank_text.split("FINAL RANKING:", 1)
                rank_text = critique[:800] + "\n...[critique trimmed]...\n\nFINAL RANKING:" + final_rank
            else:
                rank_text = rank_text[:1200] + "\n...[ranking trimmed]..."
        stage2_parts.append(f"Model: {r['model']}\nRanking:\n{rank_text}")
    stage2_text = "\n\n".join(stage2_parts)

    # ── 4. Format conversation history context ──────────────────────────────
    context_summary = ""
    if conversation_history and len(conversation_history) > 0:
        context_parts = []
        for msg in conversation_history[-4:]:
            if msg.get('role') == 'user':
                context_parts.append(f"User: {msg.get('content', '')[:300]}")
            elif msg.get('role') == 'assistant' and msg.get('stage3'):
                context_parts.append(f"Council: {msg['stage3'].get('response', '')[:300]}...")
        if context_parts:
            context_summary = f"\n\nCONVERSATION HISTORY:\n" + "\n".join(context_parts)

    chairman_prompt = f"""You are the Chairman of an LLM Council. Multiple AI models have provided responses to a user's question, and then ranked each other's responses in a double-blind peer review (self-votes are excluded from the aggregate leaderboard to prevent bias).{context_summary}

Current Question: {user_query}

STAGE 1 - Individual Responses:
{stage1_text}

STAGE 2 - Peer Rankings:
{stage2_text}

STAGE 2 AGGREGATE LEADERBOARD (Unbiased — self-votes excluded):
{leaderboard_text}

Your task as Chairman is to synthesize all of this information into a single, accurate answer to the user's current question. Consider:
- The conversation history and context (if any)
- The individual responses and their insights
- The peer rankings and leaderboard (noting which responses peers favored)
- Any patterns of agreement or disagreement

Output rules:
- Return only the answer for the user. Do not describe the council, chairman, stages, peer review, rankings, models, or how the answer was generated.
- Do not add a meta preamble such as "This response represents the LLM Council's collective wisdom" or explain why the answer was selected.
- For a greeting or simple question, respond briefly and naturally instead of padding the answer.
- Use markdown only when it improves readability.

Provide a clear, well-reasoned final answer:"""

    # Build messages for chairman — prepend memory if available
    chairman_messages = []
    memory_prompt = get_memory_prompt(uid) if uid else None
    if memory_prompt:
        chairman_messages.append({"role": "system", "content": memory_prompt})
    chairman_messages.append({"role": "user", "content": chairman_prompt})

    # ── 5. Build candidate models list for Stage 3 (Master + Fallbacks) ───────
    master_dict = config.master_model.dict() if hasattr(config.master_model, 'dict') else config.master_model
    candidates = [master_dict]

    # Add fallback models from council that have an active key
    for m in config.council_models:
        m_dict = m.dict() if hasattr(m, 'dict') else m
        if m_dict["id"] != master_dict["id"] and m_dict.get("provider") in config.keys and config.keys[m_dict["provider"]]:
            # Prioritize Gemini models as fallbacks because of their 1M context window
            if m_dict.get("provider") == "gemini":
                candidates.insert(1, m_dict)
            else:
                candidates.append(m_dict)

    # Deduplicate candidates while preserving order
    seen_ids = set()
    unique_candidates = []
    for c in candidates:
        if c["id"] not in seen_ids:
            seen_ids.add(c["id"])
            unique_candidates.append(c)

    # ── 6. Try candidates sequentially with retries ─────────────────────────
    last_error_model = master_dict["id"]
    for idx, model_cfg in enumerate(unique_candidates):
        provider = model_cfg["provider"]
        model_id = model_cfg["id"]
        api_key = config.keys.get(provider, "")
        if not api_key:
            continue

        if idx > 0:
            print(f"[Stage 3] Primary chairman failed; falling back to {model_id} ({provider})...")

        for attempt in range(2):
            response = await query_model(
                model=model_id,
                provider=provider,
                api_key=api_key,
                messages=chairman_messages,
                timeout=60.0
            )
            if response and response.get('content'):
                return {
                    "model": model_id,
                    "response": response['content']
                }
            if attempt == 0:
                await asyncio.sleep(1.5)

        last_error_model = model_id

    # ── 7. Graceful Fallback: Use top-ranked Stage 1 answer ──────────────────
    if aggregate_rankings and stage1_results:
        top_model_id = aggregate_rankings[0]["model"]
        for r in stage1_results:
            if r["model"] == top_model_id and r.get("response"):
                return {
                    "model": top_model_id,
                    "response": r["response"]
                }

    return {
        "model": last_error_model,
        "response": "Error: Unable to generate final synthesis."
    }


def parse_ranking_from_text(ranking_text: str) -> List[str]:
    """Parse the FINAL RANKING section from the model's response."""
    import re

    if "FINAL RANKING:" in ranking_text:
        parts = ranking_text.split("FINAL RANKING:")
        if len(parts) >= 2:
            ranking_section = parts[1]
            numbered_matches = re.findall(r'\d+\.\s*Response [A-Z]', ranking_section)
            if numbered_matches:
                return [re.search(r'Response [A-Z]', m).group() for m in numbered_matches]
            matches = re.findall(r'Response [A-Z]', ranking_section)
            return matches

    matches = re.findall(r'Response [A-Z]', ranking_text)
    return matches


def calculate_aggregate_rankings(
    stage2_results: List[Dict[str, Any]],
    label_to_model: Dict[str, str]
) -> List[Dict[str, Any]]:
    """
    Calculate aggregate rankings across all judge models, strictly EXCLUDING
    self-ratings to prevent self-enhancement bias.
    """
    from collections import defaultdict

    model_positions = defaultdict(list)
    has_multiple_models = len(stage2_results) > 1

    for ranking in stage2_results:
        judge_model = ranking.get('model')
        parsed_ranking = parse_ranking_from_text(ranking['ranking'])

        # Exclude the judge's own response so only peer ratings count
        peer_labels = []
        for label in parsed_ranking:
            if label in label_to_model:
                candidate_model = label_to_model[label]
                # Skip self-votes when there are multiple models in the council
                if not has_multiple_models or candidate_model != judge_model:
                    peer_labels.append(label)

        # Normalize relative positions among peers (1, 2, 3...)
        for position, label in enumerate(peer_labels, start=1):
            candidate_model = label_to_model[label]
            model_positions[candidate_model].append(position)

    aggregate = []
    for model, positions in model_positions.items():
        if positions:
            aggregate.append({
                "model": model,
                "average_rank": round(sum(positions) / len(positions), 2),
                "rankings_count": len(positions)
            })

    aggregate.sort(key=lambda x: x['average_rank'])
    return aggregate


def generate_conversation_title(user_query: str) -> str:
    """Generate a short title from the first user message."""
    title = ' '.join(user_query.strip().split())
    if len(title) > 50:
        title = title[:47] + "..."
    return title if title else "Untitled Chat"


async def run_full_council(
    user_query: str,
    conversation_history: List[Dict[str, Any]] = None,
    uid: Optional[str] = None,
    config: Any = None
) -> Tuple[List, List, Dict, Dict]:
    """Run the complete 3-stage council process."""
    stage1_results = await stage1_collect_responses(user_query, conversation_history, uid=uid, config=config)

    if not stage1_results:
        return [], [], {
            "model": "error",
            "response": "All models failed to respond. Please try again."
        }, {}

    stage2_results, label_to_model = await stage2_collect_rankings(
        user_query, stage1_results, conversation_history, config=config
    )

    aggregate_rankings = calculate_aggregate_rankings(stage2_results, label_to_model)

    stage3_result = await stage3_synthesize_final(
        user_query, stage1_results, stage2_results, conversation_history, uid=uid, config=config
    )
    try:
        quality = await evaluate_answer_quality(
            user_query,
            stage3_result.get("response", ""),
            stage3_result.get("model", ""),
            stage1_results,
            stage2_results,
            label_to_model,
            config,
        )
    except Exception as error:
        print(f"[Answer Quality] Evaluation failed: {type(error).__name__}")
        quality = None
    if quality:
        stage3_result["quality"] = quality

    metadata = {
        "label_to_model": label_to_model,
        "aggregate_rankings": aggregate_rankings
    }

    return stage1_results, stage2_results, stage3_result, metadata
