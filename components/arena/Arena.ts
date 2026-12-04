/**
 * Grid Arena: the home page floor turned into a small arena shooter.
 *
 * Loaded on demand (dynamic import) when a desktop visitor holds the floor or
 * presses P, so the home page never pays for three.js. It takes over from the
 * site's ogl floor at the exact same camera pose and shader time, dives to
 * eye level, and hands back the same way.
 *
 * Shape of the code: input and mouse look apply immediately; everything else
 * runs in a fixed 120 Hz simulation step, then one render. All content
 * (map, weapons, enemies, waves) is data in content.ts.
 */

import * as THREE from 'three';
import {
  GRID_BG,
  GRID_CELL,
  GRID_RED,
  GRID_SHADER_CORE,
  IDLE_POSE,
  MAX_IMPACTS,
  gridFov,
  type Vec3,
} from '@/lib/horizonGrid';
import { createArenaAudio, type SoundName } from './audio';
import {
  ARENA_HALF,
  ENEMIES,
  ENEMY_SHIELD,
  MAP,
  PADS,
  ROCKET,
  WEAPONS,
  waveSpawns,
  type EnemyDef,
  type EnemyId,
  type PickupKind,
  type WeaponDef,
  type WeaponId,
} from './content';
import { createHud } from './hud';
import { loadSettings, saveSettings } from './settings';

export type ArenaPose = { position: Vec3; target: Vec3; time: number; impacts: number[] };
export type ArenaHandle = { destroy: () => void };

type State = 'entering' | 'play' | 'paused' | 'over' | 'exiting';

// ---------- tuning ----------
const STEP = 1 / 120;
const EYE = 1.6;
const RAD = 0.42;
const STEP_UP = 0.55;
const GRAVITY = 24;
const JUMP_V = 8.2; // apex ≈ 1.4 units: crates yes, pillars no
const MOVE = 10;
const ACC_GROUND = 12;
const ACC_AIR = 2.4;
const COYOTE = 0.1;
const JUMP_BUFFER = 0.12;
const PLAY_FOV = 80;
const ENTER_TIME = 1.7;
const EXIT_TIME = 1.3;
const SENS = 0.0022;
const TURN_RATE = 2.6;
const PITCH_RATE = 1.7;

const RED = new THREE.Color().setRGB(...GRID_RED, THREE.SRGBColorSpace);
const BG = new THREE.Color().setRGB(...GRID_BG, THREE.SRGBColorSpace);
const DIM_RED = new THREE.Color().setRGB(0.42, 0.05, 0.05, THREE.SRGBColorSpace);
const WHITE_HOT = new THREE.Color().setRGB(1, 0.75, 0.75, THREE.SRGBColorSpace);

type Box = { minX: number; maxX: number; minZ: number; maxZ: number; top: number; kind: 'pillar' | 'block'; group: THREE.Group; delay: number };

type Enemy = {
  def: EnemyDef;
  g: THREE.Group;
  edge: THREE.LineBasicMaterial;
  core: THREE.Mesh;
  shieldMesh: THREE.LineSegments | null;
  shieldMat: THREE.LineBasicMaterial | null;
  bar: THREE.Group;
  barFg: THREE.Mesh;
  hp: number;
  shield: number;
  cool: number;
  flash: number;
  shieldFlash: number;
  rise: number;
  seed: number;
  weaveDir: number;
  stuck: number;
  lastPos: THREE.Vector3;
  contactCool: number;
};

type Bolt = { m: THREE.Mesh; v: THREE.Vector3; life: number; dmg: number };
type Rocket = { m: THREE.Group; v: THREE.Vector3; life: number };
type Beam = { m: THREE.Mesh; life: number; max: number; width: number };
type Blast = { m: THREE.LineSegments; life: number; radius: number };
type Pickup = { kind: PickupKind; x: number; z: number; y: number; respawn: number; timer: number; item: THREE.Group; pad: THREE.LineLoop };

export function mountArena(opts: { pose: ArenaPose; onExit: () => void }): ArenaHandle {
  // ---------- DOM ----------
  const root = document.createElement('div');
  root.className = 'arena';
  root.dataset.state = 'entering';
  const canvas = document.createElement('canvas');
  canvas.className = 'arena-canvas';
  root.appendChild(canvas);
  document.body.appendChild(root);
  const hud = createHud(root);
  requestAnimationFrame(() => root.classList.add('arena-in'));

  const audio = createArenaAudio();
  audio.resume();
  audio.play('launch');

  // ---------- renderer ----------
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    root.remove();
    audio.close();
    opts.onExit();
    return { destroy: () => {} };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearColor(BG);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(gridFov(window.innerWidth, window.innerHeight), 1, 0.05, 260);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // ---------- floor: the same shader the site draws ----------
  const impacts = Array.from({ length: MAX_IMPACTS }, (_, i) => {
    const s = opts.pose.impacts;
    return s.length >= (i + 1) * 4
      ? new THREE.Vector4(s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3])
      : new THREE.Vector4(0, 0, -99, 0);
  });
  let impactSlot = 0;
  const floorU = {
    uTime: { value: opts.pose.time },
    uColor: { value: new THREE.Vector3(...GRID_RED) },
    uBg: { value: new THREE.Vector3(...GRID_BG) },
    uCam: { value: new THREE.Vector3() },
    uCell: { value: GRID_CELL },
    uFade: { value: 0.03 },
    uCursor: { value: new THREE.Vector4(0, 0, 0, 0) },
    uImpacts: { value: impacts },
  };
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(440, 440).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: floorU,
      vertexShader: `varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${GRID_SHADER_CORE}
varying vec3 vW;
void main() { gl_FragColor = vec4(gridShade(vW), 1.0); }`,
    }),
  );
  scene.add(floor);
  const ring = (x: number, z: number, strength: number) => {
    impacts[impactSlot].set(x, z, floorU.uTime.value, strength);
    impactSlot = (impactSlot + 1) % MAX_IMPACTS;
  };

  // ---------- shared materials ----------
  const fillPillar = new THREE.MeshBasicMaterial({ color: 0x060606 });
  const fillBlock = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.2, 0.035, 0.035, THREE.SRGBColorSpace) });
  const edgeStrong = new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 0.9 });
  const edgeSoft = new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 0.7 });
  const solidRed = new THREE.MeshBasicMaterial({ color: RED });
  const darkFill = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const gunFill = new THREE.MeshBasicMaterial({ color: 0x0a0a0a });

  const edged = (geo: THREE.BufferGeometry, fill: THREE.Material, edge: THREE.LineBasicMaterial) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, fill));
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edge));
    return g;
  };
  const circle = (r: number, mat: THREE.LineBasicMaterial, segs = 32) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < segs; i++) pts.push(new THREE.Vector3(Math.cos((i / segs) * Math.PI * 2) * r, 0, Math.sin((i / segs) * Math.PI * 2) * r));
    return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), mat);
  };

  // ---------- map ----------
  const boxes: Box[] = MAP.map((b) => {
    const geo = new THREE.BoxGeometry(b.w, b.h, b.d).translate(0, b.h / 2, 0);
    const g = edged(geo, b.kind === 'pillar' ? fillPillar : fillBlock, b.kind === 'pillar' ? edgeStrong : edgeSoft);
    if (b.kind === 'block') {
      // Walkable tops carry an inset outline: you can stand here.
      const i = 0.18;
      const pts = [
        new THREE.Vector3(-b.w / 2 + i, b.h + 0.01, -b.d / 2 + i),
        new THREE.Vector3(b.w / 2 - i, b.h + 0.01, -b.d / 2 + i),
        new THREE.Vector3(b.w / 2 - i, b.h + 0.01, b.d / 2 - i),
        new THREE.Vector3(-b.w / 2 + i, b.h + 0.01, b.d / 2 - i),
      ];
      g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), edgeStrong));
    }
    g.position.set(b.x, 0, b.z);
    g.scale.y = 0.001;
    scene.add(g);
    return {
      minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2,
      top: b.h, kind: b.kind, group: g, delay: 0.25 + Math.hypot(b.x, b.z) * 0.012,
    };
  });

  const fenceMat = new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 0 });
  {
    const A = ARENA_HALF + 1;
    const H = 2.2;
    const c = [[-A, -A], [A, -A], [A, A], [-A, A]];
    const pts: number[] = [];
    for (let i = 0; i < 4; i++) {
      const [x1, z1] = c[i];
      const [x2, z2] = c[(i + 1) % 4];
      pts.push(x1, H, z1, x2, H, z2, x1, 0, z1, x1, H, z1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.LineSegments(geo, fenceMat));
  }

  const groundAt = (x: number, z: number, feet: number, r: number) => {
    let g = 0;
    for (const b of boxes) {
      if (b.top > feet + STEP_UP || b.top <= g) continue;
      if (x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ) g = b.top;
    }
    return g;
  };

  /** Push a circle out of every box taller than `clearance`. */
  const collide = (p: THREE.Vector3, r: number, clearance: number) => {
    for (const b of boxes) {
      if (b.top <= clearance) continue;
      const cx = Math.max(b.minX, Math.min(p.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x += (dx / d) * (r - d);
        p.z += (dz / d) * (r - d);
      } else {
        const l = p.x - b.minX, rr = b.maxX - p.x, n = p.z - b.minZ, s = b.maxZ - p.z;
        const m = Math.min(l, rr, n, s);
        if (m === l) p.x = b.minX - r;
        else if (m === rr) p.x = b.maxX + r;
        else if (m === n) p.z = b.minZ - r;
        else p.z = b.maxZ + r;
      }
    }
    p.x = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, p.x));
    p.z = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, p.z));
  };

  const inBox = (p: THREE.Vector3) =>
    boxes.some((b) => p.y < b.top && p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ);

  /** Distance along a ray to the first box, floor or wall. */
  const rayWorld = (o: THREE.Vector3, d: THREE.Vector3, maxT: number) => {
    let best = maxT;
    for (const b of boxes) {
      let t0 = 0, t1 = best;
      const slab = (oo: number, dd: number, mn: number, mx: number) => {
        if (Math.abs(dd) < 1e-9) return oo >= mn && oo <= mx;
        let a = (mn - oo) / dd, c = (mx - oo) / dd;
        if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a);
        t1 = Math.min(t1, c);
        return t0 <= t1;
      };
      if (slab(o.x, d.x, b.minX, b.maxX) && slab(o.y, d.y, 0, b.top) && slab(o.z, d.z, b.minZ, b.maxZ) && t0 < best) best = t0;
    }
    if (d.y < 0) best = Math.min(best, -o.y / d.y);
    return best;
  };
  const losClear = (a: THREE.Vector3, b: THREE.Vector3) => {
    const d = tmp.subVectors(b, a);
    const len = d.length();
    d.divideScalar(len);
    return rayWorld(a, d.clone(), len) >= len - 0.05;
  };
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const tmp3 = new THREE.Vector3();

  // ---------- particles ----------
  const SPARKS = 1200;
  const sparkPos = new Float32Array(SPARKS * 3).fill(-999);
  const sparkVel = new Float32Array(SPARKS * 3);
  const sparkLife = new Float32Array(SPARKS);
  let sparkSlot = 0;
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({ color: RED, size: 0.08, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  sparks.frustumCulled = false;
  scene.add(sparks);
  const burst = (p: THREE.Vector3, n: number, speed = 7, up = 2) => {
    for (let i = 0; i < n; i++) {
      const s = sparkSlot;
      sparkSlot = (sparkSlot + 1) % SPARKS;
      sparkPos[s * 3] = p.x;
      sparkPos[s * 3 + 1] = p.y;
      sparkPos[s * 3 + 2] = p.z;
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(1 - u * u);
      const v = speed * (0.3 + Math.random());
      sparkVel[s * 3] = rr * Math.cos(th) * v;
      sparkVel[s * 3 + 1] = Math.abs(u) * v + up;
      sparkVel[s * 3 + 2] = rr * Math.sin(th) * v;
      sparkLife[s] = 0.4 + Math.random() * 0.7;
    }
  };

  const beamGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
  const beams: Beam[] = [];
  const beam = (from: THREE.Vector3, to: THREE.Vector3, width: number, life: number) => {
    const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: RED, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(from);
    m.lookAt(to);
    m.scale.set(width, width, from.distanceTo(to));
    scene.add(m);
    beams.push({ m, life, max: life, width });
  };

  const blastGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1, 1));
  const blasts: Blast[] = [];

  // ---------- view model ----------
  const holder = new THREE.Group();
  camera.add(holder);
  const muzzle = new THREE.Object3D();
  const flash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.06, 0),
    new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  const guns: Record<WeaponId, THREE.Group> = {
    blaster: (() => {
      const g = edged(new THREE.BoxGeometry(0.04, 0.045, 0.26).translate(0, 0, -0.13), gunFill, edgeStrong);
      g.add(edged(new THREE.BoxGeometry(0.022, 0.022, 0.08).translate(0, 0.034, -0.06), gunFill, edgeSoft));
      g.userData.muzzle = -0.28;
      return g;
    })(),
    shotgun: (() => {
      const g = new THREE.Group();
      g.add(edged(new THREE.BoxGeometry(0.035, 0.035, 0.32).translate(-0.022, 0, -0.16), gunFill, edgeStrong));
      g.add(edged(new THREE.BoxGeometry(0.035, 0.035, 0.32).translate(0.022, 0, -0.16), gunFill, edgeStrong));
      g.add(edged(new THREE.BoxGeometry(0.085, 0.05, 0.1).translate(0, -0.03, -0.1), gunFill, edgeSoft));
      g.userData.muzzle = -0.33;
      return g;
    })(),
    rocket: (() => {
      const g = edged(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 8).rotateX(Math.PI / 2).translate(0, 0, -0.15), gunFill, edgeStrong);
      g.add(edged(new THREE.BoxGeometry(0.018, 0.035, 0.08).translate(0, 0.06, -0.08), gunFill, edgeSoft));
      g.userData.muzzle = -0.33;
      return g;
    })(),
    rail: (() => {
      const g = edged(new THREE.BoxGeometry(0.026, 0.038, 0.42).translate(0, 0, -0.21), gunFill, edgeStrong);
      for (let i = 1; i <= 3; i++) {
        const c = circle(0.04, edgeStrong, 12);
        c.rotation.x = Math.PI / 2;
        c.position.z = -0.1 * i - 0.04;
        g.add(c);
      }
      g.userData.muzzle = -0.43;
      return g;
    })(),
  };
  for (const g of Object.values(guns)) {
    g.visible = false;
    holder.add(g);
  }
  holder.add(muzzle);
  muzzle.add(flash);
  holder.visible = false;

  // ---------- pickups ----------
  const pickupItem = (kind: PickupKind) => {
    switch (kind) {
      case 'shotgun': {
        const g = guns.shotgun.clone();
        g.visible = true;
        g.scale.setScalar(2.6);
        return g;
      }
      case 'rocket': {
        const g = guns.rocket.clone();
        g.visible = true;
        g.scale.setScalar(2.6);
        return g;
      }
      case 'rail': {
        const g = guns.rail.clone();
        g.visible = true;
        g.scale.setScalar(2.4);
        return g;
      }
      case 'shield': {
        const g = new THREE.Group();
        g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.42, 1)), edgeStrong));
        g.add(edged(new THREE.OctahedronGeometry(0.16, 0), darkFill, edgeStrong));
        return g;
      }
      case 'health': {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.15), solidRed));
        g.add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 0.15), solidRed));
        return g;
      }
    }
  };
  const pickups: Pickup[] = PADS.map((p) => {
    const y = groundAt(p.x, p.z, 50, 0.01);
    const pad = circle(0.85, edgeSoft);
    pad.position.set(p.x, y + 0.02, p.z);
    pad.visible = false;
    scene.add(pad);
    const item = pickupItem(p.kind);
    item.position.set(p.x, y + 0.9, p.z);
    item.visible = false;
    scene.add(item);
    return { kind: p.kind, x: p.x, z: p.z, y, respawn: p.respawn, timer: 0, item, pad };
  });

  // ---------- enemies ----------
  const shapeGeo: Record<EnemyDef['shape'], (r: number) => THREE.BufferGeometry> = {
    tetra: (r) => new THREE.TetrahedronGeometry(r, 0),
    icosa: (r) => new THREE.IcosahedronGeometry(r, 0),
    octa: (r) => new THREE.OctahedronGeometry(r, 0),
    dodeca: (r) => new THREE.DodecahedronGeometry(r, 0),
  };
  const enemyGeo = new Map<EnemyId, { body: THREE.BufferGeometry; edges: THREE.EdgesGeometry; shield: THREE.EdgesGeometry; core: THREE.BufferGeometry }>();
  for (const def of Object.values(ENEMIES)) {
    const body = shapeGeo[def.shape](def.r);
    enemyGeo.set(def.id, {
      body,
      edges: new THREE.EdgesGeometry(body),
      shield: new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(def.r * 1.5, 1)),
      core: new THREE.SphereGeometry(def.r * (def.id === 'brute' ? 0.24 : 0.27), 10, 8),
    });
  }
  const barGeo = new THREE.PlaneGeometry(1, 0.07);
  const barBgMat = new THREE.MeshBasicMaterial({ color: DIM_RED, transparent: true, opacity: 0.6, depthWrite: false });
  const barFgMat = new THREE.MeshBasicMaterial({ color: RED, depthWrite: false });

  const enemies: Enemy[] = [];
  const bolts: Bolt[] = [];
  const rockets: Rocket[] = [];
  const boltGeo = new THREE.OctahedronGeometry(0.17, 0);

  // ---------- game state ----------
  const player = {
    pos: new THREE.Vector3(0, 0, 14),
    vel: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    hp: 100,
    armor: 0,
    onGround: true,
    coyote: 0,
    jumpBuf: 0,
    bob: 0,
    bobAmt: 0,
    land: 0,
    shake: 0,
    kick: 0,
    roll: 0,
  };
  const game = {
    state: 'entering' as State,
    t: 0,
    tween: 0,
    wave: 0,
    queue: [] as { id: EnemyId; shielded: boolean }[],
    spawnTimer: 0,
    waveTimer: 1.5,
    inWave: false,
    score: 0,
    best: 0,
    combo: 0,
    comboTimer: 0,
    lastKill: -9,
    multi: 0,
    weapon: 'blaster' as WeaponId,
    weaponTimer: 0,
    cool: 0,
    switchT: 0,
    firing: false,
    helpShown: true,
    fov: camera.fov,
  };
  try {
    game.best = Number(localStorage.getItem('grid-arena-best')) || 0;
  } catch {
    /* storage can be blocked */
  }
  hud.set('best', String(game.best));

  const setState = (s: State) => {
    game.state = s;
    root.dataset.state = s;
  };

  // ---------- input ----------
  // Three ways to play, all live at once: mouse captured (pointer lock), mouse
  // free (the cursor still steers while it moves over the canvas), or keys
  // alone (arrows aim, right shift / F fire). Nothing has to be chosen.
  const keys = new Set<string>();
  const FIRE_KEYS = ['ShiftRight', 'KeyF'];
  const settings = loadSettings();
  audio.setVolume(settings.volume);
  hud.settings(settings, (s) => {
    audio.setVolume(s.volume);
    saveSettings(s);
  });
  let lockWanted = false;
  let turnHeld = 0;
  let usedKeysToAim = false;

  const locked = () => document.pointerLockElement === canvas;
  const syncLockHint = () => {
    root.dataset.locked = locked() ? 'yes' : usedKeysToAim ? 'keys' : 'no';
  };
  const lock = () => {
    lockWanted = true;
    try {
      const r = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      // Browsers refuse a lock that wasn't started by a click or key press.
      // That's fine: the free cursor still aims, and the next click captures it.
      r?.catch?.(() => {
        lockWanted = false;
        syncLockHint();
      });
    } catch {
      lockWanted = false;
    }
    syncLockHint();
  };
  const look = (dx: number, dy: number, k: number) => {
    if (Math.abs(dx) > 300 || Math.abs(dy) > 300) return; // spurious jump on lock
    player.yaw -= dx * k;
    player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - dy * k));
  };
  const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && /^(INPUT|BUTTON|SELECT|TEXTAREA)$/.test(t.tagName);

  const onKeyDown = (e: KeyboardEvent) => {
    if (game.state === 'play' && (e.code.startsWith('Arrow') || e.code === 'Space' || e.code.startsWith('Alt'))) e.preventDefault();
    if (e.repeat) return;
    if (game.state === 'play') keys.add(e.code);
    if (game.state === 'play' && (e.code.startsWith('Arrow') || FIRE_KEYS.includes(e.code)) && !usedKeysToAim) {
      usedKeysToAim = true;
      syncLockHint();
    }
    if (e.code === 'Space' && game.state === 'play') player.jumpBuf = JUMP_BUFFER;
    if (e.code === 'Escape' && game.state === 'play') pause();
    else if (e.code === 'KeyM') {
      audio.setMuted(!audio.muted());
      hud.set('sound', audio.muted() ? 'off' : 'on');
    } else if ((e.code === 'KeyR' || e.code === 'Enter') && game.state === 'over' && !isTyping(e.target)) restart();
    else if (e.code === 'Enter' && game.state === 'paused' && !isTyping(e.target)) resume();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
  };
  const onMouseDown = (e: MouseEvent) => {
    if (game.state !== 'play') return;
    // Any click in play captures the mouse if it isn't already (the launch
    // itself often can't, because it didn't come from a click).
    if (!locked()) lock();
    if (e.button === 0) game.firing = true;
  };
  const onMouseUp = () => {
    game.firing = false;
  };
  const onMouseMove = (e: MouseEvent) => {
    if (game.state !== 'play') return;
    // Captured: raw deltas. Free cursor: the same deltas, so plain hover
    // steers too (it stops at the screen edge; a click captures for good).
    look(e.movementX, e.movementY, SENS * settings.sens * (locked() ? 1 : 1.4));
  };
  const onLockChange = () => {
    syncLockHint();
    if (!locked() && lockWanted && game.state === 'play') pause();
  };
  const onBlur = () => {
    keys.clear();
    game.firing = false;
    if (game.state === 'play') pause();
  };
  const onVisibility = () => {
    if (document.hidden && game.state === 'play') pause();
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('blur', onBlur);
  document.addEventListener('pointerlockchange', onLockChange);
  document.addEventListener('visibilitychange', onVisibility);
  const noMenu = (e: Event) => e.preventDefault();
  canvas.addEventListener('contextmenu', noMenu);

  // ---------- helpers ----------
  const panOf = (p: THREE.Vector3) => {
    tmp3.subVectors(p, camera.position).normalize();
    const right = tmp2.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    return tmp3.dot(right) * 0.8;
  };
  const sfx = (name: SoundName, at?: THREE.Vector3, gain = 1, vary = 0) => {
    if (!at) return audio.play(name, { gain, vary });
    const d = at.distanceTo(player.pos);
    audio.play(name, { pan: panOf(at), gain: gain * Math.max(0.15, 1 - d / 60), vary });
  };
  const forward = () => tmp.set(0, 0, -1).applyEuler(camera.rotation).normalize().clone();

  const setWeapon = (id: WeaponId) => {
    if (game.weapon !== id) game.switchT = 1;
    game.weapon = id;
    const def = WEAPONS[id];
    game.weaponTimer = def.duration;
    for (const [k, g] of Object.entries(guns)) g.visible = k === id;
    muzzle.position.set(0, 0, guns[id].userData.muzzle as number);
    hud.weapon(id, def.label, Number.isFinite(def.duration));
    game.cool = Math.max(game.cool, 0.25);
  };

  // ---------- damage + scoring ----------
  const hurtPlayer = (dmg: number) => {
    if (game.state !== 'play' || dmg <= 0) return;
    const absorbed = Math.min(player.armor, dmg * (2 / 3));
    player.armor -= absorbed;
    player.hp = Math.max(0, player.hp - (dmg - absorbed));
    player.shake = Math.min(0.6, player.shake + dmg / 40);
    hud.hurt(dmg);
    sfx('hurt');
    if (player.hp <= 0) gameOver();
  };

  const killEnemy = (e: Enemy, scored: boolean, crit = false) => {
    const p = e.g.position;
    burst(p, e.def.id === 'brute' ? 140 : e.def.id === 'swarmer' ? 25 : 55, e.def.id === 'brute' ? 11 : 8);
    ring(p.x, p.z, e.def.id === 'brute' ? 2.5 : 1.4);
    scene.remove(e.g);
    e.edge.dispose();
    e.shieldMat?.dispose();
    const i = enemies.indexOf(e);
    if (i >= 0) enemies.splice(i, 1);
    if (!scored) return;
    sfx('kill', p, e.def.id === 'brute' ? 1.3 : 1, 0.08);

    const tags: string[] = [];
    let pts = e.def.score;
    if (crit) {
      pts += Math.round(e.def.score * 0.5);
      tags.push('HEADSHOT');
    }
    if (!player.onGround) {
      pts += 100;
      tags.push('AIRSHOT');
    }
    if (p.distanceTo(player.pos) > 28) {
      pts += 50;
      tags.push('LONG SHOT');
    }
    game.multi = game.t - game.lastKill < 0.25 ? game.multi + 1 : 1;
    if (game.multi > 1) {
      pts += 100 * (game.multi - 1);
      tags.push(`MULTI ×${game.multi}`);
    }
    game.lastKill = game.t;
    game.combo = game.comboTimer > 0 ? game.combo + 1 : 1;
    game.comboTimer = 3;
    const mult = 1 + Math.min(8, game.combo - 1) * 0.25;
    const total = Math.round(pts * mult);
    game.score += total;
    if (tags.length || mult > 1) hud.feed(tags.join(' · ') || 'CHAIN', total);
  };

  const damageEnemy = (e: Enemy, dmg: number, crit: boolean) => {
    if (e.shield > 0) {
      e.shield -= dmg;
      e.shieldFlash = 0.15;
      hud.hit(false);
      if (e.shield <= 0) {
        sfx('shieldBreak', e.g.position);
        burst(e.g.position, 40, 6, 1);
        if (e.shieldMesh) e.g.remove(e.shieldMesh);
        e.shieldMesh = null;
      } else sfx('shieldHit', e.g.position, 1, 0.1);
      return;
    }
    e.hp -= crit ? dmg * 2 : dmg;
    e.flash = 0.1;
    e.bar.visible = true;
    hud.hit(crit);
    if (e.hp <= 0) killEnemy(e, true, crit);
    else sfx(crit ? 'crit' : 'hit', undefined, 1, 0.1);
  };

  /** Ray vs every enemy (shield or body sphere). Sorted by distance. */
  const rayEnemies = (o: THREE.Vector3, d: THREE.Vector3, maxT: number) => {
    const hits: { e: Enemy; t: number; crit: boolean }[] = [];
    for (const e of enemies) {
      if (e.rise < 0.5) continue;
      const r = e.shield > 0 ? e.def.r * 1.5 : e.def.r;
      tmp.subVectors(e.g.position, o);
      const tc = tmp.dot(d);
      if (tc < 0) continue;
      const d2 = tmp.lengthSq() - tc * tc;
      if (d2 > r * r) continue;
      const t = tc - Math.sqrt(r * r - d2);
      if (t > maxT) continue;
      let crit = false;
      if (e.shield <= 0) {
        // core = weak spot: forgiving radius, it should feel earned not pixel-hunted
        tmp2.set(e.g.position.x, e.g.position.y + e.def.coreY, e.g.position.z).sub(o);
        const tcc = tmp2.dot(d);
        const cr = e.def.r * 0.27 * 1.8;
        crit = tcc > 0 && tmp2.lengthSq() - tcc * tcc < cr * cr;
      }
      hits.push({ e, t, crit });
    }
    return hits.sort((a, b) => a.t - b.t);
  };

  const muzzleWorld = () => muzzle.getWorldPosition(new THREE.Vector3());

  const fire = (def: WeaponDef) => {
    game.cool = def.cooldown;
    player.kick = Math.min(1.8, player.kick + def.kick);
    (flash.material as THREE.MeshBasicMaterial).opacity = 1;
    flash.scale.setScalar(def.id === 'shotgun' ? 2.2 : def.id === 'blaster' ? 1 : 1.6);
    sfx(def.sound, undefined, 1, 0.05);
    if (game.helpShown) {
      game.helpShown = false;
      hud.hideHelp();
    }
    const o = camera.position.clone();
    const base = forward();
    const from = muzzleWorld();

    if (def.kind === 'rocket') {
      const g = new THREE.Group();
      g.add(edged(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 6).rotateX(Math.PI / 2), darkFill, edgeStrong));
      g.position.copy(from);
      g.lookAt(from.clone().add(base));
      scene.add(g);
      // aim where the crosshair points, not along the barrel offset
      const aimT = Math.min(rayWorld(o, base, 200), rayEnemies(o, base, 200)[0]?.t ?? 200);
      const aimP = o.clone().addScaledVector(base, aimT);
      const v = aimP.sub(from).normalize().multiplyScalar(ROCKET.speed);
      rockets.push({ m: g, v, life: 4 });
      return;
    }

    if (def.kind === 'rail') {
      const worldT = rayWorld(o, base, 200);
      const hits = rayEnemies(o, base, worldT);
      const end = o.clone().addScaledVector(base, worldT);
      beam(from, end, 0.07, 0.45);
      for (let i = 0; i < 12; i++) burst(from.clone().lerp(end, Math.random()), 2, 1.5, 0.5);
      for (const h of hits) damageEnemy(h.e, def.damage, h.crit);
      burst(end, 14, 4);
      if (end.y < 0.05) ring(end.x, end.z, 0.9);
      return;
    }

    // hitscan, possibly many pellets: sum damage per enemy so one shot = one kill event
    const dealt = new Map<Enemy, { dmg: number; crit: boolean }>();
    for (let i = 0; i < def.pellets; i++) {
      const d = base.clone();
      if (def.spread > 0) {
        const a = Math.random() * Math.PI * 2;
        const s = Math.sqrt(Math.random()) * def.spread;
        const up = Math.abs(d.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
        const r1 = new THREE.Vector3().crossVectors(d, up).normalize();
        const r2 = new THREE.Vector3().crossVectors(d, r1).normalize();
        d.addScaledVector(r1, Math.cos(a) * s).addScaledVector(r2, Math.sin(a) * s).normalize();
      }
      const worldT = rayWorld(o, d, 160);
      const hit = rayEnemies(o, d, worldT)[0];
      const t = hit ? hit.t : worldT;
      const end = o.clone().addScaledVector(d, t);
      if (def.pellets === 1 || i % 2 === 0) beam(from, end, def.pellets > 1 ? 0.018 : 0.03, 0.08);
      burst(end, def.pellets > 1 ? 3 : 6, 3);
      if (hit) {
        const cur = dealt.get(hit.e) ?? { dmg: 0, crit: false };
        cur.dmg += def.damage;
        cur.crit = cur.crit || hit.crit;
        dealt.set(hit.e, cur);
      } else if (end.y < 0.05 && def.pellets === 1) ring(end.x, end.z, 0.45);
    }
    for (const [e, h] of dealt) {
      damageEnemy(e, h.dmg, h.crit);
      if (def.id === 'shotgun' && enemies.includes(e)) e.g.position.addScaledVector(tmp.copy(base).setY(0).normalize(), 0.8);
    }
  };

  const explode = (p: THREE.Vector3) => {
    sfx('explosion', p, 1, 0.06);
    burst(p, 90, 10, 3);
    if (p.y < 5) ring(p.x, p.z, 2.6);
    const m = new THREE.LineSegments(blastGeo, new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 1 }));
    m.position.copy(p);
    scene.add(m);
    blasts.push({ m, life: 0.4, radius: ROCKET.radius });
    for (const e of [...enemies]) {
      const d = e.g.position.distanceTo(p) - e.def.r;
      if (d < ROCKET.radius) damageEnemy(e, WEAPONS.rocket.damage * (1 - Math.max(0, d) / ROCKET.radius) + 1, false);
    }
    // rocket jumping: you are not exempt from your own blast
    tmp.set(player.pos.x, player.pos.y + 0.9, player.pos.z);
    const pd = tmp.distanceTo(p);
    if (pd < ROCKET.radius) {
      const f = 1 - pd / ROCKET.radius;
      const dir = tmp.sub(p).normalize();
      player.vel.addScaledVector(dir, ROCKET.selfKnock * f);
      player.vel.y += 5 * f;
      player.onGround = false;
      hurtPlayer(ROCKET.selfDamage * f);
    }
    player.shake = Math.min(0.7, player.shake + Math.max(0, 1 - pd / 25) * 0.5);
  };

  // ---------- enemies ----------
  const spawnEnemy = (id: EnemyId, shielded: boolean) => {
    const def = ENEMIES[id];
    let x = 0, z = 0;
    for (let tries = 0; tries < 30; tries++) {
      const side = Math.floor(Math.random() * 4);
      const t = (Math.random() * 2 - 1) * (ARENA_HALF - 3);
      const e = ARENA_HALF - 2;
      [x, z] = side === 0 ? [t, -e] : side === 1 ? [t, e] : side === 2 ? [-e, t] : [e, t];
      if (Math.hypot(x - player.pos.x, z - player.pos.z) > 22 && !inBox(tmp.set(x, 0.5, z))) break;
    }
    const geo = enemyGeo.get(id)!;
    const g = new THREE.Group();
    const edge = new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 1 });
    const body = new THREE.Mesh(geo.body, darkFill);
    body.scale.setScalar(0.97);
    g.add(body);
    g.add(new THREE.LineSegments(geo.edges, edge));
    const core = new THREE.Mesh(geo.core, solidRed);
    core.position.y = def.coreY;
    g.add(core);
    let shieldMesh: THREE.LineSegments | null = null;
    let shieldMat: THREE.LineBasicMaterial | null = null;
    const shield = (def.shield ?? 0) + (shielded ? ENEMY_SHIELD : 0);
    if (shield > 0) {
      shieldMat = new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 0.28 });
      shieldMesh = new THREE.LineSegments(geo.shield, shieldMat);
      g.add(shieldMesh);
    }
    const bar = new THREE.Group();
    const bg = new THREE.Mesh(barGeo, barBgMat);
    const fg = new THREE.Mesh(barGeo, barFgMat);
    fg.position.z = 0.001;
    bar.add(bg, fg);
    bar.scale.setScalar(Math.max(0.8, def.r * 1.4));
    bar.position.y = def.r * 1.7 + (shield > 0 ? def.r * 0.4 : 0);
    bar.visible = false;
    g.add(bar);
    g.position.set(x, -2, z);
    scene.add(g);
    ring(x, z, 0.8);
    enemies.push({
      def, g, edge, core, shieldMesh, shieldMat, bar, barFg: fg,
      hp: def.hp, shield, cool: 1.2 + Math.random() * 1.5, flash: 0, shieldFlash: 0, rise: 0,
      seed: Math.random() * 10, weaveDir: Math.random() < 0.5 ? -1 : 1, stuck: 0,
      lastPos: g.position.clone(), contactCool: 0,
    });
  };

  const simEnemies = (dt: number) => {
    const chest = tmp3.set(player.pos.x, player.pos.y + 1.0, player.pos.z).clone();
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const def = e.def;
      const p = e.g.position;
      const speedK = 1 + game.wave * 0.04;
      e.rise = Math.min(1, e.rise + dt * 1.4);
      const under = groundAt(p.x, p.z, p.y, def.r * 0.5);
      const hoverY = under + def.hover + Math.sin(game.t * 2 + e.seed) * (def.id === 'brute' ? 0.05 : 0.22);
      const targetY = e.rise < 1 ? -2 + (hoverY + 2) * e.rise : hoverY;
      p.y += (targetY - p.y) * Math.min(1, dt * 6);
      e.g.rotation.y += dt * (def.id === 'swarmer' ? 5 : def.id === 'brute' ? 0.4 : def.id === 'sentinel' ? 0.8 : 2.2);
      if (def.id !== 'brute') e.g.rotation.x += dt * 0.7;
      e.bar.quaternion.copy(camera.quaternion);
      // keep the bar upright in world space even though the body spins
      e.bar.quaternion.premultiply(e.g.quaternion.clone().invert());
      e.barFg.scale.x = Math.max(0, e.hp / def.hp);
      e.barFg.position.x = -(1 - e.barFg.scale.x) / 2;

      const dx = player.pos.x - p.x;
      const dz = player.pos.z - p.z;
      const dist = Math.hypot(dx, dz) || 1;
      const nx = dx / dist;
      const nz = dz / dist;
      if (e.rise > 0.6) {
        let sp = def.speed * speedK;
        if (def.ranged && def.ranged.keep > 0) {
          if (dist < def.ranged.keep - 2) sp = -sp * 0.6;
          else if (dist < def.ranged.keep + 2) sp = 0;
        }
        const weave = Math.sin(game.t * 1.3 + e.seed * 3) * 0.5 * e.weaveDir + (e.stuck > 0 ? e.weaveDir * 1.2 : 0);
        p.x += (nx * sp - nz * weave * def.speed) * dt;
        p.z += (nz * sp + nx * weave * def.speed) * dt;
        collide(p, def.r, p.y - def.r);
        for (const o of enemies) {
          if (o === e) continue;
          const ox = p.x - o.g.position.x;
          const oz = p.z - o.g.position.z;
          const min = def.r + o.def.r + 0.2;
          const d2 = ox * ox + oz * oz;
          if (d2 < min * min && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const k = ((min - d) / d) * 0.5;
            p.x += ox * k;
            p.z += oz * k;
          }
        }
        // unstick: if we barely moved for a while, swing wide the other way
        e.stuck -= dt;
        if (Math.floor(game.t * 2) !== Math.floor((game.t - dt) * 2)) {
          if (e.lastPos.distanceTo(p) < def.speed * 0.15 && sp > 0) {
            e.weaveDir *= -1;
            e.stuck = 1.2;
          }
          e.lastPos.copy(p);
        }
      }

      e.flash = Math.max(0, e.flash - dt);
      e.shieldFlash = Math.max(0, e.shieldFlash - dt);
      e.edge.color.copy(e.flash > 0 ? WHITE_HOT : RED);
      if (e.shieldMat) e.shieldMat.opacity = e.shieldFlash > 0 ? 0.95 : 0.22 + Math.sin(game.t * 6 + e.seed) * 0.06;
      e.core.scale.setScalar(1 + Math.sin(game.t * 8 + e.seed) * 0.2);
      e.contactCool -= dt;

      // contact
      const cd = p.distanceTo(chest);
      if (e.rise >= 1 && cd < def.r + 0.65 && e.contactCool <= 0) {
        hurtPlayer(def.contact);
        if (def.id === 'brute') {
          e.contactCool = 1;
          player.vel.x += nx * 9;
          player.vel.z += nz * 9;
          player.vel.y += 3;
          player.onGround = false;
        } else {
          killEnemy(e, false);
          continue;
        }
      }

      // ranged
      if (def.ranged && e.rise >= 1) {
        e.cool -= dt;
        if (e.cool <= 0 && dist < 36) {
          const from = tmp.set(p.x, p.y + def.coreY, p.z).clone();
          if (losClear(from, chest)) {
            e.cool = Math.max(1.1, def.ranged.every - game.wave * 0.08);
            const aim = chest.clone().sub(from).normalize();
            for (let k = 0; k < def.ranged.count; k++) {
              const off = (k - (def.ranged.count - 1) / 2) * def.ranged.spread;
              const v = aim.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), off).multiplyScalar(def.ranged.speed + game.wave * 0.35);
              const m = new THREE.Mesh(boltGeo, solidRed);
              m.position.copy(from);
              scene.add(m);
              bolts.push({ m, v, life: 5, dmg: def.ranged.damage });
            }
            sfx('enemyShot', from, 0.9, 0.08);
          } else e.cool = 0.4;
        }
      }
    }
  };

  // ---------- flow ----------
  const resetRun = () => {
    for (const e of [...enemies]) killEnemy(e, false);
    for (const b of bolts) scene.remove(b.m);
    bolts.length = 0;
    for (const r of rockets) scene.remove(r.m);
    rockets.length = 0;
    Object.assign(player, { hp: 100, armor: 0, yaw: 0, pitch: 0, onGround: true, kick: 0, shake: 0 });
    player.pos.set(0, 0, 14);
    player.vel.set(0, 0, 0);
    Object.assign(game, { wave: 0, inWave: false, queue: [], score: 0, combo: 0, comboTimer: 0, waveTimer: 1.2, cool: 0 });
    for (const pk of pickups) pk.timer = 0;
    setWeapon('blaster');
  };

  const fromPos = new THREE.Vector3();
  const fromQuat = new THREE.Quaternion();
  const playQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0, 'YXZ'));
  const idleQuat = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(new THREE.Vector3(...opts.pose.position), new THREE.Vector3(...opts.pose.target), new THREE.Vector3(0, 1, 0)),
  );
  const idlePos = new THREE.Vector3(...opts.pose.position);
  const idleFov = gridFov(window.innerWidth, window.innerHeight);

  camera.position.copy(idlePos);
  camera.quaternion.copy(idleQuat);
  fromPos.copy(idlePos);
  fromQuat.copy(idleQuat);
  resetRun();
  ring(0, 0, 2.2);
  lock();

  function pause() {
    if (game.state !== 'play') return;
    game.firing = false;
    keys.clear();
    setState('paused');
  }
  const resume = () => {
    setState('play');
    lock();
  };
  const restart = () => {
    resetRun();
    setState('play');
    lock();
  };
  function gameOver() {
    setState('over');
    lockWanted = false;
    if (document.pointerLockElement) document.exitPointerLock();
    game.best = Math.max(game.best, game.score);
    try {
      localStorage.setItem('grid-arena-best', String(game.best));
    } catch {
      /* ignore */
    }
    hud.set('overScore', String(game.score));
    hud.set('overWave', String(game.wave));
    hud.set('overBest', String(game.best));
    hud.set('best', String(game.best));
  }
  const leave = () => {
    if (game.state === 'exiting') return;
    lockWanted = false;
    if (document.pointerLockElement) document.exitPointerLock();
    fromPos.copy(camera.position);
    fromQuat.copy(camera.quaternion);
    game.tween = 0;
    holder.visible = false;
    for (const e of [...enemies]) killEnemy(e, false);
    setState('exiting');
  };
  hud.on('resume', resume);
  hud.on('retry', restart);
  hud.on('leave', leave);

  // ---------- simulation ----------
  const simPlayer = (dt: number) => {
    // look via arrows (with a short ramp, like Doom's turn acceleration)
    const alt = keys.has('AltLeft') || keys.has('AltRight');
    const turning = !alt && (keys.has('ArrowLeft') || keys.has('ArrowRight'));
    turnHeld = turning ? turnHeld + dt : 0;
    const ramp = Math.min(1, 0.35 + turnHeld * 2.5);
    if (!alt) {
      if (keys.has('ArrowLeft')) player.yaw += TURN_RATE * settings.turn * ramp * dt;
      if (keys.has('ArrowRight')) player.yaw -= TURN_RATE * settings.turn * ramp * dt;
    }
    if (keys.has('ArrowUp')) player.pitch = Math.min(1.45, player.pitch + PITCH_RATE * settings.turn * dt);
    if (keys.has('ArrowDown')) player.pitch = Math.max(-1.45, player.pitch - PITCH_RATE * settings.turn * dt);

    // wish direction: not normalised, so strafe-running is faster (Doom's SR50)
    let f = 0;
    let s = 0;
    if (keys.has('KeyW')) f += 1;
    if (keys.has('KeyS')) f -= 1;
    if (keys.has('KeyD') || keys.has('Period') || (alt && keys.has('ArrowRight'))) s += 1;
    if (keys.has('KeyA') || keys.has('Comma') || (alt && keys.has('ArrowLeft'))) s -= 1;
    const sy = Math.sin(player.yaw);
    const cy = Math.cos(player.yaw);
    const wx = -sy * f + cy * s;
    const wz = -cy * f - sy * s;
    const acc = player.onGround ? ACC_GROUND : ACC_AIR;
    const k = Math.min(1, acc * dt);
    player.vel.x += (wx * MOVE - player.vel.x) * k;
    player.vel.z += (wz * MOVE - player.vel.z) * k;
    player.roll += (s * -0.018 - player.roll) * Math.min(1, dt * 8);

    // jump with coyote time and a small input buffer
    player.coyote = player.onGround ? COYOTE : player.coyote - dt;
    player.jumpBuf -= dt;
    if (player.jumpBuf > 0 && player.coyote > 0) {
      player.vel.y = JUMP_V;
      player.onGround = false;
      player.coyote = 0;
      player.jumpBuf = 0;
      sfx('jump');
    }
    player.vel.y -= GRAVITY * dt;

    player.pos.x += player.vel.x * dt;
    player.pos.z += player.vel.z * dt;
    collide(player.pos, RAD, player.pos.y + STEP_UP);
    player.pos.y += player.vel.y * dt;

    const ground = groundAt(player.pos.x, player.pos.z, player.pos.y, RAD);
    if (player.pos.y <= ground) {
      if (!player.onGround && player.vel.y < -6) {
        player.land = Math.min(1, -player.vel.y / 14);
        sfx('land', undefined, player.land);
      }
      if (player.pos.y < ground - 0.01 && player.onGround) player.land = Math.max(player.land, 0.25); // step up
      player.pos.y = ground;
      player.vel.y = 0;
      player.onGround = true;
    } else if (player.onGround && player.vel.y <= 0 && player.pos.y - ground <= STEP_UP) {
      player.pos.y = ground; // walk down steps instead of hopping off them
      player.vel.y = 0;
    } else {
      player.onGround = false;
    }

    const hs = Math.hypot(player.vel.x, player.vel.z);
    player.bob += hs * dt * 0.95;
    player.bobAmt += ((player.onGround ? Math.min(1, hs / MOVE) : 0) - player.bobAmt) * Math.min(1, dt * 10);
    player.land = Math.max(0, player.land - dt * 3.5);
    player.shake = Math.max(0, player.shake - dt * 1.5);
    player.kick = Math.max(0, player.kick - dt * 7);
  };

  const simWorld = (dt: number) => {
    // weapons
    game.cool -= dt;
    game.switchT = Math.max(0, game.switchT - dt * 4);
    if (Number.isFinite(game.weaponTimer)) {
      game.weaponTimer -= dt;
      hud.weaponTimer(Math.max(0, game.weaponTimer / WEAPONS[game.weapon].duration));
      if (game.weaponTimer <= 0) {
        sfx('powerdown');
        setWeapon('blaster');
      }
    }
    const wantFire = game.firing || FIRE_KEYS.some((k) => keys.has(k));
    if (wantFire && game.cool <= 0 && game.switchT < 0.3) fire(WEAPONS[game.weapon]);

    // pickups
    for (const pk of pickups) {
      if (pk.timer > 0) {
        pk.timer -= dt;
        pk.item.visible = pk.timer <= 0;
        continue;
      }
      pk.item.visible = true;
      pk.item.rotation.y += dt * 1.6;
      pk.item.position.y = pk.y + 0.9 + Math.sin(game.t * 2.5 + pk.x) * 0.12;
      const near = Math.hypot(player.pos.x - pk.x, player.pos.z - pk.z) < 1.3 && Math.abs(player.pos.y - pk.y) < 1.6;
      if (!near) continue;
      if (pk.kind === 'health') {
        if (player.hp >= 100) continue;
        player.hp = Math.min(100, player.hp + 35);
        hud.feed('HEALTH', 0);
      } else if (pk.kind === 'shield') {
        if (player.armor >= 100) continue;
        player.armor = Math.min(100, player.armor + 50);
        hud.feed('SHIELD', 0);
      } else {
        setWeapon(pk.kind);
        hud.banner(WEAPONS[pk.kind].label, 1100);
      }
      sfx('pickup');
      pk.timer = pk.respawn;
      pk.item.visible = false;
      ring(pk.x, pk.z, 1);
    }

    // waves: clear one, collect the bonus, short breather, next
    if (enemies.length === 0 && game.queue.length === 0) {
      if (game.inWave) {
        game.inWave = false;
        game.waveTimer = 3;
        if (game.wave > 0) {
          const bonus = game.wave * 100;
          game.score += bonus;
          hud.feed(`WAVE ${game.wave} CLEARED`, bonus);
          player.hp = Math.min(100, player.hp + 20);
        }
      }
      game.waveTimer -= dt;
      if (game.waveTimer <= 0) {
        game.wave++;
        game.inWave = true;
        game.queue = waveSpawns(game.wave);
        game.spawnTimer = 0;
        hud.banner(`Wave ${game.wave}`);
        sfx('wave');
      }
    }
    if (game.queue.length > 0) {
      game.spawnTimer -= dt;
      if (game.spawnTimer <= 0) {
        const next = game.queue.shift()!;
        spawnEnemy(next.id, next.shielded);
        game.spawnTimer = next.id === 'swarmer' ? 0.12 : Math.max(0.3, 1.0 - game.wave * 0.06);
      }
    }

    game.comboTimer -= dt;
    if (game.comboTimer <= 0) game.combo = 0;

    simEnemies(dt);

    // enemy bolts
    const chestLow = player.pos.y + 0.2;
    const chestHigh = player.pos.y + 1.7;
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.m.position.addScaledVector(b.v, dt);
      b.m.rotation.y += dt * 10;
      b.life -= dt;
      const bp = b.m.position;
      const cyy = Math.max(chestLow, Math.min(chestHigh, bp.y));
      const hitP = Math.hypot(bp.x - player.pos.x, bp.z - player.pos.z, bp.y - cyy) < 0.55;
      if (hitP) hurtPlayer(b.dmg);
      if (hitP || b.life <= 0 || bp.y < 0 || inBox(bp) || Math.abs(bp.x) > ARENA_HALF + 2 || Math.abs(bp.z) > ARENA_HALF + 2) {
        burst(bp, 10, 3);
        scene.remove(b.m);
        bolts.splice(i, 1);
      }
    }

    // rockets
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      const step = r.v.clone().multiplyScalar(dt);
      r.m.position.add(step);
      r.life -= dt;
      const rp = r.m.position;
      if (Math.random() < 0.6) burst(rp, 1, 0.8, 0.3);
      let boom = r.life <= 0 || rp.y <= 0.05 || inBox(rp) || Math.abs(rp.x) > ARENA_HALF + 1 || Math.abs(rp.z) > ARENA_HALF + 1;
      if (!boom) {
        for (const e of enemies) {
          const rr = (e.shield > 0 ? e.def.r * 1.5 : e.def.r) + 0.2;
          if (e.rise > 0.5 && e.g.position.distanceToSquared(rp) < rr * rr) {
            boom = true;
            break;
          }
        }
      }
      if (boom) {
        scene.remove(r.m);
        rockets.splice(i, 1);
        explode(rp.clone());
      }
    }
  };

  // ---------- frame ----------
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  let acc = 0;
  let last = performance.now();
  let destroyed = false;

  const syncCamera = () => {
    const bobY = Math.sin(player.bob * 2) * 0.05 * player.bobAmt;
    camera.position.set(player.pos.x, player.pos.y + EYE + bobY - player.land * 0.22, player.pos.z);
    if (player.shake > 0) {
      camera.position.x += (Math.random() - 0.5) * player.shake * 0.35;
      camera.position.y += (Math.random() - 0.5) * player.shake * 0.35;
    }
    camera.rotation.set(player.pitch + player.kick * 0.012, player.yaw, player.roll);
    // weapon: Doom's figure-eight bob, kick back on fire, drop on switch
    const bx = Math.cos(player.bob) * 0.022 * player.bobAmt;
    const by = -Math.abs(Math.sin(player.bob)) * 0.02 * player.bobAmt;
    holder.position.set(bx, -0.2 + by - game.switchT * 0.3 - player.land * 0.05, -0.3 + player.kick * 0.03);
    holder.rotation.set(0.07 + player.kick * 0.09, 0, 0);
    const fm = flash.material as THREE.MeshBasicMaterial;
    fm.opacity = Math.max(0, fm.opacity - 0.25);
  };

  const updateHud = () => {
    hud.set('wave', String(game.wave));
    hud.set('left', String(enemies.length + game.queue.length));
    hud.set('score', String(game.score));
    hud.set('combo', game.combo > 1 ? `×${(1 + Math.min(8, game.combo - 1) * 0.25).toFixed(2).replace(/0$/, '')}` : '');
    hud.set('hp', String(Math.ceil(player.hp)));
    hud.width('hpBar', player.hp);
    hud.set('sh', String(Math.ceil(player.armor)));
    hud.width('shBar', player.armor);
  };

  const frame = (now: number) => {
    if (destroyed) return;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    game.t += dt;
    floorU.uTime.value += dt;

    const s = game.state;
    if (s === 'entering' || s === 'exiting') {
      game.tween = Math.min(1, game.tween + dt / (s === 'entering' ? ENTER_TIME : EXIT_TIME));
      const t = ease(game.tween);
      if (s === 'entering') {
        camera.position.lerpVectors(fromPos, tmp.set(player.pos.x, EYE, player.pos.z), t);
        camera.quaternion.slerpQuaternions(fromQuat, playQuat, t);
        camera.fov = idleFov + (PLAY_FOV - idleFov) * t;
        floorU.uFade.value = 0.03 - 0.008 * t;
        if (game.tween >= 1) {
          holder.visible = true;
          game.switchT = 1;
          setState('play');
        }
      } else {
        camera.position.lerpVectors(fromPos, idlePos, t);
        camera.quaternion.slerpQuaternions(fromQuat, idleQuat, t);
        camera.fov = game.fov + (idleFov - game.fov) * t;
        floorU.uFade.value = 0.022 + 0.008 * t;
        if (game.tween >= 1) finish();
      }
      camera.updateProjectionMatrix();
    } else if (s === 'play') {
      acc += dt;
      while (acc >= STEP) {
        simPlayer(STEP);
        simWorld(STEP);
        acc -= STEP;
        if (game.state !== 'play') break;
      }
      syncCamera();
      game.fov = camera.fov;
      updateHud();
    }

    // the world rises out of the grid on the way in, and sinks on the way out
    const up = s !== 'exiting';
    const rise = game.state === 'entering' ? game.tween * ENTER_TIME : 99;
    for (const b of boxes) {
      const target = up && rise > b.delay ? 1 : 0.001;
      b.group.scale.y += (target - b.group.scale.y) * Math.min(1, dt * 4);
      b.group.visible = b.group.scale.y > 0.002;
    }
    for (const pk of pickups) {
      pk.pad.visible = up && rise > 1;
      if (!up) pk.item.visible = false;
    }
    fenceMat.opacity += ((up ? 0.55 : 0) - fenceMat.opacity) * Math.min(1, dt * 3);

    // effects keep running in every state so bursts finish
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i];
      b.life -= dt;
      const f = Math.max(0, b.life / b.max);
      (b.m.material as THREE.MeshBasicMaterial).opacity = f;
      b.m.scale.x = b.m.scale.y = b.width * (0.4 + 0.6 * f);
      if (b.life <= 0) {
        scene.remove(b.m);
        (b.m.material as THREE.Material).dispose();
        beams.splice(i, 1);
      }
    }
    for (let i = blasts.length - 1; i >= 0; i--) {
      const b = blasts[i];
      b.life -= dt;
      const f = 1 - b.life / 0.4;
      b.m.scale.setScalar(0.3 + b.radius * Math.sqrt(f));
      (b.m.material as THREE.LineBasicMaterial).opacity = Math.max(0, 1 - f);
      if (b.life <= 0) {
        scene.remove(b.m);
        (b.m.material as THREE.Material).dispose();
        blasts.splice(i, 1);
      }
    }
    let live = false;
    for (let i = 0; i < SPARKS; i++) {
      if (sparkLife[i] <= 0) continue;
      live = true;
      sparkLife[i] -= dt;
      if (sparkLife[i] <= 0) {
        sparkPos[i * 3 + 1] = -999;
        continue;
      }
      sparkVel[i * 3 + 1] -= 18 * dt;
      sparkPos[i * 3] += sparkVel[i * 3] * dt;
      sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
      sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
      if (sparkPos[i * 3 + 1] < 0.02) {
        sparkPos[i * 3 + 1] = 0.02;
        sparkVel[i * 3 + 1] *= -0.35;
        sparkVel[i * 3] *= 0.7;
        sparkVel[i * 3 + 2] *= 0.7;
      }
    }
    if (live) sparkGeo.attributes.position.needsUpdate = true;

    floorU.uCam.value.copy(camera.position);
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(frame);

  // ---------- teardown ----------
  let finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    root.classList.remove('arena-in');
    window.setTimeout(() => {
      handle.destroy();
      opts.onExit();
    }, 350);
  }

  const handle: ArenaHandle = {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('visibilitychange', onVisibility);
      if (document.pointerLockElement) document.exitPointerLock();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      audio.close();
      root.remove();
      delete (window as unknown as { __arena?: unknown }).__arena;
    },
  };

  // Hook for automated checks.
  (window as unknown as { __arena?: unknown }).__arena = {
    get state() {
      return game.state;
    },
    game,
    player,
    enemies: () => enemies.map((e) => ({ id: e.def.id, pos: e.g.position.clone(), shield: e.shield, hp: e.hp, coreY: e.def.coreY })),
    setWeapon,
    spawn: spawnEnemy,
    leave,
    idle: IDLE_POSE,
  };

  return handle;
}
