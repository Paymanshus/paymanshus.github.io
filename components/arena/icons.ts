/**
 * The game's drawn icons. Power icons are polygons in a 24-unit box (y down) so
 * the HUD can draw them as SVG and the arena can cut the same shape into a
 * solid mesh. Medals are SVG only, in a 48-unit box.
 */

import type { PowerId } from './content';

type Poly = [number, number][];
export type PolyIcon = { solid: Poly[]; holes?: Poly[] };

const bullet = (x: number): Poly => [[x, 8], [x + 2.2, 2.5], [x + 4.4, 8], [x + 4.4, 21.5], [x, 21.5]];

export const POWER_ICONS: Record<PowerId, PolyIcon> = {
  // three rounds side by side
  triple: { solid: [bullet(2.6), bullet(9.8), bullet(17)] },
  // a heraldic shield, one half cut out
  invuln: {
    solid: [[[12, 1.5], [21.5, 4.5], [21.5, 12], [18.8, 17.8], [12, 22.5], [5.2, 17.8], [2.5, 12], [2.5, 4.5]]],
    holes: [[[12.8, 5], [18.6, 6.8], [18.6, 11.8], [16.6, 16], [12.8, 18.8]]],
  },
  // a lightning bolt
  haste: { solid: [[[14.5, 1], [4, 13.8], [11, 13.8], [8.8, 23], [20, 9.2], [12.8, 9.2]]] },
  // a drop of blood with a cross in it: kills heal
  leech: {
    solid: [[[12, 1], [17.2, 8.8], [19.4, 14], [18.6, 18.4], [15.8, 21.6], [12, 22.8], [8.2, 21.6], [5.4, 18.4], [4.6, 14], [6.8, 8.8]]],
    holes: [[[11, 11], [13, 11], [13, 13.8], [15.8, 13.8], [15.8, 15.8], [13, 15.8], [13, 18.6], [11, 18.6], [11, 15.8], [8.2, 15.8], [8.2, 13.8], [11, 13.8]]],
  },
  // a ghost
  ghost: {
    solid: [[[3.5, 22.5], [3.5, 10], [5.2, 5.6], [8.4, 2.6], [12, 1.5], [15.6, 2.6], [18.8, 5.6], [20.5, 10], [20.5, 22.5], [17.6, 19], [14.8, 22.5], [12, 19], [9.2, 22.5], [6.4, 19]]],
    holes: [[[7.4, 8.6], [10.4, 8.6], [10.4, 13], [7.4, 13]], [[13.6, 8.6], [16.6, 8.6], [16.6, 13], [13.6, 13]]],
  },
};

const path = (p: Poly) => `M${p.map(([x, y]) => `${x} ${y}`).join('L')}Z`;

export function powerSvg(id: PowerId) {
  const { solid, holes = [] } = POWER_ICONS[id];
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${[...solid, ...holes].map(path).join('')}"/></svg>`;
}

// ---------- medals ----------
export type MedalId = 'double' | 'triple' | 'quad' | 'multi' | 'air' | 'collateral' | 'long' | 'core' | 'flawless';

type Medal = {
  label: string;
  /** Rare medals are struck solid: red plate, black drawing. */
  rare?: boolean;
  /** Medals in one slot replace each other: a triple upgrades the double on screen. */
  slot?: string;
  art: string;
};

const gem = (x: number, y: number, r = 5) => `<path class="f" d="M${x} ${y - r}L${x + r * 0.8} ${y}L${x} ${y + r}L${x - r * 0.8} ${y}Z"/>`;

export const MEDALS: Record<MedalId, Medal> = {
  double: { label: 'Double kill', slot: 'multi', art: gem(17.5, 24, 7) + gem(30.5, 24, 7) },
  triple: { label: 'Triple kill', slot: 'multi', art: gem(24, 16, 6.5) + gem(16, 29, 6.5) + gem(32, 29, 6.5) },
  quad: { label: 'Quad kill', slot: 'multi', rare: true, art: gem(24, 14) + gem(24, 34) + gem(14.5, 24) + gem(33.5, 24) },
  multi: {
    label: 'Multi kill', slot: 'multi', rare: true,
    art: '<path class="f" d="M24 9L27.4 18.6L37.6 18.9L29.5 25.1L32.4 34.9L24 29.1L15.6 34.9L18.5 25.1L10.4 18.9L20.6 18.6Z"/>',
  },
  // someone mid-jump, knees up, firing down
  air: {
    label: 'Air kill',
    art: '<circle class="f" cx="19" cy="12.5" r="3.4"/><path d="M19.5 17.5L21 26M21 26L14 27.5L12 33M21 26L27 30L23.5 35M19.8 19.5L27 21.5"/><path class="w" d="M25.5 19.5L31 25.5"/><path d="M33 28L34.5 30M36 32L37 33.4"/>',
  },
  // one shot, two bodies
  collateral: {
    label: 'Collateral', rare: true,
    art: `${gem(18, 24, 8)}${gem(30, 24, 8)}<path class="k" d="M8 24H37"/><path d="M7 24H11M36 24H41M37.5 20.5L41 24L37.5 27.5"/>`,
  },
  long: {
    label: 'Long shot',
    art: '<circle cx="24" cy="24" r="10"/><path d="M24 9.5V18M24 30V38.5M9.5 24H18M30 24H38.5"/><circle class="f" cx="24" cy="24" r="2"/>',
  },
  core: {
    label: 'Core hit',
    art: '<path d="M24 11L36.4 20L31.6 34.5H16.4L11.6 20Z"/><circle class="f" cx="24" cy="24" r="5"/>',
  },
  flawless: {
    label: 'Flawless', rare: true,
    art: '<path d="M16 14H32L38 21.5L24 36L10 21.5Z M10 21.5H38M16 14L20 21.5L24 36L28 21.5L32 14"/>',
  },
};

export function medalSvg(id: MedalId) {
  const m = MEDALS[id];
  return `<svg class="arena-medal-art${m.rare ? ' rare' : ''}" viewBox="0 0 48 48" aria-hidden="true"><path class="plate" d="M24 2L43 13V35L24 46L5 35V13Z"/>${m.art}</svg>`;
}

// ---------- first-launch controls ----------
const mouse = (extra: string) =>
  `<svg class="arena-mouse" viewBox="0 0 64 64" aria-hidden="true"><rect x="20" y="12" width="24" height="38" rx="12"/><path d="M32 12V28M20 28H44"/>${extra}</svg>`;
const cap = (k: string, wide = false) => `<kbd${wide ? ' class="wide"' : ''}>${k}</kbd>`;
const cluster = (up: string, l: string, d: string, r: string) => `<div class="arena-caps">${cap(up)}<br />${cap(l)}${cap(d)}${cap(r)}</div>`;

export const LESSONS = [
  { label: 'Move', art: cluster('W', 'A', 'S', 'D') },
  {
    label: 'Aim',
    art: `${mouse('<path class="hot" d="M10 25L4 31L10 37M54 25L60 31L54 37M26 7L32 1L38 7M26 55L32 61L38 55"/>')}<i>or</i>${cluster('↑', '←', '↓', '→')}`,
  },
  {
    label: 'Shoot',
    art: `${mouse('<path class="fill" d="M31 13V27H21V24C21 18 25 13 31 13Z"/>')}<i>or</i><div class="arena-caps">${cap('Right shift', true)}</div>`,
  },
];
