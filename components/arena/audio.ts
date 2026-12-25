/**
 * Arena sound. Every effect is synthesised once, offline, into an AudioBuffer
 * when the arena loads (a few hundred ms of CPU, zero downloads), then played
 * back through a shared bus: a convolution reverb send and a compressor, so
 * layered shots punch instead of clipping. Playback is just a buffer source,
 * so a busy firefight costs almost nothing.
 *
 * Recipes are layered the way real weapon sounds are: a broadband transient
 * (the crack), a filtered noise body (the blast), a pitched-down sine (the
 * low-end thump) and, for some, a mechanical tail. Saturation glues them.
 */

export type SoundName =
  | 'blaster'
  | 'shotgun'
  | 'rocket'
  | 'explosion'
  | 'rail'
  | 'hit'
  | 'crit'
  | 'kill'
  | 'shieldHit'
  | 'shieldBreak'
  | 'enemyShot'
  | 'hurt'
  | 'pickup'
  | 'powerdown'
  | 'jump'
  | 'land'
  | 'wave'
  | 'launch'
  | 'slowmo'
  | 'medal';

const SR = 44100;

type Recipe = { dur: number; build: (c: OfflineAudioContext, out: AudioNode) => void };

function noiseBuffer(c: BaseAudioContext, seconds: number, brown = false) {
  const b = c.createBuffer(1, Math.ceil(seconds * c.sampleRate), c.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else d[i] = w;
  }
  return b;
}

function shaper(c: BaseAudioContext, drive: number) {
  const ws = c.createWaveShaper();
  const n = 2048;
  const curve = new Float32Array(n);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  ws.curve = curve;
  ws.oversample = '2x';
  return ws;
}

/** Envelope: instant attack (or `attack`), exponential decay to silence by `t0 + decay`. */
function env(c: BaseAudioContext, peak: number, t0: number, decay: number, attack = 0.002) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, 0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  return g;
}

function noise(
  c: OfflineAudioContext,
  out: AudioNode,
  o: { t0?: number; dur: number; peak: number; type?: BiquadFilterType; f0: number; f1?: number; q?: number; brown?: boolean; attack?: number },
) {
  const t0 = o.t0 ?? 0;
  const s = c.createBufferSource();
  s.buffer = noiseBuffer(c, o.dur + 0.05, o.brown);
  const f = c.createBiquadFilter();
  f.type = o.type ?? 'lowpass';
  f.Q.value = o.q ?? 0.7;
  f.frequency.setValueAtTime(o.f0, t0);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t0 + o.dur);
  const g = env(c, o.peak, t0, o.dur, o.attack);
  s.connect(f).connect(g).connect(out);
  s.start(t0);
  s.stop(t0 + o.dur + 0.05);
}

function tone(
  c: OfflineAudioContext,
  out: AudioNode,
  o: { t0?: number; dur: number; peak: number; type?: OscillatorType; f0: number; f1?: number; lp?: number; attack?: number },
) {
  const t0 = o.t0 ?? 0;
  const osc = c.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f0, t0);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t0 + o.dur);
  const g = env(c, o.peak, t0, o.dur, o.attack);
  let node: AudioNode = osc;
  if (o.lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.lp;
    node = osc.connect(f);
  }
  node.connect(g).connect(out);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.05);
}

// The "Heavy" set from the sound lab: low, dirty, short on treble. A stand-in
// until the owner's listening test settles each sound.
const RECIPES: Record<SoundName, Recipe> = {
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
  launch: {
    dur: 2.4,
    build: (c, out) => {
      const d = shaper(c, 3);
      d.connect(out);
      tone(c, out, { dur: 1.7, peak: 0.3, type: 'sawtooth', f0: 30, f1: 82, lp: 320, attack: 0.6 });
      noise(c, out, { dur: 1.6, peak: 0.45, brown: true, f0: 150, f1: 1100, attack: 0.9 });
      // the floor arrives
      noise(c, d, { t0: 1.55, dur: 0.03, peak: 0.6, f0: 1800 });
      noise(c, d, { t0: 1.55, dur: 0.5, peak: 0.7, brown: true, f0: 500, f1: 70 });
      tone(c, d, { t0: 1.55, dur: 0.6, peak: 1.2, f0: 75, f1: 24 });
    },
  },
  // time drags: a falling whoosh under the last kill of a wave
  slowmo: {
    dur: 1.5,
    build: (c, out) => {
      noise(c, out, { dur: 1.2, peak: 0.7, brown: true, type: 'bandpass', f0: 1400, f1: 90, q: 0.8, attack: 0.05 });
      tone(c, out, { dur: 1.2, peak: 0.55, f0: 150, f1: 32, attack: 0.03 });
      tone(c, out, { dur: 1.0, peak: 0.12, type: 'sawtooth', f0: 220, f1: 48, lp: 500, attack: 0.05 });
    },
  },
  medal: {
    dur: 0.35,
    build: (c, out) => {
      noise(c, out, { dur: 0.02, peak: 0.5, type: 'bandpass', f0: 3200, q: 2 });
      tone(c, out, { dur: 0.25, peak: 0.12, type: 'triangle', f0: 1180 });
      tone(c, out, { dur: 0.18, peak: 0.07, f0: 1770 });
    },
  },
};

// Per-sound mix level and how much goes to the reverb. Gains even out how loud
// each recipe renders, so the balance between sounds holds.
const MIX: Record<SoundName, { gain: number; wet: number }> = {
  blaster: { gain: 0.53, wet: 0.18 },
  shotgun: { gain: 0.72, wet: 0.25 },
  rocket: { gain: 0.47, wet: 0.2 },
  explosion: { gain: 0.98, wet: 0.35 },
  rail: { gain: 0.57, wet: 0.35 },
  hit: { gain: 0.54, wet: 0 },
  crit: { gain: 1.15, wet: 0.1 },
  kill: { gain: 0.52, wet: 0.25 },
  shieldHit: { gain: 0.86, wet: 0.15 },
  shieldBreak: { gain: 0.6, wet: 0.15 },
  enemyShot: { gain: 0.65, wet: 0.15 },
  hurt: { gain: 0.54, wet: 0.15 },
  pickup: { gain: 1.08, wet: 0.3 },
  powerdown: { gain: 0.49, wet: 0.15 },
  jump: { gain: 0.85, wet: 0.15 },
  land: { gain: 0.43, wet: 0.15 },
  wave: { gain: 0.38, wet: 0.4 },
  launch: { gain: 0.38, wet: 0.3 },
  slowmo: { gain: 0.6, wet: 0.35 },
  medal: { gain: 0.7, wet: 0.25 },
};

export type ArenaAudio = {
  play: (name: SoundName, opts?: { pan?: number; gain?: number; rate?: number; vary?: number }) => void;
  setMuted: (m: boolean) => void;
  setVolume: (v: number) => void;
  muted: () => boolean;
  resume: () => void;
  close: () => void;
};

export function createArenaAudio(): ArenaAudio {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) {
    return { play: () => {}, setMuted: () => {}, setVolume: () => {}, muted: () => true, resume: () => {}, close: () => {} };
  }
  const ac = new Ctx();
  const master = ac.createGain();
  master.gain.value = 0.7;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 8;
  comp.ratio.value = 5;
  comp.attack.value = 0.003;
  comp.release.value = 0.18;
  comp.connect(master).connect(ac.destination);

  // A small concrete room: decaying stereo noise as the impulse response.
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

  const buffers = new Map<SoundName, AudioBuffer>();
  let isMuted = false;
  // Sounds asked for before they were rendered (the launch itself) play late
  // rather than never.
  const early = new Map<SoundName, number>();

  // Render every recipe offline. Failures leave that sound silent.
  (Object.keys(RECIPES) as SoundName[]).forEach((name) => {
    const r = RECIPES[name];
    try {
      const oc = new OfflineAudioContext(1, Math.ceil(r.dur * SR), SR);
      r.build(oc, oc.destination);
      oc.startRendering().then((b) => {
        buffers.set(name, b);
        const asked = early.get(name);
        early.delete(name);
        if (asked !== undefined && performance.now() - asked < 800) api.play(name);
      }).catch(() => {});
    } catch {
      /* leave silent */
    }
  });

  const api: ArenaAudio = {
    play(name, opts = {}) {
      if (isMuted || ac.state === 'closed') return;
      const buf = buffers.get(name);
      if (!buf) {
        early.set(name, performance.now());
        return;
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      const vary = opts.vary ?? 0;
      src.playbackRate.value = (opts.rate ?? 1) * (1 + (Math.random() * 2 - 1) * vary);
      const g = ac.createGain();
      const mix = MIX[name];
      g.gain.value = mix.gain * (opts.gain ?? 1);
      let node: AudioNode = src.connect(g);
      if (opts.pan && ac.createStereoPanner) {
        const p = ac.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, opts.pan));
        node = node.connect(p);
      }
      node.connect(comp);
      const wet = mix.wet;
      if (wet > 0) {
        const w = ac.createGain();
        w.gain.value = wet;
        node.connect(w).connect(wetBus);
      }
      src.start();
    },
    setMuted(m) {
      isMuted = m;
    },
    setVolume(v) {
      // 0.8 on the slider = the 0.7 master the mix was balanced at.
      master.gain.value = Math.max(0, Math.min(1, v)) * 0.875;
    },
    muted: () => isMuted,
    resume() {
      if (ac.state === 'suspended') ac.resume().catch(() => {});
    },
    close() {
      ac.close().catch(() => {});
    },
  };
  return api;
}
