"""
AirScript — /autocomplete endpoint
Returns a short Python token completion for the current partial word.
"""

from fastapi import APIRouter
from pydantic import BaseModel
from services.ollama_service import chat_complete

router = APIRouter()


class AutocompleteRequest(BaseModel):
    partial_word: str
    context_lines: list[str] = []
    enabled: bool = True


class AutocompleteResponse(BaseModel):
    suggestion: str


@router.post("/autocomplete", response_model=AutocompleteResponse)
async def autocomplete(req: AutocompleteRequest):
    if not req.enabled or not req.partial_word.strip():
        return AutocompleteResponse(suggestion="")

    context = "\n".join(req.context_lines) if req.context_lines else "(none)"

    messages = [
        {
            "role": "system",
            "content": (
                "You are a Python code autocomplete engine. "
                "Complete ONLY the current word or token. "
                "Return just the completion characters (what comes AFTER the partial word), nothing else. "
                "Max 20 tokens. No explanation, no newlines."
            ),
        },
        {
            "role": "user",
            "content": (
                f"Context (previous lines):\n{context}\n\n"
                f"Current partial word: {req.partial_word}\n\n"
                f"Complete the word:"
            ),
        },
    ]

    try:
        suggestion = await chat_complete(messages, max_tokens=20)
        # Strip to first line, strip quotes/newlines
        suggestion = suggestion.strip().split("\n")[0].strip("'\"` ")
        return AutocompleteResponse(suggestion=suggestion)
    except Exception:
        return AutocompleteResponse(suggestion="")
