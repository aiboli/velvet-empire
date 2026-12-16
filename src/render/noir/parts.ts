import * as THREE from 'three';
import { Geo, type Side, type UV4, type V3 } from '../kit/geo';
import { noirMaterials, litTextureMaterial, type Emitter, type LightTag } from './light';
import { chainLink, signAtlas, windowAtlas } from './textures';

/**
 * One geometry writer per noir material, so a whole city (or one venue) ends up as a few merged
 * meshes: solid (vertex-coloured brick, stone, iron), windows and doors (the window atlas), signs
 * (the sign atlas), glowing parts (lamps, neon tubes, bulbs), chain-link. Lights that throw light
 * around are recorded as emitters (see light.ts).
 *
 * Local space as in the city-pop kit: ground at y = 0, the front faces +z.
 */

let shared: { win: THREE.MeshStandardMaterial; sign: THREE.MeshStandardMaterial; fence: THREE.MeshStandardMaterial } | null = null;

export function partMaterials() {
  if (!shared) {
    const w = windowAtlas();
    const s = signAtlas();
    shared = {
      win: litTextureMaterial(w.map, w.lit, 'noir-win', { gain: 1.45 }),
      sign: litTextureMaterial(s.map, s.map, 'noir-sign', { gain: 1.25, alphaTest: 0.35, side: THREE.DoubleSide }),
      fence: new THREE.MeshStandardMaterial({ map: chainLink(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 }),
    };
  }
  return shared;
}

const _v = new THREE.Vector3();

export class NoirParts {
  readonly solid = new Geo({ color: true, surface: true });
  readonly win = new Geo({ uv: true, light: true });
  readonly sign = new Geo({ uv: true, light: true });
  readonly glow = new Geo({ color: true, light: true });
  /** Chain-link: white is galvanised, a brown tint is rust. */
  readonly fence = new Geo({ uv: true, color: true });
  readonly emitters: Emitter[] = [];
  private current: THREE.Matrix4 | null = null;

  /** Sets the transform for everything written next. */
  at(m: THREE.Matrix4 | null): this {
    this.solid.at(m);
    this.win.at(m);
    this.sign.at(m);
    this.glow.at(m);
    this.fence.at(m);
    this.current = m;
    return this;
  }

  /** Records a light at a local point (moved by the current transform). */
  emit(x: number, y: number, z: number, e: Omit<Emitter, 'x' | 'y' | 'z'>) {
    _v.set(x, y, z);
    if (this.current) _v.applyMatrix4(this.current);
    this.emitters.push({ ...e, x: _v.x, y: _v.y, z: _v.z });
  }

  /** A window, door or shop window (a cell of the window atlas) on a facade. */
  pane(side: Side, s0: number, s1: number, y0: number, y1: number, plane: number, uv: UV4, tag: LightTag) {
    this.win.light(tag).face(side, s0, s1, y0, y1, plane, 0xffffff, uv);
  }

  /** A sign (a cell of the sign atlas) on a facade. */
  board(side: Side, s0: number, s1: number, y0: number, y1: number, plane: number, uv: UV4, tag: LightTag) {
    this.sign.light(tag).face(side, s0, s1, y0, y1, plane, 0xffffff, uv);
  }

  /** A glowing box (a bulb, a tube, a lens). */
  lit(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, tag: LightTag) {
    this.glow.light(tag).box(x0, y0, z0, x1, y1, z1, color, true);
  }

  meshes(shadows = true): THREE.Mesh[] {
    const m = noirMaterials();
    const p = partMaterials();
    const out: THREE.Mesh[] = [];
    const add = (geo: Geo, mat: THREE.Material, cast: boolean, receive: boolean) => {
      if (geo.empty) return;
      const mesh = new THREE.Mesh(geo.build(), mat);
      mesh.castShadow = shadows && cast;
      mesh.receiveShadow = shadows && receive;
      out.push(mesh);
    };
    add(this.solid, m.solid, true, true);
    add(this.win, p.win, false, true);
    add(this.sign, p.sign, false, false);
    add(this.glow, m.glow, false, false);
    add(this.fence, p.fence, true, false);
    return out;
  }
}

// ------------------------------------------------------------------------------- shape helpers

/**
 * A box spanned by three edge vectors from a corner: o + i·a + j·b + k·c for i, j, k in 0..1.
 * For slanted parts: stairs, ladders, awnings, braces, lamp arms.
 */
export function para(g: Geo, o: V3, a: V3, b: V3, c: V3, color: number) {
  // Keep it right-handed so the faces wind outwards.
  const det = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  if (det < 0) {
    o = [o[0] + c[0], o[1] + c[1], o[2] + c[2]];
    c = [-c[0], -c[1], -c[2]];
  }
  const P = (i: number, j: number, k: number): V3 => [o[0] + a[0] * i + b[0] * j + c[0] * k, o[1] + a[1] * i + b[1] * j + c[1] * k, o[2] + a[2] * i + b[2] * j + c[2] * k];
  // Same corner order as Geo.box with x→a, y→b, z→c.
  g.quad(P(1, 0, 1), P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), color);
  g.quad(P(0, 0, 0), P(0, 0, 1), P(0, 1, 1), P(0, 1, 0), color);
  g.quad(P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1), color);
  g.quad(P(1, 0, 0), P(0, 0, 0), P(0, 1, 0), P(1, 1, 0), color);
  g.quad(P(0, 1, 1), P(1, 1, 1), P(1, 1, 0), P(0, 1, 0), color);
  g.quad(P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1), color);
}

/** A beam of square section `t` from point p to point q (posts, rails, braces, arms). */
export function beam(g: Geo, p: V3, q: V3, t: number, color: number) {
  const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const len = Math.hypot(d[0], d[1], d[2]) || 1;
  // Any vector not parallel to d, then two perpendiculars.
  const ref: V3 = Math.abs(d[1]) / len > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const cross = (u: V3, v: V3): V3 => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const unit = (u: V3): V3 => {
    const l = Math.hypot(u[0], u[1], u[2]) || 1;
    return [(u[0] / l) * t, (u[1] / l) * t, (u[2] / l) * t];
  };
  const a = unit(cross(d, ref));
  const b = unit(cross(d, a));
  const o: V3 = [p[0] - a[0] / 2 - b[0] / 2, p[1] - a[1] / 2 - b[1] / 2, p[2] - a[2] / 2 - b[2] / 2];
  para(g, o, a, d, b, color);
}

/**
 * A facade's frame: converts (along, up, out) on one face of a building into local coordinates.
 * `along` runs in +x for ±z faces and +z for ±x faces; `out` is the distance in front of the face.
 */
export class Face {
  constructor(
    readonly side: Side,
    readonly plane: number,
  ) {}

  get sign() {
    return this.side === '+z' || this.side === '+x' ? 1 : -1;
  }

  /** A point on (or in front of) the face. */
  at(s: number, y: number, out = 0): V3 {
    const n = this.plane + this.sign * out;
    return this.side === '+z' || this.side === '-z' ? [s, y, n] : [n, y, s];
  }

  /** The unit vector along the face, and the outward normal. */
  get u(): V3 {
    return this.side === '+z' || this.side === '-z' ? [1, 0, 0] : [0, 0, 1];
  }
  get n(): V3 {
    const k = this.sign;
    return this.side === '+z' || this.side === '-z' ? [0, 0, k] : [k, 0, 0];
  }

  /** An axis-aligned box standing out of the face: along s0..s1, up y0..y1, out o0..o1. */
  box(g: Geo, s0: number, s1: number, y0: number, y1: number, o0: number, o1: number, color: number, bottom = false) {
    const a = this.at(s0, y0, o0);
    const b = this.at(s1, y1, o1);
    g.box(a[0], a[1], a[2], b[0], b[1], b[2], color, bottom);
  }

  /** A flat quad on the face, `out` in front of it. */
  quadOn(g: Geo, s0: number, s1: number, y0: number, y1: number, out: number, color: number, uv?: UV4) {
    g.face(this.side, s0, s1, y0, y1, this.plane + this.sign * out, color, uv);
  }
}
