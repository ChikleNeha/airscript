"""
AirScript — /recognize-stroke
Uses LLaVA vision model with a detailed structured prompt + geometric
stroke description to prevent defaulting to 't' or any single letter.
"""

from fastapi import APIRouter
from pydantic import BaseModel
import ollama
import re

router = APIRouter()


class RecognizeStrokeRequest(BaseModel):
    image_base64: str
    stroke_description: str = ""   # geometric features as text
    context: str = ""


class RecognizeStrokeResponse(BaseModel):
    char: str
    confidence: str


# ── LLaVA prompt — very explicit, prevents lazy defaults ──────────────────────
def build_llava_prompt(stroke_desc: str, context: str) -> str:
    return f"""You are a handwriting recognition expert analyzing a single air-written character.

IMAGE GUIDE:
- Green circle = where the stroke STARTED
- Red arrow = where the stroke ENDED
- Color goes blue → white following the drawing direction
- The character fills the frame

GEOMETRIC ANALYSIS of the stroke:
{stroke_desc}

CODING CONTEXT (what's being typed):
{context if context else "Python code"}

YOUR TASK:
Look carefully at the shape in the image. Consider:
1. The overall outline/silhouette of the stroke
2. Where it starts (green) and ends (red)
3. How many times the direction changes
4. Whether the shape is open or closed

LETTER GUIDE (use these geometric clues):
- 'l' or 'i': single vertical line, no direction changes
- 'o': closed loop, roughly circular
- 'v': V-shape, one bottom point, no loops
- 'u': U-shape, curves at bottom, ends going UP
- 'n': starts top-left, goes DOWN, arches over RIGHT, goes DOWN again
- 'm': like n but THREE legs
- 'c': open arc, starts and ends on the RIGHT side
- 's': two opposite curves, no loops
- 'z': horizontal right, diagonal down-left, horizontal right
- 'w': like upside-down m, wide
- 'a': small oval then a downstroke on the right
- 'e': horizontal then curves around counterclockwise
- 'f': curved top hook, vertical down, horizontal crossbar
- 'h': vertical down, then arch right from the middle
- 'k': vertical down, then two diagonals out from middle
- 'p': vertical down past baseline, bump on upper right
- 'r': vertical down, then short stub to the upper right
- 'b': vertical down from top, bump on lower right
- 'd': circle then tall vertical up on the right
- 'g': circle then tail droops below baseline
- 'q': circle then tail droops below on the right
- 'j': vertical with a hook at bottom-left
- 't': vertical with a horizontal crossbar across the middle
- 'x': two crossing diagonals
- 'y': V-shape then a tail going down below baseline

CRITICAL RULES:
- Reply with EXACTLY ONE character, nothing else
- No punctuation, no explanation, no quotes around it
- Lowercase letters only
- If the shape matches multiple letters, pick the one that fits the coding context
- Do NOT default to 't' — look at the actual shape carefully

Your answer (one character only):"""


def build_fallback_prompt(stroke_desc: str, context: str) -> str:
    return f"""You are a handwriting recognition system. A single character was drawn in the air.

Geometric description of the stroke:
{stroke_desc}

Context: {context if context else "writing Python code"}

Based ONLY on the geometric description above, which single lowercase letter, digit, or symbol was drawn?

Letter clues:
- 1 vertical reversal + wide = v or u (v if ends same height as start, u if ends high)
- 2 vertical reversals + wide = w
- 2 vertical reversals + tall = m
- 1 vertical reversal + tall + starts top-left = n
- Closed loop = o (or d/q/b if has extra stroke)
- No reversals + near-vertical = l or i
- 1 horizontal reversal + tall + starts top-right = s or c
- 2+ horizontal reversals = e or z or s
- Diagonal top-left to bottom-right = slash or part of x/k

Reply with ONE character only. No explanation."""


def extract_char(text: str) -> str:
    """Pull the first single meaningful character from model output."""
    text = text.strip()
    # If response is just one char, use it
    if len(text) == 1:
        return text.lower()
    # Look for a quoted character like 'n' or "n"
    m = re.search(r"['\"]([a-z0-9])['\".]", text)
    if m:
        return m.group(1)
    # Take the first alphanumeric character
    for c in text:
        if c.isalnum() or c in ':()[]{}=+-*/.,_#<>':
            return c.lower()
    return ""


@router.post("/recognize-stroke", response_model=RecognizeStrokeResponse)
async def recognize_stroke(req: RecognizeStrokeRequest):

    # ── Try LLaVA (vision) ────────────────────────────────────────────────────
    try:
        prompt = build_llava_prompt(req.stroke_description, req.context)
        response = ollama.chat(
            model="llava",
            messages=[{
                "role": "user",
                "content": prompt,
                "images": [req.image_base64],
            }],
            options={
                "num_predict": 8,
                "temperature": 0.05,   # very low — we want deterministic shape reading
                "top_p": 0.5,
            },
        )
        raw = response["message"]["content"]
        char = extract_char(raw)
        if char:
            return RecognizeStrokeResponse(char=char, confidence="high")
    except Exception as e:
        print(f"[AirScript] LLaVA error: {e}")

    # ── Fallback: llama3.2 text-only using geometric description ──────────────
    try:
        prompt = build_fallback_prompt(req.stroke_description, req.context)
        response = ollama.chat(
            model="llama3.2",
            messages=[{
                "role": "user",
                "content": prompt,
            }],
            options={
                "num_predict": 8,
                "temperature": 0.1,
                "top_p": 0.5,
            },
        )
        raw = response["message"]["content"]
        char = extract_char(raw)
        if char:
            return RecognizeStrokeResponse(char=char, confidence="medium")
    except Exception as e:
        print(f"[AirScript] llama3.2 fallback error: {e}")

    return RecognizeStrokeResponse(char="", confidence="low")