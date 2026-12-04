/**
 * Arena HUD: plain DOM, built once. The simulation writes to it only when a
 * value changes, so the HUD costs nothing per frame.
 */

import type { WeaponId } from './content';
import { SETTING_RANGES, type ArenaSettings } from './settings';

export type Hud = ReturnType<typeof createHud>;

export function createHud(root: HTMLElement) {
  root.insertAdjacentHTML(
    'beforeend',
    `
<div class="arena-vignette"></div>
<div class="arena-hurt"></div>
<div class="arena-hud" aria-hidden="true">
  <div class="arena-cross" data-weapon="blaster"><i></i></div>
  <div class="arena-tl"><span>Wave <b data-k="wave">1</b></span><span class="arena-dim"><b data-k="left">0</b> left</span></div>
  <div class="arena-tr"><span>Score <b data-k="score">0</b></span><span class="arena-combo" data-k="combo"></span><span class="arena-dim">Best <b data-k="best">0</b></span></div>
  <div class="arena-bl">
    <div class="arena-stat"><span>HP</span><b data-k="hp">100</b><div class="arena-bar"><i data-k="hpBar"></i></div></div>
    <div class="arena-stat arena-shield"><span>SH</span><b data-k="sh">0</b><div class="arena-bar"><i data-k="shBar"></i></div></div>
  </div>
  <div class="arena-br"><b data-k="weapon">Blaster</b><div class="arena-bar arena-timer"><i data-k="wBar"></i></div></div>
  <div class="arena-feed" data-k="feed"></div>
  <div class="arena-banner" data-k="banner"></div>
  <div class="arena-help" data-k="help">WASD move · mouse or arrows aim · click, right shift or F fire · space jump · esc controls</div>
  <div class="arena-lockhint">Click to aim with the mouse · or play on keys alone</div>
</div>
<div class="arena-panel" data-panel="pause">
  <div class="arena-card arena-card-wide">
    <h2>Paused</h2>
    <div class="arena-cols">
      <dl class="arena-keys">
        <dt>Move</dt><dd><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dd>
        <dt>Aim</dt><dd>Mouse · <kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd></dd>
        <dt>Strafe</dt><dd><kbd>A</kbd><kbd>D</kbd> · <kbd>Alt</kbd>+<kbd>←</kbd><kbd>→</kbd></dd>
        <dt>Fire</dt><dd>Click · <kbd>Right Shift</kbd> · <kbd>F</kbd></dd>
        <dt>Jump</dt><dd><kbd>Space</kbd></dd>
        <dt>Pause</dt><dd><kbd>Esc</kbd> · resume <kbd>Enter</kbd></dd>
        <dt>Sound</dt><dd><kbd>M</kbd> · <b data-k="sound">on</b></dd>
      </dl>
      <div class="arena-settings">
        <label><span>Mouse sensitivity <b data-k="sensVal">1.00</b></span><input type="range" data-set="sens" /></label>
        <label><span>Arrow turn speed <b data-k="turnVal">1.00</b></span><input type="range" data-set="turn" /></label>
        <label><span>Volume <b data-k="volumeVal">80</b></span><input type="range" data-set="volume" /></label>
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
  <div class="arena-card">
    <h2>Signal lost</h2>
    <p>Score <b data-k="overScore">0</b> · Wave <b data-k="overWave">1</b><br />Best <b data-k="overBest">0</b></p>
    <div class="arena-ctas">
      <button class="arena-btn" data-act="retry"><span><em>&gt;</em>Run it back</span></button>
      <button class="arena-link" data-act="leave">Back to the site</button>
    </div>
  </div>
</div>`,
  );

  const el = (k: string) => root.querySelector(`[data-k="${k}"]`) as HTMLElement;
  const els = {
    wave: el('wave'), left: el('left'), score: el('score'), combo: el('combo'), best: el('best'),
    hp: el('hp'), hpBar: el('hpBar'), sh: el('sh'), shBar: el('shBar'),
    weapon: el('weapon'), wBar: el('wBar'), feed: el('feed'), banner: el('banner'), help: el('help'),
    sound: el('sound'), overScore: el('overScore'), overWave: el('overWave'), overBest: el('overBest'),
    sensVal: el('sensVal'), turnVal: el('turnVal'), volumeVal: el('volumeVal'),
  };
  const cross = root.querySelector('.arena-cross') as HTMLElement;
  const hurtEl = root.querySelector('.arena-hurt') as HTMLElement;
  const last: Record<string, string> = {};
  const set = (k: keyof typeof els, v: string) => {
    if (last[k] === v) return;
    last[k] = v;
    els[k].textContent = v;
  };
  const width = (k: 'hpBar' | 'shBar' | 'wBar', pct: number) => {
    const v = `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
    if (last[k] === v) return;
    last[k] = v;
    els[k].style.width = v;
  };

  let bannerTimer = 0;
  let hitTimer = 0;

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
    banner(text: string, ms = 1600) {
      els.banner.textContent = text;
      els.banner.classList.add('on');
      window.clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => els.banner.classList.remove('on'), ms);
    },
    feed(tags: string, points: number) {
      const line = document.createElement('div');
      line.innerHTML = `<span>${tags}</span><b>+${points}</b>`;
      els.feed.prepend(line);
      while (els.feed.children.length > 4) els.feed.lastElementChild?.remove();
      window.setTimeout(() => line.classList.add('out'), 1600);
      window.setTimeout(() => line.remove(), 2200);
    },
    hit(crit: boolean) {
      cross.classList.remove('hit', 'crit');
      void cross.offsetWidth;
      cross.classList.add(crit ? 'crit' : 'hit');
      window.clearTimeout(hitTimer);
      hitTimer = window.setTimeout(() => cross.classList.remove('hit', 'crit'), 120);
    },
    hurt(amount: number) {
      hurtEl.style.transition = 'none';
      hurtEl.style.opacity = String(Math.min(1, 0.35 + amount / 30));
      requestAnimationFrame(() => {
        hurtEl.style.transition = 'opacity .5s';
        hurtEl.style.opacity = '0';
      });
    },
    hideHelp() {
      els.help.classList.add('out');
    },
    on(act: string, fn: () => void) {
      root.querySelectorAll(`[data-act="${act}"]`).forEach((b) => b.addEventListener('click', fn));
    },
    /** Wire the pause-menu sliders. `fn` gets every change; labels update here. */
    settings(s: ArenaSettings, fn: (s: ArenaSettings) => void) {
      const label = (k: keyof ArenaSettings) =>
        set(`${k}Val` as `${keyof ArenaSettings}Val`, k === 'volume' ? String(Math.round(s[k] * 100)) : s[k].toFixed(2));
      root.querySelectorAll<HTMLInputElement>('input[data-set]').forEach((input) => {
        const k = input.dataset.set as keyof ArenaSettings;
        const r = SETTING_RANGES[k];
        Object.assign(input, { min: String(r.min), max: String(r.max), step: String(r.step), value: String(s[k]) });
        label(k);
        input.addEventListener('input', () => {
          s[k] = Number(input.value);
          label(k);
          fn(s);
        });
      });
    },
  };
}
