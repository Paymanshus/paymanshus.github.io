# Arena sounds

The clips in `public/arena/sfx/`, one mp3 per `SoundName` (44.1 kHz mono,
128 kbps). The owner picked each one by ear on 2026-12-25. The direction: heavy
and grounded in real guns, exaggerated, never a ray gun or an 8-bit blip.

To swap one, replace its mp3 (peak at -1 dB, no silence in front of a gun or an
impact) and set its level in `MIX` in `audio.ts`.

## Stable Audio 3

Made with the `small-sfx` model: 8 steps, cfg 1, trimmed to the main hit.
Licence: Stability AI Community License, free below $1M yearly revenue. Ask the
model for whole seconds; fractional lengths came out as static.

| Sound | Prompt | Seed |
| --- | --- | --- |
| blaster | single heavy pistol gunshot, deep bass punch, sharp crack, close, dry, game weapon | 3 |
| shotgun | massive double barrel shotgun blast, huge bass boom, gritty, close, then heavy metal pump clack | 1 |
| rocket | rocket launcher firing, deep whoosh of a rocket leaving the tube, close | 2 |
| hit | bullet hitting metal armor plate, short hard thwack, dry | 2 |
| crit | sharp metal ping of a bullet through a helmet, with deep thud, short | 6 |
| shieldHit | bullet striking heavy steel riot shield, deep metallic thunk, short | 4 |
| shieldBreak | heavy bulletproof glass shattering, hard crack, deep thud, close | 4 |
| jump | heavy boots pushing off concrete, short scuff, dry | 3 |
| land | soldier landing from a jump, boots thump and gear rattle, dry | 1 |
| powerdown | heavy machine powering down, low electric motor winding down, short | 3 |
| wave | ominous low brass stab with metallic impact, dark, horror game | 6 |
| launch | heavy cinematic impact, deep boom after rising rush of air | 2 |
| slowmo | low rumbling downward pitch drop, tape slowing to a stop, dark | 5 |

`launch` has its own reversed sound as a rise, so the hit lands 1.55 s in, when
the dive ends.

## Layered recordings

CC0 recordings from OpenGameArt, pitched, stacked and saturated. Rail, kill and
hurt also have a short synthetic low thump underneath.

| Sound | Recordings |
| --- | --- |
| rail | cannon hitting a cannon ([Battle at sea](https://opengameart.org/content/battle-at-sea)), cannon ([25 CC0 bang / firework SFX](https://opengameart.org/content/25-cc0-bang-firework-sfx)) |
| kill | destroyer destroyed ([Sci-fi RTS war unit sounds](https://opengameart.org/content/sci-fi-rts-war-unit-sounds)), breaking ([75 CC0 breaking / falling / hit SFX](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx)) |
| enemyShot | gun shot ([Tiny naval battle sounds set](https://opengameart.org/content/tiny-naval-battle-sounds-set)), slam ([100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx)) |
| hurt | punch ([Punch](https://opengameart.org/content/punch)), metal ([100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx)) |
| pickup | shotgun cock ([Gun reload sounds](https://opengameart.org/content/gun-reload-sounds)), slam ([100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx)) |
| medal | metal, tools ([100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx)) |

## Kenney

`explosion` is from Kenney's sci-fi sound packs (CC0).

## Music

The two tracks in `public/arena/music/` (44.1 kHz stereo), played by `music.ts`.
Made with Stable Audio 3, `medium` model, `same-l` decoder, 45 s, 8 steps, same
licence as above. The owner picked them on 2026-12-25.

| Track | Prompt | Seed |
| --- | --- | --- |
| fight | Instrumental industrial metal and dark synthwave, 130 BPM, D minor, tight palm-muted drop-tuned guitar chugs, punchy modern metal drums, heavy analog synth bass, short catchy riff, groovy, video game arena combat | 1 |
| calm | Dark industrial ambient, D minor, low drone, distant metallic hits, slow pulsing sub bass, tense, sparse, no drums, before the battle | 1 |

Each plays its opening once, then repeats a stretch where the track already
repeats itself: 12 bars (22.153 s) for `fight`, 22.59 s for `calm`. The seam is
crossfaded into the file, and the file continues 0.3 s past it, so the loop
points in `TRACKS` stay clean whatever padding a browser adds. To swap a track,
bake the same kind of seam and update its loop points and gain.
