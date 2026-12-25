/**
 * The home page floor: a red grid on the y = 0 plane, seen by a perspective
 * camera. Shared by the site's lightweight ogl renderer (components/HorizonGrid)
 * and the lazily loaded Three.js arena (components/arena), so the handoff
 * between the two is pixel-identical. No renderer imports here.
 */

export const GRID_CELL = 4;
export const MAX_IMPACTS = 8;

// Colours are written to the framebuffer as-is (sRGB), in both renderers.
export const GRID_RED: [number, number, number] = [1, 42 / 255, 42 / 255];
export const GRID_BG: [number, number, number] = [5 / 255, 5 / 255, 5 / 255];

export type Vec3 = [number, number, number];

/** Where the landing camera sits, and what it looks at. */
export const IDLE_POSE = {
  position: [0, 9, 26] as Vec3,
  target: [0, 0, -34] as Vec3,
};

/** Portrait screens get a wider lens so the floor still reads as a horizon. */
export function gridFov(width: number, height: number) {
  return width < height ? 82 : 70;
}

/**
 * Uniforms the core expects:
 *   uTime, uColor, uBg, uCam (camera world pos), uCell, uFade,
 *   uCursor (x, z, strength, charge), uImpacts[MAX_IMPACTS] (x, z, startTime, strength)
 * `gridShade(world)` returns the colour of the floor at a world position.
 */
export const GRID_SHADER_CORE = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uBg;
uniform vec3 uCam;
uniform float uCell;
uniform float uFade;
uniform vec4 uCursor;
uniform vec4 uImpacts[${MAX_IMPACTS}];

const float GRID_PI = 3.14159265;

vec3 gridShade(vec3 w) {
  vec2 p = w.xz;

  // The landing's slow ripple, rolling out from the centre.
  float d0 = length(p);
  vec2 q = p + (p / max(d0, 1e-3)) * sin(GRID_PI * (uTime * 0.7 - d0 * 0.06)) * 0.3;

  // Shockwave rings: clicks on the landing, kills and explosions in the arena.
  float ring = 0.0;
  for (int i = 0; i < ${MAX_IMPACTS}; i++) {
    vec4 im = uImpacts[i];
    float age = uTime - im.z;
    if (age < 0.0 || age > 2.4) continue;
    vec2 dv = p - im.xy;
    float d = length(dv);
    float wv = exp(-pow((d - age * 15.0) * 0.8, 2.0)) * im.w * (1.0 - age / 2.4);
    q += (dv / max(d, 1e-3)) * wv * 0.7;
    ring += wv;
  }

  // Pointer pulse. While the pointer is held, a ring closes in on it.
  vec2 cv = p - uCursor.xy;
  float cd = length(cv);
  float cInf = uCursor.z * exp(-cd * cd / 30.0);
  q += (cv / max(cd, 1e-3)) * sin(GRID_PI * (uTime * 2.0 - cd * 0.5)) * cInf * 0.5;
  float charge = uCursor.w;
  float chargeR = mix(7.0, 0.6, charge);
  float chargeRing = charge > 0.0 ? exp(-pow((cd - chargeR) * 2.2, 2.0)) * (0.35 + charge) : 0.0;

  vec2 g = q / uCell;
  vec2 fw = max(fwidth(g), 1e-4);
  vec2 a = abs(fract(g - 0.5) - 0.5);
  float line = 1.0 - min(min(a.x / fw.x, a.y / fw.y), 1.0);
  float glow = 1.0 - min(min(a.x / (fw.x * 7.0), a.y / (fw.y * 7.0)), 1.0);

  float fade = exp(-length(w.xz - uCam.xz) * uFade);
  // Below a pixel the lines alias near the horizon; let them go instead.
  float aa = clamp(1.4 - max(fw.x, fw.y) * 2.2, 0.0, 1.0);
  float k = (line * 0.8 + glow * 0.09 + ring * (0.25 + glow) + cInf * glow * 0.6) * fade * aa;
  k += chargeRing * fade;
  return uBg + uColor * k;
}
`;
