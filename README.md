# MyEditor — personal video editor (Android)

InShot-style editor for one user. Expo + React Native UI, Kotlin + Media3 engine. No login, no ads, no watermark.

## Run on your phone

Requirements: Node 22+, JDK 17+, Android SDK (Android Studio), phone with **USB debugging on**.

```bash
npm install
npm run prebuild            # generates ./android from app.json (re-run after changing app.json or native code config)

# A) Dev build (hot reload for JS)
npm run android             # builds, installs on the connected phone, starts Metro

# B) Standalone APK (no laptop needed afterwards)
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```

> Expo Go will **not** work: the app has its own Kotlin module. Always use the dev build or the APK.

Native code changes (anything in `modules/editor-engine/android`) need a rebuild (`npm run android`); JS changes reload instantly in the dev build.

## Features

| Area | What you get |
|---|---|
| Core | Multi-clip import (video + photo), trim (drag handles), split, delete, duplicate, reorder, undo/redo (50), autosaved drafts |
| Canvas | 9:16 · 1:1 · 16:9 · 4:5, blur or colour background, 30/60 fps |
| Text | 11 fonts (Hindi too), colour, box, outline, shadow, size, rotation, drag/pinch on preview, pop/typewriter/bounce/fade/zoom/slide animations |
| Audio | Music from phone (volume, fade in/out, trim), voice-over recording, clip volume/mute, 6 built-in sound effects |
| Look | 12 filters + brightness/contrast/saturation/warmth/vignette, crop/rotate/flip, speed 0.2×–4× (pitch kept), keyframes (scale/position/rotation) |
| Transitions | Flash-zoom, soft, flash, zoom, fade, slide, spin, glitch + optional whoosh/swish |
| Effects | Shake, zoom punch, slow zoom, flash, edge glow, glitch, RGB split |
| Better than InShot | **My Style** one-tap preset, **Hindi+English auto-captions** (VPS Whisper), **mood detection**, **watermark remover** (blur/fill/crop + presets), **silence cut**, **beat sync**, no limits |
| Export | 720p / 1080p / 4K (if supported), 30/60 fps, quality, size estimate, progress, cancel, foreground service, saved to Movies/MyEditor |

Auto-captions need the small server in [`server/`](server/README.md) running on your VPS.

## Test checklist (real phone)

1. New project → pick 3 clips + 1 photo → preview plays, timeline shows thumbnails.
2. Select a clip → drag the white handles to trim → Split at playhead → Undo / Redo.
3. Canvas → 1:1 and back to 9:16, background blur ↔ colour.
4. Text → type, change font/box/colour, drag it on the preview, animation “Pop”.
5. Music → pick a song, fade in/out; Voice → record 5 s.
6. Tap the ◇ between two clips → Flash zoom + whoosh.
7. My Style → apply → captions restyled, glow, CTA pill in the last 3 s.
8. Export 1080p 30 fps → minimise the app → notification shows progress → open in gallery.
   **Compare with the preview: they must look the same.**
9. Kill the app, reopen → draft is in the list and opens.

Debug logs: `adb logcat -s EditorPreview ExportService EditorEngine ReactNativeJS`.

## Not built yet (next phases)

PIP / overlay video track, reverse (needs own FFmpeg build), background remove, voice clean-up,
auto-reframe, on-device whisper.cpp captions, ML Kit face-aware caption placement.
