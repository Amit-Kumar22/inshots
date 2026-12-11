# Captions server (optional, on your VPS)

The app sends the project's mixed audio (`.m4a`) here and gets back word-level timestamps.
Editing never needs the server; only **Auto-captions** does.

## Run (Python reference implementation)

```bash
sudo apt install ffmpeg python3-venv
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
MODEL=small uvicorn whisper_server:app --host 0.0.0.0 --port 8000
```

In the app: **Settings → Auto-captions server** = `http://<vps>:8000/transcribe` → *Test connection*.
`small` is a good speed/quality balance for Hindi + English on a CPU VPS; use `medium` or `large-v3` on a GPU.

## API contract (for a Spring Boot version)

`POST /transcribe` (multipart/form-data)

| field | value |
|---|---|
| `file` | audio file (`audio/mp4`, `.m4a`) |
| `language` | `auto` \| `hi` \| `en` |

Response `200 application/json`:

```json
{ "segments": [ { "start": 0.0, "end": 2.1, "text": "Pupil dekh ke kya bata sakte ho?",
    "words": [ { "word": "Pupil", "start": 0.0, "end": 0.42 } ] } ] }
```

Times are **seconds**. `words` may be omitted (the app then spreads words evenly).
`GET /health` → `200` is used by the *Test connection* button.
