"""
AirScript — /fix-suggestion endpoint
Generates a fix suggestion for a runtime error, streamed via SSE.
"""

import json
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from services.ollama_service import chat_stream

router = APIRouter()


class FixSuggestionRequest(BaseModel):
    code: str
    error: str
    line: int = 0


@router.post("/fix-suggestion")
async def fix_suggestion(req: FixSuggestionRequest):
    messages = [
        {
            "role": "system",
            "content": (
                "You are a Python debugging assistant. "
                "Given Python code and a runtime error, provide the fixed code and a brief one-sentence explanation. "
                "Format: EXPLANATION: <one sentence>\nFIXED:\n<corrected code>"
            ),
        },
        {
            "role": "user",
            "content": (
                f"Code:\n{req.code}\n\n"
                f"Error on line {req.line}: {req.error}"
            ),
        },
    ]

    async def event_stream():
        tokens = []
        async for token in chat_stream(messages):
            tokens.append(token)
            data = json.dumps({"type": "token", "token": token})
            yield f"data: {data}\n\n"

        full = "".join(tokens).strip()
        suggestion = ""
        fixed_code = full

        if "EXPLANATION:" in full and "FIXED:" in full:
            parts = full.split("FIXED:", 1)
            suggestion = parts[0].replace("EXPLANATION:", "").strip()
            fixed_code = parts[1].strip()
            if fixed_code.startswith("```"):
                lines = fixed_code.splitlines()
                fixed_code = "\n".join(l for l in lines if not l.startswith("```")).strip()

        done_data = json.dumps({
            "type": "done",
            "suggestion": suggestion,
            "fixed_code": fixed_code,
        })
        yield f"data: {done_data}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
