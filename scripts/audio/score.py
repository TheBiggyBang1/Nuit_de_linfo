"""Composes and renders the museum's score, room tones and transitions. No samples: every
sound is synthesised here, so there is nothing to license.

    python scripts/audio/score.py [name ...]

Music comes in two stems per hall, on the same chords: `<hall>-past` (felt piano, strings)
and `<hall>-future` (choir, glass, pulse). The app crossfades them when time turns. A stem
is LOOP seconds of music followed by its reverb tail; the app overlaps the tails to loop.
"""

import sys
from contextlib import contextmanager
from pathlib import Path

import numpy as np

import dsp
from dsp import SR

OUT = Path(__file__).resolve().parents[2] / "public/audio/score"
CHORD = 6.0
LOOP = 48
TAIL = 9
N = int((LOOP + TAIL) * SR)
rng = np.random.default_rng(2046)

hz = lambda m: 440 * 2 ** ((m - 69) / 12)
time = lambda d: np.arange(int(d * SR)) / SR


# ── instruments ──────────────────────────────────────────────────────────────────────


def saw(freq):
    """Band-limited sawtooth for an array of instantaneous frequencies."""
    dt = freq / SR
    p = (np.cumsum(dt) + rng.random()) % 1
    y = 2 * p - 1
    a, b = p < dt, p > 1 - dt
    u = p[a] / dt[a]
    y[a] -= u + u - u * u - 1
    u = (p[b] - 1) / dt[b]
    y[b] -= u * u + u + u + 1
    return y


def swell(d, attack, release, peak=0.55):
    """Slow bow: rises, leans into the middle of the note, and lets go."""
    t = time(d)
    e = np.clip(t / attack, 0, 1) ** 1.6 * np.clip((d - t) / release, 0, 1) ** 1.4
    return e * (0.45 + 0.55 * np.sin(np.pi * np.clip(t / (d * 2 * peak), 0, 1)) ** 2)


def drift(d, hz_rate, depth):
    k = max(4, int(d * hz_rate) + 3)
    return np.interp(time(d), np.linspace(0, d, k), rng.normal(0, depth, k))


def ensemble(note, d, players, cents, vib, attack, release):
    """Several detuned players, each with their own vibrato and place."""
    t = time(d)
    env = swell(d, attack, release)
    out = np.zeros((len(t), 2))
    for i in range(players):
        rate = rng.uniform(4.7, 5.7)
        depth = vib * np.clip((t - 0.5) / 1.4, 0, 1)
        semis = rng.normal(0, cents / 100) + depth * np.sin(2 * np.pi * rate * t + rng.random() * 6.28) + drift(d, 1.5, 0.025)
        spread = 0 if players == 1 else -0.85 + 1.7 * i / (players - 1)
        out += dsp.pan(saw(hz(note + semis)), spread)
    return out * env[:, None] / np.sqrt(players)


def strings(note, d, vel=0.5, players=5, bright=2200, attack=1.7, release=2.4):
    x = ensemble(note, d, players, 5, 0.13, attack, release)
    x += 0.05 * dsp.bandpass(rng.standard_normal(x.shape), 1800, 5200) * swell(d, attack, release)[:, None]
    x = dsp.lowpass(x, bright, 2)
    x = dsp.eq(dsp.eq(dsp.eq(x, "peak", 290, 2.5, 1.4), "peak", 620, 1.5, 1.6), "peak", 2400, 3, 1.2)
    return dsp.highpass(x, 90) * vel


VOWELS = {"ah": [(640, 1), (1080, 0.55), (2450, 0.18), (3300, 0.1)], "oo": [(360, 1), (720, 0.35), (2300, 0.06), (3100, 0.03)]}


def choir(note, d, vel=0.5, vowel="oo", attack=2.0, release=2.6):
    raw = ensemble(note, d, 6, 9, 0.2, attack, release)
    raw += 0.12 * rng.standard_normal(raw.shape) * swell(d, attack, release)[:, None]
    out = sum(g * dsp.bandpass(raw, f * 0.84, f * 1.19, 1) for f, g in VOWELS[vowel])
    return (out + 0.12 * dsp.lowpass(raw, 500)) * vel * 1.5


def pad(note, d, vel=0.4, dark=700, light=1700):
    x = ensemble(note, d, 7, 11, 0.02, 2.4, 3.0)
    move = (0.5 + 0.5 * np.sin(2 * np.pi * 0.11 * time(d) + rng.random() * 6))[:, None]
    return (dsp.lowpass(x, dark) * (1 - move) + dsp.lowpass(x, light) * move) * vel


def piano(note, vel=0.6, d=7.0):
    """Felt piano: inharmonic partials on two strings, and the soft knock of the hammer."""
    t = time(d)
    f0, out = hz(note), np.zeros((int(d * SR), 2))
    stiff = 0.00028 * 2 ** ((note - 60) / 18)
    for n in range(1, 18):
        f = n * f0 * np.sqrt(1 + stiff * n * n)
        if f > 9000:
            break
        amp = n**-1.15 * abs(np.sin(np.pi * n * 0.125)) * np.exp(-f / (2200 + 3400 * vel))
        life = 5.5 * (262 / f0) ** 0.45 / (1 + 0.4 * (n - 1))
        for side, c in ((-0.25, -0.5), (0.3, 0.55)):
            w = np.sin(2 * np.pi * f * 2 ** (c / 1200) * t + rng.random() * 0.6)
            out += dsp.pan(amp * w * (0.8 * np.exp(-t / (life * 0.2)) + 0.2 * np.exp(-t / (life * 0.8))), side + (note - 66) / 60)
    knock = dsp.bandpass(rng.standard_normal(int(0.09 * SR)), 70, 420) * np.exp(-time(0.09) / 0.016)
    out[: len(knock)] += 0.16 * knock[:, None]
    out *= np.clip(t / 0.005, 0, 1)[:, None] * np.clip((d - t) / 0.6, 0, 1)[:, None]
    return dsp.lowpass(out, 7000, 1) * vel * 0.9


def glass(note, vel=0.3, d=4.0, pos=0.0):
    t, f = time(d), hz(note)
    x = sum(a * np.sin(2 * np.pi * f * r * t + rng.random()) * np.exp(-t / l) for r, a, l in [(1, 1, 1.5), (2.003, 0.4, 0.9), (3.01, 0.16, 0.5), (5.43, 0.08, 0.16), (8.9, 0.04, 0.06)])
    return dsp.pan(x * np.clip(t / 0.004, 0, 1) * np.clip((d - t) / 0.5, 0, 1), pos) * vel


def pluck(note, vel=0.4, d=1.4, pos=0.0, bright=1.0):
    t, f = time(d), hz(note)
    x = sum(np.sin(2 * np.pi * f * n * t) / n * np.exp(-t * (2.2 + n * 2.6 / bright)) for n in range(1, 12) if f * n < 8000)
    return dsp.pan(x * np.clip(t / 0.003, 0, 1) * np.clip((d - t) / 0.2, 0, 1), pos) * vel


def organ(note, d, vel=0.4, attack=0.35, release=1.2):
    t = time(d)
    trem = 1 + 0.05 * np.sin(2 * np.pi * 5.6 * t)
    x = sum(a * np.sin(2 * np.pi * hz(note) * r * (1 + c) * t + rng.random() * 6) for r, a, c in [(0.5, 0.5, 0), (1, 1, 0.0006), (1.5, 0.2, 0), (2, 0.5, -0.0006), (3, 0.16, 0), (4, 0.2, 0.0004), (6, 0.06, 0), (8, 0.07, 0)] if hz(note) * r < 9000)
    env = np.clip(t / attack, 0, 1) * np.clip((d - t) / release, 0, 1)
    x = x * trem * env + 0.02 * dsp.bandpass(rng.standard_normal(len(t)), 1500, 5000) * env
    return dsp.pan(x, (note - 64) / 40) * vel


def sub(note, d, vel=0.5, attack=0.8, release=2.2):
    t, f = time(d), hz(note)
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)
    return dsp.stereo(np.tanh(x * 0.8) * np.clip(t / attack, 0, 1) * np.clip((d - t) / release, 0, 1) * vel)


def thud(vel=0.8, d=3.0, top=95.0, low=38.0):
    t = time(d)
    body = np.sin(2 * np.pi * np.cumsum(low + (top - low) * np.exp(-t / 0.07)) / SR) * np.exp(-t / 0.75)
    skin = dsp.bandpass(rng.standard_normal(len(t)), 60, 900) * np.exp(-t / 0.09)
    return dsp.stereo(np.tanh((body + 0.5 * skin) * 1.6) * np.clip((d - t) / 0.4, 0, 1) * vel)


def tick(vel=0.1, pos=0.0):
    t = time(0.08)
    return dsp.pan((np.sin(2 * np.pi * 2350 * t) * np.exp(-t / 0.006) + 0.5 * np.sin(2 * np.pi * 910 * t) * np.exp(-t / 0.014)) * vel, pos)


# ── arrangement ──────────────────────────────────────────────────────────────────────

# bass note and voicing of eight six-second chords, then the melody as (chord, second, note)
CUES = {
    "prologue": ([(38, [57, 62, 64, 69]), (34, [57, 62, 65, 69]), (33, [57, 60, 65, 67]), (36, [55, 60, 64, 67]), (38, [57, 62, 65, 69]), (31, [58, 62, 65, 69]), (34, [58, 62, 65, 70]), (33, [57, 62, 64, 69])],
                 [(0, 1, 69), (0, 2.5, 74), (0, 4, 76), (1, 0.5, 77), (1, 3.5, 76), (2, 0.5, 72), (2, 3, 69), (4, 1, 69), (4, 2.5, 74), (4, 4, 77), (5, 0.5, 79), (5, 3.5, 77), (6, 0.5, 74), (6, 3, 77), (7, 0.5, 76), (7, 4, 73)]),
    "ai": ([(40, [55, 59, 62, 66]), (36, [55, 59, 64, 67]), (31, [55, 59, 62, 67]), (30, [57, 62, 66, 69]), (40, [59, 64, 66, 71]), (33, [57, 60, 64, 71]), (36, [55, 60, 64, 71]), (35, [54, 59, 64, 66])],
           [(0, 1, 71), (0, 2.5, 76), (0, 4, 78), (1, 0.5, 79), (1, 3.5, 78), (2, 0.5, 74), (3, 0.5, 69), (3, 3.5, 74), (4, 1, 71), (4, 2.5, 76), (4, 4, 79), (5, 0.5, 83), (6, 0.5, 79), (6, 3.5, 76), (7, 0.5, 78)]),
    "medicine": ([(41, [57, 60, 64, 67]), (33, [57, 60, 64, 67]), (34, [57, 62, 65, 69]), (36, [55, 60, 64, 67]), (38, [57, 60, 64, 65]), (34, [58, 62, 65, 69]), (31, [58, 62, 65, 69]), (36, [55, 60, 65, 67])],
                 [(0, 1, 72), (0, 2.5, 77), (0, 4, 79), (1, 0.5, 81), (1, 3.5, 79), (2, 0.5, 77), (2, 3, 74), (3, 0.5, 72), (4, 1, 72), (4, 2.5, 77), (4, 4, 81), (5, 0.5, 82), (5, 3.5, 81), (6, 0.5, 79), (6, 3, 77), (7, 0.5, 77), (7, 3.5, 76)]),
    "space": ([(36, [55, 60, 63, 67]), (32, [56, 60, 63, 68]), (39, [55, 58, 63, 67]), (34, [53, 58, 62, 65]), (29, [56, 60, 63, 67]), (32, [56, 60, 63, 67]), (31, [55, 58, 63, 70]), (31, [55, 60, 62, 67])],
              [(0, 1, 67), (0, 2.5, 72), (0, 4, 74), (1, 0.5, 75), (1, 3.5, 74), (2, 0.5, 70), (3, 0.5, 65), (3, 3.5, 70), (4, 1, 67), (4, 2.5, 72), (4, 4, 75), (5, 0.5, 79), (6, 0.5, 77), (6, 3.5, 75), (7, 0.5, 74)]),
    "energy": ([(33, [57, 61, 64, 68]), (33, [59, 63, 66, 69]), (30, [57, 61, 64, 68]), (28, [56, 59, 64, 68]), (38, [57, 62, 66, 69]), (28, [56, 59, 64, 71]), (37, [56, 59, 64, 68]), (35, [54, 59, 64, 66])],
               [(0, 1, 76), (0, 2.5, 81), (0, 4, 83), (1, 0.5, 85), (1, 3.5, 83), (2, 0.5, 80), (3, 0.5, 76), (4, 1, 76), (4, 2.5, 81), (4, 4, 85), (5, 0.5, 88), (6, 0.5, 83), (6, 3.5, 80), (7, 0.5, 78)]),
    "body": ([(31, [55, 59, 62, 66]), (30, [57, 62, 66, 69]), (28, [55, 59, 62, 67]), (36, [55, 59, 62, 64]), (35, [55, 59, 62, 67]), (36, [55, 60, 64, 67]), (33, [55, 59, 60, 64]), (38, [57, 62, 67, 69])],
             [(0, 1, 74), (0, 2.5, 79), (0, 4, 81), (1, 0.5, 83), (1, 3.5, 81), (2, 0.5, 79), (2, 3, 74), (3, 0.5, 76), (4, 1, 74), (4, 2.5, 79), (4, 4, 83), (5, 0.5, 86), (5, 3.5, 84), (6, 0.5, 83), (6, 3, 79), (7, 0.5, 79), (7, 3.5, 78)]),
    "environment": ([(35, [54, 57, 61, 62]), (31, [55, 59, 62, 66]), (38, [57, 62, 66, 69]), (33, [57, 61, 64, 69]), (28, [55, 59, 62, 66]), (31, [55, 59, 62, 67]), (30, [57, 62, 66, 69]), (33, [57, 62, 64, 69])],
                    [(0, 1, 66), (0, 2.5, 71), (0, 4, 73), (1, 0.5, 74), (1, 3.5, 73), (2, 0.5, 69), (3, 0.5, 64), (3, 3.5, 69), (4, 1, 66), (4, 2.5, 71), (4, 4, 74), (5, 0.5, 78), (6, 0.5, 76), (6, 3.5, 74), (7, 0.5, 73)]),
    "finale": ([(38, [57, 62, 64, 66, 69]), (35, [57, 62, 66, 69]), (31, [59, 62, 66, 69]), (33, [57, 61, 64, 69]), (30, [57, 62, 66, 69]), (31, [59, 62, 67, 71]), (28, [59, 62, 66, 67]), (33, [57, 62, 64, 69])],
               [(0, 1, 69), (0, 2.5, 74), (0, 4, 76), (1, 0.5, 78), (1, 3.5, 76), (2, 0.5, 74), (2, 3, 71), (3, 0.5, 73), (4, 1, 69), (4, 2.5, 74), (4, 4, 78), (5, 0.5, 83), (5, 3.5, 81), (6, 0.5, 79), (6, 3, 78), (7, 0.5, 76), (7, 3.5, 73)]),
}


class Bus:
    """A mix built layer by layer. Each layer is set to its own loudness, so the balance is
    written in the arrangement and never depends on how an instrument was built."""

    def __init__(self):
        self.mixed = [np.zeros((N, 2)) for _ in range(3)]

    @contextmanager
    def layer(self, lufs, arc=(1, 1, 1, 1, 1, 1, 1, 1)):
        """`arc` is the layer's level on each chord, joined smoothly."""
        self.now = [np.zeros((N, 2)) for _ in range(3)]
        yield
        at = np.concatenate([[0], np.arange(8) * CHORD + CHORD * 0.55, [LOOP + TAIL]])
        shape = dsp.smooth(np.interp(np.arange(N) / SR, at, [arc[0], *arc, arc[-1]]), 0.3)[:, None]
        gain = 10 ** ((lufs - dsp.loudness(sum(self.now))) / 20)
        for m, x in zip(self.mixed, self.now):
            m += x * gain * shape
        del self.now

    def add(self, x, at, dry=0.6, hall=0.3, far=0.0):
        i = int((at + rng.uniform(0, 0.012)) * SR)
        x = x[: N - i]
        for buf, g in zip(self.now, (dry, hall, far)):
            if g:
                buf[i : i + len(x)] += x * g

    def mix(self, lufs):
        dry, hall, far = self.mixed
        wet = dsp.reverb(dsp.highpass(hall, 150), dsp.room(2.4, 11, 0.025, 5200))[:N]
        wet = wet + dsp.reverb(dsp.highpass(far, 220), dsp.room(4.8, 23, 0.06, 4600))[:N]
        x = dsp.eq(dsp.eq(dsp.highpass(dry + wet, 28), "peak", 300, -2.5, 0.7), "high", 3200, 4)
        x[-2 * SR :] *= np.linspace(1, 0, 2 * SR)[:, None] ** 2
        return dsp.normalise(x, lufs)


def arp(b, chords, inst, step, vel, octave=12, shape=(0, 1, 2, 3, 2, 1), dry=0.7, hall=0.16, far=0.1, **kw):
    """Broken chords, with two quieter echoes crossing the room."""
    k = 0
    for c, (_, notes) in enumerate(chords):
        for s in np.arange(0, CHORD, step):
            n = notes[shape[k % len(shape)] % len(notes)] + octave
            v = vel * (1 if k % len(shape) == 0 else 0.72) * rng.uniform(0.85, 1.05) * (0.75 + 0.25 * np.sin(np.pi * c / len(chords)))
            side = 0.55 * np.sin(k * 1.9)
            x = inst(n, v, pos=side, **kw)
            b.add(x, c * CHORD + s, dry, hall, far)
            for e, g in ((1.5, 0.38), (3, 0.16)):
                b.add(x[:, ::-1] * g, c * CHORD + s + e * step, dry, hall, far)
            k += 1


def lead(b, melody, inst, vel, octave=0, dry=0.8, hall=0.16, far=0.12):
    for c, s, n in melody:
        b.add(inst(n + octave, vel * rng.uniform(0.88, 1.06)), c * CHORD + s, dry, hall, far)


def carpet(b, chords, fn, dry=0.5, hall=0.25, far=0.2, octave=0, over=1.4, keep=slice(None)):
    """Held chords that overlap their neighbours."""
    for c, (_, notes) in enumerate(chords):
        for n in notes[keep]:
            b.add(fn(n + octave, CHORD + over), c * CHORD, dry, hall, far)


def basses(b, chords, vel, octave=0):
    for c, (bass, _) in enumerate(chords):
        b.add(sub(bass + octave, CHORD + 0.9, vel), c * CHORD, 0.9, 0.0)


def low_strings(b, chords, vel):
    for c, (bass, _) in enumerate(chords):
        b.add(strings(bass + 12, CHORD + 1.2, vel, 4, 1800), c * CHORD, 0.6, 0.2, 0.15)


RISE = (0.35, 0.5, 0.6, 0.75, 0.85, 1, 0.9, 0.5)
"""The common shape of a hall: it opens quietly, peaks on the sixth chord, and lets go."""
LATE = (0.15, 0.3, 0.5, 0.7, 0.9, 1, 0.9, 0.4)


def past(name):
    chords, melody = CUES[name]
    b = Bus()
    sung = lambda n, v: strings(n, 3.4, v, 3, 3400, 0.5, 1.4)
    warm = lambda players, bright: lambda n, d: strings(n, d, 0.2, players, bright)
    keys = lambda d: lambda n, v, pos: piano(n, v, d)
    if name == "prologue":
        with b.layer(-27, RISE):
            carpet(b, chords, warm(4, 2200))
        with b.layer(-28, LATE):
            carpet(b, chords, lambda n, d: choir(n, d, 0.22, "oo"), dry=0.15, far=0.5)
        with b.layer(-20):
            lead(b, melody, piano, 0.6, far=0.25)
        with b.layer(-38):
            for i in range(LOOP):
                b.add(tick(0.05, 0.35 if i % 2 else -0.35), i, 0.6, 0.2, 0.15)
        bass = -26
    elif name == "ai":
        with b.layer(-23, (0.5, 0.6, 0.7, 0.85, 1, 1, 0.9, 0.7)):
            arp(b, chords, pluck, 0.375, 0.12, 12, (0, 2, 1, 3, 1, 2), bright=0.9)
        with b.layer(-29, RISE):
            carpet(b, chords, warm(4, 2000))
        with b.layer(-20.5):
            lead(b, melody, piano, 0.6)
        bass = -27
    elif name == "medicine":
        with b.layer(-23.5, (0.6, 0.7, 0.8, 0.8, 1, 1, 0.9, 0.7)):
            arp(b, chords, keys(3.6), 1.0, 0.36, 0, (0, 1, 2, 3, 2, 1))
        with b.layer(-27.5, RISE):
            carpet(b, chords, warm(5, 2600))
        with b.layer(-20.5):
            lead(b, melody, piano, 0.66)
        bass = -28
    elif name == "space":
        with b.layer(-22, RISE):
            arp(b, chords, lambda n, v, pos: organ(n, 0.9, v, 0.03, 0.5), 0.75, 0.16, 12, (0, 1, 2, 3), hall=0.25, far=0.15)
        with b.layer(-27, RISE):
            carpet(b, chords, lambda n, d: organ(n, d, 0.1, 1.5, 2.0))
        with b.layer(-25, LATE):
            low_strings(b, chords, 0.4)
        with b.layer(-22.5, LATE):
            lead(b, melody, sung, 0.3, far=0.25)
        with b.layer(-27):
            for c in range(0, 8, 2):
                b.add(thud(0.3), c * CHORD, 0.6, 0.3, 0.3)
        bass = -24
    elif name == "energy":
        with b.layer(-22.5, (0.5, 0.6, 0.75, 0.9, 1, 1, 0.9, 0.7)):
            arp(b, chords, pluck, 0.5, 0.15, 0, (0, 2, 3, 1, 2, 3), bright=1.7)
        with b.layer(-26.5, RISE):
            carpet(b, chords, warm(5, 3000))
        with b.layer(-28, LATE):
            low_strings(b, chords, 0.26)
        with b.layer(-21.5):
            lead(b, melody, piano, 0.6, -12)
        bass = -26
    elif name == "body":
        with b.layer(-23):
            arp(b, chords, keys(4), 1.5, 0.36, 0, (0, 2, 1, 3))
        with b.layer(-20):
            lead(b, melody, piano, 0.66)
        with b.layer(-32, LATE):
            carpet(b, chords, warm(4, 2000))
        bass = -30
    elif name == "environment":
        with b.layer(-24, RISE):
            low_strings(b, chords, 0.5)
        with b.layer(-29, LATE):
            carpet(b, chords, warm(4, 2000))
        with b.layer(-21.5):
            lead(b, melody, sung, 0.4, -12, far=0.2)
        with b.layer(-24):
            lead(b, melody[::2], piano, 0.5)
        bass = -28
    else:
        with b.layer(-25, RISE):
            carpet(b, chords, warm(6, 3400))
        with b.layer(-30, LATE):
            carpet(b, chords, lambda n, d: strings(n, d, 0.1, 5, 5000), octave=12, keep=slice(-2, None))
        with b.layer(-25.5, LATE):
            carpet(b, chords, lambda n, d: choir(n, d, 0.36, "ah"), dry=0.2, far=0.45)
        with b.layer(-27, LATE):
            low_strings(b, chords, 0.42)
        with b.layer(-20.5):
            lead(b, melody, piano, 0.66)
        with b.layer(-30, LATE):
            lead(b, melody, lambda n, v: glass(n, v, 4), 0.1, 12, 0.4, 0.2, 0.4)
        with b.layer(-27, LATE):
            for c in range(8):
                b.add(thud(0.2 if c % 2 else 0.32), c * CHORD, 0.5, 0.3, 0.3)
        bass = -25
    with b.layer(bass, RISE):
        basses(b, chords, 0.4)
    return b.mix(-22)


def future(name):
    chords, melody = CUES[name]
    b = Bus()
    open_vowel = name in ("space", "energy", "environment")
    with b.layer(-24 if open_vowel else -26, RISE):
        carpet(b, chords, lambda n, d: choir(n, d, 0.4, "ah" if open_vowel else "oo"), dry=0.2, far=0.4)
    with b.layer(-30, LATE):
        carpet(b, chords, lambda n, d: pad(n, d, 0.1))
    with b.layer(-30, LATE):
        carpet(b, chords, lambda n, d: strings(n, d, 0.12, 4, 5600, 2.2, 2.4), octave=12, keep=slice(-2, None), dry=0.2, far=0.4)
    with b.layer(-23):
        lead(b, melody, lambda n, v: glass(n, v, 4.5), 0.16, 0 if name == "energy" else 12, 0.6, 0.15, 0.25)
    if name in ("ai", "energy"):
        with b.layer(-26, RISE):
            arp(b, chords, glass, 0.375, 0.07, 12, (0, 1, 2, 3, 2, 1, 3, 2), d=1.4)
        with b.layer(-25, LATE):
            arp(b, chords, pluck, 0.75, 0.13, -12, (0, 0, 2, 0), bright=1.4)
    elif name == "medicine":
        with b.layer(-25, RISE):
            arp(b, chords, glass, 0.5, 0.075, 12, (0, 1, 2, 3, 2, 1), d=1.8)
    elif name == "space":
        with b.layer(-26, LATE):
            low_strings(b, chords, 0.45)
        with b.layer(-25, RISE):
            arp(b, chords, lambda n, v, pos: organ(n, 1.0, v, 0.04, 0.6), 0.75, 0.1, 12, (0, 1, 2, 3))
        with b.layer(-28, LATE):
            for c in range(8):
                b.add(thud(0.22), c * CHORD, 0.5, 0.3, 0.3)
    elif name == "body":
        with b.layer(-23.5, RISE):
            arp(b, chords, lambda n, v, pos: piano(n, v, 3.2), 1.0, 0.36, 12, (0, 1, 2, 3, 2, 1))
        with b.layer(-27, LATE):
            carpet(b, chords, lambda n, d: strings(n, d, 0.22, 6, 3200))
    elif name == "environment":
        with b.layer(-23.5, RISE):
            arp(b, chords, pluck, 0.375, 0.16, 12, (0, 1, 2, 3, 2, 3, 1, 2), bright=2)
        with b.layer(-26, LATE):
            carpet(b, chords, lambda n, d: strings(n, d, 0.22, 6, 3200))
    with b.layer(-25, RISE):
        basses(b, chords, 0.5)
    return b.mix(-22)


# ── room tones: loops of BED seconds, each fading over the next ──────────────────────

BED, EDGE = 16, 4


def noise(d=BED + EDGE):
    return rng.standard_normal((int(d * SR), 2))


def gusts(d, rate, depth):
    return np.clip(1 + smooth_noise(d, rate) * depth, 0.12, None)[:, None]


def smooth_noise(d, rate):
    k = int(d * rate) + 4
    return np.interp(time(d), np.linspace(0, d, k), dsp.smooth(rng.normal(0, 1, k * 8), SR / 10)[::8][:k] if k > 40 else rng.normal(0, 0.6, k))


def bed_hush(d):
    return dsp.bandpass(noise(), 40, 240) * 0.8 * gusts(d, 0.3, 0.4) + dsp.bandpass(noise(), 900, 3200) * 0.025 * gusts(d, 0.4, 0.8)


def bed_wind(d):
    return dsp.bandpass(noise(), 160, 620) * 0.5 * gusts(d, 0.45, 0.8) + dsp.bandpass(noise(), 700, 1500) * 0.16 * gusts(d, 0.6, 1.1) + dsp.lowpass(noise(), 120) * 0.5


def bed_mars(d):
    whistle = dsp.bandpass(noise(), 480, 560, 1) * 0.35 * gusts(d, 0.35, 1.2)
    return dsp.lowpass(noise(), 170) * 1.1 * gusts(d, 0.5, 0.7) + whistle + dsp.bandpass(noise(), 2500, 6500) * 0.035 * gusts(d, 1.2, 1.4)


def bed_rocket(d):
    crackle = np.maximum(0, noise() - 2.3) * 2.2
    return np.tanh((dsp.lowpass(noise(), 95) * 4 + dsp.bandpass(noise(), 90, 420) * 1.1 + dsp.lowpass(crackle, 1700)) * gusts(d, 5, 0.25)) * 0.8


def bed_heart(d):
    out = np.zeros((int(d * SR), 2))
    for beat in np.arange(0, d, 1.0):
        for at, v in ((0, 1), (0.3, 0.6)):
            x = thud(v * 0.5, 0.6, 72, 40)
            i = int((beat + at) * SR)
            out[i : i + len(x)] += x[: len(out) - i]
    return dsp.lowpass(out, 150) + dsp.bandpass(noise(), 60, 260) * 0.05


def bed_hum(d):
    t = time(d)
    x = sum(a * np.sin(2 * np.pi * f * t + rng.random() * 6) * (1 + 0.3 * np.sin(2 * np.pi * r * t)) for f, a, r in [(55, 0.6, 0.125), (110, 0.4, 0.25), (164.8, 0.12, 0.1875), (220, 0.1, 0.3125), (440, 0.025, 0.5)])
    return dsp.stereo(x) * 0.5 + dsp.bandpass(noise(), 1200, 5200) * 0.02 * gusts(d, 0.8, 0.7)


def bed_neural(d):
    out = np.zeros((int(d * SR), 2))
    for _ in range(150):
        x = glass(rng.choice([79, 81, 83, 86, 88, 91, 93]), rng.uniform(0.01, 0.06), 0.9, rng.uniform(-0.9, 0.9))
        i = int(rng.uniform(0, d - 1) * SR)
        out[i : i + len(x)] += x
    wet = dsp.reverb(out, dsp.room(2.5, 5))[: len(out)]
    return out * 0.4 + wet * 0.7 + dsp.bandpass(noise(), 50, 200) * 0.25


def bed_nature(d):
    out = np.zeros((int(d * SR), 2))
    for bird in range(5):
        base, side, at = rng.uniform(2400, 4300), rng.uniform(-0.9, 0.9), rng.uniform(0, 3)
        while at < d - 2:
            for _ in range(rng.integers(2, 6)):
                n = rng.uniform(0.05, 0.16)
                t = time(n)
                f = base * (1 + rng.uniform(-0.12, 0.2) * t / n + 0.04 * np.sin(2 * np.pi * rng.uniform(18, 34) * t))
                x = dsp.pan(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / n) ** 1.5 * rng.uniform(0.02, 0.07), side)
                i = int(at * SR)
                out[i : i + len(x)] += x[: len(out) - i]
                at += n + rng.uniform(0.03, 0.12)
            at += rng.uniform(1.2, 4.5)
    out = out + dsp.reverb(out, dsp.room(1.6, 9, dark=6000))[: len(out)] * 0.9
    brook = dsp.bandpass(noise(), 500, 2600) * 0.07 * gusts(d, 9, 0.5) + dsp.bandpass(noise(), 220, 700) * 0.1 * gusts(d, 6, 0.4)
    return out + brook + dsp.bandpass(noise(), 1800, 5200) * 0.03 * gusts(d, 0.4, 0.9)


BEDS = {"hush": (bed_hush, -34), "wind": (bed_wind, -32), "mars": (bed_mars, -30), "rocket": (bed_rocket, -20), "heart": (bed_heart, -30), "hum": (bed_hum, -31), "neural": (bed_neural, -34), "nature": (bed_nature, -31)}


def bed(name):
    fn, lufs = BEDS[name]
    x = dsp.normalise(dsp.highpass(fn(BED + EDGE)[: int((BED + EDGE) * SR)], 25), lufs)
    n = EDGE * SR
    ramp = np.sin(np.linspace(0, np.pi / 2, n))[:, None]
    x[:n] *= ramp
    x[-n:] *= ramp[::-1]
    return x


# ── transitions ──────────────────────────────────────────────────────────────────────


def tail(x, rt, wet, seconds):
    x = np.pad(dsp.stereo(x), ((0, int(seconds * SR)), (0, 0)))
    y = x + dsp.reverb(dsp.highpass(x, 60), dsp.room(rt, 31, 0.02, 3800))[: len(x)] * wet
    n = int(0.6 * seconds * SR)
    y[-n:] *= np.linspace(1, 0, n)[:, None] ** 1.5
    return y


def whoosh():
    d = 1.5
    t = time(d)
    env = np.exp(-(((t - 0.62) / 0.26) ** 2))
    low, mid, high = (dsp.bandpass(noise(d), a, b) for a, b in ((80, 400), (400, 1500), (1500, 5500)))
    shape = lambda c, w: np.exp(-(((t - c) / w) ** 2))[:, None]
    x = low * shape(0.6, 0.4) + 0.55 * mid * shape(0.62, 0.24) + 0.2 * high * shape(0.6, 0.15)
    sweep = np.linspace(-0.7, 0.7, len(t))
    x = x * np.stack([np.cos((sweep + 1) * np.pi / 4), np.sin((sweep + 1) * np.pi / 4)], 1)
    return dsp.normalise(tail(x * env[:, None] ** 0.3, 2.2, 0.5, 2), -24)


def riser():
    """Time gathering itself: a reversed bloom that stops dead, for the impact to answer."""
    d = 3.2
    t = time(d) / d
    tone = sum(np.sin(2 * np.pi * np.cumsum(hz(n) * 2 ** (t**2 * 0.5)) / SR) for n in (50, 57, 62, 69)) * t**3 * 0.2
    air = sum(dsp.bandpass(noise(d), a, b) * np.clip((t - s) / (1 - s), 0, 1)[:, None] ** 2.5 * g for a, b, s, g in ((150, 600, 0, 0.7), (600, 2200, 0.25, 0.5), (2200, 8000, 0.5, 0.3)))
    flutter = 1 + 0.35 * np.sin(2 * np.pi * np.cumsum(3 + 11 * t) / SR)
    x = (dsp.stereo(tone) + air) * flutter[:, None]
    x[-int(0.04 * SR) :] *= np.linspace(1, 0, int(0.04 * SR))[:, None]
    return dsp.normalise(x, -23)


def impact():
    x = np.zeros((int(5 * SR), 2))
    for y, g in ((thud(1, 4, 120, 31), 1), (thud(0.6, 2, 220, 60), 0.5)):
        x[: len(y)] += y * g
    for n in (50, 57, 62, 66, 69, 74):
        y = glass(n, 0.09, 5, (n - 62) / 16)
        x[: len(y)] += y[: len(x)]
    return dsp.normalise(tail(x, 6, 0.5, 4), -20)


def entrance():
    x = np.zeros((int(6 * SR), 2))
    y = thud(0.9, 4, 80, 34)
    x[: len(y)] += y
    for n in (38, 45, 50):
        x += choir(n + 12, 6, 0.4, "oo", 0.8, 4.5)[: len(x)]
    return dsp.normalise(tail(x, 6, 0.6, 3), -24)


def chime():
    x = np.zeros((int(4 * SR), 2))
    for n, v, at in ((74, 0.3, 0), (81, 0.2, 0.09), (86, 0.1, 0.2)):
        y = glass(n, v, 3.4, (n - 80) / 14)
        i = int(at * SR)
        x[i : i + len(y)] += y
    return dsp.normalise(tail(x, 3.5, 0.7, 2), -31)


FX = {f.__name__: f for f in (whoosh, riser, impact, entrance, chime)}
JOBS = {f"{n}-past": (lambda n=n: past(n), 0.62) for n in CUES}
JOBS |= {f"{n}-future": (lambda n=n: future(n), 0.62) for n in CUES if n not in ("prologue", "finale")}
JOBS |= {f"bed-{n}": (lambda n=n: bed(n), 0.8) for n in BEDS}
JOBS |= {f"fx-{n}": (f, 0.5) for n, f in FX.items()}


def render(name):
    global rng
    rng = np.random.default_rng(sum(map(ord, name)))
    make, quality = JOBS[name]
    x = make()
    dsp.write(OUT / f"{name}.mp3", x, quality)
    return f"{name:22s} {len(x) / SR:5.1f} s  {dsp.loudness(x):6.1f} LUFS  peak {np.abs(x).max():.2f}  {(OUT / f'{name}.mp3').stat().st_size / 1024:6.0f} KB"


if __name__ == "__main__":
    from multiprocessing import Pool

    OUT.mkdir(parents=True, exist_ok=True)
    with Pool(6) as pool:
        for line in pool.imap_unordered(render, sys.argv[1:] or list(JOBS)):
            print(line, flush=True)
