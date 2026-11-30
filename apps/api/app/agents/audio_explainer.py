"""DIA Pulse — NotebookLM-Style Short 2-Speaker TTS Audio Explainer (Phase C — V3.0).

Generates a crisp 60–90 second conversational walkthrough between:
- Alex (Builder / Candidate — asks sharp intuition & edge-case questions)
- Maya (Principal Engineer Mentor — explains the DSA pattern trigger & state transitions)

Each turn is tagged with `step_index` so the frontend Graph/Tree/Array/DP simulator
advances automatically in lockstep with the spoken explanation, and synthesized into
neural MP3 audio segments via `edge-tts` (`en-US-AndrewNeural` + `en-US-AvaNeural`).
"""

import asyncio
import base64
import logging
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from app.providers.manager import ProviderManager
from app.agents.json_utils import parse_agent_json

logger = logging.getLogger(__name__)

VOICE_MAP = {
    "Alex": "en-US-AndrewNeural",
    "Maya": "en-US-AvaNeural",
}


class DialogueTurn(BaseModel):
    speaker: Literal["Alex", "Maya"] = Field(..., description="'Alex' (curious dev) or 'Maya' (mentor)")
    text: str = Field(
        ...,
        description="Natural spoken sentence(s), 15-35 words max. Write Big-O phonetically like 'O of N' instead of symbols.",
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
        description="4 to 6 crisp, high-signal back-and-forth dialogue turns (~60-90s total)",
    )


SYSTEM_PROMPT = """You are the scriptwriter for 'DIA Pulse', a warm, easy-to-follow 60-to-75-second
on-the-go audio walkthrough between two friendly developers:

Speakers:
- Alex: Curious learner thinking out loud — starts from the simple brute-force instinct and asks 'Wait, why is that slow?' or 'How do we spot the shortcut?'
- Maya: Encouraging mentor who explains things in super plain, everyday English — zero stiff textbook jargon! She connects how you spot the brute-force bottleneck and make the mental leap to the optimal trick.

Rules:
1. Keep it EASY, FUN, and ON-THE-GO: 4 to 6 short turns total, 16 to 30 words per turn. Zero podcast intros. Start right on the intuitive mental picture!
2. Speak like two smart friends grabbing coffee: use concrete visual metaphors (sliding a window, shrinking two walls, locking in the closest city) and write Big-O phonetically like "O of N" instead of symbols or code syntax.
3. Map every turn's `step_index` sequentially across the provided simulation steps (from 0 up to max_step) so the visual diagram animates alongside your voices.
4. Return ONLY valid JSON matching the schema."""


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
    ) -> Dict[str, Any]:
        max_step = max(0, len(visual_steps) - 1)
        steps_summary = "\n".join(
            f"Step {s.get('step', idx)}: {s.get('title', '')} — {s.get('narration', '')}"
            for idx, s in enumerate(visual_steps[:10])
        )

        prompt = f"""Problem Title: {problem_title}
Primary DSA Pattern: {primary_pattern or "Optimal Pattern"}
Problem Summary:
{problem_description[:1500]}

Visual Simulation Steps (valid step_index range: 0 to {max_step}):
{steps_summary or "Step 0: Initialize state and apply optimal pattern."}

Generate a tight, productive 4-to-6 turn Alex & Maya dialogue synced to these step indices."""

        schema = AudioDialogueOutput.model_json_schema()
        response = await self.provider_manager.generate_with_fallback(
            prompt=f"{SYSTEM_PROMPT}\n\n{prompt}",
            schema=schema,
            temperature=0.35,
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
                    "text": t.text,
                    "step_index": clamped_idx,
                    "audio_url": None,
                }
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
            "tts_engine": tts_engine,
            "provider": response.provider,
            "model": response.model,
            "turns": turns_dicts,
        }
