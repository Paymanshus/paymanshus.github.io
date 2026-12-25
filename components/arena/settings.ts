/**
 * Player settings, kept in localStorage so they survive reloads. All values
 * are multipliers around the tuned defaults, so 1 always means "as designed".
 */

export type ArenaSettings = {
  /** Mouse look speed. Trackpads usually want this higher. */
  sens: number;
  /** Arrow-key turn speed. */
  turn: number;
  /** Master volume, 0..1. */
  volume: number;
};

export const SETTING_RANGES: Record<keyof ArenaSettings, { min: number; max: number; step: number }> = {
  sens: { min: 0.2, max: 4, step: 0.05 },
  turn: { min: 0.4, max: 2.5, step: 0.05 },
  volume: { min: 0, max: 1, step: 0.05 },
};

const KEY = 'grid-arena-settings';
const DEFAULTS: ArenaSettings = { sens: 1, turn: 1, volume: 0.8 };

export function loadSettings(): ArenaSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ArenaSettings>;
    const out = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS) as (keyof ArenaSettings)[]) {
      const v = Number(raw[k]);
      if (Number.isFinite(v)) out[k] = Math.min(SETTING_RANGES[k].max, Math.max(SETTING_RANGES[k].min, v));
    }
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
