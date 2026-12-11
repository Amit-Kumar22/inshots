"""
Minimal Whisper captions API for the MyEditor app (runs on your VPS).

  pip install -r requirements.txt        (ffmpeg must be installed: apt install ffmpeg)
  MODEL=small uvicorn whisper_server:app --host 0.0.0.0 --port 8000

App setting "Auto-captions server" = http://<vps-ip>:8000/transcribe
Put it behind HTTPS (nginx / caddy) if you use it outside your home network.

POST /transcribe  multipart form: file=<audio>, language=auto|hi|en
-> {"segments":[{"start":0.0,"end":2.1,"text":"...","words":[{"word":"..","start":0.0,"end":0.4}]}]}
GET  /health -> {"ok": true}
"""
import os
import tempfile

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from faster_whisper import WhisperModel

MODEL = os.environ.get("MODEL", "small")          # tiny | base | small | medium | large-v3
DEVICE = os.environ.get("DEVICE", "cpu")          # cpu | cuda
COMPUTE = os.environ.get("COMPUTE", "int8")       # int8 on CPU, float16 on GPU
TOKEN = os.environ.get("TOKEN")                   # optional shared secret (?token=...)

app = FastAPI(title="MyEditor captions")
model = WhisperModel(MODEL, device=DEVICE, compute_type=COMPUTE)


@app.get("/health")
def health():
    return {"ok": True, "model": MODEL}


@app.post("/transcribe")
async def transcribe(file: UploadFile = File(...), language: str = Form("auto"), token: str | None = None):
    if TOKEN and token != TOKEN:
        raise HTTPException(status_code=401, detail="bad token")
    suffix = os.path.splitext(file.filename or "audio.m4a")[1] or ".m4a"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=True) as tmp:
        tmp.write(await file.read())
        tmp.flush()
        segments, _info = model.transcribe(
            tmp.name,
            language=None if language == "auto" else language,
            word_timestamps=True,
            vad_filter=True,
            # Hinglish: keep Latin script for English words when possible.
            initial_prompt="Hindi aur English mix. Namaste, kya haal hai? This is a reel.",
        )
        out = []
        for s in segments:
            out.append({
                "start": round(s.start, 3),
                "end": round(s.end, 3),
                "text": s.text.strip(),
                "words": [{"word": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)} for w in (s.words or [])],
            })
    return {"segments": out}
