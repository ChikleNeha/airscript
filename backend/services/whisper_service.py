"""
AirScript — Whisper Service
Transcribes base64-encoded audio for voice tutor feature.
"""

import base64
import tempfile
import os
import whisper

_model = None


def get_model():
    global _model
    if _model is None:
        _model = whisper.load_model("base")
    return _model


async def transcribe(audio_base64: str) -> str:
    """Decode base64 audio, transcribe via Whisper, return text."""
    audio_bytes = base64.b64decode(audio_base64)
    with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as f:
        f.write(audio_bytes)
        tmp_path = f.name

    try:
        model = get_model()
        result = model.transcribe(tmp_path)
        return result["text"].strip()
    finally:
        os.unlink(tmp_path)
