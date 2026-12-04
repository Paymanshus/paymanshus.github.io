/**
 * Arena content as plain data: the map, weapons, enemies and waves. Balance
 * lives here; the simulation in Arena.ts only interprets it.
 */

export const ARENA_HALF = 38;

// ---------- map ----------
// kind 'pillar': tall, solid, not climbable. 'block': you can stand on it.
export type BoxDef = { x: number; z: number; w: number; d: number; h: number; kind: 'pillar' | 'block' };

const P = (x: number, z: number, w: number, d: number, h: number): BoxDef => ({ x, z, w, d, h, kind: 'pillar' });
const B = (x: number, z: number, w: number, d: number, h: number): BoxDef => ({ x, z, w, d, h, kind: 'block' });

export const MAP: BoxDef[] = [
  // tall pillars, the old landmarks
  P(-12, -8, 3, 3, 7), P(12, -8, 3, 3, 7),
  P(-25, -2, 2, 2, 9), P(25, -2, 2, 2, 9),
  P(-7, -34, 2, 2, 11), P(7, -34, 2, 2, 11),
  P(-27, -27, 4, 4, 6), P(27, -27, 4, 4, 6),

  // the dais: two half-height steps up to a raised deck (rocket launcher)
  B(0, -15.75, 4, 1.5, 0.5), B(0, -17.25, 4, 1.5, 1.0), B(0, -20.75, 9, 5.5, 1.5),

  // the tower: hop from crate to crate up to the rail gun
  B(-20.5, 25, 2, 2, 1.2), B(-23.5, 20.5, 2, 2, 2.2), B(-27, 25, 5, 5, 3.0),

  // the east bunker: low cover you vault, not walk, over
  B(21, 4, 4, 1, 0.9), B(21, 10, 4, 1, 0.9), B(18.5, 7, 1, 5, 0.9),

  // crates
  B(8, 14, 2, 2, 1.2), B(-9, 15, 2, 2, 1.2), B(18, -16, 2.5, 2.5, 1.2), B(-18, -14, 2.5, 2.5, 1.2),
  B(-6, 4, 1.6, 1.6, 0.8), B(30, 18, 3, 3, 1.4), B(-31, 6, 3, 3, 1.4),

  // south wall: a long low line to jump over
  B(0, 30, 14, 1, 1.0),
];

// ---------- pickups ----------
export type PickupKind = 'shotgun' | 'rocket' | 'rail' | 'shield' | 'health';
export type PadDef = { kind: PickupKind; x: number; z: number; respawn: number };

export const PADS: PadDef[] = [
  { kind: 'shotgun', x: 21, z: 7, respawn: 18 },
  { kind: 'rocket', x: 0, z: -21.5, respawn: 22 },
  { kind: 'rail', x: -27, z: 25, respawn: 22 },
  { kind: 'shield', x: 30, z: 18, respawn: 28 },
  { kind: 'shield', x: -18, z: -14, respawn: 28 },
  { kind: 'health', x: -31, z: 6, respawn: 20 },
  { kind: 'health', x: 14, z: 24, respawn: 20 },
  { kind: 'health', x: 18, z: -16, respawn: 20 },
];

// ---------- weapons ----------
// Weapons other than the blaster are powers: grab one and it's yours for
// `duration` seconds, then you're back on the blaster. No inventory.
export type WeaponId = 'blaster' | 'shotgun' | 'rocket' | 'rail';
export type WeaponDef = {
  id: WeaponId;
  label: string;
  cooldown: number;
  damage: number;
  pellets: number;
  spread: number;
  kind: 'hitscan' | 'rocket' | 'rail';
  kick: number;
  duration: number;
  sound: 'blaster' | 'shotgun' | 'rocket' | 'rail';
};

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  blaster: { id: 'blaster', label: 'Blaster', cooldown: 0.15, damage: 1, pellets: 1, spread: 0.004, kind: 'hitscan', kick: 0.5, duration: Infinity, sound: 'blaster' },
  shotgun: { id: 'shotgun', label: 'Scattergun', cooldown: 0.8, damage: 0.75, pellets: 10, spread: 0.075, kind: 'hitscan', kick: 1.6, duration: 25, sound: 'shotgun' },
  rocket: { id: 'rocket', label: 'Launcher', cooldown: 0.85, damage: 7, pellets: 1, spread: 0, kind: 'rocket', kick: 1.3, duration: 25, sound: 'rocket' },
  rail: { id: 'rail', label: 'Rail', cooldown: 1.0, damage: 6, pellets: 1, spread: 0, kind: 'rail', kick: 1.2, duration: 25, sound: 'rail' },
};

export const ROCKET = { speed: 32, radius: 4.8, selfDamage: 10, selfKnock: 15 };

// ---------- enemies ----------
// Hierarchy reads through geometry: more faces, bigger body, more threat.
export type EnemyId = 'swarmer' | 'drone' | 'sentinel' | 'brute';
export type EnemyDef = {
  id: EnemyId;
  shape: 'tetra' | 'icosa' | 'octa' | 'dodeca';
  r: number;
  hp: number;
  speed: number;
  hover: number;
  contact: number;
  score: number;
  ranged?: { every: number; damage: number; speed: number; spread: number; count: number; keep: number };
  shield?: number;
  coreY: number;
};

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  swarmer: { id: 'swarmer', shape: 'tetra', r: 0.42, hp: 1, speed: 7.5, hover: 0.7, contact: 8, score: 50, coreY: 0 },
  drone: { id: 'drone', shape: 'icosa', r: 0.62, hp: 2, speed: 4.4, hover: 1.4, contact: 15, score: 100, coreY: 0 },
  sentinel: {
    id: 'sentinel', shape: 'octa', r: 0.85, hp: 3, speed: 2.8, hover: 2.6, contact: 10, score: 150, coreY: 0,
    ranged: { every: 2.3, damage: 10, speed: 14, spread: 0, count: 1, keep: 13 },
  },
  brute: {
    id: 'brute', shape: 'dodeca', r: 1.3, hp: 12, speed: 2.0, hover: 1.3, contact: 25, score: 400, coreY: 1.05, shield: 6,
    ranged: { every: 3.2, damage: 8, speed: 12, spread: 0.12, count: 3, keep: 0 },
  },
};

export const ENEMY_SHIELD = 3;

/** What a wave spawns, in order. */
export function waveSpawns(n: number): { id: EnemyId; shielded: boolean }[] {
  const out: { id: EnemyId; shielded: boolean }[] = [];
  const shieldChance = Math.min(0.45, Math.max(0, (n - 2) * 0.1));
  const add = (id: EnemyId, count: number) => {
    for (let i = 0; i < count; i++) out.push({ id, shielded: id !== 'swarmer' && Math.random() < shieldChance });
  };
  add('drone', 3 + n);
  if (n >= 2) add('sentinel', Math.floor(n / 2) + 1);
  if (n >= 2) for (let i = 0; i < Math.floor((n + 1) / 3); i++) add('swarmer', 4);
  if (n >= 3 && n % 3 === 0) add('brute', n / 3);
  if (n >= 5 && n % 3 !== 0) add('brute', 1);
  // interleave so threats don't arrive grouped by type
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
