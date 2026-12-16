import type { Geo, V3 } from '../kit/geo';
import { tube } from './dockGear';
import { tags } from './light';
import { BRASS, IRON, LAMPLIGHT, awning, beam, bollard, dome, globeLamp, para, pigeons, shade, table, topiary } from './masonry';
import { Face } from './parts';
import { scrapUV } from './scrapArt';
import type { Stage } from './stage';
import { writeStreetProp } from './streetProps';
import { SURF } from './surface';
import { homeUV } from './textures';

/**
 * Blue Anchor Coffee. The old Ferry Point ferry made her last crossing in a fog and came to rest
 * a street further inland than intended; somebody cut windows in her and put a kettle on. The
 * counter runs where the benches were, the funnel is the coffee boiler's, the neon anchor can be
 * seen from the breakwater, and it's open all night. There's a telephone on the corner.
 *
 * Local space: the bow points at the street corner (+x), the harbour is at +z.
 */

const NAVY = 0x1d3a5c, WHITE = 0xe6dfcb, BOOT = 0x8c2f26, DECK = 0x8a6a48, WOOD = 0x7a4b2c, TEAL = 0x2f6f74;
/** Decks: the floor inside, the sills, the head of the windows, the upper deck. */
const SOLE = 0.36, SILL = 1.3, HEAD = 2.62, UPPER = 3.06;

/** The hull, from the stern: along it, and half its breadth. */
const HULL: readonly (readonly [number, number])[] = [[-6.4, 2.25], [-5.5, 2.8], [-4.2, 2.9], [-2.6, 2.9], [-1.0, 2.9], [0.6, 2.9], [2.0, 2.8], [3.2, 2.48], [4.3, 1.92], [5.2, 1.22], [5.9, 0.52], [6.3, 0.02]];
/** Down by the keel she's finer, and raked at the bow. */
const low = ([x, b]: readonly [number, number], k: number): readonly [number, number] => [x - Math.max(0, x - 1.5) * 0.2 * k, b * (1 - 0.16 * k)];

/** Half the breadth of the sole inside her, at `x`. */
function beam0(x: number) {
  const i = Math.max(1, HULL.findIndex((_, k) => low(HULL[k], 0.9)[0] >= x)), [x0, b0] = low(HULL[i - 1], 0.9), [x1, b1] = low(HULL[i], 0.9);
  return Math.max(0, Math.min(2.4, b0 + ((b1 - b0) * (x - x0)) / (x1 - x0) - 0.1));
}

/** A band of plating round the hull between two heights; `k0`, `k1` say how far down the flare they are. */
function strake(g: Geo, y0: number, y1: number, k0: number, k1: number, color: number, out = 0, from = 0, to = HULL.length - 1, sides: readonly number[] = [-1, 1]) {
  for (let i = from; i < to; i++) for (const s of sides) {
    const [ax, ab] = low(HULL[i], k0), [bx, bb] = low(HULL[i + 1], k0), [cx, cb] = low(HULL[i + 1], k1), [dx, db] = low(HULL[i], k1);
    const a: V3 = [ax, y0, s * (ab + out)], b: V3 = [bx, y0, s * (bb + out)], c: V3 = [cx, y1, s * (cb + out)], d: V3 = [dx, y1, s * (db + out)];
    if (s > 0) g.quad(a, b, c, d, color);
    else g.quad(b, a, d, c, color);
  }
}

/** A level deck cut to the shape of the hull. */
function deckAt(g: Geo, y: number, k: number, color: number, inset = 0, under = false) {
  for (let i = 0; i < HULL.length - 1; i++) {
    const [x0, b0] = low(HULL[i], k), [x1, b1] = low(HULL[i + 1], k), p = Math.max(0, b0 - inset), q = Math.max(0, b1 - inset);
    if (under) g.quad([x0, y, -p], [x1, y, -q], [x1, y, q], [x0, y, p], color);
    else g.quad([x0, y, p], [x1, y, q], [x1, y, -q], [x0, y, -p], color);
  }
}

function hull(st: Stage) {
  const { g, signs } = st;
  // Set in concrete where she stopped, on what's left of her cradle.
  g.surf(SURF.concrete);
  strake(g, -0.05, 0.22, 1, 1, 0x8b877b, 0.3);
  g.quad([-6.4, 0.22, 2.25], [-6.4, 0.22, -2.25], [-6.75, 0.22, -2.2], [-6.75, 0.22, 2.2], 0x8b877b);
  deckAt(g, 0.22, 1, 0x8b877b, -0.3);
  g.box(-6.75, -0.05, -2.2, -6.4, 0.22, 2.2, 0x8b877b);
  g.surf(SURF.plain);
  strake(g, 0.2, 0.5, 1, 0.85, BOOT);
  strake(g, 0.5, 0.58, 0.85, 0.8, WHITE, 0.01);
  strake(g, 0.58, SILL, 0.8, 0.4, NAVY);
  // Rivets and a rubbing strake; a little rust where the anchor hung.
  strake(g, SILL - 0.1, SILL, 0.44, 0.4, WHITE, 0.06);
  strake(g, SILL, SILL + 0.02, 0.4, 0.4, WHITE, 0.06);
  for (const s of [-1, 1]) {
    for (let x = -5.2; x < 2; x += 0.42) g.box(x - 0.02, 1.02, s * 2.8, x + 0.02, 1.06, s * 2.83, shade(NAVY, 1.5));
    const [hx, hb] = low(HULL[8], 0.4);
    beam(g, [hx, 1.2, s * (hb + 0.03)], [hx - 0.1, 0.62, s * (hb - 0.1)], 0.1, 0x6e3a24);
    beam(g, [hx + 0.02, 1.16, s * (hb + 0.07)], [hx - 0.04, 0.78, s * (hb + 0.01)], 0.09, 0x2c3338);
    beam(g, [hx - 0.24, 0.8, s * (hb + 0.1)], [hx + 0.2, 0.8, s * (hb - 0.2)], 0.09, 0x2c3338);
  }
  // The stern, with her name and the port she never left.
  const stern = new Face('-x', -6.4);
  g.quad([-6.4, 0.2, -2.0], [-6.4, 0.2, 2.0], [-6.4, UPPER, 2.25], [-6.4, UPPER, -2.25], NAVY);
  stern.box(g, -2.15, 2.15, 2.5, 2.62, 0, 0.05, WHITE, true);
  signs.on('stern', stern, 0, 1.5, 2.5, 0.03, tags.underLamp(0.2, 0.4));
  // The fascia over the windows, the upper deck, its bulwark and rails.
  strake(g, HEAD, UPPER + 0.28, 0.1, 0, WHITE);
  strake(g, HEAD, HEAD + 0.06, 0.1, 0.08, NAVY, 0.02);
  strake(g, UPPER + 0.2, UPPER + 0.28, 0, 0, NAVY, 0.03);
  g.surf(SURF.wood);
  deckAt(g, UPPER, 0, DECK, 0.02);
  g.surf(SURF.plain);
  deckAt(g, HEAD + 0.01, 0.1, 0xb9ad90, 0.02, true);
  for (const s of [-1, 1]) for (let i = 0; i < HULL.length - 1; i++) {
    const [ax, ab] = HULL[i], [bx, bb] = HULL[i + 1];
    for (const y of [0.62, 0.92]) beam(g, [ax, UPPER + y, s * ab], [bx, UPPER + y, s * bb], y > 0.8 ? 0.06 : 0.035, y > 0.8 ? WOOD : WHITE);
    g.prism(ax, s * ab, UPPER + 0.28, UPPER + 0.95, 0.03, 5, WHITE);
    // The bulwark seen from inside.
    const q = (x: number, b: number, y: number): V3 => [x, y, s * (b - 0.02)];
    if (s > 0) g.quad(q(bx, bb, UPPER), q(ax, ab, UPPER), q(ax, ab, UPPER + 0.28), q(bx, bb, UPPER + 0.28), shade(WHITE, 0.8));
    else g.quad(q(ax, ab, UPPER), q(bx, bb, UPPER), q(bx, bb, UPPER + 0.28), q(ax, ab, UPPER + 0.28), shade(WHITE, 0.8));
  }
  for (const y of [0.28, 0.62, 0.92]) beam(g, [-6.4, UPPER + y, -2.25], [-6.4, UPPER + y, 2.25], 0.05, y > 0.8 ? WOOD : WHITE);
  signs.on('blueanchor', new Face('+z', 2.83), 0.3, 0.88, 3.5, 0.02, tags.underLamp(0.12, 0.5));
  signs.on('blueanchor', new Face('-z', -2.83), -0.8, 0.88, 3.5, 0.02, tags.underLamp(0.12, 0.5));
  for (const [x, s] of [[-5.1, 1], [2.9, 1], [-5.1, -1]] as const) signs.on('lifebuoy', new Face(s > 0 ? '+z' : '-z', s * (s > 0 && x > 0 ? 2.62 : 2.86)), x, UPPER + 0.5, 0.72, 0.05, tags.underLamp(0.2, 0.3));
}

/** Glass all round, and the lights on behind it at four in the morning. */
function saloon(st: Stage) {
  const { p, g, signs } = st;
  // Window posts following the curve of the bow, with a transom.
  for (let i = 1; i < HULL.length - 1; i++) for (const s of [-1, 1]) {
    const [ax, ab] = low(HULL[i], 0.4), [bx, bb] = low(HULL[i], 0.1);
    beam(g, [ax, SILL, s * ab], [bx, HEAD, s * bb], 0.11, WHITE);
  }
  for (const s of [-1, 1]) for (let i = 1; i < HULL.length - 1; i++) {
    const [ax, ab] = low(HULL[i], 0.2), [bx, bb] = low(HULL[i + 1], 0.2);
    beam(g, [ax, HEAD - 0.34, s * ab], [bx, HEAD - 0.34, s * bb], 0.05, WHITE);
  }
  // The kitchen side is planked up, with shelves inside and a hatch outside.
  g.surf(SURF.wood);
  strake(g, SILL, HEAD, 0.4, 0.1, WOOD, -0.02, 1, 6, [-1]);
  g.surf(SURF.plain);
  g.box(-5.5, SOLE, -2.5, 1.7, HEAD, -2.36, 0xc9b083);
  g.box(-5.5, SOLE, -2.36, 1.7, 1.35, -2.3, TEAL);
  // The sole: black and white tiles, as they all are.
  for (let i = 0; i < 13; i++) for (let j = 0; j < 6; j++) {
    const x = -6 + i * 0.8, z = -2.4 + j * 0.8, a = beam0(x), b = beam0(x + 0.8), cut = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    g.quad([x, SOLE, cut(z + 0.8, a)], [x + 0.8, SOLE, cut(z + 0.8, b)], [x + 0.8, SOLE, cut(z, b)], [x, SOLE, cut(z, a)], (i + j) % 2 ? 0x2c2f33 : 0xcfc5ab);
  }
  // The counter, its stools, the urns, the pie under its glass.
  g.surf(SURF.wood).box(-4.7, SOLE, -1.35, 1.9, 1.34, -0.85, WOOD);
  g.surf(SURF.plain).box(-4.8, 1.34, -1.42, 2.0, 1.42, -0.72, 0xd8c9a2, true);
  g.box(-4.72, 1.36, -0.72, 1.92, 1.4, -0.68, BRASS, true);
  g.box(-4.7, 0.52, -0.72, 1.9, 0.56, -0.68, BRASS, true);
  for (let i = 0; i < 7; i++) {
    const x = -4.2 + i * 0.92;
    g.prism(x, -0.22, SOLE, SOLE + 0.04, 0.2, 8, IRON);
    g.prism(x, -0.22, SOLE, SOLE + 0.48, 0.035, 6, 0xa9aeb0);
    g.prism(x, -0.22, SOLE + 0.46, SOLE + 0.54, 0.2, 10, 0xa3312c);
  }
  for (const [x, r, h] of [[-3.4, 0.19, 0.62], [-2.9, 0.19, 0.62], [-2.4, 0.14, 0.46]]) {
    g.prism(x, -1.9, 1.35, 1.35 + h, r, 10, 0xb9bfc0);
    dome(g, x, -1.9, 1.35 + h, r, r * 0.7, 0xd0d5d4, 10, null, 2);
    g.box(x - 0.02, 1.46, -1.72, x + 0.02, 1.52, -1.6, BRASS, true);
  }
  g.box(-4.7, SOLE, -2.2, 1.6, 1.35, -1.65, 0x9aa2a2);
  for (const y of [1.78, 2.14]) {
    g.box(-1.9, y, -2.34, 1.5, y + 0.04, -2.1, WOOD, true);
    for (let i = 0; i < 12; i++) g.prism(-1.75 + i * 0.28, -2.22, y + 0.04, y + 0.16 + (i % 3) * 0.03, 0.06, 6, [0x2f5a86, 0xe9dfc6, 0xa3402f][i % 3]);
  }
  g.prism(0.9, -1.06, 1.42, 1.47, 0.22, 10, WHITE);
  g.cone(0.9, -1.06, 1.47, 0.14, 0.18, 8, 0xb9732f);
  for (let i = 0; i < 4; i++) {
    g.prism(-4.1 + i * 1.5, -0.98, 1.42, 1.5, 0.05, 6, i % 2 ? 0x2f5a86 : 0xf0e8d4);
    g.prism(-3.75 + i * 1.5, -1.12, 1.42, 1.58, 0.035, 6, [0xa3312c, 0xe0c060, 0xd9d4c4][i % 3]);
  }
  signs.on('menu', new Face('+z', -2.3), -4.2, 2.02, 0.74, 0.01, tags.lamp(0.1));
  // Two booths in the curve of the bow, the best seats in Ferry Point.
  for (const [x, z] of [[2.95, 0.55], [3.7, -0.75]]) {
    g.prism(x, z, SOLE, SOLE + 0.7, 0.05, 6, IRON);
    g.prism(x, z, SOLE + 0.68, SOLE + 0.74, 0.4, 10, 0xd8c9a2);
    g.prism(x - 0.1, z + 0.1, SOLE + 0.74, SOLE + 0.83, 0.05, 6, 0x2f5a86);
  }
  for (const [x, z] of [[2.3, 1.35], [3.5, 1.35], [4.4, 0.1]]) g.box(x - 0.36, SOLE, z - 0.16, x + 0.36, SOLE + 0.48, z + 0.16, 0xa3312c);
  // Lamps over the counter. They've been low since the crossing.
  const tag = tags.lamp(0.03), shadeTag = tags.underLamp(0.03, 0.7);
  for (let i = 0; i < 4; i++) {
    const x = -3.9 + i * 1.85;
    beam(g, [x, HEAD, -0.9], [x, HEAD - 0.22, -0.9], 0.025, IRON);
    g.cone(x, -0.9, HEAD - 0.36, 0.2, 0.24, 8, TEAL);
    p.lit(x - 0.1, HEAD - 0.46, -1, x + 0.1, HEAD - 0.36, -0.8, 0xffc880, shadeTag);
  }
  p.lit(3.3, HEAD - 0.12, -0.2, 3.8, HEAD - 0.06, 0.2, 0xffc880, shadeTag);
  for (const x of [-3.6, -0.6, 2.4]) p.emit(x, SOLE, 0, { color: 0xffbe74, tag, pool: 4.8, power: 0.36, halo: 1.6 });
  // Nell behind the counter; whoever else is up.
  st.person(-1.6, SOLE, -1.55, 0.1, 'sell');
  for (const [x, hours] of [[-4.2, null], [-2.36, [6, 2]], [0.4, [17, 5]], [1.32, [20, 4]]] as const) st.person(x, SOLE, -0.22, Math.PI, 'sit', hours ?? undefined);
  st.person(3.5, SOLE, 1.3, Math.PI, 'sit', [18, 5]);
  st.person(2.3, SOLE, 1.3, 2.5, 'sit', [7, 21]);
}

/** In at the side, where the gangway used to come down. */
function gangway({ p, g, signs }: Stage) {
  const f = new Face('+z', 2.9), x = -3.4;
  g.surf(SURF.wood).box(x - 0.75, 0, 2.7, x + 0.75, 0.2, 3.65, DECK);
  g.box(x - 0.7, 0.2, 2.6, x + 0.7, SOLE, 3.2, DECK);
  g.surf(SURF.plain);
  // Cut through the plating, with a teal door hooked back.
  g.box(x - 0.62, 0.3, 2.72, x + 0.62, HEAD, 2.93, 0x241d1a);
  p.pane('+z', x - 0.5, x + 0.5, SOLE, HEAD - 0.12, 2.94, homeUV(8), tags.underLamp(0.03, 0.75));
  for (const s of [-1, 1]) f.box(g, x + s * 0.5, x + s * 0.64, 0.3, HEAD, 0, 0.09, BRASS);
  f.box(g, x - 0.64, x + 0.64, HEAD - 0.14, HEAD, 0, 0.09, BRASS);
  para(g, [x + 0.64, SOLE, 2.95], [0.95, 0, 0.12], [0, 2.0, 0], [0.005, 0, -0.06], TEAL);
  awning(g, f, x - 1.0, x + 1.0, UPPER - 0.1, 1.0, 0.42, NAVY, WHITE, 0.25);
  for (const s of [-1, 1]) {
    beam(g, [x + s * 0.72, 0.2, 3.6], [x + s * 0.72, 1.15, 3.6], 0.05, BRASS);
    beam(g, [x + s * 0.72, 1.12, 3.6], [x + s * 0.72, 1.5, 2.95], 0.05, BRASS);
  }
  signs.on('allnight', new Face('+z', 2.9), 0.35, UPPER - 0.16, 2.4, 0.07, tags.neon(0.3, 18, 6));
  // The chalk board on the pavement.
  for (const s of [-1, 1]) para(g, [-1.75, 0, 3.3 + s * 0.2], [0.62, 0, 0], [0, 0.92, -s * 0.18], [0, 0, 0.03], 0x6a4a30);
  signs.on('menu', new Face('+z', 3.45), -1.44, 0.5, 0.5, 0.06, tags.underLamp(0.2, 0.3));
}

function topsides(st: Stage) {
  const { p, g, signs } = st, y = UPPER;
  // The old saloon, where the rooms are; a curtain that moves.
  g.surf(SURF.clap).box(-4.5, y, -1.5, 0.4, y + 1.95, 1.5, WHITE);
  g.surf(SURF.plain).box(-4.75, y + 1.95, -1.75, 0.65, y + 2.08, 1.75, NAVY, true);
  for (const s of [-1, 1]) {
    const f = new Face(s > 0 ? '+z' : '-z', s * 1.5);
    for (const [i, x] of [-3.9, -2.95, -2, -1.05, -0.1].entries()) {
      p.pane(f.side, x - 0.33, x + 0.33, y + 0.72, y + 1.55, f.plane + f.sign * 0.02, homeUV(8 + i), tags.window(0.12 + i * 0.16 + (s > 0 ? 0 : 0.08), 1.1));
      for (const [a, b, c, d] of [[x - 0.4, x + 0.4, y + 0.64, y + 0.72], [x - 0.4, x + 0.4, y + 1.55, y + 1.63], [x - 0.4, x - 0.33, y + 0.64, y + 1.63], [x + 0.33, x + 0.4, y + 0.64, y + 1.63]]) f.box(g, a, b, c, d, 0, 0.06, BRASS, true);
    }
    for (const x of [-4.6, 0.5]) g.prism(x, s * 1.6, y, y + 1.95, 0.035, 6, WHITE);
  }
  // The wheelhouse: varnished, glazed, with the wheel still lashed over to port.
  g.surf(SURF.wood).box(1.1, y, -1.1, 3.0, y + 1.1, 1.1, WOOD);
  g.surf(SURF.plain);
  for (const [a, b] of [[1.1, -1.1], [3, -1.1], [1.1, 1.1], [3, 1.1], [2.05, 1.1], [2.05, -1.1], [3, -0.37], [3, 0.37]]) g.box(a - 0.05, y + 1.1, b - 0.05, a + 0.05, y + 2.15, b + 0.05, WOOD);
  g.box(0.85, y + 2.15, -1.35, 3.3, y + 2.3, 1.35, NAVY, true);
  g.box(0.95, y + 2.3, -1.25, 3.2, y + 2.4, 1.25, WHITE);
  const wheel = (k: number): V3 => [2.6, y + 1.28 + Math.sin((k * Math.PI) / 5 + 0.3) * 0.36, Math.cos((k * Math.PI) / 5 + 0.3) * 0.36];
  for (let i = 0; i < 10; i++) {
    beam(g, wheel(i), wheel(i + 1), 0.05, WOOD);
    if (i < 5) beam(g, wheel(i), wheel(i + 5), 0.035, BRASS);
  }
  p.lit(1.9, y + 2.02, -0.12, 2.2, y + 2.12, 0.12, 0xffc880, tags.underLamp(0.2, 0.6));
  p.lit(3.02, y + 2.0, 1.12, 3.16, y + 2.14, 1.26, 0x4fe08a, tags.venue());
  p.lit(3.02, y + 2.0, -1.26, 3.16, y + 2.14, -1.12, 0xff4030, tags.venue());
  // The funnel: the boiler's under it, and the boiler makes coffee.
  const fx = -1.9, fy = y + 2.08;
  const ring = (k: number, yy: number, r: number): V3 => [fx + Math.cos((k * Math.PI) / 8) * r * 1.15 - (yy - fy) * 0.13, yy, Math.sin((k * Math.PI) / 8) * r];
  for (const [a, b, c, o] of [[0, 2.5, NAVY, 0], [0.95, 1.65, WHITE, 0.015], [2.35, 2.6, 0x16191c, 0.05]]) for (let i = 0; i < 16; i++) g.quad(ring(i + 1, fy + a, 0.56 + o), ring(i, fy + a, 0.56 + o), ring(i, fy + b, 0.56 + o), ring(i + 1, fy + b, 0.56 + o), c);
  for (let i = 0; i < 16; i++) g.tri(ring(0, fy + 2.56, 0.5), ring(i + 1, fy + 2.56, 0.5), ring(i, fy + 2.56, 0.5), 0x0d0f11);
  // The band carries her mark.
  const m = fx - 1.3 * 0.13;
  for (const s of [-1, 1]) {
    const q = (a: number, b: number): V3 => [m + a, fy + 1.3 + b, s * 0.6];
    beam(g, q(0, 0.24), q(0, -0.24), 0.06, NAVY);
    beam(g, q(-0.13, 0.12), q(0.13, 0.12), 0.05, NAVY);
    for (const e of [-1, 1]) beam(g, q(0, -0.24), q(e * 0.2, -0.06), 0.055, NAVY);
  }
  beam(g, [fx - 0.78, fy, 0], [fx - 0.95, fy + 2.0, 0], 0.07, BRASS);
  p.steam(fx - 0.34, fy + 2.6, 0, 0.42, 4.2, 0.72);
  p.steam(fx - 0.96, fy + 2.05, 0, 0.1, 1.1, 0.5);
  for (const [x, z, t] of [[-3.6, 0.9, 1], [0, -1.0, -1]]) {
    g.prism(x, z, y + 2.08, y + 2.55, 0.11, 7, WHITE);
    beam(g, [x, y + 2.55, z], [x + 0.2 * t, y + 2.72, z], 0.26, BOOT);
  }
  // Red neon you can read from a tugboat.
  signs.on('coffee', new Face('+z', 1.55), -2.9, y + 2.72, 3.1, 0.16, tags.neon(0.35, 17.8, 6.3));
  for (const x of [-4.2, -2.9, -1.6]) beam(g, [x, y + 2.08, 1.55], [x, y + 3.1, 1.6], 0.05, IRON);
  p.emit(-2.9, 2, 3.6, { color: 0xff9a3c, tag: tags.neon(0.35, 17.8, 6.3), pool: 5, power: 0.34, halo: 2 });
  // The mast, dressed overall as she was on the last day, and the anchor in blue glass.
  const mx = 1.75, top = y + 7.4;
  g.prism(mx, 0, y + 2.4, top, 0.075, 7, WOOD);
  beam(g, [mx, y + 5.7, -1.1], [mx, y + 5.7, 1.1], 0.07, WOOD);
  p.lit(mx - 0.08, top, -0.08, mx + 0.08, top + 0.18, 0.08, 0xfff0cf, tags.lamp(0.2));
  signs.board('anchor', [4.35, y + 1.9, 0.1], [0.83, -0.56], 2.0, tags.neon(0.25, 17.7, 6.5), 0.06);
  for (const k of [-0.5, 0.5]) beam(g, [4.35 + 0.83 * k, y, 0.1 - 0.56 * k], [4.35 + 0.83 * k, y + 2.5, 0.1 - 0.56 * k], 0.05, IRON);
  beam(g, [4.35 - 0.6, y + 0.7, 0.1 + 0.4], [4.35 + 0.6, y + 0.7, 0.1 - 0.4], 0.05, IRON);
  p.emit(6.4, 2, 1.4, { color: 0x3fb0ff, tag: tags.neon(0.25, 17.7, 6.5), pool: 6, power: 0.42, halo: 3 });
  p.wires.line([[mx, top - 0.1, 0], [6.1, y + 0.95, 0]], 0.02, IRON);
  p.wires.line([[mx, top - 0.1, 0], [-6.3, y + 0.95, 0]], 0.02, IRON);
  const flags = [0x8f3a2d, 0xd8cba4, 0x2c5a78, 0xc9962f, 0xd8cba4, 0x2f6a58];
  for (const [ax, ay, bx, by, n] of [[6.1, y + 0.95, mx, top - 0.1, 11], [mx, top - 0.1, -6.3, y + 0.95, 18]] as const) for (let i = 1; i < n; i++) {
    const at = (t: number, d: number): V3 => [ax + (bx - ax) * t, ay + (by - ay) * t - d, 0.02], a = (i - 0.34) / n, b = (i + 0.34) / n, c = flags[(i * 5) % flags.length];
    for (const s of [1, -1]) {
      const [l, r] = s > 0 === ax < bx ? [a, b] : [b, a];
      p.scrap.quad(at(l, 0.42), at(r, 0.42), at(r, 0.02), at(l, 0.02), scrapUV('white'), c, [0.09, 0], [0, 0, 1]);
    }
  }
  // Rail seats aft for the summer, if there's a summer.
  table(g, -5.45, 0.9, y, 2, 0.6, 0x2f5a86);
  table(g, -5.45, -1.0, y, 2, 2.1, 0xe8dcc0);
  pigeons(g, [[0.3, y + 2.1, 1.2, 1], [2.8, y + 2.42, 0.9, 2], [-4.3, y + 2.1, -1.3, 4]]);
}

/** Planks out over the water, with tables on them and somewhere to tie up. */
function landing(st: Stage) {
  const { p, g, signs } = st, z0 = 5.42, z1 = 9.3, x0 = -6, x1 = 5.4, y = 0.02;
  g.surf(SURF.wood);
  for (let x = x0; x < x1 - 0.01; x += 0.38) g.box(x, y - 0.1, z0, Math.min(x1, x + 0.355), y, z1, shade(DECK, 0.86 + ((x * 7.3) % 1 + 1) % 1 * 0.24), true);
  for (const z of [z0 + 0.3, (z0 + z1) / 2, z1 - 0.25]) g.box(x0, y - 0.3, z - 0.1, x1, y - 0.1, z + 0.1, 0x4c3a2a, true);
  for (let x = x0 + 0.3; x <= x1; x += 2.7) for (const z of [z0 + 0.9, z1 - 0.15]) {
    const tall = z > z0 + 1 ? 1.15 : 0;
    g.prism(x, z, -2, y + tall, 0.15, 8, 0x4a3828);
    if (tall) g.prism(x, z, -0.9, -0.55, 0.17, 8, 0x3a4638);
  }
  g.surf(SURF.plain);
  // Rope between the piles, lanterns on every other.
  for (let i = 0, x = x0 + 0.3; x + 2.7 <= x1; i++, x += 2.7) {
    if (i === 3) continue;
    for (const h of [1.0, 0.55]) for (let k = 0; k < 6; k++) {
      const at = (t: number): V3 => [x + 2.7 * t, h - Math.sin(Math.PI * t) * 0.16, z1 - 0.15];
      beam(g, at(k / 6), at((k + 1) / 6), 0.045, 0xa08a62);
    }
  }
  for (const [i, x] of [x0 + 0.3, x0 + 5.7, x0 + 11.1].entries()) {
    const tag = tags.lamp(0.1 + i * 0.13);
    p.lit(x - 0.1, 1.2, z1 - 0.25, x + 0.1, 1.46, z1 - 0.05, LAMPLIGHT, tags.underLamp(0.1 + i * 0.13, 0.7));
    g.cone(x, z1 - 0.15, 1.46, 0.16, 0.16, 6, IRON);
    p.emit(x, 0.3, z1 - 0.4, { color: LAMPLIGHT, tag, pool: 3.4, power: 0.3, halo: 1 });
  }
  // Tables under striped umbrellas.
  for (const [i, [x, z]] of ([[-4.3, 6.9], [-1.7, 7.6], [0.9, 6.8]] as const).entries()) {
    table(g, x, z, y, 3, i * 1.3, i % 2 ? 0x2f5a86 : 0xe8dcc0);
    g.prism(x, z, y + 0.7, y + 2.35, 0.03, 6, WOOD);
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 5, b = ((k + 1) * Math.PI) / 5, r = 1.25, c = k % 2 ? WHITE : i % 2 ? 0xa3312c : NAVY;
      const e = (t: number, yy: number): V3 => [x + Math.cos(t) * r, yy, z + Math.sin(t) * r];
      g.tri(e(b, y + 2.1), e(a, y + 2.1), [x, y + 2.6, z], c);
      g.tri(e(a, y + 2.09), e(b, y + 2.09), [x, y + 2.56, z], shade(c, 0.5));
      g.quad(e(b, y + 1.95), e(a, y + 1.95), e(a, y + 2.1), e(b, y + 2.1), c);
    }
  }
  st.person(-4.3 + 0.82, y - 0.02, 6.9, -1.6, 'sit', [8, 22]);
  st.person(-1.7 - 0.6, y - 0.02, 7.55 + 0.6, 2.3, 'sit', [10, 23]);
  // Bulbs overhead, out from the deck of the ship.
  const seed = 0.4, tag = tags.neon(seed, 18.2, 3);
  for (const [ax, bx] of [[-5.5, -5.4], [-1, -0.3], [2.4, 5.1]]) {
    const a: V3 = [ax, UPPER + 0.95, 2.85], b: V3 = [bx, 2.6, z1 - 0.15], n = 11;
    g.prism(bx, z1 - 0.15, 1.1, 2.65, 0.05, 6, 0x4a3828);
    const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * 0.55, a[2] + (b[2] - a[2]) * t];
    const line: V3[] = [];
    for (let i = 0; i <= n; i++) line.push(at(i / n));
    p.wires.line(line, 0.022, IRON);
    for (let i = 1; i < n; i++) {
      const [x, yy, z] = at(i / n);
      p.glow.light(tag).prism(x, z, yy - 0.17, yy - 0.05, 0.065, 6, [0xffb35c, 0xffb35c, 0x58b8ff][i % 3]);
    }
  }
  p.emit(-1.5, 0.3, 7.2, { color: 0xffb35c, tag, pool: 5.2, power: 0.3, halo: 0.8 });
  // The ferry still calls, some days: its sign, a ladder, a dinghy with opinions about who owns it.
  g.box(3.9, y, 8.35, 4.0, 2.5, 8.45, IRON);
  signs.board('ferry', [3.95, 2.25, 8.4], [1, 0], 1.3, tags.underLamp(0.15, 0.5), 0.05);
  g.box(3.28, 2.02, 8.37, 4.62, 2.48, 8.43, IRON, true);
  for (const x of [2.75, 3.15]) beam(g, [x, 0.6, z1 + 0.06], [x, -1.6, z1 + 0.06], 0.05, 0x8a7a58);
  for (let i = 0; i < 6; i++) beam(g, [2.75, 0.2 - i * 0.3, z1 + 0.06], [3.15, 0.2 - i * 0.3, z1 + 0.06], 0.04, 0x8a7a58);
  dinghy(g, 0.2, z1 + 1.1);
  beam(g, [2.3, -0.65, z1 + 1.1], [2.6, -0.05, z1 - 0.1], 0.03, 0xa08a62);
  for (const x of [-5.2, 4.9]) {
    g.prism(x, z1 - 0.7, y, y + 0.42, 0.14, 8, 0x2a3035);
    g.prism(x, z1 - 0.7, y + 0.36, y + 0.46, 0.2, 8, 0x2a3035);
  }
  for (const [x, z] of [[x0 + 0.3, z1 - 0.15], [x0 + 8.4, z1 - 0.15]]) gullOn(g, x, z === z1 - 0.15 ? (x < 0 ? 1.62 : 1.17) : 1, z);
}

function dinghy(g: Geo, x: number, z: number) {
  const y = -0.75, st: readonly (readonly [number, number])[] = [[-1.5, 0.45], [-0.6, 0.62], [0.6, 0.58], [1.4, 0.34], [1.9, 0.02]];
  for (let i = 0; i < st.length - 1; i++) for (const s of [-1, 1]) {
    const [a, b] = st[i], [c, d] = st[i + 1];
    const q: V3[] = [[x + a, y - 0.2, z + s * b * 0.7], [x + c, y - 0.2, z + s * d * 0.7], [x + c, y + 0.35, z + s * d], [x + a, y + 0.35, z + s * b]];
    if (s > 0) g.quad(q[0], q[1], q[2], q[3], 0x3a6d7a);
    else g.quad(q[1], q[0], q[3], q[2], 0x3a6d7a);
    if (s > 0) g.quad(q[1], q[0], q[3], q[2], 0x8a6a48);
    else g.quad(q[0], q[1], q[2], q[3], 0x8a6a48);
    beam(g, q[3], q[2], 0.06, WHITE);
  }
  g.quad([x - 1.5, y - 0.2, z - 0.32], [x - 1.5, y - 0.2, z + 0.32], [x - 1.5, y + 0.35, z + 0.45], [x - 1.5, y + 0.35, z - 0.45], 0x3a6d7a);
  g.box(x - 1.4, y, z - 0.4, x + 1.2, y + 0.02, z + 0.4, 0x6a5238);
  for (const a of [-0.8, 0.5]) g.box(x + a - 0.13, y + 0.18, z - 0.56, x + a + 0.13, y + 0.23, z + 0.56, 0x9a7a52, true);
  beam(g, [x - 1.0, y + 0.3, z - 0.2], [x + 1.2, y + 0.34, z + 0.16], 0.05, 0xb59a6a);
}

function gullOn(g: Geo, x: number, y: number, z: number) {
  beam(g, [x - 0.16, y + 0.12, z], [x + 0.12, y + 0.16, z], 0.15, 0xe9e6dc);
  beam(g, [x - 0.28, y + 0.13, z], [x - 0.1, y + 0.16, z], 0.08, 0x7d868c);
  beam(g, [x + 0.12, y + 0.18, z], [x + 0.2, y + 0.3, z], 0.09, 0xe9e6dc);
  beam(g, [x + 0.22, y + 0.29, z], [x + 0.32, y + 0.27, z], 0.035, 0xd99a3a);
  beam(g, [x, y, z], [x, y + 0.1, z], 0.025, 0xd99a3a);
}

/** The street side: a telephone, the anchor itself, and a garden in a lifeboat. */
function corner(st: Stage) {
  const { p, g, signs } = st;
  st.put(6.35, 0, 2.35, 0.45, () => {
    writeStreetProp(p, 'callbox');
  });
  g.surf(SURF.plain);
  globeLamp(p, 7.1, 1.1, 3.0, 1, 0.02, { pool: 4.6, power: 0.3 });
  signs.on('payphone', new Face('+z', 2.95), 6.2, 2.72, 1.2, 0.02);
  g.box(5.56, 2.6, 2.86, 6.84, 2.84, 2.94, IRON, true);
  for (const x of [5.66, 6.74]) g.box(x - 0.025, 2.35, 2.88, x + 0.025, 2.62, 2.92, IRON);

  // She left her anchor on the corner.
  const ax = 2.2, az = -6.6, C = 0x2c5f96;
  g.surf(SURF.stone).prism(ax, az, 0, 0.28, 1.35, 10, 0x9c927c);
  g.prism(ax, az, 0.28, 0.52, 1.05, 10, 0xa89e88);
  g.surf(SURF.plain);
  const q = (a: number, b: number): V3 => [ax + a * 0.9, 0.52 + b, az + a * 0.2];
  beam(g, q(0, 0.2), q(0, 2.7), 0.24, C);
  beam(g, [ax - 0.2, 2.75, az + 0.85], [ax + 0.2, 2.75, az - 0.85], 0.16, C);
  for (const s of [-1, 1]) {
    beam(g, q(0, 0.2), q(s * 0.78, 0.5), 0.26, C);
    beam(g, q(s * 0.78, 0.5), q(s * 1.2, 1.25), 0.22, C);
    beam(g, q(s * 1.4, 1.0), q(s * 1.1, 1.42), 0.14, C);
    beam(g, q(s * 1.0, 0.95), q(s * 1.25, 1.36), 0.14, C);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5, b = ((i + 1) * Math.PI) / 5;
    beam(g, q(Math.cos(a) * 0.27, 2.98 + Math.sin(a) * 0.26), q(Math.cos(b) * 0.27, 2.98 + Math.sin(b) * 0.26), 0.09, C);
  }
  for (let i = 0; i < 12; i++) {
    const a = i * 0.62, r = 0.75 + i * 0.03;
    beam(g, [ax + Math.cos(a) * r, 0.56, az + Math.sin(a) * r], [ax + Math.cos(a + 0.4) * r, 0.56 + (i % 2) * 0.06, az + Math.sin(a + 0.4) * r], 0.09, 0x3a4046);
  }
  // A lifeboat full of geraniums.
  st.put(-0.9, 0, -4.35, 0.08, () => {
    for (const x of [-0.9, 0.9]) g.box(x - 0.08, 0, -0.42, x + 0.08, 0.3, 0.42, WOOD);
    tube(g, [-1.5, 0.52, 0], [1.5, 0.52, 0], 0.4, 8, WHITE);
    g.box(-1.5, 0.5, -0.44, 1.5, 0.78, 0.44, WHITE, true);
    g.box(-1.52, 0.72, -0.47, 1.52, 0.8, 0.47, NAVY, true);
    g.surf(SURF.grass).box(-1.4, 0.78, -0.36, 1.4, 0.86, 0.36, 0x3f5a38);
    g.surf(SURF.plain);
    for (let i = 0; i < 22; i++) {
      const x = -1.3 + (i * 0.618 * 2.6) % 2.6, z = -0.28 + (i * 0.37) % 0.56;
      g.box(x - 0.06, 0.84, z - 0.06, x + 0.06, 0.98 + (i % 3) * 0.04, z + 0.06, [0xc8423c, 0xe7dfca, 0x4d7a45][i % 3]);
    }
  });
  table(g, 3.4, -3.9, 0, 3, 0.4, 0x2f5a86);
  table(g, 0.9, -8.0, 0, 3, 1.4, 0xe8dcc0);
  st.person(3.4 + 0.75, 0, -3.9 + 0.32, -1.9, 'sit', [7, 20]);
  st.put(-2.2, 0, -7.6, 0.4, () => writeStreetProp(p, 'bike'));
  for (const [x, z] of [[4.35, -5.1], [-2.5, -8.5]]) topiary(g, x, z, 0, NAVY, 1);
  globeLamp(p, 4.0, -8.3, 3.2, 2, 0.06, { pool: 4.8, power: 0.28 });
  for (const x of [-6.2, -4.8]) bollard(g, x, 3.4);
  // The take-away hatch, and a bell.
  const f = new Face('-z', -2.9);
  f.box(g, -3.2, -1.6, 1.28, 1.36, 0, 0.5, WOOD, true);
  p.pane('-z', -3.1, -1.7, 1.38, 2.3, -2.94, homeUV(9), tags.underLamp(0.03, 0.6));
  awning(g, f, -3.4, -1.4, HEAD + 0.1, 0.8, 0.35, NAVY, WHITE, 0.25);
  signs.on('coffee', f, 0.7, 2.0, 1.9, 0.06, tags.neon(0.5, 18.1, 6));
  st.person(-2.3, 0, -3.9, 0, 'stand', [6, 23]);
  p.emit(-1.5, 0.5, -4, { color: 0xffb060, tag: tags.lamp(0.07), pool: 4, power: 0.28, halo: 0.8 });
}

export function blueAnchor(st: Stage) {
  hull(st);
  saloon(st);
  gangway(st);
  topsides(st);
  landing(st);
  corner(st);
}
