import * as THREE from 'three';
import type { Rng } from '../../sim/rng';
import type { Geo, V3 } from '../kit/geo';
import { tags } from './light';
import { beam, para, type NoirParts } from './parts';
import { SURF } from './surface';

/**
 * What lies about on a working quay: oil drums, pallets, fork-lift trucks, barbed wire, cable
 * reels, lobster pots. Each comes fresh from the store or long forgotten in a corner. Where they
 * stand is decided in dockyard.ts. Local space: the quay at y = 0, the water a metre below.
 */

export const IRON = 0x2a3035, STEEL = 0x7d858a, GALV = 0x9aa3a6, RUBBER = 0x17171a, TIMBER = 0x7a5738, PALE = 0xb08a5a;
/** Fresh paint, as the oil companies sell it, and what the salt air makes of it. */
export const PAINTS = [0x2a4d73, 0x8f3026, 0x2e5c46, 0xb98429, 0x404a52];
const RUSTS = [0x6e3a24, 0x5a3322, 0x7d4a2c, 0x4a2e24];

export const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

/** A cylinder between any two points: drums on their side, wheels, reels, pipes. */
export function tube(g: Geo, a: V3, b: V3, r: number, sides: number, color: number, cap = color) {
  const w = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const u = new THREE.Vector3(...(Math.abs(w.y) > 0.9 ? [1, 0, 0] : [0, 1, 0]) as [number, number, number]).cross(w).normalize();
  const v = new THREE.Vector3().crossVectors(w, u);
  const ring = (o: V3, i: number): V3 => {
    const t = (i * Math.PI * 2) / sides, c = Math.cos(t) * r, s = Math.sin(t) * r;
    return [o[0] + u.x * c + v.x * s, o[1] + u.y * c + v.y * s, o[2] + u.z * c + v.z * s];
  };
  for (let i = 0; i < sides; i++) {
    g.quad(ring(a, i), ring(a, i + 1), ring(b, i + 1), ring(b, i), color);
    g.tri(b, ring(b, i), ring(b, i + 1), cap);
    g.tri(a, ring(a, i + 1), ring(a, i), cap);
  }
}

// ------------------------------------------------------------------------------- drums

/** A 55-gallon drum standing up. A worn one has rusted through all but a patch of its paint. */
export function drum(g: Geo, rng: Rng, x: number, z: number, y = 0, worn = false, paint = rng.pick(PAINTS)) {
  const body = worn ? rng.pick(RUSTS) : paint, turn = rng.range(0, 6);
  g.surf(SURF.plain).prism(x, z, y, y + 0.87, 0.285, 10, body);
  for (const r of [0.28, 0.56]) g.prism(x, z, y + r, y + r + 0.045, 0.305, 10, shade(body, worn ? 0.8 : 1.15), 0, Math.PI * 2, false);
  g.prism(x, z, y + 0.83, y + 0.89, 0.3, 10, shade(body, 0.7));
  g.prism(x, z, y + 0.84, y + 0.895, 0.25, 8, shade(body, worn ? 0.55 : 0.85));
  if (worn) g.prism(x, z, y + 0.33, y + 0.56, 0.291, 4, shade(paint, 0.75), turn, turn + 2.2, false);
  else {
    g.prism(x, z, y + 0.36, y + 0.52, 0.291, 10, 0xc9bd9c, 0, Math.PI * 2, false);
    g.prism(x + Math.cos(turn) * 0.16, z + Math.sin(turn) * 0.16, y + 0.89, y + 0.92, 0.045, 4, STEEL);
  }
}

/** One that's been knocked over, with what ran out of it. */
export function fallenDrum(g: Geo, rng: Rng, x: number, z: number, worn = true) {
  const a = rng.range(0, Math.PI), c = Math.cos(a), s = Math.sin(a), paint = rng.pick(PAINTS), body = worn ? rng.pick(RUSTS) : paint;
  const at = (t: number): V3 => [x + c * t, 0.3, z + s * t];
  stain(g, x + c * 0.8, z + s * 0.8, rng.range(0.5, 0.95));
  g.surf(SURF.plain);
  tube(g, at(-0.44), at(0.44), 0.285, 10, body, shade(body, 0.6));
  for (const t of [-0.43, -0.14, 0.14, 0.41]) tube(g, at(t - 0.02), at(t + 0.02), 0.306, 10, shade(body, 0.8));
}

/** Oil soaked into the setts. */
export function stain(g: Geo, x: number, z: number, r: number) {
  g.surf(SURF.plain).prism(x, z, 0, 0.012, r, 9, 0x17171b);
  g.prism(x + r * 0.7, z + r * 0.3, 0, 0.013, r * 0.5, 7, 0x1c1b1e);
}

// ------------------------------------------------------------------------------- pallets, sacks, crates

export function pallet(g: Geo, x: number, z: number, y = 0, color = PALE, turn = false) {
  const [w, d] = turn ? [0.5, 0.6] : [0.6, 0.5];
  g.surf(SURF.wood);
  for (const k of [-1, 0, 1]) {
    if (turn) g.box(x - 0.05 + k * (w - 0.06), y, z - d, x + 0.05 + k * (w - 0.06), y + 0.1, z + d, shade(color, 0.7));
    else g.box(x - w, y, z - 0.05 + k * (d - 0.06), x + w, y + 0.1, z + 0.05 + k * (d - 0.06), shade(color, 0.7));
  }
  for (let i = 0; i < 5; i++) {
    const t = -1 + (i + 0.5) * 0.4;
    if (turn) g.box(x - w, y + 0.1, z + t * d - 0.085, x + w, y + 0.135, z + t * d + 0.085, color);
    else g.box(x + t * w - 0.1, y + 0.1, z - d, x + t * w + 0.1, y + 0.135, z + d, color);
  }
  g.surf(SURF.plain);
}

export function pallets(g: Geo, rng: Rng, x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) pallet(g, x + rng.range(-0.06, 0.06), z + rng.range(-0.06, 0.06), i * 0.137, rng.pick([PALE, 0x9a774c, 0x856544]));
}

/** Four drums on a pallet, `high` layers of them. */
export function palletOfDrums(g: Geo, rng: Rng, x: number, z: number, high: number, paint = rng.pick(PAINTS), y = 0) {
  for (let k = 0; k < high; k++) {
    pallet(g, x, z, y + k * 1.04);
    for (const a of [-0.3, 0.3]) for (const b of [-0.3, 0.3]) drum(g, rng, x + a, z + b, y + 0.135 + k * 1.04, false, paint);
  }
}

export function sacks(g: Geo, rng: Rng, x: number, z: number, layers: number) {
  pallet(g, x, z);
  g.surf(SURF.plain);
  const cloth = rng.pick([0xa98f62, 0x8f8064, 0xb7a079]);
  for (let k = 0; k < layers; k++) for (const a of [-0.3, 0.3]) for (const b of [-0.24, 0.24]) {
    const [w, d] = [0.27, 0.22], o = rng.range(-0.03, 0.03), y = 0.135 + k * 0.17, c = shade(cloth, rng.range(0.85, 1.1));
    g.box(x + a - w + o, y, z + b - d, x + a + w + o, y + 0.17, z + b + d, c);
    g.box(x + a - w - 0.03 + o, y + 0.05, z + b - d * 0.5, x + a + w + 0.03 + o, y + 0.12, z + b + d * 0.5, shade(c, 0.85));
  }
}

/** A planked case with battens and steel straps. */
export function crate(g: Geo, x: number, z: number, y: number, w: number, h: number, d: number, color = 0x9e744d) {
  const [a, b] = [w / 2, d / 2];
  g.surf(SURF.wood).box(x - a, y, z - b, x + a, y + h, z + b, color);
  g.surf(SURF.plain);
  for (const s of [-1, 1]) {
    for (const t of [0.04, h - 0.13]) g.box(x - a - 0.02, y + t, z + s * b - 0.02, x + a + 0.02, y + t + 0.09, z + s * b + 0.02, shade(color, 1.25));
    beam(g, [x - a + 0.06, y + 0.12, z + s * (b + 0.015)], [x + a - 0.06, y + h - 0.12, z + s * (b + 0.015)], 0.07, shade(color, 1.25));
    g.box(x + s * w * 0.28 - 0.025, y, z - b - 0.03, x + s * w * 0.28 + 0.025, y + h + 0.015, z + b + 0.03, IRON);
  }
}

/** Deck cargo lashed down under tarpaulin. */
export function tarped(g: Geo, x: number, z: number, w: number, h: number, d: number, color: number) {
  const [a, b, t] = [w / 2, d / 2, 0.72], y = h * 0.72, R = (k: number, yy: number): V3[] => [[x - a * k, yy, z - b * k], [x + a * k, yy, z - b * k], [x + a * k, yy, z + b * k], [x - a * k, yy, z + b * k]];
  g.surf(SURF.plain);
  const rings = [R(1.04, 0.05), R(1, y), R(t, h)];
  for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, lo = rings[k], hi = rings[k + 1];
    g.quad(lo[j], lo[i], hi[i], hi[j], shade(color, i % 2 ? 0.92 : 1));
  }
  const top = rings[2];
  g.quad(top[3], top[2], top[1], top[0], shade(color, 1.12));
  for (const s of [-0.5, 0.05, 0.55]) {
    const px = x + s * a;
    for (const e of [-1, 1]) {
      beam(g, [px, 0.1, z + e * b * 1.05], [px, y, z + e * b * 1.01], 0.04, 0xb09a6c);
      beam(g, [px, y, z + e * b * 1.01], [px, h + 0.01, z + e * b * t], 0.04, 0xb09a6c);
    }
    beam(g, [px, h + 0.01, z - b * t], [px, h + 0.01, z + b * t], 0.04, 0xb09a6c);
  }
}

// ------------------------------------------------------------------------------- fork-lifts

export interface Forklift {
  paint: number;
  /** Left to rust: a wheel gone, weeds through the floor, no lamps. */
  dead?: boolean;
  /** Height of the forks. */
  lift?: number;
  seed?: number;
}

/** A fork-lift truck, its forks towards +x. Returns the point on the forks where a load sits. */
export function forklift(p: NoirParts, rng: Rng, { paint, dead = false, lift = 0.12, seed = 0.4 }: Forklift): V3 {
  const g = p.solid.surf(dead ? SURF.paint : SURF.plain);
  const body = dead ? shade(paint, 0.62) : paint, dark = dead ? 0x3d2a20 : IRON, mast = dead ? 0x5a3322 : 0x3c444a;
  g.box(-0.95, 0.26, -0.5, 0.42, 0.7, 0.5, body, true);
  g.box(-1.18, 0.24, -0.53, -0.72, 1.06, 0.53, shade(body, 0.86), true);
  g.box(-0.74, 0.7, -0.42, -0.3, 1.0, 0.42, body);
  g.box(0.16, 0.7, -0.42, 0.4, 1.12, 0.42, body);
  g.surf(SURF.plain);
  // Black and yellow across the counterweight, a grille, a seat and the wheel.
  for (let i = 0; i < 5; i++) g.box(-1.2, 0.32 + (i % 2) * 0.02, -0.5 + i * 0.21, -1.17, 0.5, -0.4 + i * 0.21, dead ? 0x4a3a26 : i % 2 ? 0xd9a62c : 0x1d1c1e);
  for (let i = 0; i < 4; i++) g.box(-1.2, 0.62 + i * 0.09, -0.32, -1.17, 0.66 + i * 0.09, 0.32, dark);
  g.box(-0.68, 1.0, -0.24, -0.26, 1.1, 0.24, dead ? 0x3a2c24 : 0x2c2522);
  if (!dead) para(g, [-0.72, 1.08, -0.23], [-0.12, 0.42, 0], [0.09, 0, 0], [0, 0, 0.46], 0x2c2522);
  beam(g, [0.2, 1.05, 0], [0.04, 1.28, 0], 0.045, dark);
  tube(g, [0.05, 1.27, 0], [0.03, 1.3, 0], 0.19, 10, 0x1d1c1e, dead ? 0x3d2a20 : 0x4a4038);
  // The cage over the driver. On a wreck half of it has gone for scrap.
  for (const z of [-0.45, 0.45]) {
    beam(g, [-0.9, 1.0, z], [-0.72, 2.02, z], 0.06, dark);
    if (!dead || z > 0) beam(g, [0.36, 1.08, z], [0.24, 2.02, z], 0.06, dark);
    if (!dead || z > 0) beam(g, [-0.76, 2.02, z], [0.3, 2.02, z], 0.06, dark);
  }
  for (let i = 0; i < (dead ? 2 : 6); i++) beam(g, [-0.72 + i * 0.19, 2.04, -0.45], [-0.72 + i * 0.19, 2.04, 0.45], 0.045, dark);
  // Mast, chains, carriage and forks.
  for (const z of [-0.33, 0.33]) {
    g.box(0.52, 0.06, z - 0.05, 0.66, 2.2, z + 0.05, mast, true);
    g.box(0.62, 0.1, z * 0.72 - 0.03, 0.7, Math.max(1.9, lift + 1.9), z * 0.72 + 0.03, shade(mast, 1.25));
  }
  for (const y of [0.22, 1.2, 2.12]) g.box(0.53, y, -0.34, 0.6, y + 0.1, 0.34, mast);
  tube(g, [0.59, 0.1, 0], [0.59, Math.max(1.5, lift + 1.3), 0], 0.045, 6, dead ? 0x5a3322 : 0xa9afb0);
  for (const y of [0.02, 0.42]) g.box(0.7, lift + y, -0.44, 0.76, lift + y + 0.09, 0.44, dark);
  for (const z of [-0.4, -0.2, 0, 0.2, 0.4]) g.box(0.71, lift + 0.05, z - 0.02, 0.75, lift + 1.0, z + 0.02, dark);
  g.box(0.71, lift + 0.96, -0.42, 0.75, lift + 1.02, 0.42, dark);
  for (const z of [-0.24, 0.24]) {
    g.box(0.72, lift, z - 0.055, 0.78, lift + 0.5, z + 0.055, dead ? 0x6e3a24 : STEEL);
    g.box(0.76, lift, z - 0.055, 1.78, lift + 0.045, z + 0.055, dead ? 0x6e3a24 : STEEL, true);
  }
  for (const s of [-1, 1]) {
    for (const [x, r] of [[0.36, 0.31], [-0.82, 0.25]]) {
      if (dead && s > 0 && x > 0) {
        // Up on blocks where the wheel was.
        g.surf(SURF.wood).box(x - 0.2, 0, 0.3, x + 0.2, 0.14, 0.62, TIMBER);
        g.box(x - 0.16, 0.14, 0.34, x + 0.16, 0.26, 0.58, PALE);
        g.surf(SURF.plain);
        tube(g, [x, 0.31, 0.5], [x, 0.31, 0.6], 0.09, 8, dark);
        continue;
      }
      const flat = dead && s < 0 ? 0.04 : 0;
      tube(g, [x, r - flat, s * 0.42], [x, r - flat, s * 0.62], r, 12, RUBBER, 0x1f1f22);
      tube(g, [x, r - flat, s * 0.43], [x, r - flat, s * 0.635], r * 0.52, 8, dead ? 0x6e3a24 : 0xb9ac8a);
    }
  }
  if (dead) {
    g.surf(SURF.grass);
    for (let i = 0; i < 16; i++) g.cone(rng.range(-1.3, 1.1), rng.range(-0.8, 0.85), 0, rng.range(0.2, 0.62), 0.09, 4, rng.pick([0x4c5a34, 0x5e5c38, 0x3f4e30]));
    g.surf(SURF.plain);
  } else {
    const lamp = tags.lamp(seed);
    for (const z of [-0.38, 0.38]) p.lit(0.4, 1.0, z - 0.07, 0.46, 1.14, z + 0.07, 0xffe0a6, lamp);
    p.lit(-1.2, 1.0, -0.05, -1.14, 1.08, 0.05, 0xff3a22, lamp);
    p.emit(1.9, 0.6, 0, { color: 0xffdca0, tag: lamp, pool: 3.2, power: 0.5, halo: 0.6 });
  }
  return [1.27, lift + 0.045, 0];
}

// ------------------------------------------------------------------------------- wire

export type Wire = 'new' | 'old' | 'torn' | 'down';
type P2 = readonly [number, number];

/**
 * A run of chain-link on steel posts with three strands of barbed wire leaning out over the
 * outside (the left of a → b). `state` says what shape each panel is in.
 */
export function barbedFence(p: NoirParts, rng: Rng, a: P2, b: P2, state: (t: number) => Wire, h = 2.2) {
  const g = p.solid.surf(SURF.plain), L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2.5));
  const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, step = L / n, nx = uz, nz = -ux;
  /** Along the run, up, and out towards the street. */
  const at = (s: number, y: number, out = 0): V3 => [a[0] + ux * s + nx * out, y, a[1] + uz * s + nz * out];
  const mesh = (s0: number, s1: number, y0: number, y1: number, color: number, o0 = 0, o1 = 0) =>
    p.fence.quad(at(s0, y0, o0), at(s1, y0, o0), at(s1, y1, o1), at(s0, y1, o1), color, [s0 * 1.9, y0 * 1.9, s1 * 1.9, y1 * 1.9]);
  let last: Wire = state(0);
  for (let i = 0; i <= n; i++) {
    const s = i * step, kind = i < n ? state((i + 0.5) / n) : last, rusty = kind !== 'new' && last !== 'new';
    const iron = rusty ? rng.pick(RUSTS) : GALV, lean = kind === 'down' || last === 'down' ? -0.62 : rusty ? rng.range(-0.16, 0.1) : 0;
    g.box(at(s, 0)[0] - 0.12, 0, at(s, 0)[2] - 0.12, at(s, 0)[0] + 0.12, 0.07, at(s, 0)[2] + 0.12, 0x6a6a68);
    beam(g, at(s, 0), at(s, h, lean), 0.07, iron);
    const arm = at(s, h + 0.34, lean + 0.34);
    if (lean > -0.5) beam(g, at(s, h, lean), arm, 0.045, iron);
    last = kind;
    if (i === n) break;
    const e = s + step, wire = kind === 'new' ? 0xffffff : 0xb07048, rail = kind === 'new' ? GALV : RUSTS[0];
    if (kind === 'down') {
      // Pushed flat: somebody drives a van over it, some nights.
      mesh(s, e, 0.03, 0.5, wire, 0, -1.5);
      beam(g, at(s, h * 0.8, -0.62), at(e, 0.35, -1.6), 0.05, rail);
      continue;
    }
    const sag = kind === 'new' ? 0 : rng.range(0.03, 0.16);
    if (kind === 'torn') {
      const cut = s + step * rng.range(0.3, 0.5), top = rng.range(0.95, 1.3);
      mesh(s, cut, 0.04, h, wire);
      mesh(cut, e, top, h, wire);
      // The flap, peeled back.
      p.fence.tri(at(cut, 0.04), at(cut + step * 0.42, 0.22, -0.55), at(cut, top), wire, [0, 0], [1.9, 0.2], [0, 1.9]);
      p.fence.tri(at(cut, top), at(cut + step * 0.42, 0.22, -0.55), at(e - 0.1, top), wire, [0, 1.9], [1.9, 0.2], [2.3, 1.9]);
    } else mesh(s, e, 0.04, h - sag * 0.5, wire);
    const mid = s + step / 2;
    beam(g, at(s, h), at(mid, h - sag), 0.045, rail);
    beam(g, at(mid, h - sag), at(e, h), 0.045, rail);
    // Barbed strands. Old ones have parted here and there and hang down.
    for (let k = 0; k < 3; k++) {
      const o = 0.12 + k * 0.11, y = h + 0.12 + k * 0.11;
      if (kind !== 'new' && rng.chance(0.4)) {
        beam(g, at(s, y, o), at(s + step * 0.36, y - rng.range(0.6, 1.3), o + 0.1), 0.02, rail);
        continue;
      }
      const dip = kind === 'new' ? 0.02 : 0.12;
      beam(g, at(s, y, o), at(mid, y - dip, o), 0.02, rail);
      beam(g, at(mid, y - dip, o), at(e, y, o), 0.02, rail);
      // The barbs: slivers, seen from both sides.
      for (let q = 0.2 + k * 0.1; q < step; q += 0.42) {
        const lo = at(s + q - 0.05, y - dip - 0.06, o), hi = at(s + q + 0.05, y - dip + 0.08, o), w = at(s + q + 0.03, y - dip - 0.03, o);
        g.tri(lo, hi, w, rail);
        g.tri(hi, lo, w, rail);
      }
    }
  }
}

/** A gate leaf hinged at the origin, running along +x. */
export function gateLeaf(p: NoirParts, w: number, rusty: boolean, h = 2.2) {
  const g = p.solid.surf(SURF.plain), iron = rusty ? RUSTS[2] : GALV;
  p.fence.quad([0.05, 0.12, 0], [w, 0.12, 0], [w, h, 0], [0.05, h, 0], rusty ? 0xb07048 : 0xffffff, [0, 0, w * 1.9, h * 1.9]);
  for (const x of [0.05, w / 2, w]) beam(g, [x, 0.1, 0], [x, h, 0], 0.06, iron);
  for (const y of [0.12, h * 0.55, h]) beam(g, [0.05, y, 0], [w, y, 0], 0.055, iron);
  beam(g, [0.05, 0.14, 0], [w / 2, h, 0], 0.04, iron);
  tube(g, [w - 0.1, 0.06, -0.04], [w - 0.1, 0.06, 0.04], 0.07, 8, RUBBER);
}

// ------------------------------------------------------------------------------- odds and ends

/** A cable reel, stood on its rims (axis along z) or laid flat as the dockers' card table. */
export function reel(g: Geo, flat: boolean, full: boolean, r = 0.8) {
  const at = (t: number): V3 => (flat ? [0, t + 0.5, 0] : [0, r, t]);
  const wood = full ? 0xa17d50 : 0x7d6040;
  g.surf(SURF.wood);
  tube(g, at(-0.5), at(-0.42), r, 14, shade(wood, 0.8), wood);
  tube(g, at(0.42), at(0.5), r, 14, shade(wood, 0.8), wood);
  g.surf(SURF.plain);
  tube(g, at(-0.42), at(0.42), full ? r * 0.72 : r * 0.4, 12, full ? 0x1f2326 : 0x6a5036);
  if (full) for (let i = 0; i < 5; i++) tube(g, at(-0.38 + i * 0.17), at(-0.31 + i * 0.17), r * 0.745, 12, 0x2e3438);
  for (const s of [-0.51, 0.505]) tube(g, at(s), at(s + 0.012), r * 0.16, 8, IRON);
}

export function tyre(g: Geo, x: number, z: number, y = 0, r = 0.4) {
  g.surf(SURF.plain).prism(x, z, y, y + 0.22, r, 12, RUBBER);
  g.prism(x, z, y + 0.1, y + 0.225, r * 0.55, 10, 0x0c0c0e);
  g.prism(x, z, y + 0.05, y + 0.17, r * 1.03, 12, 0x202023, 0, Math.PI * 2, false);
}

/** Coiled hawser. */
export function rope(g: Geo, x: number, z: number, r = 0.4) {
  g.surf(SURF.plain);
  for (let k = 0; k < 3; k++) g.prism(x, z, k * 0.08, k * 0.08 + 0.075, r - k * 0.02, 12, k % 2 ? 0xa38a5c : 0xb79e6e);
  g.prism(x, z, 0.15, 0.242, r * 0.5, 10, 0x3a3226);
}

/** A lobster pot: lath and net. */
export function pot(p: NoirParts, x: number, z: number, y: number, turn = false) {
  const g = p.solid.surf(SURF.wood), [a, b] = turn ? [0.26, 0.42] : [0.42, 0.26], h = 0.36;
  g.box(x - a, y, z - b, x + a, y + 0.05, z + b, 0x6f5638);
  for (const s of [-1, 1]) for (const t of [-1, 1]) g.box(x + s * (a - 0.03) - 0.03, y, z + t * (b - 0.03) - 0.03, x + s * (a - 0.03) + 0.03, y + h, z + t * (b - 0.03) + 0.03, 0x8a6c46);
  for (const s of [-1, 1]) {
    g.box(x - a, y + h - 0.04, z + s * b - 0.02, x + a, y + h, z + s * b + 0.02, 0x8a6c46);
    g.box(x + s * a - 0.02, y + h - 0.04, z - b, x + s * a + 0.02, y + h, z + b, 0x8a6c46);
    p.fence.quad([x - a, y, z + s * b], [x + a, y, z + s * b], [x + a, y + h, z + s * b], [x - a, y + h, z + s * b], 0x8f9a6a, [0, 0, a * 10, h * 5]);
  }
  p.fence.quad([x - a, y + h, z + b], [x + a, y + h, z + b], [x + a, y + h, z - b], [x - a, y + h, z - b], 0x8f9a6a, [0, 0, a * 10, b * 10]);
  g.surf(SURF.plain);
}

/** A channel buoy brought in for painting. */
export function buoy(g: Geo, x: number, z: number, color: number) {
  g.surf(SURF.paint).prism(x, z, 0, 0.75, 0.78, 12, color);
  g.surf(SURF.plain).prism(x, z, 0.3, 0.42, 0.82, 12, 0x2a2622, 0, Math.PI * 2, false);
  g.surf(SURF.paint).cone(x, z, 0.75, 0.5, 0.7, 12, color);
  g.surf(SURF.plain);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    beam(g, [x + Math.cos(a) * 0.42, 0.95, z + Math.sin(a) * 0.42], [x + Math.cos(a) * 0.14, 2.15, z + Math.sin(a) * 0.14], 0.055, shade(color, 0.8));
  }
  g.prism(x, z, 1.5, 1.56, 0.32, 8, shade(color, 0.8));
  g.prism(x, z, 2.12, 2.4, 0.17, 8, color);
}

/** A rowing boat, keel up on two trestles. */
export function upturnedBoat(g: Geo, color: number) {
  const st = [[-1.7, 0.42], [-0.7, 0.64], [0.5, 0.62], [1.35, 0.36], [1.85, 0.03]];
  g.surf(SURF.wood);
  for (const x of [-1, 0.8]) for (const s of [-1, 1]) beam(g, [x, 0, s * 0.42], [x, 0.5, s * 0.2], 0.08, TIMBER);
  for (let i = 0; i < st.length - 1; i++) {
    const [x0, w0] = st[i], [x1, w1] = st[i + 1];
    for (const s of [-1, 1]) {
      const A: V3[] = [[x0, 0.44, s * w0], [x1, 0.44, s * w1], [x1, 0.78, s * w1 * 0.78], [x0, 0.78, s * w0 * 0.78], [x1, 0.96, 0], [x0, 0.96, 0]];
      const face = (a: V3, b: V3, c: V3, d: V3, col: number) => (s > 0 ? g.quad(a, b, c, d, col) : g.quad(b, a, d, c, col));
      face(A[0], A[1], A[2], A[3], color);
      face(A[3], A[2], A[4], A[5], shade(color, 0.72));
    }
  }
  g.box(-1.72, 0.44, -0.4, -1.66, 0.9, 0.4, shade(color, 0.8), true);
  g.box(-1.6, 0.93, -0.035, 1.8, 1.02, 0.035, TIMBER);
  g.surf(SURF.plain);
}

/** Scrap iron waiting for a buyer. */
export function scrap(g: Geo, rng: Rng, r: number) {
  g.surf(SURF.gravel).cone(0, 0, 0, r * 0.5, r, 9, 0x4e3527);
  g.surf(SURF.plain);
  for (let i = 0; i < 16; i++) {
    const a = rng.range(0, 6.28), d = rng.range(0, 0.75) * r, x = Math.cos(a) * d, z = Math.sin(a) * d, y = (1 - d / r) * r * 0.42;
    const t = rng.range(0, 6.28), l = rng.range(0.4, 1.1);
    beam(g, [x - Math.cos(t) * l, Math.max(0.05, y - 0.1), z - Math.sin(t) * l], [x + Math.cos(t) * l, y + rng.range(0.1, 0.8), z + Math.sin(t) * l], rng.range(0.05, 0.14), rng.pick([...RUSTS, 0x4a5054]));
  }
  g.surf(SURF.corrugated);
  for (let i = 0; i < 3; i++) para(g, [rng.range(-0.9, 0) * r, 0.1 + i * 0.12, rng.range(-0.7, 0.2) * r], [1.2, rng.range(0, 0.5), 0.2], [0, 0.03, 0], [-0.1, rng.range(0.1, 0.5), 0.8], rng.pick(RUSTS));
  g.surf(SURF.plain);
  tube(g, [r * 0.3, r * 0.4, -0.1], [r * 0.36, r * 0.46, 0.06], 0.44, 12, 0x6a4a34, 0x4a3428);
}

/** A two-wheeled hand truck, left standing. */
export function handTruck(g: Geo) {
  g.surf(SURF.plain);
  for (const s of [-1, 1]) {
    beam(g, [0, 0.06, s * 0.2], [-0.42, 1.2, s * 0.2], 0.045, 0x8f3026);
    tube(g, [-0.1, 0.13, s * 0.22], [-0.1, 0.13, s * 0.28], 0.13, 10, RUBBER, STEEL);
  }
  for (const t of [0.2, 0.5, 0.8, 1]) beam(g, [-0.42 * t, 0.06 + 1.14 * t, -0.2], [-0.42 * t, 0.06 + 1.14 * t, 0.2], 0.035, 0x8f3026);
  g.box(0, 0.03, -0.22, 0.3, 0.06, 0.22, STEEL);
}

/** A herring gull, minding the quay. */
export function gull(g: Geo, x: number, y: number, z: number, turn: number) {
  const c = Math.cos(turn), s = Math.sin(turn), at = (f: number, h: number, o = 0): V3 => [x + c * f - s * o, y + h, z + s * f + c * o];
  beam(g, at(0, 0), at(0, 0.12), 0.025, 0xc98a3a);
  beam(g, at(-0.14, 0.17), at(0.14, 0.22), 0.16, 0xe6e2d6);
  for (const o of [-0.085, 0.085]) beam(g, at(-0.27, 0.18, o * 0.5), at(0.06, 0.25, o), 0.06, 0x878d90);
  beam(g, at(0.11, 0.22), at(0.15, 0.36), 0.085, 0xeeeadf);
  beam(g, at(0.17, 0.33), at(0.25, 0.31), 0.03, 0xd08a30);
}

/** Weeds along a line nobody walks. */
export function weeds(g: Geo, rng: Rng, x0: number, z0: number, x1: number, z1: number, n: number) {
  g.surf(SURF.grass);
  for (let i = 0; i < n; i++) {
    const t = rng.next();
    g.cone(x0 + (x1 - x0) * t + rng.range(-0.3, 0.3), z0 + (z1 - z0) * t + rng.range(-0.3, 0.3), 0, rng.range(0.16, 0.6), rng.range(0.07, 0.13), 4, rng.pick([0x4c5a34, 0x5e5c38, 0x3f4e30, 0x6d6238]));
  }
  g.surf(SURF.plain);
}
