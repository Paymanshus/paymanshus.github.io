/**
 * Arena music: two tracks in public/arena/music (about 1 MB), fetched only when
 * music is on. "fight" plays during a wave, from the top each time; "calm"
 * plays in the menus and between waves. Both loop for as long as they're needed.
 *
 * How the tracks were made and cut: components/arena/SOUNDS.md.
 */

import type { ArenaAudio } from './audio';

export type Mood = 'fight' | 'calm' | 'off';
type Track = Exclude<Mood, 'off'>;

// The stretch that repeats, in seconds. Each file runs on past `end` with the
// same audio that follows `start`, so the jump is inaudible even when a browser
// adds a little mp3 padding and shifts both points. Multiples of 1/300 s land
// on whole samples at 44.1 and 48 kHz, which keeps ticks out of the drone.
const TRACKS: Record<Track, { start: number; end: number; gain: number }> = {
  fight: { start: 5044 / 300, end: (5044 + 6646) / 300, gain: 0.4 },
  calm: { start: 2889 / 300, end: (2889 + 6777) / 300, gain: 0.55 },
};
const NAMES = Object.keys(TRACKS) as Track[];

export type ArenaMusic = {
  /** Crossfade to a mood. `restart` plays the track from its intro. */
  play: (mood: Mood, opts?: { fade?: number; restart?: boolean }) => void;
  setOn: (on: boolean) => void;
  /** Silence while the tab is in the background. */
  setHidden: (hidden: boolean) => void;
  /** Dip under a big hit. */
  duck: () => void;
};

export function createArenaMusic(bus: ArenaAudio['bus']): ArenaMusic {
  if (!bus) return { play: () => {}, setOn: () => {}, setHidden: () => {}, duck: () => {} };
  const { ac, out } = bus;
  const power = ac.createGain(); // the on/off switch
  power.gain.value = 0;
  const dip = ac.createGain();
  dip.connect(power).connect(out);

  let on = false;
  let hidden = false;
  let mood: Mood = 'off';
  const buffers = new Map<Track, AudioBuffer>();
  const loading = new Set<Track>();
  const live = new Map<Track, { src: AudioBufferSourceNode; gain: GainNode }>();

  const ramp = (p: AudioParam, to: number, seconds: number) => {
    const t = ac.currentTime;
    const from = p.value;
    p.cancelScheduledValues(t);
    p.setValueAtTime(from, t);
    p.linearRampToValueAtTime(to, t + seconds);
  };

  const stop = (name: Track, fade: number) => {
    const v = live.get(name);
    if (!v) return;
    live.delete(name);
    ramp(v.gain.gain, 0, fade);
    v.src.stop(ac.currentTime + fade + 0.05);
  };

  const start = (name: Track, fade: number) => {
    const buffer = buffers.get(name);
    if (!buffer || ac.state === 'closed') return;
    const track = TRACKS[name];
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = track.start;
    src.loopEnd = track.end;
    const gain = ac.createGain();
    gain.gain.value = 0;
    src.connect(gain).connect(dip);
    src.start();
    ramp(gain.gain, track.gain, fade);
    live.set(name, { src, gain });
  };

  // A track that fails to load stays silent; turning music on again retries.
  const load = (name: Track) => {
    if (buffers.has(name) || loading.has(name)) return;
    loading.add(name);
    fetch(`/arena/music/${name}.mp3`)
      .then((r) => {
        if (!r.ok) throw new Error(`${name}.mp3: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((data) => ac.decodeAudioData(data))
      .then((buffer) => {
        buffers.set(name, buffer);
        if (mood === name && !live.has(name)) start(name, 1);
      })
      .catch(() => {})
      .finally(() => loading.delete(name));
  };

  const syncPower = () => ramp(power.gain, on && !hidden ? 1 : 0, 0.15);

  return {
    play(next, { fade = 0.8, restart = false } = {}) {
      if (next === mood && !restart) return;
      mood = next;
      for (const name of NAMES) {
        const v = live.get(name);
        if (name !== next) {
          // Pausing keeps the fight running silently, so resuming picks it up.
          if (next === 'off') stop(name, fade);
          else if (v) ramp(v.gain.gain, 0, fade);
        } else if (v && !restart) ramp(v.gain.gain, TRACKS[name].gain, fade);
        else {
          stop(name, 0.05);
          start(name, fade);
        }
      }
    },
    setOn(v) {
      if (v) NAMES.forEach(load);
      if (v === on) return;
      on = v;
      syncPower();
    },
    setHidden(v) {
      hidden = v;
      syncPower();
    },
    duck() {
      const t = ac.currentTime;
      const from = dip.gain.value;
      dip.gain.cancelScheduledValues(t);
      dip.gain.setValueAtTime(from, t);
      dip.gain.linearRampToValueAtTime(0.4, t + 0.03);
      dip.gain.linearRampToValueAtTime(1, t + 0.7);
    },
  };
}
