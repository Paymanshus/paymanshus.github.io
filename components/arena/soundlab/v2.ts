/**
 * The game's original sound set, kept so the lab can still compare against it.
 * The game itself now plays the v3 "heavy" set from ../audio.ts.
 */

import { noise, shaper, tone, type Recipe, type SoundName } from '../audio';

export const V2_RECIPES: Record<SoundName, Recipe> = {
  blaster: {
    dur: 0.4,
    build: (c, out) => {
      const d = shaper(c, 2.5);
      d.connect(out);
      noise(c, d, { dur: 0.025, peak: 0.7, type: 'highpass', f0: 2500 });
      noise(c, d, { dur: 0.16, peak: 0.8, type: 'bandpass', f0: 2600, f1: 420, q: 1.4 });
      tone(c, d, { dur: 0.09, peak: 0.22, type: 'square', f0: 1300, f1: 170, lp: 2600 });
      tone(c, d, { dur: 0.13, peak: 0.9, f0: 170, f1: 48 });
    },
  },
  shotgun: {
    dur: 1.0,
    build: (c, out) => {
      const d = shaper(c, 4);
      d.connect(out);
      noise(c, d, { dur: 0.03, peak: 1, type: 'highpass', f0: 1200 });
      noise(c, d, { dur: 0.45, peak: 1, f0: 6500, f1: 600 });
      noise(c, d, { dur: 0.35, peak: 0.7, brown: true, f0: 900, f1: 120 });
      tone(c, d, { dur: 0.28, peak: 1.2, f0: 115, f1: 32 });
      // pump: back, then forward. Short, dull clacks of wood-and-steel: wide
      // low-mid noise plus a body thunk, no pitched tone (a tone here reads
      // as a beep, not a mechanism).
      noise(c, out, { t0: 0.46, dur: 0.022, peak: 0.28, type: 'bandpass', f0: 950, q: 1.2 });
      tone(c, out, { t0: 0.46, dur: 0.05, peak: 0.22, f0: 210, f1: 120 });
      noise(c, out, { t0: 0.6, dur: 0.028, peak: 0.34, type: 'bandpass', f0: 750, q: 1.2 });
      tone(c, out, { t0: 0.6, dur: 0.06, peak: 0.28, f0: 170, f1: 95 });
    },
  },
  rocket: {
    dur: 0.9,
    build: (c, out) => {
      const d = shaper(c, 2);
      d.connect(out);
      tone(c, d, { dur: 0.22, peak: 1, f0: 95, f1: 38 });
      noise(c, d, { dur: 0.04, peak: 0.6, type: 'highpass', f0: 1500 });
      noise(c, d, { dur: 0.75, peak: 0.55, type: 'bandpass', f0: 380, f1: 2400, q: 1.1, attack: 0.04 });
    },
  },
  explosion: {
    dur: 2.0,
    build: (c, out) => {
      const d = shaper(c, 5);
      d.connect(out);
      noise(c, d, { dur: 0.03, peak: 1, type: 'highpass', f0: 900 });
      noise(c, d, { dur: 1.3, peak: 1, f0: 3200, f1: 110 });
      noise(c, d, { dur: 1.6, peak: 0.9, brown: true, f0: 600, f1: 60 });
      tone(c, d, { dur: 0.9, peak: 1.4, f0: 72, f1: 24 });
      // crackle: sparse debris ticks thinning out
      for (let i = 0; i < 40; i++) {
        const t = Math.pow(Math.random(), 1.8) * 1.2 + 0.05;
        noise(c, out, { t0: t, dur: 0.012, peak: 0.25 * (1 - t / 1.3), type: 'bandpass', f0: 1500 + Math.random() * 3500, q: 3 });
      }
    },
  },
  rail: {
    dur: 1.3,
    build: (c, out) => {
      const d = shaper(c, 2);
      d.connect(out);
      noise(c, d, { dur: 0.05, peak: 0.8, type: 'bandpass', f0: 4200, q: 1.5 });
      tone(c, d, { dur: 0.3, peak: 0.45, type: 'sawtooth', f0: 2600, f1: 85, lp: 5000 });
      tone(c, d, { dur: 0.22, peak: 0.9, f0: 85, f1: 38 });
      // inharmonic ring, like a struck rod
      tone(c, out, { dur: 1.1, peak: 0.09, f0: 3170 });
      tone(c, out, { dur: 0.8, peak: 0.07, f0: 4410 });
      tone(c, out, { dur: 0.6, peak: 0.05, f0: 5890 });
    },
  },
  hit: {
    dur: 0.08,
    build: (c, out) => {
      noise(c, out, { dur: 0.018, peak: 0.6, type: 'highpass', f0: 3000 });
      tone(c, out, { dur: 0.04, peak: 0.18, type: 'triangle', f0: 1900 });
    },
  },
  crit: {
    dur: 0.4,
    build: (c, out) => {
      noise(c, out, { dur: 0.02, peak: 0.7, type: 'highpass', f0: 3000 });
      tone(c, out, { dur: 0.3, peak: 0.2, f0: 2350 });
      tone(c, out, { dur: 0.25, peak: 0.14, f0: 3520 });
    },
  },
  kill: {
    dur: 0.8,
    build: (c, out) => {
      const d = shaper(c, 6);
      d.connect(out);
      noise(c, d, { dur: 0.45, peak: 0.8, f0: 2200, f1: 180 });
      tone(c, d, { dur: 0.4, peak: 0.35, type: 'square', f0: 240, f1: 38, lp: 1400 });
      tone(c, d, { dur: 0.3, peak: 0.8, f0: 110, f1: 35 });
    },
  },
  shieldHit: {
    dur: 0.3,
    build: (c, out) => {
      noise(c, out, { dur: 0.02, peak: 0.4, type: 'highpass', f0: 4000 });
      tone(c, out, { dur: 0.22, peak: 0.16, f0: 523 });
      tone(c, out, { dur: 0.18, peak: 0.12, f0: 1307 });
      tone(c, out, { dur: 0.12, peak: 0.08, f0: 2741 });
    },
  },
  shieldBreak: {
    dur: 0.9,
    build: (c, out) => {
      noise(c, out, { dur: 0.5, peak: 0.6, type: 'highpass', f0: 5000, f1: 1500 });
      for (let i = 0; i < 18; i++) {
        tone(c, out, { t0: Math.random() * 0.25, dur: 0.15 + Math.random() * 0.3, peak: 0.07, f0: 1800 + Math.random() * 4500 });
      }
      tone(c, out, { dur: 0.25, peak: 0.5, f0: 140, f1: 50 });
    },
  },
  enemyShot: {
    dur: 0.45,
    build: (c, out) => {
      tone(c, out, { dur: 0.25, peak: 0.3, type: 'sawtooth', f0: 520, f1: 210, lp: 1600 });
      noise(c, out, { dur: 0.2, peak: 0.3, type: 'bandpass', f0: 900, f1: 400, q: 2 });
    },
  },
  hurt: {
    dur: 0.45,
    build: (c, out) => {
      const d = shaper(c, 3);
      d.connect(out);
      noise(c, d, { dur: 0.25, peak: 0.8, brown: true, f0: 450, f1: 150 });
      tone(c, d, { dur: 0.3, peak: 1, f0: 115, f1: 52 });
    },
  },
  pickup: {
    dur: 0.7,
    build: (c, out) => {
      [392, 587, 784].forEach((f, i) => {
        tone(c, out, { t0: i * 0.07, dur: 0.25, peak: 0.12, type: 'triangle', f0: f });
        tone(c, out, { t0: i * 0.07, dur: 0.2, peak: 0.05, type: 'square', f0: f * 2, lp: 3000 });
      });
      noise(c, out, { dur: 0.3, peak: 0.15, type: 'bandpass', f0: 800, f1: 4000, q: 2, attack: 0.05 });
    },
  },
  powerdown: {
    dur: 0.6,
    build: (c, out) => {
      [784, 587, 392].forEach((f, i) => tone(c, out, { t0: i * 0.08, dur: 0.22, peak: 0.1, type: 'triangle', f0: f }));
    },
  },
  jump: {
    dur: 0.15,
    build: (c, out) => noise(c, out, { dur: 0.1, peak: 0.12, type: 'bandpass', f0: 700, f1: 1500, q: 1.5 }),
  },
  land: {
    dur: 0.2,
    build: (c, out) => {
      noise(c, out, { dur: 0.1, peak: 0.4, brown: true, f0: 350 });
      tone(c, out, { dur: 0.12, peak: 0.5, f0: 75, f1: 40 });
    },
  },
  wave: {
    dur: 1.8,
    build: (c, out) => {
      tone(c, out, { dur: 1.6, peak: 0.25, type: 'sawtooth', f0: 55, lp: 380, attack: 0.25 });
      tone(c, out, { dur: 1.6, peak: 0.18, type: 'sawtooth', f0: 82.4, lp: 380, attack: 0.25 });
      noise(c, out, { dur: 0.04, peak: 0.6, type: 'bandpass', f0: 1200, q: 3 });
      tone(c, out, { dur: 1.2, peak: 0.08, f0: 1760 });
    },
  },
  launch: {
    dur: 2.0,
    build: (c, out) => {
      tone(c, out, { dur: 1.7, peak: 0.35, type: 'sawtooth', f0: 38, f1: 110, lp: 500, attack: 0.5 });
      noise(c, out, { dur: 1.7, peak: 0.25, brown: true, f0: 200, f1: 1800, attack: 0.6 });
      tone(c, out, { t0: 1.55, dur: 0.4, peak: 1, f0: 90, f1: 30 });
    },
  },
};

export const V2_MIX: Partial<Record<SoundName, { gain?: number; wet?: number }>> = {
  blaster: { gain: 0.55, wet: 0.18 },
  shotgun: { gain: 0.8, wet: 0.25 },
  rocket: { gain: 0.6, wet: 0.2 },
  explosion: { gain: 0.9, wet: 0.35 },
  rail: { gain: 0.65, wet: 0.35 },
  hit: { gain: 0.5, wet: 0 },
  crit: { gain: 0.55, wet: 0.1 },
  kill: { gain: 0.6, wet: 0.25 },
  pickup: { gain: 0.7, wet: 0.3 },
  wave: { gain: 0.8, wet: 0.4 },
  launch: { gain: 0.8, wet: 0.3 },
};
