"""DIA Pulse — Short 2-Speaker Interactive TTS Audio Explainer (Phase C — V3.0).

Generates a complete, natural conversational walkthrough between:
- Alex (Builder / Candidate — asks sharp intuition & edge-case questions)
- Maya (Principal Engineer Mentor — explains the DSA pattern trigger & state transitions)

Guarantees every conversation ends on a complete Mentor resolution or Candidate's
satisfied takeaway — NEVER cutting off mid-way on an unanswered question.
"""

import asyncio
import base64
import logging
import re
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from app.providers.base import LLMProvider
from app.providers.manager import ProviderManager
from app.agents.json_utils import parse_agent_json

logger = logging.getLogger(__name__)

VOICE_MAP = {
    "Alex": "en-US-AndrewNeural",
    "Maya": "en-US-AvaNeural",
}


class DialogueTurn(BaseModel):
    speaker: Literal["Alex", "Maya"] = Field(..., description="'Alex' (curious candidate) or 'Maya' (mentor)")
    text: str = Field(
        ...,
        description="Natural spoken sentence(s), 16-36 words max. Write Big-O phonetically like 'O of N' instead of symbols.",
    )
    step_index: int = Field(
        ...,
        ge=0,
        description="0-based index into the VisualTrace steps that should be displayed while this turn plays",
    )


class AudioDialogueOutput(BaseModel):
    headline: str = Field(..., description="Punchy 5-8 word episode title")
    key_takeaway: str = Field(..., description="1-sentence core pattern mental model")
    turns: List[DialogueTurn] = Field(
        ...,
        min_length=4,
        max_length=8,
        description="6 complete back-and-forth dialogue turns ending on Mentor's full answer or Candidate's satisfied wrap-up (never ending on a question!)",
    )


SYSTEM_PROMPT = """You are the scriptwriter for 'DIA Pulse', a warm, easy-to-follow interactive
voice coaching walkthrough between two friendly developers:

Speakers:
- Alex (Candidate): Curious learner thinking out loud — starts from the brute-force instinct, asks sharp questions about state transitions or edge cases, and confirms understanding when things click.
- Maya (Mentor): Encouraging mentor who explains things in plain, everyday English — zero stiff textbook jargon! She connects how you spot the brute-force bottleneck and make the mental leap to the optimal solution.

Rules:
1. COMPLETE CONVERSATION ARC (NEVER CUT OFF MID-QUESTION):
   - Write 6 crisp turns (or 5-7 turns) that reach a natural, satisfying conclusion.
   - NEVER end the dialogue on an unanswered question ('?')!
   - If Alex asks a final verification or edge-case question (e.g., Turn 5), Maya MUST answer it completely in Turn 6 (and optionally Alex can confirm satisfaction), so the listener walks away with 100% closure.
   - The final turn MUST be a declarative resolution from Maya or a satisfied 'Aha, that clicks!' wrap-up statement from Alex (zero question marks).
2. Keep each turn concise (16 to 34 words), conversational, and easy to follow on the go. Write Big-O phonetically like "O of N" or "O of N log N" instead of code symbols.
3. Map `step_index` progressively from 0 up to `max_step` so the visual simulator advances in lockstep with the conversation, ending on `max_step`.
4. Return ONLY valid JSON matching the schema."""


def _clean_for_speech(text: str) -> str:
    """Convert raw mathematical/code notation into smooth spoken phrasing for TTS."""
    cleaned = text.strip()
    cleaned = re.sub(r"\bO\(\s*1\s*\)", "O of 1", cleaned)
    cleaned = re.sub(r"\bO\(\s*[nN]\s*\)", "O of N", cleaned)
    cleaned = re.sub(r"\bO\(\s*[nN]\s*log\s*[nN]\s*\)", "O of N log N", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\bO\(\s*[nN]\^2\s*\)", "O of N squared", cleaned)
    cleaned = cleaned.replace("->", " to ").replace("=>", " gives ")
    cleaned = re.sub(r"[{}\[\]`]", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def is_dialogue_resolved(turns: Optional[List[Dict[str, Any]]]) -> bool:
    """Return True iff the dialogue is non-empty and ends on a resolved statement (never an unanswered question)."""
    if not turns or len(turns) < 2:
        return False
    last = turns[-1]
    last_text = str(last.get("text") or "").strip()
    if not last_text:
        return False
    # Never allow ending on any question mark
    if last_text.endswith("?"):
        return False
    # Never allow ending on Candidate asking an embedded question without Mentor answering
    if last.get("speaker") == "Alex" and "?" in last_text:
        return False
    return True


def ensure_complete_closing_turn(
    turns_dicts: List[Dict[str, Any]],
    key_takeaway: str,
    visual_steps: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Deterministic safeguard: guarantees the dialogue never cuts off on an unanswered question."""
    if not turns_dicts:
        return turns_dicts

    max_step = max(0, len(visual_steps) - 1)
    if is_dialogue_resolved(turns_dicts):
        return turns_dicts

    final_narration = ""
    if visual_steps:
        last_step_obj = visual_steps[-1]
        final_narration = str(last_step_obj.get("narration") or last_step_obj.get("title") or "").strip()

    spoken_final = _clean_for_speech(final_narration)
    spoken_takeaway = _clean_for_speech(key_takeaway).rstrip("?.! ")

    last_speaker = turns_dicts[-1].get("speaker", "Alex")
    if last_speaker == "Alex":
        if spoken_final:
            # Keep Maya's closing explanation concise (<= 38 words) and completely declarative
            first_sentence = spoken_final.split(". ")[0].rstrip("?.! ")
            resolution_text = (
                f"Great catch! {first_sentence}. {spoken_takeaway}, which wraps up the whole check cleanly."
                if spoken_takeaway and spoken_takeaway.lower() not in first_sentence.lower()
                else f"Great catch! {first_sentence}, locking in our optimal answer cleanly with zero gaps."
            )
        else:
            resolution_text = (
                f"Great question! {spoken_takeaway or 'We verify the invariant in a single pass'}, "
                "which locks in the final answer cleanly."
            )

        turns_dicts.append(
            {
                "speaker": "Maya",
                "voice": VOICE_MAP["Maya"],
                "text": resolution_text.replace("?", "."),
                "step_index": max_step,
                "audio_url": None,
            }
        )
    else:
        # Maya ended with a rhetorical question — close with Alex's satisfied realization!
        turns_dicts.append(
            {
                "speaker": "Alex",
                "voice": VOICE_MAP["Alex"],
                "text": (
                    f"Aha, that clicks completely! {spoken_takeaway or 'Tracking that invariant step by step'} "
                    "makes the optimal solution super clean."
                ).replace("?", "!"),
                "step_index": max_step,
                "audio_url": None,
            }
        )

    return turns_dicts


async def synthesize_turn_mp3_data_url(text: str, speaker: str, timeout: float = 15.0) -> Optional[str]:
    """Synthesize a single dialogue turn to a base64 MP3 data URL via installed `edge-tts`."""
    try:
        import edge_tts

        voice = VOICE_MAP.get(speaker, "en-US-AvaNeural")

        async def _stream_bytes() -> bytes:
            communicate = edge_tts.Communicate(text, voice, rate="+8%")
            buf = bytearray()
            async for chunk in communicate.stream():
                if chunk.get("type") == "audio" and chunk.get("data"):
                    buf.extend(chunk["data"])
            return bytes(buf)

        mp3_bytes = await asyncio.wait_for(_stream_bytes(), timeout=timeout)
        if not mp3_bytes:
            return None
        b64 = base64.b64encode(mp3_bytes).decode("ascii")
        return f"data:audio/mpeg;base64,{b64}"
    except Exception as e:
        logger.warning("edge-tts synthesis fallback for turn (%s): %s", speaker, e)
        return None


class AudioExplainerGenerator:
    def __init__(self, provider_manager: ProviderManager):
        self.provider_manager = provider_manager

    async def generate_explainer(
        self,
        problem_title: str,
        problem_description: str,
        primary_pattern: Optional[str],
        visual_steps: List[Dict[str, Any]],
        synthesize_audio: bool = True,
        provider_override: Optional[LLMProvider] = None,
        tags: Optional[List[str]] = None,
        visualizer_type: Optional[str] = None,
        data_structures: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        max_step = max(0, len(visual_steps) - 1)
        steps_summary = "\n".join(
            f"Step {s.get('step', idx)} (step_index={idx}): {s.get('title', '')} — {s.get('narration', '')}"
            for idx, s in enumerate(visual_steps[:10])
        )
        tags_str = ", ".join(str(t) for t in (tags or []) if t)
        ds_str = ", ".join(str(d) for d in (data_structures or []) if d)
        domain_guard = ""
        lower_blob = f"{tags_str} {primary_pattern or ''} {ds_str}".lower()
        if visualizer_type == "graph" or any(tok in lower_blob for tok in ("graph", "dsu", "union", "shortest path", "bipartite")):
            domain_guard = (
                "\nDOMAIN ALIGNMENT (CRITICAL): This is a Graph / DSU problem. "
                "Alex & Maya MUST discuss vertices, edges, connected components, DSU unions/components, or graph traversals matching the Visual Simulation Steps. "
                "NEVER invent 1D array subsegments, difference arrays, or array sorting unless explicitly present in the Visual Simulation Steps."
            )
        elif visualizer_type == "tree":
            domain_guard = (
                "\nDOMAIN ALIGNMENT (CRITICAL): This is a Tree problem. Focus strictly on nodes, parent/child edges, subtrees, and tree traversals."
            )
        elif visualizer_type == "dp_grid":
            domain_guard = (
                "\nDOMAIN ALIGNMENT (CRITICAL): This is a 2D DP Grid problem. Focus strictly on DP states, rows/columns, base cases, and transition formulas."
            )

        prompt = f"""Problem Title: {problem_title}
Visualizer Mode: {visualizer_type or "auto"}
Verified Topic Tags: {tags_str or "None provided"}
Primary DSA Pattern: {primary_pattern or "Optimal Pattern"}
Key Data Structures: {ds_str or "Auto"}
Problem Summary:
{problem_description[:1500]}

Visual Simulation Steps (valid step_index range: 0 to {max_step}):
{steps_summary or "Step 0: Initialize state and apply optimal pattern."}
{domain_guard}

Generate a complete 6-turn Alex & Maya coaching dialogue synced across step_index 0..{max_step}.
IMPORTANT: Do NOT end on an unanswered question! Ensure Maya resolves Alex's final question or Alex closes with satisfied understanding."""

        schema = AudioDialogueOutput.model_json_schema()
        response = await self.provider_manager.generate_with_fallback(
            prompt=f"{SYSTEM_PROMPT}\n\n{prompt}",
            schema=schema,
            temperature=0.35,
            tier="fast",
            provider_override=provider_override,
        )

        dialogue = parse_agent_json(
            response.content,
            AudioDialogueOutput,
            provider=response.provider,
            agent_name="audio_explainer",
        )

        # Clamp step_index safely to [0, max_step]
        turns_dicts: List[Dict[str, Any]] = []
        for t in dialogue.turns:
            clamped_idx = min(max(0, t.step_index), max_step)
            turns_dicts.append(
                {
                    "speaker": t.speaker,
                    "voice": VOICE_MAP.get(t.speaker, "en-US-AvaNeural"),
                    "text": t.text.strip(),
                    "step_index": clamped_idx,
                    "audio_url": None,
                }
            )

        # Guarantee the conversation NEVER cuts off mid-way on a question
        turns_dicts = ensure_complete_closing_turn(
            turns_dicts=turns_dicts,
            key_takeaway=dialogue.key_takeaway,
            visual_steps=visual_steps,
        )

        tts_engine = "browser_speech_fallback"
        if synthesize_audio and turns_dicts:
            audio_urls = await asyncio.gather(
                *(synthesize_turn_mp3_data_url(t["text"], t["speaker"]) for t in turns_dicts)
            )
            synthesized_count = 0
            for idx, url in enumerate(audio_urls):
                turns_dicts[idx]["audio_url"] = url
                if url:
                    synthesized_count += 1
            if synthesized_count > 0:
                tts_engine = "edge-tts-neural"

        return {
            "headline": dialogue.headline,
            "key_takeaway": dialogue.key_takeaway,
            "visualizer_type": visualizer_type,
            "tts_engine": tts_engine,
            "provider": response.provider,
            "model": response.model,
            "turns": turns_dicts,
        }
