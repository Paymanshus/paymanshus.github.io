/**
 * Sound lab engine: renders the same list of game sounds through several
 * methods so they can be compared side by side.
 *
 *   v2      the layered Web Audio recipes the game ships (audio.ts)
 *   retro   the same recipes rendered at Doom's 11 kHz / 8-bit format
 *   v3      a heavier, lower, dirtier recipe set written for this lab
 *   zzfx    ZzFX one-liners (the 1 KB synth js13k games use)
 *   src:*   one column per sample set in public/sfx-lab/manifest.json
 *           (CC0 recordings, AI generations)
 *   drop    a file dropped onto a row, for quick auditions
 *
 * Every method renders to an AudioBuffer once and caches it, then plays
 * through an optional copy of the game's bus (reverb send + compressor).
 */

import { MIX, RECIPES, SR, noise, shaper, tone, type Recipe, type SoundName } from '../audio';

/** Built-in methods, `drop` (a file dropped on the row) or `src:<id>` (a sample set from the manifest). */
export type MethodId = 'v2' | 'retro' | 'v3' | 'zzfx' | 'drop' | `src:${string}`;

export type Method = { id: MethodId; label: string; blurb: string };

export const METHODS: Method[] = [
  { id: 'v2', label: 'v2 · layered synth', blurb: 'What the game plays today. Web Audio layers: crack + noise body + sub thump, saturated.' },
  { id: 'retro', label: 'Retro crush', blurb: 'The v2 recipes squeezed to 11,025 Hz / 8-bit, the format Doom shipped its sounds in.' },
  { id: 'v3', label: 'v3 · heavy synth', blurb: 'New recipes for this lab: lower, dirtier, more room slap, no pitched beeps on mechanics.' },
  { id: 'zzfx', label: 'ZzFX', blurb: 'One array of 20 numbers per sound, ~1 KB synth. Hand-tuned here; refine at killedbyapixel.github.io/ZzFX.' },
];

export type LabSound = SoundName | 'shotgunOldPump';

export type SoundInfo = { id: LabSound; label: string; use: string; prompt: string };

export const PAGES: { id: string; label: string; sounds: SoundInfo[] }[] = [
  {
    id: 'weapons',
    label: 'Weapons',
    sounds: [
      { id: 'blaster', label: 'Blaster', use: 'Default gun, fires ~8×/s. Must not fatigue.', prompt: 'short punchy sci-fi plasma pistol shot, dry, low thump, retro 90s FPS, no tail' },
      { id: 'shotgun', label: 'Shotgun', use: 'Timed pickup. Big blast, then pump.', prompt: 'pump shotgun blast with pump action reload clack, heavy, 1993 retro shooter style, mono' },
      { id: 'shotgunOldPump', label: 'Shotgun · old pump', use: 'The pump before today’s fix (square-wave tones = the shrill beep).', prompt: '—' },
      { id: 'rocket', label: 'Rocket launch', use: 'Timed pickup. Whoosh out of the tube.', prompt: 'rocket launcher fire, deep whoosh, retro FPS, short' },
      { id: 'explosion', label: 'Explosion', use: 'Rocket impact. Biggest sound in the game.', prompt: 'rocket explosion, deep boom with debris, gritty, retro FPS, 2 seconds' },
      { id: 'rail', label: 'Rail laser', use: 'Timed pickup, pierces enemies. Slow, high damage.', prompt: 'railgun shot, sharp electric crack with descending zap and metallic ring, sci-fi' },
    ],
  },
  {
    id: 'combat',
    label: 'Combat',
    sounds: [
      { id: 'hit', label: 'Hit marker', use: 'Every bullet that lands. Plays constantly.', prompt: 'tiny bullet impact on metal armour, very short, dry' },
      { id: 'crit', label: 'Headshot', use: 'Hit on the glowing core.', prompt: 'critical hit ding, short metallic ping with impact, game UI' },
      { id: 'kill', label: 'Enemy dies', use: 'Every kill.', prompt: 'robot enemy destroyed, crunchy metal burst with low thud, retro FPS' },
      { id: 'shieldHit', label: 'Shield hit', use: 'Shot absorbed by an enemy shield shell.', prompt: 'energy shield deflecting a bullet, short glassy hum' },
      { id: 'shieldBreak', label: 'Shield break', use: 'Enemy shield shell shatters.', prompt: 'energy shield shattering like glass, sci-fi, short' },
      { id: 'enemyShot', label: 'Enemy shot', use: 'Sentinels firing at you.', prompt: 'monster fireball launch, whooshy hiss, retro FPS' },
    ],
  },
  {
    id: 'player',
    label: 'Player',
    sounds: [
      { id: 'hurt', label: 'Hurt', use: 'You take damage.', prompt: 'player taking damage, low body impact with grunt-like thud, no voice' },
      { id: 'jump', label: 'Jump', use: 'Space. Very frequent, must be subtle.', prompt: 'soft jump whoosh, very short and quiet' },
      { id: 'land', label: 'Land', use: 'Landing from a fall.', prompt: 'boots landing on concrete, heavy thud, short' },
      { id: 'pickup', label: 'Pickup', use: 'Weapon, health or shield pickup.', prompt: 'item pickup sound, short metallic chk, retro FPS' },
      { id: 'powerdown', label: 'Power down', use: 'Timed weapon runs out.', prompt: 'weapon power down, short descending tone' },
    ],
  },
  {
    id: 'game',
    label: 'Game',
    sounds: [
      { id: 'wave', label: 'Wave start', use: 'New wave announced.', prompt: 'ominous low synth stab with metallic hit, wave start, dark' },
      { id: 'launch', label: 'Launch', use: 'Diving from the site into the arena.', prompt: 'rising low drone into deep impact, transition whoosh, 2 seconds' },
    ],
  },
];

// ---------- v2 variants kept for comparison ----------
// The original v2 shotgun exactly: same blast, old square-wave pump.
const OLD_PUMP: Recipe = {
  dur: 1.0,
  build: (c, out) => {
    const d = shaper(c, 4);
    d.connect(out);
    noise(c, d, { dur: 0.03, peak: 1, type: 'highpass', f0: 1200 });
    noise(c, d, { dur: 0.45, peak: 1, f0: 6500, f1: 600 });
    noise(c, d, { dur: 0.35, peak: 0.7, brown: true, f0: 900, f1: 120 });
    tone(c, d, { dur: 0.28, peak: 1.2, f0: 115, f1: 32 });
    noise(c, out, { t0: 0.5, dur: 0.03, peak: 0.35, type: 'bandpass', f0: 1900, q: 5 });
    tone(c, out, { t0: 0.5, dur: 0.05, peak: 0.06, type: 'square', f0: 820, lp: 2000 });
    noise(c, out, { t0: 0.64, dur: 0.035, peak: 0.45, type: 'bandpass', f0: 1300, q: 4 });
    tone(c, out, { t0: 0.64, dur: 0.06, peak: 0.08, type: 'square', f0: 610, lp: 1800 });
  },
};

const v2Recipe = (id: LabSound): Recipe | null => (id === 'shotgunOldPump' ? OLD_PUMP : RECIPES[id] ?? null);

// ---------- v3: heavier recipes ----------
const V3: Partial<Record<LabSound, Recipe>> = {
  blaster: {
    dur: 0.35,
    build: (c, out) => {
      const d = shaper(c, 3);
      d.connect(out);
      noise(c, d, { dur: 0.015, peak: 0.8, type: 'highpass', f0: 3000 });
      tone(c, d, { dur: 0.12, peak: 0.35, type: 'sawtooth', f0: 900, f1: 220, lp: 3000 });
      noise(c, d, { dur: 0.14, peak: 0.6, type: 'bandpass', f0: 1800, f1: 500, q: 2 });
      tone(c, d, { dur: 0.12, peak: 1, f0: 140, f1: 55 });
    },
  },
  shotgun: {
    dur: 1.0,
    build: (c, out) => {
      const d = shaper(c, 6);
      d.connect(out);
      noise(c, d, { dur: 0.02, peak: 1, type: 'highpass', f0: 1500 });
      noise(c, d, { dur: 0.55, peak: 1, f0: 5000, f1: 400 });
      noise(c, d, { dur: 0.5, peak: 0.9, brown: true, f0: 700, f1: 90 });
      tone(c, d, { dur: 0.35, peak: 1.4, f0: 90, f1: 28 });
      noise(c, out, { t0: 0.09, dur: 0.3, peak: 0.22, f0: 2500, f1: 300 }); // room slap
      noise(c, out, { t0: 0.5, dur: 0.03, peak: 0.3, type: 'bandpass', f0: 600, q: 1 });
      tone(c, out, { t0: 0.5, dur: 0.06, peak: 0.3, f0: 150, f1: 90 });
      noise(c, out, { t0: 0.63, dur: 0.03, peak: 0.36, type: 'bandpass', f0: 500, q: 1 });
      tone(c, out, { t0: 0.63, dur: 0.07, peak: 0.34, f0: 130, f1: 80 });
    },
  },
  rocket: {
    dur: 0.9,
    build: (c, out) => {
      const d = shaper(c, 3);
      d.connect(out);
      tone(c, d, { dur: 0.3, peak: 1.1, f0: 70, f1: 35 });
      noise(c, d, { dur: 0.05, peak: 0.7, type: 'highpass', f0: 1200 });
      noise(c, d, { dur: 0.8, peak: 0.7, brown: true, type: 'bandpass', f0: 250, f1: 1500, q: 0.8, attack: 0.03 });
    },
  },
  explosion: {
    dur: 2.2,
    build: (c, out) => {
      const d = shaper(c, 7);
      d.connect(out);
      noise(c, d, { dur: 0.04, peak: 1, type: 'highpass', f0: 600 });
      noise(c, d, { dur: 1.4, peak: 0.9, f0: 2500, f1: 80 });
      noise(c, d, { dur: 2.0, peak: 1, brown: true, f0: 500, f1: 50 });
      tone(c, d, { dur: 1.2, peak: 1.6, f0: 55, f1: 20 });
      for (let i = 0; i < 22; i++) {
        const t = Math.pow(Math.random(), 1.6) * 1.3 + 0.08;
        noise(c, out, { t0: t, dur: 0.015, peak: 0.18 * (1 - t / 1.4), type: 'bandpass', f0: 900 + Math.random() * 2200, q: 2 });
      }
    },
  },
  rail: {
    dur: 1.0,
    build: (c, out) => {
      const d = shaper(c, 2.5);
      d.connect(out);
      noise(c, d, { dur: 0.04, peak: 0.8, type: 'bandpass', f0: 3000, q: 1 });
      tone(c, d, { dur: 0.35, peak: 0.5, type: 'sawtooth', f0: 1800, f1: 60, lp: 3500 });
      tone(c, d, { dur: 0.3, peak: 1, f0: 70, f1: 30 });
      tone(c, out, { dur: 0.6, peak: 0.05, f0: 2200 });
    },
  },
  hit: {
    dur: 0.1,
    build: (c, out) => {
      noise(c, out, { dur: 0.03, peak: 0.7, type: 'bandpass', f0: 1200, q: 1 });
      tone(c, out, { dur: 0.05, peak: 0.4, f0: 300, f1: 120 });
    },
  },
  crit: {
    dur: 0.25,
    build: (c, out) => {
      noise(c, out, { dur: 0.03, peak: 0.7, type: 'bandpass', f0: 1200, q: 1 });
      tone(c, out, { dur: 0.05, peak: 0.4, f0: 300, f1: 120 });
      tone(c, out, { dur: 0.12, peak: 0.12, type: 'triangle', f0: 1400 });
    },
  },
  kill: {
    dur: 0.9,
    build: (c, out) => {
      const d = shaper(c, 7);
      d.connect(out);
      noise(c, d, { dur: 0.6, peak: 1, f0: 1800, f1: 120 });
      noise(c, d, { dur: 0.7, peak: 0.8, brown: true, f0: 600, f1: 80 });
      tone(c, d, { dur: 0.5, peak: 1, f0: 90, f1: 25 });
      tone(c, d, { dur: 0.45, peak: 0.3, type: 'square', f0: 180, f1: 40, lp: 900 });
    },
  },
  shieldHit: {
    dur: 0.25,
    build: (c, out) => {
      noise(c, out, { dur: 0.03, peak: 0.3, type: 'highpass', f0: 2500 });
      tone(c, out, { dur: 0.15, peak: 0.15, f0: 400 });
      tone(c, out, { dur: 0.1, peak: 0.08, f0: 980 });
    },
  },
  shieldBreak: {
    dur: 0.8,
    build: (c, out) => {
      noise(c, out, { dur: 0.45, peak: 0.6, type: 'highpass', f0: 3000, f1: 900 });
      for (let i = 0; i < 10; i++) {
        tone(c, out, { t0: Math.random() * 0.2, dur: 0.12 + Math.random() * 0.2, peak: 0.06, f0: 900 + Math.random() * 1600 });
      }
      tone(c, out, { dur: 0.3, peak: 0.6, f0: 120, f1: 40 });
    },
  },
  enemyShot: {
    dur: 0.45,
    build: (c, out) => {
      noise(c, out, { dur: 0.35, peak: 0.5, brown: true, type: 'bandpass', f0: 600, f1: 300, q: 1.2, attack: 0.02 });
      tone(c, out, { dur: 0.3, peak: 0.25, type: 'sawtooth', f0: 300, f1: 150, lp: 900 });
    },
  },
  hurt: {
    dur: 0.45,
    build: (c, out) => {
      const d = shaper(c, 4);
      d.connect(out);
      noise(c, d, { dur: 0.3, peak: 1, brown: true, f0: 400, f1: 120 });
      tone(c, d, { dur: 0.35, peak: 1, f0: 95, f1: 45 });
      tone(c, d, { dur: 0.25, peak: 0.2, type: 'sawtooth', f0: 160, f1: 80, lp: 600 });
    },
  },
  jump: {
    dur: 0.12,
    build: (c, out) => noise(c, out, { dur: 0.08, peak: 0.1, type: 'bandpass', f0: 500, f1: 900, q: 1 }),
  },
  land: {
    dur: 0.2,
    build: (c, out) => {
      noise(c, out, { dur: 0.12, peak: 0.6, brown: true, f0: 250 });
      tone(c, out, { dur: 0.15, peak: 0.7, f0: 65, f1: 35 });
    },
  },
  pickup: {
    dur: 0.3,
    build: (c, out) => {
      noise(c, out, { dur: 0.03, peak: 0.4, type: 'bandpass', f0: 2500, q: 3 });
      tone(c, out, { dur: 0.08, peak: 0.15, type: 'triangle', f0: 660 });
      tone(c, out, { t0: 0.06, dur: 0.12, peak: 0.12, type: 'triangle', f0: 990 });
    },
  },
  powerdown: {
    dur: 0.4,
    build: (c, out) => tone(c, out, { dur: 0.3, peak: 0.15, type: 'triangle', f0: 440, f1: 220 }),
  },
  wave: {
    dur: 1.8,
    build: (c, out) => {
      tone(c, out, { dur: 1.6, peak: 0.3, type: 'sawtooth', f0: 41, lp: 300, attack: 0.3 });
      tone(c, out, { dur: 1.6, peak: 0.22, type: 'sawtooth', f0: 61.7, lp: 300, attack: 0.3 });
      noise(c, out, { dur: 0.05, peak: 0.7, type: 'bandpass', f0: 800, q: 1.5 });
      tone(c, out, { dur: 0.4, peak: 0.8, f0: 80, f1: 30 });
    },
  },
};

// ---------- ZzFX: [volume, randomness, frequency, attack, sustain, release, shape, shapeCurve, slide,
//   deltaSlide, pitchJump, pitchJumpTime, repeatTime, noise, modulation, bitCrush, delay, sustainVolume,
//   decay, tremolo, filter] ----------
export const ZZFX_PARAMS: Partial<Record<LabSound, number[]>> = {
  blaster: [1, 0.05, 400, 0, 0.02, 0.12, 2, 1.5, -12, 0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0.02, 0, 2000],
  shotgun: [2, 0.1, 120, 0, 0.06, 0.45, 4, 1.5, -3, 0, 0, 0, 0, 1.8, 0, 0.3, 0, 0.6, 0.08],
  rocket: [1.5, 0.05, 90, 0.02, 0.15, 0.5, 4, 1, -1, 0, 0, 0, 0, 1, 0, 0.2, 0, 0.7, 0.1],
  explosion: [2.5, 0.1, 60, 0, 0.2, 1.2, 4, 2, -0.5, 0, 0, 0, 0, 2, 0, 0.6, 0, 0.5, 0.2, 0.2],
  rail: [1.2, 0.02, 1600, 0, 0.05, 0.4, 2, 1, -60, 0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0.03, 0, 4000],
  hit: [0.8, 0.05, 300, 0, 0, 0.05, 4, 1, 0, 0, 0, 0, 0, 3],
  crit: [1, 0.05, 1200, 0, 0.02, 0.15, 1, 1, 0, 0, 600, 0.04],
  kill: [1.5, 0.1, 140, 0, 0.1, 0.5, 4, 1.5, -2, 0, 0, 0, 0, 1.5, 0, 0.3, 0, 0.6, 0.1],
  shieldHit: [0.8, 0.05, 600, 0, 0.02, 0.15, 1, 2, 0, 0, 0, 0, 0, 0, 40],
  shieldBreak: [1, 0.1, 900, 0, 0.05, 0.6, 4, 1, 0, 0, 0, 0, 0.05, 1, 0, 0.1, 0, 0.5, 0.1],
  enemyShot: [1, 0.1, 320, 0.01, 0.08, 0.25, 2, 1, -6, 0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 1200],
  hurt: [1.4, 0.1, 110, 0, 0.05, 0.3, 3, 1.5, -3, 0, 0, 0, 0, 1, 0, 0.1],
  pickup: [0.8, 0, 520, 0, 0.04, 0.2, 1, 1.5, 0, 0, 260, 0.06],
  powerdown: [0.8, 0, 500, 0, 0.05, 0.3, 1, 1, -8],
  jump: [0.4, 0.05, 300, 0, 0.02, 0.08, 0, 1, 12],
  land: [0.9, 0.05, 70, 0, 0.02, 0.12, 4, 1, 0, 0, 0, 0, 0, 2],
  wave: [1, 0, 55, 0.3, 0.8, 0.6, 2, 1, 0, 0, 27.5, 0.4, 0, 0, 0, 0, 0, 0.7, 0, 0.2, 400],
  launch: [1, 0, 40, 0.6, 0.6, 0.6, 2, 1, 0.4, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 600],
};

// ---------- samples manifest ----------
export type SampleSource = { id: string; label: string; blurb?: string; license?: string; files: Partial<Record<LabSound, string>> };

export const DROP: Method = { id: 'drop', label: 'Your file', blurb: 'Drag any audio file onto a row (or choose one) to hear it next to the rest. Not saved.' };

/** Columns: built-in methods, then one per sample set, then the drop slot. */
export const columnsFor = (sources: SampleSource[]): Method[] => [
  ...METHODS,
  ...sources.map((s) => ({ id: `src:${s.id}` as MethodId, label: s.label, blurb: `${s.blurb ?? ''}${s.license ? ` (${s.license})` : ''}` })),
  DROP,
];

const isSample = (m: MethodId) => m === 'drop' || m.startsWith('src:');

// ---------- engine ----------
export type Lab = ReturnType<typeof createLab>;

export function createLab() {
  const ac = new AudioContext();
  const master = ac.createGain();
  master.gain.value = 0.7;
  master.connect(ac.destination);
  // Copy of the game bus, so "game mix" sounds like it does in the arena.
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 8;
  comp.ratio.value = 5;
  comp.attack.value = 0.003;
  comp.release.value = 0.18;
  comp.connect(master);
  const reverb = ac.createConvolver();
  const irLen = Math.floor(ac.sampleRate * 1.4);
  const ir = ac.createBuffer(2, irLen, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2);
  }
  reverb.buffer = ir;
  const wetBus = ac.createGain();
  wetBus.gain.value = 0.5;
  wetBus.connect(reverb).connect(comp);

  const cache = new Map<string, Promise<AudioBuffer | null>>();
  const custom = new Map<string, AudioBuffer>(); // dropped files, keyed by sound
  let zzfxMod: Promise<typeof import('zzfx')> | null = null;
  let sources: SampleSource[] = [];
  let crush = false;

  const renderRecipe = async (r: Recipe, rate: number, bits: number | null) => {
    const oc = new OfflineAudioContext(1, Math.ceil(r.dur * rate), rate);
    r.build(oc, oc.destination);
    const b = await oc.startRendering();
    if (bits) {
      const q = 2 ** (bits - 1);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.round(Math.max(-1, Math.min(1, d[i])) * q) / q;
    }
    return b;
  };

  const renderZzfx = async (p: number[]) => {
    zzfxMod ??= import('zzfx');
    const { ZZFX } = await zzfxMod;
    const samples = ZZFX.buildSamples(...p) as Float32Array | number[];
    const b = ac.createBuffer(1, Math.max(1, samples.length), ZZFX.sampleRate);
    b.getChannelData(0).set(samples);
    return b;
  };

  const loadFile = async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) return null;
    return ac.decodeAudioData(await res.arrayBuffer());
  };

  // Doom's format applied to a real file: resample to 11,025 Hz, 8-bit.
  const crushBuffer = async (b: AudioBuffer) => {
    const rate = 11025;
    const oc = new OfflineAudioContext(1, Math.ceil(b.duration * rate), rate);
    const s = oc.createBufferSource();
    s.buffer = b;
    s.connect(oc.destination);
    s.start();
    const r = await oc.startRendering();
    const d = r.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.round(Math.max(-1, Math.min(1, d[i])) * 128) / 128;
    return r;
  };

  const sampleUrl = (method: MethodId, id: LabSound) =>
    method.startsWith('src:') ? sources.find((s) => `src:${s.id}` === method)?.files[id] : undefined;

  function render(method: MethodId, id: LabSound): Promise<AudioBuffer | null> {
    if (isSample(method)) {
      const raw = (): Promise<AudioBuffer | null> => {
        if (method === 'drop') return Promise.resolve(custom.get(id) ?? null);
        const url = sampleUrl(method, id);
        if (!url) return Promise.resolve(null);
        const key = `${method}:${id}`;
        if (!cache.has(key)) cache.set(key, loadFile(url).catch(() => null));
        return cache.get(key)!;
      };
      if (!crush) return raw();
      const key = `${method}:${id}:crush`;
      if (method === 'drop') return raw().then((b) => (b ? crushBuffer(b) : null));
      if (!cache.has(key)) cache.set(key, raw().then((b) => (b ? crushBuffer(b) : null)).catch(() => null));
      return cache.get(key)!;
    }
    const key = `${method}:${id}`;
    if (!cache.has(key)) {
      let p: Promise<AudioBuffer | null> = Promise.resolve(null);
      if (method === 'v2') {
        const r = v2Recipe(id);
        if (r) p = renderRecipe(r, SR, null);
      } else if (method === 'retro') {
        const r = v2Recipe(id);
        if (r) p = renderRecipe(r, 11025, 8);
      } else if (method === 'v3') {
        const r = V3[id];
        if (r) p = renderRecipe(r, SR, null);
      } else if (method === 'zzfx') {
        const z = ZZFX_PARAMS[id];
        if (z) p = renderZzfx(z);
      }
      cache.set(key, p.catch(() => null));
    }
    return cache.get(key)!;
  }

  function has(method: MethodId, id: LabSound) {
    if (method === 'v2' || method === 'retro') return !!v2Recipe(id);
    if (method === 'v3') return !!V3[id];
    if (method === 'zzfx') return !!ZZFX_PARAMS[id];
    if (method === 'drop') return custom.has(id);
    return !!sampleUrl(method, id);
  }

  const rmsCache = new WeakMap<AudioBuffer, number>();
  const rms = (b: AudioBuffer) => {
    let v = rmsCache.get(b);
    if (v === undefined) {
      const d = b.getChannelData(0);
      let ss = 0;
      for (let i = 0; i < d.length; i++) ss += d[i] * d[i];
      v = Math.sqrt(ss / Math.max(1, d.length));
      rmsCache.set(b, v);
    }
    return v;
  };

  async function play(method: MethodId, id: LabSound, o: { gameMix: boolean; vary: number; at?: number; matchLoudness?: boolean }) {
    if (ac.state === 'suspended') await ac.resume();
    const buf = await render(method, id);
    if (!buf) return 0;
    // Louder always sounds "better" in an A/B. Scale every method to the v2
    // version's loudness so the comparison is about character, not volume.
    let match = 1;
    if (o.matchLoudness !== false && method !== 'v2') {
      const ref = v2Recipe(id) ? await render('v2', id) : null;
      const target = ref ? rms(ref) : 0.15;
      const own = rms(buf);
      if (own > 1e-4) match = Math.min(3, Math.max(0.15, target / own));
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * o.vary;
    const g = ac.createGain();
    const mixId = (id === 'shotgunOldPump' ? 'shotgun' : id) as SoundName;
    const mix = MIX[mixId] ?? {};
    g.gain.value = (mix.gain ?? 0.6) * match;
    src.connect(g);
    if (o.gameMix) {
      g.connect(comp);
      const w = ac.createGain();
      w.gain.value = mix.wet ?? 0.15;
      g.connect(w).connect(wetBus);
    } else g.connect(master);
    src.start(o.at ?? 0);
    return buf.duration;
  }

  return {
    ac,
    play,
    has,
    render,
    setVolume(v: number) {
      master.gain.value = v;
    },
    now: () => ac.currentTime,
    setSources(s: SampleSource[]) {
      sources = s;
    },
    setCrush(v: boolean) {
      crush = v;
    },
    async addFile(id: LabSound, file: File) {
      const b = await ac.decodeAudioData(await file.arrayBuffer());
      custom.set(id, b);
    },
    clearFile(id: LabSound) {
      custom.delete(id);
    },
    hasFile: (id: LabSound) => custom.has(id),
    close() {
      ac.close().catch(() => {});
    },
  };
}
