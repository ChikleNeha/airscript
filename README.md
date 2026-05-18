# ✍️ AirScript — Write Python in the Air

**AirScript** is a standalone browser-based module that lets you write Python code in the air using your index finger, tracked via webcam. Characters are recognized in real time, accumulated into a code notebook, corrected by an LLM, executed via Pyodide, and read aloud via Web Speech API.

---

## Quick Start

### Prerequisites
- Node.js 18+
- Python 3.10+
- Ollama running locally with `llama3.2` pulled
- A webcam

### Backend
```bash
cd backend
pip install fastapi uvicorn ollama openai-whisper python-multipart
ollama pull llama3.2
uvicorn main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173

---

## Gesture Reference

| Gesture | Action |
|---|---|
| ✍️ Index finger extended | Air writing mode |
| ✋ Open palm | Lift pen / space |
| 👍 Thumbs up | Accept suggestion / Run code |
| 👎 Thumbs down | Reject / Clear word |
| ✌️ Peace sign | New line |
| 👊 Fist | Clear canvas |
| 🤏 Pinch | Toggle autocomplete |

---

## Tech Stack

- **Frontend**: React + Vite + TailwindCSS
- **Hand Tracking**: MediaPipe Hands
- **Character Recognition**: $1 Unistroke Recognizer
- **3D Overlay**: Three.js
- **AI**: llama3.2 via Ollama (local)
- **Python Runtime**: Pyodide (in-browser WASM)
- **TTS**: Web Speech API
- **Backend**: FastAPI

---

## Architecture

AirScript is fully self-contained with no dependencies on external codebases. It can be integrated into CodeVedha by wrapping it in a route.
