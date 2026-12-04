"""Turn raw sound files into lab-ready clips.

Usage: python process.py MAP.json OUT_DIR
MAP.json: {"<soundId>": {"src": "/abs/path.wav", "start": 0.0, "max": 1.5}, ...}
For each: read, mono, trim leading silence (from `start`), cut to `max` seconds
with a short fade, peak-normalise to -1 dBFS, resample anything above 48 kHz
to 44.1 kHz, write OUT_DIR/<soundId>.ogg.
"""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

spec = json.loads(Path(sys.argv[1]).read_text())
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

for sid, o in spec.items():
    data, sr = sf.read(o["src"], always_2d=True)
    x = data.mean(axis=1)
    if sr > 48000:
        x = resample_poly(x, 44100, sr)
        sr = 44100
    x = x[int(o.get("start", 0) * sr):]
    # trim leading silence (below -40 dB of peak)
    peak = np.max(np.abs(x)) or 1.0
    idx = np.argmax(np.abs(x) > peak * 0.01)
    x = x[max(0, idx - int(0.003 * sr)):]
    # cut to max length, then trim trailing near-silence
    x = x[: int(o.get("max", 3.0) * sr)]
    tail = np.where(np.abs(x) > peak * 0.003)[0]
    if len(tail):
        x = x[: tail[-1] + 1]
    fade = min(len(x), int(0.04 * sr))
    if fade:
        x[-fade:] *= np.linspace(1, 0, fade)
    x = x / (np.max(np.abs(x)) or 1.0) * 0.89
    dst = out / f"{sid}.ogg"
    sf.write(dst, x.astype(np.float32), sr, format="OGG", subtype="VORBIS")
    print(sid, f"{len(x) / sr:.2f}s", dst.stat().st_size // 1024, "KB")
