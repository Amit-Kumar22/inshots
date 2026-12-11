"""Generates the bundled sound effects (whoosh, swish, pop, ding, boom, click) as small WAVs.
Run: python3 -I scripts/gen_sfx.py  -> modules/editor-engine/android/src/main/res/raw/sfx_*.wav
Synthesised (no copyright). Durations must match CompositionFactory.SFX_DURATIONS."""
import math, random, struct, wave, os, sys

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "modules", "editor-engine", "android", "src", "main", "res", "raw")

def write(name, samples):
    os.makedirs(OUT, exist_ok=True)
    peak = max(1e-9, max(abs(s) for s in samples))
    with wave.open(os.path.join(OUT, f"sfx_{name}.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, s / peak * 0.9)) * 32767)) for s in samples))

def noise_sweep(ms, f0, f1, attack):
    n = int(SR * ms / 1000); out = []; lp = 0.0; bp = 0.0; rnd = random.Random(7)
    for i in range(n):
        t = i / n
        f = f0 * (f1 / f0) ** t
        a = min(1.0, 2 * math.pi * f / SR)
        x = rnd.uniform(-1, 1)
        lp += a * (x - lp); bp += a * (lp - bp)       # 2-pole low-pass on white noise
        env = (t / attack) ** 2 if t < attack else (1 - (t - attack) / (1 - attack)) ** 1.6
        out.append((lp - bp * 0.5) * env)
    return out

def tone(ms, freqs, decay, drop=0.0):
    n = int(SR * ms / 1000); out = []
    for i in range(n):
        t = i / SR
        s = sum(a * math.sin(2 * math.pi * f * (1 - drop * t) * t) for f, a in freqs)
        out.append(s * math.exp(-t * decay) * min(1.0, i / 60))
    return out

write("whoosh", noise_sweep(700, 300, 4500, 0.55))
write("swish", noise_sweep(420, 1200, 7000, 0.35))
write("pop", tone(180, [(520, 1.0), (1040, 0.3)], 28, drop=2.2))
write("ding", tone(1200, [(1318, 1.0), (2636, 0.4), (3951, 0.15)], 3.2))
write("boom", [a + b * 0.3 for a, b in zip(tone(1100, [(55, 1.0), (82, 0.5)], 3.5, drop=0.25), noise_sweep(1100, 2000, 80, 0.02))])
write("click", tone(60, [(2200, 1.0)], 90))
print("ok")
