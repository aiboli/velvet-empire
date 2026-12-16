import * as THREE from 'three';
import type { BillId } from '../../config/bills';
import { Geo, type Side, type UV4, type V3 } from '../kit/geo';
import { billSize } from './billArt';
import { noirMaterials, litTextureMaterial, tags, type Emitter, type LightTag } from './light';
import { Scraps } from './scraps';
import { buildSteam, type SteamSource } from './steam';
import { billUV, chainLink, signAtlas, windowAtlas } from './textures';
import { Wires } from './wires';

/**
 * One geometry writer per noir material, so a whole city (or one venue) ends up as a few merged
 * meshes: solid (vertex-coloured brick, stone, iron), windows and doors (the window atlas), signs
 * (the sign atlas), glowing parts (lamps, neon tubes, bulbs), chain-link, cloth and litter, wires.
 * Lights that throw light around are recorded as emitters (see light.ts), and steam as its sources.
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

/** Something flat in the city: a corner or the middle of it, the way it runs (left to right seen from the front), and the way it faces. */
interface Flat {
  at: THREE.Vector3;
  u: THREE.Vector3;
  n: THREE.Vector3;
  w: number;
  h: number;
}
/** A bill pasted up somewhere, `at` its middle, so it can be pointed at and read (ui/billCard.ts). */
export interface PostedBill extends Flat {
  id: BillId;
}
/**
 * Bare wall at street level that could take bills, `at` its bottom left corner: a closed shop's
 * shutter, the side of a building, tin cladding, a board fence, or a piece of wall round the back
 * that only the small ads go up on.
 */
export interface BareWall extends Flat {
  kind: 'shutter' | 'side' | 'tin' | 'boards' | 'yard';
  district?: string;
  /** Brick, dark enough to paint on. */
  brick: boolean;
}

/**
 * The whole front or back of a building, `at` its left corner on the ground and `h` up to the roof,
 * with enough about its windows that things can be hung on it later without covering them
 * (noir/overhead.ts). Distances along it run left to right, seen from in front.
 */
export interface Facade extends Flat {
  side: 'front' | 'back';
  /** The height of each floor above the ground floor. Its windows are in equal bays, `pane` wide. */
  floors: readonly number[];
  bays: number;
  pane: number;
  /** The bare band between the heads of one floor's windows and the sills of the next, above the floor. */
  gap: readonly [number, number];
  shop: boolean;
  door?: readonly [number, number];
  /** Stretches with a fire escape or a blade sign on them. */
  taken: readonly (readonly [number, number])[];
  /** How far a loading dock comes out in front of it. */
  dock?: number;
  district?: string;
  /** Put up in the second round, past where you play (noir/rounds.ts). */
  outer?: boolean;
}

/** A clock face whose hands tell the time (noir/clocks.ts): its middle, facing `n`, and its radius. */
export interface Dial {
  at: THREE.Vector3;
  n: THREE.Vector3;
  r: number;
}

export class NoirParts {
  readonly solid = new Geo({ color: true, surface: true });
  readonly win: Geo;
  readonly sign: Geo;
  readonly glow: Geo;
  /** Chain-link: white is galvanised, a brown tint is rust. */
  readonly fence: Geo;
  readonly scrap: Scraps;
  readonly wires: Wires;
  readonly emitters: Emitter[];
  readonly vapour: SteamSource[];
  readonly bills: PostedBill[];
  readonly dials: Dial[];
  readonly walls: BareWall[] = [];
  readonly facades: Facade[] = [];
  private current: THREE.Matrix4 | null = null;

  /**
   * With a `host`, only the solid parts are its own (so a building can be pointed at and lit up);
   * its windows, signs, lights and cloth go into the host's, and are drawn with them.
   */
  constructor(private readonly host?: NoirParts) {
    this.win = host?.win ?? new Geo({ uv: true, light: true });
    this.sign = host?.sign ?? new Geo({ uv: true, light: true });
    this.glow = host?.glow ?? new Geo({ color: true, light: true });
    this.fence = host?.fence ?? new Geo({ uv: true, color: true });
    this.scrap = host?.scrap ?? new Scraps();
    this.wires = host?.wires ?? new Wires();
    this.emitters = host?.emitters ?? [];
    this.vapour = host?.vapour ?? [];
    this.bills = host?.bills ?? [];
    this.dials = host?.dials ?? [];
  }

  /** Sets the transform for everything written next. */
  at(m: THREE.Matrix4 | null): this {
    this.solid.at(m);
    this.win.at(m);
    this.sign.at(m);
    this.glow.at(m);
    this.fence.at(m);
    this.scrap.at(m);
    this.wires.at(m);
    this.current = m;
    return this;
  }

  /** Records a light at a local point (moved by the current transform). */
  emit(x: number, y: number, z: number, e: Omit<Emitter, 'x' | 'y' | 'z'>) {
    _v.set(x, y, z);
    if (this.current) _v.applyMatrix4(this.current);
    this.emitters.push({ ...e, x: _v.x, y: _v.y, z: _v.z });
  }

  /** Steam rising from a local point. */
  steam(x: number, y: number, z: number, size: number, rise: number, thick: number) {
    _v.set(x, y, z);
    if (this.current) _v.applyMatrix4(this.current);
    this.vapour.push({ x: _v.x, y: _v.y, z: _v.z, size, rise, thick });
  }

  /** A window, door or shop window (a cell of the window atlas) on a facade. */
  pane(side: Side, s0: number, s1: number, y0: number, y1: number, plane: number, uv: UV4, tag: LightTag) {
    this.win.light(tag).face(side, s0, s1, y0, y1, plane, 0xffffff, uv);
  }

  /** A sign (a cell of the sign atlas) on a facade. */
  board(side: Side, s0: number, s1: number, y0: number, y1: number, plane: number, uv: UV4, tag: LightTag) {
    this.sign.light(tag).face(side, s0, s1, y0, y1, plane, 0xffffff, uv);
  }

  /** The face of a clock that keeps time, its middle at (s, y) on a facade. */
  dial(side: Side, s: number, y: number, plane: number, r: number) {
    const f = new Face(side, plane), { at, n } = this.flat(f.at(s, y), f.across, f.n, r, r);
    this.dials.push({ at, n, r });
  }

  /** A flat thing in city space, from a local point on it and the ways it runs and faces. */
  private flat(at: V3, u: V3, n: V3, w: number, h: number): Flat {
    const out = { at: new THREE.Vector3(...at), u: new THREE.Vector3(...u), n: new THREE.Vector3(...n), w, h };
    if (this.current) {
      out.at.applyMatrix4(this.current);
      out.u.transformDirection(this.current);
      out.n.transformDirection(this.current);
    }
    return out;
  }

  /** Notes bare wall that bills could be pasted on (noir/billPosting.ts), in the same terms as a board. */
  bare(kind: BareWall['kind'], side: Side, s0: number, s1: number, y0: number, y1: number, plane: number, brick = false) {
    const f = new Face(side, plane);
    this.walls.push({ kind, brick, ...this.flat(f.at(f.right > 0 ? s0 : s1, y0), f.across, f.n, s1 - s0, y1 - y0) });
  }

  /** Notes a front (+z) or back (−z) `w` wide and `h` tall, centred on the building; `taken` in local x. */
  facade(side: '+z' | '-z', w: number, h: number, plane: number, about: Pick<Facade, 'floors' | 'bays' | 'pane' | 'gap'> & { shop?: boolean; taken?: [number, number][]; door?: [number, number]; dock?: number }) {
    const f = new Face(side, plane), k = f.right, turn = ([a, b]: [number, number]): [number, number] => (k > 0 ? [a + w / 2, b + w / 2] : [w / 2 - b, w / 2 - a]);
    this.facades.push({
      ...this.flat(f.at((-k * w) / 2, 0), f.across, f.n, w, h), ...about, shop: !!about.shop, side: k > 0 ? 'front' : 'back',
      taken: (about.taken ?? []).map(turn), door: about.door && turn(about.door),
    });
  }

  /** Records a bill whose paper has just been drawn, `at` its middle, in local terms. */
  post(id: BillId, at: V3, u: V3, n: V3, w: number, h: number) {
    this.bills.push({ id, ...this.flat(at, u, n, w, h) });
  }

  /** Pastes a bill `w` metres wide with its middle at (s, y) on a facade, a little crooked if asked. */
  bill(id: BillId, side: Side, s: number, y: number, w: number, plane: number, tilt = 0, tag = tags.none) {
    const f = new Face(side, plane);
    this.sheet(id, f.at(s, y), f.across, f.n, w, tilt, tag);
  }

  /** Pastes a bill on a bare wall (city space: no transform), `s` along it and `out` in front. */
  paste(id: BillId, wall: BareWall, s: number, y: number, w: number, out: number, tilt = 0) {
    const { at, u, n } = wall;
    this.sheet(id, [at.x + u.x * s + n.x * out, y, at.z + u.z * s + n.z * out], [u.x, 0, u.z], [n.x, 0, n.z], w, tilt, tags.none);
  }

  private sheet(id: BillId, m: V3, u: V3, n: V3, w: number, tilt: number, tag: LightTag) {
    const [pw, ph] = billSize(id), h = (w * ph) / pw, cos = Math.cos(tilt), sin = Math.sin(tilt);
    const corner = (a: number, b: number): V3 => {
      const x = (a * w * cos - b * h * sin) / 2, y = (a * w * sin + b * h * cos) / 2;
      return [m[0] + u[0] * x, m[1] + y, m[2] + u[2] * x];
    };
    this.sign.light(tag).quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), 0xffffff, billUV(id));
    this.post(id, m, u, n, w, h);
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
    if (this.host) return out;
    add(this.win, p.win, false, true);
    add(this.sign, p.sign, false, false);
    add(this.glow, m.glow, false, false);
    add(this.fence, p.fence, true, false);
    if (!this.scrap.empty) {
      const cloth = this.scrap.mesh();
      cloth.castShadow = cloth.receiveShadow = shadows;
      out.push(cloth);
    }
    if (!this.wires.empty) out.push(this.wires.mesh());
    const steam = buildSteam(this.vapour);
    if (steam) out.push(steam);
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

  /** Which way is right, seen from in front: along `u` (1) or against it (−1). */
  get right() {
    return this.side === '-z' || this.side === '+x' ? -1 : 1;
  }
  get across(): V3 {
    const u = this.u, k = this.right;
    return [u[0] * k, 0, u[2] * k];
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
