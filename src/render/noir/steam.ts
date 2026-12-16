import * as THREE from 'three';
import { LIGHT_GLSL, POOL_GLSL, clock, pools } from './light';

/**
 * Steam off the town's old heating mains: soft puffs that rise out of covers, grates and roof
 * vents, widen, lean with the wind and thin away. Every puff runs on the shared clock in the
 * vertex shader, so a whole city of them is one mesh with nothing to update. At night they take
 * the colour of the street light they stand in.
 */

export interface SteamSource {
  x: number;
  y: number;
  z: number;
  /** How wide it starts, how high it gets (m), and how thick it is (0..1). */
  size: number;
  rise: number;
  thick: number;
}

const PUFFS = 10;

export function buildSteam(sources: readonly SteamSource[]): THREE.Mesh | null {
  if (!sources.length) return null;
  const pos: number[] = [], corner: number[] = [], puff: number[] = [];
  for (const s of sources) for (let i = 0; i < PUFFS; i++) {
    const phase = i / PUFFS + ((s.x * 0.37 + s.z * 0.61) % 1);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      pos.push(s.x, s.y, s.z);
      corner.push(a, b);
      puff.push(phase, s.size, s.rise, s.thick);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('aPuff', new THREE.Float32BufferAttribute(puff, 4));
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 12;
  const mesh = new THREE.Mesh(g, material());
  mesh.name = 'Rustport • steam';
  mesh.renderOrder = 4;
  return mesh;
}

let mat: THREE.ShaderMaterial | null = null;
function material() {
  return (mat ??= puffs(/* glsl */ `
      #include <fog_pars_vertex>
      uniform float uTime;
      attribute vec2 aCorner;
      attribute vec4 aPuff;
      varying vec3 vNoirWorld;
      varying vec2 vCorner;
      varying vec2 vPuff;
      void main() {
        float rise = aPuff.z;
        float turn = uTime * 0.36 / rise + aPuff.x;
        float age = fract(turn);
        // Each time round it goes a slightly different way.
        float way = fract(sin(dot(vec2(floor(turn), aPuff.x), vec2(12.9898, 78.233))) * 4375.85) * 6.2832;
        vec3 c = position;
        c.y += rise * pow(age, 0.85);
        c.xz += vec2(0.34, 0.16) * rise * age * age * (0.75 + 0.35 * sin(uTime * 0.21 + position.x * 0.1));
        c.xz += vec2(cos(way), sin(way)) * aPuff.y * 0.45 * age;
        float s = aPuff.y * (0.7 + 1.7 * age);
        vec4 mvPosition = viewMatrix * vec4(c, 1.0);
        float a = way + age * 0.8;
        mvPosition.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * aCorner * s;
        vNoirWorld = position;
        vCorner = aCorner;
        vPuff = vec2(way, aPuff.w * smoothstep(0.0, 0.14, age) * pow(1.0 - age, 1.35));
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`));
}

/** The look of a puff, given where its vertex shader puts it: `vPuff` is which way it's turned and how thick it is. */
function puffs(vertexShader: string, dark = 'vec3(0.045, 0.06, 0.078)') {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...clock, ...pools },
    fog: true,
    vertexShader,
    fragmentShader: /* glsl */ `
      ${LIGHT_GLSL}
      ${POOL_GLSL}
      #include <fog_pars_fragment>
      varying vec2 vCorner;
      varying vec2 vPuff;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      void main() {
        vec2 p = vCorner * 1.9 + vPuff.x * 7.0;
        float n = 0.65 * noise(p) + 0.35 * noise(p * 2.3 + 4.0);
        float a = vPuff.y * smoothstep(1.0, 0.1, length(vCorner) + (n - 0.5) * 0.9);
        if (a < 0.004) discard;
        vec2 uv = (vNoirWorld.xz - uMapBox.xy) * uMapBox.zw;
        vec3 col = mix(vec3(0.6, 0.63, 0.65), ${dark}, uNight) + nStreetLight(uv) * uNight * 0.85;
        gl_FragColor = vec4(col * (0.86 + 0.28 * n), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Smoke from something that moves: each puff stays where it was let go, and the plume trails away
 * behind. Puffs are written once, as they leave the chimney; the shader does the rest.
 */
export class SmokeTrail {
  readonly mesh: THREE.Mesh;
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly puffs: THREE.InstancedBufferAttribute;
  private next = 0;

  constructor(private readonly count: number) {
    const g = new THREE.InstancedBufferGeometry();
    const corners = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(18), 3));
    g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corners, 2));
    this.from = new THREE.InstancedBufferAttribute(new Float32Array(count * 4).fill(-1e4), 4).setUsage(THREE.DynamicDrawUsage);
    this.puffs = new THREE.InstancedBufferAttribute(new Float32Array(count * 4).fill(1), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aPuff', this.puffs);
    g.instanceCount = count;
    this.mesh = new THREE.Mesh(g, trailMaterial());
    this.mesh.name = 'Rustport • engine smoke';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  /** Lets one go at a point: how wide it starts, how high it gets, how thick it is and how long it lasts (s). */
  puff(x: number, y: number, z: number, size: number, rise: number, thick: number, life: number) {
    const i = this.next;
    this.next = (i + 1) % this.count;
    this.from.setXYZW(i, x, y, z, clock.uTime.value);
    this.puffs.setXYZW(i, size, rise, thick, life);
    this.from.needsUpdate = this.puffs.needsUpdate = true;
  }
}

let trailMat: THREE.ShaderMaterial | null = null;
function trailMaterial() {
  return (trailMat ??= puffs(/* glsl */ `
      #include <fog_pars_vertex>
      uniform float uTime;
      attribute vec2 aCorner;
      attribute vec4 aFrom;
      attribute vec4 aPuff;
      varying vec3 vNoirWorld;
      varying vec2 vCorner;
      varying vec2 vPuff;
      void main() {
        float age = clamp((uTime - aFrom.w) / aPuff.w, 0.0, 1.0);
        float way = fract(sin(dot(aFrom.xw, vec2(12.9898, 78.233))) * 4375.85) * 6.2832;
        vec3 c = aFrom.xyz;
        c.y += aPuff.y * pow(age, 0.6);
        c.xz += vec2(0.5, 0.24) * aPuff.y * age * age + vec2(cos(way), sin(way)) * aPuff.x * 0.7 * age;
        float s = aPuff.x * (0.75 + 2.6 * age) * step(age, 0.999);
        vec4 mvPosition = viewMatrix * vec4(c, 1.0);
        float a = way + age * 1.1;
        mvPosition.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * aCorner * s;
        vNoirWorld = c;
        vCorner = aCorner;
        vPuff = vec2(way, aPuff.z * smoothstep(0.0, 0.05, age) * pow(1.0 - age, 1.4));
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`, 'vec3(0.1, 0.11, 0.135)'));
}
