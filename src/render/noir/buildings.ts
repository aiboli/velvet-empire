import * as THREE from 'three';
import type { BuildingStyle } from '../../config/cities';
import { Rng } from '../../sim/rng';
import type { V3 } from '../kit/geo';
import { tags } from './light';
import { Face, NoirParts, beam, para } from './parts';
import { scrapSize, type ScrapId } from './scrapArt';
import { SURF } from './surface';
import { BLADES, INTERIOR, PAINTED, SHOPS, neonHours, type ShopDef } from './shops';
import { DOOR, WIN, bladeUV, boardUV, doorUV, factoryUV, homeUV, muralUV, neonIndex, neonUV, officeUV, paintedUV, shopUV } from './textures';
import { roofWashing } from './washing';

/**
 * The noir building kit (Rustport): soot-dark brick tenements with cast-iron shopfronts, zig-zag
 * fire escapes, bracketed cornices and wooden water tanks on the roofs; brick lofts and
 * corrugated sheds down by the water; and plain lit boxes for the far city.
 *
 * Every window is its own quad with a light tag, so at night the rooms light up one by one; shop
 * windows and neon follow each shop's hours (render/noir/light.ts, shops.ts).
 *
 * Local space: ground at y = 0, the front (the street) faces +z; `writeNoirBuilding` writes one
 * building into a `NoirParts` whose transform places it.
 */

export const GROUND = 3.6;
export const STOREY = 3.0;
const LOFT_STOREY = 3.8;

export const IRON = 0x1c1c22;
const TAR = 0x26262c;
const STEEL = 0x3a3e44;
const CONCRETE = 0x6a6a6e;
const WOOD = 0x5a4030;
const CORNICES = [0x2e3430, 0x3a3630, 0x4a4842, 0x26282e, 0x3a2e2a];
const SHOP_PAINT = [0x26332b, 0x4a2224, 0x1a1a1e, 0x22283a, 0x3a2a1e, 0x2a3a3a];

const BRICKS: Record<string, number[]> = {
  red: [0x7a3b2e, 0x6e3428, 0x83402f, 0x733a2c],
  brown: [0x5e3a2c, 0x543326, 0x66402f],
  buff: [0x8a7a5a, 0x7e6e50, 0x948262],
  brownstone: [0x5a3d30, 0x4e352a, 0x62432f],
  soot: [0x4a3430, 0x423a36, 0x4e3a32],
  clap: [0x4a6a6a, 0x5a6470, 0x8a7440, 0x6a5a5a, 0x5a5048],
};

interface DistrictLook {
  bricks: string[];
  /** How many homes have a light on, relative to the city (windows). */
  busy: number;
  /** Chance a ground floor is a shop. */
  shops: number;
}

const LOOK: Record<string, DistrictLook> = {
  oldtown: { bricks: ['red', 'brownstone', 'brown'], busy: 1.0, shops: 0.6 },
  market: { bricks: ['red', 'buff', 'brown', 'brownstone'], busy: 1.25, shops: 0.85 },
  cannery: { bricks: ['soot', 'red', 'brown'], busy: 0.9, shops: 0.6 },
  docks: { bricks: ['soot', 'brown'], busy: 0.55, shops: 0.5 },
  mill: { bricks: ['red', 'brown'], busy: 0.6, shops: 0.3 },
  ferry: { bricks: ['clap', 'clap', 'red'], busy: 0.9, shops: 0.5 },
  eastend: { bricks: ['red', 'brown', 'brownstone'], busy: 1.0, shops: 0.55 },
  northgate: { bricks: ['buff', 'red', 'brownstone'], busy: 1.0, shops: 0.4 },
  saltmarsh: { bricks: ['clap', 'soot'], busy: 0.8, shops: 0.15 },
  hillside: { bricks: ['brownstone', 'buff'], busy: 0.7, shops: 0 },
  railyards: { bricks: ['soot', 'brown'], busy: 0.4, shops: 0.1 },
  ropewalk: { bricks: ['soot', 'brown'], busy: 0.4, shops: 0.1 },
};
const DEFAULT_LOOK: DistrictLook = { bricks: ['red', 'brown'], busy: 1, shops: 0.5 };

/** Light from behind a shop's window, by what's inside. */
const INTERIOR_LIGHT = [0xffd8a0, 0xffd890, 0xffa850, 0xe0f4ff, 0xffd8a0, 0xfff0d8, 0xf0fff0, 0xa8f0a0];

export type NoirArchetype = 'tenement' | 'loft' | 'shed';

export interface NoirSpec {
  type: NoirArchetype;
  commercial?: 'hotel' | 'tower' | 'arcade';
  /** Storeys, ground floor included. */
  floors: number;
  w: number;
  d: number;
  wall: number;
  trim: number;
  /** Tallest it may get, rooftop extras included (keeps venue lots in view). */
  maxH: number;
  lite: boolean;
  district: string;
  /** Window frames: 0 dark, 1 cream. */
  frame: 0 | 1;
  busy: number;
  shops: number;
  /** Brownstone: a stoop and an areaway instead of a shop. */
  stoop: boolean;
  /** What the walls are made of (a surface kind: brick, ashlar or clapboard). */
  skin: number;
}

const darken = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
const jitter = (rng: Rng, c: number, k = 0.06) => new THREE.Color(c).multiplyScalar(1 + rng.range(-k, k)).getHex();

const tenementHeight = (n: number) => (n <= 1 ? 4.2 : GROUND + (n - 1) * STOREY);
/** How high the flat roof of a tenement or a loft is. */
export const roofHeight = (s: NoirSpec) => (s.type === 'loft' ? s.floors * LOFT_STOREY : tenementHeight(s.floors));

/** Picks the noir archetype and its size for a parcel, from the plan's (city-pop) style. */
export function planNoir(rng: Rng, style: BuildingStyle, district: string, w: number, d: number, height: number, maxH: number, lite: boolean): NoirSpec {
  const look = LOOK[district] ?? DEFAULT_LOOK;
  const family = rng.pick(look.bricks);
  let type: NoirArchetype = 'tenement';
  if (style === 'warehouse') {
    const shedShare = district === 'mill' ? 0.15 : district === 'docks' || district === 'railyards' || district === 'ropewalk' ? 0.75 : 0.5;
    type = rng.chance(shedShare) ? 'shed' : 'loft';
  }
  // Storeys from the asked height, capped by the room there is.
  let floors: number;
  if (type === 'shed') floors = 1;
  else if (type === 'loft') floors = Math.max(2, Math.min(5, Math.round(height / LOFT_STOREY)));
  else {
    const most = style === 'walkup' ? 6 : style === 'villa' ? 3 : 9;
    floors = Math.max(2, Math.min(most, Math.round((height - 0.6) / STOREY)));
    while (floors > 1 && tenementHeight(floors) + 1.1 > maxH) floors--;
  }
  if (type === 'loft') while (floors > 1 && floors * LOFT_STOREY + 1 > maxH) floors--;
  const brownstone = family === 'brownstone';
  const commercial = !lite && type === 'tenement' && floors >= 2 && w >= 4.5
    ? style === 'tower' ? 'tower' : style === 'slab' ? 'hotel' : style === 'streamline' ? 'arcade' : undefined
    : undefined;
  return {
    type,
    commercial,
    floors,
    w,
    d,
    wall: jitter(rng, rng.pick(BRICKS[family])),
    trim: brownstone ? 0x6a5040 : family === 'clap' ? 0xd8d0c0 : rng.pick([0x8f8a80, 0x7a756c, 0x9a9488]),
    maxH,
    lite,
    district,
    frame: family === 'clap' || rng.chance(0.3) ? 1 : 0,
    busy: look.busy * rng.range(0.85, 1.15),
    shops: look.shops,
    stoop: brownstone && rng.chance(0.7) && !commercial,
    skin: brownstone ? SURF.stone : family === 'clap' ? SURF.clap : SURF.brick,
  };
}

/** Context while writing one building. */
export interface Ctx extends NoirSpec {
  p: NoirParts;
  rng: Rng;
  /** Full detail (near where you play). */
  fine: boolean;
  /** Window head (lintel) colour. */
  lintel: number;
}

export function writeNoirBuilding(p: NoirParts, rng: Rng, spec: NoirSpec): number {
  const c: Ctx = { ...spec, p, rng, fine: !spec.lite, lintel: rng.chance(0.5) ? spec.trim : darken(spec.wall, 0.78) };
  if (spec.lite) return liteBlock(c);
  if (spec.type === 'loft') return loft(c);
  if (spec.type === 'shed') return shed(c);
  if (spec.commercial) return commercialBlock(c);
  return tenement(c);
}

// ------------------------------------------------------------------------------- details

/** A home window with its sill and lintel; sometimes an air conditioner or a flower box. */
export function homeWindow(c: Ctx, f: Face, cx: number, yb: number, ww: number, wh = 1.75, sillY = 0.8) {
  const { p, rng } = c;
  const g = p.solid;
  const s0 = cx - ww / 2;
  const s1 = cx + ww / 2;
  const y0 = yb + sillY;
  const y1 = y0 + wh;
  const room = rng.int(0, 7);
  p.pane(f.side, s0, s1, y0, y1, f.plane + f.sign * 0.015, homeUV(WIN.home(c.frame, room)), tags.window(rng.next(), c.busy, room === WIN.TV_ROOM));
  f.box(g, s0 - 0.09, s1 + 0.09, y0 - 0.13, y0, 0, 0.13, c.trim);
  if (!c.fine) return;
  f.box(g, s0 - 0.12, s1 + 0.12, y1, y1 + 0.24, 0, 0.07, c.lintel);
  const k = rng.next();
  if (k < 0.09) {
    // A window air conditioner hanging out over the street.
    f.box(g, cx - 0.3, cx + 0.3, y0 + 0.02, y0 + 0.44, 0.02, 0.5, 0xa8aaa4);
    f.box(g, cx - 0.26, cx + 0.26, y0 + 0.08, y0 + 0.38, 0.5, 0.52, 0x4a4c4a);
  } else if (k < 0.13) {
    // A flower box.
    f.box(g, s0, s1, y0, y0 + 0.18, 0.05, 0.3, 0x4a3020);
    f.box(g, s0 + 0.05, s1 - 0.05, y0 + 0.18, y0 + 0.36, 0.08, 0.27, rng.pick([0x3a5a2a, 0x4a6a30, 0x8a3a3a]));
  } else if (k < 0.16) {
    // A pulled-down shade: dark, never lit.
    p.pane(f.side, s0, s1, y0 + wh * 0.4, y1, f.plane + f.sign * 0.02, homeUV(WIN.home(c.frame, 2)), tags.none);
  }
}

/**
 * The zig-zag fire escape: a landing at each upper floor, flights between them going back and
 * forth, railings, and a drop ladder hanging over the sidewalk.
 */
export function fireEscape(c: Ctx, f: Face, s0: number, s1: number, levels: number[]) {
  const g = c.p.solid;
  const D = 1.05;
  const u = f.u;
  const n = f.n;
  const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
  levels.forEach((y, k) => {
    f.box(g, s0, s1, y - 0.07, y, 0.04, D, IRON);
    // Railings: a top rail and a mid rail on the front, ends, and posts.
    f.box(g, s0, s1, y + 0.9, y + 0.96, D - 0.05, D, IRON);
    f.box(g, s0, s1, y + 0.46, y + 0.5, D - 0.04, D, IRON);
    for (const s of [s0, s1 - 0.05]) f.box(g, s, s + 0.05, y + 0.9, y + 0.96, 0.04, D, IRON);
    for (let s = s0; s <= s1 - 0.04; s += 0.48) f.box(g, s, s + 0.04, y, y + 0.96, D - 0.05, D, IRON);
    // The flight up to the next landing, alternating direction.
    const next = levels[k + 1];
    if (next !== undefined) {
      const right = k % 2 === 0;
      const run = Math.min(s1 - s0 - 0.6, (next - y) * 0.95);
      const sa = right ? s0 + 0.3 : s1 - 0.3;
      const sb = right ? sa + run : sa - run;
      const o = f.at(sa, y, 0.44);
      const along = add(mul(u, sb - sa), [0, next - y, 0]);
      para(g, o, along, [0, 0.06, 0], mul(n, 0.52), IRON);
      // Handrail above the outer stringer.
      beam(g, f.at(sa, y + 0.9, 0.95), f.at(sb, next + 0.9, 0.95), 0.04, IRON);
      beam(g, f.at(sa, y, 0.95), f.at(sb, next, 0.95), 0.06, IRON);
    }
  });
  // Drop ladder under the lowest landing.
  const y = levels[0];
  if (y > 3) {
    const sl = s0 + 0.35;
    for (const off of [0, 0.42]) beam(g, f.at(sl + off, y - 0.05, D - 0.25), f.at(sl + off, y - 1.9, D - 0.25), 0.04, IRON);
    for (let yy = y - 0.3; yy > y - 1.9; yy -= 0.3) f.box(g, sl, sl + 0.42, yy, yy + 0.03, D - 0.27, D - 0.23, IRON);
  }
}

/** Bracketed sheet-metal cornice along a face, or a stepped brick corbel. */
export function cornice(c: Ctx, f: Face, s0: number, s1: number, top: number, color: number, bracketed: boolean) {
  const g = c.p.solid;
  if (bracketed) {
    f.box(g, s0 - 0.08, s1 + 0.08, top - 0.12, top + 0.3, 0, 0.55, color);
    f.box(g, s0, s1, top - 0.34, top - 0.12, 0, 0.28, darken(color, 0.85));
    if (c.fine) for (let s = s0 + 0.3; s < s1 - 0.15; s += 0.85) f.box(g, s - 0.07, s + 0.07, top - 0.66, top - 0.12, 0, 0.42, color);
  } else {
    const dk = darken(c.wall, 0.82);
    f.box(g, s0, s1, top - 0.5, top - 0.36, 0, 0.1, dk);
    f.box(g, s0, s1, top - 0.36, top - 0.2, 0, 0.2, dk);
    f.box(g, s0, s1, top - 0.2, top, 0, 0.3, c.trim);
  }
}

/** Parapet walls round a flat roof at height `top`, with a stone coping and a tar deck inside. */
export function roofEdge(c: Ctx, x0: number, z0: number, x1: number, z1: number, top: number, h = 0.75) {
  const g = c.p.solid;
  const t = 0.22;
  const y1 = top + h;
  g.surf(c.skin);
  g.box(x0, top, z0, x1, y1, z0 + t, c.wall);
  g.box(x0, top, z1 - t, x1, y1, z1, c.wall);
  g.box(x0, top, z0 + t, x0 + t, y1, z1 - t, c.wall);
  g.box(x1 - t, top, z0 + t, x1, y1, z1 - t, c.wall);
  g.surf(SURF.stone);
  const cap = c.trim;
  g.box(x0 - 0.04, y1, z0 - 0.04, x1 + 0.04, y1 + 0.08, z0 + t + 0.04, cap);
  g.box(x0 - 0.04, y1, z1 - t - 0.04, x1 + 0.04, y1 + 0.08, z1 + 0.04, cap);
  g.box(x0 - 0.04, y1, z0 + t, x0 + t + 0.04, y1 + 0.08, z1 - t, cap);
  g.box(x1 - t - 0.04, y1, z0 + t, x1 + 0.04, y1 + 0.08, z1 - t, cap);
  g.surf(SURF.tar).box(x0 + t, top, z0 + t, x1 - t, top + 0.04, z1 - t, TAR);
  g.surf(SURF.plain);
}

/** A wooden water tank on a steel stand, with hoops, a conical roof and a ladder. */
export function waterTower(c: Ctx, x: number, y: number, z: number, scale = 1) {
  const g = c.p.solid;
  const r = 1.05 * scale;
  const leg = 2.1 * scale;
  for (const [dx, dz] of [
    [-0.75, -0.75],
    [0.75, -0.75],
    [-0.75, 0.75],
    [0.75, 0.75],
  ]) {
    g.box(x + dx * scale - 0.07, y, z + dz * scale - 0.07, x + dx * scale + 0.07, y + leg, z + dz * scale + 0.07, STEEL);
  }
  if (c.fine) {
    beam(g, [x - 0.75 * scale, y + 0.2, z - 0.75 * scale], [x + 0.75 * scale, y + leg - 0.2, z - 0.75 * scale], 0.05, STEEL);
    beam(g, [x - 0.75 * scale, y + 0.2, z + 0.75 * scale], [x + 0.75 * scale, y + leg - 0.2, z + 0.75 * scale], 0.05, STEEL);
  }
  g.box(x - 1.0 * scale, y + leg, z - 1.0 * scale, x + 1.0 * scale, y + leg + 0.12, z + 1.0 * scale, STEEL);
  const y0 = y + leg + 0.12;
  const h = 2.3 * scale;
  g.surf(SURF.wood).prism(x, z, y0, y0 + h, r, 10, WOOD, 0, Math.PI * 2, false);
  g.surf(SURF.plain);
  for (const k of [0.15, 0.5, 0.85]) g.prism(x, z, y0 + h * k - 0.04, y0 + h * k + 0.04, r + 0.03, 10, 0x2a2420, 0, Math.PI * 2, false);
  g.cone(x, z, y0 + h, 0.9 * scale, r + 0.12, 10, 0x3a2e26);
  g.box(x - 0.03, y0 + h + 0.8 * scale, z - 0.03, x + 0.03, y0 + h + 1.05 * scale, z + 0.03, STEEL);
  if (c.fine) {
    beam(g, [x + r + 0.08, y, z - 0.18], [x + r + 0.08, y0 + h, z - 0.18], 0.035, STEEL);
    beam(g, [x + r + 0.08, y, z + 0.18], [x + r + 0.08, y0 + h, z + 0.18], 0.035, STEEL);
  }
  return y0 + h + 1.05 * scale;
}

/** Rooftop clutter on a flat roof inside x0..x1, z0..z1 at height y (up to `room` metres tall). */
export function roofClutter(c: Ctx, x0: number, z0: number, x1: number, z1: number, y: number, room: number, tower: boolean) {
  const { rng } = c;
  const g = c.p.solid;
  const w = x1 - x0;
  const d = z1 - z0;
  // Stair bulkhead in a back corner, its door facing the street.
  if (room > 2.6 && w > 3.2 && d > 3.6 && rng.chance(0.75)) {
    const bx = rng.chance(0.5) ? x0 + 0.3 : x1 - 2.0;
    g.surf(c.skin).box(bx, y, z0 + 0.4, bx + 1.7, y + 2.3, z0 + 2.4, c.wall);
    g.surf(SURF.plain);
    g.box(bx - 0.06, y + 2.3, z0 + 0.34, bx + 1.76, y + 2.42, z0 + 2.46, c.trim);
    c.p.pane('+z', bx + 0.4, bx + 1.25, y, y + 2.0, z0 + 2.415, doorUV(DOOR.steel), tags.none);
  }
  // Chimneys along a side wall.
  const nc = rng.int(0, Math.min(3, Math.floor(d / 2.5)));
  for (let i = 0; i < nc; i++) {
    const cx = rng.chance(0.5) ? x0 + 0.25 : x1 - 0.75;
    const cz = z0 + 0.6 + (d - 1.6) * ((i + 0.5) / nc);
    const ch = Math.min(room, rng.range(1.1, 1.9));
    g.surf(SURF.brick).box(cx, y, cz, cx + 0.5, y + ch, cz + 0.6, darken(c.wall, 0.9));
    g.surf(SURF.plain);
    g.box(cx - 0.05, y + ch, cz - 0.05, cx + 0.55, y + ch + 0.1, cz + 0.65, c.trim);
    g.prism(cx + 0.25, cz + 0.3, y + ch + 0.1, y + ch + 0.35, 0.1, 6, 0x5a3a2a);
  }
  // Vents, a skylight, an air conditioner, an antenna, a washing line.
  for (let i = 0, n = rng.int(1, 3); i < n; i++) {
    const vx = x0 + 0.6 + rng.next() * (w - 1.2);
    const vz = z0 + 0.6 + rng.next() * (d - 1.2);
    g.prism(vx, vz, y, y + 0.55, 0.14, 6, STEEL);
    g.cone(vx, vz, y + 0.55, 0.16, 0.24, 6, STEEL);
  }
  if (rng.chance(0.35) && w > 3) {
    const sx = x0 + w * rng.range(0.25, 0.55);
    const sz = z0 + d * rng.range(0.3, 0.6);
    g.box(sx, y, sz, sx + 1.2, y + 0.35, sz + 0.9, 0x3a3a40);
    g.box(sx + 0.08, y + 0.35, sz + 0.08, sx + 1.12, y + 0.42, sz + 0.82, 0x4a5868);
  }
  if (rng.chance(0.3)) {
    const ax = x0 + w * rng.range(0.2, 0.8);
    const az = z1 - 1.2;
    g.box(ax - 0.45, y, az - 0.35, ax + 0.45, y + 0.7, az + 0.35, 0x8a8c88);
  }
  if (room > 2.8 && rng.chance(0.35)) {
    const ax = x0 + w * rng.range(0.3, 0.7);
    const az = z0 + d * rng.range(0.3, 0.6);
    g.box(ax - 0.03, y, az - 0.03, ax + 0.03, y + 2.6, az + 0.03, STEEL);
    for (let k = 0; k < 3; k++) g.box(ax - 0.75 + k * 0.15, y + 1.6 + k * 0.38, az - 0.02, ax + 0.75 - k * 0.15, y + 1.64 + k * 0.38, az + 0.02, STEEL);
  }
  if (rng.chance(0.15) && w > 4) {
    const lz = z0 + d * rng.range(0.45, 0.75);
    g.box(x0 + 0.5, y, lz - 0.03, x0 + 0.56, y + 1.6, lz + 0.03, STEEL);
    g.box(x1 - 0.56, y, lz - 0.03, x1 - 0.5, y + 1.6, lz + 0.03, STEEL);
    g.box(x0 + 0.53, y + 1.55, lz - 0.01, x1 - 0.53, y + 1.57, lz + 0.01, 0x8a8a8a);
    for (let s = x0 + 0.8; s < x1 - 0.9; s += rng.range(0.45, 0.7)) {
      const w = rng.range(0.25, 0.4) * 1.5, id = rng.pick<ScrapId>(['vest', 'johns', 'work', 'towel', 'trousers']), [pw, ph] = scrapSize(id);
      c.p.scrap.hang(id, [s, y + 1.56, lz], [s + w, y + 1.56, lz], (w * ph) / pw, { swing: 0.08, cols: 2 });
    }
  }
  if (tower && room > 5.5 && w > 4 && d > 4.4) {
    waterTower(c, x0 + w * rng.range(0.35, 0.65), y, z0 + d * rng.range(0.45, 0.6), Math.min(1, (room - 0.5) / 5.4));
  }
}

/**
 * A shopfront between s0 and s1 on face f (ground floor `G` tall): cast-iron piers, a lit display
 * window over a bulkhead, a glass door, the name board, neon in the window, often an awning. Some
 * shops are empty, their shutters down.
 */
export function shopfront(c: Ctx, f: Face, s0: number, s1: number, G: number, shop: ShopDef | null) {
  const { p, rng } = c;
  const g = p.solid;
  const paint = rng.pick(SHOP_PAINT);
  const seed = rng.next();
  const plane = f.plane;
  f.box(g, s0, s0 + 0.3, 0, G, 0, 0.12, paint);
  f.box(g, s1 - 0.3, s1, 0, G, 0, 0.12, paint);
  f.box(g, s0, s1, G - 0.92, G - 0.04, 0, 0.1, paint);
  const doorW = Math.min(1.0, (s1 - s0) * 0.3);
  const left = rng.chance(0.5);
  const d0 = left ? s0 + 0.35 : s1 - 0.35 - doorW;
  const w0 = left ? d0 + doorW + 0.12 : s0 + 0.35;
  const w1 = left ? s1 - 0.35 : d0 - 0.12;
  const top = G - 0.95;
  f.box(g, w0, w1, 0, 0.55, 0, 0.08, paint);
  // Pilasters between window and door.
  f.box(g, left ? d0 + doorW : d0 - 0.12, left ? d0 + doorW + 0.12 : d0, 0, top, 0, 0.1, paint);
  if (!shop) {
    // To let: shutters down, nothing lit.
    p.pane(f.side, w0, w1, 0.55, top, plane + f.sign * 0.02, doorUV(rng.chance(0.6) ? DOOR.shutterTag : DOOR.shutter), tags.none);
    p.pane(f.side, d0, d0 + doorW, 0.02, top, plane + f.sign * 0.02, doorUV(DOOR.shutter), tags.none);
    p.bare('shutter', f.side, w0, w1, 0.62, top, plane + f.sign * 0.02);
    p.board(f.side, s0 + 0.35, s1 - 0.35, G - 0.84, G - 0.14, plane + f.sign * 0.11, boardUV(rng.int(0, SHOPS.length - 1)), tags.none);
    return;
  }
  const hours = tags.shop(seed, shop.open, shop.close);
  p.pane(f.side, w0, w1, 0.55, top, plane + f.sign * 0.02, shopUV(shop.interior), hours);
  p.pane(f.side, d0, d0 + doorW, 0.02, top, plane + f.sign * 0.02, doorUV(shop.interior === INTERIOR.laundry ? DOOR.bright : DOOR.shop), hours);
  p.board(f.side, s0 + 0.35, s1 - 0.35, G - 0.84, G - 0.14, plane + f.sign * 0.11, boardUV(SHOPS.indexOf(shop)), hours);
  const mid = (w0 + w1) / 2;
  const light = INTERIOR_LIGHT[shop.interior];
  const at = f.at(mid, 0.3, 1.6);
  p.emit(at[0], at[1], at[2], { color: light, tag: hours, pool: 3.6, power: 0.42, halo: 0.8 });
  // Neon in the window.
  const nh = shop.neon ? neonHours(shop, seed) : null;
  if (shop.neon && nh) {
    const nw = Math.min(1.9, (w1 - w0) * 0.8);
    const tag = tags.neon(seed, nh[0], nh[1]);
    p.board(f.side, mid - nw / 2, mid + nw / 2, top - 0.75, top - 0.75 + nw * 0.25, plane + f.sign * 0.05, neonUV(neonIndex(shop.neon.text)), tag);
    const na = f.at(mid, 0.3, 1.3);
    p.emit(na[0], na[1], na[2], { color: shop.neon.color, tag, pool: 3.0, power: 0.5, halo: 1.3 });
  }
  if (shop.awning !== null && rng.chance(0.75)) awning(c, f, s0 + 0.1, s1 - 0.1, top + 0.02, shop.awning, rng.chance(0.3));
  // A gooseneck lamp over the name board.
  if (c.fine && rng.chance(0.4)) {
    for (const s of [s0 + 0.6, s1 - 0.6]) {
      beam(g, f.at(s, G - 0.1, 0.1), f.at(s, G + 0.15, 0.45), 0.04, IRON);
      const b = f.at(s, G + 0.1, 0.5);
      p.lit(b[0] - 0.09, b[1] - 0.06, b[2] - 0.09, b[0] + 0.09, b[1], b[2] + 0.09, 0xffd8a0, hours);
    }
  }
}

/** A sloped canvas awning under y, out 1.3 m, with a valance; plain or striped. */
export function awning(c: Ctx, f: Face, s0: number, s1: number, y: number, color: number, striped: boolean) {
  const g = c.p.solid;
  const out = 1.3;
  const drop = 0.55;
  const u = f.u;
  const n = f.n;
  const stripes = striped ? Math.max(2, Math.round((s1 - s0) / 0.45)) : 1;
  const sw = (s1 - s0) / stripes;
  const cream = 0xc8bca0;
  for (let i = 0; i < stripes; i++) {
    const a = s0 + i * sw;
    const col = striped && i % 2 ? cream : color;
    para(g, f.at(a, y, 0), [u[0] * sw, 0, u[2] * sw], [0, 0.05, 0], [n[0] * out, -drop, n[2] * out], col);
    f.box(g, a, a + sw, y - drop - 0.26, y - drop + 0.02, out - 0.03, out, col);
  }
  // Side cheeks.
  for (const s of [s0, s1]) {
    const a = f.at(s, y, 0);
    const b = f.at(s, y - drop, out);
    const d = f.at(s, y - drop, 0);
    g.tri(a, b, d, color);
    g.tri(a, d, b, color);
  }
  // Iron arms underneath.
  for (const s of [s0 + 0.1, s1 - 0.1]) beam(g, f.at(s, y - drop - 0.4, 0), f.at(s, y - drop - 0.02, out - 0.05), 0.03, IRON);
}

/** A neon blade sign standing out from a face at `s` (both sides lit), with its glow on the street. */
export function bladeSign(c: Ctx, f: Face, s: number, y0: number, y1: number, which: number, seed: number, hours: [number, number]) {
  const { p } = c;
  const g = p.solid;
  const b = BLADES[which % BLADES.length];
  const tag = tags.neon(seed, hours[0], hours[1]);
  const o0 = 0.25;
  const o1 = 0.25 + (y1 - y0) * 0.27;
  f.box(g, s - 0.06, s + 0.06, y0, y1, o0, o1, 0x16161c);
  // Brackets to the wall.
  f.box(g, s - 0.03, s + 0.03, y1 - 0.25, y1 - 0.2, 0, o0, IRON);
  f.box(g, s - 0.03, s + 0.03, y0 + 0.2, y0 + 0.25, 0, o0, IRON);
  // The sign's two faces are perpendicular to the facade.
  const plus = f.side === '+z' || f.side === '-z';
  const sideA = plus ? '+x' : '+z';
  const sideB = plus ? '-x' : '-z';
  const p0 = f.at(s, y0, o0);
  const p1 = f.at(s, y1, o1);
  const along0 = plus ? Math.min(p0[2], p1[2]) : Math.min(p0[0], p1[0]);
  const along1 = plus ? Math.max(p0[2], p1[2]) : Math.max(p0[0], p1[0]);
  const at = plus ? p0[0] : p0[2];
  p.board(sideA, along0, along1, y0, y1, at + 0.065, bladeUV(which), tag);
  p.board(sideB, along0, along1, y0, y1, at - 0.065, bladeUV(which), tag);
  const e = f.at(s, 0.3, (o0 + o1) / 2);
  p.emit(e[0], e[1], e[2], { color: b.color, tag, pool: 4.2, power: 0.45, halo: 2 });
}

// ------------------------------------------------------------------------------- archetypes

/**
 * The tenement: a brick walk-up of 2–9 storeys. A shop (or two) on the ground floor, or a
 * front door up a stoop; sash windows with stone sills and lintels; a cornice; often a fire
 * escape at the front and the back, chimneys and a water tank on the roof.
 */
function tenement(c: Ctx): number {
  const { p, rng, w, d } = c;
  const g = p.solid;
  const n = c.floors;
  const G = n <= 1 ? 4.2 : GROUND;
  const H = tenementHeight(n);
  const x0 = -w / 2;
  const x1 = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  g.surf(c.skin).box(x0, 0, z0, x1, H, z1, c.wall);
  g.surf(SURF.plain);
  const front = new Face('+z', z1);
  const back = new Face('-z', z0);
  const nb = Math.max(2, Math.round(w / 1.75));
  const bw = w / nb;
  const ww = Math.min(1.05, bw * 0.56);
  const levels: number[] = [];
  for (let f = 1; f < n; f++) levels.push(G + (f - 1) * STOREY);

  const taken: [number, number][] = [];
  // Ground floor: shops, or a front door.
  const shopFloor = !c.stoop && w >= 4 && rng.chance(c.shops);
  if (shopFloor) {
    const two = w >= 8.5 && rng.chance(0.6);
    const pick = () => (rng.chance(0.1) ? null : rng.weighted(SHOPS, (s) => s.where?.[c.district] ?? 1));
    if (two) {
      shopfront(c, front, x0, 0, G, pick());
      shopfront(c, front, 0, x1, G, pick());
    } else shopfront(c, front, x0, x1, G, pick());
    // A neon blade on the corner of some.
    if (c.fine && n >= 3 && rng.chance(0.18)) {
      const seed = rng.next(), s = rng.chance(0.5) ? x0 + 0.35 : x1 - 0.35;
      taken.push([s - 0.5, s + 0.5]);
      bladeSign(c, front, s, G + 0.4, G + Math.min(4.6, (n - 1) * STOREY - 0.4), rng.int(0, BLADES.length - 1), seed, [18.2 + seed * 0.5, rng.pick([1, 2, 3, 6])]);
    }
  } else entrance(c, front, x0, x1, nb, bw, ww);

  // Upper floors.
  for (const y of levels) for (let i = 0; i < nb; i++) homeWindow(c, front, x0 + bw * (i + 0.5), y, ww);
  // Belt course over the ground floor, and the cornice.
  front.box(g, x0, x1, G - 0.06, G + 0.2, 0, 0.1, c.trim);
  const bracketed = rng.chance(0.6);
  const ccol = bracketed ? rng.pick(CORNICES) : c.trim;
  cornice(c, front, x0, x1, H, ccol, bracketed);
  if (c.fine && n >= 3 && rng.chance(0.55)) {
    const i0 = rng.int(0, Math.max(0, nb - 2));
    const span = Math.min(nb, 2);
    fireEscape(c, front, x0 + bw * i0 + 0.15, x0 + bw * (i0 + span) - 0.15, levels);
    taken.push([x0 + bw * i0, x0 + bw * (i0 + span)]);
  }

  // The back: plainer windows, a back door, often a fire escape.
  const nbb = Math.max(2, Math.round(w / 1.9));
  const bbw = w / nbb;
  for (let f = 0; f < n; f++) {
    const y = f === 0 ? 0.3 : G + (f - 1) * STOREY;
    for (let i = 0; i < nbb; i++) {
      if (f === 0 && i === 0) {
        p.pane(back.side, x0 + 0.4, x0 + 1.3, 0.02, 2.3, z0 - 0.015, doorUV(DOOR.steel), tags.none);
        continue;
      }
      homeWindow({ ...c, fine: false }, back, x0 + bbw * (i + 0.5), y, Math.min(0.95, bbw * 0.5));
    }
  }
  const escape = c.fine && n >= 3 && rng.chance(0.35);
  if (escape) fireEscape(c, back, x0 + 0.3, x0 + Math.min(w - 0.3, 3.6), levels);
  if (c.fine) {
    p.facade('+z', w, H, z1, { floors: levels, bays: nb, pane: ww, gap: [2.79, 3.67], shop: shopFloor, taken });
    p.facade('-z', w, H, z0, { floors: levels, bays: nbb, pane: Math.min(0.95, bbw * 0.5), gap: [2.79, 3.67], door: [x0 + 0.4, x0 + 1.3], taken: escape ? [[x0 + 0.2, x0 + Math.min(w - 0.2, 3.7)]] : [] });
    // Bare brick under the sills past the back door, and over the ground floor windows.
    p.bare('yard', back.side, x0 + 1.5, x1 - 0.12, 0.08, 0.95, z0 - 0.005, true);
    if (n > 1) p.bare('yard', back.side, x0 + (escape ? 3.8 : 0.15), x1 - 0.15, 3.12, G + 0.64, z0 - 0.005, true);
  }

  // Side walls: party walls mostly; light-well windows on some.
  let mural: Mural | undefined;
  if (rng.chance(0.35) && d > 4) {
    const side = rng.chance(0.5) ? new Face('+x', x1) : new Face('-x', x0);
    const ns = Math.max(1, Math.floor(d / 3));
    for (let f = 1; f < n; f++) {
      for (let i = 0; i < ns; i++) homeWindow({ ...c, fine: false }, side, z0 + (d / ns) * (i + 0.5), G + (f - 1) * STOREY, 0.85);
    }
  } else if (n >= 2 && rng.chance(0.42)) {
    mural = tradeMural(c, H);
  }
  bareSides(c, mural);

  roofEdge(c, x0, z0, x1, z1, H, 0.7);
  let top = H + 0.8;
  if (c.fine) {
    const room = c.maxH - H - 0.2;
    roofClutter(c, x0 + 0.25, z0 + 0.25, x1 - 0.25, z1 - 0.25, H + 0.04, room, rng.chance(0.4));
    top = Math.max(top, Math.min(c.maxH, H + room));
    // Washing day, from its own dice: the rest of town is built from these.
    const own = new Rng(Math.round(w * 977 + d * 5381 + n));
    if (room > 2.3 && n < 7 && d > 4.5 && own.chance(0.42)) roofWashing(p, own, x0 + 0.55, x1 - 0.55, z1 - 1.15, H + 0.04);
  }
  return top;
}

/** Ground floor of a home: a door (up a stoop on brownstones) and raised windows. */
function entrance(c: Ctx, f: Face, x0: number, x1: number, nb: number, bw: number, ww: number) {
  const { p, rng } = c;
  const g = p.solid;
  const door = Math.min(nb - 1, Math.floor(nb / 2));
  const dc = x0 + bw * (door + 0.5);
  const lift = c.stoop ? 1.25 : 0.2;
  const dw = 1.1;
  const seed = rng.next();
  // Door, transom, surround and hood.
  p.pane(f.side, dc - dw / 2, dc + dw / 2, lift, lift + 2.2, f.plane + f.sign * 0.015, doorUV(rng.pick([DOOR.wood, DOOR.green, DOOR.red, DOOR.double])), tags.none);
  p.pane(f.side, dc - dw / 2, dc + dw / 2, lift + 2.25, lift + 2.7, f.plane + f.sign * 0.015, homeUV(WIN.home(c.frame, 0)), tags.window(seed * 0.5, c.busy * 1.6));
  f.box(g, dc - dw / 2 - 0.18, dc - dw / 2, lift, lift + 2.75, 0, 0.12, c.trim);
  f.box(g, dc + dw / 2, dc + dw / 2 + 0.18, lift, lift + 2.75, 0, 0.12, c.trim);
  f.box(g, dc - dw / 2 - 0.3, dc + dw / 2 + 0.3, lift + 2.75, lift + 2.95, 0, 0.32, c.trim);
  // A lamp by the door.
  const lx = dc + dw / 2 + 0.45;
  const lamp = f.at(lx, lift + 2.0, 0.18);
  p.lit(lamp[0] - 0.09, lamp[1] - 0.14, lamp[2] - 0.09, lamp[0] + 0.09, lamp[1] + 0.14, lamp[2] + 0.09, 0xffc070, tags.lamp(seed));
  f.box(g, lx - 0.12, lx + 0.12, lift + 2.16, lift + 2.24, 0, 0.3, IRON);
  p.emit(lamp[0], 0.3, lamp[2], { color: 0xffb060, tag: tags.lamp(seed), pool: 2.6, power: 0.4, halo: 0.6 });
  if (c.stoop) {
    // Steps up to the door, with iron railings either side.
    const steps = 6;
    for (let k = 0; k < steps; k++) {
      const h = lift * ((k + 1) / steps);
      const out = 2.0 - (2.0 * k) / steps;
      f.box(g.surf(SURF.stone), dc - 0.85, dc + 0.85, 0, h, 0, out, 0x6a5040);
    }
    g.surf(SURF.plain);
    for (const s of [dc - 0.85, dc + 0.85]) beam(g, f.at(s, 0.95, 2.0), f.at(s, lift + 0.9, 0.1), 0.05, IRON);
    // Areaway railing along the front, the basement window below.
    for (const [a, b] of [
      [x0 + 0.2, dc - 1.0],
      [dc + 1.0, x1 - 0.2],
    ]) {
      if (b - a < 0.6) continue;
      f.box(g, a, b, 0.9, 0.95, 1.6, 1.65, IRON);
      for (let s = a; s <= b; s += 0.3) f.box(g, s, s + 0.03, 0, 0.95, 1.6, 1.64, IRON);
    }
  }
  // Ground-floor windows in the other bays.
  for (let i = 0; i < nb; i++) {
    if (i === door) continue;
    homeWindow(c, f, x0 + bw * (i + 0.5), c.stoop ? 0.4 : 0, ww, 1.6, c.stoop ? 0.9 : 1.0);
  }
  if (!c.stoop) f.box(g.surf(SURF.stone), x0, x1, 0, 0.45, 0, 0.05, darken(c.wall, 0.72));
  g.surf(SURF.plain);
}

/**
 * The brick loft (old mill or warehouse): tall storeys of steel-sash windows between pilasters,
 * loading doors on a dock with a canopy and a floodlight, the company's name painted near the top.
 */
function loft(c: Ctx): number {
  const { p, rng, w, d } = c;
  const g = p.solid;
  const n = c.floors;
  const H = n * LOFT_STOREY;
  const x0 = -w / 2;
  const x1 = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  g.surf(c.skin).box(x0, 0, z0, x1, H, z1, c.wall);
  const front = new Face('+z', z1);
  const back = new Face('-z', z0);
  const nb = Math.max(2, Math.round(w / 2.6));
  const bw = w / nb;
  const pil = darken(c.wall, 0.86);
  const sash = rng.pick([0, 1, 2, 2, 3]);
  for (const f of [front, back]) {
    for (let i = 0; i <= nb; i++) {
      const s = x0 + bw * i;
      f.box(g.surf(c.skin), Math.max(x0, s - 0.2), Math.min(x1, s + 0.2), 0, H, 0, 0.16, pil);
    }
    g.surf(SURF.plain);
    for (let fl = 0; fl < n; fl++) {
      const y = fl * LOFT_STOREY;
      for (let i = 0; i < nb; i++) {
        const s0 = x0 + bw * i + 0.45;
        const s1 = x0 + bw * (i + 1) - 0.45;
        if (fl === 0 && f === front && i % 2 === 0) continue;
        const lit = fl === 0 ? tags.window(rng.next(), c.busy * 0.6) : tags.window(rng.next(), c.busy * 0.8);
        p.pane(f.side, s0, s1, y + 0.75, y + 3.05, f.plane + f.sign * 0.015, factoryUV(sash), lit);
        f.box(g, s0 - 0.05, s1 + 0.05, y + 0.62, y + 0.75, 0, 0.12, c.trim);
        if (c.fine) f.box(g, s0 - 0.12, s1 + 0.12, y + 3.05, y + 3.3, 0, 0.06, darken(c.wall, 0.75));
      }
    }
  }
  // Loading doors on the dock.
  const dockOut = 1.6;
  const dockH = 1.1;
  f2(front, g.surf(SURF.concrete), x0 + 0.2, x1 - 0.2, 0, dockH, 0, dockOut, CONCRETE);
  g.surf(SURF.plain);
  for (let i = 0; i < nb; i += 2) {
    const s0 = x0 + bw * i + 0.35;
    const s1 = x0 + bw * (i + 1) - 0.35;
    p.pane(front.side, s0, s1, dockH, Math.min(LOFT_STOREY - 0.15, dockH + 2.9), front.plane + 0.015, doorUV(DOOR.loading), tags.none);
  }
  if (c.fine) {
    // A steel canopy on brackets, a floodlight under it.
    para(g, front.at(x0 + 0.2, LOFT_STOREY - 0.2, 0), [w - 0.4, 0, 0], [0, 0.06, 0], [0, -0.35, dockOut + 0.2], STEEL);
    for (let s = x0 + 0.6; s < x1 - 0.3; s += 2.4) beam(g, front.at(s, LOFT_STOREY - 1.2, 0), front.at(s, LOFT_STOREY - 0.5, dockOut), 0.05, IRON);
    const seed = rng.next();
    const fx = x0 + w * rng.range(0.3, 0.7);
    const fl = front.at(fx, LOFT_STOREY - 0.62, 1.0);
    p.lit(fl[0] - 0.22, fl[1] - 0.08, fl[2] - 0.12, fl[0] + 0.22, fl[1], fl[2] + 0.12, 0xd8e8ff, tags.lamp(seed));
    p.emit(fl[0], fl[1], fl[2], { color: 0xc8dcff, tag: tags.lamp(seed), pool: 5.5, power: 0.5, halo: 1.4, cone: true });
    // Rust streaks and a drainpipe.
    f2(front, g, x1 - 0.45, x1 - 0.33, 0, H, 0.16, 0.28, 0x2a2a2e);
  }
  if (c.fine) {
    const floors = Array.from({ length: n - 1 }, (_, i) => (i + 1) * LOFT_STOREY);
    p.facade('+z', w, H, z1, { floors, bays: nb, pane: bw - 0.9, gap: [3.3, 4.42], dock: 1.6 });
    p.facade('-z', w, H, z0, { floors, bays: nb, pane: bw - 0.9, gap: [3.3, 4.42] });
  }
  // Bare brick under the back windows, between the piers.
  if (c.fine) for (let i = 0; i < nb; i++) p.bare('yard', back.side, x0 + bw * i + 0.24, x0 + bw * (i + 1) - 0.24, 0.06, 0.61, z0 - 0.005, true);
  // The painted name.
  bareSides(c, rng.chance(0.78) ? tradeMural(c, H) : undefined);
  if (w >= 7) p.board(front.side, x0 + 0.5, x1 - 0.5, H - 1.35, H - 0.35, front.plane + 0.17, paintedUV(rng.int(0, PAINTED.length - 1)), tags.none);
  cornice(c, front, x0, x1, H, c.trim, false);
  roofEdge(c, x0, z0, x1, z1, H, 0.6);
  let top = H + 0.7;
  if (c.fine) {
    const room = c.maxH - H - 0.2;
    roofClutter(c, x0 + 0.25, z0 + 0.25, x1 - 0.25, z1 - 0.25, H + 0.04, room, rng.chance(0.55));
    // A tall brick chimney stack, sometimes.
    if (room > 9 && rng.chance(0.25)) {
      const cx = x1 - 1.2;
      const cz = z0 + 1.2;
      g.surf(SURF.brick).prism(cx, cz, H, H + 9, 0.7, 10, darken(c.wall, 0.9));
      g.prism(cx, cz, H + 8.6, H + 9.2, 0.85, 10, darken(c.wall, 0.7));
      g.surf(SURF.plain);
      p.lit(cx - 0.08, H + 9.2, cz - 0.08, cx + 0.08, H + 9.4, cz + 0.08, 0xff2a2a, tags.beacon(rng.next(), 2.2));
      top = Math.max(top, H + 9.4);
    }
    top = Math.max(top, Math.min(c.maxH, H + room));
  }
  return top;
}

const f2 = (f: Face, g: NoirParts['solid'], s0: number, s1: number, y0: number, y1: number, o0: number, o1: number, col: number) => f.box(g, s0, s1, y0, y1, o0, o1, col);

const SHED_COLORS = [0x6a3428, 0x2f4038, 0x55585e, 0x34465a, 0x5a4a30];

/**
 * The corrugated shed: ribbed walls, a low gable with its end to the street, a big roller door
 * under a mercury floodlight, a clerestory of factory panes, a stencilled name.
 */
function shed(c: Ctx): number {
  const { p, rng, w, d } = c;
  const g = p.solid;
  const col = jitter(rng, rng.pick(SHED_COLORS), 0.05);
  const rib = darken(col, 0.78);
  const He = Math.min(c.maxH - 1.8, rng.range(5.5, 7.2));
  const rise = Math.min(1.8, w * 0.16);
  const x0 = -w / 2;
  const x1 = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  g.surf(SURF.corrugated).box(x0, 0, z0, x1, He, z1, col);
  // Gable ends.
  for (const z of [z1, z0]) {
    const f = z > 0;
    const a: V3 = [x0, He, z];
    const b: V3 = [x1, He, z];
    const t: V3 = [0, He + rise, z];
    if (f) g.tri(a, b, t, col);
    else g.tri(b, a, t, col);
  }
  // Roof: two slopes, overhanging a little, and a ridge vent.
  const roof = darken(col, 0.62);
  para(g, [x0 - 0.25, He - 0.02, z0 - 0.25], [w / 2 + 0.25, rise + 0.02, 0], [0, 0.08, 0], [0, 0, d + 0.5], roof);
  para(g, [0, He + rise, z0 - 0.25], [w / 2 + 0.25, -rise - 0.02, 0], [0, 0.08, 0], [0, 0, d + 0.5], roof);
  if (c.fine) g.box(-0.3, He + rise, z0 + 0.5, 0.3, He + rise + 0.35, z1 - 0.5, roof);
  g.surf(SURF.plain);
  const front = new Face('+z', z1);
  // Ribs on the walls.
  if (c.fine) {
    for (let s = x0 + 0.3; s < x1 - 0.2; s += 0.6) front.box(g, s, s + 0.07, 0, He, 0, 0.05, rib);
    for (const side of [new Face('+x', x1), new Face('-x', x0)]) {
      for (let s = z0 + 0.3; s < z1 - 0.2; s += 0.6) side.box(g, s, s + 0.07, 0, He, 0, 0.05, rib);
      // Clerestory panes high up the sides.
      for (let s = z0 + 1; s < z1 - 2; s += 2.4) p.pane(side.side, s, s + 1.8, He - 1.5, He - 0.6, side.plane + side.sign * 0.06, factoryUV(rng.pick([0, 2])), tags.window(rng.next(), c.busy * 0.5));
    }
  }
  // The roller door, a person door, the name.
  const rw = Math.min(4.4, w * 0.5);
  const rh = Math.min(4.6, He - 1.2);
  const rc = x0 + w * 0.42;
  p.pane(front.side, rc - rw / 2, rc + rw / 2, 0.02, rh, z1 + 0.06, doorUV(DOOR.shutter), tags.none);
  front.box(g, rc - rw / 2 - 0.2, rc + rw / 2 + 0.2, rh, rh + 0.3, 0, 0.18, IRON);
  for (const s of [rc - rw / 2 - 0.2, rc + rw / 2]) front.box(g, s, s + 0.2, 0, rh, 0, 0.12, 0xc8a020);
  const pd = Math.min(x1 - 1.3, rc + rw / 2 + 0.8);
  p.pane(front.side, pd, pd + 0.95, 0.02, 2.2, z1 + 0.06, doorUV(DOOR.steel), tags.none);
  if (c.fine) {
    for (const [a, b] of [[x0 + 0.15, rc - rw / 2 - 0.3], [pd + 1.1, x1 - 0.15]]) p.bare('tin', front.side, a, b, 0.4, 2.7, z1 + 0.05);
    bareSides(c, undefined, 0.05, false);
    p.bare('yard', '-z', x0 + 0.12, x1 - 0.12, 0.3, 2.9, z0 - 0.005);
    p.facade('+z', w, He, z1, { floors: [], bays: 1, pane: 0, gap: [0, 0] });
    p.facade('-z', w, He, z0, { floors: [], bays: 1, pane: 0, gap: [0, 0] });
  }
  if (w >= 8) p.board(front.side, x0 + 0.6, x1 - 0.6, He - 0.95 + rise * 0.1, He - 0.2 + rise * 0.1, z1 + 0.07, paintedUV(rng.int(0, PAINTED.length - 1)), tags.none);
  // Floodlight over the door.
  const seed = rng.next();
  const fl = front.at(rc, rh + 0.75, 0.55);
  if (c.fine) beam(g, front.at(rc, rh + 0.55, 0), fl, 0.05, IRON);
  p.lit(fl[0] - 0.22, fl[1] - 0.1, fl[2] - 0.14, fl[0] + 0.22, fl[1], fl[2] + 0.14, 0xd8e8ff, tags.lamp(seed));
  p.emit(fl[0], fl[1], fl[2], { color: 0xc8dcff, tag: tags.lamp(seed), pool: 6, power: 0.55, halo: 1.6, cone: c.fine });
  return He + rise + 0.4;
}

/** The far city: a plain block with its windows (lit at night), a parapet, sometimes a tank. */
function liteBlock(c: Ctx): number {
  const { p, rng, w, d } = c;
  const g = p.solid;
  const loftish = c.type !== 'tenement';
  const H = c.type === 'shed' ? 6 : loftish ? c.floors * LOFT_STOREY : tenementHeight(c.floors);
  const x0 = -w / 2;
  const x1 = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  g.surf(c.type === 'shed' ? SURF.corrugated : c.skin).box(x0, 0, z0, x1, H, z1, c.type === 'shed' ? darken(rng.pick(SHED_COLORS), 0.9) : c.wall);
  g.surf(SURF.plain);
  const faces = [new Face('+z', z1), new Face('-z', z0), new Face('+x', x1), new Face('-x', x0)];
  const storey = loftish ? LOFT_STOREY : STOREY;
  const first = c.type === 'shed' ? 1 : loftish ? 0 : 1;
  const floors = c.type === 'shed' ? 1 : c.floors;
  for (const f of faces) {
    const len = f.side === '+z' || f.side === '-z' ? w : d;
    const nb = Math.max(1, Math.round(len / (loftish ? 2.6 : 1.9)));
    const bw = len / nb;
    const lo = f.side === '+z' || f.side === '-z' ? x0 : z0;
    for (let fl = first; fl < floors; fl++) {
      const y = loftish ? fl * storey + 0.8 : GROUND + (fl - 1) * STOREY + 0.8;
      for (let i = 0; i < nb; i++) {
        const cx = lo + bw * (i + 0.5);
        const hw = loftish ? bw * 0.32 : Math.min(0.5, bw * 0.28);
        const uv = loftish ? factoryUV(rng.pick([0, 1, 2])) : homeUV(WIN.home(c.frame, rng.int(0, 7)));
        p.pane(f.side, cx - hw, cx + hw, y, y + (loftish ? 2.2 : 1.7), f.plane + f.sign * 0.015, uv, tags.window(rng.next(), c.busy * (loftish ? 0.6 : 1)));
      }
    }
    // Shops along the front of a far street still glow.
    if (f.side === '+z' && c.type === 'tenement' && rng.chance(c.shops * 0.8)) {
      const s = rng.pick(SHOPS);
      p.pane(f.side, x0 + 0.4, x1 - 0.4, 0.5, 2.6, z1 + 0.015, shopUV(s.interior), tags.shop(rng.next(), s.open, s.close));
    }
  }
  if (c.type !== 'shed') {
    const t = 0.2;
    g.surf(c.skin);
    g.box(x0, H, z0, x1, H + 0.6, z0 + t, c.wall);
    g.box(x0, H, z1 - t, x1, H + 0.6, z1, c.wall);
    g.box(x0, H, z0, x0 + t, H + 0.6, z1, c.wall);
    g.box(x1 - t, H, z0, x1, H + 0.6, z1, c.wall);
    g.surf(SURF.tar).box(x0 + t, H, z0 + t, x1 - t, H + 0.03, z1 - t, TAR);
    g.surf(SURF.plain);
    if (rng.chance(0.25) && w > 4 && d > 4 && H + 5 < c.maxH) {
      const tx = x0 + w * rng.range(0.3, 0.7);
      const tz = z0 + d * 0.5;
      for (const [dx, dz] of [
        [-0.6, -0.6],
        [0.6, -0.6],
        [-0.6, 0.6],
        [0.6, 0.6],
      ])
        g.box(tx + dx - 0.06, H, tz + dz - 0.06, tx + dx + 0.06, H + 1.9, tz + dz + 0.06, STEEL);
      g.surf(SURF.wood).prism(tx, tz, H + 1.9, H + 4, 0.95, 8, WOOD, 0, Math.PI * 2, false);
      g.surf(SURF.plain);
      g.cone(tx, tz, H + 4, 0.8, 1.05, 8, 0x3a2e26);
      return H + 4.8;
    }
  }
  return H + 0.6;
}

/** Faded freight, ice and textile ads on otherwise blind party walls. */
interface Mural {
  side: number;
  /** How low it reaches. */
  foot: number;
}

function tradeMural(c: Ctx, top: number): Mural | undefined {
  const w = Math.min(c.d - 0.64, (top - 1.3) * 0.86, 6.4);
  if (w < 2.4) return undefined;
  const side = c.rng.chance(0.5) ? 1 : -1;
  const which = c.district === 'mill' ? 2 : c.district === 'docks' ? 0 : c.rng.int(0, 2);
  c.p.board(side === 1 ? '+x' : '-x', -w / 2, w / 2, top - 0.68 - w * 1.15, top - 0.68, side * (c.w / 2 + 0.035), muralUV(which), tags.none);
  return { side, foot: top - 0.68 - w * 1.15 };
}

/** The foot of both side walls, up to any mural, is bare (`out` past the ribs of a tin one). */
function bareSides(c: Ctx, mural?: Mural, out = 0.005, brick = true) {
  if (!c.fine) return;
  for (const side of [1, -1]) {
    const top = Math.min(2.9, mural?.side === side ? mural.foot - 0.15 : Infinity);
    if (top > 1.9) c.p.bare('side', side === 1 ? '+x' : '-x', -c.d / 2 + 0.35, c.d / 2 - 0.35, 0.5, top, side * (c.w / 2 + out), brick);
  }
}

/** Three commercial silhouettes. Fluted piers tie the office bays together vertically,
 * the hotel carries a suspended blade, and the low arcades have wraparound speed lines. */
function commercialBlock(c: Ctx) {
  const { w, d, p, floors, rng, commercial } = c;
  const hotel = commercial === 'hotel';
  const tower = commercial === 'tower';
  const x = w / 2, z = d / 2, h = tenementHeight(floors);
  const g = p.solid;
  const front = new Face('+z', z);
  const limestone = rng.pick([0xada189, 0x9c927f, 0x877f71]);
  const metal = rng.pick([0x395751, 0x374342, 0x4a3933]);
  const bronze = 0xad8655;
  const seed = rng.next();
  const light = tags.neon(seed, 18.25 + seed * 0.5, hotel ? 6 : 2);
  const enamel = hotel ? 0xff5933 : tower ? 0xffc471 : 0x61cdc4;
  g.surf(SURF.stone).box(-x, 0, -z, x, GROUND, z, limestone);
  g.surf(hotel ? SURF.brick : SURF.stone).box(-x, GROUND, -z, x, h, z, hotel ? c.wall : darken(limestone, 0.73));
  g.surf(SURF.plain);
  const shop = hotel ? SHOPS.find(s => s.id === 'hotel')! : rng.pick(SHOPS.filter(s => ['diner', 'bar', 'cafe', 'pharmacy', 'billiards'].includes(s.id)));
  shopfront(c, front, -x, x, GROUND, shop);
  const faces = [front, new Face('-z', -z), new Face('-x', -x), new Face('+x', x)];
  // Nothing but stone at street level round the sides and the back.
  for (const f of faces.slice(1)) p.bare('yard', f.side, -(f.side === '-z' ? x : z) + 0.12, (f.side === '-z' ? x : z) - 0.12, 0.25, 2.95, f.plane + f.sign * 0.005);
  for (const f of faces) {
    const span = f.side.endsWith('z') ? w : d;
    const bays = Math.max(2, Math.floor(span / 1.66));
    const width = span / bays;
    const end = span / 2;
    f.box(g, -end, end, GROUND - 0.08, GROUND + 0.27, 0, 0.16, metal);
    f.box(g, -end, end, h - 0.16, h + 0.08, 0, 0.16, limestone);
    if (commercial === 'arcade') {
      for (const y of [GROUND + 0.08, h - 0.21]) {
        f.box(g, -end, end, y, y + 0.055, 0.16, 0.2, bronze);
        const a = f.at(-end, y + 0.08, 0.16), b = f.at(end, y + 0.13, 0.2);
        p.lit(...a, ...b, enamel, light);
      }
    }
    for (let k = 0; k < bays; k++) {
      const mid = (k + 0.5) * width - end;
      const hw = width * 0.31;
      if (tower || f === front) {
        const top = h + (tower ? 0.7 : 0.2);
        const pier = mid - width / 2 + 0.12;
        f.box(g, pier - 0.105, pier + 0.105, GROUND + 0.28, top, 0, 0.14, limestone);
        if (tower) f.box(g, pier - 0.038, pier + 0.038, h - 1.6, top, 0.14, 0.18, bronze);
      }
      for (let i = 1; i < floors; i++) {
        const y = GROUND + (i - 1) * STOREY;
        const uv = hotel ? homeUV(WIN.home(0, rng.int(0, 7))) : officeUV(rng.int(0, 3));
        const tag = tags.window(rng.next(), hotel ? 1.08 : 0.68);
        p.pane(f.side, mid - hw, mid + hw, y + 0.56, y + 2.62, f.plane + f.sign * 0.025, uv, tag);
        f.box(g, mid - hw - 0.05, mid + hw + 0.05, y + 0.4, y + 0.56, 0, 0.12, metal);
      }
    }
  }
  if (hotel) {
    bladeSign(c, front, x - 0.26, 3.83, Math.min(10, h - 0.2), seed > 0.6 ? 1 : 0, seed, [18.25, 6]);
    if (floors > 2) fireEscape(c, faces[1], -x + 0.3, Math.min(x - 0.3, -x + 3.5), Array.from({ length: floors - 1 }, (_, i) => GROUND + i * STOREY));
  }
  const levels = Array.from({ length: floors - 1 }, (_, i) => GROUND + i * STOREY), bays = Math.max(2, Math.floor(w / 1.66));
  p.facade('+z', w, h, z, { floors: levels, bays, pane: (w / bays) * 0.62, gap: [2.62, 3.4], shop: true, taken: hotel ? [[x - 0.8, x]] : [] });
  p.facade('-z', w, h, -z, { floors: levels, bays, pane: (w / bays) * 0.62, gap: [2.62, 3.4], taken: hotel && floors > 2 ? [[-x + 0.2, Math.min(x - 0.2, -x + 3.6)]] : [] });
  roofEdge(c, -x, -z, x, z, h, 0.52);
  if (!tower || h + 3.6 > c.maxH) {
    roofClutter(c, -x + 0.25, -z + 0.25, x - 0.25, z - 0.25, h + 0.04, c.maxH - h - 0.2, false);
    return h + 0.72;
  }
  // Stepped setbacks with copper roof and corner fins, kept under the visibility cap.
  for (let tier = 0; tier < 3; tier++) {
    const a = x * (0.78 - tier * 0.2), b = z * (0.78 - tier * 0.2);
    const y = h + tier * 1.15;
    g.surf(SURF.stone).box(-a, y, -b, a, y + 1.12, b, limestone);
    g.surf(SURF.plain).box(-a - 0.06, y + 1.08, -b - 0.06, a + 0.06, y + 1.17, b + 0.06, metal);
    for (const side of [-1, 1]) {
      const edge = side * (b + 0.02);
      p.lit(-a + 0.1, y + 0.67, edge - 0.025, a - 0.1, y + 0.83, edge + 0.025, enamel, light);
    }
  }
  return h + 3.47;
}
