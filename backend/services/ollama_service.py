"""
AirScript — Ollama Service
Wraps llama3.2 calls with streaming support.
"""

import ollama
from typing import AsyncGenerator


async def chat_stream(messages: list[dict]) -> AsyncGenerator[str, None]:
    """Stream tokens from llama3.2."""
    response = ollama.chat(
        model="llama3.2",
        messages=messages,
        stream=True,
    )
    for chunk in response:
        token = chunk["message"]["content"]
        if token:
            yield token


async def chat_complete(messages: list[dict], max_tokens: int = 1000) -> str:
    """Non-streaming completion from llama3.2."""
    response = ollama.chat(
        model="llama3.2",
        messages=messages,
        options={"num_predict": max_tokens},
    )
    return response["message"]["content"]
