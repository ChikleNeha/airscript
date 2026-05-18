"""
AirScript — FastAPI Backend
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routes import autocomplete, correct_code, fix_suggestion, voice_query, recognize_stroke

app = FastAPI(title="AirScript API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(autocomplete.router)
app.include_router(correct_code.router)
app.include_router(fix_suggestion.router)
app.include_router(voice_query.router)
app.include_router(recognize_stroke.router)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "AirScript"}