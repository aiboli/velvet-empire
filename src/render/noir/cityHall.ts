import type { Geo, V3 } from '../kit/geo';
import { tags } from './light';
import {
  BRASS, IRON, LAMPLIGHT, archWindow, balustrade, beam, bollard, column, cornice, dome, flagpole, globeLamp, lantern, para, pigeons,
  planter, quoins, railings, sash, shade, steps, topiary,
} from './masonry';
import { Face } from './parts';
import type { Stage } from './stage';
import { writeCar } from './street';
import { SURF } from './surface';
import { DOOR, doorUV, homeUV } from './textures';

/**
 * City Hall: six columns, a copper dome over the council chamber and a seal nobody can read,
 * looking down a flight of steps at Founders Circle. Behind the limestone there's a plain brick
 * annex where the town keeps its records, and keeps them from the town. Dale Purdy's banner hangs
 * from the balcony all year; there is always an election somewhere.
 *
 * Local space: the steps face Lantern Street (+z).
 */

const LIME = 0xc6b893, DARK = 0x8f846b, BRICK = 0x7d4a38, PATINA = 0x4f8873, GILT = 0xc9a050;
const W = 6.2, BACK = -9.5, FRONT = 4.6, BASE = 1.9, EAVES = 9.6;
/** The middle of the dome. */
const DX = 0, DZ = -2.6;

function body({ p, g }: Stage) {
  // A rusticated basement with barred windows: permits, pencils, the paper shredder.
  g.surf(SURF.stone).box(-W - 0.14, 0, BACK, W + 0.14, BASE, FRONT + 0.14, DARK);
  for (const y of [0.5, 0.97, 1.44]) g.box(-W - 0.165, y, BACK, W + 0.165, y + 0.045, FRONT + 0.165, shade(DARK, 0.66), true);
  g.box(-W - 0.22, BASE - 0.14, BACK, W + 0.22, BASE + 0.04, FRONT + 0.22, LIME, true);
  g.box(-W, BASE, BACK, W, EAVES, FRONT, LIME);
  const east = new Face('+x', W), west = new Face('-x', -W), back = new Face('-z', BACK);
  // Corner pavilions a hand's breadth proud of the walls.
  for (const s of [-1, 1]) for (const [a, b] of [[1.9, FRONT + 0.22], [BACK - 0.1, BACK + 2.6]]) g.surf(SURF.stone).box(s * (W - 2.1), BASE, a, s * (W + 0.22), EAVES, b, LIME);
  quoins(g, [-W - 0.22, BACK - 0.1, W + 0.22, FRONT + 0.22], BASE + 0.1, EAVES - 0.2, shade(LIME, 1.06), 0.46);
  let n = 3;
  for (const f of [east, west]) {
    for (const z of [-5.9, -4.2, -2.5, -0.8, 0.9]) {
      archWindow(p, f, z, BASE + 0.75, 0.95, 1.85, tags.window((n++ * 0.61803) % 1, 0.75), LIME, { uv: homeUV(n % 8) });
      sash(p, f, z, BASE + 5.0, 0.9, 1.5, n, tags.window((n++ * 0.61803) % 1, 0.75), LIME, 'none');
      f.box(g, z - 0.36, z + 0.36, 0.62, 1.32, 0.14, 0.17, 0x1b2024);
      for (let i = -2; i <= 2; i++) f.box(g, z + i * 0.14 - 0.015, z + i * 0.14 + 0.015, 0.6, 1.34, 0.17, 0.2, IRON);
    }
    const out = new Face(f.side, f.plane + f.sign * 0.22);
    for (const z of [3.35, -8.3]) {
      archWindow(p, out, z, BASE + 0.75, 1.15, 1.95, tags.window((n++ * 0.61803) % 1, 0.9), LIME);
      sash(p, out, z, BASE + 5.0, 1.05, 1.6, n, tags.window((n++ * 0.61803) % 1, 0.9), LIME, 'gable');
    }
  }
  // Either side of the porch. The mayor's is the one with the light on.
  const pav = new Face('+z', FRONT + 0.22);
  for (const s of [-1, 1]) {
    archWindow(p, pav, s * 5.15, BASE + 0.75, 1.15, 1.95, tags.window(0.31 + s * 0.2, 1), LIME);
    sash(p, pav, s * 5.15, BASE + 5.0, 1.05, 1.6, s > 0 ? 0 : 6, s > 0 ? tags.lamp(0.02) : tags.window(0.8, 0.7), LIME, 'gable');
  }
  for (const x of [4.4]) sash(p, back, x, BASE + 4.9, 0.95, 1.5, 2, tags.window(0.44, 0.6), LIME, 'none');
  cornice(g, [-W - 0.2, BACK - 0.08, W + 0.2, FRONT + 0.2], EAVES - 0.25, 0.85, 0.6, LIME, 0.46);
  g.surf(SURF.tar).box(-W, EAVES + 0.55, BACK + 0.1, W, EAVES + 0.64, FRONT, 0x3a3d3d);
  g.surf(SURF.plain);
  const r = W + 0.12, y = EAVES + 0.6;
  for (const s of [-1, 1]) {
    balustrade(g, [s * r, BACK + 0.1], [s * r, FRONT + 0.1], y, 0.78, LIME, 0.36, true);
    balustrade(g, [s * 4.4, FRONT + 0.12], [s * r, FRONT + 0.12], y, 0.78, LIME, 0.36, true);
    // Copper caps on the pavilions.
    g.surf(SURF.stone).box(s * (W - 1.7), y, 2.3, s * (W - 0.2), y + 0.9, 3.9, LIME);
    g.surf(SURF.slate).cone(s * (W - 0.95), 3.1, y + 0.9, 1.25, 1.2, 4, PATINA, Math.PI / 4);
    g.surf(SURF.plain).prism(s * (W - 0.95), 3.1, y + 2.0, y + 2.6, 0.05, 6, GILT);
  }
  balustrade(g, [-r, BACK + 0.1], [r, BACK + 0.1], y, 0.78, LIME);
  for (const [x, z] of [[-4.2, -7.4], [4.4, -6.6]]) {
    g.surf(SURF.brick).box(x - 0.6, y, z - 0.35, x + 0.6, y + 2, z + 0.35, BRICK);
    g.surf(SURF.stone).box(x - 0.7, y + 1.85, z - 0.45, x + 0.7, y + 2.05, z + 0.45, LIME, true);
    g.surf(SURF.plain);
    for (const dx of [-0.3, 0.1, 0.4]) g.prism(x + dx, z, y + 2.05, y + 2.45, 0.1, 6, 0x8a4a34);
  }
  // Whatever it is they burn in there at night, they burn a lot of it.
  p.steam(-4.1, y + 2.5, -7.4, 0.22, 3, 0.5);
}

function porch({ p, g, signs }: Stage) {
  const z0 = FRONT, col = 6.75, deep = 7.5, ent = 8.3, half = 4.35, warm = tags.underLamp(0.04, 0.5);
  g.surf(SURF.stone).box(-half, 0, z0, half, BASE, deep, DARK);
  g.surf(SURF.paving).box(-half + 0.05, BASE, z0, half - 0.05, BASE + 0.03, deep - 0.05, 0xa79b80);
  for (let i = 0; i < 6; i++) column(g, -3.75 + i * 1.5, col, BASE, ent, 0.36, LIME, 14);
  for (const s of [-1, 1]) g.surf(SURF.stone).box(s * 4.05, BASE, z0, s * 3.45, ent, z0 + 0.2, LIME);
  // The frieze, then the pediment with the seal of the city in it.
  g.surf(SURF.stone).box(-half + 0.1, ent, z0, half - 0.1, ent + 1.15, deep - 0.28, LIME, true);
  signs.on('cityhall', new Face('+z', deep - 0.28), 0, ent + 0.58, 7.6, 0.015, tags.underLamp(0.04, 0.2));
  cornice(g, [-half + 0.1, z0, half - 0.1, deep - 0.28], ent + 1.1, 0.4, 0.42, LIME, 0.4);
  const y = ent + 1.5, rise = 1.75, over = half + 0.34, fz = deep - 0.3;
  g.surf(SURF.stone).tri([-over + 0.3, y, fz], [over - 0.3, y, fz], [0, y + rise - 0.1, fz], shade(LIME, 0.86));
  for (const s of [-1, 1]) {
    beam(g, [s * over, y + 0.04, fz + 0.2], [0, y + rise + 0.06, fz + 0.2], 0.3, LIME);
    const a: V3 = [s * (over + 0.1), y + 0.12, fz + 0.4], b: V3 = [0, y + rise + 0.2, fz + 0.4], c: V3 = [0, y + rise + 0.2, z0 - 1.4], d: V3 = [s * (over + 0.1), y + 0.12, z0 - 1.4];
    g.surf(SURF.slate);
    if (s > 0) g.quad(a, d, c, b, PATINA);
    else g.quad(d, a, b, c, PATINA);
    g.surf(SURF.stone);
  }
  signs.on('seal', new Face('+z', fz), 0, y + 0.66, 1.2, 0.05, tags.underLamp(0.04, 0.5));
  // Justice and Commerce recline on either side of it, not looking at one another.
  for (const s of [-1, 1]) {
    const q = (x: number, yy: number, o = 0.12): V3 => [s * x, y + yy, fz + o];
    beam(g, q(2.9, 0.16), q(1.5, 0.24), 0.26, LIME);
    beam(g, q(1.55, 0.24), q(1.2, 0.68), 0.26, LIME);
    g.prism(s * 1.12, fz + 0.12, y + 0.74, y + 0.98, 0.12, 7, LIME);
    beam(g, q(1.3, 0.56), q(0.82, 0.5), 0.1, LIME);
    beam(g, q(2.9, 0.12), q(3.35, 0.1), 0.14, LIME);
  }
  // An eagle or possibly a gull, on the peak, its wings half open.
  const by = y + rise + 0.5, bz = fz + 0.15;
  g.box(-0.3, by - 0.4, bz - 0.25, 0.3, by, bz + 0.25, LIME);
  g.surf(SURF.plain);
  dome(g, 0, bz, by + 0.34, 0.2, 0.36, GILT, 8, null, 3);
  dome(g, 0, bz, by + 0.34, 0.2, -0.34, GILT, 8, null, 3);
  beam(g, [0, by + 0.6, bz + 0.03], [0, by + 0.84, bz + 0.12], 0.19, GILT);
  beam(g, [0, by + 0.82, bz + 0.18], [0, by + 0.74, bz + 0.34], 0.07, shade(GILT, 0.75));
  for (const s of [-1, 1]) {
    const q = (a: number, b: number, o: number): V3 => [s * a, by + b, bz - 0.04 - a * 0.16 + o];
    // Three rows of feathers, each a little shorter.
    for (const [a0, b0, a1, b1, a2, b2, a3, b3, c] of [[0.1, 0.56, 0.62, 0.98, 0.98, 0.5, 0.16, 0.02, 1], [0.12, 0.58, 0.64, 1.0, 0.84, 0.62, 0.17, 0.26, 1.16], [0.12, 0.6, 0.64, 1.02, 0.72, 0.8, 0.16, 0.44, 1.3]] as const) {
      const o = (c - 1) * 0.16, f = [q(a3, b3, o), q(a2, b2, o), q(a1, b1, o), q(a0, b0, o)];
      if (s > 0) g.quad(f[0], f[1], f[2], f[3], shade(GILT, c));
      else g.quad(f[1], f[0], f[3], f[2], shade(GILT, c));
      if (c === 1) {
        if (s > 0) g.quad(f[1], f[0], f[3], f[2], GILT);
        else g.quad(f[0], f[1], f[2], f[3], GILT);
      }
    }
  }

  // Three bronze doors, lit from inside, and the balcony for speeches.
  const wall = new Face('+z', z0);
  for (const x of [-2.25, 0, 2.25]) {
    p.pane('+z', x - 0.7, x + 0.7, BASE, BASE + 2.7, z0 + 0.03, doorUV(DOOR.double), warm);
    wall.box(g, x - 0.95, x + 0.95, BASE + 2.7, BASE + 2.95, 0, 0.3, LIME, true);
    for (const s of [-1, 1]) wall.box(g, x + s * 0.7, x + s * 0.88, BASE, BASE + 2.7, 0, 0.18, LIME);
    sash(p, wall, x, BASE + 3.9, 1.0, 1.7, 1, x ? tags.window(0.3 + x * 0.1, 0.8) : tags.lamp(0.1), LIME, 'none');
  }
  signs.on('people', wall, 0, BASE + 3.22, 5.6, 0.03, tags.underLamp(0.04, 0.3));
  g.surf(SURF.stone);
  wall.box(g, -1.3, 1.3, BASE + 3.45, BASE + 3.62, 0, 0.95, LIME, true);
  balustrade(g, [-1.2, z0 + 0.82], [1.2, z0 + 0.82], BASE + 3.62, 0.62, LIME, 0.28);
  for (const x of [-1.13, 1.13]) {
    const l = [x, BASE + 2.35, z0 + 1.0] as const;
    beam(g, [l[0], ent, l[2]], [l[0], l[1] + 0.4, l[2]], 0.03, IRON);
    p.lit(l[0] - 0.17, l[1] - 0.2, l[2] - 0.17, l[0] + 0.17, l[1] + 0.3, l[2] + 0.17, LAMPLIGHT, tags.underLamp(0.06, 0.5));
    g.box(l[0] - 0.2, l[1] + 0.3, l[2] - 0.2, l[0] + 0.2, l[1] + 0.4, l[2] + 0.2, BRASS, true);
    p.emit(l[0], BASE, l[2], { color: LAMPLIGHT, tag: tags.lamp(0.06), pool: 4.4, power: 0.32, halo: 1 });
  }
  // Lamps at the feet of the columns, which flatter them.
  for (let i = 0; i < 5; i++) p.lit(-3.12 + i * 1.5, BASE + 0.03, col - 0.4, -2.88 + i * 1.5, BASE + 0.1, col - 0.2, LAMPLIGHT, tags.underLamp(0.07, 0.7));

  // The steps, the sea lions and the globe lamps.
  steps(g, new Face('+z', deep), -3.45, 3.45, BASE, 0, 3.0, 11, LIME);
  for (const s of [-1, 1]) {
    g.surf(SURF.stone).box(s * 3.45, 0, deep, s * 4.35, 1.25, deep + 2.75, LIME);
    g.box(s * 3.38, 1.25, deep - 0.05, s * 4.42, 1.4, deep + 2.82, shade(LIME, 1.06), true);
    g.box(s * 3.45, 0, deep - 0.4, s * 4.35, BASE, deep + 0.5, LIME);
    seaLion(g, s * 3.9, 1.4, deep + 1.75, s);
    globeLamp(p, s * 3.9, deep + 0.1, 2.3, 3, 0.05, { y: BASE, pool: 4.6, power: 0.28, iron: 0x3c4a40 });
    beam(g, [s * 1.2, BASE + 0.75, deep + 0.1], [s * 1.2, 0.8, deep + 2.95], 0.05, BRASS);
    for (const t of [0, 0.5, 1]) beam(g, [s * 1.2, BASE * (1 - t), deep + 0.1 + 2.85 * t], [s * 1.2, BASE * (1 - t) + 0.78, deep + 0.1 + 2.85 * t], 0.04, BRASS);
  }
  g.surf(SURF.plain);
}

/** Couchant, whiskered, in limestone; one of them has a traffic cone's worth of pigeon on its nose. */
function seaLion(g: Geo, x: number, y: number, z: number, s: number) {
  const at = (a: number, b: number, c = 0): V3 => [x + c * s, y + b, z + a], C = shade(LIME, 1.05);
  g.surf(SURF.stone);
  beam(g, at(-0.85, 0.2), at(0.15, 0.3), 0.46, C);
  beam(g, at(0.05, 0.3), at(0.5, 0.95), 0.4, C);
  beam(g, at(0.48, 0.95), at(0.72, 1.14), 0.3, C);
  beam(g, at(0.7, 1.12), at(0.95, 1.1), 0.18, C);
  beam(g, at(-0.85, 0.16), at(-1.15, 0.1, 0.18), 0.16, C);
  beam(g, at(-0.85, 0.16), at(-1.15, 0.1, -0.18), 0.16, C);
  for (const c of [-0.28, 0.28]) beam(g, at(0.25, 0.42, c), at(0.5, 0.06, c * 1.4), 0.16, C);
  for (const c of [-1, 1]) for (const d of [0, 0.07]) beam(g, at(0.9, 1.1 - d, c * 0.08), at(0.96, 1.08 - d, c * 0.26), 0.015, C);
  g.surf(SURF.plain);
}

/** The drum, the dome and the lantern that's the first thing you see from the sea. */
function rotunda({ p, g }: Stage) {
  const y0 = EAVES + 0.6, n = 20, warm = tags.underLamp(0.05, 0.5);
  g.surf(SURF.stone).box(DX - 3.7, y0, DZ - 3.7, DX + 3.7, y0 + 1.5, DZ + 3.7, LIME);
  cornice(g, [DX - 3.7, DZ - 3.7, DX + 3.7, DZ + 3.7], y0 + 1.3, 0.35, 0.22, LIME, 0);
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    g.surf(SURF.stone).prism(DX + a * 3.1, DZ + b * 3.1, y0 + 1.65, y0 + 2.1, 0.34, 8, LIME);
    dome(g, DX + a * 3.1, DZ + b * 3.1, y0 + 2.1, 0.42, 0.55, LIME, 8, null, 3);
  }
  const drum = y0 + 1.6, top = drum + 3.9, R = 2.75;
  g.surf(SURF.stone).prism(DX, DZ, drum, drum + 0.5, R + 0.62, n, LIME);
  g.prism(DX, DZ, drum + 0.4, top, R, n, LIME, 0, Math.PI * 2, false);
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * (i + 0.5)) / n, c = Math.cos(a), s = Math.sin(a), r = R * Math.cos(Math.PI / n) + 0.03;
    const q = (t: number, y: number): V3 => [DX + c * r + s * t, y, DZ + s * r - c * t];
    if (i % 2) p.win.light(warm).quad(q(0.3, drum + 0.95), q(-0.3, drum + 0.95), q(-0.3, top - 0.75), q(0.3, top - 0.75), 0xffffff, homeUV(8));
    // A ring of columns round the gallery.
    if (i % 2 === 0) column(g, DX + c * (R + 0.38), DZ + s * (R + 0.38), drum + 0.5, top - 0.15, 0.15, LIME, 8);
  }
  g.surf(SURF.stone);
  for (const [y, r] of [[top - 0.2, 0.52], [top, 0.7], [top + 0.2, 0.84]]) g.prism(DX, DZ, y, y + 0.22, R + r, n, LIME);
  g.prism(DX, DZ, top + 0.4, top + 0.95, R + 0.2, n, LIME);
  g.surf(SURF.slate);
  dome(g, DX, DZ, top + 0.95, R + 0.12, 3.5, PATINA, n, shade(PATINA, 1.35), 8, 0.86);
  g.surf(SURF.plain);
  const l = top + 4.25;
  g.surf(SURF.stone).prism(DX, DZ, l, l + 0.35, 0.95, 12, LIME);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    g.prism(DX + Math.cos(a) * 0.7, DZ + Math.sin(a) * 0.7, l + 0.35, l + 1.75, 0.09, 6, LIME, 0, Math.PI * 2, false);
  }
  g.surf(SURF.plain);
  p.glow.light(tags.underLamp(0.01, 0.6)).prism(DX, DZ, l + 0.4, l + 1.65, 0.42, 8, 0xffd28a);
  p.emit(DX, l + 1, DZ, { color: 0xffd08a, tag: tags.lamp(0.01), pool: 0, power: 0, halo: 4 });
  g.prism(DX, DZ, l + 1.7, l + 1.92, 0.9, 12, LIME);
  dome(g, DX, DZ, l + 1.92, 0.78, 0.85, PATINA, 12, GILT, 4);
  g.prism(DX, DZ, l + 2.7, l + 3.2, 0.06, 6, GILT);
  flagpole(p, DX, l + 3, DZ, 2.6, 'city', 1.7, [0.95, 0.3], 0.045);
}

/** The annex: three floors of paper, with a lamp in the one window that's supposed to be dark. */
function records(st: Stage) {
  const { p, g, signs } = st, x0 = -W, x1 = 3.1, z0 = -18.3, z1 = BACK, H = 7.4;
  g.surf(SURF.stone).box(x0 - 0.06, 0, z0 - 0.06, x1 + 0.06, 0.9, z1, DARK);
  g.surf(SURF.brick).box(x0, 0.9, z0, x1, H, z1, BRICK);
  g.surf(SURF.stone).box(x0 - 0.08, 3.85, z0 - 0.08, x1 + 0.08, 4.02, z1, LIME, true);
  cornice(g, [x0, z0, x1, z1 + 0.2], H - 0.2, 0.5, 0.3, LIME, 0.5);
  g.surf(SURF.tar).box(x0 + 0.2, H + 0.3, z0 + 0.2, x1 - 0.2, H + 0.36, z1, 0x35383a);
  g.surf(SURF.plain);
  const east = new Face('+x', x1), west = new Face('-x', x0), back = new Face('-z', z0);
  const barred = (f: Face, s: number, y: number, seed: number, always = false) => {
    sash(p, f, s, y, 0.95, 1.5, seed, always ? tags.lamp(0.4) : tags.window((seed * 0.37) % 1, 0.35), LIME, 'none', 0);
    for (let i = -2; i <= 2; i++) f.box(g, s + i * 0.19 - 0.018, s + i * 0.19 + 0.018, y - 0.04, y + 1.54, 0.1, 0.14, IRON);
    for (const k of [0.3, 1.1]) f.box(g, s - 0.5, s + 0.5, y + k, y + k + 0.04, 0.1, 0.15, IRON);
  };
  let n = 1;
  for (const y of [1.5, 4.9]) {
    for (const z of [-17, -15.2, -13.4, -11.4]) {
      if (!(y < 2 && z === -13.4)) barred(east, z, y, n++, y > 2 && z === -15.2);
      barred(west, z, y, n++);
    }
    for (const x of [-4.9, -2.6, -0.4, 1.8]) barred(back, x, y, n++);
  }
  // Its own door, its own lamp, its own opening hours.
  p.pane('+x', -14, -12.8, 0.18, 2.6, x1 + 0.03, doorUV(DOOR.steel), tags.none);
  east.box(g, -14.2, -12.6, 0, 0.18, 0, 0.7, LIME);
  east.box(g, -14.25, -12.55, 2.6, 2.8, 0, 0.7, LIME, true);
  lantern(p, east, -12.4, 2.05, 0.42);
  signs.on('records', east, -13.4, 3.2, 2.6, 0.04);
  for (const z of [-16.6, -12]) {
    g.box(-2, H + 0.3, z - 0.5, -0.6, H + 1.05, z + 0.5, 0x6f777a);
    g.prism(-1.3, z, H + 1.05, H + 1.5, 0.3, 8, 0x565e61);
  }
  p.steam(-1.3, H + 1.5, -12, 0.2, 2, 0.35);
}

function grounds(st: Stage) {
  const { p, g, signs } = st;
  // The mayor's yard: a barrier that goes up for one car.
  g.surf(SURF.setts).quad([3.2, 0.025, -9.7], [7.1, 0.025, -9.7], [7.1, 0.025, -19], [3.2, 0.025, -19], 0x5c5d5f);
  g.surf(SURF.plain);
  railings(g, [6.6, -19], [6.6, -15.6], 1.5);
  railings(g, [6.6, -11.6], [6.6, -9.8], 1.5);
  for (const z of [-15.5, -11.7]) {
    g.surf(SURF.stone).box(6.35, 0, z - 0.25, 6.85, 1.75, z + 0.25, LIME);
    dome(g, 6.6, z, 1.75, 0.24, 0.3, LIME, 8, null, 3);
  }
  for (let i = 0; i < 9; i++) para(g, [6.56, 1.0, -15.2 + i * 0.4], [0.08, 0, 0], [0, 0.14, 0], [0, 0, 0.4], i % 2 ? 0xd8d0b8 : 0xa5382c);
  st.put(4.9, 0.02, -13.6, Math.PI / 2, () => {
    writeCar(p, 0x1c2a26, 0x1c2a26);
    for (const s of [-1, 1]) beam(g.surf(SURF.plain), [1.6, 0.8, s * 0.6], [1.6, 1.15, s * 0.6], 0.025, BRASS);
    p.scrap.hang('city', [1.6, 1.15, 0.6], [1.28, 1.13, 0.6], 0.2, { swing: 0.03, cols: 2, rows: 1, fold: 0.02, both: true });
  });
  signs.on('wet', new Face('+x', 3.1), -11.0, 1.5, 0.5, 0.2);
  st.person(5.6, 0, -11.0, 2.2, 'read', [7, 23]);

  // Flags, flower beds, the notices, and somebody with a question.
  for (const s of [-1, 1]) {
    flagpole(p, s * 5.55, 0.0, 7.5, 8.6, s < 0 ? 'city' : 'saint', 1.75, [0.96, 0.28], 0.065);
    g.surf(SURF.stone).prism(s * 5.55, 7.5, 0, 0.36, 0.42, 8, LIME);
    planter(g, s * 5.5 - 0.95, 5.35, s * 5.5 + 0.95, 6.05, LIME);
    for (const dx of [-0.5, 0.5]) topiary(g, s * 5.5 + dx, 5.7, 0.45, 0x3a4a40, 1);
  }
  const b = new Face('+z', 8.95);
  g.surf(SURF.plain).box(4.72, 0, 8.86, 4.8, 2.1, 8.94, IRON);
  g.box(5.88, 0, 8.86, 5.96, 2.1, 8.94, IRON);
  g.box(4.66, 0.75, 8.82, 6.02, 2.12, 8.94, 0x2c4a42, true);
  signs.on('hours', b, 5.34, 1.44, 0.98, 0.0);
  g.box(4.6, 2.12, 8.7, 6.08, 2.2, 9.1, 0x2c4a42, true);
  p.lit(4.8, 2.06, 8.97, 5.88, 2.1, 9.05, LAMPLIGHT, tags.underLamp(0.25, 0.7));
  for (const x of [-2.4, 0, 2.4]) bollard(g, x, 11.05, 0x3a4a40);
  for (const [x, z, key, turn] of [[-2.9, 11.0, 'money', 0.1], [2.75, 11.0, 'fogtax', -0.15]] as const) {
    st.put(x, 0, z, turn, () => {
      beam(g, [0.3, 0.75, 0.16], [0.3, 2.25, 0.16], 0.04, 0x8b6a45);
      signs.board(key, [0.3, 2.45, 0.16], [1, 0], 0.9, tags.underLamp(0.2, 0.4));
    });
    st.person(x, 0, z, turn, 'look', [8, 22]);
  }
  st.person(0, BASE + 0.03, 6.9, 0.1, 'stand');
  st.person(-1.5, BASE + 0.03, 7.0, 0.3, 'read', [8, 20]);
  pigeons(g, [[3.9, 2.56, 10.1, 0.3], [-0.6, 0.02, 11.6, 2.2], [0.1, 0.02, 11.9, 4.0], [0.5, 0.02, 11.5, 5.5], [-2.2, 11.62, 7.3, 1.5], [1.4, 11.9, 7.3, 4.5], [-5.2, EAVES + 1.5, 4.7, 1.3], [5.6, EAVES + 1.5, 4.7, 1.8], [2.6, 0.55, 10.3, 3]]);

  // Purdy, four metres tall.
  const x = -5.15;
  p.scrap.hang('purdy', [x - 1.35, 6.62, FRONT + 0.5], [x + 1.35, 6.62, FRONT + 0.5], 0.62, { swing: 0.03, cols: 6, rows: 1, fold: 0.03, tag: tags.underLamp(0.2, 0.35) }, 0.04);
  for (const e of [-1.35, 1.35]) p.wires.line([[x + e, 6.62, FRONT + 0.5], [x + e * 1.04, 6.9, FRONT + 0.24]], 0.02, IRON);
  p.bill('purdy', '+z', 0, 1.0, 0.01, -60);
}

export function cityHall(st: Stage) {
  body(st);
  porch(st);
  rotunda(st);
  records(st);
  grounds(st);
}
