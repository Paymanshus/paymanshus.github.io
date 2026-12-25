/**
 * Arena HUD: plain DOM, built once. The simulation writes to it only when a
 * value changes, so the HUD costs nothing per frame.
 */

import { ENEMIES, POWERS, WEAPONS, type EnemyId, type PowerId, type WeaponId } from './content';
import { LESSONS, MEDALS, medalSvg, powerSvg, type MedalId } from './icons';
import { SETTING_RANGES, type ArenaSettings, type SliderKey, type SwitchKey } from './settings';

export type Hud = ReturnType<typeof createHud>;

/** Everything a run counts. Arena.ts fills it; the scoreboard and the end screen read it. */
export type RunStats = {
  score: number;
  wave: number;
  kills: number;
  hitsTaken: number;
  damageTaken: number;
  shots: number;
  shotsHit: number;
  bestChain: number;
  time: number;
  medals: Partial<Record<MedalId, number>>;
  powers: number;
  byType: Record<EnemyId, number>;
  byWeapon: Record<WeaponId, number>;
  /** Score at each whole second of play. */
  timeline: number[];
  /** Play time (s) at which each wave started. */
  waveAt: number[];
};

export type Records = { score: number; wave: number; kills: number; chain: number };

export const newStats = (): RunStats => ({
  score: 0, wave: 0, kills: 0, hitsTaken: 0, damageTaken: 0, shots: 0, shotsHit: 0, bestChain: 0, time: 0,
  medals: {}, powers: 0,
  byType: { swarmer: 0, drone: 0, sentinel: 0, brute: 0, boss: 0 },
  byWeapon: { blaster: 0, shotgun: 0, rocket: 0, rail: 0 },
  timeline: [0],
  waveAt: [],
});

const n = (v: number) => Math.round(v).toLocaleString('en-US');
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const acc = (s: RunStats) => (s.shots ? `${Math.round((s.shotsHit / s.shots) * 100)}%` : '—');
const kph = (s: RunStats) => (s.hitsTaken ? (s.kills / s.hitsTaken).toFixed(1) : s.kills ? '∞' : '—');

// Small outline glyphs, one per enemy: the same face-count hierarchy as the 3D shapes.
const GLYPH: Record<EnemyId, string> = {
  swarmer: '<polygon points="7,1.5 13,12.5 1,12.5"/>',
  drone: '<polygon points="7,1 12.2,4 12.2,10 7,13 1.8,10 1.8,4"/>',
  sentinel: '<polygon points="7,0.5 13.5,7 7,13.5 0.5,7"/>',
  brute: '<polygon points="7,1 13,5.4 10.7,12.6 3.3,12.6 1,5.4"/>',
  boss: '<polygon points="7,0.5 12.6,3.75 12.6,10.25 7,13.5 1.4,10.25 1.4,3.75"/><circle cx="7" cy="7" r="2.4"/>',
};

function scoreChart(s: RunStats) {
  const W = 360, H = 120, top = 16, bottom = 18;
  const pts = s.timeline.length > 1 ? s.timeline : [0, s.score];
  const max = Math.max(1, ...pts);
  const x = (i: number) => (i / (pts.length - 1)) * W;
  const y = (v: number) => top + (1 - v / max) * (H - top - bottom);
  const line = pts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  let ticks = '';
  let lastLabel = -99;
  s.waveAt.forEach((t, i) => {
    const tx = (Math.min(t, pts.length - 1) / (pts.length - 1)) * W;
    ticks += `<line x1="${tx.toFixed(1)}" x2="${tx.toFixed(1)}" y1="${top}" y2="${H - bottom}" stroke="#1a1a1a"/>`;
    if (tx - lastLabel > 26 && tx < W - 10) {
      ticks += `<text x="${(tx + 3).toFixed(1)}" y="${H - 5}" fill="#8a8a8a">W${i + 1}</text>`;
      lastLabel = tx;
    }
  });
  const end = pts.length - 1;
  return `<svg class="arena-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Score over ${clock(s.time)} of play, ending at ${n(s.score)} on wave ${s.wave}">
<line x1="0" x2="${W}" y1="${H - bottom}" y2="${H - bottom}" stroke="#1a1a1a"/>${ticks}
<text x="0" y="10" fill="#8a8a8a">${n(max)}</text>
<polyline points="${line}" fill="none" stroke="#ff2a2a" stroke-opacity="0.85" stroke-width="1.5" stroke-linejoin="round"/>
<circle cx="${x(end).toFixed(1)}" cy="${y(pts[end]).toFixed(1)}" r="2.5" fill="#ff2a2a"/>
</svg>`;
}

function killBars(s: RunStats) {
  const ids = (Object.keys(s.byType) as EnemyId[]).filter((id) => s.byType[id] > 0);
  if (!ids.length) return '<p class="arena-none">No kills this run</p>';
  const max = Math.max(...ids.map((id) => s.byType[id]));
  return ids
    .map(
      (id) => `<div class="arena-krow"><svg viewBox="0 0 14 14" aria-hidden="true">${GLYPH[id]}</svg><span>${ENEMIES[id].label}</span>
<div class="arena-kbar"><i style="width:${((s.byType[id] / max) * 100).toFixed(1)}%"></i></div><b>${s.byType[id]}</b></div>`,
    )
    .join('');
}

function boardHtml(s: RunStats, r: Records) {
  const cols: [string, string, string][] = [
    ['Score', n(s.score), n(Math.max(r.score, s.score))],
    ['Wave', String(s.wave), String(Math.max(r.wave, s.wave))],
    ['Kills', String(s.kills), String(Math.max(r.kills, s.kills))],
    ['Hits', String(s.hitsTaken), '—'],
    ['Damage', n(s.damageTaken), '—'],
    ['K / hit', kph(s), '—'],
    ['Acc', acc(s), '—'],
    ['Best chain', String(s.bestChain), String(Math.max(r.chain, s.bestChain))],
    ['Time', clock(s.time), '—'],
  ];
  return `<table class="arena-board"><thead><tr><th></th>${cols.map((c) => `<th>${c[0]}</th>`).join('')}</tr></thead>
<tbody><tr class="you"><td>This run</td>${cols.map((c) => `<td>${c[1]}</td>`).join('')}</tr>
<tr><td>Your best</td>${cols.map((c) => `<td>${c[2]}</td>`).join('')}</tr></tbody></table>`;
}

export function createHud(root: HTMLElement) {
  const powerIds = Object.keys(POWERS) as PowerId[];
  root.insertAdjacentHTML(
    'beforeend',
    `
<div class="arena-vignette"></div>
<div class="arena-hurt"></div>
<div class="arena-hud" aria-hidden="true">
  <div class="arena-cross" data-weapon="blaster"><i></i></div>
  <div class="arena-tl"><span>Wave <b data-k="wave">1</b></span><span class="arena-dim"><b data-k="left">0</b> left</span></div>
  <div class="arena-tr"><span>Score <b data-k="score">0</b></span><span class="arena-dim">Best <b data-k="best">0</b></span></div>
  <div class="arena-chain" data-k="chainBox">
    <span class="arena-chain-label">Chain</span>
    <div class="arena-chain-row"><b data-k="chain">0</b><em data-k="mult">×1</em></div>
    <div class="arena-chain-bar"><i data-k="chainBar"></i></div>
  </div>
  <div class="arena-boss" data-k="boss"><span data-k="bossName">Overseer</span><div class="arena-bar"><i data-k="bossBar"></i></div><div class="arena-boss-sh"><i data-k="bossSh"></i></div></div>
  <div class="arena-bl">
    <div class="arena-stat"><span>HP</span><b data-k="hp">100</b><div class="arena-bar"><i data-k="hpBar"></i></div></div>
    <div class="arena-stat arena-shield"><span>SH</span><b data-k="sh">0</b><div class="arena-bar"><i data-k="shBar"></i></div></div>
  </div>
  <div class="arena-br">
    <b data-k="weapon">Blaster</b><div class="arena-bar arena-timer"><i data-k="wBar"></i></div>
  </div>
  <div class="arena-powers">${powerIds
    .map((id) => `<div data-power="${id}"><div class="arena-power-plate">${powerSvg(id)}<b></b></div><span>${POWERS[id].label}</span><div class="arena-bar"><i></i></div></div>`)
    .join('')}</div>
  <div class="arena-feed" data-k="feed"></div>
  <div class="arena-banner"><span data-k="banner"></span><small data-k="bannerSub"></small></div>
  <div class="arena-points" data-k="points"></div>
  <div class="arena-medals" data-k="medals"></div>
  <div class="arena-lesson" data-k="lesson">
    ${LESSONS.map((l) => `<div class="arena-lesson-step"><div class="arena-lesson-art">${l.art}</div><b>${l.label}</b></div>`).join('')}
    <div class="arena-lesson-pips">${LESSONS.map(() => '<i></i>').join('')}</div>
  </div>
  <div class="arena-lockhint">Click to aim with the mouse · or play on keys alone</div>
  <div class="arena-tab" data-board></div>
</div>
<div class="arena-panel" data-panel="pause">
  <div class="arena-card arena-card-wide">
    <h2>Paused</h2>
    <div class="arena-boardwrap" data-board></div>
    <div class="arena-cols">
      <dl class="arena-keys">
        <dt>Move</dt><dd><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dd>
        <dt>Aim</dt><dd>Mouse · <kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd></dd>
        <dt>Strafe</dt><dd><kbd>A</kbd><kbd>D</kbd> · <kbd>Alt</kbd>+<kbd>←</kbd><kbd>→</kbd></dd>
        <dt>Fire</dt><dd>Click · <kbd>Right Shift</kbd> · <kbd>F</kbd></dd>
        <dt>Jump</dt><dd><kbd>Space</kbd></dd>
        <dt>Scores</dt><dd>Hold <kbd>Tab</kbd></dd>
        <dt>Pause</dt><dd><kbd>Esc</kbd> · resume <kbd>Esc</kbd> or <kbd>Enter</kbd></dd>
        <dt>Mute all</dt><dd><kbd>M</kbd></dd>
      </dl>
      <div class="arena-settings">
        <label><span>Mouse sensitivity <b data-k="sensVal">1.00</b></span><input type="range" data-set="sens" /></label>
        <label><span>Arrow turn speed <b data-k="turnVal">1.00</b></span><input type="range" data-set="turn" /></label>
        <label><span>Volume <b data-k="volumeVal">80</b></span><input type="range" data-set="volume" /></label>
        <div class="arena-switches">
          <button type="button" role="switch" data-switch="music">Music<b></b></button>
          <button type="button" role="switch" data-switch="sounds">Sounds<b></b></button>
        </div>
        <small>Trackpad? Turn sensitivity up, or aim with the arrow keys.</small>
      </div>
    </div>
    <div class="arena-ctas">
      <button class="arena-btn" data-act="resume"><span><em>&gt;</em>Resume</span></button>
      <button class="arena-link" data-act="leave">Back to the site</button>
    </div>
  </div>
</div>
<div class="arena-panel" data-panel="over">
  <div class="arena-card arena-card-wide arena-over">
    <div data-k="overBody"></div>
    <div class="arena-ctas">
      <button class="arena-btn" data-act="retry"><span><em>&gt;</em>Run it back</span></button>
      <button class="arena-link" data-act="leave">Back to the site</button>
    </div>
  </div>
</div>`,
  );

  const el = (k: string) => root.querySelector(`[data-k="${k}"]`) as HTMLElement;
  const els = {
    wave: el('wave'), left: el('left'), score: el('score'), best: el('best'),
    chain: el('chain'), mult: el('mult'), chainBar: el('chainBar'), chainBox: el('chainBox'),
    boss: el('boss'), bossName: el('bossName'), bossBar: el('bossBar'), bossSh: el('bossSh'),
    hp: el('hp'), hpBar: el('hpBar'), sh: el('sh'), shBar: el('shBar'),
    weapon: el('weapon'), wBar: el('wBar'), feed: el('feed'), banner: el('banner'), bannerSub: el('bannerSub'), points: el('points'), medals: el('medals'), lesson: el('lesson'),
    overBody: el('overBody'),
    sensVal: el('sensVal'), turnVal: el('turnVal'), volumeVal: el('volumeVal'),
  };
  const cross = root.querySelector('.arena-cross') as HTMLElement;
  const hurtEl = root.querySelector('.arena-hurt') as HTMLElement;
  const bannerEl = els.banner.parentElement as HTMLElement;
  const boards = Array.from(root.querySelectorAll<HTMLElement>('[data-board]'));
  const powerRows = Object.fromEntries(
    powerIds.map((id) => [id, root.querySelector(`[data-power="${id}"]`) as HTMLElement]),
  ) as Record<PowerId, HTMLElement>;
  const last: Record<string, string> = {};
  const set = (k: keyof typeof els, v: string) => {
    if (last[k] === v) return;
    last[k] = v;
    els[k].textContent = v;
  };
  const width = (k: 'hpBar' | 'shBar' | 'wBar' | 'chainBar' | 'bossBar' | 'bossSh', pct: number) => {
    const v = `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
    if (last[k] === v) return;
    last[k] = v;
    els[k].style.width = v;
  };
  const retrigger = (e: HTMLElement, cls: string) => {
    e.classList.remove(cls);
    void e.offsetWidth;
    e.classList.add(cls);
  };

  let bannerTimer = 0;
  let hitTimer = 0;
  let pointsTimer = 0;
  let pointsSum = 0;

  return {
    set,
    width,
    weapon(id: WeaponId, label: string, timed: boolean) {
      set('weapon', label);
      cross.dataset.weapon = id;
      els.wBar.parentElement!.style.visibility = timed ? 'visible' : 'hidden';
    },
    weaponTimer(frac: number) {
      width('wBar', frac * 100);
      els.wBar.parentElement!.classList.toggle('arena-blink', frac > 0 && frac < 0.2);
    },
    banner(text: string, ms = 1600, sub = '') {
      els.banner.textContent = text;
      els.bannerSub.textContent = sub;
      bannerEl.classList.add('on');
      window.clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => bannerEl.classList.remove('on'), ms);
    },
    feed(tags: string, points: number, big = false) {
      const line = document.createElement('div');
      if (big) line.className = 'big';
      line.innerHTML = `<span>${tags}</span>${points ? `<b>+${n(points)}</b>` : ''}`;
      els.feed.prepend(line);
      while (els.feed.children.length > 5) els.feed.lastElementChild?.remove();
      window.setTimeout(() => line.classList.add('out'), big ? 2200 : 1600);
      window.setTimeout(() => line.remove(), big ? 2800 : 2200);
    },
    /** Chain meter: count, multiplier, progress to the next tier. */
    chain(count: number, mult: number, frac: number, event?: 'up' | 'tier' | 'broken') {
      set('chain', String(count));
      set('mult', `×${mult}`);
      width('chainBar', frac * 100);
      els.chainBox.dataset.live = count > 0 ? 'yes' : 'no';
      els.chainBox.dataset.mult = String(mult);
      if (event === 'up') retrigger(els.chainBox, 'pop');
      if (event === 'tier') retrigger(els.chainBox, 'tier');
      if (event === 'broken') retrigger(els.chainBox, 'broken');
    },
    powers(left: Record<PowerId, number>) {
      const on: string[] = [];
      for (const id of powerIds) {
        const row = powerRows[id];
        const t = left[id];
        const v = t > 0 ? 'on' : 'off';
        if (t > 0) on.push(id);
        if (row.dataset.on !== v) row.dataset.on = v;
        if (t > 0) {
          const bar = row.querySelector('i') as HTMLElement;
          const w = `${((t / POWERS[id].duration) * 100).toFixed(1)}%`;
          if (bar.style.width !== w) bar.style.width = w;
          const secs = row.querySelector('b') as HTMLElement;
          const left = String(Math.ceil(t));
          if (secs.textContent !== left) secs.textContent = left;
          row.classList.toggle('arena-blink', t < 2.5);
        }
      }
      const v = on.join(' ');
      if (root.dataset.powers !== v) root.dataset.powers = v;
    },
    boss(name: string | null, hpFrac = 0, shieldFrac = 0) {
      els.boss.classList.toggle('on', name !== null);
      if (name === null) return;
      set('bossName', name);
      width('bossBar', hpFrac * 100);
      width('bossSh', shieldFrac * 100);
    },
    hit(crit: boolean) {
      cross.classList.remove('hit', 'crit');
      void cross.offsetWidth;
      cross.classList.add(crit ? 'crit' : 'hit');
      window.clearTimeout(hitTimer);
      hitTimer = window.setTimeout(() => cross.classList.remove('hit', 'crit'), 120);
    },
    kill() {
      retrigger(cross, 'kill');
    },
    hurt(amount: number) {
      hurtEl.style.transition = 'none';
      hurtEl.style.opacity = String(Math.min(1, 0.35 + amount / 30));
      requestAnimationFrame(() => {
        hurtEl.style.transition = 'opacity .5s';
        hurtEl.style.opacity = '0';
      });
    },
    /** Points just earned, added up while kills keep coming. */
    points(v: number) {
      pointsSum += v;
      els.points.textContent = `+${n(pointsSum)}`;
      els.points.classList.add('on');
      retrigger(els.points, 'pop');
      window.clearTimeout(pointsTimer);
      pointsTimer = window.setTimeout(() => {
        els.points.classList.remove('on');
        pointsSum = 0;
      }, 1300);
    },
    /** Strike a medal. A repeat counts up; a better one in its slot replaces it. */
    medal(id: MedalId) {
      const m = MEDALS[id];
      const slot = m.slot ?? id;
      let e = els.medals.querySelector<HTMLElement>(`[data-slot="${slot}"]:not(.out)`);
      const count = e && e.dataset.id === id ? Number(e.dataset.count) + 1 : 1;
      if (!e) {
        e = document.createElement('div');
        e.dataset.slot = slot;
        els.medals.append(e);
        while (els.medals.children.length > 5) els.medals.firstElementChild?.remove();
      }
      const node = e;
      node.dataset.id = id;
      node.dataset.count = String(count);
      node.innerHTML = `${medalSvg(id)}<span>${m.label}${count > 1 ? ` <b>×${count}</b>` : ''}</span>`;
      retrigger(node, 'struck');
      window.clearTimeout(Number(node.dataset.timer));
      node.dataset.timer = String(
        window.setTimeout(() => {
          node.classList.add('out');
          window.setTimeout(() => node.remove(), 400);
        }, m.rare ? 2800 : 2000),
      );
    },
    /** First-launch controls, one at a time. Null clears them. */
    lesson(step: number | null) {
      els.lesson.classList.remove('done');
      if (step === null) delete els.lesson.dataset.step;
      else els.lesson.dataset.step = String(step);
      els.lesson.querySelectorAll('.arena-lesson-step').forEach((e, i) => e.classList.toggle('on', i === step));
      els.lesson.querySelectorAll('.arena-lesson-pips i').forEach((e, i) => e.classList.toggle('on', step !== null && i <= step));
    },
    lessonDone() {
      els.lesson.classList.add('done');
    },
    /** Fill the scoreboard (Tab overlay and pause menu). */
    board(s: RunStats, r: Records) {
      const html = boardHtml(s, r);
      for (const b of boards) b.innerHTML = html;
    },
    /** The end-of-run screen. */
    over(s: RunStats, r: Records, bests: string[]) {
      const weapons = (Object.keys(s.byWeapon) as WeaponId[])
        .filter((w) => s.byWeapon[w] > 0)
        .map((w) => `${WEAPONS[w].label} <b>${s.byWeapon[w]}</b>`)
        .join(' · ');
      const cells: [string, string][] = [
        ['Kills', String(s.kills)],
        ['Best chain', String(s.bestChain)],
        ['Accuracy', acc(s)],
        ['K / hit', kph(s)],
        ['Damage taken', n(s.damageTaken)],
        ['Powers', String(s.powers)],
      ];
      const medals = (Object.keys(MEDALS) as MedalId[])
        .filter((id) => s.medals[id])
        .map((id) => `<li>${medalSvg(id)}<span>${MEDALS[id].label}</span><b>×${s.medals[id]}</b></li>`)
        .join('');
      els.overBody.innerHTML = `
<div class="arena-over-head"><h2>Signal lost</h2>${bests.length ? `<span class="arena-new">New best ${bests.join(', ')}</span>` : ''}</div>
<div class="arena-over-big">
  <div class="wave"><span>Wave</span><b>${s.wave}</b><small>Best ${r.wave}</small></div>
  <div><span>Score</span><b>${n(s.score)}</b><small>Best ${n(r.score)}</small></div>
  <div><span>Survived</span><b>${clock(s.time)}</b></div>
</div>
<div class="arena-over-cells">${cells.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
<div class="arena-over-charts">
  <figure><figcaption>Score over time</figcaption>${scoreChart(s)}</figure>
  <figure><figcaption>Kills by enemy</figcaption><div class="arena-kills">${killBars(s)}</div></figure>
</div>
${medals ? `<ul class="arena-over-medals" aria-label="Medals">${medals}</ul>` : ''}
<p class="arena-over-line">${weapons ? `Kills by weapon · ${weapons}` : ''}</p>`;
    },
    on(act: string, fn: () => void) {
      root.querySelectorAll(`[data-act="${act}"]`).forEach((b) => b.addEventListener('click', fn));
    },
    /** Wire the pause-menu sliders and switches. `fn` gets every change; labels update here. */
    settings(s: ArenaSettings, fn: (s: ArenaSettings) => void) {
      const label = (k: SliderKey) =>
        set(`${k}Val` as `${SliderKey}Val`, k === 'volume' ? String(Math.round(s[k] * 100)) : s[k].toFixed(2));
      root.querySelectorAll<HTMLInputElement>('input[data-set]').forEach((input) => {
        const k = input.dataset.set as SliderKey;
        const r = SETTING_RANGES[k];
        Object.assign(input, { min: String(r.min), max: String(r.max), step: String(r.step), value: String(s[k]) });
        label(k);
        input.addEventListener('input', () => {
          s[k] = Number(input.value);
          label(k);
          fn(s);
        });
      });
      root.querySelectorAll<HTMLElement>('[data-switch]').forEach((b) =>
        b.addEventListener('click', () => {
          const k = b.dataset.switch as SwitchKey;
          s[k] = !s[k];
          fn(s);
        }),
      );
    },
    switches(s: ArenaSettings) {
      root.querySelectorAll<HTMLElement>('[data-switch]').forEach((b) => {
        const on = s[b.dataset.switch as SwitchKey];
        b.setAttribute('aria-checked', String(on));
        (b.querySelector('b') as HTMLElement).textContent = on ? 'On' : 'Off';
      });
    },
  };
}
