import type { PlanCourt } from '../../plan/types';
import type { Geo, V3 } from '../kit/geo';
import { tags } from './light';
import { beam, para, type NoirParts } from './parts';
import { SURF } from './surface';

const IRON = 0x262c30, WOOD = 0x835438, BRASS = 0xbc9053, BULB = 0xffbc6b;

/** Striped greengrocer's canvas, milk glass lamps and a drooping string of tungsten bulbs. */
function market(p: NoirParts) {
  const g = p.solid;
  const tag = tags.shop(0.46, 5, 23.5);
  for (const x of [-1.25, 4.61]) {
    for (const z of [-1.82, 0.84]) g.prism(x, z, 0, z > 0 ? 2.92 : 3.42, 0.057, 6, IRON);
    beam(g, [x, 3.4, -1.82], [x, 2.91, 1.17], 0.09, IRON);
  }
  for (let i = 0; i < 15; i++) {
    const x = -1.45 + 0.42 * i, color = i % 2 ? 0xd7b980 : 0x29625c;
    para(g, [x, 3.4, -1.93], [0.42, 0, 0], [0, 0.05, 0], [0, -0.49, 3.1], color);
    g.box(x, 2.69, 1.15, x + 0.42, 2.94, 1.2, color);
  }
  g.surf(SURF.wood).box(-1.28, 0, -1.85, 4.63, 0.92, -1.21, WOOD);
  // Paper sacks and tins on the shelf behind the two barrows.
  for (let i = 0; i < 11; i++) {
    const x = -1 + i * 0.51;
    g.surf(SURF.plain).box(x, 0.92, -1.66, x + 0.32, 1.23 + i % 3 * 0.1, -1.28, i % 2 ? 0x947142 : 0xc39c6b);
    g.box(x + 0.04, 1.01, -1.28, x + 0.28, 1.15, -1.27, i % 3 ? IRON : 0x822e22);
  }
  // The night clerk in a flat cap and a dark green apron.
  for (const x of [0.78, 1.03]) g.box(x - 0.08, 0, -0.87, x + 0.08, 0.8, -0.7, IRON);
  g.box(0.66, 0.62, -0.94, 1.15, 1.41, -0.63, 0xb19779);
  g.box(0.73, 0.55, -0.63, 1.09, 1.29, -0.6, 0x304746);
  g.box(0.78, 1.41, -0.88, 1.03, 1.69, -0.62, 0xbe8b65);
  g.prism(0.9, -0.72, 1.67, 1.73, 0.215, 8, IRON);
  g.prism(0.9, -0.76, 1.72, 1.82, 0.18, 8, 0x49423b);
  for (const x of [0.62, 1.19]) {
    beam(g, [x, 1.34, -0.77], [x, 1.01, -0.63], 0.13, 0xb19779);
    beam(g, [x, 1.02, -0.63], [x, 1.08, -0.37], 0.1, 0xbe8b65);
  }
  for (const x of [0.16, 3.14]) {
    g.surf(SURF.plain).prism(x, 0, 2.27, 3.13, 0.032, 6, IRON);
    g.cone(x, 0, 2.18, 0.2, 0.32, 10, 0x174640);
    p.lit(x - 0.08, 2.05, -0.08, x + 0.08, 2.18, 0.08, BULB, tag);
    p.emit(x, 2.07, 0, { tag, color: BULB, power: 0.4, pool: 3.6, halo: 0.45 });
  }
  for (const x of [-6.3, 6.3]) {
    g.prism(x, 2, 0, 5.2, 0.07, 8, IRON);
    g.prism(x, 2, 0, 0.28, 0.17, 8, BRASS);
    g.prism(x, 2, 5.13, 5.3, 0.11, 8, BRASS);
  }
  const cord = (i: number): V3 => [i * 0.7, 4.22 + 0.011 * i * i, 2];
  for (let i = -9; i < 9; i++) {
    beam(g, cord(i), cord(i + 1), 0.032, IRON);
    if (i === -9) continue;
    const [x, y, z] = cord(i);
    g.prism(x, z, y - 0.13, y, 0.043, 6, IRON);
    p.glow.light(tag).prism(x, z, y - 0.29, y - 0.12, 0.081, 8, i % 3 ? BULB : 0xff7441);
    if (i % 5 === 0) p.emit(x, y - 0.2, z, { tag, color: BULB, power: 0.29, pool: 3.8, halo: 0.44 });
  }
}

/** A late loading shift. Timber lean-to, corrugated canopy, wall lamps and gantry braces. */
function freight(p: NoirParts) {
  const g = p.solid;
  const tag = tags.lamp(0.35);
  g.surf(SURF.corrugated).box(-6.27, 0, -2.55, -0.66, 3.91, -2.41, 0x5f6159);
  para(g, [-6.45, 3.89, -2.78], [6.06, 0, 0], [0, 0.11, 0], [0, -0.74, 4.15], 0x784436);
  for (const x of [-6.13, -0.77]) {
    g.surf(SURF.wood).box(x - 0.1, 0, 0.8, x + 0.1, 3.26, 1, WOOD);
    beam(g, [x, 2.31, 0.91], [x, 3.48, -0.65], 0.15, WOOD);
    g.surf(SURF.plain).box(x - 0.13, 0, 0.77, x + 0.13, 0.54, 1.03, IRON);
  }
  g.box(-6.31, 2.98, 0.86, -0.6, 3.29, 1.03, IRON);
  for (const x of [-5.8, -1.15]) {
    g.box(x, 3.2, 1.05, x + 0.085, 4.65, 1.13, IRON);
    beam(g, [x, 4.4, 1.05], [x, 3.67, -0.91], 0.074, IRON);
  }
  g.box(-6.13, 3.58, 1.08, -0.77, 4.69, 1.18, IRON);
  p.lit(-4.75, 2.92, 0.68, -2.15, 3.06, 0.85, BULB, tag);
  p.emit(-3.45, 2.94, 0.65, { color: BULB, tag, pool: 5, power: 0.78, halo: 0.88 });
  // An enamel reflector picks out the truck against the sheds.
  g.surf(SURF.wood).prism(6.48, 1.33, 0, 5.61, 0.13, 8, WOOD);
  g.surf(SURF.plain);
  for (const y of [4.85, 5.42]) {
    g.box(6.4, y, 0.61, 6.56, y + 0.1, 2.05, IRON);
    for (const z of [0.72, 1.94]) g.prism(6.48, z, y + 0.08, y + 0.22, 0.064, 6, 0x799697);
  }
  beam(g, [6.48, 3.61, 1.33], [4.77, 4.51, 1.33], 0.094, IRON);
  g.box(4.14, 4.42, 1.27, 6.48, 4.54, 1.39, IRON);
  g.cone(4.18, 1.33, 4.2, 0.32, 0.44, 10, 0x25423e);
  p.lit(4.08, 4.02, 1.23, 4.28, 4.2, 1.43, 0xffdfad, tag);
  p.emit(4.18, 4.11, 1.33, { tag, color: 0xffdfad, power: 0.71, pool: 5.6, halo: 0.86, cone: true });
  lorry(g);
}

// Parked stake-bed lorry. Recessed radiator, split windscreen, wood rails and steel hubs.
export function lorry(g: Geo, paint = 0x49706b) {
  const glass = 0x24323c;
  g.box(0.36, 0.48, -1.8, 6.09, 0.86, 0.12, IRON);
  g.box(0.5, 0.8, -1.59, 1.84, 1.59, -0.1, paint);
  g.box(0.45, 0.86, -1.47, 0.51, 1.54, -0.22, IRON);
  for (let i = 0; i < 8; i++) g.box(0.437, 0.85, -1.4 + i * 0.15, 0.45, 1.52, -1.36 + i * 0.15, BRASS);
  g.box(1.72, 0.8, -1.87, 3.13, 2.51, 0.19, paint);
  for (const z of [-1.78, -0.78]) g.box(1.69, 1.65, z, 1.72, 2.39, z + 0.88, glass);
  g.box(1.58, 2.48, -1.94, 3.23, 2.6, 0.26, paint);
  for (const s of [-1, 1]) {
    const z = -0.84 + s * 1.04;
    g.box(1.84, 1.66, z - 0.025, 2.95, 2.36, z + 0.025, glass);
    g.box(2.68, 1.45, z - 0.06, 2.88, 1.5, z + 0.06, BRASS);
    g.box(1.77, 1.59, z - 0.04, 3.1, 1.65, z + 0.04, 0xc5ac76);
    g.box(1.75, 0.54, z - 0.19, 3.18, 0.64, z + 0.19, IRON);
    for (let i = 0; i < 6; i++) g.box(1.04 + i * 0.095, 1.21, z - s * 0.28, 1.1 + i * 0.095, 1.48, z - s * 0.32, IRON);
    g.box(0.41, 0.94, z - 0.19, 1.86, 1.09, z + 0.19, paint);
    g.box(0.48, 1.11, z - 0.13, 0.66, 1.37, z + 0.13, 0xd9b574);
    for (const x of [1.24, 5.05]) {
      const rim = (i: number, radius: number, depth: number): V3 =>
        [x + radius * Math.cos(i * Math.PI / 7), 0.48 + radius * Math.sin(i * Math.PI / 7), z + depth];
      for (let i = 0; i < 14; i++) {
        g.quad(rim(i, 0.46, -0.14), rim(i + 1, 0.46, -0.14), rim(i + 1, 0.46, 0.14), rim(i, 0.46, 0.14), 0x19191c);
        for (const r of [0.46, 0.23]) {
          const d = (r === 0.46 ? 0.14 : 0.15) * s;
          g.tri([x, 0.48, z + d], rim(i, r, d), rim(i + s, r, d), r === 0.46 ? 0x1d1c21 : 0x908575);
        }
      }
    }
    for (let i = 0; i < 4; i++) g.box(3.3 + i * 0.86, 0.86, z - 0.04, 3.38 + i * 0.86, 1.9, z + 0.04, paint);
    for (const y of [1, 1.31, 1.62]) g.surf(SURF.wood).box(3.25, y, z - 0.02, 6.06, y + 0.23, z + 0.02, WOOD);
    g.surf(SURF.plain);
  }
  g.surf(SURF.wood).box(3.21, 0.84, -1.9, 6.09, 0.97, 0.22, WOOD);
  g.box(5.97, 0.97, -1.88, 6.06, 1.85, 0.2, WOOD);
}

export function writeCourt(p: NoirParts, kind: PlanCourt['kind']) {
  const g = p.solid;
  g.surf(SURF.setts).box(-6.93, 0, -3.17, 6.93, 0.035, 3.17, kind === 'market' ? 0x796758 : 0x50494a);
  g.surf(SURF.plain);
  if (kind === 'market') market(p);
  else freight(p);
  g.surf(SURF.plain);
}
