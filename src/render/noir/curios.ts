import * as THREE from 'three';
import type { Rng } from '../../sim/rng';
import type { Geo, V3 } from '../kit/geo';
import { GROUND, IRON, STOREY, cornice, homeWindow, roofClutter, roofEdge, type Ctx, type NoirSpec } from './buildings';
import type { CurioSign } from './curioSigns';
import { tags, type LightTag } from './light';
import { Face, NoirParts, beam, para } from './parts';
import { INTERIOR, NEON } from './shops';
import { SURF } from './surface';
import { DOOR, WIN, curioUV, doorUV, factoryUV, homeUV, officeUV, shopUV } from './textures';

/**
 * Rustport's one-offs: the buildings that aren't another tenement, loft or shed. A railcar diner,
 * a picture house, a seamen's mission, a firehouse, a filling station, a bank, a wireless station,
 * a steel frame going up, a gasholder, a smokehouse, a condemned walk-up and a vacant lot. Each is
 * written with the noir kit's own materials, colours and light tags, so it sits in the same street
 * and wakes up at dusk with everything else. Where they stand is decided in curioSites.ts.
 *
 * Local space as in buildings.ts: ground at y = 0, the street in front (+z). A building keeps
 * inside its plot, bar the sort of sign or canopy that would hang over the pavement.
 */

export type Curio =
  | 'diner' | 'cinema' | 'mission' | 'firehouse' | 'gas' | 'bank'
  | 'radio' | 'frame' | 'gasholder' | 'smokehouse' | 'condemned' | 'vacant';

export interface CurioSpec {
  kind: Curio;
  w: number;
  d: number;
  /** Tallest it may get (keeps venue lots in view). */
  maxH: number;
  district: string;
  /** Far from where you play: the silhouette without the small parts. */
  lite: boolean;
}

interface Site extends CurioSpec {
  p: NoirParts;
  g: Geo;
  rng: Rng;
  /** Half the plot's width and depth. */
  x: number;
  z: number;
  seed: number;
}

const STEEL = 0x3a3e44;
const CHROME = 0x9aa2a6;
const STONE = 0xa1967f;
const CONCRETE = 0x6a6a6e;
const TAR = 0x26262c;
const TIMBER = 0x5a4030;
const CHAR = 0x1b1817;
const RED_LEAD = 0x7a3626;

const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

/** Dusk to the small hours, the same for every sign on a building. */
const evening = (seed: number, until: number) => tags.neon(seed, 18.2 + seed * 0.5, until);

const context = (s: Site, look: Partial<NoirSpec> & { wall: number }): Ctx => ({
  type: 'tenement', floors: 2, w: s.w, d: s.d, maxH: s.maxH, lite: s.lite, district: s.district,
  frame: 0, busy: 0.9, shops: 0, stoop: false, trim: 0x8f8a80, skin: SURF.brick,
  ...look,
  p: s.p, rng: s.rng, fine: !s.lite, lintel: look.trim ?? 0x8f8a80,
});

// ------------------------------------------------------------------------------- shapes

const sign = (p: NoirParts, f: Face, key: CurioSign, s0: number, s1: number, y0: number, y1: number, out: number, tag: LightTag) =>
  p.board(f.side, s0, s1, y0, y1, f.plane + f.sign * out, curioUV(key), tag);

/** A sign panel standing across the roof, read from both sides. */
function panel(p: NoirParts, key: CurioSign, x0: number, x1: number, y0: number, y1: number, z: number, tag: LightTag) {
  p.solid.box(x0, y0, z - 0.07, x1, y1, z + 0.07, 0x17171d, true);
  for (const side of ['+z', '-z'] as const) sign(p, new Face(side, z), key, x0 + 0.04, x1 - 0.04, y0 + 0.04, y1 - 0.04, 0.085, tag);
}

/** A stone or brick arch on a front face: a band `t` wide round a half-ellipse. */
function arch(g: Geo, f: Face, cx: number, y: number, rx: number, ry: number, t: number, out: number, color: number, n = 8) {
  const at = (a: number, k: number, o: number) => f.at(cx + Math.cos(a) * (rx + k), y + Math.sin(a) * (ry + k), o);
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (1 - i / n), b = Math.PI * (1 - (i + 1) / n);
    g.quad(at(a, 0, out), at(b, 0, out), at(b, t, out), at(a, t, out), color);
    g.quad(at(a, t, out), at(b, t, out), at(b, t, 0), at(a, t, 0), color);
    g.quad(at(a, 0, 0), at(b, 0, 0), at(b, 0, out), at(a, 0, out), color);
  }
}

/** The glass under an arch, cut from a factory sash. */
function fanlight(p: NoirParts, f: Face, cx: number, y: number, rx: number, ry: number, out: number, tag: LightTag, n = 8) {
  const [u0, v0, u1, v1] = factoryUV(0);
  const uv = (a: number): [number, number] => [(u0 + u1) / 2 + (Math.cos(a) * (u1 - u0)) / 2, v0 + Math.sin(a) * (v1 - v0)];
  const at = (a: number) => f.at(cx + Math.cos(a) * rx, y + Math.sin(a) * ry, out);
  p.win.light(tag);
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * i) / n, b = (Math.PI * (i + 1)) / n;
    p.win.tri(f.at(cx, y, out), at(a), at(b), 0xffffff, [(u0 + u1) / 2, v0], uv(a), uv(b));
  }
}

/** A gable roof with its ends on ±z: both wall triangles and two overhanging slopes. */
function gable(g: Geo, x0: number, x1: number, z0: number, z1: number, eave: number, rise: number, wallSurf: number, wall: number, roofSurf: number, roof: number, over = 0.25) {
  const m = (x0 + x1) / 2, run = m - x0 + over, fall = (rise * run) / (m - x0);
  g.surf(wallSurf).tri([x0, eave, z1], [x1, eave, z1], [m, eave + rise, z1], wall);
  g.tri([x1, eave, z0], [x0, eave, z0], [m, eave + rise, z0], wall);
  g.surf(roofSurf);
  const ridge: V3 = [m, eave + rise, z0 - over], back: V3 = [0, 0, z1 - z0 + over * 2];
  para(g, ridge, [-run, -fall, 0], [0, 0.1, 0], back, roof);
  para(g, ridge, [run, -fall, 0], [0, 0.1, 0], back, roof);
  g.surf(SURF.plain);
}

/** A latticed mast or hoist between two levels, tapering from half-width r0 to r1. */
function lattice(g: Geo, cx: number, cz: number, y0: number, y1: number, r0: number, r1: number, panels: number, t: number, color: number) {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const at = (i: number, k: number): V3 => {
    const r = r0 + (r1 - r0) * k, [dx, dz] = corners[i & 3];
    return [cx + dx * r, y0 + (y1 - y0) * k, cz + dz * r];
  };
  for (let i = 0; i < 4; i++) {
    beam(g, at(i, 0), at(i, 1), t, color);
    for (let k = 0; k < panels; k++) {
      const a = k / panels, b = (k + 1) / panels;
      beam(g, at(i + (k & 1), a), at(i + 1 - (k & 1), b), t * 0.62, color);
      beam(g, at(i, b), at(i + 1, b), t * 0.62, color);
    }
  }
}

/** A lamp on a short bracket, with its light on the ground. */
function wallLamp(s: Site, f: Face, at: number, y: number, color = 0xffc070, pool = 3, power = 0.45) {
  const { p, g } = s, tag = tags.lamp(s.rng.next());
  const [lx, ly, lz] = f.at(at, y, 0.26);
  f.box(g, at - 0.03, at + 0.03, y + 0.16, y + 0.21, 0, 0.28, IRON);
  p.lit(lx - 0.1, ly - 0.15, lz - 0.1, lx + 0.1, ly + 0.15, lz + 0.1, color, tag);
  p.emit(lx, 0.3, lz, { color, tag, pool, power, halo: 0.7 });
}

/** The plot's own ground: a thin slab over the block. */
const ground = (s: Site, surf: number, color: number) => {
  s.g.surf(surf).box(-s.x, 0, -s.z, s.x, 0.04, s.z, color);
  s.g.surf(SURF.plain);
};

/** Chain-link between two points on the ground, on steel posts. */
function wire(s: Site, x0: number, z0: number, x1: number, z1: number, h = 1.9) {
  const { p, g } = s, len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2));
  p.fence.quad([x0, 0.05, z0], [x1, 0.05, z1], [x1, h, z1], [x0, h, z0], 0xffffff, [0, 0, len * 1.6, h * 1.6]);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n;
    g.box(x - 0.035, 0, z - 0.035, x + 0.035, h + 0.08, z + 0.035, STEEL);
  }
  beam(g, [x0, h, z0], [x1, h, z1], 0.05, STEEL);
}

/** An oil drum with a fire in it: somebody is always up. */
function fireBarrel(s: Site, x: number, z: number) {
  const { p, g } = s, tag = tags.lamp(s.seed);
  g.prism(x, z, 0.04, 0.86, 0.3, 10, 0x55372a);
  for (const y of [0.3, 0.6]) g.prism(x, z, y, y + 0.05, 0.325, 10, 0x3a261e, 0, Math.PI * 2, false);
  p.glow.light(tag).prism(x, z, 0.8, 0.9, 0.25, 8, 0xff7a24);
  p.glow.cone(x - 0.05, z, 0.88, 0.5, 0.17, 5, 0xffa63c);
  p.glow.cone(x + 0.09, z + 0.06, 0.88, 0.32, 0.12, 5, 0xffd070);
  p.emit(x, 0.6, z, { color: 0xff8a3a, tag, pool: 4.2, power: 0.85, halo: 1.4 });
}

/** A board fence, the first place anyone pastes a bill (billPosting.ts). */
function hoarding(s: Site, f: Face, s0: number, s1: number, h: number, color: number) {
  const { p, g, rng } = s;
  g.surf(SURF.wood);
  for (let a = s0; a < s1 - 0.02; a += 0.62) f.box(g, a, Math.min(s1, a + 0.59), 0.03, h + rng.range(-0.05, 0.05), -0.07, 0, shade(color, rng.range(0.82, 1.08)));
  g.surf(SURF.plain);
  if (s1 > s0) f.box(g, s0, s1, h * 0.86, h * 0.86 + 0.1, 0, 0.04, shade(color, 0.7));
  if (s1 - s0 > 1) p.bare('boards', f.side, s0 + 0.1, s1 - 0.1, 0.35, h * 0.86, f.plane);
}

// ------------------------------------------------------------------------------- buildings

/** A railcar diner up on a brick plinth: ribbed steel, a band of windows, neon down both sides. */
function diner(s: Site): number {
  const { p, g, rng, x, z, seed } = s;
  ground(s, SURF.setts, 0x4a4a50);
  const enamel = rng.pick([0x7a2420, 0x24504c, 0x2c3c58]);
  const r = Math.min(1.62, z - 0.75), len = Math.min(x - 0.25, 5.6) - r;
  const cz = z - 0.95 - r, open = tags.shop(seed, 0, 23.99), neon = evening(seed, 6);
  // The same section all round: two straight sides and two half-round ends.
  const ends = [[1, -Math.PI / 2, Math.PI / 2], [-1, Math.PI / 2, Math.PI * 1.5]];
  const ring = (y0: number, y1: number, k: number, color: number, top = false) => {
    g.box(-len, y0, cz - k, len, y1, cz + k, color);
    for (const [e, a0, a1] of ends) g.prism(e * len, cz, y0, y1, k, 9, color, a0, a1, top);
  };
  const tube = (y: number, color: number) => {
    for (const f of [new Face('+z', cz + r), new Face('-z', cz - r)]) p.lit(...f.at(-len, y, 0.05), ...f.at(len, y + 0.06, 0.1), color, neon);
    for (const [e, a0, a1] of ends) p.glow.light(neon).prism(e * len, cz, y, y + 0.06, r + 0.09, 9, color, a0, a1, false);
  };
  g.surf(SURF.brick);
  ring(0.04, 0.55, r - 0.16, 0x5a3a2e);
  g.surf(SURF.plain);
  ring(0.55, 1.42, r, CHROME);
  for (const y of [0.72, 0.9, 1.08, 1.26]) ring(y, y + 0.05, r + 0.03, 0x6d767c);
  ring(1.42, 2.46, r - 0.05, 0x2a2e33);
  ring(2.46, 2.92, r + 0.02, enamel);
  ring(2.92, 3.0, r + 0.14, CHROME, true);
  ring(3.0, 3.2, r - 0.22, 0x5c6064, true);
  ring(3.2, 3.36, r - 0.62, 0x4c5054, true);
  tube(2.5, NEON.teal);
  tube(2.8, NEON.red);
  // Windows along both sides and round the ends.
  const bays = Math.max(3, Math.round((len * 2) / 1.35)), bw = (len * 2) / bays, door = bays >> 1;
  const [u0, v0, u1, v1] = shopUV(INTERIOR.diner), sill = v0 + (v1 - v0) * 0.25;
  for (let i = 0; i < bays; i++) {
    const a = -len + bw * i, u = u0 + ((u1 - u0) * (i % 3)) / 3;
    for (const f of [new Face('+z', cz + r), new Face('-z', cz - r)]) {
      if (f.side === '+z' && i === door) continue;
      p.pane(f.side, a + 0.09, a + bw - 0.09, 1.5, 2.38, f.plane - f.sign * 0.03, [u, sill, u + (u1 - u0) / 3, v1], open);
      f.box(g, a - 0.06, a + 0.06, 1.42, 2.46, -0.05, 0.02, CHROME);
    }
  }
  for (const e of [-1, 1]) for (let i = 1; i < 8; i++) {
    const at = (k: number, y: number): V3 => {
      const a = -Math.PI / 2 + (Math.PI * k) / 9;
      return [e * (len + Math.cos(a) * (r - 0.03)), y, cz + Math.sin(a) * (r - 0.03)];
    };
    const a = e > 0 ? i + 1 : i, b = e > 0 ? i : i + 1;
    p.win.light(open).quad(at(a, 1.5), at(b, 1.5), at(b, 2.38), at(a, 2.38), 0xffffff, [u0, sill, u0 + (u1 - u0) / 3, v1]);
  }
  // The vestibule and its steps.
  const dx = -len + bw * (door + 0.5), porch = cz + r + 0.5;
  g.box(dx - 0.72, 0.04, cz + r - 0.1, dx + 0.72, 2.78, porch, enamel);
  g.box(dx - 0.82, 2.78, cz + r - 0.2, dx + 0.82, 2.9, porch + 0.12, CHROME);
  p.pane('+z', dx - 0.47, dx + 0.47, 0.45, 2.6, porch + 0.015, doorUV(DOOR.shop), open);
  g.surf(SURF.concrete).box(dx - 0.75, 0, porch, dx + 0.75, 0.4, porch + 0.22, CONCRETE);
  g.box(dx - 0.75, 0, porch + 0.22, dx + 0.75, 0.2, porch + 0.44, CONCRETE);
  g.surf(SURF.plain);
  // The name in lights on the roof.
  const sw = Math.min(4.7, len * 1.7), sy = 3.72;
  for (const k of [-0.36, 0.36]) beam(g, [k * sw, 3.1, cz], [k * sw, sy + 0.3, cz], 0.08, IRON);
  panel(p, 'diner', -sw / 2, sw / 2, sy, sy + sw / 4, cz, neon);
  // The kitchen out at the back, under a tin vent.
  if (cz - r > -z + 1.1) {
    g.surf(SURF.brick).box(-len * 0.55, 0, -z + 0.12, len * 0.75, 2.5, cz - r + 0.06, 0x5e3a2c);
    g.surf(SURF.tar).box(-len * 0.55 - 0.08, 2.5, -z + 0.04, len * 0.75 + 0.08, 2.62, cz - r, TAR);
    g.surf(SURF.plain).prism(len * 0.35, -z + 0.6, 2.6, 4.3, 0.17, 8, CHROME);
    g.cone(len * 0.35, -z + 0.6, 4.36, 0.2, 0.3, 8, CHROME);
    p.pane('-z', len * 0.2, len * 0.2 + 0.9, 0.05, 2.1, -z + 0.105, doorUV(DOOR.steel), tags.none);
  }
  p.emit(0, 0.4, z + 0.3, { color: 0xffc98a, tag: open, pool: 4.6, power: 0.5, halo: 1 });
  p.emit(-len * 0.7, 0.4, z, { color: NEON.red, tag: neon, pool: 4.4, power: 0.55, halo: 1.6 });
  p.emit(len * 0.7, 0.4, z, { color: NEON.teal, tag: neon, pool: 4.4, power: 0.45, halo: 1.6 });
  return sy + sw / 4;
}

/** The picture house: a blind brick hall behind a stepped plaster front, with a bulb-lit marquee. */
function cinema(s: Site): number {
  const { p, g, rng, x, z, seed } = s;
  const c = context(s, { wall: rng.pick([0x5e3a2c, 0x6e3428]), trim: 0x9a8f78 });
  const H = Math.min(s.maxH - 2.4, 8.6), fz = z - 0.75, plaster = rng.pick([0xb4a47f, 0x8f9a8c]), accent = rng.pick([0x7a2d24, 0x2d5551]);
  const night = evening(seed, 1), doors = tags.shop(seed, 14, 0.5);
  g.surf(SURF.brick).box(-x, 0, -z, x, H, fz - 0.3, c.wall);
  roofEdge(c, -x, -z, x, fz - 0.3, H, 0.5);
  roofClutter(c, -x + 0.3, -z + 0.3, x - 0.3, fz - 1.3, H + 0.04, Math.min(2.4, s.maxH - H), false);
  // Buttresses and fire doors down the blind sides.
  for (const f of [new Face('+x', x), new Face('-x', -x)]) {
    g.surf(SURF.brick);
    for (let a = -z + 0.2; a < fz - 1; a += 2.1) f.box(g, a, a + 0.42, 0, H - 0.6, 0, 0.1, shade(c.wall, 0.85));
    g.surf(SURF.plain);
    p.pane(f.side, -z + 0.9, -z + 1.9, 0.05, 2.2, f.plane + f.sign * 0.015, doorUV(DOOR.steel), tags.none);
    for (let a = -z + 2.75; a + 1.6 < fz - 0.3; a += 2.1) p.bare('yard', f.side, a, a + 1.6, 0.3, 2.8, f.plane + f.sign * 0.005, true);
  }
  p.bare('yard', '-z', -x + 0.12, x - 0.12, 0.3, 2.9, -z - 0.005, true);
  // The front steps up to a central fin.
  g.surf(SURF.concrete).box(-x, 0, fz - 0.3, x, H + 0.2, fz, plaster);
  g.box(-x * 0.62, H + 0.2, fz - 0.45, x * 0.62, H + 0.85, fz, plaster);
  g.box(-x * 0.34, H + 0.85, fz - 0.6, x * 0.34, H + 1.5, fz, plaster);
  g.surf(SURF.plain);
  const front = new Face('+z', fz);
  for (const k of [-0.86, -0.72, -0.48, -0.34, 0.34, 0.48, 0.72, 0.86]) {
    const inner = Math.abs(k) < 0.6, top = H + (inner ? 0.85 : 0.2);
    front.box(g, k * x - 0.09, k * x + 0.09, 4.7, top + 0.12, 0, 0.16, inner ? accent : shade(plaster, 0.78));
  }
  for (const [hw, y] of [[x, H + 0.2], [x * 0.62, H + 0.85], [x * 0.34, H + 1.5]]) front.box(g, -hw, hw, y - 0.12, y + 0.06, -0.3, 0.2, accent);
  for (const e of [-1, 1]) p.lit(...front.at(e * x * 0.2 - 0.05, 5, 0.06), ...front.at(e * x * 0.2 + 0.05, H + 1.1, 0.12), NEON.teal, night);
  // Tiled entrance: lit doors, the ticket booth in the middle, bills in cases either side.
  front.box(g, -x, x, 0, 3.5, 0, 0.06, accent);
  const dw = Math.min(1.5, x * 0.3);
  for (const e of [-1, 1]) {
    p.pane('+z', e * x * 0.36 - dw / 2, e * x * 0.36 + dw / 2, 0.05, 2.75, fz + 0.075, doorUV(DOOR.double), doors);
    front.box(g, e * x * 0.36 - dw / 2 - 0.1, e * x * 0.36 + dw / 2 + 0.1, 2.75, 2.9, 0.06, 0.14, 0xad8655);
    const px = e * (x - 0.62);
    front.box(g, px - 0.5, px + 0.5, 0.75, 2.4, 0.05, 0.12, 0xad8655);
    sign(p, front, e > 0 ? 'posterB' : 'posterC', px - 0.44, px + 0.44, 0.85, 2.3, 0.135, doors);
  }
  const booth = fz + 0.15;
  g.prism(0, booth, 0, 1.05, 0.62, 8, 0x3a2420);
  p.glow.light(doors).prism(0, booth, 1.05, 2.1, 0.55, 8, 0xe8b468, 0, Math.PI * 2, false);
  for (let i = 0; i < 8; i++) g.prism(Math.cos((i * Math.PI) / 4) * 0.57, booth + Math.sin((i * Math.PI) / 4) * 0.57, 1.05, 2.1, 0.035, 4, 0xad8655);
  g.prism(0, booth, 2.1, 2.3, 0.68, 8, 0x3a2420);
  // The marquee.
  const mx = Math.min(x - 0.35, 3.9), my = 3.45, mh = Math.min(1.1, mx / 2.2), mz = z + 0.7;
  g.box(-mx, my, fz, mx, my + mh + 0.3, mz, 0x2a2024, true);
  front.box(g, -mx - 0.07, mx + 0.07, my + mh + 0.3, my + mh + 0.42, 0, mz - fz + 0.07, accent);
  sign(p, new Face('+z', mz), rng.chance(0.5) ? 'marqueeA' : 'marqueeB', -mx + 0.16, mx - 0.16, my + 0.15, my + 0.15 + mh, 0.02, night);
  for (const side of [new Face('+x', mx), new Face('-x', -mx)]) {
    side.box(g, fz + 0.12, mz - 0.12, my + 0.15, my + 0.15 + mh, 0, 0.02, 0xb9ab84);
    for (const y of [0.3, 0.6]) side.box(g, fz + 0.3, mz - 0.3, my + 0.15 + mh * y, my + 0.23 + mh * y, 0.02, 0.03, 0x4a2a22);
  }
  for (const y of [my + 0.07, my + mh + 0.23]) {
    let n = 0;
    const bulb = (bx: number, bz: number) => p.lit(bx - 0.045, y - 0.045, bz - 0.045, bx + 0.045, y + 0.045, bz + 0.045, 0xffd890, tags.chase(n++));
    for (let a = -mx + 0.1; a <= mx; a += 0.3) bulb(a, mz + 0.04);
    for (const e of [-1, 1]) for (let a = mz - 0.2; a > fz + 0.1; a -= 0.3) bulb(e * (mx + 0.04), a);
  }
  // Rows of bulbs under the canopy light the doors.
  for (let a = -mx + 0.5; a < mx - 0.3; a += 0.8) for (const b of [0.4, 1.0]) p.lit(a - 0.09, my - 0.05, fz + b - 0.09, a + 0.09, my + 0.01, fz + b + 0.09, 0xffe2a8, night);
  // The name down a blade over it.
  const by = my + mh + 0.62, bh = Math.min(3.9, H + 1.9 - by), bw = bh / 3, b0 = fz + 0.12, b1 = b0 + bw;
  g.box(-0.09, by, b0, 0.09, by + bh, b1, 0x181419, true);
  for (const e of [-1, 1]) {
    p.board(e > 0 ? '+x' : '-x', b0, b1, by, by + bh, e * 0.105, curioUV('pelican'), night);
    for (let k = 0, y = by + 0.1; y < by + bh; y += 0.26, k++) p.lit(e * 0.1 - 0.03, y, b1 - 0.02, e * 0.1 + 0.03, y + 0.07, b1 + 0.05, 0xffd890, tags.chase(k));
  }
  p.emit(0, 0.4, z + 0.5, { color: 0xffd08a, tag: night, pool: 6, power: 0.55, halo: 2 });
  p.emit(0, by, mz, { color: NEON.red, tag: night, pool: 5, power: 0.4, halo: 2.4 });
  return Math.max(by + bh, H + 1.6);
}

/** The seamen's mission: a small brick chapel, its bell tower carrying a neon cross for the docks. */
function mission(s: Site): number {
  const { p, g, rng, z, seed } = s;
  const x = Math.min(s.x, 3.1), brick = rng.pick([0x4e3a32, 0x5a3d30, 0x4a4440]), slate = 0x2f3640;
  ground(s, SURF.paving, 0x77736c);
  const eave = 4.4, rise = x * 1.02, fz = z - 1.05, lamp = tags.lamp(seed);
  g.surf(SURF.brick).box(-x + 0.2, 0, -z + 0.15, x - 0.2, eave, fz, brick);
  gable(g, -x + 0.2, x - 0.2, -z + 0.15, fz, eave, rise, SURF.brick, brick, SURF.slate, slate, 0.2);
  g.surf(SURF.stone).box(-x + 0.12, 0, -z + 0.07, x - 0.12, 0.5, fz + 0.08, 0x6a655c);
  // Lancets between stone buttresses, lit from inside.
  const front = new Face('+z', fz);
  for (const f of [new Face('+x', x - 0.2), new Face('-x', -x + 0.2)]) {
    const n = Math.max(2, Math.floor((fz + z) / 1.7)), step = (fz + z - 0.3) / n;
    for (let i = 0; i <= n; i++) {
      const a = -z + 0.25 + step * i;
      g.surf(SURF.stone);
      f.box(g, a - 0.14, a + 0.14, 0.4, 3.5, 0, 0.3, STONE);
      f.box(g, a - 0.11, a + 0.11, 3.5, 3.9, 0, 0.16, STONE);
      g.surf(SURF.plain);
      if (i < n) sign(p, f, 'glass', a + step / 2 - 0.38, a + step / 2 + 0.38, 1.35, 3.6, 0.02, lamp);
    }
  }
  sign(p, new Face('-z', -z + 0.15), 'rose', -0.8, 0.8, 3.3, 4.9, 0.02, lamp);
  // The tower stands in the middle of the front.
  const t = Math.min(1.12, x * 0.42), tz = fz + 0.35 - t;
  const spire = Math.min(3.4, s.maxH * 0.28), th = Math.min(9.4, s.maxH - spire - 1.35);
  g.surf(SURF.brick).box(-t, 0, tz - t, t, th, tz + t, brick);
  g.surf(SURF.stone);
  for (const y of [4.55, th - 2.2]) g.box(-t - 0.08, y, tz - t - 0.08, t + 0.08, y + 0.18, tz + t + 0.08, STONE);
  g.box(-t - 0.16, th, tz - t - 0.16, t + 0.16, th + 0.24, tz + t + 0.16, STONE);
  g.surf(SURF.slate).cone(0, tz, th + 0.24, spire, (t + 0.06) * Math.SQRT2, 4, slate, Math.PI / 4);
  g.surf(SURF.plain);
  const face = new Face('+z', tz + t);
  for (const f of [face, new Face('-z', tz - t), new Face('+x', t), new Face('-x', -t)]) {
    // Louvred belfry openings.
    const m = f.side.endsWith('x') ? tz : 0;
    f.box(g, m - 0.44, m + 0.44, th - 1.9, th - 0.45, 0, 0.03, 0x15161a);
    for (let y = th - 1.8; y < th - 0.5; y += 0.24) f.box(g, m - 0.44, m + 0.44, y, y + 0.06, 0.02, 0.12, 0x55514a);
  }
  if (th > 8.6) sign(p, face, 'rose', -0.6, 0.6, 5.0, 6.2, 0.03, lamp);
  // Door, steps, board and the neon welcome.
  g.surf(SURF.stone);
  for (let i = 0; i < 3; i++) g.box(-1.2 + i * 0.12, 0, face.plane, 1.2 - i * 0.12, 0.17 * (i + 1), face.plane + 0.66 - i * 0.22, 0x7a7468);
  g.surf(SURF.plain);
  p.pane('+z', -0.62, 0.62, 0.5, 2.7, face.plane + 0.02, doorUV(DOOR.red), tags.none);
  fanlight(p, face, 0, 2.7, 0.62, 0.5, 0.02, lamp, 6);
  arch(g.surf(SURF.stone), face, 0, 2.7, 0.64, 0.52, 0.2, 0.14, STONE, 7);
  for (const e of [-1, 1]) face.box(g, e * 0.74 - 0.1, e * 0.74 + 0.1, 0.5, 2.7, 0, 0.14, STONE);
  g.surf(SURF.plain);
  const bw = Math.min(x * 1.7, 4.2), bh = bw * 0.1875;
  g.box(-bw / 2, 3.56, face.plane, bw / 2, 3.56 + bh, face.plane + 0.09, 0x1c3440, true);
  sign(p, face, 'mission', -bw / 2, bw / 2, 3.56, 3.56 + bh, 0.105, lamp);
  const cross = evening(seed, 6);
  if (x - t > 1.1) {
    const nx = (t + x - 0.2) / 2, nw = x - t - 0.35;
    for (const e of [-1, 1]) sign(p, front, 'glass', e * nx - 0.34, e * nx + 0.34, 0.9, 2.7, 0.02, lamp);
    sign(p, front, 'welcome', nx - nw / 2, nx + nw / 2, 2.82, 2.82 + nw / 4, 0.03, cross);
  }
  wallLamp(s, face, 0.98, 2.5);
  // The cross.
  const cy = th + 0.24 + spire - 0.15;
  g.box(-0.04, cy - 0.3, tz - 0.04, 0.04, cy + 0.15, tz + 0.04, IRON);
  p.lit(-0.06, cy + 0.1, tz - 0.06, 0.06, cy + 1.1, tz + 0.06, NEON.cyan, cross);
  p.lit(-0.36, cy + 0.66, tz - 0.06, 0.36, cy + 0.78, tz + 0.06, NEON.cyan, cross);
  p.emit(0, cy + 0.6, tz, { color: NEON.cyan, tag: cross, pool: 0, power: 0.5, halo: 2.2 });
  p.emit(0, 0.4, z + 0.2, { color: NEON.cyan, tag: cross, pool: 4.4, power: 0.35, halo: 0.8 });
  return cy + 1.1;
}

/** The firehouse: arched red doors under red lanterns, a hose tower at the back, one engine out. */
function firehouse(s: Site): number {
  const { p, g, rng, x, z, seed } = s;
  const c = context(s, { wall: rng.pick([0x7e3426, 0x6e3428]), trim: 0xa89c84 });
  const H = 7.5, fz = z - 1.15, lamp = tags.lamp(seed), red = 0x8c2118;
  ground(s, SURF.paving, CONCRETE);
  g.surf(SURF.brick).box(-x, 0, -z, x, H, fz, c.wall);
  g.surf(SURF.stone).box(-x - 0.05, 0, -z - 0.05, x + 0.05, 0.55, fz - 0.02, 0x6c675d);
  g.surf(SURF.plain);
  const front = new Face('+z', fz);
  // One bay or two: red doors, glass across the top, an arch over each.
  const bays = x > 3.5 ? 2 : 1, bw = Math.min(3.1, (x * 2 - 0.9) / bays - 0.7), out = rng.int(0, bays - 1);
  for (let i = 0; i < bays; i++) {
    const cx = bays === 1 ? (x > 2.75 ? -0.45 : 0) : (i ? 1 : -1) * x * 0.47, hw = bw / 2, sp = 2.5;
    if (i === out) {
      // The doors stand open on a lit bay, the engine's nose on the apron.
      p.glow.light(lamp).face('+z', cx - hw, cx + hw, 0.04, sp, fz + 0.012, 0x3a2413);
      for (const e of [-1, 1]) para(g, [cx + e * hw, 0.05, fz + 0.03], [e * 0.22, 0, 0.82], [0, sp - 0.05, 0], [e * 0.07, 0, 0], red);
      engine(s, cx, fz, Math.min(1.8, bw - 0.5));
    } else {
      front.box(g, cx - hw, cx + hw, 0.04, sp, 0, 0.05, red);
      for (let k = 0; k < 4; k++) {
        const a = cx - hw + (bw * k) / 4;
        p.pane('+z', a + 0.1, a + bw / 4 - 0.1, 1.6, 2.36, fz + 0.065, factoryUV(0), lamp);
        front.box(g, a + 0.12, a + bw / 4 - 0.12, 0.3, 1.4, 0.05, 0.075, shade(red, 0.78));
      }
      front.box(g, cx - 0.025, cx + 0.025, 0.04, sp, 0.05, 0.08, 0x2a1512);
    }
    fanlight(p, front, cx, sp, hw, 0.62, 0.02, lamp);
    g.surf(SURF.stone);
    arch(g, front, cx, sp, hw, 0.62, 0.26, 0.16, c.trim, 9);
    front.box(g, cx - 0.16, cx + 0.16, sp + 0.56, sp + 1.02, 0, 0.24, c.trim);
    for (const e of [-1, 1]) front.box(g, cx + e * (hw + 0.13) - 0.13, cx + e * (hw + 0.13) + 0.13, 0.04, sp, 0, 0.16, c.trim);
    g.surf(SURF.plain);
  }
  if (bays === 1 && x > 2.75) p.pane('+z', x - 1.25, x - 0.35, 0.05, 2.35, fz + 0.02, doorUV(DOOR.red), tags.none);
  // The company's board, the bunk room over it.
  const sw = Math.min(x * 1.75, 4.6), sh = sw * 0.1875, sy = 3.78;
  front.box(g, -x, x, sy - 0.18, sy - 0.04, 0, 0.14, c.trim);
  front.box(g, -sw / 2 - 0.05, sw / 2 + 0.05, sy, sy + sh, 0, 0.1, 0x5c1714);
  sign(p, front, rng.chance(0.5) ? 'engine' : 'ladder', -sw / 2, sw / 2, sy, sy + sh, 0.115, lamp);
  const nb = Math.max(3, Math.round((x * 2) / 1.6)), step = (x * 2) / nb;
  for (let i = 0; i < nb; i++) homeWindow(c, front, -x + step * (i + 0.5), sy + sh, Math.min(0.95, step * 0.6), 1.5, 0.32);
  for (const f of [new Face('-z', -z), new Face('+x', x), new Face('-x', -x)]) {
    const a0 = f.side === '-z' ? -x : -z, len = f.side === '-z' ? x * 2 : fz + z, n = Math.max(2, Math.round(len / 2.1));
    for (let i = 0; i < n; i++) homeWindow({ ...c, fine: false }, f, a0 + (len * (i + 0.5)) / n, 4.0, 0.85);
    p.bare('yard', f.side, a0 + 0.12, a0 + len - 0.12, 0.62, 3.2, f.plane + f.sign * 0.005, true);
  }
  cornice(c, front, -x, x, H, 0x4a2a22, true);
  roofEdge(c, -x, -z, x, fz, H, 0.6);
  // Hose tower: louvres near the top, a copper cap, the alarm lamp.
  const t = 0.95, tx = rng.chance(0.5) ? -x + t : x - t, tz = -z + t, top = Math.max(H + 1.5, Math.min(12.6, s.maxH - 1.9));
  g.surf(SURF.brick).box(tx - t, H, tz - t, tx + t, top, tz + t, c.wall);
  g.surf(SURF.stone).box(tx - t - 0.12, top, tz - t - 0.12, tx + t + 0.12, top + 0.2, tz + t + 0.12, c.trim);
  g.surf(SURF.plain).cone(tx, tz, top + 0.2, 1.1, (t + 0.2) * Math.SQRT2, 4, 0x3c5a50, Math.PI / 4);
  for (const f of [new Face('+z', tz + t), new Face('-z', tz - t), new Face('+x', tx + t), new Face('-x', tx - t)]) {
    const m = f.side.endsWith('x') ? tz : tx;
    f.box(g, m - 0.42, m + 0.42, top - 1.5, top - 0.3, 0, 0.03, 0x17181c);
    for (let y = top - 1.42; y < top - 0.35; y += 0.22) f.box(g, m - 0.42, m + 0.42, y, y + 0.06, 0.02, 0.11, 0x5a5348);
  }
  p.lit(tx - 0.08, top + 1.25, tz - 0.08, tx + 0.08, top + 1.45, tz + 0.08, 0xff3a22, tags.beacon(seed, 2.4));
  // A red lantern on each side, and the flag.
  for (const e of [-1, 1]) {
    const lx = e * (x - 0.18), lz = fz + 0.34;
    front.box(g, lx - 0.04, lx + 0.04, 2.95, 3.02, 0, 0.36, IRON);
    p.lit(lx - 0.13, 2.5, lz - 0.13, lx + 0.13, 2.94, lz + 0.13, 0xff3a22, lamp);
    g.cone(lx, lz, 2.94, 0.2, 0.22, 4, IRON, Math.PI / 4);
    p.emit(lx, 0.4, lz + 0.4, { color: 0xff3a22, tag: lamp, pool: 3.4, power: 0.45, halo: 1.2 });
  }
  beam(g, front.at(0, H - 0.2, 0.4), front.at(0, H + 2.1, 0.95), 0.06, 0xb0a890);
  para(g, front.at(0.02, H + 0.95, 0.7), [0.02, 0.95, 0.24], [1.05, -0.12, 0], [0, 0, 0.02], 0x8a2a24);
  return top + 1.45;
}

/** The front end of a pumper, standing half out of its bay. */
function engine(s: Site, cx: number, wall: number, w: number) {
  const { p, g } = s, h = w / 2, red = 0xa3261a, z0 = wall + 0.02, z1 = wall + 0.95;
  for (const e of [-1, 1]) g.box(cx + e * h - 0.14, 0.05, z0, cx + e * h + 0.14, 0.75, z1 - 0.2, 0x15151a);
  g.box(cx - h, 0.45, z0, cx + h, 1.45, z1 - 0.3, red);
  g.box(cx - h * 0.62, 0.45, z1 - 0.3, cx + h * 0.62, 1.4, z1, red);
  g.box(cx - h * 0.45, 0.52, z1, cx + h * 0.45, 1.28, z1 + 0.05, CHROME);
  for (let i = 0; i < 4; i++) g.box(cx + h * (i * 0.21 - 0.36), 0.58, z1 + 0.05, cx + h * (i * 0.21 - 0.28), 1.22, z1 + 0.07, 0x3a4046);
  g.box(cx - h - 0.05, 0.32, z1 - 0.02, cx + h + 0.05, 0.47, z1 + 0.13, CHROME);
  g.box(cx - h * 0.9, 1.45, z0, cx + h * 0.9, 2.05, z0 + 0.12, 0x23303a);
  g.box(cx - h * 0.95, 2.05, z0, cx + h * 0.95, 2.14, z0 + 0.3, red);
  p.lit(cx - 0.14, 2.14, z0 + 0.05, cx + 0.14, 2.32, z0 + 0.25, 0xff3a22, tags.beacon(s.seed, 3.1));
  for (const e of [-1, 1]) p.lit(cx + e * h * 0.8 - 0.1, 0.88, z1 - 0.3, cx + e * h * 0.8 + 0.1, 1.08, z1 - 0.18, 0xffe6b0, tags.lamp(s.seed));
}

/** An all-night filling station: an enamel box of an office, a canopy on two posts, two pumps. */
function gas(s: Site): number {
  const { p, g, rng, x, z, seed } = s;
  ground(s, SURF.asphalt, 0x4c4c50);
  const trim = rng.pick([0x8a2a22, 0x1d4a44]), white = 0xbdb8a6, hand = rng.chance(0.5) ? 1 : -1;
  const back = -z + Math.min(2.7, z * 0.92), H = 3.5, open = tags.shop(seed, 0, 23.99), neon = evening(seed, 6), lamp = tags.lamp(seed);
  // The office and the lubrication bay.
  g.surf(SURF.concrete).box(-x + 0.2, 0, -z + 0.1, x - 0.2, H, back, white);
  g.surf(SURF.tar).box(-x + 0.12, H, -z + 0.02, x - 0.12, H + 0.12, back + 0.08, TAR);
  g.surf(SURF.plain);
  const front = new Face('+z', back);
  for (const [a, b] of [[0.55, 0.67], [2.95, 3.07], [3.17, 3.29]]) g.box(-x + 0.16, a, -z + 0.06, x - 0.16, b, back + 0.04, trim);
  const split = hand * x * 0.12, office = hand > 0 ? [-x + 0.5, split - 0.15] : [split + 0.15, x - 0.5];
  const bay = hand > 0 ? [split + 0.3, x - 0.6] : [-x + 0.6, split - 0.3];
  p.pane('+z', office[0], office[1] - 1.05, 0.75, 2.75, back + 0.05, shopUV(INTERIOR.bright), open);
  p.pane('+z', office[1] - 0.95, office[1], 0.05, 2.75, back + 0.05, doorUV(DOOR.bright), open);
  p.pane('+z', bay[0], bay[1], 0.05, 2.8, back + 0.05, doorUV(DOOR.shutter), tags.none);
  p.pane('-z', -0.5, 0.5, 0.05, 2.2, -z + 0.045, doorUV(DOOR.steel), tags.none);
  const gw = Math.min(2.6, bay[1] - bay[0]), gx = (bay[0] + bay[1]) / 2;
  front.box(g, gx - gw / 2 - 0.1, gx + gw / 2 + 0.1, H - 0.1, H + gw / 4 + 0.1, 0, 0.1, 0x17171d);
  sign(p, front, 'gas', gx - gw / 2, gx + gw / 2, H, H + gw / 4, 0.115, neon);
  // Canopy: a thin slab with round corners, a tube of neon round its edge.
  const cx = (office[0] + office[1]) / 2, hw = Math.min(2.1, x * 0.5), z0 = back - 0.1, z1 = z - 0.35, cy = 3.62;
  g.box(cx - hw, cy, z0, cx + hw, cy + 0.34, z1 - 0.5, white, true);
  g.box(cx - hw + 0.5, cy, z1 - 0.5, cx + hw - 0.5, cy + 0.34, z1, white, true);
  p.lit(cx - hw + 0.5, cy + 0.13, z1, cx + hw - 0.5, cy + 0.21, z1 + 0.05, NEON.green, neon);
  for (const e of [-1, 1]) {
    g.prism(cx + e * (hw - 0.5), z1 - 0.5, cy, cy + 0.34, 0.5, 6, white, e > 0 ? 0 : Math.PI / 2, e > 0 ? Math.PI / 2 : Math.PI);
    p.lit(cx + e * hw - 0.03, cy + 0.13, z0 + 0.2, cx + e * hw + 0.03, cy + 0.21, z1 - 0.5, NEON.green, neon);
    g.prism(cx + e * (hw - 0.35), z1 - 0.75, 0.04, cy, 0.1, 8, trim);
    p.lit(cx + e * hw * 0.5 - 0.35, cy - 0.06, (z0 + z1) / 2 - 0.1, cx + e * hw * 0.5 + 0.35, cy + 0.01, (z0 + z1) / 2 + 0.1, 0xf0f4e8, lamp);
  }
  // Pumps on an island, each with a lit globe.
  const pz = z1 - 0.75;
  g.surf(SURF.kerb).box(cx - hw + 0.1, 0, pz - 0.42, cx + hw - 0.1, 0.19, pz + 0.42, 0x8f8a7c);
  g.surf(SURF.plain);
  for (const e of [-0.36, 0.36]) {
    const px = cx + e * hw;
    g.box(px - 0.26, 0.19, pz - 0.2, px + 0.26, 1.5, pz + 0.2, trim);
    for (const k of [-1, 1]) g.box(px - 0.19, 0.98, pz + k * 0.2, px + 0.19, 1.38, pz + k * 0.215, 0xd8d0b8);
    g.box(px - 0.28, 1.5, pz - 0.22, px + 0.28, 1.58, pz + 0.22, CHROME);
    g.prism(px, pz, 1.58, 1.66, 0.12, 8, CHROME);
    p.glow.light(lamp).prism(px, pz, 1.66, 1.96, 0.19, 8, 0xfff0c8);
    beam(g, [px + 0.29, 1.3, pz], [px + 0.36, 0.5, pz + 0.1], 0.05, 0x18181c);
  }
  // The round sign on its pole, oil drums, a stack of tyres.
  const sx = hand * (x - 1.0), sz = z - 0.6, sy = Math.min(5.9, s.maxH - 1.3);
  g.prism(sx, sz, 0.04, sy - 0.9, 0.09, 8, IRON);
  for (const side of ['+z', '-z'] as const) sign(p, new Face(side, sz), 'fuel', sx - 0.95, sx + 0.95, sy - 0.95, sy + 0.95, 0.06, lamp);
  for (let i = 0; i < 16; i++) {
    const at = (k: number): V3 => [sx + Math.cos((k * Math.PI) / 8) * 0.95, sy + Math.sin((k * Math.PI) / 8) * 0.95, sz];
    beam(g, at(i), at(i + 1), 0.17, IRON);
    // A dark core, so neither face shows through the other.
    g.tri([sx, sy, sz + 0.03], at(i), at(i + 1), 0x17171d);
    g.tri([sx, sy, sz - 0.03], at(i + 1), at(i), 0x17171d);
  }
  const tx = hand * (x - 0.6);
  for (let i = 0; i < 4; i++) g.prism(tx, back + 0.55, 0.04 + i * 0.2, 0.21 + i * 0.2, 0.33, 10, i % 2 ? 0x1a1a1e : 0x26262a);
  for (const [k, color] of [[1.35, trim], [1.95, 0x5c5136]]) g.prism(hand * (x - k), back + 0.5, 0.04, 0.92, 0.28, 10, color);
  p.emit(cx, 0.4, (z0 + z1) / 2, { color: 0xeaf2dc, tag: lamp, pool: 6, power: 0.8, halo: 1.8 });
  p.emit(sx, 0.4, z - 0.2, { color: NEON.green, tag: neon, pool: 3.8, power: 0.35, halo: 1.2 });
  return sy + 0.95;
}

/** A tall office window behind iron bars. */
function barred(s: Site, f: Face, cx: number, y: number, w: number, h: number) {
  const { p, g, rng } = s;
  p.pane(f.side, cx - w / 2, cx + w / 2, y, y + h, f.plane + f.sign * 0.02, officeUV(rng.int(0, 3)), tags.window(rng.next(), 0.5));
  f.box(g, cx - w / 2 - 0.14, cx + w / 2 + 0.14, y - 0.16, y, 0, 0.18, 0x77705f);
  f.box(g, cx - w / 2 - 0.14, cx + w / 2 + 0.14, y + h, y + h + 0.22, 0, 0.14, 0x77705f);
  if (s.lite) return;
  for (let a = cx - w / 2 + 0.15; a < cx + w / 2; a += 0.24) f.box(g, a, a + 0.035, y, y + h, 0.07, 0.11, IRON);
}

/** The old bank: a limestone temple front, its name cut in the frieze, a copper roof behind. */
function bank(s: Site): number {
  const { p, g, rng, x, z, seed } = s;
  const stone = rng.pick([0xada189, 0xa09681, 0x9c927f]), dark = shade(stone, 0.74), copper = 0x47695c, lamp = tags.lamp(seed);
  const rise = Math.min(1.7, x * 0.42), base = 0.96, col = Math.min(4.6, s.maxH - rise - 2.6), ent = base + col, H = ent + 1.15, pz = z - 0.95, fz = z - 2.1;
  g.surf(SURF.stone).box(-x, 0, -z, x, H, fz, stone);
  g.box(-x - 0.06, 0, -z - 0.06, x + 0.06, base, fz - 0.02, dark);
  // Steps and the porch floor.
  g.box(-x, 0, fz, x, base, pz + 0.35, dark);
  for (let i = 0; i < 5; i++) g.box(-x + 0.5, 0, pz + 0.35, x - 0.5, base - 0.16 * (i + 1), pz + 0.35 + 0.12 * (i + 1), stone);
  // Columns: four, or six across a wide front, lit from their feet.
  const n = x > 4 ? 6 : 4, r = Math.min(0.3, (x * 2) / n / 4.2), gap = (x * 2 - 0.9) / (n - 1);
  for (let i = 0; i < n; i++) {
    const cx = -x + 0.45 + gap * i;
    g.box(cx - r - 0.1, base, pz - r - 0.1, cx + r + 0.1, base + 0.16, pz + r + 0.1, stone);
    g.prism(cx, pz, base + 0.16, ent - 0.3, r, 12, stone, 0, Math.PI * 2, false);
    g.prism(cx, pz, ent - 0.42, ent - 0.3, r + 0.06, 12, dark);
    g.box(cx - r - 0.14, ent - 0.3, pz - r - 0.14, cx + r + 0.14, ent, pz + r + 0.14, stone);
    if (i < n - 1) p.lit(cx + gap / 2 - 0.14, base, pz - 0.25, cx + gap / 2 + 0.14, base + 0.06, pz - 0.1, 0xffdca0, lamp);
  }
  // Entablature, name and pediment.
  g.box(-x - 0.02, ent, fz - 0.1, x + 0.02, H, pz + 0.36, stone, true);
  g.box(-x - 0.14, H - 0.18, -z - 0.08, x + 0.14, H, pz + 0.5, dark);
  const nw = Math.min(x * 1.86, 7.6);
  sign(p, new Face('+z', pz + 0.36), 'bank', -nw / 2, nw / 2, ent + 0.48 - nw / 24, ent + 0.48 + nw / 24, 0.015, tags.none);
  gable(g, -x - 0.1, x + 0.1, fz - 0.4, pz + 0.3, H, rise, SURF.stone, shade(stone, 0.86), SURF.plain, copper, 0.18);
  for (const e of [-1, 1]) beam(g, [e * (x + 0.2), H + 0.04, pz + 0.42], [0, H + rise + 0.1, pz + 0.42], 0.2, stone);
  // A round clock face in the pediment.
  const cy = H + rise * 0.4, R = rise * 0.27, dial = pz + 0.33;
  p.glow.light(lamp);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6, b = a + Math.PI / 6;
    p.glow.tri([0, cy, dial], [Math.cos(a) * R, cy + Math.sin(a) * R, dial], [Math.cos(b) * R, cy + Math.sin(b) * R, dial], 0xe9cf92);
  }
  g.box(-0.02, cy, dial, 0.02, cy + R * 0.75, dial + 0.015, 0x231d18);
  g.box(-0.02, cy - 0.02, dial, R * 0.55, cy + 0.02, dial + 0.015, 0x231d18);
  // Bronze doors between tall barred windows.
  const wall = new Face('+z', fz);
  p.pane('+z', -0.75, 0.75, base, base + 2.75, fz + 0.02, doorUV(DOOR.double), lamp);
  wall.box(g, -1.0, 1.0, base + 2.75, base + 3.0, 0, 0.3, dark);
  for (const e of [-1, 1]) {
    wall.box(g, e * 0.88 - 0.12, e * 0.88 + 0.12, base, base + 2.75, 0, 0.16, dark);
    if (x > 2.6) barred(s, wall, e * ((x + 1) / 2), base + 0.7, Math.min(1, x - 1.7), 2.3);
    wallLamp(s, wall, e * 1.25, base + 2.1, 0xffd08a, 4.2, 0.42);
  }
  for (const f of [new Face('+x', x), new Face('-x', -x), new Face('-z', -z)]) {
    const a0 = f.side === '-z' ? -x : -z, len = f.side === '-z' ? x * 2 : fz + z, k = Math.max(1, Math.floor(len / 2.2));
    for (let i = 0; i < k; i++) barred(s, f, a0 + (len * (i + 0.5)) / k, base + 0.9, 1.05, 2.8);
  }
  // Low attic and skylight behind the pediment.
  g.surf(SURF.tar).box(-x + 0.2, H, -z + 0.2, x - 0.2, H + 0.06, fz - 0.6, TAR);
  g.surf(SURF.plain).box(-x * 0.4, H, -z + 0.6, x * 0.4, H + 0.5, -z + 1.8, copper);
  p.emit(0, 0.4, z + 0.4, { color: 0xffd08a, tag: lamp, pool: 5, power: 0.36, halo: 1 });
  return H + rise + 0.3;
}

/** The wireless station: plaster and ribbon windows, a glass-brick stair, a mast with red lights. */
function radio(s: Site): number {
  const { p, g, rng, x, z, seed } = s;
  const c = context(s, { wall: 0x9d937c, trim: 0x5f6f68, skin: SURF.concrete });
  const floors = Math.max(2, Math.min(3, Math.floor((s.maxH - 8) / 3.2))), H = GROUND + (floors - 1) * STOREY, band = 0x2d4d4a;
  const lamp = tags.lamp(seed), neon = evening(seed, 6), air = tags.neon(seed, 18, 2), r = 1.2, hand = rng.chance(0.5) ? 1 : -1;
  // One street corner is rounded off; the other holds the stair.
  const a0 = hand > 0 ? -x : -x + r, a1 = hand > 0 ? x - r : x, arc = hand > 0 ? [0, Math.PI / 2] : [Math.PI / 2, Math.PI];
  g.surf(SURF.concrete).box(-x, 0, -z, x, H, z - r, c.wall);
  g.box(a0, 0, z - r, a1, H, z, c.wall);
  g.prism(hand * (x - r), z - r, 0, H, r, 8, c.wall, arc[0], arc[1]);
  g.surf(SURF.plain);
  const front = new Face('+z', z), tx = -hand * (x - 0.85);
  for (let f = 0; f < floors; f++) {
    const y = f ? GROUND + (f - 1) * STOREY : 0;
    for (const side of [front, new Face('-z', -z), new Face('+x', x), new Face('-x', -x)]) {
      if (f === 0 && side === front) continue;
      const wide = side.side.endsWith('z');
      const lo = side === front ? (hand > 0 ? tx + 0.75 : a0) : wide ? -x : -z, hi = side === front ? (hand > 0 ? a1 : tx - 0.75) : wide ? x : z - r;
      const n = Math.max(2, Math.round((hi - lo - 0.3) / 1.1)), step = (hi - lo - 0.3) / n;
      side.box(g, lo, hi, y + 0.72, y + 0.86, 0, 0.1, band);
      side.box(g, lo, hi, y + 2.34, y + 2.48, 0, 0.14, band);
      for (let i = 0; i < n; i++) p.pane(side.side, lo + 0.18 + step * i, lo + 0.12 + step * (i + 1), y + 0.86, y + 2.34, side.plane + side.sign * 0.02, officeUV(rng.int(0, 3)), f === floors - 1 ? tags.lamp(rng.next()) : tags.window(rng.next(), 0.9));
    }
    if (f) for (const yy of [y + 0.72, y + 2.34]) g.prism(hand * (x - r), z - r, yy, yy + 0.14, r + 0.1, 8, band, arc[0], arc[1]);
  }
  // Glass-brick stair tower, lit all night.
  const top = H + 1.2, stair = new Face('+z', z + 0.12);
  g.surf(SURF.concrete).box(tx - 0.75, 0, z - 1.4, tx + 0.75, top, z + 0.12, shade(c.wall, 1.12));
  g.surf(SURF.plain);
  for (let y = 3.1, i = 0; y < top - 0.5; y += 0.36, i++) for (let k = 0; k < 3; k++)
    p.lit(...stair.at(tx - 0.48 + k * 0.33, y, 0.005), ...stair.at(tx - 0.2 + k * 0.33, y + 0.31, 0.03), (i + k) % 4 ? 0x3f7a6c : 0x6fa392, lamp);
  p.pane('+z', tx - 0.5, tx + 0.5, 0.05, 2.4, z + 0.14, doorUV(DOOR.bright), lamp);
  stair.box(g, tx - 0.95, tx + 0.95, 2.5, 2.66, 0, 0.8, band, true);
  // Studio window on the street, the ON AIR sign over it.
  const w0 = hand > 0 ? tx + 1 : a0 + 0.1, w1 = hand > 0 ? a1 - 0.1 : tx - 1, wm = (w0 + w1) / 2, ow = Math.min(1.9, w1 - w0);
  p.pane('+z', w0, w1, 0.8, 2.6, z + 0.02, shopUV(INTERIOR.dim), tags.shop(seed, 5, 2));
  front.box(g, w0 - 0.1, w1 + 0.1, 0.6, 0.8, 0, 0.16, band);
  front.box(g, wm - ow / 2 - 0.04, wm + ow / 2 + 0.04, 2.74, 2.82 + ow / 4, 0, 0.09, 0x17171d);
  sign(p, front, 'onair', wm - ow / 2, wm + ow / 2, 2.78, 2.78 + ow / 4, 0.105, air);
  roofEdge(c, -x, -z, x, z - r, H, 0.45);
  // Rooftop name, then the mast.
  const sw = Math.min(x * 1.9, 6.4), sy = H + 1.25, sz = z - r - 0.5;
  for (const k of [-0.42, 0, 0.42]) beam(g, [k * sw, H, sz], [k * sw, sy + 0.2, sz], 0.08, IRON);
  panel(p, 'radio', -sw / 2, sw / 2, sy, sy + sw / 4, sz, neon);
  const my = Math.min(s.maxH - 0.6, H + 19), mz = -z + 1.55;
  lattice(g, 0, mz, H, my, 1.05, 0.16, Math.max(4, Math.round((my - H) / 1.9)), 0.11, RED_LEAD);
  beam(g, [0, my, mz], [0, my + 0.5, mz], 0.06, STEEL);
  for (const k of [0.34, 0.67, 1]) {
    const y = H + (my - H) * k, h = k === 1 ? 0 : 1.05 - 0.89 * k;
    for (const e of k === 1 ? [0] : [-1, 1]) p.lit(e * h - 0.1, y, mz + e * h - 0.1, e * h + 0.1, y + 0.22, mz + e * h + 0.1, 0xff2c1c, tags.beacon(k, 2.6));
  }
  p.emit(0, my, mz, { color: 0xff3a22, tag: tags.beacon(1, 2.6), pool: 0, power: 0.5, halo: 2 });
  p.emit(tx, 0.4, z + 0.6, { color: 0xbfe8da, tag: lamp, pool: 4, power: 0.5, halo: 1 });
  p.emit(wm, 0.4, z + 0.5, { color: NEON.red, tag: air, pool: 3.6, power: 0.4, halo: 1 });
  return my + 0.5;
}

/** A steel frame going up behind a hoarding: bare floors, work lamps, a hoist and a derrick. */
function frame(s: Site): number {
  const { p, g, rng, x, z, seed } = s;
  ground(s, SURF.gravel, 0x5a5046);
  const h = 3.3, floors = Math.max(2, Math.min(6, Math.floor((s.maxH - 3.4) / h))), lamp = tags.lamp(seed);
  const fx = x - 0.75, z0 = -z + 0.45, z1 = z - 1.0;
  const nx = Math.max(2, Math.round((fx * 2) / 2.7)), nz = Math.max(1, Math.round((z1 - z0) / 2.8));
  const cx = (i: number) => -fx + (fx * 2 * i) / nx, cz = (j: number) => z0 + ((z1 - z0) * j) / nz;
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    // The last lift isn't finished: some columns stop short.
    const top = floors * h + ((i * 7 + j * 5 + Math.floor(seed * 9)) % 3 ? 1.3 : 0.12);
    g.box(cx(i) - 0.12, 0, cz(j) - 0.12, cx(i) + 0.12, top, cz(j) + 0.12, RED_LEAD);
    g.surf(SURF.concrete).box(cx(i) - 0.3, 0, cz(j) - 0.3, cx(i) + 0.3, 0.22, cz(j) + 0.3, CONCRETE);
    g.surf(SURF.plain);
  }
  for (let f = 1; f <= floors; f++) {
    const y = f * h;
    for (let j = 0; j <= nz; j++) g.box(-fx, y - 0.3, cz(j) - 0.08, fx, y, cz(j) + 0.08, RED_LEAD, true);
    for (let i = 0; i <= nx; i++) g.box(cx(i) - 0.08, y - 0.28, z0, cx(i) + 0.08, y - 0.02, z1, RED_LEAD, true);
    // Concrete floors below, loose planks on the upper lifts.
    if (f < floors - 1) {
      g.surf(SURF.concrete).box(-fx - 0.1, y, z0 - 0.1, fx + 0.1, y + 0.16, z1 + 0.1, CONCRETE, true);
    } else {
      g.surf(SURF.wood);
      for (let a = -fx + 0.1, k = 0; a < fx - 0.4; a += 0.46, k++) if ((k * 5 + f) % 4) g.box(a, y, z0 + rng.range(0, 0.5), a + 0.4, y + 0.06, z1 - rng.range(0, 0.9), shade(0x7a6040, rng.range(0.8, 1.1)), true);
    }
    g.surf(SURF.plain);
    if (f < floors && !s.lite) for (const b of [0.94, 0.5]) g.box(-fx, y + b, z1 - 0.02, fx, y + b + 0.04, z1 + 0.02, 0x8a6c2c);
    // Work lamps strung under each floor.
    for (let i = 0; i < nx; i++) {
      const a = (cx(i) + cx(i + 1)) / 2;
      g.box(a - 0.01, y - 0.62, z1 - 0.5, a + 0.01, y - 0.25, z1 - 0.48, IRON);
      p.lit(a - 0.08, y - 0.78, z1 - 0.57, a + 0.08, y - 0.6, z1 - 0.41, 0xffd088, lamp);
    }
  }
  for (const i of [0, nx - 1]) for (let f = 0; f < floors; f++) beam(g, [cx(i + (f & 1)), f * h + 0.1, z0], [cx(i + 1 - (f & 1)), (f + 1) * h - 0.2, z0], 0.09, RED_LEAD);
  // The hoist up one side, the derrick on the top lift.
  const e = rng.chance(0.5) ? 1 : -1, top = floors * h, hx = e * (x - 0.42), hz = z1 - 0.9, yellow = 0x8a6c2c;
  lattice(g, hx, hz, 0, top + 0.9, 0.34, 0.34, floors * 2, 0.06, yellow);
  g.box(hx - 0.28, h * 1.4, hz - 0.28, hx + 0.28, h * 1.4 + 0.5, hz + 0.28, STEEL, true);
  const reach = Math.min(2.2, s.maxH - top - 0.9), fz = (z0 + z1) / 2, foot = -e * fx * 0.4;
  const head: V3 = [foot, top + reach + 0.5, fz], tip: V3 = [foot - e * 1.7, top + reach + 0.2, fz + 1.6];
  beam(g, [foot, top, fz], head, 0.16, yellow);
  beam(g, [foot, top + 0.4, fz], tip, 0.13, yellow);
  beam(g, head, tip, 0.03, IRON);
  beam(g, tip, [tip[0], top - 0.9, tip[2]], 0.03, IRON);
  beam(g, [tip[0] - 0.8, top - 1.0, tip[2]], [tip[0] + 0.8, top - 0.9, tip[2]], 0.16, RED_LEAD);
  p.lit(head[0] - 0.09, head[1], fz - 0.09, head[0] + 0.09, head[1] + 0.2, fz + 0.09, 0xff2c1c, tags.beacon(seed, 2));
  // The hoarding with a wire gate, the builders' board, sand and bricks inside.
  const front = new Face('+z', z - 0.1), gate = e * x * 0.55, green = 0x41584a;
  hoarding(s, front, -x + 0.06, gate - 0.95, 2.1, green);
  hoarding(s, front, gate + 0.95, x - 0.06, 2.1, green);
  wire(s, Math.max(-x + 0.1, gate - 0.95), z - 0.14, Math.min(x - 0.1, gate + 0.95), z - 0.14, 2);
  for (const k of [1, -1]) hoarding(s, new Face(k > 0 ? '+x' : '-x', k * (x - 0.02)), z - 2.2, z - 0.1, 2.1, green);
  const bw = Math.min(x * 1.2, 3.6), bx = -e * (x - bw / 2 - 0.2);
  g.box(bx - bw / 2, 2.35, z - 0.2, bx + bw / 2, 2.35 + bw * 0.1875, z - 0.1, 0x5a4028);
  sign(p, front, 'builders', bx - bw / 2, bx + bw / 2, 2.35, 2.35 + bw * 0.1875, 0.015, lamp);
  for (const k of [-0.4, 0.4]) g.box(bx + k * bw - 0.05, 0, z - 0.28, bx + k * bw + 0.05, 2.4, z - 0.2, TIMBER);
  g.surf(SURF.gravel).cone(-fx * 0.4, z0 + 1.1, 0.03, 0.8, 1.05, 8, 0x8a7a58);
  g.surf(SURF.brick).box(fx * 0.1, 0, z0 + 0.5, fx * 0.1 + 1.1, 0.75, z0 + 1.2, 0x7a3b2e);
  g.surf(SURF.plain);
  p.emit(0, 0.5, 0, { color: 0xffc27a, tag: lamp, pool: 6, power: 0.7, halo: 1.6 });
  p.emit(bx, 0.4, z + 0.4, { color: 0xffc27a, tag: lamp, pool: 3.4, power: 0.4, halo: 0.6 });
  return head[1] + 0.2;
}

/** A gasholder: the iron bell riding part-way up inside its ring of columns. */
function gasholder(s: Site): number {
  const { p, g, rng, x, z, seed } = s;
  ground(s, SURF.gravel, 0x4e4a44);
  const R = Math.min(x, z) - 0.42, top = Math.min(s.maxH - 0.7, R * 3.1 + 1.2), bell = top * rng.range(0.5, 0.82), roomy = x > z + 1.4;
  const paint = rng.pick([0x4d5d54, 0x5a5046, 0x47545c]), iron = shade(paint, 0.62), cx = roomy ? (rng.chance(0.5) ? 1 : -1) * (x - R - 0.42) : 0, n = 12;
  g.surf(SURF.brick).prism(cx, 0, 0.02, 0.7, R + 0.12, 24, 0x4e3a32);
  g.surf(SURF.corrugated).prism(cx, 0, 0.7, bell, R - 0.32, 24, paint, 0, Math.PI * 2, false);
  g.surf(SURF.plain).cone(cx, 0, bell, R * 0.2, R - 0.26, 24, shade(paint, 0.82));
  // Riveted laps where the sections telescope.
  for (let y = 0.7; y < bell; y += Math.max(1.6, bell / 4)) g.prism(cx, 0, y, y + 0.16, R - 0.26, 24, iron, 0, Math.PI * 2, false);
  g.prism(cx, 0, bell - 0.2, bell + 0.03, R - 0.22, 24, iron, 0, Math.PI * 2, false);
  const at = (i: number, y: number): V3 => [cx + Math.cos((i * Math.PI * 2) / n) * R, y, Math.sin((i * Math.PI * 2) / n) * R];
  const tiers = Math.max(2, Math.round(top / 3.4));
  for (let i = 0; i < n; i++) {
    beam(g, at(i, 0.1), at(i, top), 0.17, iron);
    for (let k = 1; k <= tiers; k++) {
      const y = (top * k) / tiers - 0.12, y0 = (top * (k - 1)) / tiers + 0.1;
      beam(g, at(i, y), at(i + 1, y), 0.16, iron);
      if (!s.lite) beam(g, at(i + (k & 1), y0), at(i + 1 - (k & 1), y), 0.05, iron);
    }
    const c = at(i, top);
    g.box(c[0] - 0.16, top, c[2] - 0.16, c[0] + 0.16, top + 0.14, c[2] + 0.16, iron);
    if (i % 3 === 0) p.lit(c[0] - 0.08, top + 0.14, c[2] - 0.08, c[0] + 0.08, top + 0.34, c[2] + 0.08, 0xff2c1c, tags.beacon(seed, 2.8));
  }
  // Floodlights at its foot, tipped up at the tank: the yard is watched all night.
  const flood = tags.lamp(seed);
  for (const e of [-1, 1]) {
    const fx = cx + e * R * 0.62, fz = Math.min(z - 0.3, R * 0.86 + 0.3);
    g.box(fx - 0.16, 0, fz - 0.06, fx + 0.16, 0.3, fz + 0.1, IRON);
    p.lit(fx - 0.14, 0.26, fz - 0.1, fx + 0.14, 0.36, fz + 0.06, 0xffd9a0, flood);
    p.emit(fx, 0.4, fz - 0.2, { color: 0xffc88a, tag: flood, pool: R + 1.6, power: 0.6, halo: 1.2 });
  }
  // Valve house beside it, pipes, a wire fence on the street.
  if (roomy) {
    const e = cx > 0 ? -1 : 1, hx = e * (x - 1.25);
    g.surf(SURF.brick).box(hx - 0.95, 0, -0.8, hx + 0.95, 2.5, 1.0, 0x5e3a2c);
    gable(g, hx - 0.95, hx + 0.95, -0.8, 1.0, 2.5, 0.8, SURF.brick, 0x5e3a2c, SURF.slate, 0x2f3640, 0.14);
    p.pane('+z', hx - 0.45, hx + 0.4, 0.04, 2.0, 1.015, doorUV(DOOR.green), tags.none);
    wallLamp(s, new Face('+z', 1.0), hx + 0.68, 2.05, 0xffc070, 4, 0.5);
    for (const a of [-0.3, 0.1]) beam(g, [hx - e * 0.9, 0.5, a], [cx, 0.5, a], 0.2, STEEL);
  }
  if (!s.lite) wire(s, -x + 0.06, z - 0.1, x - 0.06, z - 0.1);
  return top + 0.34;
}

/** A smokehouse and net loft: tarred clapboard, louvred smoke stacks, fish on the racks. */
function smokehouse(s: Site): number {
  const { p, g, rng, x, z, seed } = s;
  const wall = rng.pick([0x4a5c5c, 0x5c4a3c, 0x6a3a30]), c = context(s, { wall, trim: 0xa79c85, skin: SURF.clap, frame: 1 });
  ground(s, SURF.setts, 0x47474d);
  const fz = z - 0.9, eave = Math.min(5.0, s.maxH - 4.4), rise = Math.min(2.1, x * 0.75), lamp = tags.lamp(seed), roof = 0x2e3036;
  g.surf(SURF.clap).box(-x + 0.1, 0, -z + 0.1, x - 0.1, eave, fz, wall);
  gable(g, -x + 0.1, x - 0.1, -z + 0.1, fz, eave, rise, SURF.clap, wall, SURF.slate, roof);
  g.surf(SURF.stone).box(-x + 0.04, 0, -z + 0.04, x - 0.04, 0.42, fz + 0.02, 0x5c574e);
  g.surf(SURF.plain);
  // Louvred stacks along the ridge, a glow of embers behind the slats.
  const n = z > 2.9 ? 3 : 2, sh = Math.min(1.9, s.maxH - eave - rise - 0.1);
  for (let i = 0; i < n; i++) {
    const cz = -z + 0.95 + ((fz + z - 1.9) * i) / (n - 1), y = eave + rise - 0.55, t = 0.46;
    g.surf(SURF.wood).box(-t, y, cz - t, t, y + sh, cz + t, shade(wall, 0.72));
    g.surf(SURF.plain);
    for (const f of [new Face('+z', cz + t), new Face('-z', cz - t), new Face('+x', t), new Face('-x', -t)]) {
      const m = f.side.endsWith('x') ? cz : 0;
      p.lit(...f.at(m - 0.32, y + 0.75, 0.005), ...f.at(m + 0.32, y + sh - 0.15, 0.02), 0xd0581c, lamp);
      for (let k = y + 0.72; k < y + sh - 0.1; k += 0.17) f.box(g, m - 0.38, m + 0.38, k, k + 0.09, 0.02, 0.1, shade(wall, 0.6));
    }
    g.cone(0, cz, y + sh, 0.5, 0.8, 4, roof, Math.PI / 4);
  }
  // The front: plank doors, a hatch with its hoist, the painted name.
  const front = new Face('+z', fz), dw = Math.min(1.9, x * 0.8), hand = rng.chance(0.5) ? 1 : -1, dx = -hand * (x - dw / 2 - 0.55);
  p.pane('+z', dx - dw / 2, dx + dw / 2, 0.05, 2.45, fz + 0.025, doorUV(DOOR.loading), tags.none);
  const sw = Math.min(x * 1.75, 4.8), sy = 2.66;
  front.box(g, -sw / 2 - 0.06, sw / 2 + 0.06, sy - 0.06, sy + sw * 0.1875 + 0.06, 0, 0.07, 0x3a2c20);
  sign(p, front, rng.chance(0.6) ? 'smoke' : 'nets', -sw / 2, sw / 2, sy, sy + sw * 0.1875, 0.085, tags.none);
  if (x > 2.3) homeWindow(c, front, hand * (x - 1.15), 0, 0.95, 1.45, 0.85);
  p.pane('+z', -0.55, 0.55, eave - 1.0, eave + 0.5, fz + 0.02, doorUV(DOOR.wood), tags.none);
  for (const e of [-1, 1]) if (x > 2.1) p.pane('+z', e * x * 0.62 - 0.36, e * x * 0.62 + 0.36, eave - 1.05, eave - 0.1, fz + 0.02, homeUV(WIN.home(1, e > 0 ? 3 : 1)), tags.window(rng.next(), 1.1));
  beam(g, front.at(0, eave + rise * 0.62, -0.2), front.at(0, eave + rise * 0.62, 0.8), 0.13, TIMBER);
  beam(g, front.at(0, eave + rise * 0.6, 0.7), front.at(0, eave - 0.8, 0.7), 0.03, 0x8a7a58);
  front.box(g, -0.2, 0.2, eave - 1.05, eave - 0.8, 0.5, 0.9, 0x6a5232, true);
  // Nets hung down one wall, floats along them.
  const side = new Face(hand > 0 ? '+x' : '-x', hand * (x - 0.1)), n0 = -z + 0.5, n1 = fz - 0.4;
  p.fence.face(side.side, n0, n1, 0.9, eave - 0.5, hand * (x - 0.02), 0xffffff, [0, 0, (n1 - n0) * 1.1, (eave - 1.4) * 1.1]);
  for (let a = n0 + 0.2, k = 0; a < n1; a += 0.42, k++) side.box(g, a, a + 0.13, eave - 0.62 + (k % 2) * 0.05, eave - 0.48 + (k % 2) * 0.05, 0.05, 0.19, k % 3 ? 0x9a4a2a : 0xb0a070);
  // A drying rack on the setts, a barrel by the door.
  const rx = hand * (x * 0.36), rz = z - 0.42, rl = Math.min(1.5, x * 0.55);
  for (const e of [-1, 1]) for (const k of [-0.22, 0.22]) beam(g, [rx + (e * rl) / 1.6, 0.04, rz + k], [rx + (e * rl) / 1.6, 1.62, rz], 0.06, TIMBER);
  for (const y of [1.55, 1.02]) {
    beam(g, [rx - rl / 1.5, y, rz], [rx + rl / 1.5, y, rz], 0.05, TIMBER);
    for (let a = -rl / 1.7; a < rl / 1.7; a += 0.15) g.box(rx + a, y - 0.36, rz - 0.02, rx + a + 0.08, y - 0.04, rz + 0.02, rng.pick([0xa88a5a, 0xb59c74, 0x8f7048]), true);
  }
  g.surf(SURF.wood).prism(dx + hand * (dw / 2 + 0.35), fz + 0.4, 0.04, 0.85, 0.28, 9, TIMBER);
  g.surf(SURF.plain);
  wallLamp(s, front, dx + hand * (dw / 2 + 0.25), 2.25, 0xffb45c, 4.2, 0.62);
  return eave + rise - 0.05 + sh;
}

/** A burnt-out walk-up waiting for the wrecker: boarded windows, a corner gone, one candle. */
function condemned(s: Site): number {
  const { p, g, rng, x, z, seed } = s;
  const wall = rng.pick([0x4a3430, 0x423a36, 0x54382c]), c = context(s, { wall, trim: 0x77726a });
  const n = Math.max(3, Math.min(4, Math.floor((s.maxH - GROUND - 0.9) / STOREY) + 1)), H = GROUND + (n - 1) * STOREY, low = H - STOREY;
  const e = rng.chance(0.5) ? 1 : -1, t = 0.24, fz = z - 0.55, mid = e * x * 0.1;
  ground(s, SURF.gravel, 0x4a4540);
  // Sound up to the top floor, which is open to the sky on one side.
  g.surf(SURF.brick).box(-x, 0, -z, x, low, fz, wall);
  g.surf(SURF.wood).box(-x + t, low, -z + t, x - t, low + 0.05, fz - t, CHAR);
  g.surf(SURF.brick);
  g.box(e * -x, low, -z + t, e * (-x + t), H, fz - t, wall);
  for (const z0 of [fz - t, -z]) for (let a = 0; a < 7; a++) {
    const k = (e > 0 ? a : 6 - a) / 6;
    g.box(-x + (x * 2 * a) / 7, low, z0, -x + (x * 2 * (a + 1)) / 7, low + STOREY * Math.max(0.12, 1.08 - k * 1.15 + rng.range(-0.07, 0.07)), z0 + t, wall);
  }
  for (let a = 0; a < 4; a++) g.box(e * (x - t), low, -z + ((fz + z) * a) / 4, e * x, low + rng.range(0.25, 0.8), -z + ((fz + z) * (a + 1)) / 4, wall);
  // Charred rafters still up on the standing side, others fallen in.
  g.surf(SURF.wood);
  for (let a = -z + 0.6; a < fz - 0.3; a += 0.85) beam(g, [e * (-x + t), H - 0.2, a], [e * rng.range(-0.5, 0.2) * x, H - rng.range(0.2, 0.7), a], 0.13, CHAR);
  for (let i = 0; i < 4; i++) beam(g, [e * rng.range(-0.4, 0.3) * x, low + rng.range(1, 2), rng.range(-0.6, 0.4) * z], [e * rng.range(0.4, 0.8) * x, low + 0.1, rng.range(-0.6, 0.4) * z], 0.13, CHAR);
  g.surf(SURF.plain);
  // Windows boarded or black, soot licked up above them.
  const front = new Face('+z', fz), nb = Math.max(2, Math.round((x * 2) / 1.75)), step = (x * 2) / nb, candle = rng.int(0, nb - 1);
  for (const f of [front, new Face('-z', -z)]) for (let k = 1; k < n - 1; k++) for (let i = 0; i < nb; i++) {
    const cx = -x + step * (i + 0.5), y = GROUND + (k - 1) * STOREY + 0.8, hw = Math.min(0.5, step * 0.28);
    if (f === front && k === 1 && i === candle) {
      p.pane(f.side, cx - hw, cx + hw, y, y + 1.7, f.plane + f.sign * 0.02, homeUV(WIN.home(0, 3)), tags.lamp(seed));
    } else if (rng.chance(0.62)) p.pane(f.side, cx - hw, cx + hw, y, y + 1.7, f.plane + f.sign * 0.02, doorUV(DOOR.boards), tags.none);
    else {
      f.box(g, cx - hw, cx + hw, y, y + 1.7, 0, 0.015, 0x0f0e0f);
      f.box(g, cx - hw - 0.06, cx + hw + 0.06, y + 1.7, y + 2.15, 0, 0.018, CHAR);
    }
    f.box(g, cx - hw - 0.09, cx + hw + 0.09, y - 0.13, y, 0, 0.13, c.trim);
  }
  for (const f of [new Face('-z', -z), new Face('+x', x), new Face('-x', -x)]) {
    const [a, b] = f.side === '-z' ? [-x, x] : [-z, fz];
    p.bare('yard', f.side, a + 0.12, b - 0.12, 0.3, 2.9, f.plane + f.sign * 0.005, true);
  }
  // The ground floor: a dead shop, its door planked over, the notice on it.
  front.box(g, -x, x, GROUND - 0.14, GROUND + 0.1, 0, 0.12, c.trim);
  p.pane('+z', -x + 0.4, mid - 0.2, 0.5, 2.75, fz + 0.02, doorUV(DOOR.boards), tags.none);
  p.pane('+z', mid + 1.0, x - 0.4, 0.5, 2.75, fz + 0.02, doorUV(DOOR.shutterTag), tags.none);
  p.pane('+z', mid - 0.1, mid + 0.9, 0.04, 2.45, fz + 0.02, doorUV(DOOR.wood), tags.none);
  for (const [a, b] of [[0.7, 1.25], [1.9, 1.35]]) beam(g, front.at(mid - 0.25, a, 0.08), front.at(mid + 1.05, b, 0.08), 0.13, 0x7a6040);
  sign(p, front, 'condemned', mid + 0.05, mid + 0.75, 1.35, 2.05, 0.17, tags.none);
  // Rubble along the foot.
  g.surf(SURF.brick);
  for (let i = 0; i < 9; i++) {
    const a = rng.range(-x + 0.3, x - 0.6), b = z - rng.range(0.1, 0.24), k = rng.range(0.1, 0.26);
    g.box(a, 0.03, b - k, a + k * 1.5, 0.03 + k, b, shade(wall, rng.range(0.8, 1.2)));
  }
  g.surf(SURF.plain);
  return H + 0.3;
}

/** A vacant lot: the ghost of the house that stood here, a wire fence, a fire in a drum. */
function vacant(s: Site): number {
  const { p, g, rng, x, z } = s;
  ground(s, SURF.gravel, 0x554c40);
  const brick = rng.pick([0x6e3428, 0x5e3a2c]), e = rng.chance(0.5) ? 1 : -1;
  // What's left of the back wall, stepped down to nothing.
  g.surf(SURF.brick);
  const n = Math.max(4, Math.round((x * 2) / 0.8)), tall = Math.min(4.6, Math.max(1.6, s.maxH - 0.5));
  for (let i = 0; i < n; i++) {
    const a = -x + (x * 2 * i) / n, k = (e > 0 ? i : n - 1 - i) / (n - 1);
    g.box(a, 0, -z, a + (x * 2) / n, Math.max(0.35, tall * (1 - k * 0.92) + rng.range(-0.3, 0.3)), -z + 0.26, brick);
  }
  g.box(e * -x, 0, -z + 0.26, e * (-x + 0.26), tall * 0.4, -z + 1.7, brick);
  g.surf(SURF.plain);
  // A hearth and a patch of somebody's wallpaper.
  const back = new Face('+z', -z + 0.26), hx = -e * x * 0.55;
  back.box(g, hx - 0.85, hx + 0.85, 0.05, Math.min(2.5, tall * 0.6), 0, 0.012, 0x6d7a66);
  back.box(g, hx - 0.5, hx + 0.5, 0.05, 1.05, 0, 0.22, 0x8a8272);
  back.box(g, hx - 0.3, hx + 0.3, 0.05, 0.8, 0.2, 0.235, 0x151315);
  // Rubble, planks, weeds, a tyre.
  g.surf(SURF.brick);
  for (let i = 0; i < 16; i++) {
    const a = rng.range(-0.85, 0.8) * x, b = rng.range(-0.75, 0.55) * z, k = rng.range(0.12, 0.34);
    g.box(a, 0.03, b, a + k * 1.6, 0.03 + k * 0.8, b + k, shade(brick, rng.range(0.75, 1.2)));
  }
  g.surf(SURF.gravel).cone(e * x * 0.5, -z * 0.35, 0.03, 0.7, 1.05, 7, 0x6a4c3c);
  g.surf(SURF.wood);
  for (let i = 0; i < 4; i++) beam(g, [e * x * 0.5 + rng.range(-0.9, 0.2), rng.range(0.1, 0.8), -z * 0.35 + rng.range(-0.6, 0.6)], [e * x * 0.5 + rng.range(0.1, 0.8), 0.08, -z * 0.1 + rng.range(-0.4, 0.8)], 0.1, TIMBER);
  g.surf(SURF.grass);
  for (let i = 0; i < 14; i++) g.cone(rng.range(-0.92, 0.92) * x, rng.range(-0.8, 0.9) * z, 0.03, rng.range(0.2, 0.55), 0.1, 4, rng.pick([0x4c5a34, 0x5e5c38, 0x3f4e30]));
  g.surf(SURF.plain).prism(-e * x * 0.62, z * 0.45, 0.04, 0.22, 0.34, 10, 0x1a1a1e);
  // The fire, with a crate and a plank bench drawn up to it.
  const bx = -e * x * 0.18, bz = z * 0.05;
  fireBarrel(s, bx, bz);
  g.surf(SURF.wood).box(bx - 1.25, 0.03, bz - 0.3, bx - 0.75, 0.48, bz + 0.2, 0x7a6040);
  g.box(bx - 0.5, 0.34, bz + 0.75, bx + 0.9, 0.42, bz + 1.05, 0x6a5238, true);
  for (const k of [-0.4, 0.68]) g.box(bx + k, 0.03, bz + 0.77, bx + k + 0.12, 0.34, bz + 1.03, 0x5a4530);
  g.surf(SURF.plain);
  // Wire along the street, sagging open at one end; on wide lots a billboard faces the traffic.
  const gap = e * (x - 1.25);
  wire(s, -e * (x - 0.08), z - 0.12, gap, z - 0.12);
  beam(g, [gap, 1.85, z - 0.12], [gap + e * 0.75, 0.1, z - 0.4], 0.05, STEEL);
  return x > 2.9 && s.maxH > 5.4 ? Math.max(tall, billboard(p, rng, Math.min(x * 1.5, 5.4), -z + 1.6, 0, 2.2)) : tall;
}

const WRITERS: Record<Curio, (s: Site) => number> = { diner, cinema, mission, firehouse, gas, bank, radio, frame, gasholder, smokehouse, condemned, vacant };

export const CURIOS = Object.keys(WRITERS) as Curio[];

/** Writes one of the one-offs where the parts' transform stands. Returns its height. */
export function writeCurio(p: NoirParts, rng: Rng, spec: CurioSpec): number {
  p.solid.surf(SURF.plain);
  const height = WRITERS[spec.kind]({ ...spec, p, g: p.solid, rng, x: spec.w / 2, z: spec.d / 2, seed: rng.next() });
  p.solid.surf(SURF.plain);
  return height;
}

// ------------------------------------------------------------------------------- billboards

const ADS: CurioSign[] = ['adCoffee', 'adWatch', 'adHats'];

/**
 * A lit billboard on a steel trestle standing at height `y`, its face at `z`: `w` wide, half as
 * high, its lower edge `lift` up the trestle. For roofs and vacant lots. Returns its top.
 */
export function billboard(p: NoirParts, rng: Rng, w: number, z: number, y: number, lift = 0.95, ad = rng.int(0, ADS.length - 1)): number {
  const g = p.solid, h = w / 2, y0 = y + lift, tag = tags.lamp(rng.next()), hw = w / 2;
  g.box(-hw - 0.1, y0 - 0.1, z - 0.12, hw + 0.1, y0 + h + 0.1, z, 0x2c2a2c, true);
  sign(p, new Face('+z', z), ADS[ad % ADS.length], -hw, hw, y0, y0 + h, 0.015, tag);
  const legs = Math.max(2, Math.round(w / 1.7));
  for (let i = 0; i < legs; i++) {
    const a = -hw + 0.3 + ((w - 0.6) * i) / (legs - 1);
    beam(g, [a, y, z - 0.2], [a, y0 + h, z - 0.2], 0.1, STEEL);
    beam(g, [a, y, z - 1.15], [a, y0 + h * 0.72, z - 0.22], 0.08, STEEL);
    beam(g, [a, y + 0.06, z - 1.15], [a, y + 0.06, z - 0.2], 0.07, STEEL);
  }
  // A catwalk along the foot, with lamps on long arms.
  g.box(-hw, y0 - 0.3, z - 0.02, hw, y0 - 0.24, z + 0.5, IRON, true);
  for (let i = 0, n = Math.max(2, Math.round(w / 1.5)); i < n; i++) {
    const a = -hw + (w * (i + 0.5)) / n;
    beam(g, [a, y0 - 0.26, z + 0.1], [a, y0 - 0.1, z + 0.82], 0.04, IRON);
    p.lit(a - 0.14, y0 - 0.12, z + 0.72, a + 0.14, y0 - 0.03, z + 0.94, 0xffe2ae, tag);
  }
  p.emit(0, y0 + h / 2, z + 0.9, { color: 0xffdca0, tag, pool: 0, power: 0.4, halo: 2 });
  return y0 + h + 0.1;
}
