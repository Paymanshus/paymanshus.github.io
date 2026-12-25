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
import { createArenaMusic } from './music';
import {
  ARENA_HALF,
  BOSS,
  CHAIN_DROP,
  CHAIN_TIERS,
  ENEMIES,
  ENEMY_SHIELD,
  MAP,
  MAX_DROPS,
  PADS,
  POWERS,
  POWER_DROP_LIFE,
  RAMP,
  ROCKET,
  SHIELDED_SCORE,
  WEAPONS,
  waveSpawns,
  type EnemyDef,
  type EnemyId,
  type PickupKind,
  type PowerId,
  type Spawn,
  type WeaponDef,
  type WeaponId,
} from './content';
import { createHud, newStats, type Records } from './hud';
import { LESSONS, POWER_ICONS, type MedalId } from './icons';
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
const LESSON_MIN = 1.4; // each control stays up at least this long
const LESSON_MAX = 6; // and moves on by itself after this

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
  /** Boss only: spinning parts, attack phase, ring and summon timers. */
  parts: THREE.Object3D[];
  maxHp: number;
  maxShield: number;
  /** Score multiplier: shielded enemies are worth more. */
  worth: number;
  phase: number;
  ringT: number;
  summonT: number;
};

/** Where a hit came from, so kills can be credited to a weapon and a shot. */
type Src = { shot: number; weapon: WeaponId };

type Bolt = { m: THREE.Mesh; v: THREE.Vector3; life: number; dmg: number };
type Rocket = { m: THREE.Group; v: THREE.Vector3; life: number; src: Src; k: number };
type Beam = { m: THREE.Mesh; life: number; max: number; width: number };
type Blast = { m: THREE.LineSegments; life: number; radius: number };
type Drop = { id: PowerId; g: THREE.Group; life: number; y: number };
type Pickup = { kind: PickupKind; x: number; z: number; y: number; respawn: number; timer: number; wait: number; item: THREE.Group; pad: THREE.LineLoop; dial: THREE.Mesh };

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

  const settings = loadSettings();
  const audio = createArenaAudio();
  const music = createArenaMusic(audio.bus);
  const applySound = () => {
    audio.setVolume(settings.volume);
    audio.setOn(settings.sounds);
    music.setOn(settings.music);
    hud.switches(settings);
  };
  applySound();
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
  const DIAL_SEGS = 48;
  const dialMat = new THREE.MeshBasicMaterial({ color: RED, side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false });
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
    // while the pad recharges, this ring fills in clockwise
    const dial = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.85, DIAL_SEGS, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).scale(1, 1, -1), dialMat);
    dial.position.set(p.x, y + 0.03, p.z);
    dial.visible = false;
    scene.add(dial);
    return { kind: p.kind, x: p.x, z: p.z, y, respawn: p.respawn, timer: 0, wait: 1, item, pad, dial };
  });

  // ---------- power drops ----------
  // A solid icon on a dark plate that always faces you, in a turning hexagon,
  // standing in a column of light so a drop reads from across the arena.
  const iconMat = new THREE.MeshBasicMaterial({ color: RED, side: THREE.DoubleSide });
  const plateMat = new THREE.MeshBasicMaterial({ color: 0x0a0202, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
  const beamMat = new THREE.MeshBasicMaterial({ color: RED, side: THREE.DoubleSide, vertexColors: true, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false });
  const beamCol = new THREE.CylinderGeometry(0.22, 0.4, 9, 6, 1, true).translate(0, 3.35, 0);
  {
    // bright at the foot, gone at the top (additive, so black is nothing)
    const pos = beamCol.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) col.fill(pos.getY(i) < 0 ? 1 : 0, i * 3, i * 3 + 3);
    beamCol.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const plateGeo = new THREE.CircleGeometry(0.82, 6);
  const powerGeo = new Map<PowerId, THREE.BufferGeometry>();
  for (const id of Object.keys(POWERS) as PowerId[]) {
    const { solid, holes = [] } = POWER_ICONS[id];
    const at = (p: [number, number][]) => p.map(([x, y]) => new THREE.Vector2((x - 12) / 22, (12 - y) / 22));
    const shapes = solid.map((p) => new THREE.Shape(at(p)));
    for (const h of holes) shapes[0].holes.push(new THREE.Path(at(h)));
    powerGeo.set(id, new THREE.ShapeGeometry(shapes));
  }
  /** children[0] turns to face you; its second child, the frame, spins. */
  const powerItem = (id: PowerId) => {
    const g = new THREE.Group();
    const face = new THREE.Group();
    const icon = new THREE.Mesh(powerGeo.get(id)!, iconMat);
    icon.position.z = 0.04;
    const frame = circle(0.95, edgeStrong, 6).rotateX(Math.PI / 2);
    const frameSpin = new THREE.Group();
    frameSpin.add(frame);
    face.add(icon, frameSpin, new THREE.Mesh(plateGeo, plateMat));
    g.add(face, new THREE.Mesh(beamCol, beamMat));
    const foot = circle(0.95, edgeSoft, 6);
    foot.position.y = -1.15;
    g.add(foot);
    return g;
  };
  const drops: Drop[] = [];
  const pickPower = (): PowerId => {
    const ids = Object.keys(POWERS) as PowerId[];
    let r = Math.random() * ids.reduce((a, id) => a + POWERS[id].weight, 0);
    for (const id of ids) {
      r -= POWERS[id].weight;
      if (r <= 0) return id;
    }
    return 'triple';
  };
  const dropPower = (at: THREE.Vector3, id: PowerId = pickPower()) => {
    if (drops.length >= MAX_DROPS) return;
    const x = Math.max(-ARENA_HALF + 1, Math.min(ARENA_HALF - 1, at.x));
    const z = Math.max(-ARENA_HALF + 1, Math.min(ARENA_HALF - 1, at.z));
    const y = groundAt(x, z, Math.max(0, at.y - 0.5), 0.01);
    const g = powerItem(id);
    g.position.set(x, y + 1, z);
    scene.add(g);
    drops.push({ id, g, life: POWER_DROP_LIFE, y });
    ring(x, z, 1.2);
  };

  // ---------- enemies ----------
  const shapeGeo: Record<EnemyDef['shape'], (r: number) => THREE.BufferGeometry> = {
    tetra: (r) => new THREE.TetrahedronGeometry(r, 0),
    icosa: (r) => new THREE.IcosahedronGeometry(r, 0),
    octa: (r) => new THREE.OctahedronGeometry(r, 0),
    dodeca: (r) => new THREE.DodecahedronGeometry(r, 0),
    boss: (r) => new THREE.IcosahedronGeometry(r, 1),
  };
  const enemyGeo = new Map<EnemyId, { body: THREE.BufferGeometry; edges: THREE.EdgesGeometry; shield: THREE.EdgesGeometry; core: THREE.BufferGeometry }>();
  for (const def of Object.values(ENEMIES)) {
    const body = shapeGeo[def.shape](def.r);
    enemyGeo.set(def.id, {
      body,
      edges: new THREE.EdgesGeometry(body),
      shield: new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(def.r * 1.5, 1)),
      core: new THREE.SphereGeometry(def.r * (def.id === 'brute' ? 0.24 : 0.27), 12, 10),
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
    queue: [] as Spawn[],
    spawnTimer: 0,
    waveTimer: 1.5,
    inWave: false,
    score: 0,
    chain: 0,
    lastKill: -9,
    multi: 0,
    shot: 0,
    /** Kills per shot id, for collaterals. Only the last few shots matter. */
    shotKills: new Map<number, number>(),
    hitShots: new Set<number>(),
    powers: { triple: 0, invuln: 0, haste: 0, leech: 0, ghost: 0 } as Record<PowerId, number>,
    slowmo: 0,
    waveHits: 0,
    pausedAt: 0,
    board: false,
    boardT: 0,
    bossName: null as string | null,
    /** Test hook only: enemies hold still. */
    freeze: false,
    weapon: 'blaster' as WeaponId,
    weaponTimer: 0,
    cool: 0,
    switchT: 0,
    firing: false,
    /** First-launch controls: which lesson is up, for how long, and whether it's been done. */
    lesson: 0,
    lessonT: 0,
    lessonDone: false,
    fov: camera.fov,
  };
  let stats = newStats();
  const records: Records = { score: 0, wave: 0, kills: 0, chain: 0 };
  try {
    Object.assign(records, JSON.parse(localStorage.getItem('grid-arena-records') || '{}'));
    records.score = Math.max(records.score, Number(localStorage.getItem('grid-arena-best')) || 0);
  } catch {
    /* storage can be blocked */
  }
  hud.set('best', records.score.toLocaleString('en-US'));

  const setState = (s: State) => {
    game.state = s;
    root.dataset.state = s;
    syncMusic();
  };
  /** The drone everywhere except inside a wave. A new wave starts its track over. */
  function syncMusic(newWave = false) {
    if (game.state === 'exiting') music.play('off', { fade: EXIT_TIME });
    else if (game.state === 'play' && game.inWave) music.play('fight', { fade: newWave ? 0.05 : 0.4, restart: newWave });
    else music.play('calm', { fade: 1.2 });
  }

  // ---------- input ----------
  // Three ways to play, all live at once: mouse captured (pointer lock), mouse
  // free (the cursor still steers while it moves over the canvas), or keys
  // alone (arrows aim, right shift / F fire). Nothing has to be chosen.
  const keys = new Set<string>();
  const FIRE_KEYS = ['ShiftRight', 'KeyF'];
  const saveSound = () => {
    applySound();
    saveSettings(settings);
  };
  hud.settings(settings, saveSound);
  let lockWanted = false;
  let turnHeld = 0;
  let usedKeysToAim = false;

  const locked = () => document.pointerLockElement === canvas;
  const syncLockHint = () => {
    root.dataset.locked = locked() ? 'yes' : usedKeysToAim ? 'keys' : 'no';
  };
  const lock = () => {
    // Drop focus from whatever was clicked last (the page's Play button, a
    // slider), or it swallows Enter and R for someone playing on keys alone.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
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
    if (game.state === 'play' && (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Alt'))) e.preventDefault();
    if (e.repeat) return;
    if (game.state === 'play') keys.add(e.code);
    if (game.state === 'play' && (e.code.startsWith('Arrow') || FIRE_KEYS.includes(e.code)) && !usedKeysToAim) {
      usedKeysToAim = true;
      syncLockHint();
    }
    if (e.code === 'Space' && game.state === 'play') player.jumpBuf = JUMP_BUFFER;
    if (e.code === 'Tab' && game.state === 'play') showBoard(true);
    if (e.code === 'Escape' && game.state === 'play') pause();
    // Esc toggles. Some browsers deliver the Esc that released the mouse
    // after the pause it caused, so ignore an Esc right after pausing.
    else if (e.code === 'Escape' && game.state === 'paused' && game.t - game.pausedAt > 0.3) resume();
    else if (e.code === 'KeyM') {
      settings.music = settings.sounds = !(settings.music || settings.sounds);
      saveSound();
    } else if ((e.code === 'KeyR' || e.code === 'Enter') && game.state === 'over' && !isTyping(e.target)) restart();
    else if (e.code === 'Enter' && game.state === 'paused' && !isTyping(e.target)) resume();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
    if (e.code === 'Tab') showBoard(false);
  };
  function showBoard(on: boolean) {
    game.board = on;
    root.dataset.board = on ? 'on' : 'off';
    if (on) {
      game.boardT = 0;
      syncStats();
      hud.board(stats, records);
    }
  }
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
    showBoard(false);
    game.firing = false;
    if (game.state === 'play') pause();
  };
  const onVisibility = () => {
    music.setHidden(document.hidden);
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
    if (name === 'explosion' && settings.sounds) music.duck();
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
  const MULTI_WINDOW = 1.1;
  const MULTI_PTS = [0, 0, 150, 300, 500];
  const tierOf = (c: number) => {
    let t = 0;
    CHAIN_TIERS.forEach((x, i) => {
      if (c >= x.at) t = i;
    });
    return t;
  };
  const chainHud = (event?: 'up' | 'tier' | 'broken') => {
    const t = tierOf(game.chain);
    const cur = CHAIN_TIERS[t];
    const next = CHAIN_TIERS[t + 1];
    hud.chain(game.chain, cur.mult, next ? (game.chain - cur.at) / (next.at - cur.at) : 1, event);
  };

  /** `self`: your own rocket. It still hurts, but it doesn't break the chain. */
  const hurtPlayer = (dmg: number, self = false) => {
    if (game.state !== 'play' || dmg <= 0) return;
    if (game.powers.invuln > 0) {
      sfx('shieldHit', undefined, 0.6, 0.1);
      return;
    }
    dmg *= self ? 1 : RAMP.damage(game.wave);
    const absorbed = Math.min(player.armor, dmg * (2 / 3));
    player.armor -= absorbed;
    player.hp = Math.max(0, player.hp - (dmg - absorbed));
    player.shake = Math.min(0.6, player.shake + dmg / 40);
    stats.damageTaken += dmg;
    hud.hurt(dmg);
    sfx('hurt');
    if (!self) {
      stats.hitsTaken++;
      game.waveHits++;
      if (game.chain >= CHAIN_TIERS[1].at) {
        hud.feed(`Chain broken at ${game.chain}`, 0);
        sfx('powerdown', undefined, 0.7);
      }
      if (game.chain > 0) {
        game.chain = 0;
        chainHud('broken');
      }
    }
    if (player.hp <= 0) gameOver();
  };

  let lastMedal = -1;
  /** Medals are the game telling you that was good: icon, name, and a tick. */
  const medal = (id: MedalId) => {
    stats.medals[id] = (stats.medals[id] ?? 0) + 1;
    hud.medal(id);
    // several medals can land on one kill: one tick, not a pile of them
    if (game.t - lastMedal > 0.08) sfx('medal', undefined, 1, 0.04);
    lastMedal = game.t;
  };

  /** `src` null: removed without credit (contact, reset, leaving). */
  const killEnemy = (e: Enemy, src: Src | null, crit = false) => {
    const p = e.g.position;
    const big = e.def.id === 'boss' ? 2 : e.def.id === 'brute' ? 1 : 0;
    burst(p, big === 2 ? 320 : big ? 140 : e.def.id === 'swarmer' ? 25 : 55, big === 2 ? 16 : big ? 11 : 8);
    ring(p.x, p.z, big === 2 ? 4 : big ? 2.5 : 1.4);
    scene.remove(e.g);
    e.edge.dispose();
    e.shieldMat?.dispose();
    const i = enemies.indexOf(e);
    if (i >= 0) enemies.splice(i, 1);
    if (e.def.id === 'boss' && !enemies.some((o) => o.def.id === 'boss')) {
      game.bossName = null;
      hud.boss(null);
    }
    if (!src) return;
    sfx(big === 2 ? 'explosion' : 'kill', p, big ? 1.3 : 1, 0.08);
    hud.kill();
    stats.kills++;
    stats.byType[e.def.id]++;
    stats.byWeapon[src.weapon]++;

    let pts = Math.round(e.def.score * e.worth);
    if (crit) {
      pts += Math.round(e.def.score * 0.5);
      medal('core');
    }
    if (!player.onGround) {
      pts += 100;
      medal('air');
    }
    if (p.distanceTo(player.pos) > 28) {
      pts += 50;
      medal('long');
    }
    // one rail slug through several bodies: rare, so it pays big
    const sameShot = (game.shotKills.get(src.shot) ?? 0) + 1;
    game.shotKills.set(src.shot, sameShot);
    if (sameShot >= 2 && src.weapon === 'rail') {
      pts += 400 * (sameShot - 1);
      medal('collateral');
    }
    // kills close together in time
    game.multi = stats.time - game.lastKill < MULTI_WINDOW ? game.multi + 1 : 1;
    game.lastKill = stats.time;
    if (game.multi >= 2) {
      pts += MULTI_PTS[game.multi] ?? 200 * (game.multi - 1);
      medal(game.multi === 2 ? 'double' : game.multi === 3 ? 'triple' : game.multi === 4 ? 'quad' : 'multi');
    }

    // the chain sets the multiplier
    const before = tierOf(game.chain);
    game.chain++;
    stats.bestChain = Math.max(stats.bestChain, game.chain);
    const tier = tierOf(game.chain);
    const mult = CHAIN_TIERS[tier].mult;
    const total = Math.round(pts * mult);
    game.score += total;
    if (tier > before) {
      hud.banner(`Chain ×${mult}`, 1200, `${game.chain} kills without a hit`);
      sfx('pickup', undefined, 0.7);
      chainHud('tier');
    } else chainHud('up');

    if (game.chain % CHAIN_DROP === 0) {
      dropPower(p);
      hud.feed(`Chain ${game.chain} · power drop`, 0, true);
    } else if (Math.random() < e.def.drop) dropPower(p);
    if (big === 2) dropPower(tmp.copy(p).add(tmp2.set(2, 0, 0)));
    if (game.powers.leech > 0) player.hp = Math.min(100, player.hp + 6);
    hud.points(total);

    // the last kill of a wave lands in slow motion
    if (game.inWave && enemies.length === 0 && game.queue.length === 0) {
      game.slowmo = big === 2 ? 1.9 : 1.1;
      sfx('slowmo');
    }
  };

  const damageEnemy = (e: Enemy, dmg: number, crit: boolean, src: Src) => {
    if (e.hp <= 0 || !enemies.includes(e)) return;
    if (src.shot >= 0 && !game.hitShots.has(src.shot)) {
      game.hitShots.add(src.shot);
      stats.shotsHit++;
    }
    if (e.shield > 0) {
      // shields soak first; what's left goes through
      const take = Math.min(e.shield, dmg);
      e.shield -= take;
      dmg -= take;
      e.shieldFlash = 0.15;
      if (e.shield <= 0) {
        e.shield = 0;
        sfx('shieldBreak', e.g.position);
        burst(e.g.position, 40, 6, 1);
        if (e.shieldMesh) e.shieldMesh.visible = false;
      } else sfx('shieldHit', e.g.position, 1, 0.1);
      if (dmg <= 1e-3) {
        hud.hit(false);
        return;
      }
      crit = false;
    }
    e.hp -= crit ? dmg * 2 : dmg;
    e.flash = 0.1;
    e.bar.visible = e.def.id !== 'boss';
    hud.hit(crit);
    if (e.hp <= 0) killEnemy(e, src, crit);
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
      const d2 = tmp.lengthSq() - tc * tc;
      let t = tc >= 0 && d2 <= r * r ? tc - Math.sqrt(r * r - d2) : Infinity;
      let crit = false;
      if (e.shield <= 0 && e.def.core) {
        // the exposed core: forgiving radius, it should feel earned not pixel-hunted
        tmp2.set(e.g.position.x, e.g.position.y + e.def.coreY, e.g.position.z).sub(o);
        const tcc = tmp2.dot(d);
        const cr = e.def.r * 0.27 * 1.8;
        const cd2 = tmp2.lengthSq() - tcc * tcc;
        crit = tcc > 0 && cd2 < cr * cr;
        // the boss's core hangs below its body, so it is a target of its own
        if (crit) t = Math.min(t, tcc - Math.sqrt(cr * cr - cd2));
      }
      if (t > maxT) continue;
      hits.push({ e, t, crit });
    }
    return hits.sort((a, b) => a.t - b.t);
  };

  const muzzleWorld = () => muzzle.getWorldPosition(new THREE.Vector3());

  const fire = (def: WeaponDef) => {
    const shot = ++game.shot;
    game.shotKills.delete(shot - 30);
    game.hitShots.delete(shot - 30);
    stats.shots++;
    const src: Src = { shot, weapon: def.id };
    const k = game.powers.triple > 0 ? 3 : 1;
    game.cool = def.cooldown / (game.powers.haste > 0 ? 1.6 : 1);
    player.kick = Math.min(1.8, player.kick + def.kick);
    (flash.material as THREE.MeshBasicMaterial).opacity = 1;
    flash.scale.setScalar((def.id === 'shotgun' ? 2.2 : def.id === 'blaster' ? 1 : 1.6) * (k > 1 ? 1.5 : 1));
    sfx(def.sound, undefined, 1, 0.05);
    const o = camera.position.clone();
    const base = forward();
    const from = muzzleWorld();
    const wide = k > 1 ? 1.8 : 1;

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
      rockets.push({ m: g, v, life: 4, src, k });
      return;
    }

    if (def.kind === 'rail') {
      const worldT = rayWorld(o, base, 200);
      const hits = rayEnemies(o, base, worldT);
      const end = o.clone().addScaledVector(base, worldT);
      beam(from, end, 0.07 * wide, 0.45);
      for (let i = 0; i < 12; i++) burst(from.clone().lerp(end, Math.random()), 2, 1.5, 0.5);
      for (const h of hits) damageEnemy(h.e, def.damage * k, h.crit, src);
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
      if (def.pellets === 1 || i % 2 === 0) beam(from, end, (def.pellets > 1 ? 0.018 : 0.03) * wide, 0.08);
      burst(end, def.pellets > 1 ? 3 : 6, 3);
      if (hit) {
        const cur = dealt.get(hit.e) ?? { dmg: 0, crit: false };
        cur.dmg += def.damage * k;
        cur.crit = cur.crit || hit.crit;
        dealt.set(hit.e, cur);
      } else if (end.y < 0.05 && def.pellets === 1) ring(end.x, end.z, 0.45);
    }
    for (const [e, h] of dealt) {
      damageEnemy(e, h.dmg, h.crit, src);
      if (def.id === 'shotgun' && enemies.includes(e) && !e.def.heavy) e.g.position.addScaledVector(tmp.copy(base).setY(0).normalize(), 0.8);
    }
  };

  const explode = (p: THREE.Vector3, src: Src, k: number) => {
    sfx('explosion', p, 1, 0.06);
    burst(p, 90, 10, 3);
    if (p.y < 5) ring(p.x, p.z, 2.6);
    const m = new THREE.LineSegments(blastGeo, new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 1 }));
    m.position.copy(p);
    scene.add(m);
    blasts.push({ m, life: 0.4, radius: ROCKET.radius });
    for (const e of [...enemies]) {
      const d = e.g.position.distanceTo(p) - e.def.r;
      if (d < ROCKET.radius) damageEnemy(e, (WEAPONS.rocket.damage * (1 - Math.max(0, d) / ROCKET.radius) + 1) * k, false, src);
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
      hurtPlayer(ROCKET.selfDamage * f, true);
    }
    player.shake = Math.min(0.7, player.shake + Math.max(0, 1 - pd / 25) * 0.5);
  };

  // ---------- enemies ----------
  const spawnPoint = () => {
    let x = 0, z = 0;
    for (let tries = 0; tries < 30; tries++) {
      const side = Math.floor(Math.random() * 4);
      const t = (Math.random() * 2 - 1) * (ARENA_HALF - 3);
      const e = ARENA_HALF - 2;
      [x, z] = side === 0 ? [t, -e] : side === 1 ? [t, e] : side === 2 ? [-e, t] : [e, t];
      if (Math.hypot(x - player.pos.x, z - player.pos.z) > 22 && !inBox(tmp.set(x, 0.5, z))) break;
    }
    return { x, z };
  };

  const spawnEnemy = (id: EnemyId, shielded: boolean, at = spawnPoint()) => {
    const def = ENEMIES[id];
    const { x, z } = at;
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
    const parts: THREE.Object3D[] = [];
    if (id === 'boss') {
      // an inner counter-spinning shell and three orbiting plates
      const inner = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(def.r * 0.62, 0)), edge);
      g.add(inner);
      parts.push(inner);
      const orbit = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const plate = edged(new THREE.TetrahedronGeometry(0.45, 0), darkFill, edge);
        plate.position.set(Math.cos((k / 3) * Math.PI * 2) * def.r * 1.25, 0, Math.sin((k / 3) * Math.PI * 2) * def.r * 1.25);
        orbit.add(plate);
      }
      g.add(orbit);
      parts.push(orbit);
    }
    const bossScale = id === 'boss' ? 1 + Math.max(0, Math.floor((game.wave - 1) / 10)) * 0.5 : 1;
    const shield = ((def.shield ?? 0) + (shielded ? ENEMY_SHIELD : 0)) * bossScale;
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
      hp: def.hp * bossScale, shield, cool: 1.2 + Math.random() * 1.5, flash: 0, shieldFlash: 0, rise: 0,
      seed: Math.random() * 10, weaveDir: Math.random() < 0.5 ? -1 : 1, stuck: 0,
      lastPos: g.position.clone(), contactCool: 0,
      parts, maxHp: def.hp * bossScale, maxShield: Math.max(shield, 1), worth: shielded ? SHIELDED_SCORE : 1, phase: 0, ringT: 3, summonT: BOSS.summonEvery,
    });
    if (id === 'boss') {
      game.bossName = def.label;
      ring(x, z, 4);
      sfx('launch');
    }
  };

  /** A pack spawns tight together and charges as a line: rail bait. */
  const spawnPack = (size: number, at = spawnPoint()) => {
    for (let k = 0; k < size; k++) {
      const a = (k / size) * Math.PI * 2;
      spawnEnemy('swarmer', false, { x: at.x + Math.cos(a) * 1.3, z: at.z + Math.sin(a) * 1.3 });
    }
  };

  const fireBolt = (from: THREE.Vector3, v: THREE.Vector3, dmg: number) => {
    const m = new THREE.Mesh(boltGeo, solidRed);
    m.position.copy(from);
    scene.add(m);
    bolts.push({ m, v, life: 5, dmg });
  };

  /** Overseer: three phases by health. Rings of bolts, packs from phase two, shield comes back each phase. */
  const simBoss = (e: Enemy, dt: number, dist: number) => {
    const p = e.g.position;
    const frac = e.hp / e.maxHp;
    const phase = frac > 0.66 ? 0 : frac > 0.33 ? 1 : 2;
    if (phase > e.phase) {
      e.phase = phase;
      e.shield = e.maxShield = BOSS.regenShield;
      if (e.shieldMesh) e.shieldMesh.visible = true;
      hud.banner(`${e.def.label} · phase ${phase + 1}`, 1400);
      sfx('wave');
      burst(p, 80, 9, 2);
      e.ringT = 1.2;
    }
    e.parts[0].rotation.y -= dt * (1.2 + phase * 0.8);
    e.parts[0].rotation.x += dt * 0.6;
    e.parts[1].rotation.y += dt * (0.9 + phase * 0.6);
    if (e.rise < 1) return;
    // ring of bolts, timed to arrive at your legs: jump it or find the gap
    e.ringT -= dt;
    if (e.ringT <= 0) {
      e.ringT = BOSS.ringEvery[phase];
      const count = BOSS.ringCount[phase];
      const y0 = p.y - 0.4;
      const vy = ((player.pos.y + BOSS.ringAim - y0) / Math.max(1, dist)) * BOSS.ringSpeed;
      const off = Math.random() * Math.PI * 2;
      for (let k = 0; k < count; k++) {
        const a = off + (k / count) * Math.PI * 2;
        fireBolt(tmp.set(p.x, y0, p.z), new THREE.Vector3(Math.cos(a) * BOSS.ringSpeed, vy, Math.sin(a) * BOSS.ringSpeed), BOSS.ringDamage);
      }
      sfx('enemyShot', p, 1.4, 0.05);
    }
    if (phase >= 1) {
      e.summonT -= dt;
      if (e.summonT <= 0 && enemies.length < 14) {
        e.summonT = BOSS.summonEvery - phase;
        spawnPack(4, { x: p.x + (Math.random() - 0.5) * 6, z: p.z + (Math.random() - 0.5) * 6 });
      }
    }
  };

  const simEnemies = (dt: number) => {
    const chest = tmp3.set(player.pos.x, player.pos.y + 1.0, player.pos.z).clone();
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const def = e.def;
      const p = e.g.position;
      const speedK = RAMP.speed(game.wave);
      e.rise = Math.min(1, e.rise + dt * 1.4);
      const under = groundAt(p.x, p.z, p.y, def.r * 0.5);
      const hoverY = under + def.hover + Math.sin(game.t * 2 + e.seed) * (def.heavy ? 0.08 : 0.22);
      const targetY = e.rise < 1 ? -2 + (hoverY + 2) * e.rise : hoverY;
      p.y += (targetY - p.y) * Math.min(1, dt * 6);
      e.g.rotation.y += dt * (def.id === 'swarmer' ? 5 : def.heavy ? 0.4 : def.id === 'sentinel' ? 0.8 : 2.2);
      if (!def.heavy) e.g.rotation.x += dt * 0.7;
      e.bar.quaternion.copy(camera.quaternion);
      // keep the bar upright in world space even though the body spins
      e.bar.quaternion.premultiply(e.g.quaternion.clone().invert());
      e.barFg.scale.x = Math.max(0, e.hp / e.maxHp);
      e.barFg.position.x = -(1 - e.barFg.scale.x) / 2;

      const dx = player.pos.x - p.x;
      const dz = player.pos.z - p.z;
      const dist = Math.hypot(dx, dz) || 1;
      const nx = dx / dist;
      const nz = dz / dist;
      if (def.id === 'boss') simBoss(e, dt, dist);
      if (e.rise > 0.6 && !game.freeze) {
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
      if (e.rise >= 1 && cd < def.r + 0.65 && e.contactCool <= 0 && game.powers.ghost <= 0) {
        hurtPlayer(def.contact);
        if (def.heavy) {
          e.contactCool = 1;
          player.vel.x += nx * 9;
          player.vel.z += nz * 9;
          player.vel.y += 3;
          player.onGround = false;
        } else {
          killEnemy(e, null);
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
            // aim ahead of a moving target, more so every wave
            const eta = (from.distanceTo(chest) / (def.ranged.speed + game.wave * 0.35)) * RAMP.lead(game.wave);
            const aim = chest.clone().sub(from);
            aim.x += player.vel.x * eta;
            aim.z += player.vel.z * eta;
            aim.normalize();
            for (let k = 0; k < def.ranged.count; k++) {
              const off = (k - (def.ranged.count - 1) / 2) * def.ranged.spread;
              const v = aim.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), off).multiplyScalar(def.ranged.speed + game.wave * 0.35);
              fireBolt(from, v, def.ranged.damage);
            }
            sfx('enemyShot', from, 0.9, 0.08);
          } else e.cool = 0.4;
        }
      }
    }
  };

  // ---------- flow ----------
  const resetRun = () => {
    for (const e of [...enemies]) killEnemy(e, null);
    for (const d of drops) scene.remove(d.g);
    drops.length = 0;
    for (const b of bolts) scene.remove(b.m);
    bolts.length = 0;
    for (const r of rockets) scene.remove(r.m);
    rockets.length = 0;
    Object.assign(player, { hp: 100, armor: 0, yaw: 0, pitch: 0, onGround: true, kick: 0, shake: 0 });
    player.pos.set(0, 0, 14);
    player.vel.set(0, 0, 0);
    Object.assign(game, { wave: 0, inWave: false, queue: [], score: 0, chain: 0, multi: 0, lastKill: -9, waveTimer: 1.2, cool: 0, slowmo: 0, waveHits: 0, bossName: null });
    game.shotKills.clear();
    game.hitShots.clear();
    for (const id of Object.keys(game.powers) as PowerId[]) game.powers[id] = 0;
    stats = newStats();
    for (const pk of pickups) {
      pk.timer = 0;
      pk.dial.visible = false;
    }
    setWeapon('blaster');
    chainHud();
    hud.powers(game.powers);
    hud.boss(null);
  };

  /** Copy the live numbers into the stats the scoreboard reads. */
  function syncStats() {
    stats.score = game.score;
    stats.wave = game.wave;
  }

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
    showBoard(false);
    game.pausedAt = game.t;
    syncStats();
    hud.board(stats, records);
    setState('paused');
    // free the cursor for the menu even when the pause didn't come from Esc
    lockWanted = false;
    if (document.pointerLockElement) document.exitPointerLock();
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
  /** Fold this run into the saved bests. Leaving mid-run counts too. */
  const saveRecords = () => {
    syncStats();
    records.score = Math.max(records.score, stats.score);
    records.wave = Math.max(records.wave, stats.wave);
    records.kills = Math.max(records.kills, stats.kills);
    records.chain = Math.max(records.chain, stats.bestChain);
    try {
      localStorage.setItem('grid-arena-records', JSON.stringify(records));
      localStorage.setItem('grid-arena-best', String(records.score));
    } catch {
      /* ignore */
    }
  };
  function gameOver() {
    setState('over');
    showBoard(false);
    lockWanted = false;
    if (document.pointerLockElement) document.exitPointerLock();
    syncStats();
    stats.timeline.push(game.score);
    const bests: string[] = [];
    if (stats.score > records.score && stats.score > 0) bests.push('score');
    if (stats.wave > records.wave && records.wave > 0) bests.push('wave');
    if (stats.bestChain > records.chain && records.chain > 0) bests.push('chain');
    saveRecords();
    hud.over(stats, records, bests);
    hud.set('best', records.score.toLocaleString('en-US'));
  }
  const leave = () => {
    if (game.state === 'exiting') return;
    saveRecords();
    lockWanted = false;
    if (document.pointerLockElement) document.exitPointerLock();
    fromPos.copy(camera.position);
    fromQuat.copy(camera.quaternion);
    game.tween = 0;
    holder.visible = false;
    for (const e of [...enemies]) killEnemy(e, null);
    for (const d of drops) scene.remove(d.g);
    drops.length = 0;
    hud.boss(null);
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
    const move = MOVE * (game.powers.haste > 0 ? 1.3 : 1);
    player.vel.x += (wx * move - player.vel.x) * k;
    player.vel.z += (wz * move - player.vel.z) * k;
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
        const back = pk.timer <= 0;
        pk.item.visible = back;
        pk.dial.visible = !back;
        pk.dial.geometry.setDrawRange(0, Math.floor((1 - pk.timer / pk.wait) * DIAL_SEGS) * 6);
        if (back) ring(pk.x, pk.z, 1.2);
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
      pk.timer = pk.respawn * (pk.kind === 'health' ? RAMP.healthWait(game.wave) : 1);
      pk.wait = pk.timer;
      pk.item.visible = false;
      ring(pk.x, pk.z, 1);
    }

    // waves: clear one, collect the bonus, short breather, next
    if (enemies.length === 0 && game.queue.length === 0) {
      if (game.inWave) {
        game.inWave = false;
        syncMusic();
        game.waveTimer = 3.2;
        if (game.wave > 0) {
          const bonus = game.wave * 100;
          game.score += bonus;
          hud.feed(`Wave ${game.wave} cleared`, bonus);
          player.hp = Math.min(100, player.hp + RAMP.heal(game.wave));
          if (game.waveHits === 0) {
            // not touched all wave
            const flawless = game.wave * 150;
            game.score += flawless;
            medal('flawless');
            hud.points(flawless);
          }
        }
      }
      // the first wave waits until the controls have been shown
      if (game.lesson >= LESSONS.length) game.waveTimer -= dt;
      if (game.waveTimer <= 0) {
        game.wave++;
        game.inWave = true;
        syncMusic(true);
        game.waveHits = 0;
        game.queue = waveSpawns(game.wave);
        game.spawnTimer = 0;
        stats.waveAt.push(stats.time);
        // just the number: what's coming is for the player to find out
        hud.banner(`Wave ${game.wave}`, 1600);
        sfx('wave');
      }
    }
    if (game.queue.length > 0) {
      game.spawnTimer -= dt;
      if (game.spawnTimer <= 0 && enemies.length < RAMP.alive(game.wave)) {
        const next = game.queue.shift()!;
        if (next.pack) spawnPack(next.pack);
        else spawnEnemy(next.id, next.shielded);
        game.spawnTimer = RAMP.spawnGap(game.wave) * (next.pack ? 1.5 : 1);
      }
    }

    // powers tick; drops wait, blink, expire
    for (const id of Object.keys(game.powers) as PowerId[]) {
      if (game.powers[id] <= 0) continue;
      game.powers[id] -= dt;
      if (game.powers[id] <= 0) {
        game.powers[id] = 0;
        sfx('powerdown', undefined, 0.6);
      }
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.life -= dt;
      const face = d.g.children[0];
      face.rotation.y = Math.atan2(player.pos.x - d.g.position.x, player.pos.z - d.g.position.z);
      face.children[1].rotation.z += dt * 1.2;
      d.g.position.y = d.y + 1 + Math.sin(game.t * 3 + i) * 0.14;
      d.g.visible = d.life > 3 || Math.floor(d.life * 6) % 2 === 0;
      const near = Math.hypot(player.pos.x - d.g.position.x, player.pos.z - d.g.position.z) < 1.5 && Math.abs(player.pos.y - d.y) < 2;
      if (near) {
        const def = POWERS[d.id];
        game.powers[d.id] = def.duration;
        stats.powers++;
        hud.banner(def.label, 1300, def.blurb);
        sfx('pickup');
        sfx('wave', undefined, 0.5);
        ring(d.g.position.x, d.g.position.z, 1.8);
        burst(d.g.position, 40, 5, 2);
      }
      if (near || d.life <= 0) {
        scene.remove(d.g);
        drops.splice(i, 1);
      }
    }

    // stats
    stats.time += dt;
    if (stats.time >= stats.timeline.length) stats.timeline.push(game.score);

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
        explode(rp.clone(), r.src, r.k);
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

  /** Shows the controls one at a time; each moves on once you've done it. */
  const teach = (dt: number) => {
    if (game.lesson >= LESSONS.length) return;
    if (game.lessonT === 0) hud.lesson(game.lesson);
    game.lessonT += dt;
    const held = (...codes: string[]) => codes.some((c) => keys.has(c));
    const tried = [
      () => held('KeyW', 'KeyA', 'KeyS', 'KeyD'),
      () => Math.abs(player.yaw - lessonLook.yaw) + Math.abs(player.pitch - lessonLook.pitch) > 0.35,
      () => game.firing || held(...FIRE_KEYS),
    ][game.lesson]();
    if (tried && !game.lessonDone) {
      game.lessonDone = true;
      hud.lessonDone();
      game.lessonT = Math.max(game.lessonT, LESSON_MIN - 0.5); // a beat to see it tick
    }
    if (game.lessonT < (game.lessonDone ? LESSON_MIN : LESSON_MAX)) return;
    game.lesson++;
    game.lessonT = 0;
    game.lessonDone = false;
    lessonLook.yaw = player.yaw;
    lessonLook.pitch = player.pitch;
    if (game.lesson >= LESSONS.length) hud.lesson(null);
  };
  const lessonLook = { yaw: 0, pitch: 0 };

  const updateHud = (dt: number) => {
    teach(dt);
    hud.set('wave', String(Math.max(1, game.wave)));
    hud.set('left', String(enemies.length + game.queue.reduce((a, q) => a + (q.pack ?? 1), 0)));
    hud.set('score', game.score.toLocaleString('en-US'));
    hud.powers(game.powers);
    const boss = enemies.find((e) => e.def.id === 'boss');
    hud.boss(boss ? boss.def.label : null, boss ? boss.hp / boss.maxHp : 0, boss ? boss.shield / boss.maxShield : 0);
    if (game.board) {
      game.boardT += dt;
      if (game.boardT > 0.25) {
        game.boardT = 0;
        syncStats();
        hud.board(stats, records);
      }
    }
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
      // slow motion on the last kill of a wave; mouse look stays real-time
      game.slowmo = Math.max(0, game.slowmo - dt);
      acc += dt * (game.slowmo > 0 ? 0.3 : 1);
      while (acc >= STEP) {
        simPlayer(STEP);
        simWorld(STEP);
        acc -= STEP;
        if (game.state !== 'play') break;
      }
      syncCamera();
      const fov = PLAY_FOV + (game.powers.haste > 0 ? 7 : 0);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov += (fov - camera.fov) * Math.min(1, dt * 5);
        camera.updateProjectionMatrix();
      }
      game.fov = camera.fov;
      updateHud(dt);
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
      if (!up) pk.item.visible = pk.dial.visible = false;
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
    music: audio.bus,
    player,
    enemies: () => enemies.map((e) => ({ id: e.def.id, pos: e.g.position.clone(), shield: e.shield, hp: e.hp, coreY: e.def.coreY })),
    setWeapon,
    spawn: spawnEnemy,
    spawnPack,
    dropPower,
    stats: () => stats,
    records,
    drops: () => drops.map((d) => ({ id: d.id, pos: d.g.position.clone() })),
    setWave: (n: number) => {
      game.wave = n - 1;
    },
    leave,
    idle: IDLE_POSE,
  };

  return handle;
}
