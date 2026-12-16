import type { Rng } from '../../sim/rng';
import type { Geo, V3 } from '../kit/geo';
import { IRON, PALE, RUBBER, STEEL, crate, shade, tarped, tube } from './dockGear';
import { tags } from './light';
import { Face, beam, type NoirParts } from './parts';
import { SURF } from './surface';
import { curioUV, officeUV } from './textures';

/**
 * Ships and harbour craft for Rustport. Local space: the bow towards +x, the quay's surface at
 * y = 0, so the water lies at `SEA`.
 */

export const SEA = -1.05;
const BLACK = 0x23272d, BOOT = 0x7a2f22, CREAM = 0xd6ccb4, DECK = 0x6a5038, RUST = 0x6e3a24;

/** One station of a hull: where it is, half its breadth at the deck and the waterline, and the deck's height. */
type Station = readonly [x: number, deck: number, water: number, y: number];

function hull(g: Geo, st: readonly Station[], side: number, boot: number, deck: number, stripe: number | null, wall = 0.45) {
  const wl = SEA + 0.35;
  for (let i = 0; i < st.length - 1; i++) {
    const [x0, d0, w0, y0] = st[i], [x1, d1, w1, y1] = st[i + 1];
    for (const s of [-1, 1]) {
      const strip = (ya0: number, ya1: number, za0: number, za1: number, yb0: number, yb1: number, zb0: number, zb1: number, c: number, inside = false) => {
        const a: V3 = [x0, ya0, s * za0], b: V3 = [x1, ya1, s * za1], t: V3 = [x1, yb1, s * zb1], u: V3 = [x0, yb0, s * zb0];
        if ((s > 0) !== inside) g.quad(a, b, t, u, c);
        else g.quad(b, a, u, t, c);
      };
      strip(SEA - 0.5, SEA - 0.5, w0, w1, wl, wl, w0, w1, boot);
      strip(wl, wl, w0, w1, y0 + wall, y1 + wall, d0, d1, side);
      strip(y0, y1, d0, d1, y0 + wall, y1 + wall, d0, d1, shade(side, 1.5), true);
      if (stripe !== null) strip(y0 + wall - 0.16, y1 + wall - 0.16, d0 + 0.015, d1 + 0.015, y0 + wall, y1 + wall, d0 + 0.015, d1 + 0.015, stripe);
      beam(g, [x0, y0 + wall, s * d0], [x1, y1 + wall, s * d1], 0.1, shade(side, 1.35));
    }
    g.surf(SURF.wood).quad([x0, y0, d0], [x1, y1, d1], [x1, y1, -d1], [x0, y0, -d0], deck);
    g.surf(SURF.plain);
  }
  const [x, d, w, y] = st[0];
  g.quad([x, SEA - 0.5, -w], [x, SEA - 0.5, w], [x, wl, w], [x, wl, -w], boot);
  g.quad([x, wl, -w], [x, wl, w], [x, y + wall, d], [x, y + wall, -d], side);
}

/** A tier of a deckhouse, with a boat-deck rail round its roof. */
function house(g: Geo, x0: number, x1: number, z: number, y0: number, y1: number, color: number, rail = true) {
  g.surf(SURF.plain).box(x0, y0, -z, x1, y1, z, color);
  g.box(x0 - 0.25, y1, -z - 0.25, x1 + 0.25, y1 + 0.1, z + 0.25, 0x4a4238, true);
  if (!rail) return;
  for (const s of [-1, 1]) for (const y of [0.45, 0.85]) beam(g, [x0 - 0.2, y1 + y, s * (z + 0.2)], [x1 + 0.2, y1 + y, s * (z + 0.2)], 0.035, CREAM);
  for (const x of [x0 - 0.2, x1 + 0.2]) for (const y of [0.45, 0.85]) beam(g, [x, y1 + y, -z - 0.2], [x, y1 + y, z + 0.2], 0.035, CREAM);
}

function ports(p: NoirParts, rng: Rng, f: Face, s0: number, s1: number, y: number, n: number, busy: number) {
  for (let i = 0; i < n; i++) {
    const s = s0 + ((s1 - s0) * (i + 0.5)) / n, a = f.at(s, y, 0.02), b = f.at(s, y, 0.045);
    tube(p.solid, f.at(s, y, -0.02), a, 0.2, 8, 0x2c2a28);
    const [dx, dz] = f.u[0] ? [0.11, 0] : [0, 0.11];
    p.lit(a[0] - dx, y - 0.11, a[2] - dz, b[0] + dx, y + 0.11, b[2] + dz, 0xffcf8a, tags.window(rng.next(), busy));
  }
}

/** A mast with its derricks swung up over the hatches. */
function mast(p: NoirParts, x: number, y: number, h: number, booms: readonly number[]) {
  const g = p.solid;
  g.surf(SURF.plain).prism(x, 0, y, y + h * 0.6, 0.2, 8, 0xa07a44);
  g.prism(x, 0, y + h * 0.6, y + h, 0.11, 6, 0xa07a44);
  g.box(x - 0.12, y + h * 0.6, -1.5, x + 0.12, y + h * 0.6 + 0.14, 1.5, 0xa07a44, true);
  for (const s of [-1, 1]) {
    beam(g, [x, y + h * 0.95, 0], [x - 0.6, y + 0.3, s * 3.6], 0.035, IRON);
    beam(g, [x, y + h * 0.95, 0], [x + 0.6, y + 0.3, s * 3.6], 0.035, IRON);
  }
  booms.forEach((reach, i) => {
    const s = i % 2 ? 1 : -1, tip: V3 = [x + reach, y + h * 0.62, s * 1.7];
    beam(g, [x + Math.sign(reach) * 0.2, y + 0.9, s * 0.7], tip, 0.16, 0xb08a52);
    beam(g, [x, y + h * 0.9, 0], tip, 0.035, IRON);
    beam(g, tip, [tip[0], y + 1.9, tip[2]], 0.03, IRON);
    g.box(tip[0] - 0.09, y + 1.62, tip[2] - 0.09, tip[0] + 0.09, y + 1.92, tip[2] + 0.09, STEEL, true);
  });
  p.lit(x - 0.08, y + h, -0.08, x + 0.08, y + h + 0.18, 0.08, 0xfff0cf, tags.lamp(0.2));
}

function hatch(g: Geo, rng: Rng, x0: number, x1: number, y: number, open: boolean) {
  g.surf(SURF.plain).box(x0, y, -1.9, x1, y + 0.7, 1.9, 0x4a5054);
  if (open) {
    g.box(x0 + 0.18, y + 0.7, -1.72, x1 - 0.18, y + 0.712, 1.72, 0x0e0f11);
    for (let i = 0; i < 2; i++) crate(g, x0 + 0.9 + i * 1.4, rng.range(-0.8, 0.8), y + 0.2, 1.1, 0.85, 1, 0x8f6a44);
    for (let i = 0; i < 4; i++) g.surf(SURF.wood).box(x1 + 0.15, y + i * 0.08, -1.7 + i * 0.12, x1 + 0.6, y + 0.07 + i * 0.08, 1.2 + i * 0.1, PALE);
  } else {
    g.box(x0 - 0.06, y + 0.5, -1.96, x1 + 0.06, y + 0.78, 1.96, 0x4c523f);
    for (let i = 1; i < 4; i++) g.box(x0 + ((x1 - x0) * i) / 4 - 0.04, y + 0.78, -1.97, x0 + ((x1 - x0) * i) / 4 + 0.04, y + 0.82, 1.97, STEEL);
  }
  g.surf(SURF.plain);
}

/** The tramp steamer S.S. Cormorant, lying off the quay and working cargo into lighters. */
export function freighter(p: NoirParts, rng: Rng) {
  const g = p.solid.surf(SURF.plain), y = 1.35;
  hull(g, [[-19, 2.5, 1.3, y + 0.7], [-17.2, 3.5, 2.9, y + 0.5], [-13, 4.2, 4.1, y], [9, 4.2, 4.2, y], [13.5, 3.6, 3, y + 0.35], [16.8, 2.3, 1.5, y + 1], [19.6, 0.12, 0.05, y + 1.7]], BLACK, BOOT, DECK, 0xc8c0b0, 0.55);
  // Rust weeping from the hawse pipes and scuppers, the anchor, draught marks.
  for (const s of [-1, 1]) {
    for (const [x, z, top, l] of [[15.2, 2.86, y + 0.5, 1.5], [10, 4.2, y, 0.9], [2, 4.24, y, 0.7], [-5, 4.24, y, 1.1], [-11, 4.24, y, 0.8]]) beam(g, [x, top, s * z], [x, top - l, s * (z - l * 0.14)], 0.14, RUST);
    beam(g, [15.2, y + 0.75, s * 2.95], [15.2, y - 0.2, s * 2.8], 0.16, 0x3a3f44);
    beam(g, [14.8, y - 0.1, s * 2.95], [15.6, y - 0.1, s * 2.66], 0.16, 0x3a3f44);
  }
  hatch(g, rng, 6.3, 10.6, y, true);
  hatch(g, rng, 12.4, 14.8, y + 0.22, false);
  hatch(g, rng, -10.6, -6.2, y, false);
  hatch(g, rng, -16, -13.4, y + 0.25, false);
  mast(p, 11.5, y + 0.1, 10, [-3.4, -3, 2]);
  mast(p, -12, y, 10, [3.6, 3.2, -2.4]);
  // Midships: three tiers, the bridge with its wings, a tall black funnel with two bands.
  house(g, -4.6, 4.6, 3.3, y, y + 2.2, CREAM);
  house(g, -2.6, 4, 2.7, y + 2.3, y + 4.3, CREAM);
  house(g, 0.8, 3.6, 2.3, y + 4.4, y + 6.2, 0x7a5232, false);
  for (const s of [-1, 1]) {
    const f = new Face(s > 0 ? '+z' : '-z', s * 3.3), up = new Face(f.side, s * 2.7);
    ports(p, rng, f, -4.2, 4.2, y + 1.3, 7, 0.75);
    ports(p, rng, up, -2.2, 3.6, y + 3.5, 5, 0.85);
    g.box(1.4, y + 4.4, s * 2.3, 3.4, y + 4.5, s * 4.3, 0x4a4238, true);
    for (const x of [1.4, 3.4]) beam(g, [x, y + 4.5, s * 4.25], [x, y + 5.4, s * 4.25], 0.05, CREAM);
    g.box(1.4, y + 4.5, s * 4.2, 3.4, y + 5.4, s * 4.26, CREAM);
    p.pane(f.side, 1, 3.4, y + 5, y + 5.8, s * 2.315, officeUV(1), tags.lamp(0.6));
    // Lifeboats under their davits.
    const z = s * 3.15;
    tube(g, [-2.6, y + 3, z], [0.3, y + 3, z], 0.42, 8, 0xe2dac6);
    g.box(-2.7, y + 3.12, z - 0.46, 0.4, y + 3.5, z + 0.46, 0x566048, true);
    for (const x of [-2.2, -0.1]) {
      beam(g, [x, y + 2.3, s * 2.72], [x, y + 4.4, s * 2.9], 0.08, CREAM);
      beam(g, [x, y + 4.4, s * 2.9], [x, y + 4.55, s * 3.4], 0.08, CREAM);
    }
  }
  const front = new Face('+x', 3.6);
  for (let i = 0; i < 4; i++) p.pane('+x', -2.1 + i * 1.07, -1.15 + i * 1.07, y + 5, y + 5.8, 3.615, officeUV(i % 2), tags.lamp(0.6));
  front.box(g, -2.4, 2.4, y + 6.2, y + 6.34, -0.2, 0.5, 0x4a4238, true);
  g.prism(-1.2, 0, y + 4.3, y + 7.9, 0.86, 14, 0x1d1f23);
  for (const [a, b, c] of [[6.2, 6.7, 0x9a3a28], [6.8, 7.1, CREAM]]) g.prism(-1.2, 0, y + a, y + b, 0.885, 14, c, 0, Math.PI * 2, false);
  g.prism(-1.2, 0, y + 7.9, y + 7.92, 0.7, 12, 0x0c0c0e);
  for (const [x, z] of [[-3.6, 2.1], [-3.6, -2.1], [3.2, 2.3], [5.4, 2.6], [5.4, -2.6]]) {
    const b = x > 4 ? y : y + 2.2;
    g.prism(x, z, b, b + 1.15, 0.15, 8, CREAM);
    tube(g, [x, b + 1.2, z], [x + 0.35, b + 1.3, z], 0.27, 8, CREAM, 0x7a2f22);
  }
  // Deck cargo, hawsers, windlass; her name and port across the stern.
  tarped(g, 5.5 - 0.1, -2.9, 1.1, 0.95, 1.4, 0x55604a);
  crate(g, -9, 2.9, y, 1.5, 1.05, 1.3);
  crate(g, -7.2, 2.9, y, 1.2, 1.2, 1.2, 0x8a6a48);
  tube(g, [15.8, y + 1.05, -0.9], [15.8, y + 1.05, 0.9], 0.28, 8, 0x4a5054);
  p.board('-x', -2.1, 2.1, y + 0.36, y + 0.86, -19.03, curioUV('ship'), tags.none);
  p.lit(4.86, y + 2.3, -0.12, 5.02, y + 2.44, 0.12, 0xffdca0, tags.lamp(0.3));
  for (const x of [8.4, -8.6]) p.emit(x, y + 1, 0, { color: 0xffdca0, tag: tags.lamp(0.3), pool: 5.4, power: 0.5, halo: 1.6 });
  for (const s of [-1, 1]) p.lit(2.3, y + 5.5, s * 4.28, 2.5, y + 5.7, s * 4.36, s > 0 ? 0x43e08a : 0xff3322, tags.lamp(0.1));
}

/** A harbour tug: low in the stern, all wheelhouse and funnel, tyres round her sides. */
export function tug(p: NoirParts, rng: Rng, paint: number) {
  const g = p.solid.surf(SURF.plain), y = -0.15;
  hull(g, [[-4.4, 1, 0.8, y], [-3.4, 1.5, 1.35, y], [1.6, 1.55, 1.45, y + 0.15], [3.4, 1.1, 0.8, y + 0.45], [4.6, 0.1, 0.05, y + 0.8]], BLACK, BOOT, 0x5c4a3a, paint, 0.32);
  house(g, -1, 1.9, 0.95, y, y + 1.15, paint, false);
  house(g, 0.4, 1.8, 0.8, y + 1.25, y + 2.4, CREAM, false);
  const lamp = tags.lamp(rng.next());
  for (const s of [-1, 1]) {
    p.pane(s > 0 ? '+z' : '-z', 0.55, 1.65, y + 1.65, y + 2.2, s * 0.815, officeUV(1), lamp);
    ports(p, rng, new Face(s > 0 ? '+z' : '-z', s * 0.95), -0.8, 1.7, y + 0.65, 3, 0.7);
    for (const x of [-2.8, -1.5, -0.2, 1.1, 2.3]) {
      const z = x > 2 ? 1.5 : 1.62;
      tube(g, [x, y + 0.02, s * (z - 0.06)], [x, y + 0.02, s * (z + 0.1)], 0.27, 10, RUBBER, 0x2a2a2d);
    }
  }
  p.pane('+x', -0.66, 0.66, y + 1.65, y + 2.2, 1.815, officeUV(1), lamp);
  g.prism(-0.35, 0, y + 1.2, y + 2.9, 0.36, 10, 0x1d1f23);
  g.prism(-0.35, 0, y + 2.2, y + 2.5, 0.375, 10, 0x9a3a28, 0, Math.PI * 2, false);
  beam(g, [0.9, y + 2.4, 0], [0.9, y + 4.2, 0], 0.07, 0xa07a44);
  beam(g, [-2.2, y, -0.3], [-2.2, y + 0.75, -0.3], 0.14, IRON);
  beam(g, [-2.2, y, 0.3], [-2.2, y + 0.75, 0.3], 0.14, IRON);
  beam(g, [-2.2, y + 0.55, -0.5], [-2.2, y + 0.55, 0.5], 0.12, IRON);
  g.prism(-3.3, 0, y, y + 0.22, 0.4, 10, 0xb79e6e);
  p.lit(0.84, y + 4.2, -0.06, 0.96, y + 4.34, 0.06, 0xfff0cf, lamp);
  p.emit(1.2, 0.3, 0, { color: 0xffd69a, tag: lamp, pool: 3, power: 0.35, halo: 0.9 });
}

/** A dumb barge, carrying whatever `load` puts on her deck. */
export function lighter(p: NoirParts, L: number, b: number, color: number, load: (deck: number) => void) {
  const g = p.solid.surf(SURF.paint), y = -0.3, x = L / 2;
  hull(g, [[-x, b, b * 0.8, y + 0.1], [-x + 1.2, b, b, y], [x - 1.2, b, b, y], [x, b, b * 0.8, y + 0.1]], color, shade(color, 0.6), 0x5c4a3a, null, 0.22);
  g.quad([x, SEA - 0.5, b * 0.8], [x, SEA - 0.5, -b * 0.8], [x, y + 0.32, -b], [x, y + 0.32, b], shade(color, 0.85));
  g.surf(SURF.plain);
  for (const s of [-1, 1]) {
    for (const t of [-x + 0.7, x - 0.7]) g.prism(t, s * (b - 0.3), y, y + 0.45, 0.12, 8, IRON);
    for (let i = 0; i < 3; i++) tube(g, [-x * 0.6 + i * x * 0.6, y - 0.1, s * (b - 0.02)], [-x * 0.6 + i * x * 0.6, y - 0.1, s * (b + 0.14)], 0.28, 10, RUBBER, 0x2a2a2d);
  }
  load(y);
}

/** An open fishing boat with a little wheelhouse, nets and floats aboard. */
export function smack(p: NoirParts, rng: Rng, paint: number) {
  const g = p.solid.surf(SURF.plain), y = -0.35;
  hull(g, [[-2.8, 0.85, 0.7, y], [-1.8, 1.05, 0.95, y], [1, 1, 0.85, y + 0.1], [2.3, 0.6, 0.35, y + 0.3], [3.1, 0.06, 0.03, y + 0.55]], paint, BOOT, 0x7a6040, CREAM, 0.36);
  house(g, -0.3, 1, 0.62, y, y + 1.6, CREAM, false);
  const lamp = tags.lamp(rng.next());
  for (const s of [-1, 1]) p.pane(s > 0 ? '+z' : '-z', -0.15, 0.85, y + 0.95, y + 1.45, s * 0.635, officeUV(0), lamp);
  beam(g, [-0.6, y, 0], [-0.6, y + 3.4, 0], 0.08, 0xa07a44);
  beam(g, [-0.6, y + 1, 0], [-2.6, y + 2.2, 0], 0.06, 0xa07a44);
  beam(g, [-0.6, y + 3.3, 0], [3, y + 0.95, 0], 0.025, IRON);
  g.cone(-1.7, 0.2, y, 0.42, 0.62, 9, 0x4a5a4c);
  for (let i = 0; i < 7; i++) g.box(-2.1 + (i % 4) * 0.25, y + 0.14, -0.3 + i * 0.12, -2 + (i % 4) * 0.25, y + 0.3, -0.2 + i * 0.12, i % 2 ? 0xc05a2c : 0xd6ccb4);
}

/** What's left of a barge that never went back out: listing, holed, half under. */
export function hulk(p: NoirParts, rng: Rng) {
  const g = p.solid.surf(SURF.paint);
  hull(g, [[-4.6, 1.6, 1.4, -0.2], [-3.6, 1.9, 1.9, -0.2], [3.2, 1.9, 1.9, -0.2], [4.6, 1.5, 1, 0.1]], 0x5a3322, 0x3a2a22, 0x4a3a2c, null, 0.25);
  g.surf(SURF.plain);
  for (let i = 0; i < 5; i++) beam(g, [-3 + i * 1.4, -0.2, -1.9], [-3 + i * 1.4, rng.range(0.2, 0.9), -1.8], 0.1, 0x4a2e24);
  g.box(-1.2, -0.18, -0.9, 1.4, -0.17, 0.8, 0x0e1216);
  beam(g, [-3.8, -0.2, 0], [-3.2, 1.8, 0.4], 0.12, 0x5a4030);
}
