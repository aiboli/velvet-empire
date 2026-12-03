import * as THREE from 'three';
import type { BuildingStyle, CityTheme } from '../../config/cities';
import { Rng } from '../../sim/rng';
import type { Side } from './geo';
import type { Parts } from './materials';
import { GLASS, RAIL_REPEAT, SIGN_NAMES, glassUV, signUV } from './textures';

/**
 * The city-pop building kit: a handful of archetypes in the spirit of 1980s Japanese city-pop
 * illustration — white modernist hotels with deep balconies and blue glass, streamline corners,
 * glass towers, pastel walk-ups under striped awnings, villas with pools, harbour sheds.
 *
 * Every shape is written in local space (ground at y = 0, front facing +z) through `Parts`, so a
 * building can be placed and turned with one matrix and the whole city merges into a few meshes.
 */

export const FLOOR = 3;
export const WHITE = 0xf7f4ef;
const SNOW = 0xffffff;
/** Roof decks: pale, a touch of the facade colour. */
const roofOf = (wall: number) => new THREE.Color(wall).lerp(new THREE.Color(0xf1ece6), 0.6).getHex();
const STEEL = 0xb9c0cc;
const POOL = 0x4fd3e6;
const HEDGE = 0x3f8a4a;

/** What one building needs to know. */
export interface BuildingSpec {
  style: BuildingStyle;
  /** Storeys, ground floor included. */
  floors: number;
  w: number;
  d: number;
  wall: number;
  trim: number;
  /** Tallest it may get, rooftop extras included (keeps venue lots in view). */
  maxH: number;
  /** Far-away building: skip the small details. */
  lite: boolean;
  /** Hip roof (villas). */
  roofTile: number | null;
  /** Neon accents (Lumen). */
  neon: number | null;
}

interface Ctx extends BuildingSpec {
  p: Parts;
  rng: Rng;
  /** Offsets the glass pattern so neighbours don't line up. */
  shift: number;
}

const darken = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

// ------------------------------------------------------------------------------- details

function glass(c: Ctx, side: Side, s0: number, s1: number, y0: number, y1: number, plane: number, row: number) {
  c.p.glass.face(side, s0, s1, y0, y1, plane, 0xffffff, glassUV(s0, s1, row, c.shift));
}

const homeRow = (c: Ctx) => c.rng.pick(GLASS.home);

/** Balcony railing: thin posts (texture) under a solid top rail that still reads from afar. */
function rail(c: Ctx, side: Side, s0: number, s1: number, y: number, plane: number, h = 0.9) {
  if (!c.lite) c.p.rail.face(side, s0, s1, y, y + h, plane, 0xffffff, [s0 / RAIL_REPEAT, 0, s1 / RAIL_REPEAT, 1]);
  const t = 0.045;
  if (side === '+z' || side === '-z') c.p.solid.box(s0, y + h - 0.07, plane - t, s1, y + h + 0.02, plane + t, SNOW);
  else c.p.solid.box(plane - t, y + h - 0.07, s0, plane + t, y + h + 0.02, s1, SNOW);
}

/** A balcony slab along the front (+z) face at `z`, with railings on three sides. */
function balcony(c: Ctx, x0: number, x1: number, z: number, y: number, depth: number) {
  c.p.solid.box(x0, y, z, x1, y + 0.24, z + depth, SNOW);
  rail(c, '+z', x0, x1, y + 0.24, z + depth - 0.05);
  rail(c, '+x', z, z + depth, y + 0.24, x1 - 0.05);
  rail(c, '-x', z, z + depth, y + 0.24, x0 + 0.05);
}

/** A striped canvas awning on the front face: sloped stripes, a valance and side cheeks. */
function awning(c: Ctx, x0: number, x1: number, y: number, z: number, depth: number, a: number, b: number) {
  const g = c.p.solid;
  const n = Math.max(2, Math.round((x1 - x0) / 0.42));
  const sw = (x1 - x0) / n;
  const top = y + 0.75;
  for (let i = 0; i < n; i++) {
    const s0 = x0 + i * sw;
    const s1 = s0 + sw;
    const col = i % 2 ? b : a;
    g.quad([s0, y, z + depth], [s1, y, z + depth], [s1, top, z], [s0, top, z], col);
    g.face('+z', s0, s1, y - 0.28, y, z + depth, col);
  }
  g.tri([x1, y, z + depth], [x1, y, z], [x1, top, z], a);
  g.tri([x0, y, z], [x0, y, z + depth], [x0, top, z], a);
}

/** Shopfront with a café behind the glass, and usually an awning. */
function shopfront(c: Ctx, x0: number, x1: number, z: number, awn = true) {
  glass(c, '+z', x0 + 0.3, x1 - 0.3, 0.12, 2.15, z + 0.01, GLASS.shop);
  c.p.solid.box(x0 + 0.2, 0, z, x1 - 0.2, 0.12, z + 0.06, darken(c.trim, 0.7));
  if (awn) awning(c, x0 + 0.1, x1 - 0.1, 2.2, z, 0.95, c.trim, SNOW);
}

/** Rooftop TV antenna. */
function antenna(c: Ctx, x: number, y: number, z: number) {
  const g = c.p.solid;
  g.box(x - 0.04, y, z - 0.04, x + 0.04, y + 2.5, z + 0.04, STEEL);
  for (let k = 0; k < 3; k++) {
    const yy = y + 1.4 + k * 0.42;
    const half = 0.9 - k * 0.22;
    g.box(x - half, yy, z - 0.03, x + half, yy + 0.05, z + 0.03, STEEL);
  }
}

/** Rooftop water tank on legs. */
function tank(c: Ctx, x: number, y: number, z: number) {
  const g = c.p.solid;
  for (const [dx, dz] of [
    [-0.45, -0.45],
    [0.45, -0.45],
    [-0.45, 0.45],
    [0.45, 0.45],
  ]) {
    g.box(x + dx - 0.05, y, z + dz - 0.05, x + dx + 0.05, y + 0.9, z + dz + 0.05, STEEL);
  }
  g.prism(x, z, y + 0.9, y + 2.0, 0.68, 8, 0xe9eef3);
  g.cone(x, z, y + 2.0, 0.45, 0.72, 8, 0x9fb0c2, Math.PI / 8);
}

/** Flat roof: a lighter deck and a low white parapet. */
function flatRoof(c: Ctx, x0: number, z0: number, x1: number, z1: number, y: number) {
  const g = c.p.solid;
  g.box(x0 + 0.12, y, z0 + 0.12, x1 - 0.12, y + 0.03, z1 - 0.12, roofOf(c.wall));
  const t = 0.16;
  const h = y + 0.38;
  g.box(x0 - 0.04, y, z0 - 0.04, x1 + 0.04, h, z0 + t, SNOW);
  g.box(x0 - 0.04, y, z1 - t, x1 + 0.04, h, z1 + 0.04, SNOW);
  g.box(x0 - 0.04, y, z0, x0 + t, h, z1, SNOW);
  g.box(x1 - t, y, z0, x1 + 0.04, h, z1, SNOW);
}

/** A few rooftop things: stair house, antenna, tank, maybe a pool on a wide roof. */
function roofClutter(c: Ctx, x0: number, z0: number, x1: number, z1: number, y: number) {
  if (c.lite) return;
  const { rng } = c;
  const g = c.p.solid;
  const room = y + 2.6 <= c.maxH;
  const w = x1 - x0;
  const d = z1 - z0;
  if (room && rng.chance(0.7)) {
    // Stair house in a back corner.
    const sx = rng.chance(0.5) ? x0 + 0.4 : x1 - 1.9;
    g.box(sx, y, z0 + 0.4, sx + 1.5, y + 2.1, z0 + 2.0, WHITE);
    g.box(sx - 0.08, y + 2.1, z0 + 0.32, sx + 1.58, y + 2.22, z0 + 2.08, SNOW);
  }
  if (room && rng.chance(0.45)) antenna(c, x0 + w * rng.range(0.3, 0.7), y, z0 + d * rng.range(0.35, 0.6));
  else if (room && rng.chance(0.4)) tank(c, x1 - 1.0, y, z1 - 1.1);
  if (w > 4.4 && d > 4.4 && rng.chance(0.2)) {
    // A rooftop pool.
    const px0 = x0 + 0.6;
    const pz1 = z1 - 0.6;
    g.box(px0, y, pz1 - 1.8, px0 + 2.6, y + 0.22, pz1, SNOW);
    g.box(px0 + 0.15, y + 0.22, pz1 - 1.65, px0 + 2.45, y + 0.24, pz1 - 0.15, POOL);
  }
}

// ------------------------------------------------------------------------------- archetypes

/**
 * The seaside hotel: a white slab with deep balconies in front of blue glass, a café under a
 * striped awning, a roof railing — and often a tall sign tower with its name in script.
 */
function slab(c: Ctx) {
  const { p, rng, w, d, floors } = c;
  const H = floors * FLOOR;
  const finW = 1.9;
  const fin = !c.lite && floors >= 4 && H + 2.4 <= c.maxH && rng.chance(0.55);
  const x0 = -w / 2 + (fin ? finW - 0.35 : 0);
  const x1 = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2 - 1.0;
  const g = p.solid;
  g.box(x0, 0, z0, x1, H, z1, c.wall);
  shopfront(c, x0, x1, z1);
  for (let f = 1; f < floors; f++) {
    const y = f * FLOOR;
    glass(c, '+z', x0 + 0.25, x1 - 0.25, y + 0.3, y + 2.75, z1 + 0.01, homeRow(c));
    balcony(c, x0 - 0.05, x1 + 0.05, z1, y, 0.95);
    glass(c, '-z', x0 + 0.5, x1 - 0.5, y + 0.75, y + 2.35, z0 - 0.01, homeRow(c));
    glass(c, '+x', z0 + 0.6, z1 - 0.45, y + 0.75, y + 2.35, x1 + 0.01, homeRow(c));
    if (!fin) glass(c, '-x', z0 + 0.6, z1 - 0.45, y + 0.75, y + 2.35, x0 - 0.01, homeRow(c));
  }
  flatRoof(c, x0, z0, x1, z1, H);
  if (!c.lite) rail(c, '+z', x0, x1, H + 0.38, z1 - 0.05, 0.7);
  roofClutter(c, x0, z0, x1, z1, H);

  if (fin) {
    // The sign tower, taller than the slab: a slit window up its face and the name at the top.
    const fx0 = -w / 2;
    const fx1 = fx0 + finW;
    const fz1 = z1 + 0.35;
    const top = H + 2.4;
    g.box(fx0, 0, z0 + 0.2, fx1, top, fz1, c.wall);
    g.box(fx0 - 0.06, top, z0 + 0.14, fx1 + 0.06, top + 0.18, fz1 + 0.06, SNOW);
    const mid = (fx0 + fx1) / 2;
    glass(c, '+z', mid - 0.22, mid + 0.22, FLOOR + 0.4, H - 0.6, fz1 + 0.01, GLASS.office[0]);
    glass(c, '-x', z0 + 1.2, fz1 - 1.2, FLOOR + 0.4, H - 0.6, fx0 - 0.01, GLASS.office[1]);
    const sign = rng.int(0, SIGN_NAMES.length - 1);
    p.sign.face('+z', fx0 + 0.06, fx1 - 0.06, top - 1.3, top - 0.35, fz1 + 0.03, 0xffffff, signUV(sign));
    if (rng.chance(0.5)) antenna(c, mid, top + 0.18, (z0 + fz1) / 2);
  }
}

/** Streamline moderne: a rounded corner wrapped in ribbon windows and speed stripes. */
function streamline(c: Ctx) {
  const { p, w, d, floors } = c;
  const H = floors * FLOOR;
  const r = Math.min(1.9, w * 0.32, d * 0.32);
  const x0 = -w / 2;
  const x1 = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  const cx = x1 - r;
  const cz = z1 - r;
  const seg = 6;
  const g = p.solid;
  const Q = Math.PI / 2;
  g.box(x0, 0, z0, cx, H, z1, c.wall);
  g.box(cx, 0, z0, x1, H, cz, c.wall);
  g.prism(cx, cz, 0, H, r, seg, c.wall, 0, Q);

  /** A band that wraps front, corner and side, `out` in front of the wall. */
  const wrap = (y0: number, y1: number, out: number, color: number) => {
    g.box(x0 - out, y0, z1 - 0.1, cx, y1, z1 + out, color);
    g.box(x1 - 0.1, y0, z0 - out, x1 + out, y1, cz, color);
    g.prism(cx, cz, y0, y1, r + out, seg, color, 0, Q);
  };
  const ribbon = (y0: number, y1: number, row: number) => {
    glass(c, '+z', x0 + 0.35, cx, y0, y1, z1 + 0.01, row);
    glass(c, '+x', z0 + 0.35, cz, y0, y1, x1 + 0.01, row);
    for (let i = 0; i < seg; i++) {
      const t0 = (Q * i) / seg;
      const t1 = (Q * (i + 1)) / seg;
      const R = r + 0.01;
      const a: [number, number] = [cx + Math.cos(t1) * R, cz + Math.sin(t1) * R];
      const b: [number, number] = [cx + Math.cos(t0) * R, cz + Math.sin(t0) * R];
      const sa = cx + (Q - t1) * r;
      const sb = cx + (Q - t0) * r;
      const [u0, v0, u1, v1] = glassUV(sa, sb, row, c.shift);
      p.glass.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], 0xffffff, [u0, v0, u1, v1]);
    }
    glass(c, '-z', x0 + 0.5, x1 - 0.5, y0, y1, z0 - 0.01, row);
    glass(c, '-x', z0 + 0.5, z1 - 0.5, y0, y1, x0 - 0.01, row);
  };

  // Ground floor: shop glass wrapping the corner under a flat white canopy.
  ribbon(0.15, 2.3, GLASS.shop);
  wrap(2.45, 2.7, 0.9, SNOW);
  for (let f = 1; f < floors; f++) {
    const y = f * FLOOR;
    ribbon(y + 0.85, y + 2.35, homeRow(c));
    wrap(y + 0.5, y + 0.66, 0.05, c.trim);
  }
  // A thin cantilevered cornice and a railed roof.
  wrap(H, H + 0.22, 0.35, SNOW);
  g.box(x0 - 0.35, H, z0 - 0.35, x1 + 0.35, H + 0.22, cz, SNOW);
  g.box(x0 - 0.35, H, cz, cx, H + 0.22, z1 - 0.1, SNOW);
  g.box(x0 + 0.1, H + 0.22, z0 + 0.1, x1 - 0.1, H + 0.25, cz, roofOf(c.wall));
  g.box(x0 + 0.1, H + 0.22, cz, cx, H + 0.25, z1 - 0.1, roofOf(c.wall));
  g.prism(cx, cz, H + 0.22, H + 0.25, r - 0.1, seg, roofOf(c.wall), 0, Q);
  if (!c.lite) rail(c, '+z', x0 - 0.2, cx, H + 0.22, z1 + 0.2, 0.75);
  roofClutter(c, x0, z0, cx, cz, H + 0.22);
}

/** Downtown glass tower: curtain wall, white floor lines, corner piers, a crown. */
function tower(c: Ctx) {
  const { p, rng, w, d, floors } = c;
  const g = p.solid;
  const lines = (x0: number, z0: number, x1: number, z1: number, from: number, to: number) => {
    for (let f = from; f < to; f++) {
      const y = f * FLOOR;
      const row = f === 0 ? GLASS.tint : rng.pick(GLASS.office);
      const gy0 = f === 0 ? 0.1 : y + 0.22;
      const gy1 = y + FLOOR;
      glass(c, '+z', x0 + 0.3, x1 - 0.3, gy0, gy1, z1 + 0.01, row);
      glass(c, '-z', x0 + 0.3, x1 - 0.3, gy0, gy1, z0 - 0.01, row);
      glass(c, '+x', z0 + 0.3, z1 - 0.3, gy0, gy1, x1 + 0.01, row);
      glass(c, '-x', z0 + 0.3, z1 - 0.3, gy0, gy1, x0 - 0.01, row);
      if (f > 0) g.box(x0 - 0.05, y, z0 - 0.05, x1 + 0.05, y + 0.22, z1 + 0.05, SNOW);
    }
    // Corner piers.
    const t = 0.34;
    for (const [px, pz] of [
      [x0, z0],
      [x1 - t, z0],
      [x0, z1 - t],
      [x1 - t, z1 - t],
    ]) {
      g.box(px - 0.04, from * FLOOR, pz - 0.04, px + t + 0.04, to * FLOOR, pz + t + 0.04, SNOW);
    }
    g.box(x0, from * FLOOR, z0, x1, to * FLOOR, z1, c.wall);
  };
  const x0 = -w / 2;
  const x1 = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  const step = floors >= 9 && rng.chance(0.6) ? Math.floor(floors * rng.range(0.6, 0.75)) : floors;
  lines(x0, z0, x1, z1, 0, step);
  // Lobby canopy.
  g.box(x0 + 0.6, 2.4, z1, x1 - 0.6, 2.62, z1 + 1.1, SNOW);
  let top = step * FLOOR;
  let [ix0, iz0, ix1, iz1] = [x0, z0, x1, z1];
  if (step < floors) {
    // Setback: a terrace with railings, then the narrower upper floors.
    g.box(x0, top, z0, x1, top + 0.2, z1, SNOW);
    if (!c.lite) {
      rail(c, '+z', x0, x1, top + 0.2, z1 - 0.06, 0.8);
      rail(c, '+x', z0, z1, top + 0.2, x1 - 0.06, 0.8);
    }
    [ix0, iz0, ix1, iz1] = [x0 + 0.8, z0 + 0.8, x1 - 0.8, z1 - 0.8];
    // Upper block, lifted onto the terrace.
    for (let f = step; f < floors; f++) {
      const y = f * FLOOR + 0.2;
      const row = rng.pick(GLASS.office);
      glass(c, '+z', ix0 + 0.3, ix1 - 0.3, y + 0.22, y + FLOOR, iz1 + 0.01, row);
      glass(c, '-z', ix0 + 0.3, ix1 - 0.3, y + 0.22, y + FLOOR, iz0 - 0.01, row);
      glass(c, '+x', iz0 + 0.3, iz1 - 0.3, y + 0.22, y + FLOOR, ix1 + 0.01, row);
      glass(c, '-x', iz0 + 0.3, iz1 - 0.3, y + 0.22, y + FLOOR, ix0 - 0.01, row);
      g.box(ix0 - 0.05, y, iz0 - 0.05, ix1 + 0.05, y + 0.22, iz1 + 0.05, SNOW);
    }
    g.box(ix0, top, iz0, ix1, floors * FLOOR + 0.2, iz1, c.wall);
    top = floors * FLOOR + 0.2;
  }
  // Crown.
  g.box(ix0 - 0.05, top, iz0 - 0.05, ix1 + 0.05, top + 1.1, iz1 + 0.05, SNOW);
  if (c.neon !== null && !c.lite) {
    const n = p.glow(c.neon);
    n.box(ix0 - 0.08, top + 0.45, iz1 + 0.02, ix1 + 0.08, top + 0.65, iz1 + 0.1, 0xffffff);
    n.box(ix1 + 0.02, top + 0.45, iz0 - 0.08, ix1 + 0.1, top + 0.65, iz1 + 0.08, 0xffffff);
    if (rng.chance(0.6)) {
      // Neon edges running down the front corners.
      const h0 = top * rng.range(0.35, 0.6);
      n.box(x0 - 0.1, h0, z1 - 0.1, x0 + 0.02, step * FLOOR - 0.3, z1 + 0.06, 0xffffff);
      n.box(x1 - 0.02, h0, z1 - 0.1, x1 + 0.1, step * FLOOR - 0.3, z1 + 0.06, 0xffffff);
    }
  }
  if (!c.lite && top + 3.5 <= c.maxH) {
    if (rng.chance(0.5)) {
      // Helipad.
      const mx = (ix0 + ix1) / 2;
      const mz = (iz0 + iz1) / 2;
      g.prism(mx, mz, top + 1.1, top + 1.22, Math.min(ix1 - ix0, iz1 - iz0) * 0.38, 10, 0x4a5262);
      g.box(mx - 0.45, top + 1.22, mz - 0.08, mx + 0.45, top + 1.25, mz + 0.08, SNOW);
      g.box(mx - 0.45, top + 1.22, mz - 0.5, mx - 0.3, top + 1.25, mz + 0.5, SNOW);
      g.box(mx + 0.3, top + 1.22, mz - 0.5, mx + 0.45, top + 1.25, mz + 0.5, SNOW);
    } else {
      g.box(-0.06, top + 1.1, -0.06, 0.06, top + 4.6, 0.06, 0xe8574e);
      g.box(-0.1, top + 3.0, -0.1, 0.1, top + 3.3, 0.1, SNOW);
    }
  }
}

/** Pastel walk-up: punched windows with white sills, little balconies, a shop below. */
function walkup(c: Ctx) {
  const { p, rng, w, d, floors } = c;
  const g = p.solid;
  const H = floors * FLOOR;
  const x0 = -w / 2;
  const x1 = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  g.box(x0, 0, z0, x1, H, z1, c.wall);
  g.box(x0 - 0.1, H - 0.4, z0 - 0.1, x1 + 0.1, H - 0.1, z1 + 0.1, SNOW);
  const row = homeRow(c);
  /** Window bays along one face. */
  const windows = (side: Side, s0: number, s1: number, plane: number, out: number, balconies: boolean) => {
    const n = Math.max(1, Math.floor((s1 - s0 - 0.4) / 1.75));
    const bw = (s1 - s0) / n;
    for (let f = 1; f < floors; f++) {
      const y = f * FLOOR;
      for (let i = 0; i < n; i++) {
        const m = s0 + bw * (i + 0.5);
        glass(c, side, m - 0.5, m + 0.5, y + 0.75, y + 2.35, plane + out * 0.01, row);
        // Sill.
        if (side === '+z' || side === '-z') g.box(m - 0.62, y + 0.62, plane - 0.02, m + 0.62, y + 0.75, plane + out * 0.16, SNOW);
        else g.box(plane - 0.02, y + 0.62, m - 0.62, plane + out * 0.16, y + 0.75, m + 0.62, SNOW);
        if (balconies && side === '+z' && !c.lite && (i + f) % 2 === 0) {
          g.box(m - 0.75, y + 0.3, plane, m + 0.75, y + 0.42, plane + 0.6, SNOW);
          rail(c, '+z', m - 0.75, m + 0.75, y + 0.42, plane + 0.56, 0.75);
        }
      }
    }
  };
  const bal = rng.chance(0.5);
  windows('+z', x0, x1, z1, 1, bal);
  windows('-z', x0, x1, z0, -1, false);
  windows('+x', z0, z1, x1, 1, false);
  windows('-x', z0, z1, x0, -1, false);
  if (rng.chance(0.7)) shopfront(c, x0, x1, z1, rng.chance(0.85));
  else {
    g.box(-0.55, 0, z1, 0.55, 2.2, z1 + 0.05, darken(c.trim, 0.8));
    glass(c, '+z', x0 + 0.4, -0.8, 0.8, 2.2, z1 + 0.01, row);
    glass(c, '+z', 0.8, x1 - 0.4, 0.8, 2.2, z1 + 0.01, row);
  }
  flatRoof(c, x0, z0, x1, z1, H);
  roofClutter(c, x0, z0, x1, z1, H);
}

/** Modernist villa: white boxes, a cantilevered roof, big glass, a pool in front. */
function villa(c: Ctx) {
  const { p, rng, w, d } = c;
  const g = p.solid;
  const x0 = -w / 2;
  const x1 = w / 2;
  const z0 = -d / 2;
  const zf = d / 2 - 1.7;
  g.box(x0, 0, z0, x1, 3, zf, c.wall);
  glass(c, '+z', x0 + 0.4, x1 - 0.4, 0.15, 2.6, zf + 0.01, homeRow(c));
  glass(c, '+x', z0 + 0.5, zf - 0.5, 0.6, 2.4, x1 + 0.01, homeRow(c));
  glass(c, '-x', z0 + 0.5, zf - 0.5, 0.6, 2.4, x0 - 0.01, homeRow(c));
  // Upper floor, pushed to one side.
  const left = rng.chance(0.5);
  const uw = w * 0.62;
  const ux0 = left ? x0 + 0.1 : x1 - 0.1 - uw;
  const ux1 = ux0 + uw;
  const uz1 = zf - 0.5;
  g.box(ux0, 3, z0 + 0.3, ux1, 5.7, uz1, c.wall);
  glass(c, '+z', ux0 + 0.3, ux1 - 0.3, 3.5, 5.3, uz1 + 0.01, homeRow(c));
  glass(c, '-z', ux0 + 0.3, ux1 - 0.3, 3.7, 5.2, z0 + 0.29, homeRow(c));
  if (c.roofTile !== null) {
    // Tiled hip roof over the upper floor, its ridge along the longer side.
    const cxu = (ux0 + ux1) / 2;
    const czu = (z0 + 0.3 + uz1) / 2;
    const hw = (ux1 - ux0 + 0.5) / 2;
    const hd = (uz1 - z0 + 0.2) / 2;
    const apexY = 5.7 + 1.6;
    const y0 = 5.7;
    const ridge = Math.max(0, hw - hd) * 0.9;
    const t = c.roofTile;
    g.quad([cxu - hw, y0, czu + hd], [cxu + hw, y0, czu + hd], [cxu + ridge, apexY, czu], [cxu - ridge, apexY, czu], t);
    g.quad([cxu + hw, y0, czu - hd], [cxu - hw, y0, czu - hd], [cxu - ridge, apexY, czu], [cxu + ridge, apexY, czu], darken(t, 0.9));
    g.tri([cxu + hw, y0, czu + hd], [cxu + hw, y0, czu - hd], [cxu + ridge, apexY, czu], darken(t, 0.95));
    g.tri([cxu - hw, y0, czu - hd], [cxu - hw, y0, czu + hd], [cxu - ridge, apexY, czu], darken(t, 0.85));
  } else {
    // Flat cantilevered roof slab.
    g.box(ux0 - 0.45, 5.7, z0 + 0.1, ux1 + 0.45, 5.95, uz1 + 0.7, SNOW);
  }
  // Terrace on the lower roof.
  g.box(x0, 3, z0, x1, 3.18, zf, SNOW);
  if (!c.lite) rail(c, '+z', left ? ux1 : x0, left ? x1 : ux0, 3.18, zf - 0.06, 0.8);
  // Front yard: deck, pool, hedges.
  const fz0 = zf;
  const fz1 = d / 2 - 0.15;
  g.box(x0 + 0.2, 0, fz0, x1 - 0.2, 0.14, fz1, 0xf1ece4);
  const px0 = left ? x0 + 0.5 : x0 + w * 0.35;
  g.box(px0, 0.14, fz0 + 0.35, px0 + w * 0.5, 0.16, fz1 - 0.3, POOL);
  g.box(x0, 0, fz0, x0 + 0.3, 0.8, fz1, HEDGE);
  g.box(x1 - 0.3, 0, fz0, x1, 0.8, fz1, HEDGE);
}

/** Harbour shed: ribbed pastel walls, a painted band, roller doors, clerestory windows. */
function warehouse(c: Ctx) {
  const { p, rng, w, d } = c;
  const g = p.solid;
  const H = Math.min(c.maxH, rng.range(4.6, 6.4));
  const x0 = -w / 2;
  const x1 = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  g.box(x0, 0, z0, x1, H, z1, c.wall);
  const rib = darken(c.wall, 0.9);
  if (!c.lite) {
    for (let x = x0 + 0.5; x < x1 - 0.3; x += 0.8) {
      g.box(x - 0.05, 0, z1, x + 0.05, H - 0.95, z1 + 0.04, rib);
      g.box(x - 0.05, 0, z0 - 0.04, x + 0.05, H - 0.95, z0, rib);
    }
    for (let z = z0 + 0.5; z < z1 - 0.3; z += 0.8) g.box(x1, 0, z - 0.05, x1 + 0.04, H - 0.95, z + 0.05, rib);
  }
  g.box(x0 - 0.03, H - 0.95, z0 - 0.03, x1 + 0.03, H - 0.6, z1 + 0.03, c.trim);
  // Roller doors.
  const doors = w > 5 ? 2 : 1;
  for (let i = 0; i < doors; i++) {
    const m = x0 + (w * (i + 0.5)) / doors;
    g.box(m - 1.05, 0, z1, m + 1.05, 2.9, z1 + 0.08, SNOW);
    g.box(m - 0.9, 0, z1 + 0.08, m + 0.9, 2.75, z1 + 0.1, 0xd5dbe3);
  }
  glass(c, '+x', z0 + 0.4, z1 - 0.4, H - 2.0, H - 1.15, x1 + 0.05, GLASS.office[0]);
  glass(c, '-x', z0 + 0.4, z1 - 0.4, H - 2.0, H - 1.15, x0 - 0.01, GLASS.office[1]);
  // Shallow pitched roof.
  const rc = 0xe4ddd3;
  g.quad([x0 - 0.1, H, z1 + 0.1], [x1 + 0.1, H, z1 + 0.1], [x1 + 0.1, H + 0.9, 0], [x0 - 0.1, H + 0.9, 0], rc);
  g.quad([x1 + 0.1, H, z0 - 0.1], [x0 - 0.1, H, z0 - 0.1], [x0 - 0.1, H + 0.9, 0], [x1 + 0.1, H + 0.9, 0], darken(rc, 0.93));
  g.tri([x1, H, z1], [x1, H, z0], [x1, H + 0.9, 0], c.wall);
  g.tri([x0, H, z0], [x0, H, z1], [x0, H + 0.9, 0], c.wall);
}

const BUILDERS: Record<BuildingStyle, (c: Ctx) => void> = { slab, streamline, tower, walkup, villa, warehouse };

// ------------------------------------------------------------------------------- choosing

/** Picks an archetype and its size for a parcel. */
export function planBuilding(rng: Rng, th: CityTheme, w: number, d: number, height: number, maxH: number, lite: boolean): BuildingSpec {
  const weights = Object.entries(th.styles) as [BuildingStyle, number][];
  let total = 0;
  for (const [, v] of weights) total += v;
  let r = rng.next() * total;
  let style: BuildingStyle = weights[0]?.[0] ?? 'walkup';
  for (const [k, v] of weights) {
    r -= v;
    if (r <= 0) {
      style = k;
      break;
    }
  }
  const maxFloors = Math.max(1, Math.floor(maxH / FLOOR));
  let floors = Math.max(1, Math.min(maxFloors, Math.round(height / FLOOR)));
  // Some archetypes only make sense at certain heights.
  if (style === 'tower' && floors < 6) style = floors >= 3 ? 'slab' : 'walkup';
  if (style === 'slab' && floors < 3) style = 'walkup';
  if (style === 'villa') floors = 2;
  if (style === 'streamline') floors = Math.min(floors, 5);
  if (style === 'warehouse') floors = 2;
  if (style === 'villa' && maxH < 6.5) style = 'walkup';
  floors = Math.max(style === 'walkup' ? 2 : 1, Math.min(floors, maxFloors));
  return {
    style,
    floors,
    w,
    d,
    wall: rng.pick(th.walls),
    trim: rng.pick(th.trims),
    maxH,
    lite,
    roofTile: style === 'villa' && rng.chance(th.pitched) ? rng.pick(th.roofs) : null,
    neon: th.extras.includes('neon') && rng.chance(0.55) ? rng.pick(th.accents) : null,
  };
}

/** Writes one building into `p` (whose transform places it). */
export function writeBuilding(p: Parts, rng: Rng, spec: BuildingSpec) {
  BUILDERS[spec.style]({ ...spec, p, rng, shift: rng.next() });
}

// ------------------------------------------------------------------------------- venues

/**
 * The player's venues, one model per venue type (config/venues.ts), in the same style as the
 * city around them. Local space, front facing +z; returns the model's height.
 */
export function writeVenue(p: Parts, typeId: string, neon: number): number {
  const rng = new Rng(typeId.length * 7919 + typeId.charCodeAt(0));
  const ctx = (over: Partial<BuildingSpec>): Ctx => ({
    style: 'walkup',
    floors: 2,
    w: 5.2,
    d: 4.8,
    wall: WHITE,
    trim: 0x2f6fde,
    maxH: 99,
    lite: false,
    roofTile: null,
    neon,
    p,
    rng,
    shift: 0.3,
    ...over,
  });
  const g = p.solid;
  const lit = p.glow(neon);
  switch (typeId) {
    case 'apartment': {
      // A pink walk-up: a door under a neon sign, a café window, a balcony upstairs.
      const c = ctx({ wall: 0xf7c6d0, trim: 0xff6f91 });
      const [x0, x1, z0, z1] = [-2.6, 2.6, -2.4, 2.2];
      g.box(x0, 0, z0, x1, 6, z1, c.wall);
      g.box(x0 - 0.1, 5.55, z0 - 0.1, x1 + 0.1, 5.85, z1 + 0.1, SNOW);
      g.box(-1.9, 0, z1, -0.7, 2.25, z1 + 0.06, 0x2a3f7a);
      g.box(-2.0, 2.25, z1, -0.6, 2.35, z1 + 0.1, SNOW);
      glass(c, '+z', 0.0, 2.2, 0.6, 2.3, z1 + 0.01, GLASS.shop);
      awning(c, -0.15, 2.35, 2.35, z1, 0.7, c.trim, SNOW);
      p.glow(neon).box(-2.05, 2.5, z1, -0.55, 2.95, z1 + 0.14, 0xffffff);
      glass(c, '+z', x0 + 0.3, x1 - 0.3, 3.35, 5.35, z1 + 0.01, GLASS.home[1]);
      balcony(c, x0 + 0.15, x1 - 0.15, z1, 3.0, 0.8);
      glass(c, '+x', z0 + 0.6, z1 - 0.6, 3.6, 5.1, x1 + 0.01, GLASS.home[2]);
      glass(c, '-x', z0 + 0.6, z1 - 0.6, 3.6, 5.1, x0 - 0.01, GLASS.home[3]);
      glass(c, '+x', z0 + 0.8, z1 - 0.8, 0.8, 2.2, x1 + 0.01, GLASS.home[0]);
      flatRoof(c, x0, z0, x1, z1, 6);
      tank(c, 1.4, 6, -1.3);
      antenna(c, -1.2, 6, -1.0);
      return 7;
    }
    case 'parlor': {
      // Streamline corner shop under a striped awning, its name in neon on the fascia.
      const c = ctx({ wall: 0xfff3ea, trim: 0xff6f91 });
      const [x0, x1, z0, z1] = [-2.9, 2.9, -2.5, 2.5];
      const r = 1.4;
      const H = 4.2;
      const cx = x1 - r;
      const cz = z1 - r;
      const Q = Math.PI / 2;
      g.box(x0, 0, z0, cx, H, z1, c.wall);
      g.box(cx, 0, z0, x1, H, cz, c.wall);
      g.prism(cx, cz, 0, H, r, 6, c.wall, 0, Q);
      glass(c, '+z', x0 + 0.3, cx, 0.15, 2.4, z1 + 0.01, GLASS.shop);
      glass(c, '+x', z0 + 0.4, cz, 0.15, 2.4, x1 + 0.01, GLASS.shop);
      for (let i = 0; i < 6; i++) {
        const t0 = (Q * i) / 6;
        const t1 = (Q * (i + 1)) / 6;
        const R = r + 0.01;
        const [u0, v0, u1, v1] = glassUV(cx + (Q - t1) * r, cx + (Q - t0) * r, GLASS.shop, 0.3);
        p.glass.quad(
          [cx + Math.cos(t1) * R, 0.15, cz + Math.sin(t1) * R],
          [cx + Math.cos(t0) * R, 0.15, cz + Math.sin(t0) * R],
          [cx + Math.cos(t0) * R, 2.4, cz + Math.sin(t0) * R],
          [cx + Math.cos(t1) * R, 2.4, cz + Math.sin(t1) * R],
          0xffffff,
          [u0, v0, u1, v1],
        );
      }
      awning(c, x0 + 0.1, cx - 0.1, 2.5, z1, 1.0, 0xff6f91, SNOW);
      g.box(x0 - 0.04, 3.2, z1 - 0.1, cx, 3.38, z1 + 0.06, c.trim);
      g.box(x1 - 0.1, 3.2, z0, x1 + 0.06, 3.38, cz, c.trim);
      g.prism(cx, cz, 3.2, 3.38, r + 0.06, 6, c.trim, 0, Q);
      lit.box(x0 + 0.7, 3.5, z1, cx - 0.5, 3.95, z1 + 0.12, 0xffffff);
      const red = p.glow(0xff2a2a);
      red.prism(x0 + 0.35, z1 + 0.25, 1.3, 1.85, 0.2, 6, 0xffffff);
      red.prism(x1 + 0.25, z0 + 0.5, 1.3, 1.85, 0.2, 6, 0xffffff);
      g.box(x0 - 0.2, H, z0 - 0.2, x1 + 0.2, H + 0.25, cz, SNOW);
      g.box(x0 - 0.2, H, cz, cx, H + 0.25, z1 + 0.2, SNOW);
      g.prism(cx, cz, H, H + 0.25, r + 0.2, 6, SNOW, 0, Q);
      g.box(x0 + 0.1, H + 0.25, z0 + 0.1, x1 - 0.1, H + 0.28, cz, roofOf(c.wall));
      g.box(x0 + 0.1, H + 0.25, cz, cx, H + 0.28, z1 - 0.1, roofOf(c.wall));
      return 5;
    }
    case 'lounge': {
      // Cobalt art-deco club: white speed bands, smoked glass, a gold canopy, a neon fin.
      const c = ctx({ wall: 0x2b3f8f, trim: 0xffd27a });
      const [x0, x1, z0, z1] = [-3, 3, -2.8, 2.6];
      const H = 6.6;
      g.box(x0, 0, z0, x1, H, z1, c.wall);
      for (const y of [2.95, 4.65]) g.box(x0 - 0.05, y, z0 - 0.05, x1 + 0.05, y + 0.18, z1 + 0.05, SNOW);
      glass(c, '+z', -1.9, 1.9, 0.1, 2.6, z1 + 0.01, GLASS.tint);
      glass(c, '+z', x0 + 0.4, x1 - 1.2, 3.35, 4.45, z1 + 0.01, GLASS.tint);
      glass(c, '+z', x0 + 0.4, x1 - 1.2, 5.05, 6.15, z1 + 0.01, GLASS.tint);
      glass(c, '+x', z0 + 0.5, z1 - 0.5, 3.35, 4.45, x1 + 0.01, GLASS.tint);
      glass(c, '-x', z0 + 0.5, z1 - 0.5, 3.35, 4.45, x0 - 0.01, GLASS.tint);
      g.box(-1.9, 2.72, z1, 1.9, 2.95, z1 + 1.8, 0x1a1a2e);
      p.glow(0xffd27a).box(-1.95, 2.7, z1 + 1.75, 1.95, 2.84, z1 + 1.86, 0xffffff);
      g.box(-0.7, 0, z1, 0.7, 0.03, z1 + 2.5, 0xa0182a);
      for (const sx of [-0.95, 0.95]) g.prism(sx, z1 + 2.25, 0, 0.9, 0.06, 5, 0xc9a24a);
      g.box(x1 - 0.9, 2.2, z1 - 0.3, x1 - 0.1, H + 0.6, z1 + 0.45, SNOW);
      lit.box(x1 - 0.78, 2.5, z1 + 0.45, x1 - 0.22, H + 0.3, z1 + 0.6, 0xffffff);
      flatRoof(c, x0, z0, x1, z1, H);
      return 7.5;
    }
    default: {
      // Villa: white modernist house with a pool and a neon line along its terrace.
      const c = ctx({ style: 'villa', w: 5.6, d: 5.8, wall: SNOW });
      villa(c);
      lit.box(-2.8, 3.18, 1.2 - 0.06, 2.8, 3.26, 1.2 + 0.04, 0xffffff);
      return 6.5;
    }
  }
}
