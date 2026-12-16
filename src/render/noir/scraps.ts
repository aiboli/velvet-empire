import * as THREE from 'three';
import type { UV4, V3 } from '../kit/geo';
import { LIGHT_GLSL, POOL_GLSL, clock, pools, tags, type LightTag } from './light';
import { scrapSize, scrapTexture, scrapUV, type ScrapId } from './scrapArt';

/**
 * Thin things cut out of one atlas (noir/scrapArt.ts): litter and cast iron lying flat on the
 * ground, and cloth that hangs and stirs in the wind. A whole city's worth is one mesh. It takes
 * the street's light like everything else, and cloth moves in the vertex shader: each corner
 * carries how far it may swing, so a banner is still along its rope and loose at its hem.
 */

const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();
const _c = new THREE.Color(), _m = new THREE.Matrix3();

export interface Hang {
  /** How far the loose end swings (m). */
  swing?: number;
  /** Columns and rows of the cloth, and how deep its folds are (m). */
  cols?: number;
  rows?: number;
  fold?: number;
  color?: number;
  /** Printed on both sides. */
  both?: boolean;
  tag?: LightTag;
}

export class Scraps {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uvs: number[] = [];
  private readonly col: number[] = [];
  private readonly lit: number[] = [];
  private readonly sway: number[] = [];
  private tag: LightTag = tags.none;
  private m: THREE.Matrix4 | null = null;

  at(m: THREE.Matrix4 | null) {
    this.m = m;
    if (m) _m.getNormalMatrix(m);
    return this;
  }
  light(tag: LightTag) {
    this.tag = tag;
    return this;
  }
  get empty() {
    return !this.pos.length;
  }

  /** Corners bottom-left, bottom-right, top-right, top-left, seen from the front; `swing` is how far the bottom and the top two move, along local `dir`. */
  quad(a: V3, b: V3, c: V3, d: V3, uv: UV4, color = 0xffffff, swing: readonly [number, number] = [0, 0], dir: V3 = [0, 0, 1]) {
    const [u0, v0, u1, v1] = uv;
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    _n.crossVectors(_a, _b);
    if (this.m) _n.applyMatrix3(_m.getNormalMatrix(this.m));
    _n.normalize();
    _a.set(...dir);
    if (this.m) _a.transformDirection(this.m);
    _c.set(color);
    for (const [p, u, v, s] of [[a, u0, v0, swing[0]], [b, u1, v0, swing[0]], [c, u1, v1, swing[1]], [a, u0, v0, swing[0]], [c, u1, v1, swing[1]], [d, u0, v1, swing[1]]] as const) {
      _p.set(p[0], p[1], p[2]);
      if (this.m) _p.applyMatrix4(this.m);
      this.pos.push(_p.x, _p.y, _p.z);
      this.nor.push(_n.x, _n.y, _n.z);
      this.uvs.push(u, v);
      this.col.push(_c.r, _c.g, _c.b);
      this.lit.push(...this.tag);
      this.sway.push(_a.x * s, _a.z * s);
    }
  }

  /** Lies flat, its middle at (x, y, z) and `w` metres wide, turned about the vertical. */
  lay(id: ScrapId, x: number, y: number, z: number, w: number, turn = 0, color = 0xffffff) {
    const [pw, ph] = scrapSize(id), h = (w * ph) / pw, cos = Math.cos(turn), sin = Math.sin(turn);
    const at = (i: number, k: number): V3 => {
      const px = (i * w) / 2, pz = (k * h) / 2;
      return [x + px * cos + pz * sin, y, z - px * sin + pz * cos];
    };
    this.quad(at(-1, 1), at(1, 1), at(1, -1), at(-1, -1), scrapUV(id), color);
  }

  /** A rigid board standing with its bottom left corner at `o`, running along `u` (a unit vector on the level). */
  board(id: ScrapId, o: V3, u: V3, w: number, both = false, color = 0xffffff) {
    const [pw, ph] = scrapSize(id), h = (w * ph) / pw, n: V3 = [-u[2], 0, u[0]], uv = scrapUV(id);
    const face = (k: number, out: number) => {
      const s = k < 0 ? w : 0, q = (a: number, y: number): V3 => [o[0] + u[0] * (s + a * k) + n[0] * out, o[1] + y, o[2] + u[2] * (s + a * k) + n[2] * out];
      this.quad(q(0, 0), q(w, 0), q(w, h), q(0, h), uv, color);
    };
    face(1, both ? 0.012 : 0);
    if (both) face(-1, -0.012);
  }

  /**
   * Cloth hung by its top edge from `a` to `b`, left to right seen from the front, `drop` metres
   * long. The edge may slope (a flag on a slanted pole); the cloth still hangs straight down.
   * `sag` lets the edge droop between its ends.
   */
  hang(id: ScrapId, a: V3, b: V3, drop: number, { swing = 0.06, cols = 3, rows = 2, fold = 0.04, color = 0xffffff, both = false, tag = tags.none }: Hang = {}, sag = 0) {
    this.tag = tag;
    const [u0, v0, u1, v1] = scrapUV(id), len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const n: V3 = [-(b[2] - a[2]) / len, 0, (b[0] - a[0]) / len], seed = a[0] * 3.1 + a[1] * 1.7 + a[2] * 2.3;
    const at = (i: number, j: number, out: number): V3 => {
      const s = i / cols, t = j / rows, wave = Math.sin(seed + i * 2.2 + t) * fold * t + out;
      return [a[0] + (b[0] - a[0]) * s + n[0] * wave, a[1] + (b[1] - a[1]) * s - sag * 4 * s * (1 - s) - drop * t, a[2] + (b[2] - a[2]) * s + n[2] * wave];
    };
    const face = (out: number, back: boolean) => {
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const l = back ? i + 1 : i, r = back ? i : i + 1;
        const ua = u0 + ((u1 - u0) * i) / cols, ub = u0 + ((u1 - u0) * (i + 1)) / cols;
        const uv: UV4 = [back ? u0 + u1 - ub : ua, v1 + ((v0 - v1) * (j + 1)) / rows, back ? u0 + u1 - ua : ub, v1 + ((v0 - v1) * j) / rows];
        this.quad(at(l, j + 1, out), at(r, j + 1, out), at(r, j, out), at(l, j, out), uv, color, [(swing * (j + 1)) / rows, (swing * j) / rows], n);
      }
    };
    face(both ? 0.012 : 0, false);
    if (both) face(-0.012, true);
    this.tag = tags.none;
  }

  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    const set = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    set('position', this.pos, 3);
    set('normal', this.nor, 3);
    set('uv', this.uvs, 2);
    set('color', this.col, 3);
    set('aLight', this.lit, 4);
    set('aSway', this.sway, 2);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material());
    mesh.name = 'Rustport • litter, cloth and cast iron';
    return mesh;
  }
}

let mat: THREE.MeshStandardMaterial | null = null;
function material() {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial({
    map: scrapTexture(), vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.94,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, clock, pools);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float uTime;\nattribute vec4 aLight;\nattribute vec2 aSway;\nvarying vec4 vLight;\nvarying vec3 vNoirWorld;\nvoid main() {')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
	vLight = aLight;
	// Gusts cross the town slowly; every piece of cloth flutters a little in between.
	float nGust = 0.55 + 0.45 * sin( uTime * 0.31 - position.x * 0.06 + position.z * 0.04 );
	float nWind = sin( uTime * 1.35 + position.x * 0.7 + position.z * 0.9 ) + 0.4 * sin( uTime * 3.1 + position.x * 1.9 - position.z * 1.3 + position.y );
	transformed.xz += aSway * nWind * nGust;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n\tvNoirWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${LIGHT_GLSL}\n${POOL_GLSL}\nvarying vec4 vLight;\nvoid main() {`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += nPool( diffuseColor.rgb ) + diffuseColor.rgb * nLight( vLight ).x * uNight;');
  };
  mat.customProgramCacheKey = () => 'noir-scraps';
  return mat;
}
