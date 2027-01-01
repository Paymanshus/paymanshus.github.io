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

// Respawn is seconds from pickup. Guns take longer than they last (25s), so a
// pad can't keep one topped up; the pad's ring fills while you wait.
export const PADS: PadDef[] = [
  { kind: 'shotgun', x: 21, z: 7, respawn: 45 },
  { kind: 'rocket', x: 0, z: -21.5, respawn: 45 },
  { kind: 'rail', x: -27, z: 25, respawn: 45 },
  { kind: 'shield', x: 30, z: 18, respawn: 40 },
  { kind: 'shield', x: -18, z: -14, respawn: 40 },
  { kind: 'health', x: -31, z: 6, respawn: 30 },
  { kind: 'health', x: 14, z: 24, respawn: 30 },
  { kind: 'health', x: 18, z: -16, respawn: 30 },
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

// ---------- power drops ----------
// Enemies sometimes drop a power; a chain milestone always does. Powers stack
// and run on their own timers, separate from the weapon you hold.
export type PowerId = 'triple' | 'invuln' | 'haste' | 'leech' | 'ghost';
export type PowerDef = { id: PowerId; label: string; duration: number; weight: number; blurb: string };

export const POWERS: Record<PowerId, PowerDef> = {
  triple: { id: 'triple', label: 'Triple damage', duration: 12, weight: 3, blurb: 'Every shot hits three times as hard' },
  invuln: { id: 'invuln', label: 'Invulnerable', duration: 8, weight: 2, blurb: 'Nothing hurts. Your chain is safe' },
  haste: { id: 'haste', label: 'Haste', duration: 18, weight: 3, blurb: 'Faster feet, faster trigger' },
  leech: { id: 'leech', label: 'Leech', duration: 15, weight: 2, blurb: 'Every kill heals you' },
  ghost: { id: 'ghost', label: 'Ghost', duration: 12, weight: 2, blurb: 'Walk through enemies. Shots still hurt' },
};
export const POWER_DROP_LIFE = 14;
export const MAX_DROPS = 3;

// ---------- chain ----------
// Kills in a row without taking a hit. The chain sets the score multiplier,
// so getting hit costs you; every CHAIN_DROP kills it pays out a power.
export const CHAIN_TIERS = [
  { at: 0, mult: 1 },
  { at: 5, mult: 1.5 },
  { at: 10, mult: 2 },
  { at: 20, mult: 3 },
  { at: 35, mult: 4 },
  { at: 60, mult: 5 },
];
export const CHAIN_DROP = 10;

// ---------- enemies ----------
// Hierarchy reads through geometry: more faces, bigger body, more threat.
export type EnemyId = 'swarmer' | 'drone' | 'sentinel' | 'brute' | 'boss';
export type EnemyDef = {
  id: EnemyId;
  label: string;
  shape: 'tetra' | 'icosa' | 'octa' | 'dodeca' | 'boss';
  r: number;
  hp: number;
  speed: number;
  hover: number;
  contact: number;
  score: number;
  /** Chance to drop a power on death. */
  drop: number;
  /** Heavy enemies shove you on contact instead of dying on it. */
  heavy?: boolean;
  ranged?: { every: number; damage: number; speed: number; spread: number; count: number; keep: number };
  shield?: number;
  coreY: number;
  /** Has an exposed core that takes double damage. */
  core?: boolean;
};

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  swarmer: {
    id: 'swarmer', label: 'Swarmer',
    shape: 'tetra', r: 0.42, hp: 1, speed: 7.5, hover: 0.7, contact: 8, score: 50, drop: 0.03, coreY: 0,
  },
  drone: {
    id: 'drone', label: 'Drone',
    shape: 'icosa', r: 0.62, hp: 2, speed: 4.4, hover: 1.4, contact: 15, score: 100, drop: 0.06, coreY: 0,
  },
  sentinel: {
    id: 'sentinel', label: 'Sentinel',
    shape: 'octa', r: 0.85, hp: 3, speed: 2.8, hover: 2.6, contact: 10, score: 200, drop: 0.1, coreY: 0,
    ranged: { every: 2.3, damage: 10, speed: 14, spread: 0, count: 1, keep: 13 },
  },
  brute: {
    id: 'brute', label: 'Brute',
    shape: 'dodeca', r: 1.3, hp: 12, speed: 2.0, hover: 1.3, contact: 25, score: 600, drop: 0.4, heavy: true, coreY: 1.05, core: true, shield: 6,
    ranged: { every: 3.2, damage: 8, speed: 12, spread: 0.12, count: 3, keep: 0 },
  },
  boss: {
    id: 'boss', label: 'Overseer',
    shape: 'boss', r: 2.4, hp: 140, speed: 1.5, hover: 4.2, contact: 30, score: 5000, drop: 1, heavy: true, coreY: -2.25, core: true, shield: 15,
    ranged: { every: 2.2, damage: 9, speed: 15, spread: 0.1, count: 3, keep: 17 },
  },
};

export const ENEMY_SHIELD = 3;
/** A kill is worth this much more if the enemy spawned with an extra shield. */
export const SHIELDED_SCORE = 1.5;
// ringAim: height above your feet a ring arrives at. Low enough that a jump
// (apex 1.4) clears it, high enough that standing still never does.
export const BOSS = { ringEvery: [3.4, 2.8, 2.1], ringCount: [14, 18, 22], ringSpeed: 11, ringDamage: 9, ringAim: 0.5, summonEvery: 7, regenShield: 15 };

export type Spawn = { id: EnemyId; shielded: boolean; pack?: number };

/**
 * How a run gets harder. Everything follows one curve: 0 on wave 1, 1 on wave
 * 20, bending gently upwards, so each wave is a little more than the last and
 * none is a wall. These multiply each other, so small changes here go far.
 * `n` is the wave number, from 1.
 */
const climb = (n: number) => Math.pow((Math.max(1, Math.min(n, 20)) - 1) / 19, 1.1);
export const RAMP = {
  /** Multiplies every hit you take. */
  damage: (n: number) => 1 + climb(n) * 1.05,
  /** Multiplies enemy speed. */
  speed: (n: number) => 1.04 + climb(n) * 0.5,
  /** How far enemies aim ahead of you: 0 at where you are, 1 at where you'll be. */
  lead: (n: number) => climb(n) * 0.85,
  /** Seconds between arrivals. */
  spawnGap: (n: number) => 1.1 - climb(n) * 0.8,
  /** Most enemies alive at once; the rest of the wave waits its turn. */
  alive: (n: number) => Math.round(8 + climb(n) * 26),
  /** Health you get back for clearing a wave. */
  heal: (n: number) => 20 - climb(n) * 15,
  /** Multiplies how long a health pad takes to come back. */
  healthWait: (n: number) => 1 + climb(n) * 0.7,
};

/** What a wave can spend on enemies, and what each costs (a pack is four swarmers). */
const budget = (n: number) => 3 + (n - 1) * 2.2 + (n - 1) ** 2 * 0.07;
const COST = { pack: 1.6, sentinel: 1.6, brute: 3.5 };

/**
 * What a wave spawns, in order. Types arrive one per wave (1 to 4); wave 5 of
 * every ten is a swarm, wave 10 a boss alone. Past ten the cycle repeats harder.
 */
export function waveSpawns(n: number): Spawn[] {
  const out: Spawn[] = [];
  const loop = Math.floor((n - 1) / 10);
  const cycle = ((n - 1) % 10) + 1;
  const shieldChance = Math.min(0.5, Math.max(0, (n - 3) * 0.035));
  const add = (id: EnemyId, count: number) => {
    for (let i = 0; i < count; i++) out.push({ id, shielded: Math.random() < shieldChance });
  };
  const packs = (count: number, size = 4) => {
    for (let i = 0; i < count; i++) out.push({ id: 'swarmer', shielded: false, pack: size });
  };

  if (cycle === 10) {
    out.push({ id: 'boss', shielded: false });
    return out;
  }
  // Spend the wave's budget: heavies first, drones with whatever is left, so
  // the total climbs smoothly even as the mix changes.
  let left = budget(n);
  const buy = (share: number, cost: number, least = 0) => {
    const count = Math.max(least, Math.floor((budget(n) * share) / cost));
    left -= count * cost;
    return count;
  };
  if (cycle === 5) {
    packs(buy(0.85, COST.pack + loop * 0.4), 4 + loop);
  } else {
    if (n >= 4) add('brute', buy(0.27, COST.brute, 1));
    if (n >= 3) add('sentinel', buy(0.2, COST.sentinel, 1));
    if (n >= 2) packs(buy(0.24, COST.pack, 1));
  }
  add('drone', Math.max(1, Math.round(left)));
  // interleave so threats don't arrive grouped by type
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
