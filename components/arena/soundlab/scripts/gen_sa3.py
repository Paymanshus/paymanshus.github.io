"""Generate arena SFX with Stability's Stable Audio 3 space (small-sfx model).

Usage: python gen_sa3.py OUT_DIR [id ...]
Writes OUT_DIR/<id>.wav (or whatever the space returns). Skips ids already done.
"""
import shutil
import sys
from pathlib import Path

from gradio_client import Client

PROMPTS = {
    "shotgun": ("pump action shotgun single gunshot blast, then pump reload clack, close, dry, punchy", 2.0),
    "blaster": ("single short sci-fi plasma pistol shot, punchy, low thump, dry, no tail", 1.0),
    "rocket": ("rocket launcher firing, deep whoosh of a rocket leaving the tube, close", 1.5),
    "explosion": ("big rocket explosion, deep boom, debris, gritty, close", 2.5),
    "rail": ("railgun shot, sharp electric crack with descending zap, metallic", 1.5),
    "kill": ("robot enemy destroyed, crunchy metal burst with low thud", 1.2),
    "hurt": ("heavy body impact thud, punch to the chest, low, no voice", 0.8),
    "enemyShot": ("monster throws a fireball, whoosh and hiss", 1.0),
    "shieldBreak": ("energy shield shattering like glass, sci-fi", 1.2),
    "land": ("boots landing on concrete floor, heavy thud", 0.6),
    "pickup": ("weapon pickup, short metallic gun cock click", 0.6),
    "wave": ("ominous low brass stab with metallic impact, dark, horror game", 2.0),
}

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
ids = sys.argv[2:] or list(PROMPTS)
client = Client("stabilityai/stable-audio-3", verbose=False)
for sid in ids:
    if any(out.glob(f"{sid}.*")):
        print(sid, "exists")
        continue
    prompt, dur = PROMPTS[sid]
    try:
        path = client.predict("small-sfx", prompt, dur, 8, 1.0, "pingpong", 7, api_name="/infer")
    except Exception as e:  # quota or queue errors: report and stop
        print(sid, "FAILED", str(e)[:300])
        break
    src = Path(path)
    dst = out / f"{sid}{src.suffix}"
    shutil.copy(src, dst)
    print(sid, "ok", dst, dst.stat().st_size)
