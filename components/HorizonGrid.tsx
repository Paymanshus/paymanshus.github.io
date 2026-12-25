'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Camera, Mesh, Plane, Program, Raycast, Renderer, Transform, Vec3 as OglVec3 } from 'ogl';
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

export type GridPose = {
  position: Vec3;
  target: Vec3;
  time: number;
  impacts: number[];
};

export type HorizonGridHandle = {
  getPose: () => GridPose;
  pause: () => void;
  resume: () => void;
};

type HorizonGridProps = {
  /** Whether a press-and-hold on the floor may launch the arena (desktop only). */
  canLaunch: boolean;
  onLaunch: () => void;
  /** Called when a launch looks likely, so the arena chunk can start downloading. */
  onIntent?: () => void;
};

// A press only counts as deliberate after this long without moving.
const HOLD_DELAY = 0.15;
const HOLD_CHARGE = 0.65;
const HOLD_SLOP_PX = 8;
const INTERACTIVE = 'a, button, input, textarea, select, [role="button"], nav';

/**
 * The home page's red horizon grid: a single shaded plane under a perspective
 * camera. It drifts with the pointer, rings out where you click, and a
 * deliberate press-and-hold (or the P key, handled by the hero) hands the
 * same view over to the arena.
 */
const HorizonGrid = forwardRef<HorizonGridHandle, HorizonGridProps>(function HorizonGrid(
  { canLaunch, onLaunch, onIntent },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<HorizonGridHandle>({
    getPose: () => ({ position: [...IDLE_POSE.position], target: [...IDLE_POSE.target], time: 0, impacts: [] }),
    pause: () => {},
    resume: () => {},
  });
  const propsRef = useRef({ canLaunch, onLaunch, onIntent });
  useEffect(() => {
    propsRef.current = { canLaunch, onLaunch, onIntent };
  }, [canLaunch, onLaunch, onIntent]);

  useImperativeHandle(ref, () => ({
    getPose: () => apiRef.current.getPose(),
    pause: () => apiRef.current.pause(),
    resume: () => apiRef.current.resume(),
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // WebGL can be missing (blocklisted GPUs, privacy modes). The floor is
    // decorative, so failing means drawing nothing.
    let renderer: Renderer;
    try {
      renderer = new Renderer({ dpr: Math.min(window.devicePixelRatio, 2), antialias: true });
    } catch {
      return;
    }
    const gl = renderer.gl;
    if (!gl) return;
    const webgl2 = renderer.isWebgl2;
    if (!webgl2 && !gl.getExtension('OES_standard_derivatives')) return;

    gl.clearColor(GRID_BG[0], GRID_BG[1], GRID_BG[2], 1);
    gl.canvas.style.width = '100%';
    gl.canvas.style.height = '100%';
    gl.canvas.style.display = 'block';
    container.appendChild(gl.canvas);

    const camera = new Camera(gl, { fov: 70, near: 0.05, far: 260 });
    const scene = new Transform();

    // A plain array on purpose: ogl drops array uniforms given as typed arrays.
    const impacts: number[] = Array.from({ length: MAX_IMPACTS }, () => [0, 0, -99, 0]).flat();
    let impactSlot = 0;

    const vertex = webgl2
      ? `#version 300 es
in vec3 position;
uniform mat4 modelMatrix; uniform mat4 viewMatrix; uniform mat4 projectionMatrix;
out vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
      : `attribute vec3 position;
uniform mat4 modelMatrix; uniform mat4 viewMatrix; uniform mat4 projectionMatrix;
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
    const fragment = webgl2
      ? `#version 300 es
precision highp float;
${GRID_SHADER_CORE}
in vec3 vW; out vec4 fragColor;
void main() { fragColor = vec4(gridShade(vW), 1.0); }`
      : `#extension GL_OES_standard_derivatives : enable
precision highp float;
${GRID_SHADER_CORE}
varying vec3 vW;
void main() { gl_FragColor = vec4(gridShade(vW), 1.0); }`;

    const uniforms = {
      uTime: { value: 0 },
      uColor: { value: GRID_RED },
      uBg: { value: GRID_BG },
      uCam: { value: [0, 0, 0] },
      uCell: { value: GRID_CELL },
      uFade: { value: 0.03 },
      uCursor: { value: [0, 0, 0, 0] },
      uImpacts: { value: impacts },
    };

    let program: Program;
    try {
      program = new Program(gl, { vertex, fragment, uniforms, cullFace: false });
    } catch {
      container.removeChild(gl.canvas);
      return;
    }
    const floor = new Mesh(gl, { geometry: new Plane(gl, { width: 440, height: 440 }), program });
    floor.rotation.x = -Math.PI / 2;
    floor.setParent(scene);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = new OglVec3(...IDLE_POSE.target);
    camera.position.set(...IDLE_POSE.position);
    camera.lookAt(target);

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = container;
      renderer.setSize(w, h);
      camera.perspective({ aspect: w / Math.max(h, 1), fov: gridFov(w, h) });
    };
    resize();
    window.addEventListener('resize', resize);

    const raycast = new Raycast();
    const floorPoint = (clientX: number, clientY: number): [number, number] | null => {
      const rect = container.getBoundingClientRect();
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycast.castMouse(camera, [nx, ny]);
      const o = raycast.origin;
      const d = raycast.direction;
      if (d.y > -0.02) return null; // at or above the horizon
      const t = -o.y / d.y;
      if (t > 200) return null;
      return [o.x + d.x * t, o.z + d.z * t];
    };

    const addImpact = (x: number, z: number, strength: number) => {
      impacts.splice(impactSlot * 4, 4, x, z, uniforms.uTime.value, strength);
      impactSlot = (impactSlot + 1) % MAX_IMPACTS;
    };

    // Pointer state, all in refs-in-closure; nothing here re-renders React.
    const mouse = { nx: 0, ny: 0 };
    let hover: [number, number] | null = null;
    let hold: { x: number; y: number; t0: number; point: [number, number] } | null = null;
    let time = 0;

    const isInteractive = (el: EventTarget | null) =>
      el instanceof Element && el.closest(INTERACTIVE) !== null;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      mouse.nx = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.ny = -(e.clientY / window.innerHeight) * 2 + 1;
      hover = floorPoint(e.clientX, e.clientY);
      if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > HOLD_SLOP_PX) hold = null;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (isInteractive(e.target)) return;
      const p = floorPoint(e.clientX, e.clientY);
      if (!p) return;
      if (e.pointerType !== 'mouse') {
        // Phones: a tap rings out from the finger. No arena on touch.
        addImpact(p[0], p[1], 1.6);
        return;
      }
      if (e.button !== 0) return;
      if (propsRef.current.canLaunch) {
        hold = { x: e.clientX, y: e.clientY, t0: time, point: p };
        propsRef.current.onIntent?.();
      } else {
        addImpact(p[0], p[1], 1.2);
      }
    };
    const onPointerUp = () => {
      if (hold) addImpact(hold.point[0], hold.point[1], 1.2);
      hold = null;
    };
    const onLeave = () => {
      hover = null;
      hold = null;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onLeave);
    document.documentElement.addEventListener('pointerleave', onLeave);

    let raf = 0;
    let paused = false;
    let last = performance.now();
    const cursor = uniforms.uCursor.value as number[];

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      time += dt;
      uniforms.uTime.value = time;

      const k = reduced ? 0 : 1;
      const px = IDLE_POSE.position[0] + mouse.nx * 1.2 * k;
      const py = IDLE_POSE.position[1] + mouse.ny * 0.5 * k;
      camera.position.x += (px - camera.position.x) * 0.04;
      camera.position.y += (py - camera.position.y) * 0.04;
      camera.lookAt(target);
      uniforms.uCam.value = [camera.position.x, camera.position.y, camera.position.z];

      const focus = hold ? hold.point : hover;
      if (focus) {
        cursor[0] += (focus[0] - cursor[0]) * (hold ? 0.3 : 0.1);
        cursor[1] += (focus[1] - cursor[1]) * (hold ? 0.3 : 0.1);
      }
      cursor[2] += ((focus ? 1 : 0) - cursor[2]) * 0.05;

      let charge = 0;
      if (hold) {
        charge = Math.min(1, Math.max(0, (time - hold.t0 - HOLD_DELAY) / HOLD_CHARGE));
        if (charge >= 1) {
          addImpact(hold.point[0], hold.point[1], 2.2);
          hold = null;
          charge = 0;
          propsRef.current.onLaunch();
        }
      }
      cursor[3] += (charge - cursor[3]) * (charge > 0 ? 1 : 0.2);

      renderer.render({ scene, camera });
      if (!paused) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    apiRef.current = {
      getPose: () => ({
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: [target.x, target.y, target.z],
        time,
        impacts: [...impacts],
      }),
      pause: () => {
        paused = true;
        cancelAnimationFrame(raf);
      },
      resume: () => {
        if (!paused) return;
        paused = false;
        hold = null;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      },
    };

    return () => {
      cancelAnimationFrame(raf);
      paused = true;
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onLeave);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      if (container.contains(gl.canvas)) container.removeChild(gl.canvas);
    };
  }, []);

  return <div ref={containerRef} className="absolute inset-0 overflow-hidden" />;
});

export default HorizonGrid;
