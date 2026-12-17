import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import type { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * The city's look: the last step of every frame, after the light, the bloom and the tone mapping.
 * It works on the finished picture, in the colours the screen shows, with the scene's depth to
 * find the edges that get an ink line.
 *
 *   inked     film stock, with a fine ink line round things (the game's own look)
 *   pulp      a cheap comic: bolder ink, a few flat tones, dots in the shadows, old paper
 *   film      film stock on its own: harbour blue shadows, amber light, a little grain
 *   postcard  faded dyes on cream paper
 *
 * The player picks one in Settings › Personalization. Like the language it's a device setting,
 * kept in localStorage and not in the save.
 */

export const LOOKS = ['inked', 'pulp', 'film', 'postcard'] as const;
export type Look = (typeof LOOKS)[number];

const SETTINGS_KEY = 'velvet-empire.settings';
const DEFAULT_LOOK: Look = 'inked';

export function loadLook(): Look {
  try {
    const look = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')?.look;
    return LOOKS.includes(look) ? look : DEFAULT_LOOK;
  } catch {
    return DEFAULT_LOOK;
  }
}

export function saveLook(look: Look) {
  try {
    const all = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') ?? {};
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...all, look }));
  } catch {
    // Storage unavailable — the choice lasts for this session only.
  }
}

const vertexShader = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Only the chosen look is compiled (LOOK is its place in LOOKS). */
const fragmentShader = /* glsl */ `
precision highp float;
precision highp int;
#define INKED ${LOOKS.indexOf('inked')}
#define PULP ${LOOKS.indexOf('pulp')}
#define FILM ${LOOKS.indexOf('film')}

uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tGlow;
uniform sampler2D tHaze;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uNight;
uniform float uTime;
uniform float uDpr;
uniform float uLift;
in vec2 vUv;
out vec4 outColor;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float top(vec3 c) { return max(c.r, max(c.g, c.b)); }
vec3 saturate3(vec3 c, float k) { return mix(vec3(luma(c)), c, k); }
/** Brightens a dark picture before it's graded. A city that's bright already is left alone. */
vec3 lift(vec3 c, float gain, float gamma) { return pow(max(c * mix(1.0, gain, uLift), 0.0), vec3(mix(1.0, gamma, uLift))); }
/** Contrast with soft ends. */
vec3 curve(vec3 c, float k) { return mix(c, c * c * (3.0 - 2.0 * c), k); }
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
/** Twelve grains a second, a touch bigger than a pixel. */
float grain(float size) {
  vec2 p = floor(gl_FragCoord.xy / (size * uDpr));
  float t = floor(uTime * 12.0);
  return hash(p + t * 17.0) + hash(p * 1.7 + t * 9.0 + 3.0) - 1.0;
}
float vignette(float k) {
  vec2 q = (vUv - 0.5) * vec2(1.0, 0.86);
  return 1.0 - k * smoothstep(0.1, 0.62, dot(q, q) * 1.7);
}

#if LOOK == INKED || LOOK == PULP
/** How far away the picture is here (m). */
float away(vec2 uv) {
  float d = texture(tDepth, uv).x * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - d * (uFar - uNear));
}

/** How much of this pixel is light hanging in the air round a lamp, rather than a thing. */
float air() {
  return smoothstep(0.015, 0.11, luma(max(texture(tGlow, vUv).rgb + texture(tHaze, vUv).rgb, 0.0)));
}

/** The pen: 0 to 1. Lights don't get a line; c is the picture's colour here. */
float ink(vec3 c, float lit, float folds) {
  vec2 t = uTexel * uDpr;
  float z = away(vUv);
  float l = away(vUv - vec2(t.x, 0.0)), r = away(vUv + vec2(t.x, 0.0));
  float d = away(vUv - vec2(0.0, t.y)), u = away(vUv + vec2(0.0, t.y));
#ifdef ON_FOOT
  // Down in the street the road and the walls run off into the distance, every pixel a good way
  // behind the last. One over the depth runs straight across anything flat, so only a bend in it
  // counts: a sharp one where something further off shows behind, a slight one at a corner.
  float across = 2.0 - z / l - z / r, upright = 2.0 - z / d - z / u;
  float gap = max(across, upright);
  gap = z * gap / max(1.0 - gap, 0.02);
  float edge = smoothstep(0.0, 1.0, (gap - 0.02 * z - 0.12) / (0.02 * z + 0.4)) * (1.0 - smoothstep(90.0, 220.0, z));
  float fold = smoothstep(0.0016, 0.006, abs(across) + abs(upright)) * (1.0 - smoothstep(14.0, 45.0, z));
#else
  // Where something nearer stands in front of something further off.
  float edge = smoothstep(0.0, 1.0, (max(max(l, r), max(d, u)) - z * 1.02 - 0.25) / (0.02 * z + 0.5));
  edge *= 1.0 - smoothstep(150.0, 330.0, z);
  // And close up, where one surface turns into another: the slope of the depth changes.
  float fold = smoothstep(0.0011, 0.0035, (abs(l + r - 2.0 * z) + abs(d + u - 2.0 * z)) / z);
  fold *= 1.0 - smoothstep(60.0, 130.0, z);
#endif
  float line = max(edge, fold * folds);
  line *= 1.0 - 0.85 * lit * smoothstep(0.3, 0.65, top(c));
  if (line * uNight > 0.01 && top(c) > 0.22) {
    // A bulb on a string: bright, with nothing beside it.
    vec2 w = t * 5.0;
    float beside = min(away(vUv + vec2(w.x, 0.0)), away(vUv - vec2(w.x, 0.0)));
    float along = min(away(vUv + vec2(0.0, w.y)), away(vUv - vec2(0.0, w.y)));
    line *= 1.0 - step(0.05 * z + 0.3, max(beside, along) - z) * smoothstep(0.22, 0.45, top(c)) * uNight;
  }
  return line;
}
#endif

#if LOOK == INKED || LOOK == FILM
vec3 film(vec3 c) {
  float l = luma(c);
  c = saturate3(c, 0.92);
  // Shadows go to the harbour, lights to amber.
  c += vec3(-0.018, 0.012, 0.03) * (1.0 - smoothstep(0.0, 0.5, l));
  c *= mix(vec3(0.9, 1.0, 1.08), vec3(1.1, 1.0, 0.84), smoothstep(0.12, 0.66, l));
  c = lift(c, mix(1.16, 1.1, uNight), mix(0.92, 0.84, uNight));
  c = curve(clamp(c, 0.0, 1.0), 0.4);
  // The warm ring bright lights leave on film.
  c += vec3(1.0, 0.36, 0.12) * luma(max(texture(tHaze, vUv).rgb, 0.0)) * mix(0.06, 0.34, uNight);
  c = mix(vec3(0.02, 0.028, 0.036), vec3(0.985, 0.965, 0.92), clamp(c, 0.0, 1.0));
  return (c + grain(1.2) * 0.03) * vignette(0.4);
}
#endif

vec3 look(vec3 c) {
#if LOOK == INKED
  float line = ink(c, air(), 0.5);
  c = film(saturate3(lift(c, mix(1.16, 1.06, uNight), 1.0), mix(1.0, 1.18, uLift)));
  return mix(c, vec3(0.03, 0.035, 0.05), line * 0.72);
#elif LOOK == FILM
  return film(c);
#elif LOOK == PULP
  c = lift(c, mix(1.45, 1.2, uNight), mix(0.92, 0.76, uNight));
  c = curve(clamp(c, 0.0, 1.0), 0.35);
  float l = luma(c), tones = l * 5.0, lit = air();
  // A few flat tones. Light in the air isn't printed in steps: they'd show as rings round the lamps.
  float tone = mix((floor(tones) + smoothstep(0.42, 0.58, fract(tones))) / 5.0, l, lit);
  vec3 p = clamp(mix(vec3(1.0), c / max(l, 0.03), mix(1.1, 1.42, uLift)) * mix(l, tone, 0.8), 0.0, 1.0);
  // Dots on a slant, bigger the darker it gets.
  vec2 cell = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / (4.2 * uDpr);
  float size = mix(0.5, 0.0, smoothstep(0.06, 0.52, l));
  p *= 1.0 - 0.42 * (1.0 - smoothstep(size - 0.16, size, length(fract(cell) - 0.5))) * step(0.01, size);
  p = mix(vec3(0.07, 0.06, 0.085), vec3(0.985, 0.945, 0.85), p);
  p = mix(p, vec3(0.045, 0.04, 0.06), ink(c, lit, 0.62) * 0.9);
  return p * (1.0 + 0.04 * grain(2.0)) * vignette(0.2);
#else
  c = lift(c, mix(1.5, 1.2, uNight), mix(0.96, 0.84, uNight));
  c = curve(clamp(c, 0.0, 1.0), 0.3);
  float l = luma(c);
  c = saturate3(c, mix(1.06, 0.9, uNight));
  // The blue dye went first; what's left in the shadows is cyan.
  c *= mix(vec3(0.94, 1.02, 1.0), vec3(1.07, 1.0, 0.84), smoothstep(0.1, 0.6, l));
  c = mix(mix(vec3(0.1, 0.125, 0.135), vec3(0.085, 0.085, 0.11), uNight), vec3(0.985, 0.945, 0.845), clamp(c, 0.0, 1.0));
  // Light got in at a corner, and the edges went brown.
  c += vec3(0.035, 0.0, -0.01) * smoothstep(0.3, 0.75, length(vUv - vec2(0.2, 0.9)));
  c += grain(1.5) * 0.028;
  return mix(c, vec3(0.86, 0.8, 0.69) * max(luma(c), 0.28), smoothstep(0.62, 0.98, length((vUv - 0.5) * vec2(1.25, 1.3))) * 0.2);
#endif
}

void main() {
  vec3 c = look(clamp(texture(tColor, vUv).rgb, 0.0, 1.0));
  // A little noise under one step of the screen's colours, so the dark gradients don't band.
  outColor = vec4(clamp(c + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 0.0, 1.0), 1.0);
}`;

/** Must be the composer's last pass, straight after the OutputPass. */
export class LookPass extends Pass {
  night = 0;
  time = 0;
  /** How much to brighten the picture first by day: 1 for Rustport's low light, 0 for the sunny cities. */
  lift = 1;
  private readonly uniforms = {
    tColor: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    tGlow: { value: null as THREE.Texture | null },
    tHaze: { value: null as THREE.Texture | null },
    uTexel: { value: new THREE.Vector2() },
    uNear: { value: 1 },
    uFar: { value: 1000 },
    uNight: { value: 0 },
    uTime: { value: 0 },
    uDpr: { value: 1 },
    uLift: { value: 1 },
  };
  private readonly material = new THREE.RawShaderMaterial({
    name: 'CityLook',
    glslVersion: THREE.GLSL3,
    uniforms: this.uniforms,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  private readonly quad = new FullScreenQuad(this.material);
  /** The film grain holds still for players who asked their system for less movement. */
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    /** Its blurred copies of the lights are what glows here. */
    private readonly bloom: UnrealBloomPass,
    look: Look,
  ) {
    super();
    this.needsSwap = false;
    this.look = look;
  }

  set look(look: Look) {
    this.material.defines = { ...this.material.defines, LOOK: LOOKS.indexOf(look) };
    this.material.needsUpdate = true;
  }

  /** Drawn from eye level in the street (the walk tool), not from above. */
  set onFoot(on: boolean) {
    const { ON_FOOT: _, ...rest } = this.material.defines;
    this.material.defines = on ? { ...rest, ON_FOOT: 1 } : rest;
    this.material.needsUpdate = true;
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const u = this.uniforms;
    u.tColor.value = readBuffer.texture;
    // The OutputPass has just swapped the buffers, so the one it read, with the scene's depth, is the other.
    u.tDepth.value = writeBuffer.depthTexture;
    u.tGlow.value = this.bloom.renderTargetsVertical[1].texture;
    u.tHaze.value = this.bloom.renderTargetsVertical[3].texture;
    u.uTexel.value.set(1 / readBuffer.width, 1 / readBuffer.height);
    u.uNear.value = this.camera.near;
    u.uFar.value = this.camera.far;
    u.uNight.value = this.night;
    u.uTime.value = this.still.matches ? 0 : this.time;
    u.uDpr.value = renderer.getPixelRatio();
    // Night is dark anywhere.
    u.uLift.value = Math.max(this.lift, 0.7 * this.night);
    renderer.setRenderTarget(null);
    this.quad.render(renderer);
  }

  override dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}
