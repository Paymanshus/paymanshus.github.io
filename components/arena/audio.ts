/**
 * Arena sound. One small mp3 per effect in public/arena/sfx (about 280 KB for
 * the set), picked by the owner in a listening test. The clips are fetched as
 * soon as this module loads, which is when a visitor shows intent to launch,
 * and decoded when the arena opens. They play through a shared bus: a
 * convolution reverb send and a compressor, so layered shots punch instead of
 * clipping. Playback is just a buffer source, so a busy firefight costs almost
 * nothing.
 *
 * Where each clip came from: components/arena/SOUNDS.md.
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

// Per-sound mix level and how much goes to the reverb. The clips are all peak
// normalised, so the gains carry the whole balance: a jump is meant to be
// barely there, a shotgun or an explosion is meant to fill the room.
const MIX: Record<SoundName, { gain: number; wet: number }> = {
  blaster: { gain: 0.916, wet: 0.18 },
  shotgun: { gain: 2.005, wet: 0.25 },
  rocket: { gain: 0.662, wet: 0.2 },
  explosion: { gain: 2.885, wet: 0.35 },
  rail: { gain: 0.725, wet: 0.35 },
  hit: { gain: 0.144, wet: 0 },
  crit: { gain: 0.415, wet: 0.1 },
  kill: { gain: 1.53, wet: 0.25 },
  shieldHit: { gain: 0.165, wet: 0.15 },
  shieldBreak: { gain: 0.999, wet: 0.15 },
  enemyShot: { gain: 0.101, wet: 0.15 },
  hurt: { gain: 1.334, wet: 0.15 },
  pickup: { gain: 0.1, wet: 0.3 },
  powerdown: { gain: 0.067, wet: 0.15 },
  jump: { gain: 0.015, wet: 0.15 },
  land: { gain: 0.202, wet: 0.15 },
  wave: { gain: 0.283, wet: 0.4 },
  launch: { gain: 0.711, wet: 0.3 },
  slowmo: { gain: 0.376, wet: 0.3 },
  medal: { gain: 0.1, wet: 0.1 },
};

const NAMES = Object.keys(MIX) as SoundName[];

// The raw files, kept for the next launch. A failed download is dropped so the
// next launch tries again.
const files = new Map<SoundName, Promise<ArrayBuffer>>();
function file(name: SoundName) {
  let f = files.get(name);
  if (!f) {
    f = fetch(`/arena/sfx/${name}.mp3`).then((r) => {
      if (!r.ok) throw new Error(`${name}.mp3: ${r.status}`);
      return r.arrayBuffer();
    });
    files.set(name, f);
    f.catch(() => files.delete(name));
  }
  return f;
}
if (typeof window !== 'undefined') NAMES.forEach(file);

/**
 * Seconds of padding some browsers leave in front of a decoded mp3. Skipping it
 * keeps a gunshot on the trigger pull. A longer quiet start is part of the clip.
 */
function padding(b: AudioBuffer) {
  const d = b.getChannelData(0);
  const max = Math.min(d.length, Math.floor(b.sampleRate * 0.06));
  for (let i = 0; i < max; i++) if (Math.abs(d[i]) > 0.005) return i / b.sampleRate;
  return 0;
}

type PlayOptions = { pan?: number; gain?: number; rate?: number; vary?: number };

export type ArenaAudio = {
  play: (name: SoundName, opts?: PlayOptions) => void;
  setOn: (on: boolean) => void;
  setVolume: (v: number) => void;
  resume: () => void;
  close: () => void;
  /** Where music joins in: after the effects' compressor, under the same volume. */
  bus: { ac: AudioContext; out: AudioNode } | null;
};

export function createArenaAudio(): ArenaAudio {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) {
    return { play: () => {}, setOn: () => {}, setVolume: () => {}, resume: () => {}, close: () => {}, bus: null };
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

  const clips = new Map<SoundName, { buffer: AudioBuffer; start: number }>();
  let isOn = true;
  // Sounds asked for before they were ready (the launch itself). They come in
  // partway through, so the launch still lands its hit with the dive.
  const early = new Map<SoundName, number>();

  // A clip that fails to load or decode stays silent.
  NAMES.forEach((name) => {
    file(name)
      .then((data) => ac.decodeAudioData(data.slice(0)))
      .then((buffer) => {
        clips.set(name, { buffer, start: padding(buffer) });
        const asked = early.get(name);
        early.delete(name);
        if (asked !== undefined) start(name, {}, (performance.now() - asked) / 1000);
      })
      .catch(() => {});
  });

  function start(name: SoundName, opts: PlayOptions, late = 0) {
    const clip = clips.get(name);
    if (!clip || !isOn || ac.state === 'closed' || late >= clip.buffer.duration) return;
    const src = ac.createBufferSource();
    src.buffer = clip.buffer;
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
    src.start(0, clip.start + late);
  }

  const api: ArenaAudio = {
    play(name, opts = {}) {
      if (!isOn || ac.state === 'closed') return;
      if (clips.has(name)) start(name, opts);
      else early.set(name, performance.now());
    },
    setOn(on) {
      isOn = on;
    },
    setVolume(v) {
      // 0.8 on the slider = the 0.7 master the mix was balanced at.
      master.gain.value = Math.max(0, Math.min(1, v)) * 0.875;
    },
    resume() {
      if (ac.state === 'suspended') ac.resume().catch(() => {});
    },
    close() {
      ac.close().catch(() => {});
    },
    bus: { ac, out: master },
  };
  return api;
}
