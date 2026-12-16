import type { Rng } from '../../sim/rng';
import type { V3 } from '../kit/geo';
import { tags } from './light';
import { beam, para, type NoirParts } from './parts';
import { scrapUV, type ScrapId } from './scrapArt';
import { SURF } from './surface';

/**
 * What collects round the back of a building: dented bins, the city's skip, cartons, pallets, an
 * armchair nobody wanted, a drum somebody lit for the warmth. And what runs up the wall: ducts and
 * downpipes.
 *
 * Local space: the wall is the plane z = 0, the thing stands in front of it (+z) with its middle
 * at x = 0.
 */

const ZINC = 0x646c6b, ZINC_HI = 0x7d8583, ZINC_LO = 0x474e4f, RUST = 0x6a3c26, IRON = 0x24282b, RUBBER = 0x17181a;
const CARD = [0x8b6c47, 0x7c5f3d, 0x957650, 0x6d5235], WOOD = [0x75593c, 0x675038, 0x826544], SACK = [0x1d2023, 0x23262a, 0x6a5d43, 0x5c5138];
const PRINT: readonly ScrapId[] = ['bananas', 'fragile', 'upward', 'tins', 'evidence', 'nimbus'];

export type Clutter = 'bins' | 'spilt' | 'sacks' | 'skip' | 'cartons' | 'pallets' | 'tyres' | 'mattress' | 'armchair' | 'drum' | 'chiller' | 'ladder';
/** Width along the wall, depth out from it, height: the room each needs. */
export const CLUTTER: Record<Clutter, readonly [number, number, number]> = {
  bins: [1.5, 0.72, 1], spilt: [1.7, 1.05, 0.95], sacks: [1.5, 0.95, 0.75], skip: [2.2, 1.3, 1.5], cartons: [1.6, 1, 1.25],
  pallets: [1.7, 0.85, 1.3], tyres: [0.95, 0.9, 0.8], mattress: [1.5, 0.6, 1.8], armchair: [1.15, 1.05, 1.1], drum: [0.8, 0.8, 1], chiller: [1.15, 0.75, 1.1], ladder: [0.7, 0.6, 2.8],
};

/** A zinc dustbin standing at (x, z): ribbed, handled, its lid on, gone, or pushed up by what's inside. */
function bin(p: NoirParts, rng: Rng, x: number, z: number, lid = rng.next()) {
  const g = p.solid.surf(SURF.plain), r = 0.265 * rng.range(0.94, 1.05), h = rng.range(0.68, 0.76), c = rng.pick([ZINC, ZINC, 0x596160, 0x4d5a52]);
  g.prism(x, z, 0.02, h, r * 0.94, 9, c, 0, Math.PI * 2, false);
  for (const [y, t, k] of [[0.02, 0.05, ZINC_LO], [h * 0.36, 0.035, ZINC_HI], [h * 0.68, 0.035, ZINC_HI], [h - 0.045, 0.05, ZINC_LO]] as const) g.prism(x, z, y, y + t, r, 9, k);
  const a = rng.range(0, Math.PI);
  for (const s of [0, Math.PI]) {
    const hx = x + Math.cos(a + s) * r, hz = z + Math.sin(a + s) * r;
    g.box(hx - 0.035, h * 0.72, hz - 0.035, hx + 0.035, h * 0.8, hz + 0.035, IRON, true);
  }
  if (lid < 0.5) {
    g.prism(x, z, h, h + 0.05, r + 0.035, 9, ZINC_HI);
    g.cone(x, z, h + 0.05, 0.08, r * 0.9, 9, ZINC);
    g.box(x - 0.08, h + 0.09, z - 0.02, x + 0.08, h + 0.15, z + 0.02, IRON);
    return;
  }
  // Too full for its lid.
  for (let i = 0, n = rng.int(2, 4); i < n; i++) {
    const b = rng.range(0, 6.28), q = rng.range(0, r * 0.5), s = rng.range(0.09, 0.17), bx = x + Math.cos(b) * q, bz = z + Math.sin(b) * q;
    if (rng.chance(0.4)) g.box(bx - s, h - 0.1, bz - s * 0.8, bx + s, h + rng.range(0.06, 0.2), bz + s * 0.8, rng.pick(CARD));
    else g.cone(bx, bz, h - 0.06, rng.range(0.16, 0.3), s * 1.5, 6, rng.pick([...SACK, 0xb0a68f]), b);
  }
  if (lid > 0.72) {
    // It leans against the side instead.
    const side = rng.chance(0.5) ? 1 : -1;
    para(g, [x + side * (r + 0.04), 0, z - r * 0.9], [side * 0.16, 0.5, 0], [side * 0.035, -0.01, 0], [0, 0, r * 1.8], ZINC_HI);
  }
}

/** A full sack, tied at the neck. */
function sack(p: NoirParts, rng: Rng, x: number, z: number, y = 0, k = 1) {
  const g = p.solid.surf(SURF.plain), c = rng.pick(SACK), r = rng.range(0.25, 0.34) * k, h = rng.range(0.3, 0.42) * k, a = rng.range(0, 1);
  g.prism(x, z, y, y + h * 0.5, r, 7, c, a, a + Math.PI * 2, false);
  g.cone(x, z, y + h * 0.5, h * 0.75, r, 7, c, a);
  g.cone(x, z, y + h * 1.05, h * 0.3, r * 0.32, 5, c, a + 0.4);
}

/** A carton: flaps open or shut, tape down the middle, sometimes with print on the side that shows. */
function carton(p: NoirParts, rng: Rng, x: number, y: number, z: number, w: number, d: number, h: number, open: boolean) {
  const g = p.solid.surf(SURF.plain), c = rng.pick(CARD), x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  g.box(x0, y, z0, x1, y + h, z1, c);
  if (open) {
    g.box(x0 + 0.02, y + h, z0 + 0.02, x1 - 0.02, y + h + 0.004, z1 - 0.02, 0x2d2117);
    const lift = rng.range(0.03, 0.13), f = d * 0.4;
    para(g, [x0, y + h, z1], [w, 0, 0], [0, 0.012, 0], [0, -lift, f], c);
    para(g, [x0, y + h, z0], [w, 0, 0], [0, 0.012, 0], [0, lift, -f * 0.5], c);
    para(g, [x1, y + h, z0], [f * 0.8, lift, 0], [0, 0.012, 0], [0, 0, d], c);
    para(g, [x0, y + h, z0], [-f * 0.7, -lift, 0], [0, 0.012, 0], [0, 0, d], c);
  } else g.box(x - 0.035, y + h, z0, x + 0.035, y + h + 0.006, z1, 0xa89468);
  if (w > 0.42 && rng.chance(0.75)) {
    const lw = Math.min(w * 0.8, h * 1.2);
    p.scrap.board(rng.pick(PRINT), [x - lw / 2, y + h / 2 - lw * 0.35, z1 + 0.008], [1, 0, 0], lw);
  }
}

function skip(p: NoirParts, rng: Rng) {
  const g = p.solid.surf(SURF.plain), c = rng.pick([0x2f4a3f, 0x364a52, 0x4d3a2c]), dark = 0x1f2b28, W = 1.0, full = rng.chance(0.6);
  // Splayed front and back, skids underneath.
  for (const x of [-0.8, 0.8]) g.box(x - 0.06, 0, 0.18, x + 0.06, 0.13, 1.02, IRON);
  for (const [x, n] of [[-W, -1], [W, 1]] as const) {
    const q: V3[] = [[x, 0.12, 0.22], [x, 0.12, 0.98], [x, 1.05, 1.2], [x, 1.22, 0.08]];
    if (n > 0) g.quad(q[1], q[0], q[3], q[2], c);
    else g.quad(q[0], q[1], q[2], q[3], c);
  }
  g.quad([-W, 0.12, 0.98], [W, 0.12, 0.98], [W, 1.05, 1.2], [-W, 1.05, 1.2], c);
  g.quad([W, 0.12, 0.22], [-W, 0.12, 0.22], [-W, 1.22, 0.08], [W, 1.22, 0.08], c);
  for (const x of [-0.72, 0, 0.72]) para(g, [x - 0.04, 0.14, 0.985], [0.08, 0, 0], [0, 0.88, 0.208], [0, -0.01, 0.045], dark);
  para(g, [-W - 0.03, 1.01, 1.17], [2 * W + 0.06, 0, 0], [0, 0.08, 0], [0, 0.01, 0.07], dark);
  for (const x of [-W - 0.1, W]) g.box(x, 0.72, 0.5, x + 0.1, 0.84, 0.78, IRON, true);
  // Rust where the paint has gone.
  for (let i = 0; i < 4; i++) {
    const x = rng.range(-0.9, 0.7), y = rng.range(0.16, 0.36);
    para(g, [x, y, 0.99 + (y - 0.12) * 0.237], [rng.range(0.1, 0.26), 0, 0], [0, 0.12, 0.028], [0, 0, 0.006], RUST);
  }
  p.scrap.quad([-0.62, 0.5, 1.085], [0.62, 0.5, 1.085], [0.62, 0.86, 1.17], [-0.62, 0.86, 1.17], scrapUV('skip'));
  const lid = (x0: number, x1: number, open: boolean) =>
    open ? para(g, [x0, 1.23, 0.07], [x1 - x0, 0, 0], [0, 0.62, -0.02], [0, 0.02, 0.03], dark) : para(g, [x0, 1.22, 0.06], [x1 - x0, 0, 0], [0, 0.035, 0], [0, -0.16, 1.18], dark);
  lid(-W, -0.02, rng.chance(0.35));
  lid(0.02, W, full);
  if (full) {
    g.box(0.04, 0.9, 0.12, W - 0.04, 1.06, 1.12, 0x241f1c);
    sack(p, rng, 0.34, 0.5, 0.98, 1);
    sack(p, rng, 0.72, 0.72, 0.95, 0.9);
    carton(p, rng, 0.66, 1.0, 0.36, 0.46, 0.36, 0.3, true);
  }
}

const write: Record<Clutter, (p: NoirParts, rng: Rng) => void> = {
  bins(p, rng) {
    const n = rng.int(2, 3), x0 = -0.3 * (n - 1);
    for (let i = 0; i < n; i++) bin(p, rng, x0 + i * 0.6 + rng.range(-0.03, 0.03), 0.36 + rng.range(-0.04, 0.05));
    if (n === 2) sack(p, rng, rng.chance(0.5) ? 0.62 : -0.62, 0.42, 0, 0.8);
  },
  spilt(p, rng) {
    const g = p.solid.surf(SURF.plain), s = rng.chance(0.5) ? 1 : -1;
    bin(p, rng, -s * 0.55, 0.36, 0.2);
    // The other one is on its side, with its insides out.
    const x0 = -s * 0.12, r = 0.26, y = r;
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9, b = ((i + 1) * Math.PI * 2) / 9, at = (t: number, x: number): V3 => [x, y + Math.sin(t) * r, 0.45 + Math.cos(t) * r];
      const x1 = x0 + s * 0.72;
      if (s > 0) g.quad(at(b, x0), at(b, x1), at(a, x1), at(a, x0), i % 3 ? ZINC : ZINC_HI);
      else g.quad(at(a, x0), at(a, x1), at(b, x1), at(b, x0), i % 3 ? ZINC : ZINC_HI);
      const c: V3 = [x0, y, 0.45], m: V3 = [x1 - s * 0.12, y, 0.45];
      if (s > 0) {
        g.tri(c, at(a, x0), at(b, x0), ZINC_LO);
        g.tri(m, at(b, x1), at(a, x1), 0x15171a);
        g.tri(m, at(a, x1), at(b, x1), 0x15171a);
      } else {
        g.tri(c, at(b, x0), at(a, x0), ZINC_LO);
        g.tri(m, at(a, x1), at(b, x1), 0x15171a);
        g.tri(m, at(b, x1), at(a, x1), 0x15171a);
      }
    }
    const things: ScrapId[] = ['bones', 'can', 'ball', 'page', 'beer', 'can', 'ball'];
    things.forEach((id, i) => p.scrap.lay(id, s * (0.56 + rng.range(0, 0.45)), 0.03 + i * 0.003, 0.5 + rng.range(-0.3, 0.5), id === 'page' ? 0.4 : id === 'beer' ? 0.32 : 0.24, rng.range(0, 6)));
  },
  sacks(p, rng) {
    for (const [x, z] of [[-0.45, 0.35], [0.06, 0.38], [0.52, 0.34], [0.24, 0.72]] as const) sack(p, rng, x + rng.range(-0.05, 0.05), z);
    sack(p, rng, -0.16, 0.36, 0.3, 0.85);
    p.scrap.lay('ball', -0.5, 0.03, 0.8, 0.26, 2);
  },
  skip,
  cartons(p, rng) {
    const s = rng.chance(0.5) ? 1 : -1;
    carton(p, rng, -s * 0.36, 0, 0.36, 0.72, 0.56, 0.5, false);
    carton(p, rng, s * 0.4, 0, 0.34, 0.56, 0.5, 0.42, rng.chance(0.5));
    carton(p, rng, -s * 0.28, 0.5, 0.32, 0.52, 0.42, 0.38, rng.chance(0.7));
    if (rng.chance(0.6)) carton(p, rng, s * 0.1, 0, 0.8, 0.4, 0.3, 0.26, true);
    // One has been flattened for later.
    para(p.solid, [s * 0.45 - 0.35, 0, 0.1], [0.7, 0, 0], [0, 0.95, -0.07], [0, 0.002, 0.03], rng.pick(CARD));
  },
  pallets(p, rng) {
    const g = p.solid.surf(SURF.wood), c = rng.pick(WOOD);
    const slats = (o: V3, up: V3, out: V3, n: number) => {
      for (const x of [-0.56, 0, 0.5]) para(g, [o[0] + x, o[1], o[2]], [0.07, 0, 0], up, [out[0] * 0.09, out[1] * 0.09, out[2] * 0.09], c);
      for (let i = 0; i < n; i++) {
        const t = i / n, lie = [up[0] / n * 0.7, up[1] / n * 0.7, up[2] / n * 0.7] as const;
        para(g, [o[0] - 0.58, o[1] + up[1] * t + out[1] * 0.09, o[2] + up[2] * t + out[2] * 0.09], [1.18, 0, 0], lie, [0, out[1] * 0.025, out[2] * 0.025], i % 3 ? c : WOOD[0]);
      }
    };
    if (rng.chance(0.5)) {
      // Leaning on the wall.
      slats([0, 0, 0.34], [0, 1.12, -0.26], [0, 0.22, 0.97], 6);
      slats([0.12, 0, 0.5], [0, 1.12, -0.26], [0, 0.22, 0.97], 6);
    } else for (let i = 0, n = rng.int(2, 4); i < n; i++) slats([rng.range(-0.05, 0.05), i * 0.145 + 0.01, 0.06], [0, 0, 0.74], [0, 1, 0], 5);
    g.surf(SURF.plain);
  },
  tyres(p, rng) {
    const g = p.solid.surf(SURF.plain);
    for (let i = 0, n = rng.int(2, 4); i < n; i++) {
      const x = rng.range(-0.06, 0.06), z = 0.42 + rng.range(-0.05, 0.05), y = i * 0.185;
      g.prism(x, z, y, y + 0.18, 0.36, 10, i % 2 ? RUBBER : 0x1d1e21);
      g.prism(x, z, y + 0.18, y + 0.184, 0.2, 8, 0x08090a);
    }
    const lean: V3 = [0.3, 0, 0.16];
    if (rng.chance(0.4)) g.box(lean[0], 0, lean[2], lean[0] + 0.16, 0.7, lean[2] + 0.5, RUBBER);
  },
  mattress(p, rng) {
    const g = p.solid.surf(SURF.plain), c = rng.pick([0x9b927c, 0x8b8674]);
    // Slumped against the wall, ticking and stains to the street.
    para(g, [-0.62, 0, 0.36], [1.24, 0, 0], [0.05, 1.62, -0.28], [0, 0.03, 0.17], c);
    for (let i = 0; i < 5; i++) para(g, [-0.54 + i * 0.26, 0.01, 0.534], [0.06, 0, 0], [0.05, 1.6, -0.28], [0, 0.001, 0.007], 0x5d6d78);
    para(g, [-0.2, 0.5, 0.462], [0.42, 0.02, 0], [0.01, 0.4, -0.07], [0, 0.001, 0.01], 0x6d5a3c);
  },
  armchair(p, rng) {
    const g = p.solid.surf(SURF.plain), c = rng.pick([0x6a2f2c, 0x3f4d3a, 0x5b4a33]), hi = rng.pick([0x7b3a35, 0x4c5c46]);
    for (const [x, z] of [[-0.4, 0.2], [0.4, 0.2], [-0.4, 0.8], [0.4, 0.8]] as const) g.box(x - 0.035, 0, z - 0.035, x + 0.035, 0.12, z + 0.035, 0x2a1c14);
    g.box(-0.46, 0.12, 0.14, 0.46, 0.4, 0.88, c);
    para(g, [-0.46, 0.3, 0.12], [0.92, 0, 0], [0, 0.72, -0.07], [0, 0.02, 0.2], c);
    for (const x of [-0.52, 0.34]) g.box(x, 0.12, 0.14, x + 0.18, 0.64, 0.9, c);
    g.box(-0.32, 0.4, 0.3, 0.32, 0.5, 0.86, hi);
    // It has lost some stuffing, and a spring has got out.
    g.cone(0.12, 0.6, 0.5, 0.14, 0.12, 6, 0xb9ae92);
    beam(g, [0.12, 0.6, 0.6], [0.2, 0.82, 0.62], 0.02, 0x8d9290);
  },
  drum(p, rng) {
    const g = p.solid.surf(SURF.plain), seed = rng.range(0.03, 0.05);
    g.prism(0, 0.4, 0, 0.86, 0.29, 10, 0x4a2c1f, 0, Math.PI * 2, false);
    for (const y of [0.02, 0.3, 0.58, 0.82]) g.prism(0, 0.4, y, y + 0.04, 0.31, 10, RUST);
    g.prism(0, 0.4, 0.7, 0.74, 0.28, 10, 0x120c0a);
    for (const [x, z, t] of [[-0.1, 0.34, 0.4], [0.08, 0.46, -0.5], [0.02, 0.3, 0.1]] as const) beam(g, [x, 0.7, z], [x + t * 0.35, 1.06, z + t * 0.2], 0.055, 0x3c2a1c);
    // Alight from dusk, for whoever is out; it shows through the holes punched in the side.
    const fire = tags.window(seed, 2, true);
    p.lit(-0.15, 0.74, 0.25, 0.15, 0.8, 0.55, 0xff5a1c, fire);
    p.glow.light(fire).cone(0.02, 0.42, 0.78, 0.34, 0.13, 5, 0xff8a2c);
    p.glow.cone(-0.09, 0.36, 0.78, 0.22, 0.08, 5, 0xffb347);
    for (const x of [-0.12, 0, 0.12]) for (const y of [0.16, 0.44]) p.lit(x - 0.025, y, 0.4 + 0.278, x + 0.025, y + 0.05, 0.4 + 0.3, 0xff6a24, fire);
    p.emit(0, 0.6, 0.6, { color: 0xff7a30, tag: tags.neon(seed, 18.2, 6), pool: 4.2, power: 0.62, halo: 1 });
    p.steam(0, 1, 0.4, 0.2, 2.6, 0.22);
  },
  chiller(p, rng) {
    const g = p.solid.surf(SURF.plain), c = 0x787f7c;
    g.box(-0.5, 0, 0.1, 0.5, 0.1, 0.68, 0x5f5f5c);
    g.box(-0.46, 0.1, 0.12, 0.46, 0.98, 0.64, c);
    for (let y = 0.2; y < 0.9; y += 0.09) g.box(0.12, y, 0.64, 0.42, y + 0.035, 0.655, ZINC_LO);
    // The fan, behind its ring.
    const at = (a: number, r: number): V3 => [-0.16 + Math.cos(a) * r, 0.56 + Math.sin(a) * r, 0.655];
    for (let i = 0; i < 10; i++) {
      g.tri([-0.16, 0.56, 0.655], at((i * Math.PI) / 5, 0.25), at(((i + 1) * Math.PI) / 5, 0.25), i % 2 ? 0x1a1d1f : 0x2b3033);
    }
    beam(g, [0.5, 0.3, 0.3], [0.56, 0.3, 0], 0.05, IRON);
    if (rng.chance(0.6)) p.steam(0, 0.98, 0.38, 0.26, 2.2, 0.3);
  },
  ladder(p, rng) {
    const g = p.solid.surf(SURF.wood), c = rng.pick(WOOD);
    for (const x of [-0.22, 0.18]) para(g, [x, 0, 0.48], [0.05, 0, 0], [0, 2.7, -0.42], [0, 0.01, 0.07], c);
    for (let i = 1; i < 9; i++) if (i !== 5) g.box(-0.2, i * 0.3 - 0.02, 0.48 - i * 0.047, 0.2, i * 0.3 + 0.02, 0.53 - i * 0.047, c, true);
    g.surf(SURF.plain);
  },
};
export const writeClutter = (p: NoirParts, kind: Clutter, rng: Rng) => write[kind](p, rng);

/** Rubbish put out on the kerb for the morning, in a row along x and no deeper than a bin. */
export function kerbside(p: NoirParts, rng: Rng) {
  const n = rng.int(1, 3);
  for (let i = 0; i < n; i++) bin(p, rng, -0.62 + i * 0.58, rng.range(-0.02, 0.02));
  if (n < 3) sack(p, rng, 0.16 + n * 0.12, 0, 0, 0.8);
  if (n < 2 || rng.chance(0.4)) carton(p, rng, 0.76, 0, 0, 0.46, 0.4, 0.36, rng.chance(0.5));
}

/** The old heating main lets off steam through a striped stack. */
export function steamStack(p: NoirParts) {
  const g = p.solid.surf(SURF.plain), H = 2.1;
  g.prism(0, 0, 0, 0.1, 0.42, 10, 0x53575a);
  for (let i = 0; i < 6; i++) g.prism(0, 0, 0.1 + (i * H) / 6, 0.1 + ((i + 1) * H) / 6, 0.23, 10, i % 2 ? 0xb9b2a0 : 0xb4572a, 0, Math.PI * 2, i === 5);
  g.prism(0, 0, 0.1, 0.22, 0.27, 10, IRON);
  g.prism(0, 0, H + 0.1, H + 0.14, 0.2, 10, 0x0c0d0e);
  for (const a of [0.6, 2.7, 4.8]) beam(g, [Math.cos(a) * 0.4, 0.1, Math.sin(a) * 0.4], [Math.cos(a) * 0.22, 0.9, Math.sin(a) * 0.22], 0.04, IRON);
  p.steam(0, H + 0.2, 0, 0.5, 7, 0.8);
}

/** The cat from the posters: an ear and a half, looking down on everyone. */
export function cat(p: NoirParts, x: number, y: number, z: number) {
  const g = p.solid.surf(SURF.plain), c = 0x3c3e42;
  g.prism(x, z, y, y + 0.2, 0.12, 7, c, 0, Math.PI * 2, false);
  g.cone(x, z, y + 0.2, 0.16, 0.12, 7, c);
  g.box(x - 0.075, y + 0.27, z - 0.04, x + 0.075, y + 0.4, z + 0.09, c, true);
  g.cone(x - 0.05, z + 0.02, y + 0.4, 0.085, 0.035, 4, c);
  g.cone(x + 0.05, z + 0.02, y + 0.4, 0.04, 0.035, 4, c);
  beam(g, [x + 0.1, y + 0.03, z - 0.02], [x + 0.2, y - 0.2, z + 0.1], 0.04, c);
  for (const s of [-1, 1]) p.lit(x + s * 0.035 - 0.012, y + 0.33, z + 0.09, x + s * 0.035 + 0.012, y + 0.35, z + 0.096, 0xe8d060, tags.lamp(0.2));
}

// ------------------------------------------------------------------------------- up the wall

/**
 * A kitchen duct: a fan box low on the wall, a run along it if `from` isn't `x`, then straight up
 * past the roof at `top` to a cowl.
 */
export function duct(p: NoirParts, rng: Rng, from: number, x: number, low: number, top: number, steamy: boolean) {
  const g = p.solid.surf(SURF.plain), c = rng.pick([0x6d7573, 0x7b807a, 0x5e6667]), seam = 0x4d5555, W = 0.21, D = 0.36, end = top + rng.range(1.2, 1.7);
  if (from !== x) {
    const [a, b] = from < x ? [from, x + W] : [x - W, from];
    g.box(a, low, 0.04, b, low + 0.38, 0.04 + D, c, true);
    for (let s = a + 0.5; s < b - 0.3; s += 0.95) g.box(s, low - 0.02, 0.02, s + 0.05, low + 0.4, 0.06 + D, seam, true);
  }
  g.box(from - 0.32, low - 0.14, 0, from + 0.32, low + 0.5, 0.52, darker(c), true);
  for (let y = low - 0.04; y < low + 0.42; y += 0.1) g.box(from - 0.25, y, 0.52, from + 0.25, y + 0.04, 0.545, 0x2b3032, true);
  g.box(x - W, low, 0.04, x + W, end, 0.04 + D, c);
  for (let y = low + 0.9; y < end; y += 1.25) g.box(x - W - 0.025, y, 0.02, x + W + 0.025, y + 0.06, 0.06 + D, seam, true);
  // Straps back to the wall, and grease or rust down one side.
  for (let y = low + 1.6; y < top - 0.4; y += 2.6) g.box(x - W - 0.12, y, 0, x + W + 0.12, y + 0.05, 0.05, IRON, true);
  g.box(x + W - 0.1, low + 0.4, 0.04 + D, x + W - 0.02, low + rng.range(1.2, 2.6), 0.045 + D, RUST);
  // The cowl leans away from the wind.
  para(g, [x - W - 0.08, end + 0.12, -0.02], [2 * W + 0.16, 0, 0], [0, 0.05, 0], [0, 0.16, D + 0.16], seam);
  for (const k of [-W, W - 0.03]) g.box(x + k, end, 0.1, x + k + 0.03, end + 0.16, 0.14, seam);
  if (steamy) p.steam(x, end + 0.1, 0.22, 0.42, 4.6, 0.6);
}
const darker = (c: number) => ((c >> 1) & 0x7f7f7f) + 0x101212;

/** A cast-iron downpipe from a hopper under the roof to a shoe at the bottom. */
export function downpipe(p: NoirParts, x: number, top: number, z = 0.03, color = 0x2c3133) {
  const g = p.solid.surf(SURF.plain);
  para(g, [x - 0.16, top - 0.42, z], [0.32, 0, 0], [0, 0.3, 0], [0, 0, 0.24], color);
  g.box(x - 0.055, 0.22, z, x + 0.055, top - 0.4, z + 0.11, color);
  for (let y = 1.1; y < top - 0.6; y += 2.3) g.box(x - 0.085, y, z - 0.03, x + 0.085, y + 0.09, z + 0.13, 0x3c4244, true);
  para(g, [x - 0.06, 0.06, z + 0.22], [0.12, 0, 0], [0, 0.18, -0.22], [0, 0.07, 0.09], color);
}
