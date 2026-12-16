import type { Geo, V3 } from '../kit/geo';
import { tags } from './light';
import { beam, Face, para, type NoirParts } from './parts';
import { SURF } from './surface';
import { officeUV } from './textures';

export type StreetProp = 'callbox' | 'bench' | 'stand' | 'cart' | 'bike' | 'barrels';
const IRON = 0x293237, BRASS = 0xb58c4c, TEAL = 0x1d4846, TIMBER = 0x81523a, PAPER = 0xe6d7b0;
const AMBER = 0xffcf88, RED = 0x95372c;

function callbox(p: NoirParts) {
  const g = p.solid;
  const light = tags.lamp(0.34);
  g.box(-0.6, 0, -0.56, 0.6, 0.12, 0.56, IRON);
  g.box(-0.55, 0.12, -0.51, 0.55, 0.52, 0.51, TEAL);
  // Frosted side lights. The receiver, brass dial and coin slot show through the open door.
  for (const s of [-1, 1]) {
    const f = new Face(s === 1 ? '+x' : '-x', 0.54 * s);
    p.pane(f.side, -0.46, 0.46, 0.52, 2.04, f.plane, officeUV(1), light);
    for (const y of [0.51, 1.21, 1.77]) f.box(g, -0.5, 0.5, y, y + 0.055, 0, 0.04, TEAL);
    for (const z of [-0.47, 0, 0.47]) f.box(g, z - 0.046, z + 0.046, 0.1, 2.09, -0.06, 0.04, TEAL);
  }
  g.box(-0.55, 0.52, -0.51, 0.55, 2.04, -0.43, TEAL);
  g.box(-0.27, 1.01, -0.43, 0.27, 1.71, -0.19, IRON);
  g.box(-0.13, 1.16, -0.19, 0.13, 1.42, -0.16, BRASS);
  g.box(-0.12, 1.57, -0.19, 0.12, 1.61, -0.15, PAPER);
  g.box(-0.4, 1.16, -0.23, -0.31, 1.6, -0.12, IRON);
  for (const y of [1.1, 1.54]) g.box(-0.43, y, -0.31, -0.25, y + 0.13, -0.08, IRON);
  g.box(-0.59, 2.04, -0.54, 0.59, 2.38, 0.54, BRASS, true);
  p.lit(-0.5, 2.09, 0.54, 0.5, 2.33, 0.55, AMBER, light);
  g.box(-0.64, 2.38, -0.59, 0.64, 2.48, 0.59, TEAL);
  g.box(-0.53, 2.48, -0.49, 0.53, 2.58, 0.49, TEAL);
  p.emit(0, 2.04, 0, { color: AMBER, tag: light, pool: 2.6, power: 0.38, halo: 0.6 });
}

function bench(g: Geo) {
  for (const x of [-0.84, 0.84]) {
    beam(g, [x, 0, 0.28], [x, 0.72, 0.13], 0.085, IRON);
    beam(g, [x, 0, -0.21], [x, 1.04, -0.37], 0.08, IRON);
    for (const y of [0.39, 0.71]) g.box(x - 0.055, y, -0.36, x + 0.055, y + 0.07, 0.26, IRON);
  }
  g.surf(SURF.wood);
  for (let i = 0; i < 4; i++) {
    const z = i * 0.14 - 0.24;
    g.box(-1, 0.46, z, 1, 0.52, z + 0.117, TIMBER);
    g.box(-1, 0.58 + i * 0.13, -0.28 - i * 0.02, 1, 0.68 + i * 0.13, -0.22 - i * 0.02, TIMBER);
  }
  // A folded evening edition left on the seat.
  g.surf(SURF.plain).box(0.17, 0.52, -0.14, 0.57, 0.54, 0.15, PAPER);
  for (const z of [-0.1, -0.035]) g.box(0.2, 0.54, z, 0.54, 0.546, z + 0.03, IRON);
}

function newsstand(p: NoirParts) {
  const g = p.solid;
  const light = tags.shop(0.38, 5, 23.5);
  g.surf(SURF.wood).box(-1.33, 0, -0.82, 1.33, 0.92, 0.61, TEAL);
  g.box(-1.33, 0.92, -0.82, 1.33, 2.47, -0.62, TIMBER);
  g.surf(SURF.plain).box(-1.39, 0.9, -0.67, 1.39, 0.99, 0.68, BRASS);
  for (const x of [-1.28, 1.28]) {
    g.box(x - 0.07, 0.98, 0.38, x + 0.07, 2.26, 0.5, TEAL);
    beam(g, [x, 1.73, -0.63], [x, 2.22, 0.73], 0.065, IRON);
  }
  const covers = [PAPER, 0xc17543, 0x638290, 0xbaa56b, RED];
  for (let i = 0; i < 8; i++) {
    const x = -1.21 + i * 0.307;
    g.box(x, 0.99, -0.07, x + 0.27, 1.08 + (i % 3) * 0.05, 0.44, PAPER);
    for (let j = 0; j < 3; j++) {
      const y = 1.04 + j * 0.41;
      g.box(x, y, -0.62, x + 0.276, y + 0.38, -0.52, covers[(i + j * 2) % covers.length]);
      g.box(x + 0.025, y + 0.29, -0.52, x + 0.25, y + 0.33, -0.51, IRON);
    }
  }
  for (let i = 0; i < 11; i++) {
    const x = -1.43 + i * 0.26, color = i % 2 ? PAPER : RED;
    para(g, [x, 2.43, -0.9], [0.26, 0, 0], [0, 0.05, 0], [0, -0.29, 1.76], color);
    g.box(x, 1.96, 0.84, x + 0.26, 2.18, 0.88, color);
  }
  g.box(-1.32, 2.43, -0.82, 1.32, 2.99, -0.62, BRASS);
  p.lit(-1.1, 2.19, 0.15, 1.1, 2.25, 0.22, AMBER, light);
  p.emit(0, 2.19, 0.28, { color: AMBER, tag: light, pool: 3.2, power: 0.56, halo: 0.55 });
}

/** Wheels lie in the XY plane, with the axle parallel to the kerb normal. */
function wheel(g: Geo, x: number, z: number) {
  const rim = (i: number): V3 => [x + Math.cos(i * Math.PI / 6) * 0.322, 0.35 + Math.sin(i * Math.PI / 6) * 0.322, z];
  for (let i = 0; i < 12; i++) beam(g, rim(i), rim(i + 1), 0.052, IRON);
  for (let i = 0; i < 6; i += 2) beam(g, rim(i), rim(i + 6), 0.018, 0x948b7c);
}

function bike(g: Geo) {
  const rear: V3 = [-0.55, 0.35, 0], crank: V3 = [-0.08, 0.33, 0], post: V3 = [-0.24, 0.85, 0];
  const fork: V3 = [0.38, 0.82, 0];
  for (const x of [-0.55, 0.55]) wheel(g, x, 0);
  for (const [a, b] of [[rear, crank], [rear, post], [post, crank], [crank, fork], [post, fork]]) beam(g, a, b, 0.05, RED);
  beam(g, [0.55, 0.35, 0], [0.31, 1.04, 0], 0.055, BRASS);
  beam(g, [0.31, 1.04, -0.265], [0.31, 1.04, 0.265], 0.04, IRON);
  beam(g, crank, [0, 0.035, -0.23], 0.034, IRON);
  g.box(-0.39, 0.84, -0.086, -0.11, 0.93, 0.086, 0x643f2b);
  g.box(-0.85, 0.73, -0.12, -0.38, 0.77, 0.12, IRON);
  g.box(-0.79, 0.77, -0.11, -0.49, 0.89, 0.11, PAPER);
  beam(g, [-0.72, 0.76, 0], rear, 0.023, IRON);
}

function cart(g: Geo) {
  const greenGrocer = (g.matrix?.elements[12] ?? 0) % 2 < 1;
  const produce = greenGrocer ? [0x739344, 0xd47b26, 0xad2a23] : [0x833d56, 0x687f31, 0xe1ac5a];
  for (const z of [-0.6, 0.6]) wheel(g, -0.14, z);
  g.box(-0.2, 0.3, -0.65, -0.08, 0.42, 0.65, IRON);
  g.surf(SURF.wood).box(-1.07, 0.42, -0.51, 0.68, 0.65, 0.51, TIMBER);
  for (const z of [-0.44, 0.44]) {
    g.box(0.44, 0, z - 0.04, 0.52, 0.44, z + 0.04, TIMBER);
    g.box(-1.08, 0.58, z - 0.05, 1.11, 0.74, z + 0.05, 0xb78246);
  }
  for (let i = 0; i <= 3; i++) {
    const x = -1.06 + i * 0.57;
    g.surf(SURF.wood).box(x, 0.65, -0.42, x + 0.04, 0.8, 0.42, TIMBER);
    if (i < 3) {
      for (const dx of [0.16, 0.41]) for (const z of [-0.25, 0, 0.25]) {
        const y = 0.83 + (dx + z + i) % 0.08;
        g.surf(SURF.plain).prism(x + dx, z, 0.65, y, 0.105, 6, produce[i]);
        g.cone(x + dx, z, y, 0.07, 0.105, 6, produce[i]);
      }
      g.box(x + 0.26, 0.75, -0.4, x + 0.3, 1.11, -0.38, IRON);
      g.box(x + 0.14, 1.04, -0.39, x + 0.42, 1.22, -0.36, PAPER);
      for (const y of [1.08, 1.14]) g.box(x + 0.19, y, -0.36, x + 0.37, y + 0.02, -0.35, IRON);
    }
  }
}

function barrels(g: Geo) {
  for (const z of [-0.36, 0.36]) {
    g.surf(SURF.wood).prism(-0.55, z, 0, 0.94, 0.325, 10, TIMBER);
    for (const y of [0.05, 0.24, 0.67, 0.89]) g.surf(SURF.plain).prism(-0.55, z, y, y + 0.06, 0.35, 10, IRON);
  }
  g.surf(SURF.wood).box(-0.09, 0, -0.57, 0.96, 1, 0.57, 0xa97b48);
  for (const x of [0.06, 0.81]) g.box(x - 0.034, 0, -0.61, x + 0.034, 1.04, 0.61, 0x67432d);
  for (const z of [-0.62, 0.62]) beam(g, [0.07, 0.06, z], [0.84, 0.94, z], 0.083, 0xc19c65);
}

export function writeStreetProp(p: NoirParts, kind: StreetProp): void {
  const g = p.solid;
  const previous = g.surface;
  g.surf(SURF.plain);
  switch (kind) {
    case 'callbox': callbox(p); break;
    case 'bench': bench(g); break;
    case 'stand': newsstand(p); break;
    case 'cart': cart(g); break;
    case 'bike': bike(g); break;
    case 'barrels': barrels(g); break;
  }
  g.surf(previous);
}
