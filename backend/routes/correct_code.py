"""
AirScript — /correct-code endpoint
Cleans and corrects air-handwritten Python code via llama3.2, streamed via SSE.
"""

import json
import difflib
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from services.ollama_service import chat_stream, chat_complete

router = APIRouter()


class CorrectCodeRequest(BaseModel):
    raw_code: str


def compute_diff(original: str, corrected: str) -> list[dict]:
    """Compute line-level diff between raw and corrected code."""
    orig_lines = original.splitlines()
    corr_lines = corrected.splitlines()
    differ = difflib.SequenceMatcher(None, orig_lines, corr_lines)
    result = []
    for tag, i1, i2, j1, j2 in differ.get_opcodes():
        result.append({
            "op": tag,
            "orig_lines": orig_lines[i1:i2],
            "corr_lines": corr_lines[j1:j2],
            "orig_start": i1,
            "corr_start": j1,
        })
    return result


@router.post("/correct-code")
async def correct_code(req: CorrectCodeRequest):
    messages = [
        {
            "role": "system",
            "content": (
                "You are a Python code corrector. The following was written by "
                "air-handwriting recognition and may have recognition errors, missing colons, "
                "wrong indentation, or minor typos.\n\n"
                "Correct it into valid, runnable Python code. "
                "Fix recognition errors (e.g. '0' vs 'o', '1' vs 'l', missing ':' after def/if/for/while). "
                "Preserve the user's intent exactly. "
                "Return ONLY the corrected Python code, no explanation, no markdown fences."
            ),
        },
        {
            "role": "user",
            "content": f"Handwritten input:\n{req.raw_code}",
        },
    ]

    async def event_stream():
        corrected_tokens = []
        async for token in chat_stream(messages):
            corrected_tokens.append(token)
            data = json.dumps({"type": "token", "token": token})
            yield f"data: {data}\n\n"

        corrected = "".join(corrected_tokens).strip()
        # Strip markdown fences if model wrapped it
        if corrected.startswith("```"):
            lines = corrected.splitlines()
            corrected = "\n".join(
                l for l in lines if not l.startswith("```")
            ).strip()

        diff = compute_diff(req.raw_code, corrected)
        done_data = json.dumps({"type": "done", "corrected_code": corrected, "diff": diff})
        yield f"data: {done_data}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
