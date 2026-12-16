import * as THREE from 'three';
import { SURFACE_GLSL } from './surface';

/**
 * Lights of the noir kit. Every glowing part of a building, lamp or sign carries a light tag (a
 * vec4 vertex attribute, `aLight`): what kind of light it is and when it's on. The shaders below
 * read one clock (the hour, how dark it is, real time, the fog), so thousands of lights each come
 * on and go out at their own moment without any per-light work on the CPU:
 *
 *   • street lamps come on in batches at dusk and warm up from dull red to sodium orange;
 *   • windows light one by one as people come home and go dark one by one after midnight;
 *   • shop windows follow opening hours, and neon stutters on when the shop's evening starts.
 *
 * Lights that throw light around (lamps, shop windows, neon) are also recorded as emitters, which
 * bake the pools of light on the streets and walls (`bakePools`) and the lamps' light cones.
 */

/** Light kinds (the tag's first number). */
export const LK = {
  /** Painted, never lit. */
  none: 0,
  /** Street lamp: dusk to dawn, staggered; or something standing in its light, `share` as bright. Tag: [lamp, seed, share, 0]. */
  lamp: 1,
  /** A window of a home: lit while someone's in. Tag: [window, seed, busyness, tv ? 1 : 0]. */
  window: 2,
  /** A shop's window, or its back-lit sign: lit in opening hours. Tag: [shop, seed, open, close]. */
  shop: 3,
  /** Neon: lit from `open` to `close` (hours), stuttering on. Tag: [neon, seed, open, close]. */
  neon: 4,
  /** One of the player's venues: always lit. */
  venue: 5,
  /**
   * Warning light: blinks all the time. Tag: [beacon, seed, period (s), 0]. With a duty (the
   * fourth number) it's a marquee bulb instead: on that share of the time, dimmed (not dark)
   * otherwise, so bulbs in three phases chase round the marquee.
   */
  beacon: 6,
} as const;

export type LightTag = readonly [number, number, number, number];

export const tags = {
  none: [LK.none, 0, 0, 0] as LightTag,
  lamp: (seed: number): LightTag => [LK.lamp, seed, 0, 0],
  /** A sign with a lamp shining on it: shows at night, without glowing like one. */
  underLamp: (seed: number, share = 0.3): LightTag => [LK.lamp, seed, share, 0],
  window: (seed: number, busy = 1, tv = false): LightTag => [LK.window, seed, busy, tv ? 1 : 0],
  shop: (seed: number, open: number, close: number): LightTag => [LK.shop, seed, open, close],
  neon: (seed: number, open: number, close: number): LightTag => [LK.neon, seed, open, close],
  venue: (seed = 0): LightTag => [LK.venue, seed, 0, 0],
  beacon: (seed: number, period = 1.6): LightTag => [LK.beacon, seed, period, 0],
  /** A marquee bulb in chase phase 0, 1 or 2. */
  chase: (phase: number, period = 0.8): LightTag => [LK.beacon, (phase % 3) / 3, period, 0.67],
};

/** A light that throws light around: its pool on the ground, its cone, its halo in fog. */
export interface Emitter {
  x: number;
  y: number;
  z: number;
  color: number;
  tag: LightTag;
  /** Radius of its pool of light on the ground and the walls (m); 0 = none. */
  pool: number;
  /** How strong the pool is (0..1). */
  power: number;
  /** A visible cone of light down to the ground (street lamps). */
  cone?: boolean;
  /** Size of its halo in fog (m), for the fog halos. */
  halo: number;
}

// ------------------------------------------------------------------------------- the clock

/** The one clock every noir light reads. The world (or the showroom) sets it every frame. */
export const clock = {
  /** Hour of the day, 0..24. */
  uHour: { value: 21 },
  /** 0 in full daylight, 1 at night. */
  uNight: { value: 1 },
  /** Real seconds, for flicker and blinking. */
  uTime: { value: 0 },
  /** 0 clear, 1 thick fog. */
  uFog: { value: 0 },
};

/**
 * Share of homes with a light on, hour by hour (0:00 … 24:00). Evening rises from dusk to a
 * peak around ten, falls away after midnight; a few early risers before dawn.
 */
const OCCUPANCY = [0.36, 0.26, 0.18, 0.11, 0.08, 0.08, 0.14, 0.12, 0.04, 0.02, 0.02, 0.02, 0.02, 0.02, 0.02, 0.03, 0.05, 0.1, 0.22, 0.42, 0.58, 0.66, 0.7, 0.6, 0.36];

/** GLSL: the clock uniforms and `nLight(tag)` → (how lit 0..1, how warmed up 0..1). */
export const LIGHT_GLSL = /* glsl */ `
uniform float uHour;
uniform float uNight;
uniform float uTime;
uniform float uFog;
float nHash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float nSince(float from) { return mod(uHour - from + 24.0, 24.0); }
// 1 between the hours 'from' and 'to' (wrapping past midnight), with soft edges of 'e' hours.
float nSpan(float from, float to, float e) {
  float len = mod(to - from + 24.0, 24.0);
  float t = nSince(from);
  return smoothstep(0.0, e, t) * (1.0 - smoothstep(len - e, len, t));
}
const float OCC[25] = float[25](${OCCUPANCY.map((v) => v.toFixed(2)).join(', ')});
float nOccupancy() {
  float h = mod(uHour, 24.0);
  float i = floor(h);
  int k = int(i);
  return mix(OCC[k], OCC[k + 1], h - i);
}
vec2 nLight(vec4 L) {
  float kind = L.x;
  float seed = L.y;
  if (kind < 0.5) return vec2(0.0, 1.0);
  if (kind < 1.5) {
    float on = 18.4 + seed * 0.7;
    return vec2(nSpan(on, 5.6 + seed * 0.8, 0.02) * (L.z > 0.0 ? L.z : 1.0), smoothstep(0.0, 0.07, nSince(on)));
  }
  if (kind < 2.5) {
    float lit = smoothstep(seed - 0.012, seed + 0.012, nOccupancy() * L.z);
    if (L.w > 0.5) lit *= 0.6 + 0.4 * step(0.35, nHash(floor(uTime * 5.0) + seed * 311.0));
    return vec2(lit, 1.0);
  }
  if (kind < 3.5) return vec2(nSpan(L.z, L.w, 0.02), 1.0);
  if (kind < 4.5) {
    float lit = nSpan(L.z, L.w, 0.01);
    if (nSince(L.z) < 0.05) lit *= step(0.45, nHash(floor(uTime * 12.0) + seed * 57.0));
    if (seed > 0.95) lit *= step(0.1, nHash(floor(uTime * 9.0) + seed * 13.0));
    return vec2(lit, 1.0);
  }
  if (kind < 5.5) return vec2(1.0);
  float on = step(fract(uTime / max(L.z, 0.1) + seed), L.w > 0.0 ? L.w : 0.2);
  return vec2(L.w > 0.0 ? mix(0.22, 1.0, on) : on, 1.0);
}
`;

// ------------------------------------------------------------------------------- pools of light

/**
 * The baked pools of light: two maps over the whole city. `uLampMap` holds the street lamps'
 * light (rgb) and, per texel, the seed of the lamp it comes from (a), so a pool comes on with its
 * lamp. `uNeonMap` holds the light of shop windows and neon (rgb) and when that shop closes (a).
 */
export const pools = {
  uLampMap: { value: null as THREE.Texture | null },
  uNeonMap: { value: null as THREE.Texture | null },
  /** x0, z0, 1/width, 1/depth of the area the maps cover. */
  uMapBox: { value: new THREE.Vector4(0, 0, 0, 0) },
  uPoolGain: { value: 4.1 },
};

/** GLSL: the light of the street at a point (`nStreetLight`), and on a surface there (`nPool`). Needs LIGHT_GLSL and the `pools` uniforms. */
export const POOL_GLSL = /* glsl */ `
uniform sampler2D uLampMap;
uniform sampler2D uNeonMap;
uniform vec4 uMapBox;
uniform float uPoolGain;
varying vec3 vNoirWorld;
vec3 nStreetLight(vec2 uv) {
  if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return vec3(0.0);
  vec4 lm = texture2D(uLampMap, uv);
  vec4 nm = texture2D(uNeonMap, uv);
  vec2 lamp = nLight(vec4(1.0, lm.a, 0.0, 0.0));
  float neon = nSpan(17.8 + nm.a * 0.4, 12.0 + nm.a * 24.0, 0.05);
  return lm.rgb * lamp.x * mix(0.25, 1.0, lamp.y) + nm.rgb * neon;
}
vec3 nPool(vec3 albedo) {
  vec2 uv = (vNoirWorld.xz - uMapBox.xy) * uMapBox.zw;
  // Light falls on the ground and the bottom of the walls, fading up the facade.
  float up = exp(-max(vNoirWorld.y - 0.3, 0.0) / 2.6);
  return albedo * nStreetLight(uv) * uPoolGain * up;
}

// Sample back along the eye ray to pull colour from the lamp and neon pools into
// broken reflections. This uses the two existing baked maps, no extra scene pass.
vec3 nSheen(float wet) {
  if (wet <= 0.001) return vec3(0.0);
  vec3 view = cameraPosition - vNoirWorld;
  view /= max(length(view), 0.001);
  vec2 uv = (vNoirWorld.xz - uMapBox.xy) * uMapBox.zw;
  vec2 offsetUV = view.xz * uMapBox.zw / max(view.y, 0.45);
  vec3 reflected = nStreetLight(uv - offsetUV * 2.8) * 0.65 + nStreetLight(uv - offsetUV * 5.4) * 0.35;
  float grazing = 1.0 - clamp(view.y, 0.0, 1.0);
  vec3 sky = mix(vec3(0.037, 0.054, 0.066), vec3(0.017, 0.033, 0.052), uNight);
  return wet * (0.42 + 0.85 * grazing) * (sky + reflected * uNight * 0.33);
}
`;

const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
blank.needsUpdate = true;
pools.uLampMap.value = blank;
pools.uNeonMap.value = blank;

export interface PoolMaps {
  lamp: THREE.DataTexture;
  neon: THREE.DataTexture;
  box: THREE.Vector4;
}

/** Makes these pool maps the ones every noir material reads (when a city is shown). */
export function usePools(maps: PoolMaps | null) {
  pools.uLampMap.value = maps?.lamp ?? blank;
  pools.uNeonMap.value = maps?.neon ?? blank;
  pools.uMapBox.value.copy(maps?.box ?? new THREE.Vector4(0, 0, 0, 0));
}

/** Bakes the emitters' pools of light into two maps covering x0..x1, z0..z1 (`res` metres per texel). */
export function bakePools(emitters: Emitter[], x0: number, z0: number, x1: number, z1: number, res = 0.5): PoolMaps {
  const W = Math.max(4, Math.ceil((x1 - x0) / res));
  const H = Math.max(4, Math.ceil((z1 - z0) / res));
  const layer = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    return g;
  };
  const lampLight = layer();
  const lampSeed = layer();
  const neonLight = layer();
  const neonClose = layer();
  lampLight.globalCompositeOperation = 'lighter';
  neonLight.globalCompositeOperation = 'lighter';
  const col = new THREE.Color();
  for (const e of emitters) {
    if (e.pool <= 0) continue;
    const cx = (e.x - x0) / res;
    const cy = (e.z - z0) / res;
    const r = e.pool / res;
    if (cx < -r || cy < -r || cx > W + r || cy > H + r) continue;
    col.setHex(e.color);
    const rgb = (a: number) => `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},${a})`;
    const lamp = e.tag[0] === LK.lamp;
    const g = lamp ? lampLight : neonLight;
    const grd = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    grd.addColorStop(0, rgb(e.power));
    grd.addColorStop(0.35, rgb(e.power * 0.55));
    grd.addColorStop(1, rgb(0));
    g.fillStyle = grd;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
    // When it's on: the lamp's seed, or the hour the shop closes (12:00 → 0, 12:00 next day → 1).
    const key = lamp ? e.tag[1] : (((e.tag[3] - 12 + 24) % 24) / 24) * 0.999;
    const k = Math.round(key * 255);
    const kg = lamp ? lampSeed : neonClose;
    kg.fillStyle = `rgb(${k},${k},${k})`;
    kg.beginPath();
    // As wide as the light itself (and a texel more): outside it the key reads 0, which for neon
    // means "open till noon", and would leave a ring of light round a shop that has closed.
    kg.arc(cx, cy, r + 1, 0, Math.PI * 2);
    kg.fill();
  }
  const pack = (light: CanvasRenderingContext2D, key: CanvasRenderingContext2D) => {
    const a = light.getImageData(0, 0, W, H).data;
    const b = key.getImageData(0, 0, W, H).data;
    const out = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      out[i * 4] = a[i * 4];
      out[i * 4 + 1] = a[i * 4 + 1];
      out[i * 4 + 2] = a[i * 4 + 2];
      out[i * 4 + 3] = b[i * 4];
    }
    const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  return {
    lamp: pack(lampLight, lampSeed),
    neon: pack(neonLight, neonClose),
    box: new THREE.Vector4(x0, z0, 1 / (W * res), 1 / (H * res)),
  };
}

// ------------------------------------------------------------------------------- materials

/**
 * Adds the world position (for the pools and the surface texture), the world normal and the
 * surface kind as varyings to a standard material's vertex shader.
 */
function worldVarying(vs: string) {
  return vs.replace('void main() {', 'attribute float aSurf;\nvarying vec3 vNoirWorld;\nvarying vec3 vNoirN;\nvarying float vNoirSurf;\nvoid main() {').replace(
    '#include <project_vertex>',
    `#include <project_vertex>
	vec4 nW = vec4( transformed, 1.0 );
	vec3 nN = objectNormal;
	#ifdef USE_INSTANCING
		nW = instanceMatrix * nW;
		nN = mat3( instanceMatrix ) * nN;
	#endif
	vNoirWorld = ( modelMatrix * nW ).xyz;
	vNoirN = normalize( mat3( modelMatrix ) * nN );
	vNoirSurf = aSurf;`,
  );
}

function tagVarying(vs: string) {
  return vs.replace('void main() {', 'attribute vec4 aLight;\nvarying vec4 vLight;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvLight = aLight;');
}

/** Opaque surfaces (buildings, the ground): lit by the baked pools of street light and neon. */
function pooled(mat: THREE.MeshStandardMaterial, key: string) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, clock, pools);
    shader.vertexShader = worldVarying(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${LIGHT_GLSL}\n${POOL_GLSL}\nvarying vec3 vNoirN;\nvarying float vNoirSurf;\n${SURFACE_GLSL}\nvoid main() {`)
      // The surface's texture first, so the pools of light fall on brick and asphalt, not paint.
      .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb = nDetail( diffuseColor.rgb, vNoirWorld, normalize( vNoirN ), vNoirSurf );')
      // Its relief: mortar, joints, ribs and boards catch the light and the shade.
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix(roughnessFactor, 0.27, nWet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n\tnormal = nBump( - vViewPosition, normal, nBumpH, 0.45, faceDirection );')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += nPool( diffuseColor.rgb ) + nSheen(nWet);');
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

let mats: ReturnType<typeof makeMaterials> | null = null;

function makeMaterials() {
  const solid = pooled(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }), 'noir-solid');
  const ground = pooled(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.62, metalness: 0.05 }), 'noir-ground');

  // Glowing parts: the vertex colour is the light's colour; unlit, they're dull glass.
  const glow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 });
  glow.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, clock);
    shader.vertexShader = tagVarying(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${LIGHT_GLSL}\nvarying vec4 vLight;\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n\tvec3 nCol = diffuseColor.rgb;\n\tdiffuseColor.rgb *= 0.22;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
	vec2 nL = nLight( vLight );
	// A sodium lamp starts a dull red and warms up to orange.
	vec3 nC = mix( vec3( 0.32, 0.04, 0.02 ), nCol, nL.y );
	totalEmissiveRadiance = nC * nL.x * mix( 0.5, 2.4, uNight );`,
      );
  };
  glow.customProgramCacheKey = () => 'noir-glow';

  return { solid, ground, glow };
}

export function noirMaterials() {
  mats ??= makeMaterials();
  return mats;
}

/**
 * A textured material whose emissive map lights up by the tags: windows (rooms behind the
 * glass), signs and neon text. `gain` scales the light at night, `neon` that of the neon in it
 * (big tubes burn out to white long before small ones do).
 */
export function litTextureMaterial(map: THREE.Texture, lit: THREE.Texture, key: string, opts: { gain?: number; neon?: number; alphaTest?: number; side?: THREE.Side } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    map,
    emissiveMap: lit,
    emissive: 0xffffff,
    roughness: 0.35,
    metalness: 0.05,
    alphaTest: opts.alphaTest ?? 0,
    side: opts.side ?? THREE.FrontSide,
  });
  const gain = `${(opts.gain ?? 1.5).toFixed(2)}${opts.neon === undefined ? '' : ` * (vLight.x > 3.5 && vLight.x < 4.5 ? ${opts.neon.toFixed(2)} : 1.0)`}`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, clock);
    shader.vertexShader = tagVarying(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${LIGHT_GLSL}\nvarying vec4 vLight;\nvoid main() {`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= nLight( vLight ).x * mix( 0.06, 1.0, uNight ) * ${gain};`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// ------------------------------------------------------------------------------- light cones

let coneMat: THREE.ShaderMaterial | null = null;

function coneMaterial() {
  coneMat ??= new THREE.ShaderMaterial({
    // Its own fog uniforms (three fills them in), the shared clock's by reference.
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...clock },
    fog: true,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec4 aLight;
      attribute float aFade;
      varying vec4 vLight;
      varying float vFade;
      varying vec3 vCol;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vLight = aLight;
        vFade = aFade;
        vCol = color;
        vN = normalMatrix * normal;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vV = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      ${LIGHT_GLSL}
      #include <fog_pars_fragment>
      varying vec4 vLight;
      varying float vFade;
      varying vec3 vCol;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec2 l = nLight(vLight);
        // Thickest where the eye looks through the middle of the cone, nothing at its silhouette,
        // so a cone reads as a soft shaft of lit air rather than a hard-edged tent.
        float through = smoothstep(0.05, 0.75, abs(dot(normalize(vN), normalize(vV))));
        // Clamped: at the rim vFade is 0 and can interpolate a hair below it, and pow() of a
        // negative is NaN, which bloom would smear over the screen.
        float a = pow(clamp(vFade, 0.0, 1.0), 1.6) * through * l.x * l.y * uNight * (0.026 + 0.15 * uFog);
        // Light added on top is dimmed by the fog between the cone and the eye, not tinted by it:
        // far cones sink into the murk like everything else.
        #if defined( USE_FOG ) && !defined( FOG_EXP2 )
          a *= 1.0 - (fogNear < 0.0 ? noirFog() : smoothstep(fogNear, fogFar, vFogDepth));
        #endif
        gl_FragColor = vec4(vCol * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  return coneMat;
}

/** The light cones under the lamps that have one, as one mesh. `ground` is where they end. */
export function buildCones(emitters: Emitter[], ground: number): THREE.Mesh | null {
  const pos: number[] = [];
  const col: number[] = [];
  const lit: number[] = [];
  const fade: number[] = [];
  const nrm: number[] = [];
  const c = new THREE.Color();
  const SIDES = 10;
  for (const e of emitters) {
    if (!e.cone) continue;
    c.setHex(e.color);
    const h = e.y - ground;
    const r0 = 0.14;
    const r1 = Math.min(3.4, h * 0.55);
    for (let i = 0; i < SIDES; i++) {
      const a0 = (i / SIDES) * Math.PI * 2;
      const a1 = ((i + 1) / SIDES) * Math.PI * 2;
      const top0 = [e.x + Math.cos(a0) * r0, e.y, e.z + Math.sin(a0) * r0];
      const top1 = [e.x + Math.cos(a1) * r0, e.y, e.z + Math.sin(a1) * r0];
      const bot0 = [e.x + Math.cos(a0) * r1, ground, e.z + Math.sin(a0) * r1];
      const bot1 = [e.x + Math.cos(a1) * r1, ground, e.z + Math.sin(a1) * r1];
      // The side's outward normal: radial, tipped up by the flare.
      const up = (r1 - r0) / Math.max(h, 0.1);
      const n = (a: number) => {
        const k = 1 / Math.hypot(1, up);
        return [Math.cos(a) * k, up * k, Math.sin(a) * k];
      };
      const verts: [number[], number, number[]][] = [
        [top0, 1, n(a0)],
        [bot0, 0, n(a0)],
        [bot1, 0, n(a1)],
        [top0, 1, n(a0)],
        [bot1, 0, n(a1)],
        [top1, 1, n(a1)],
      ];
      for (const [p, f, q] of verts) {
        pos.push(p[0], p[1], p[2]);
        nrm.push(q[0], q[1], q[2]);
        col.push(c.r, c.g, c.b);
        lit.push(e.tag[0], e.tag[1], e.tag[2], e.tag[3]);
        fade.push(f);
      }
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(lit, 4));
  g.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, coneMaterial());
  mesh.renderOrder = 5;
  return mesh;
}

/** The river and the harbour share the street-light atlas. Two moving wave trains break
 * the reflected sky and the lamps along the banks into short shifting streaks. */
export function harbourWater(color: number, sea = false) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.37, metalness: 0.18, flatShading: sea });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, clock, pools);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vNoirWorld;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vNoirWorld = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', LIGHT_GLSL + POOL_GLSL + '\nvoid main() {')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec2 river = vNoirWorld.xz;
        float t = uTime * 0.72;
        float swell = sin(river.x * 0.72 + river.y * 0.38 + t + sin(river.y * 0.73 - t));
        float chop = sin(river.y * 3.3 + river.x * 1.79 - t + swell * 1.9);
        float ripple = sin(river.y * 15.0 + swell * 2.5 + t * 2.3 + chop * 1.3)
                     + sin(river.x * 3.81 - river.y * 7.8 - t * 1.4 + sin(river.x + t) * 2.6);
        float crest = smoothstep(1.0, 2.0, ripple) * (0.6 + 0.4 * chop)
                    * (1.0 - smoothstep(0.08, 0.32, length(fwidth(river))));
        vec2 uv = (river - uMapBox.xy + vec2(swell, ripple) * 0.6) * uMapBox.zw;
        vec2 shore = vec2(7.0, 0.0) * uMapBox.zw;
        vec3 light = nStreetLight(uv + shore) + nStreetLight(uv - shore);
        totalEmissiveRadiance += mix(vec3(0.068, 0.12, 0.145), vec3(0.02, 0.047, 0.063), uNight)
          * (0.12 + 0.035 * swell + 0.02 * ripple + 0.22 * crest)
          + (0.06 + 0.33 * crest) * uNight * light;`);
  };
  return material;
}
