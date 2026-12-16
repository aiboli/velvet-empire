import type { V3 } from '../kit/geo';
import type { LandmarkSign } from './landmarkSigns';
import { tags } from './light';
import { beam, Face, para, type NoirParts } from './parts';
import { SURF } from './surface';
import { DOOR, doorUV, factoryUV } from './textures';

const CREAM = 0xe5d2a4, TEAL = 0x20504e, COPPER = 0x47847a;
const RUST = 0xa4472c, IRON = 0x30383b, TIMBER = 0x654630, AMBER = 0xffbd62;

// Local coordinates shared by the ferry hall, the roller beds and the porters' animation.
export const PIER = { threshold: 7.49, deck: 0.08, hall: 4.95, berth: 15.48, roller: 0.34, lane: 0.64 };

/** Ferry hall on Dockside Row, with its own tide light and a timber passenger pier. */
export function writeQuayHouse(p: NoirParts, sign: LandmarkSign): void {
  const g = p.solid;
  const lamp = tags.lamp(0.31);
  const ridge = -1.8;
  g.surf(SURF.stone).box(-6.9, 0, -3.9, 3.3, 0.58, 3.9, 0x777269);
  g.surf(SURF.clap).box(-6.8, 0.58, -3.8, 3.2, 5.2, 3.8, CREAM);
  for (const s of [-1, 1]) {
    // Standing seams run from the ridge to the gutters.
    para(g.surf(SURF.corrugated), [ridge, 7.65, -4.19], [s * 5.42, -2.6, 0], [0, 0.18, 0], [0, 0, 8.38], RUST);
    g.surf(SURF.plain);
    for (let i = 0; i <= 8; i++) {
      const z = i * 1.03 - 4.12;
      beam(g, [ridge, 7.84, z], [ridge + s * 5.42, 5.24, z], 0.08, 0x733528);
    }
    const side = s < 0 ? '-x' : '+x';
    for (const z of [-2.45, 0, 2.45]) {
      p.pane(side, z - 1.07, z + 1.07, 2.6, 4.35, ridge + s * 5.03, factoryUV(1), lamp);
      g.box(ridge + s * 5, 2.41, z - 1.17, ridge + s * 5.15, 2.6, z + 1.17, TEAL);
    }
    const f = new Face(s > 0 ? '+z' : '-z', s * 3.8);
    g.surf(SURF.clap).tri(f.at(ridge - s * 5, 5.2), f.at(ridge + s * 5, 5.2), f.at(ridge, 7.65), TEAL);
    g.surf(SURF.plain);
    for (const x of [-6.74, -4, 0.4, 3.14]) f.box(g, x - 0.1, x + 0.1, 0, 5.23, 0, 0.17, TEAL);
    for (const x of [-5.36, 1.76]) {
      p.pane(f.side, x - 1.08, x + 1.08, 0.94, 2.7, s * 3.84, factoryUV(0), lamp);
      f.box(g, x - 1.18, x + 1.18, 0.8, 0.94, 0, 0.21, TEAL);
    }
    for (const x of [-2.85, -0.75])
      p.pane(f.side, x - 1.03, x + 1.03, 0.03, 3.2, s * 3.93, doorUV(s > 0 ? DOOR.loading : DOOR.double), tags.none);
    // Cast-iron canopy brackets, ticket-hall lamps, and enamel lettering.
    para(g, [-6.58, 3.46, s * 3.82], [9.56, 0, 0], [0, 0.14, 0], [0, -0.32, s * 1.87], TEAL);
    f.box(g, -6.6, 3, 3.06, 3.24, 1.86, 1.94, CREAM);
    for (const x of [-5.95, 2.35]) {
      g.prism(x, s * 5.45, 0, 3.23, 0.095, 8, IRON);
      beam(g, f.at(x, 2.26, 1.65), f.at(x, 3.4, 0.51), 0.11, IRON);
      p.lit(x - 0.17, 2.81, s * 5, x + 0.17, 3.15, s * 5.27, AMBER, lamp);
    }
    p.emit(ridge, 2.98, s * 5.52, { color: AMBER, tag: lamp, pool: 5, power: 0.66, halo: 1 });
    f.box(g, -6.88, 3.28, 3.76, 5.23, 0, 0.21, TEAL);
    sign('quay', f.side, -5.82, 2.22, 3.82, 5.16, s * 4.04);
    sign('anchor', f.side, -2.72, -0.88, 5.33, 7.17, s * 3.84);
    for (const x of [-6.8, 3.2]) beam(g, f.at(x, 5.24, 0.4), f.at(ridge, 7.66, 0.4), 0.17, CREAM);
  }
  g.box(-1.96, 7.76, -4.2, -1.64, 7.96, 4.2, 0x62372a);

  // A striped harbour light with a glazed lantern and a walk-around iron gallery.
  const tx = 5.12;
  g.surf(SURF.stone).prism(tx, 0, 0, 0.75, 2.02, 12, 0x777269);
  for (let i = 0; i < 5; i++) {
    const y = 0.75 + i * 1.77;
    g.prism(tx, 0, y, y + 1.77, 1.87 - i * 0.12, 12, i % 2 ? RUST : CREAM);
  }
  g.surf(SURF.plain).prism(tx, 0, 9.6, 9.96, 2.03, 12, IRON);
  p.glow.light(lamp).prism(tx, 0, 9.96, 12.09, 1.18, 8, AMBER);
  p.emit(tx, 11, 0, { color: AMBER, tag: lamp, pool: 7, power: 0.32, halo: 3.5 });
  const radial = (a: number, y: number, r: number): V3 => [tx + Math.cos(a) * r, y, Math.sin(a) * r];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    beam(g, radial(a, 9.94, 1.18), radial(a, 12.12, 1.18), 0.12, IRON);
    beam(g, radial(a, 9.94, 1.93), radial(a, 10.86, 1.93), 0.078, IRON);
    beam(g, radial(a, 10.86, 1.93), radial(a + Math.PI / 4, 10.86, 1.93), 0.08, IRON);
  }
  g.prism(tx, 0, 12.07, 12.25, 1.56, 8, IRON);
  g.cone(tx, 0, 12.25, 1.46, 1.6, 8, COPPER);
  g.prism(tx, 0, 13.6, 14.36, 0.07, 8, IRON);
  g.prism(tx, 0, 14.29, 14.52, 0.14, 8, 0xb69751);
  for (const s of [-1, 1]) {
    g.box(3.3, 2.3, s * 1.8, 6.94, 3.52, s * 2.06, TEAL);
    sign('pier', s > 0 ? '+z' : '-z', 3.35, 6.89, 2.32, 3.5, s * 2.09);
  }

  // Timber deck, banded piles and ropes hanging between them. Keep a clear central aisle.
  for (let i = 0; i < 23; i++) {
    const z = PIER.threshold + i * 0.37;
    g.surf(SURF.wood).box(-2.8, -0.16, z, 2.8, PIER.deck, z + 0.35, [0x907052, 0x836245, 0x997958][i % 3]);
  }
  for (const x of [-2.72, 2.72]) {
    g.box(x - 0.18, -0.43, 7.51, x + 0.18, -0.16, 16, TIMBER);
    for (let i = 0; i < 4; i++) {
      const z = 7.94 + i * 2.59;
      g.surf(SURF.wood).prism(x, z, -2.1, 1.22, 0.21, 8, TIMBER);
      g.surf(SURF.plain).prism(x, z, 1.01, 1.15, 0.225, 8, IRON);
      if (i === 3) {
        p.lit(x - 0.14, 1.22, z - 0.14, x + 0.14, 1.61, z + 0.14, AMBER, lamp);
        g.cone(x, z, 1.61, 0.17, 0.29, 8, TEAL);
        p.emit(x, 1.41, z, { color: AMBER, tag: lamp, pool: 4.9, power: 0.47, halo: 0.62 });
      } else {
        const sag: V3 = [x, 0.66, z + 1.295];
        beam(g, [x, 0.98, z], sag, 0.068, 0xc0a67d);
        beam(g, sag, [x, 0.98, z + 2.59], 0.068, 0xc0a67d);
      }
    }
  }
  for (const [x, z] of [[-1.84, 9.1], [-1.84, 10.5], [1.86, 13.5]]) {
    g.surf(SURF.wood).box(x - 0.56, 0.08, z - 0.55, x + 0.56, 1.14, z + 0.55, 0x9e744d);
    for (const s of [-1, 1]) beam(g, [x - 0.52, 0.14, z + s * 0.56], [x + 0.52, 1.08, z + s * 0.56], 0.11, 0xd4ac75);
    for (const dx of [-0.41, 0.41]) g.box(x + dx - 0.04, 0.09, z - 0.57, x + dx + 0.04, 1.16, z + 0.57, IRON);
  }
  g.surf(SURF.plain);
  // A waist lamp on one piling lights the central aisle on the night shift.
  p.lit(-2.83, 1.23, 10.42, -2.61, 1.56, 10.64, 0xffd295, lamp);
  g.cone(-2.72, 10.53, 1.56, 0.16, 0.24, 8, TEAL);
  p.emit(-2.72, 1.4, 10.53, { color: 0xffd295, tag: lamp, pool: 5.2, power: 0.58, halo: 0.6 });

  // Transverse rollers pass a case between the inbound and outbound lanes at each end.
  for (const z of [PIER.hall, PIER.berth]) {
    const floor = z === PIER.hall ? 0 : PIER.deck;
    const top = floor + PIER.roller;
    for (const x of [-1.01, 1.01]) g.box(x - 0.045, floor, z - 0.2, x + 0.045, top - 0.05, z + 0.2, IRON);
    for (const s of [-1, 1]) g.box(-1.07, top - 0.17, z + s * 0.18, 1.07, top - 0.035, z + s * 0.22, TEAL);
    for (let i = -7; i <= 7; i++) {
      const x = i * 0.14;
      g.box(x - 0.055, top - 0.09, z - 0.2, x + 0.055, top, z + 0.2, 0x928675);
    }
  }
}
