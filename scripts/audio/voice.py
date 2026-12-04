"""Turns raw narrator takes into the museum's voice-over.

    python scripts/audio/voice.py TAKES_DIR

TAKES_DIR holds one WAV per narration line, named by segment id (`ai-past.wav`). Every
take is trimmed, given room to breathe at its ellipsis, equalised, levelled, and placed in
a hall. Writes public/audio/voice/*.mp3 and src/config/voiceover.json.
"""

import json
import re
import sys
from math import gcd
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

import dsp
from dsp import SR

ROOT = Path(__file__).resolve().parents[2]
PITCH = 0.965
"""Played a touch slower, which lowers and warms the voice."""
BREATH = 0.78
"""Seconds of silence at an ellipsis."""


def load(path):
    x, sr = sf.read(path, dtype="float64")
    if x.ndim == 2:
        x = x.mean(1)
    up, down = SR, int(sr * PITCH)
    g = gcd(up, down)
    return resample_poly(x, up // g, down // g)


def level(x, win=0.02):
    n = int(win * SR)
    return np.sqrt(np.convolve(x**2, np.ones(n) / n, "same"))


def trim(x, db=-46):
    e = level(x)
    on = np.flatnonzero(e > e.max() * 10 ** (db / 20))
    return x[max(0, on[0] - int(0.03 * SR)) : on[-1] + int(0.12 * SR)]


def breathe(x):
    """Widen the longest inner silence, where the narrator lets the sentence hang."""
    e = level(x)
    quiet = e < e.max() * 10 ** (-32 / 20)
    edges = np.flatnonzero(np.diff(np.pad(quiet.astype(int), 1)))
    gaps = [(b - a, a, b) for a, b in edges.reshape(-1, 2) if a > 0.5 * SR and b < len(x) - 0.4 * SR]
    if not gaps:
        return x
    size, a, b = max(gaps)
    extra = int(BREATH * SR) - size
    if extra <= 0:
        return x
    mid = (a + b) // 2
    f = min(size // 2, int(0.02 * SR))
    left, right = x[:mid].copy(), x[mid:].copy()
    if f > 1:
        left[-f:] *= np.linspace(1, 0, f)
        right[:f] *= np.linspace(0, 1, f)
    return np.concatenate([left, np.zeros(extra), right])


def deess(x):
    hiss = dsp.bandpass(x, 5200, 10500)
    e, ref = level(hiss, 0.006), np.median(level(x, 0.1)[level(x, 0.1) > 1e-3])
    cut = np.clip(ref * 0.42 / np.maximum(e, 1e-6), 0.4, 1)
    return x - hiss * (1 - dsp.smooth(cut, 60))


def master(x, hall):
    x = dsp.highpass(x, 70)
    x = dsp.eq(x, "low", 180, 2.5)
    x = dsp.eq(x, "peak", 420, -2.2, 1.1)
    x = dsp.eq(x, "peak", 3000, 1.6, 0.9)
    x = deess(x / np.abs(x).max() * 0.5)
    x = dsp.eq(x, "high", 8500, 2.5)
    x = dsp.compress(x, -22, 2.6)
    x = x * 10 ** ((-18 - dsp.loudness(x)) / 20)
    tail = int(2.2 * SR)
    wet = dsp.reverb(dsp.highpass(x, 220), hall)[: len(x) + tail]
    wet = np.pad(wet, ((0, len(x) + tail - len(wet)), (0, 0)))
    wet[-tail // 2 :] *= np.linspace(1, 0, tail // 2)[:, None] ** 2
    dry = np.pad(x, (0, tail))
    return dsp.limit(dsp.stereo(dry) + wet * 0.17)


def narration():
    """Line of each segment id, numbered as in src/config/narration.ts."""
    raw = (ROOT / "CHRONOS_narration_fr.txt").read_text(encoding="utf-8")
    parts = [[line.strip() for line in p.splitlines() if line.strip()] for p in re.split(r"\n\s*\n", raw)]
    parts = [p for p in parts if p]
    assert len(parts) == 17, f"expected 17 paragraphs, found {len(parts)}"
    halls = ["ai", "medicine", "space", "energy", "body", "environment"]
    out = {f"prologue-{i:02d}": line for i, line in enumerate(sum(parts[1:5], []), 1)}
    for hall, p in zip(halls, parts[5:11]):
        out |= {f"{hall}-{beat}": line for beat, line in zip(["past", "future", "impact"], p, strict=True)}
    return out | {f"finale-{i:02d}": line for i, line in enumerate(sum(parts[11:], []), 1)}


def main(takes):
    lines = narration()
    out = ROOT / "public/audio/voice"
    out.mkdir(parents=True, exist_ok=True)
    hall = dsp.room(2.0, 7, predelay=0.038, dark=3600)
    index = {}
    for name, line in lines.items():
        x = trim(load(takes / f"{name}.wav"))
        if "…" in line:
            x = breathe(x)
        dsp.write(out / f"{name}.mp3", master(x, hall), 0.5)
        index[name] = round(len(x) / SR, 2)
    target = ROOT / "src/config/voiceover.json"
    target.write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
    print(f"{len(index)} lines, {sum(index.values()):.0f} s")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
