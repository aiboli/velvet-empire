import * as THREE from 'three';

/**
 * A fast triangle-soup writer for procedural buildings. Shapes are written straight into flat
 * arrays (no intermediate three.js geometries), under a transform set with `at()`, and turned
 * into one BufferGeometry at the end — so a whole city of detailed buildings is a handful of
 * draw calls and builds in a few milliseconds.
 *
 * Local building space: y up, the front faces +z.
 */

export type V3 = readonly [number, number, number];
/** Which way a facade faces, in the shape's local space. */
export type Side = '+z' | '-z' | '+x' | '-x';
/** u0, v0, u1, v1 — u runs left→right and v bottom→top as seen from the front of the face. */
export type UV4 = readonly [number, number, number, number];

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Color();

export class Geo {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] | null;
  readonly uv: number[] | null;
  /** Light tags (noir kit, render/noir/light.ts): what kind of light each vertex belongs to and when it's on. */
  readonly lit: number[] | null;
  /** Surface kinds (noir kit, render/noir/surface.ts): what the material is, for its texture. */
  readonly sur: number[] | null;
  private tag: readonly [number, number, number, number] = [0, 0, 0, 0];
  private kind = 0;
  private m: THREE.Matrix4 | null = null;
  private nm = new THREE.Matrix3();

  constructor(opts: { color?: boolean; uv?: boolean; light?: boolean; surface?: boolean } = {}) {
    this.col = opts.color ? [] : null;
    this.uv = opts.uv ? [] : null;
    this.lit = opts.light ? [] : null;
    this.sur = opts.surface ? [] : null;
  }

  /** The surface kind written with everything after this call (only on writers made with `surface`). */
  surf(kind: number): this {
    this.kind = kind;
    return this;
  }

  /** The surface kind being written now. */
  get surface() {
    return this.kind;
  }

  /** The light tag written with everything after this call (only on writers made with `light`). */
  light(tag: readonly [number, number, number, number]): this {
    this.tag = tag;
    return this;
  }

  /** The transform set with `at()`, if any. */
  get matrix(): THREE.Matrix4 | null {
    return this.m;
  }

  get empty() {
    return this.pos.length === 0;
  }

  /** Transform applied to everything written after this call (null = none). */
  at(m: THREE.Matrix4 | null): this {
    this.m = m;
    if (m) this.nm.getNormalMatrix(m);
    return this;
  }

  private vert(p: V3, n: THREE.Vector3, u: number, v: number) {
    _v.set(p[0], p[1], p[2]);
    if (this.m) _v.applyMatrix4(this.m);
    this.pos.push(_v.x, _v.y, _v.z);
    this.nor.push(n.x, n.y, n.z);
    this.col?.push(_c.r, _c.g, _c.b);
    this.uv?.push(u, v);
    this.lit?.push(this.tag[0], this.tag[1], this.tag[2], this.tag[3]);
    this.sur?.push(this.kind);
  }

  /** Triangle a→b→c, counter-clockwise seen from its front. */
  tri(a: V3, b: V3, c: V3, color = 0xffffff, uvA: readonly [number, number] = [0, 0], uvB: readonly [number, number] = [0, 0], uvC: readonly [number, number] = [0, 0]) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _n.crossVectors(_a, _b);
    if (this.m) _n.applyMatrix3(this.nm);
    _n.normalize();
    _c.set(color);
    this.vert(a, _n, uvA[0], uvA[1]);
    this.vert(b, _n, uvB[0], uvB[1]);
    this.vert(c, _n, uvC[0], uvC[1]);
  }

  /** Quad with corners bottom-left a, bottom-right b, top-right c, top-left d (seen from the front). */
  quad(a: V3, b: V3, c: V3, d: V3, color = 0xffffff, uv: UV4 = [0, 0, 1, 1]) {
    const [u0, v0, u1, v1] = uv;
    this.tri(a, b, c, color, [u0, v0], [u1, v0], [u1, v1]);
    this.tri(a, c, d, color, [u0, v0], [u1, v1], [u0, v1]);
  }

  /** Axis-aligned box between two corners. The bottom face is skipped unless asked for. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, bottom = false) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color); // +x
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color); // -x
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color); // +z
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color); // -z
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color); // top
    if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color);
  }

  /**
   * A flat rectangle on a facade plane. `s0..s1` runs along the face (x for ±z faces, z for ±x
   * faces), `y0..y1` up it, and `plane` is the face's x or z coordinate.
   */
  face(side: Side, s0: number, s1: number, y0: number, y1: number, plane: number, color = 0xffffff, uv: UV4 = [0, 0, 1, 1]) {
    switch (side) {
      case '+z':
        return this.quad([s0, y0, plane], [s1, y0, plane], [s1, y1, plane], [s0, y1, plane], color, uv);
      case '-z':
        return this.quad([s1, y0, plane], [s0, y0, plane], [s0, y1, plane], [s1, y1, plane], color, uv);
      case '+x':
        return this.quad([plane, y0, s1], [plane, y0, s0], [plane, y1, s0], [plane, y1, s1], color, uv);
      case '-x':
        return this.quad([plane, y0, s0], [plane, y0, s1], [plane, y1, s1], [plane, y1, s0], color, uv);
    }
  }

  /**
   * An upright prism (a low-poly cylinder) around (cx, cz). `a0..a1` limits it to an arc
   * (radians, 0 = +x, π/2 = +z); the top cap is then a pie slice.
   */
  prism(cx: number, cz: number, y0: number, y1: number, r: number, sides: number, color: number, a0 = 0, a1 = Math.PI * 2, top = true) {
    for (let i = 0; i < sides; i++) {
      const t0 = a0 + ((a1 - a0) * i) / sides;
      const t1 = a0 + ((a1 - a0) * (i + 1)) / sides;
      const p0: V3 = [cx + Math.cos(t0) * r, 0, cz + Math.sin(t0) * r];
      const p1: V3 = [cx + Math.cos(t1) * r, 0, cz + Math.sin(t1) * r];
      // Seen from outside, increasing angle runs right→left on this side, so p1 is the left corner.
      this.quad([p1[0], y0, p1[2]], [p0[0], y0, p0[2]], [p0[0], y1, p0[2]], [p1[0], y1, p1[2]], color);
      if (top) this.tri([cx, y1, cz], [p1[0], y1, p1[2]], [p0[0], y1, p0[2]], color);
    }
  }

  /** A cone (or pyramid with few sides) standing on y0. */
  cone(cx: number, cz: number, y0: number, h: number, r: number, sides: number, color: number, rot = 0) {
    for (let i = 0; i < sides; i++) {
      const t0 = rot + (Math.PI * 2 * i) / sides;
      const t1 = rot + (Math.PI * 2 * (i + 1)) / sides;
      this.tri([cx + Math.cos(t1) * r, y0, cz + Math.sin(t1) * r], [cx + Math.cos(t0) * r, y0, cz + Math.sin(t0) * r], [cx, y0 + h, cz], color);
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    if (this.col) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.lit) g.setAttribute('aLight', new THREE.Float32BufferAttribute(this.lit, 4));
    if (this.sur) g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.sur, 1));
    g.computeBoundingSphere();
    return g;
  }
}
