# Arena sound lab

Test-only page at `/arena/sound-lab/` (branch `claude/arena-sound-lab`).
Every arena sound, made several ways, side by side. Not linked, `noindex`.

Run: `npm run dev`, open `http://localhost:3000/arena/sound-lab/`.

## Methods on the page

| Column | What it is | Cost | Verdict so far |
| --- | --- | --- | --- |
| v2 · layered synth | the game's original set, kept in `v2.ts` | 0 KB, ~300 ms CPU at load | Good placeholder. Clean, a bit "synthy". |
| Retro crush | v2 rendered at 11,025 Hz / 8-bit (Doom's sample format) | same | Instant period grit. Cheap trick worth keeping as an option. |
| v3 · heavy synth | `audio.ts`: lower, dirtier recipes, in the game for now | same | Closer to Doom weight; still synthetic. |
| ZzFX | 20-number arrays, ~1 KB synth | ~1 KB | Very 8-bit/arcade. Good for UI blips, thin for guns. |
| One column per sample set | files listed in `public/sfx-lab/manifest.json` | 5–40 KB per sound as .ogg | The only route to "real" weapon sounds. |
| Your file | anything dropped on a row | — | Quick audition, not saved. |

"Crush samples" applies the retro 11 kHz / 8-bit treatment to sample sets too.

## Sample sets in the lab

| Set | Source | Licence |
| --- | --- | --- |
| Kenney A / B | Kenney *Sci-Fi Sounds* and *Digital SFX* (via opengameart.org mirrors of kenney.nl packs). Two alternate picks per sound. | CC0, credit optional |
| Real guns A / B | *The Free Firearm Sound Library* (opengameart.org/content/the-free-firearm-sound-library), near-mic outdoor recordings: pump shotguns, pistols as blaster, bolt rifles as rail. First shot of each file, tail cut. | CC0 |
| Stable Audio 3 | AI: `stabilityai/stable-audio-3` Space, `small-sfx` model, prompts in `scripts/gen_sa3.py`. Only 3 so far: the anonymous free GPU quota ran out. | Stability AI Community License (free commercial use under $1M revenue) |

Files were trimmed, cut to length, peak-normalised and saved as Ogg Vorbis
with `scripts/process.py` (Python, `soundfile` + `numpy`).

### Generating more AI clips

```bash
hf auth login   # your token raises the ZeroGPU quota
uv run --with gradio_client python components/arena/soundlab/scripts/gen_sa3.py /tmp/sa3
uv run --with soundfile --with numpy --with scipy python components/arena/soundlab/scripts/process.py map.json public/sfx-lab/sa3
```

`map.json` maps sound ids to raw files: `{"explosion": {"src": "/tmp/sa3/explosion.wav", "max": 2.5}}`.
Then add the new files to `manifest.json`.

## Adding a sample set

1. Put files in `public/sfx-lab/<set>/` named after the sound id
   (`blaster.ogg`, `shotgun.ogg`, `explosion.ogg`, ...). Ids are in
   `engine.ts` (`PAGES`).
2. List them in `public/sfx-lab/manifest.json`:

```json
{
  "sources": [
    { "id": "kenneyA", "label": "Kenney A", "license": "CC0", "blurb": "…", "files": { "blaster": "/sfx-lab/kenneyA/blaster.ogg" } }
  ]
}
```

Or drag a file onto any row to audition it without saving anything.

## Research notes (Dec 2026)

**What makes Doom-style weapons sound right.** Doom's sounds were recorded
and library sounds, layered and pitched, then stored as mono 8-bit PCM at
11,025 Hz (some 22 kHz). The weight comes from layering: a transient crack, a
mid body, a pitched-down low layer with the highs filtered out. Bobby Prince /
Mike McDonough interviews describe exactly that (slow a sound down for depth,
stack layers, filter a low-only layer). Pure synthesis gets the shape but not
the texture; texture comes from recordings.

**Practical rules for this game**
- Real recordings or AI generations for the 5 weapons + explosion + kill +
  hurt. Synth is fine for UI (pickup, powerdown, wave, hit marker).
- Downsample/bit-crush everything the same way so it feels like one palette.
- Avoid pitched tones on mechanical sounds (they read as beeps: the old
  shotgun pump).
- High-frequency rings get tiring at fire rate; keep rails/shields under ~2.5 kHz.
- Test at fire rate (`×4`) and in the mix (Firefight), never alone.

**Free libraries (commercial use OK)**
- Kenney audio packs (kenney.nl): CC0, no credit. Safest.
- Freesound (freesound.org) with the CC0 filter. Check each file's license.
- Sonniss GDC Game Audio Bundles: large, royalty-free, no credit needed.
- Pixabay sound effects: free licence, check terms per file.

**AI generators**
- ElevenLabs Sound Effects: best quality for one-shots, API + official MCP.
  Docs say ~100 credits per auto-length generation (11/s when the length is set),
  up to 30 s each. A full set of ~20 sounds × 3 takes is roughly 6,000 credits,
  a few dollars. Needs a key; owner OK first.
- Stable Audio Open (Hugging Face, open weights): free to run (HF Space or
  locally), made for SFX and short clips; Community License allows commercial
  use under $1M revenue. Lower quality than ElevenLabs on transients.
- Suno Sounds (beta): one-shots and loops, a few credits each on paid plans.
  Better at music/ambience than punchy weapon one-shots; check its terms for
  commercial use.
- Use the "AI prompt" button on each row to copy a starting prompt.

**Procedural alternatives**
- ZzFX (in the lab), jsfxr/sfxr and jfxr: great for retro blips, not guns.
