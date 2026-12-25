/**
 * Player settings, kept in localStorage so they survive reloads. The sliders
 * are multipliers around the tuned defaults, so 1 always means "as designed".
 */

export type ArenaSettings = {
  /** Mouse look speed. Trackpads usually want this higher. */
  sens: number;
  /** Arrow-key turn speed. */
  turn: number;
  /** Master volume, 0..1. */
  volume: number;
  /** Switches: the soundtrack, and everything else. */
  music: boolean;
  sounds: boolean;
};

export type SliderKey = 'sens' | 'turn' | 'volume';
export type SwitchKey = 'music' | 'sounds';

export const SETTING_RANGES: Record<SliderKey, { min: number; max: number; step: number }> = {
  sens: { min: 0.2, max: 4, step: 0.05 },
  turn: { min: 0.4, max: 2.5, step: 0.05 },
  volume: { min: 0, max: 1, step: 0.05 },
};

const KEY = 'grid-arena-settings';
const DEFAULTS: ArenaSettings = { sens: 1, turn: 1, volume: 0.8, music: true, sounds: true };

export function loadSettings(): ArenaSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ArenaSettings>;
    const out = { ...DEFAULTS };
    for (const k of Object.keys(SETTING_RANGES) as SliderKey[]) {
      const v = Number(raw[k]);
      if (Number.isFinite(v)) out[k] = Math.min(SETTING_RANGES[k].max, Math.max(SETTING_RANGES[k].min, v));
    }
    for (const k of ['music', 'sounds'] as SwitchKey[]) if (typeof raw[k] === 'boolean') out[k] = raw[k];
    return out;
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: ArenaSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage can be blocked */
  }
}
