"""
AirScript — /voice-query endpoint
Whisper STT + llama3.2 voice tutor, response spoken by frontend TTS.
"""

from fastapi import APIRouter
from pydantic import BaseModel
from services.ollama_service import chat_complete
from services.whisper_service import transcribe

router = APIRouter()


class VoiceQueryRequest(BaseModel):
    audio_base64: str
    code_context: str = ""


class VoiceQueryResponse(BaseModel):
    response: str
    transcription: str


@router.post("/voice-query", response_model=VoiceQueryResponse)
async def voice_query(req: VoiceQueryRequest):
    # Transcribe audio
    try:
        question = await transcribe(req.audio_base64)
    except Exception as e:
        return VoiceQueryResponse(response="Sorry, I couldn't transcribe your question.", transcription="")

    messages = [
        {
            "role": "system",
            "content": (
                "You are AirScript's voice tutor — a friendly Python coding assistant. "
                "Answer questions about Python briefly and clearly (2-3 sentences max). "
                "The user is writing code with hand gestures, so keep responses concise and spoken-word friendly."
            ),
        },
        {
            "role": "user",
            "content": (
                f"Current code context:\n{req.code_context}\n\n"
                f"Question: {question}"
            ) if req.code_context else question,
        },
    ]

    try:
        response = await chat_complete(messages, max_tokens=150)
        return VoiceQueryResponse(response=response.strip(), transcription=question)
    except Exception:
        return VoiceQueryResponse(
            response="Sorry, I couldn't connect to the AI tutor right now.",
            transcription=question,
        )
