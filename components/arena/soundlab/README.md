# Arena sound lab

Test-only page at `/arena/sound-lab/` (branch `claude/arena-sound-lab`).
Every arena sound, made five ways, side by side. Not linked, `noindex`.

Run: `npm run dev`, open `http://localhost:3000/arena/sound-lab/`.

## Methods on the page

| Column | What it is | Cost | Verdict so far |
| --- | --- | --- | --- |
| v2 · layered synth | `audio.ts` as the game ships it | 0 KB, ~300 ms CPU at load | Good placeholder. Clean, a bit "synthy". |
| Retro crush | v2 rendered at 11,025 Hz / 8-bit (Doom's sample format) | same | Instant period grit. Cheap trick worth keeping as an option. |
| v3 · heavy synth | lower, dirtier recipes written for the lab | same | Closer to Doom weight; still synthetic. |
| ZzFX | 20-number arrays, ~1 KB synth | ~1 KB | Very 8-bit/arcade. Good for UI blips, thin for guns. |
| Samples / AI | real files from `public/sfx-lab/` or dropped on a row | 5–40 KB per sound as .ogg | The only route to "real" weapon sounds. |

## Adding a sample set

1. Put files in `public/sfx-lab/<set>/` named after the sound id
   (`blaster.ogg`, `shotgun.ogg`, `explosion.ogg`, ...). Ids are in
   `engine.ts` (`PAGES`).
2. List them in `public/sfx-lab/manifest.json`:

```json
{
  "sources": [
    { "id": "kenney", "label": "Kenney (CC0)", "license": "CC0", "files": { "shotgun": "/sfx-lab/kenney/shotgun.ogg" } }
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
