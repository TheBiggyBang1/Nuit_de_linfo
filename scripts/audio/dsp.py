"""Signal helpers shared by the voice-over and the score."""

import numpy as np
import soundfile as sf
from scipy.signal import fftconvolve, lfilter, sosfilt, sosfiltfilt, butter

SR = 44100


def biquad(kind, f, gain_db=0.0, q=0.7, sr=SR):
    """RBJ cookbook coefficients."""
    a = 10 ** (gain_db / 40)
    w = 2 * np.pi * f / sr
    c, s = np.cos(w), np.sin(w)
    alpha = s / (2 * q)
    if kind == "peak":
        b, d = [1 + alpha * a, -2 * c, 1 - alpha * a], [1 + alpha / a, -2 * c, 1 - alpha / a]
    elif kind == "low":
        k = 2 * np.sqrt(a) * alpha
        b = [a * ((a + 1) - (a - 1) * c + k), 2 * a * ((a - 1) - (a + 1) * c), a * ((a + 1) - (a - 1) * c - k)]
        d = [(a + 1) + (a - 1) * c + k, -2 * ((a - 1) + (a + 1) * c), (a + 1) + (a - 1) * c - k]
    elif kind == "high":
        k = 2 * np.sqrt(a) * alpha
        b = [a * ((a + 1) + (a - 1) * c + k), -2 * a * ((a - 1) + (a + 1) * c), a * ((a + 1) + (a - 1) * c - k)]
        d = [(a + 1) - (a - 1) * c + k, 2 * ((a - 1) - (a + 1) * c), (a + 1) - (a - 1) * c - k]
    else:
        raise ValueError(kind)
    return np.array(b) / d[0], np.array(d) / d[0]


def eq(x, kind, f, gain_db, q=0.7):
    b, a = biquad(kind, f, gain_db, q)
    return lfilter(b, a, x, axis=0)


def lowpass(x, f, order=2):
    return sosfilt(butter(order, min(f, SR * 0.47), "low", fs=SR, output="sos"), x, axis=0)


def highpass(x, f, order=2):
    return sosfilt(butter(order, f, "high", fs=SR, output="sos"), x, axis=0)


def bandpass(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, min(hi, SR * 0.47)], "band", fs=SR, output="sos"), x, axis=0)


def smooth(x, hz):
    return sosfiltfilt(butter(1, hz, "low", fs=SR, output="sos"), x)


def stereo(x):
    return x if x.ndim == 2 else np.stack([x, x], 1)


def pan(x, p):
    """Equal-power pan, -1 left to 1 right."""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1)


def room(rt, seed, predelay=0.02, dark=5000.0, length=None):
    """Stereo impulse response: sparse reflections, then noise whose highs die first."""
    r = np.random.default_rng(seed)
    n = int((length or rt * 1.25) * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    edges = [60, 250, 700, 1800, 4500, 11000]
    for lo, hi in zip(edges, edges[1:]):
        mid = np.sqrt(lo * hi)
        decay = rt * np.clip(1.15 - 0.55 * np.log2(max(mid, 300) / 300) / 5, 0.18, 1.15)
        gain = 1 / (1 + (mid / dark) ** 2)
        noise = np.stack([bandpass(r.standard_normal(n), lo, hi) for _ in range(2)], 1)
        out += gain * noise * np.exp(-6.91 * t / decay)[:, None]
    # the tail blooms instead of starting at full density
    out *= (1 - np.exp(-t / 0.035))[:, None]
    for _ in range(14):
        i = int(r.uniform(0.004, 0.09) * SR)
        out[i, r.integers(2)] += r.uniform(-1, 1) * 8 * np.exp(-i / (0.05 * SR))
    out /= np.sqrt((out**2).sum(0)).max()
    return np.concatenate([np.zeros((int(predelay * SR), 2)), out])


def reverb(x, ir):
    x = stereo(x)
    return np.stack([fftconvolve(x[:, c], ir[:, c]) for c in range(2)], 1)


def loudness(x):
    """Integrated loudness, K-weighted and gated, close to ITU-R BS.1770."""
    x = highpass(eq(stereo(x), "high", 1500, 4.0), 38)
    n = int(0.4 * SR)
    if len(x) < n:
        x = np.pad(x, ((0, n - len(x)), (0, 0)))
    c = np.concatenate([[0], np.cumsum((x**2).sum(1))])
    hops = np.arange(0, len(x) - n + 1, n // 4)
    e = (c[hops + n] - c[hops]) / n
    db = lambda v: -0.691 + 10 * np.log10(np.maximum(v, 1e-12))
    e = e[db(e) > -70]
    if not len(e):
        return -70.0
    e = e[db(e) > db(e.mean()) - 10]
    return float(db(e.mean()))


def compress(x, threshold_db, ratio, attack=0.008, release=0.14, makeup=0.0):
    env = np.abs(stereo(x)).max(1)
    up, down = np.exp(-1 / (attack * SR / 32)), np.exp(-1 / (release * SR / 32))
    blocks = np.maximum.reduceat(env, np.arange(0, len(env), 32))
    level, out = 0.0, np.empty(len(blocks))
    for i, v in enumerate(blocks):
        k = up if v > level else down
        level = k * level + (1 - k) * v
        out[i] = level
    over = np.maximum(0, 20 * np.log10(np.maximum(out, 1e-6)) - threshold_db)
    gain = 10 ** ((-over * (1 - 1 / ratio) + makeup) / 20)
    gain = np.interp(np.arange(len(env)), np.arange(len(blocks)) * 32, gain)
    return x * (gain[:, None] if x.ndim == 2 else gain)


def limit(x, ceiling=0.89):
    """Look-ahead peak limiter."""
    x = stereo(x)
    peak = np.abs(x).max(1)
    n = 256
    pad = np.pad(peak, n, mode="edge")
    blocks = np.lib.stride_tricks.sliding_window_view(pad, 2 * n + 1)[::16].max(1)
    g = np.minimum(1, ceiling / np.maximum(blocks, 1e-9))
    g = np.interp(np.arange(len(x)), np.arange(len(blocks)) * 16, g)
    g = np.convolve(np.pad(g, n // 2, mode="edge"), np.ones(n + 1) / (n + 1), "valid")[: len(x)]
    return np.clip(x * g[:, None], -ceiling, ceiling)


def normalise(x, lufs, ceiling=0.89):
    return limit(stereo(x) * 10 ** ((lufs - loudness(x)) / 20), ceiling)


def write(path, x, quality=0.45):
    """MP3, since every browser decodes it. `quality`: 0 best, 1 smallest."""
    sf.write(path, x.astype(np.float32), SR, format="MP3", subtype="MPEG_LAYER_III", bitrate_mode="VARIABLE", compression_level=quality)
