import type { V3 } from '../kit/geo';
import { tags } from './light';
import {
  BRASS, COPPER, IRON, LAMPLIGHT, arch, archWindow, balustrade, barrow, beam, bollard, clockFace, column, cornice, cresting, fan, flagpole,
  globeLamp, lantern, luggage, marquee, para, pigeons, planter, quoins, sash, shade, topiary, tyre, vault,
} from './masonry';
import { Face } from './parts';
import type { Stage } from './stage';
import { writeCar } from './street';
import { writeStreetProp } from './streetProps';
import { SURF } from './surface';
import { DOOR, doorUV, factoryUV, homeUV, shopUV } from './textures';

/**
 * Union Station: the place everyone in this story arrives at, and the one somebody has to leave
 * from. A great hall with a round window two storeys high, a clock tower you can see from the
 * docks, a platform under iron butterfly roofs, a footbridge over to Rustport House, and a
 * forecourt that never quite empties: cabs, flowers, chestnuts, telephones, and a clock to meet
 * under. The last train is at 11:52.
 *
 * Local space: x runs along the track (east), z = 0 is the middle of the track, the town is at +z.
 */

const BRICK = 0x94503a, STONE = 0xc9ba98, DARK = 0x9a8c70, SLAB = 0x8f8a7e, GREEN = 0x2d4a43;

/** The platform: its edge, its back, its ends and its height. */
export const PLATFORM = { edge: 1.66, back: 7.2, x0: -20.6, x1: 18.2, y: 0.65 } as const;
/** The footbridge: the middle of its deck, and how high people walk on it. */
export const BRIDGE = { x: -18.6, y: 5.5, south: 5.9, north: -5.2, foot: -11.6 } as const;
/** Where people step in and out: the hall's doors on both sides, the lunch room, the clock, the cabs. */
export const PLACES = {
  front: [-2.3, 0, 2.3] as const, frontZ: 14.75, back: [-3.2, 3.2] as const, backZ: 6.75,
  lunch: [12.1, 13.75] as const, clock: [4.6, 22.6] as const, cabs: [-13.9, 18.95] as const, paper: [-5.4, 16.9] as const,
} as const;

function greatHall({ p, g, signs }: Stage) {
  const front = new Face('+z', 14.4), back = new Face('-z', 6.8), W = 6.7, H = 10.2, warm = tags.underLamp(0.06, 0.5);
  // Granite plinth, brick walls, stone corners.
  g.surf(SURF.stone).box(-W - 0.1, 0, 6.7, W + 0.1, 0.75, 14.5, DARK);
  g.surf(SURF.brick).box(-W, 0.75, 6.8, W, H, 14.4, BRICK);
  g.surf(SURF.plain);
  // The round window: a stone arch, iron spokes like a wheel's, light behind it all night.
  for (const f of [front, back]) {
    const R = 4.15, cy = 5.05, glass = factoryUV(1);
    fan(p, f, 0, cy, R, R, 0.04, glass, warm, 18);
    p.pane(f.side, -R, R, cy - 0.95, cy, f.plane + f.sign * 0.04, [glass[0], glass[1], glass[2], glass[1] + (glass[3] - glass[1]) * 0.3], warm);
    g.surf(SURF.stone);
    arch(g, f, 0, cy, R, R, 0.62, 0.3, STONE, 18);
    arch(g, f, 0, cy, R + 0.62, R + 0.62, 0.16, 0.42, shade(STONE, 1.08), 18);
    for (const s of [-1, 1]) f.box(g, s * R, s * (R + 0.62), cy - 0.95, cy, 0, 0.3, STONE);
    f.box(g, -R - 0.75, R + 0.75, cy - 1.2, cy - 0.95, 0, 0.42, STONE, true);
    // Voussoirs, and a keystone with a winged wheel on it.
    for (let i = 1; i < 12; i++) {
      const a = (Math.PI * i) / 12, c = Math.cos(a), s = Math.sin(a), q = (r: number, o: number): V3 => f.at(f.right * c * r, cy + s * r, o);
      beam(g, q(R + 0.02, 0.315), q(R + 0.6, 0.315), 0.04, DARK);
    }
    f.box(g, -0.36, 0.36, cy + R - 0.1, cy + R + 0.95, 0.1, 0.55, STONE, true);
    g.surf(SURF.plain);
    for (let i = 1; i < 9; i++) {
      const a = (Math.PI * i) / 9, at = (r: number): V3 => f.at(Math.cos(a) * r, cy + Math.sin(a) * r, 0.09);
      beam(g, at(i % 3 ? 1.35 : 0), at(R), i % 3 ? 0.06 : 0.11, IRON);
    }
    arch(g, f, 0, cy, 1.3, 1.3, 0.1, 0.14, IRON, 12, 0.04);
    arch(g, f, 0, cy, 2.75, 2.75, 0.08, 0.12, IRON, 16, 0.04);
    f.box(g, -R, R, cy - 0.06, cy + 0.06, 0.04, 0.16, IRON, true);
    for (let x = -3.6; x < 3.7; x += 0.9) f.box(g, x - 0.03, x + 0.03, cy - 0.95, cy, 0.04, 0.1, IRON);
  }
  // The winged wheel itself, in gilt.
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * i) / 6, b = (Math.PI * (i + 1)) / 6, at = (t: number): V3 => [Math.cos(t) * 0.3, 9.62 + Math.sin(t) * 0.3, 14.98];
    beam(g, at(a), at(b), 0.08, BRASS);
    if (i % 3 === 0) beam(g, [0, 9.62, 14.98], at(a), 0.05, BRASS);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) beam(g, [s * 0.3, 9.5 + i * 0.1, 14.97], [s * (1.5 - i * 0.22), 9.62 + i * 0.2, 14.97], 0.085, i % 2 ? BRASS : shade(BRASS, 0.82));
  // Coupled columns on pedestals either side, carrying the entablature.
  for (const s of [-1, 1]) {
    g.surf(SURF.stone).box(s * 4.92, 0, 14.4, s * 6.72, 3.3, 15.25, STONE);
    for (const y of [0.72, 3.14]) g.box(s * 4.84, y, 14.4, s * 6.8, y + 0.16, 15.34, shade(STONE, 1.06), true);
    for (let y = 1.2; y < 3; y += 0.46) g.box(s * 4.9, y, 14.4, s * 6.74, y + 0.04, 15.27, DARK);
    for (const x of [5.34, 6.3]) column(g, s * x, 14.86, 3.3, 8.75, 0.29, STONE);
    g.surf(SURF.stone).box(s * 4.96, 8.75, 14.4, s * 6.72, 9.55, 15.18, STONE, true);
  }
  cornice(g, [-W, 6.8, W, 14.98], 9.55, 0.7, 0.42, STONE);
  // A stepped attic with the name over it in letters you can read from the harbour.
  g.surf(SURF.stone).box(-W + 0.2, H, 13.7, W - 0.2, 11.05, 14.7, STONE);
  g.box(-3.4, 11.05, 13.8, 3.4, 11.5, 14.6, STONE);
  g.surf(SURF.plain);
  signs.on('since', new Face('+z', 14.7), 0, 10.66, 8.4, 0.02);
  for (let i = 0; i <= 6; i++) {
    const x = -5.7 + i * 1.9, y = Math.abs(x) < 3.4 ? 11.5 : 11.05;
    beam(g, [x, y, 14.2], [x, 13.35, 14.2], 0.06, IRON);
    beam(g, [x, y, 13.7], [x, 12.9, 14.2], 0.045, IRON);
  }
  for (const y of [11.78, 13.3]) beam(g, [-5.85, y, 14.2], [5.85, y, 14.2], 0.06, IRON);
  signs.on('union', new Face('+z', 14.28), 0, 12.54, 11.6, 0, tags.lamp(0.02));
  p.emit(0, 12.4, 15.2, { color: 0xffd29a, tag: tags.lamp(0.02), pool: 0, power: 0, halo: 3 });
  // The vault over the waiting room, glazed along its crown.
  vault(p, [-5.95, 7.3, 5.95, 13.7], 9.9, 2.5, 0x3f4d52, 0.04, 6, 12);
  g.surf(SURF.brick).box(-W + 0.2, H, 6.9, W - 0.2, 11.0, 7.5, BRICK);
  // Finials on the corners.
  for (const s of [-1, 1]) {
    g.surf(SURF.stone).box(s * 5.4, H, 14.1, s * 6.6, 11.35, 15.1, STONE);
    g.prism(s * 6, 14.6, 11.35, 11.55, 0.3, 8, STONE);
    g.cone(s * 6, 14.6, 12.2, -0.5, 0.42, 8, STONE);
    g.cone(s * 6, 14.6, 12.2, 0.5, 0.42, 8, STONE);
  }
  g.surf(SURF.plain);

  // Three pairs of doors with lit transoms, under an iron and glass marquee.
  for (const x of PLACES.front) {
    p.pane('+z', x - 0.8, x + 0.8, 0.06, 2.5, 14.43, doorUV(DOOR.double), warm);
    p.pane('+z', x - 0.8, x + 0.8, 2.55, 3.1, 14.43, homeUV(1), warm);
    for (const s of [-1, 1]) front.box(g, x + s * 0.8, x + s * 0.94, 0, 3.15, 0, 0.16, BRASS);
    front.box(g, x - 0.94, x + 0.94, 2.46, 2.58, 0, 0.14, BRASS);
    for (const s of [-1, 1]) front.box(g, x + s * 0.1 - 0.02, x + s * 0.1 + 0.02, 1, 1.35, 0.03, 0.12, BRASS);
  }
  marquee(p, front, -4.6, 4.6, 3.36, 2.5, { wall: 1.1 });
  for (const x of PLACES.back) {
    p.pane('-z', x - 0.8, x + 0.8, 0.66, 3, 6.77, doorUV(DOOR.double), warm);
    for (const s of [-1, 1]) back.box(g, x + s * 0.8, x + s * 0.94, 0.6, 3.1, 0, 0.16, BRASS);
    back.box(g, x - 0.94, x + 0.94, 3, 3.14, 0, 0.18, BRASS);
  }
  signs.on('totrains', back, 0, 3.0, 3.1, 0.06);
  signs.on('tickets', back, -5.7, 2.6, 1.6, 0.06);
  for (const x of [-5.1, 5.1]) lantern(p, back, x, 2.1, 0.1);
  // Bronze lamps on the pedestals.
  for (const s of [-1, 1]) {
    const x = s * 5.82;
    g.prism(x, 15.5, 0, 0.3, 0.3, 8, IRON);
    lantern(p, new Face('+z', 15.26), x, 2.0, 0.04, { size: 0.19, pool: 3.4, power: 0.2 });
  }
}

function wings({ p, g, signs }: Stage) {
  const front = new Face('+z', 13.4), back = new Face('-z', 7), H = 5.1;
  for (const [x0, x1] of [[-15.4, -6.7], [6.7, 16]]) {
    g.surf(SURF.stone).box(x0 - 0.08, 0, 6.92, x1 + 0.08, 0.7, 13.48, DARK);
    g.surf(SURF.brick).box(x0, 0.7, 7, x1, H, 13.4, BRICK);
    g.surf(SURF.stone).box(x0 - 0.04, 0.98, 6.96, x1 + 0.04, 1.14, 13.44, STONE, true);
    cornice(g, [x0, 7, x1, 13.4], H - 0.1, 0.5, 0.34, STONE);
    g.surf(SURF.tar).box(x0 + 0.1, H + 0.4, 7.1, x1 - 0.1, H + 0.46, 13.3, 0x34383b);
    g.surf(SURF.plain);
    const outer = x0 < 0 ? x0 : x1;
    balustrade(g, [x0 + 0.2, 13.3], [x1 - 0.2, 13.3], H + 0.42, 0.62, STONE, 0.36, true);
    balustrade(g, [x0 + 0.2, 7.12], [x1 - 0.2, 7.12], H + 0.42, 0.62, STONE);
    if (outer > 0) balustrade(g, [outer - 0.14, 7.3], [outer - 0.14, 13.1], H + 0.42, 0.62, STONE);
    // A glazed lantern down the middle of the roof.
    const a = x0 + 1.4, b = x1 - 1.4, y = H + 0.44, sky = factoryUV(2);
    g.box(a, y, 9.4, b, y + 0.35, 11, IRON);
    for (const s of [-1, 1]) {
      const z = 10.2 + s * 0.8;
      p.win.light(tags.underLamp(0.12 + (a + 20) * 0.004, 0.4));
      if (s > 0) p.win.quad([a, y + 0.35, z], [b, y + 0.35, z], [b, y + 0.98, 10.2], [a, y + 0.98, 10.2], 0xffffff, sky);
      else p.win.quad([b, y + 0.35, z], [a, y + 0.35, z], [a, y + 0.98, 10.2], [b, y + 0.98, 10.2], 0xffffff, sky);
      for (let x = a; x <= b + 0.01; x += (b - a) / 7) beam(g, [x, y + 0.36, z], [x, y + 1, 10.2], 0.05, IRON);
    }
    beam(g, [a, y + 1, 10.2], [b, y + 1, 10.2], 0.1, IRON);
    for (const x of [a, b]) g.tri([x, y + 0.35, x === a ? 9.4 : 11], [x, y + 0.35, x === a ? 11 : 9.4], [x, y + 0.98, 10.2], IRON);
  }
  // West: somewhere to leave a suitcase, and the board everyone stands in front of.
  archWindow(p, front, -14.2, 1.3, 1.1, 2, tags.window(0.05, 1.3), STONE);
  p.pane('+z', -13.05, -10.95, 1.02, 2.72, 13.425, shopUV(4), tags.shop(0.2, 5, 1));
  front.box(g, -13.2, -10.8, 0.86, 1.02, 0, 0.5, 0x6a4a30, true);
  front.box(g, -13.2, -10.8, 2.72, 2.86, 0, 0.14, BRASS);
  for (const x of [-13.14, -12, -10.86]) front.box(g, x - 0.06, x + 0.06, 1.02, 2.72, 0, 0.1, BRASS);
  signs.on('luggage', front, -12, 3.24, 2.5, 0.06);
  for (const [i, x] of [-12.85, -11.2].entries()) luggage(g, x, 13.72, 1.02, i + 2);
  // The board: five trains, one of them anyone's last chance.
  front.box(g, -10.35, -7.05, 1.5, 3.96, 0, 0.22, 0x1d2427, true);
  front.box(g, -10.5, -6.9, 3.96, 4.08, 0, 0.5, GREEN, true);
  signs.on('departures', front, -8.7, 2.74, 3.1, 0.235, tags.venue(0.3));
  p.lit(-10.1, 3.9, 13.75, -7.3, 3.95, 13.84, LAMPLIGHT, tags.lamp(0.15));
  p.emit(-8.7, 1, 14.4, { color: LAMPLIGHT, tag: tags.lamp(0.15), pool: 3, power: 0.3, halo: 0.7 });
  // East: the lunch room, open until the last train and a while after it.
  const late = tags.shop(0.3, 5, 1);
  for (const x of [8.35, 10.45]) {
    p.pane('+z', x - 0.9, x + 0.9, 1.0, 3.0, 13.425, shopUV(1), late);
    for (const s of [-1, 1]) front.box(g, x + s * 0.9 - 0.05, x + s * 0.9 + 0.05, 0.9, 3.1, 0, 0.12, GREEN);
    front.box(g, x - 0.98, x + 0.98, 0.86, 1.0, 0, 0.22, GREEN, true);
  }
  const door = PLACES.lunch[0];
  p.pane('+z', door - 0.55, door + 0.55, 0.05, 2.5, 13.43, doorUV(DOOR.shop), late);
  for (const s of [-1, 1]) front.box(g, door + s * 0.55, door + s * 0.68, 0, 3.1, 0, 0.12, GREEN);
  front.box(g, 7.3, 12.78, 3.0, 3.14, 0, 0.3, GREEN, true);
  signs.on('lunch', front, 10, 3.84, 4.2, 0.1, tags.neon(0.4, 17.6, 1.2));
  front.box(g, 7.8, 12.2, 3.24, 3.3, 0.02, 0.12, IRON);
  p.emit(10, 2, 14.6, { color: 0x58d8d0, tag: tags.neon(0.4, 17.6, 1.2), pool: 4.6, power: 0.3, halo: 1.4 });
  archWindow(p, front, 14.4, 1.3, 1.2, 2, tags.window(0.08, 1.3), STONE);
  // Round the sides and along the platform.
  const side = new Face('+x', 16);
  for (const z of [8.6, 10.2, 11.8]) archWindow(p, side, z, 1.3, 0.95, 1.8, tags.window((z * 0.23) % 1, 1.2), STONE);
  for (const x of [-13.9, -11.6, 9, 11.4, 13.8]) archWindow(p, back, x, 1.5, 1.05, 1.7, tags.window((Math.abs(x) * 0.17) % 0.6, 1.3), STONE, { key: false });
  p.pane('-z', -9.4, -8.2, 0.66, 2.9, 6.975, doorUV(DOOR.green), tags.lamp(0.2));
  signs.on('waiting', back, -8.8, 3.25, 2.3, 0.05);
}

function clockTower({ p, g, signs }: Stage) {
  const cx = -17.4, cz = 10.5, r = 2, box = [cx - r, cz - r, cx + r, cz + r] as const;
  g.surf(SURF.stone).box(box[0] - 0.12, 0, box[1] - 0.12, box[2] + 0.12, 1, box[3] + 0.12, DARK);
  g.box(box[0] - 0.02, 1, box[1] - 0.02, box[2] + 0.02, 5.1, box[3] + 0.02, STONE);
  for (let y = 1.5; y < 5; y += 0.55) g.box(box[0] - 0.035, y, box[1] - 0.035, box[2] + 0.035, y + 0.05, box[3] + 0.035, DARK, true);
  cornice(g, box, 5, 0.5, 0.34, STONE);
  g.surf(SURF.brick).box(box[0] + 0.12, 5.4, box[1] + 0.12, box[2] - 0.12, 12.8, box[3] - 0.12, BRICK);
  quoins(g, [box[0] + 0.12, box[1] + 0.12, box[2] - 0.12, box[3] - 0.12], 5.5, 12.7, STONE);
  const faces = [new Face('+z', cz), new Face('-z', cz), new Face('+x', cx), new Face('-x', cx)];
  for (const [i, f] of faces.entries()) {
    const mid = i < 2 ? cx : cz, shaft = new Face(f.side, f.plane + f.sign * (r - 0.12)), head = new Face(f.side, f.plane + f.sign * (r + 0.2));
    // Slits up the stairs, with somebody's lamp in one of them.
    for (const [k, y] of [6.3, 8.3, 10.3].entries()) sash(p, shaft, mid, y, 0.5, 1.3, 6, tags.window(0.16 + i * 0.2 + k * 0.23, 0.9), STONE, 'flat', 0);
    // The clock stage: a stone frame, a dial a man could stand in.
    head.box(g, mid - 1.62, mid + 1.62, 13.1, 16.3, 0, 0.03, shade(STONE, 0.9));
    clockFace(p, head, mid, 14.7, 1.3, tags.underLamp(0.01, 0.26));
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) head.box(g, mid + a * 1.42 - 0.12, mid + a * 1.42 + 0.12, 14.7 + b * 1.42 - 0.12, 14.7 + b * 1.42 + 0.12, 0.05, 0.16, BRASS, true);
    // An open belfry, with a bell that's rung for the last train.
    const bell = new Face(f.side, f.plane + f.sign * 1.5);
    g.surf(SURF.stone);
    for (const s of [-1, 1]) bell.box(g, mid + s * 1.5, mid + s * 1.02, 17.0, 19, -0.5, 0, STONE);
    arch(g, bell, mid, 18.2, 1.02, 0.6, 0.3, 0, STONE, 8, -0.4);
    bell.box(g, mid - 1.5, mid + 1.5, 18.85, 19.1, -0.4, 0, STONE, true);
    g.surf(SURF.plain);
  }
  g.surf(SURF.stone).box(cx - r - 0.2, 12.8, cz - r - 0.2, cx + r + 0.2, 16.4, cz + r + 0.2, STONE);
  cornice(g, [cx - r - 0.1, cz - r - 0.1, cx + r + 0.1, cz + r + 0.1], 12.5, 0.4, 0.3, STONE, 0);
  cornice(g, [cx - r - 0.2, cz - r - 0.2, cx + r + 0.2, cz + r + 0.2], 16.35, 0.6, 0.42, STONE);
  balustrade(g, [cx - 2.1, cz + 2.1], [cx + 2.1, cz + 2.1], 16.95, 0.5, STONE);
  balustrade(g, [cx + 2.1, cz + 2.1], [cx + 2.1, cz - 2.1], 16.95, 0.5, STONE);
  g.cone(cx, cz, 17.3, 0.95, 0.62, 10, BRASS);
  g.prism(cx, cz, 18.2, 18.9, 0.06, 6, IRON);
  p.emit(cx, 14.7, cz + 2.6, { color: 0xffe0a0, tag: tags.lamp(0.01), pool: 0, power: 0, halo: 3.2 });
  // A copper spire, steep enough to shrug off the soot.
  g.box(cx - 1.75, 19.1, cz - 1.75, cx + 1.75, 19.35, cz + 1.75, shade(COPPER, 0.8), true);
  g.surf(SURF.slate).cone(cx, cz, 19.35, 5, 2.4, 4, COPPER, Math.PI / 4);
  g.surf(SURF.plain);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    beam(g, [cx + Math.cos(a) * 2.4, 19.35, cz + Math.sin(a) * 2.4], [cx, 24.35, cz], 0.12, shade(COPPER, 1.25));
  }
  g.prism(cx, cz, 24.2, 25.4, 0.05, 6, BRASS);
  g.prism(cx, cz, 24.5, 24.72, 0.16, 8, BRASS);
  beam(g, [cx - 0.55, 25.1, cz], [cx + 0.5, 25.1, cz], 0.05, BRASS);
  g.tri([cx + 0.45, 24.95, cz], [cx + 0.8, 25.1, cz], [cx + 0.45, 25.25, cz], BRASS);
  g.tri([cx + 0.45, 24.95, cz], [cx + 0.45, 25.25, cz], [cx + 0.8, 25.1, cz], BRASS);
  // A neon blade on the corner that faces the town.
  for (const y of [6.9, 10.6]) beam(g, [-15.5, y, 12.4], [-15.5, y, 13.5], 0.06, IRON);
  signs.board('trains', [-15.5, 8.75, 13.05], [0, 1], 0.94, tags.neon(0.2, 17.9, 6), 0.07);
  g.box(-15.56, 6.6, 12.6, -15.44, 10.9, 13.5, IRON, true);
  p.emit(-15.5, 6, 13.6, { color: 0xff4a34, tag: tags.neon(0.2, 17.9, 6), pool: 5, power: 0.42, halo: 1.8 });
  // The stationmaster's door at the foot, and a brass plate nobody reads.
  p.pane('+z', -17.95, -16.85, 0.05, 2.3, 12.65, doorUV(DOOR.green), tags.lamp(0.3));
  new Face('+z', 12.62).box(g, -18.1, -16.7, 2.3, 2.5, 0, 0.3, STONE, true);
  lantern(p, new Face('+z', 12.62), -16.35, 2.1, 0.33);
}

function platform(st: Stage) {
  const { p, g, signs } = st, { edge, back, x0, x1, y } = PLATFORM;
  g.surf(SURF.paving).box(x0, 0, edge, x1, y, back, SLAB);
  g.surf(SURF.stone).box(x0, y - 0.16, edge - 0.08, x1, y + 0.012, edge + 0.42, shade(STONE, 0.92), true);
  g.surf(SURF.paint).box(x0, y, edge + 0.5, x1, y + 0.016, edge + 0.6, 0xd6cba6);
  g.surf(SURF.paving);
  // Ramps off both ends, for barrows.
  para(g, [x0 - 2.4, -0.02, edge + 0.6], [2.4, y, 0], [0, 0.04, 0], [0, 0, back - edge - 0.6], SLAB);
  g.surf(SURF.plain);
  for (const x of [x0 - 0.05, x1 + 0.05]) for (const z of [edge + 0.1, back - 0.1]) g.box(x - 0.05, 0, z - 0.05, x + 0.05, y + 0.95, z + 0.05, IRON);
  beam(g, [x1 + 0.05, y + 0.9, edge + 0.1], [x1 + 0.05, y + 0.9, back - 0.1], 0.06, IRON);
  beam(g, [x1 + 0.05, y + 0.5, edge + 0.1], [x1 + 0.05, y + 0.5, back - 0.1], 0.05, IRON);

  // Butterfly roofs on iron trees: glass near the valley, lamps hung under every bay.
  const z = 4.45, reach = 2.1, low = 4.15, high = 4.75, from = -10.6, bays = 7, bay = (x1 - 0.4 - from) / bays;
  for (let i = 0; i <= bays; i++) {
    const x = from + i * bay;
    g.prism(x, z, y, y + 0.5, 0.15, 8, IRON);
    g.prism(x, z, y + 0.5, low, 0.085, 8, GREEN);
    g.prism(x, z, low - 0.7, low - 0.58, 0.14, 8, BRASS);
    for (const s of [-1, 1]) {
      beam(g, [x, low - 0.6, z], [x, high - 0.1, z + s * reach], 0.09, GREEN);
      for (let k = 1; k < 5; k++) beam(g, [x, low - 0.55 + k * 0.13, z + s * k * 0.36], [x, low + 0.02 + (high - low) * (k / 5.4), z + s * k * 0.36], 0.035, GREEN);
      beam(g, [x, low, z], [x, high, z + s * reach], 0.1, GREEN);
    }
    if (i === bays) break;
    for (const s of [-1, 1]) {
      const q = (a: number, k: number): V3 => [x + a * bay, low + (high - low) * k + 0.06, z + s * reach * k];
      const slab = (k0: number, k1: number, c: number) => {
        const o = q(0, k0), e = q(0, k1);
        para(g, o, [bay, 0, 0], [0, 0.05, 0], [0, e[1] - o[1], e[2] - o[2]], c);
      };
      slab(0.42, 1, 0x3b4547);
      p.win.light(tags.window((0.1 + i * 0.07) % 0.5, 1.4));
      const a = q(0, 0), b = q(1, 0), c = q(1, 0.42), d = q(0, 0.42);
      if (s > 0) p.win.quad(d, c, b, a, 0xffffff, factoryUV(1));
      else p.win.quad(a, b, c, d, 0xffffff, factoryUV(1));
      // Sawn boards along the eaves.
      for (let t = 0; t < 12; t++) {
        const xx = x + (bay * (t + 0.5)) / 12;
        g.box(xx - 0.1, high - 0.18 - (t % 2) * 0.07, z + s * (reach + 0.02) - 0.02, xx + 0.1, high + 0.12, z + s * (reach + 0.02) + 0.02, GREEN, true);
      }
    }
    const m = x + bay / 2, tag = tags.lamp((i * 0.29) % 0.4);
    beam(g, [m, low + 0.1, z], [m, 3.5, z], 0.03, IRON);
    g.cone(m, z, 3.34, 0.26, 0.34, 10, GREEN);
    p.lit(m - 0.11, 3.2, z - 0.11, m + 0.11, 3.35, z + 0.11, LAMPLIGHT, tag);
    p.emit(m, y + 0.2, z, { color: LAMPLIGHT, tag, pool: 4, power: 0.3, halo: 1.1 });
  }
  beam(g, [from, low, z], [x1 - 0.4, low, z], 0.14, GREEN);
  // Nameboards, benches, trolleys, and the mailbags nobody has signed for.
  for (const x of [-15.4, 10.4]) {
    for (const s of [-1.1, 1.1]) g.box(x + s - 0.05, y, 5.95, x + s + 0.05, y + 2.1, 6.05, IRON);
    signs.board('rustport', [x, y + 1.75, 6], [1, 0], 2.5, tags.underLamp(0.12, 0.6));
    g.box(x - 1.27, y + 1.5, 5.98, x + 1.27, y + 2.0, 6.02, IRON, true);
  }
  for (const x of [-7.2, 0, 8.2, 12.6]) st.put(x, y, 5.15, Math.PI, () => writeStreetProp(p, 'bench'));
  barrow(g, -12.3, 4.1, y, 1);
  barrow(g, 15.6, 4.4, y, 4, 0x7a2f26);
  barrow(g, 6.1, 6.1, y, 6);
  for (const [x, zz, c] of [[-13.9, 6, 0xb39a6a], [-13.4, 6.3, 0xa58b5c], [-13.6, 5.6, 0xbfa776]] as const) {
    g.prism(x, zz, y, y + 0.48, 0.24, 7, c);
    g.cone(x, zz, y + 0.48, 0.22, 0.2, 7, c);
  }
  for (const x of [1.3, 14.4]) luggage(g, x, 6.2, y, Math.round(Math.abs(x)));
  // A signal, forever undecided, and a water crane for the engines.
  g.prism(-21.6, 2.6, 0, 5.6, 0.08, 7, 0xd8d2c0);
  for (const [yy, c, k] of [[5.2, 0xc5382b, 0.12], [4.5, 0xd9a62e, -0.5]] as const) {
    para(g, [-21.6, yy, 2.52], [1.15, k, 0], [0, 0.22, 0], [0, 0, 0.04], c);
    p.lit(-21.75, yy - 0.06, 2.5, -21.55, yy + 0.16, 2.72, yy > 5 ? 0xff4a2c : 0x58e08a, tags.venue(yy));
  }
  beam(g, [-21.4, 0, 2.7], [-21.4, 5.6, 2.7], 0.035, IRON);
  g.prism(17.2, 2.35, y, 3.3, 0.16, 8, GREEN);
  beam(g, [17.2, 3.25, 2.35], [15.4, 3.45, 2.2], 0.17, GREEN);
  beam(g, [15.4, 3.4, 2.2], [15.32, 2.7, 2.18], 0.13, 0x2a2523);
  g.prism(17.2, 2.35, 3.3, 3.5, 0.22, 8, GREEN);
}

function footbridge({ p, g }: Stage) {
  const { x, y, south, north, foot } = BRIDGE, half = 0.85, deck = y - 0.12, floor = PLATFORM.y;
  // The deck over the line, between two lattice girders.
  g.surf(SURF.wood).box(x - half, deck, north - 0.85, x + half, y, south + 0.85, 0x6f5a42, true);
  g.surf(SURF.plain);
  for (const s of [-1, 1]) {
    const gx = x + s * half, at = (k: number, yy: number): V3 => [gx, yy, north - 0.85 + (south - north + 1.7) * k];
    const n = 9, end = s > 0 ? 1 / n : 0;
    beam(g, at(0, deck), at(1, deck), 0.11, GREEN);
    beam(g, at(end, y + 1.15), at(1 - end, y + 1.15), 0.11, GREEN);
    for (let i = 0; i < n; i++) {
      // Open where the stairs come up.
      if (s > 0 && (i === 0 || i === n - 1)) continue;
      beam(g, at(i / n, deck), at((i + 1) / n, y + 1.15), 0.05, GREEN);
      beam(g, at((i + 1) / n, deck), at(i / n, y + 1.15), 0.05, GREEN);
      beam(g, at(i / n, deck), at(i / n, y + 1.15), 0.07, GREEN);
    }
  }
  for (const z of [north, south]) {
    const base = z > 0 ? floor : 0, s = z > 0 ? 1 : -1;
    for (const dx of [-half, half]) for (const dz of [-0.7, 0.7]) {
      g.prism(x + dx, z + dz, base, deck, 0.09, 7, GREEN);
      g.prism(x + dx, z + dz, base, base + 0.3, 0.16, 7, IRON);
    }
    beam(g, [x - half, deck - 0.1, z - 0.7], [x + half, base + 1.6, z - 0.7], 0.05, GREEN);
    beam(g, [x + half, deck - 0.1, z - 0.7], [x - half, base + 1.6, z - 0.7], 0.05, GREEN);
    g.box(x - half, y, z + s * 0.82, x + half, y + 1.15, z + s * 0.86, GREEN);
    // Stairs down along the line.
    const n = 20, top = x + half, run = foot - top, rise = y - base;
    for (let i = 0; i < n; i++) {
      const sx = top + (run * i) / n, sy = y - (rise * (i + 1)) / n;
      g.surf(SURF.wood).box(sx, sy - 0.05, z - 0.66, sx + run / n + 0.05, sy, z + 0.66, 0x75604a, true);
    }
    g.surf(SURF.plain);
    for (const e of [-0.7, 0.7]) {
      beam(g, [top, y - 0.2, z + e], [foot, base + 0.05, z + e], 0.1, GREEN);
      beam(g, [top, y + 0.95, z + e], [foot, base + 1.05, z + e], 0.06, BRASS);
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        beam(g, [top + run * t, y - rise * t, z + e], [top + run * t, y - rise * t + 1, z + e], 0.045, GREEN);
      }
    }
    for (const t of [0.5]) for (const e of [-0.7, 0.7]) g.box(top + run * t - 0.06, base, z + e - 0.06, top + run * t + 0.06, y - rise * t - 0.2, z + e + 0.06, GREEN);
    const tag = tags.lamp(z > 0 ? 0.11 : 0.19);
    for (const dx of [-half]) {
      g.prism(x + dx, z + s * 0.84, y + 1.15, y + 2.2, 0.04, 6, IRON);
      p.lit(x + dx - 0.13, y + 2.2, z + s * 0.84 - 0.13, x + dx + 0.13, y + 2.5, z + s * 0.84 + 0.13, LAMPLIGHT, tag);
      g.cone(x + dx, z + s * 0.84, y + 2.5, 0.18, 0.2, 6, IRON);
    }
    p.emit(foot + 0.4, base, z, { color: LAMPLIGHT, tag, pool: 3.4, power: 0.28, halo: 1 });
  }
}

/** A four-faced clock on an iron post: where to meet somebody you aren't sure will come. */
function meetingClock({ p, g, signs }: Stage, x: number, z: number) {
  for (const [r, y0, y1] of [[1.5, 0, 0.16], [1.15, 0.16, 0.34]] as const) g.surf(SURF.stone).prism(x, z, y0, y1, r, 12, STONE);
  g.surf(SURF.plain).prism(x, z, 0.34, 1.15, 0.28, 8, GREEN);
  g.prism(x, z, 1.15, 1.3, 0.34, 8, BRASS);
  g.prism(x, z, 1.3, 4.1, 0.11, 10, GREEN);
  for (const y of [2.1, 3.1]) g.prism(x, z, y, y + 0.09, 0.17, 10, BRASS);
  for (const s of [-1, 1]) {
    beam(g, [x, 3.55, z], [x + s * 0.5, 4.1, z], 0.06, BRASS);
    beam(g, [x, 3.55, z], [x, 4.1, z + s * 0.5], 0.06, BRASS);
  }
  g.box(x - 0.62, 4.1, z - 0.62, x + 0.62, 4.25, z + 0.62, GREEN, true);
  g.box(x - 0.54, 4.25, z - 0.54, x + 0.54, 5.42, z + 0.54, GREEN);
  g.box(x - 0.64, 5.42, z - 0.64, x + 0.64, 5.54, z + 0.64, BRASS, true);
  g.cone(x, z, 5.54, 0.55, 0.8, 4, GREEN, Math.PI / 4);
  g.prism(x, z, 6.0, 6.45, 0.05, 6, BRASS);
  for (const f of [new Face('+z', z + 0.54), new Face('-z', z - 0.54), new Face('+x', x + 0.54), new Face('-x', x - 0.54)]) clockFace(p, f, f.side[1] === 'z' ? x : z, 4.84, 0.44, tags.underLamp(0.05, 0.34));
  signs.board('clock', [x, 3.78, z], [1, 0], 1.7, tags.underLamp(0.05, 0.5), 0.05);
  g.box(x - 0.86, 3.67, z - 0.04, x + 0.86, 3.89, z + 0.04, IRON, true);
  p.emit(x, 4.6, z, { color: 0xffdca0, tag: tags.lamp(0.05), pool: 5, power: 0.26, halo: 1.8 });
}

function cabRank(st: Stage) {
  const { p, g, signs } = st, YELLOW = 0xd39a24, z = 17.3;
  // A shelter where the drivers play cards.
  g.surf(SURF.wood).box(-19.6, 0, 13.9, -17.2, 1.0, 15.2, GREEN);
  g.surf(SURF.plain).box(-19.6, 1.0, 13.9, -17.2, 2.2, 14.0, GREEN);
  for (const x of [-19.55, -17.25]) for (const zz of [13.95, 15.15]) g.box(x - 0.06, 1, zz - 0.06, x + 0.06, 2.2, zz + 0.06, GREEN);
  p.pane('+z', -19.5, -17.3, 1.05, 2.15, 15.18, homeUV(9), tags.lamp(0.14));
  p.pane('+x', 14, 15.1, 1.05, 2.15, -17.23, homeUV(10), tags.lamp(0.14));
  g.surf(SURF.slate).cone(-18.4, 14.55, 2.2, 0.75, 1.75, 4, COPPER, Math.PI / 4);
  g.surf(SURF.plain).prism(-19.1, 14.3, 2.4, 3.2, 0.06, 6, IRON);
  p.steam(-19.1, 3.2, 14.3, 0.12, 1.6, 0.25);
  signs.on('taxi', new Face('+z', 15.2), -18.4, 2.38, 1.25, 0.06, tags.lamp(0.08));
  p.emit(-18.2, 0.5, 15.9, { color: LAMPLIGHT, tag: tags.lamp(0.14), pool: 3.6, power: 0.28, halo: 0.8 });
  for (const [i, x] of [-17.3, -13.35, -9.4].entries()) st.put(x, 0.0, z, i === 1 ? 0.02 : -0.015, () => {
    writeCar(p, YELLOW, i % 2 ? YELLOW : 0x1d1b1a);
    for (let k = 0; k < 16; k++) for (const s of [-1, 1]) g.box(-1.25 + k * 0.15, 0.615 + (k % 2) * 0.05, s * 0.765 - 0.012, -1.1 + k * 0.15, 0.665 + (k % 2) * 0.05, s * 0.765 + 0.012, 0x17150f);
    p.lit(-0.32, 1.38, -0.2, -0.08, 1.53, 0.2, 0xffe3a0, tags.lamp(i * 0.2));
    g.surf(SURF.plain);
  });
  for (const x of [-16, -11.9]) bollard(g, x, 15.95, GREEN);
  st.person(-16.1, 0, 15.5, 0.5, 'stand');
  st.person(-15.3, 0, 15.6, -1.3, 'sell');
}

function forecourt(st: Stage) {
  const { p, g, signs } = st;
  // One floor from the doors to the street: pale slabs, with bands of dark setts leading in.
  const floor = (x0: number, z0: number, x1: number, z1: number, x2: number, z2: number, x3: number, z3: number, y: number, c: number) => g.quad([x0, y, z0], [x1, y, z1], [x2, y, z2], [x3, y, z3], c);
  g.surf(SURF.paving);
  floor(-9.1, 26.5, 19.2, 25.2, 18.9, 14, -9.1, 14, 0.025, 0x7d776b);
  g.surf(SURF.setts);
  for (const x of [-3.9, -1.25, 1.25, 3.9]) floor(x - 0.28, 26.1 - x * 0.044, x + 0.28, 26.1 - x * 0.044, x + 0.28, 14.5, x - 0.28, 14.5, 0.032, 0x4a4c50);
  floor(-9.0, 19.45, 19.0, 19.45, 19.0, 19.15, -9.0, 19.15, 0.034, 0x4a4c50);
  floor(-9.0, 21.5, 19.1, 21.5, 19.1, 21.2, -9.0, 21.2, 0.034, 0x4a4c50);
  g.surf(SURF.plain);

  meetingClock(st, PLACES.clock[0], PLACES.clock[1]);
  for (const [i, [x, z]] of ([[-6.6, 18.9], [6.6, 18.9], [-6.6, 24], [10.6, 23.4], [16.6, 18.2], [-0.2, 24.3]] as const).entries()) globeLamp(p, x, z, 3.5, i % 2 ? 2 : 3, 0.05 + i * 0.11, { iron: GREEN });
  planter(g, -5.6, 22.6, -1.6, 23.7, STONE);
  for (const x of [-5, -3.6, -2.2]) topiary(g, x, 23.15, 0.45, GREEN, x === -3.6 ? 2 : 1);
  planter(g, 12, 21.95, 15.6, 23.05, STONE);
  for (const x of [12.6, 13.8, 15]) topiary(g, x, 22.5, 0.45, GREEN, x === 13.8 ? 2 : 1);

  // The newsstand, always first with it; the flower cart; chestnuts in a paper cone.
  const [nx, nz] = PLACES.paper;
  st.put(nx, 0, nz - 1.25, 0, () => writeStreetProp(p, 'stand'));
  st.person(nx - 0.4, 0, nz - 1.4, 0, 'sell', [5, 23.5]);
  flowers(st, 6.9, 16.1);
  chestnuts(st, 14.4, 20.4);
  shoeshine(st, 10.3, 14.7);
  // Three telephones in a row. One of them rings.
  for (const x of [13.6, 15.0, 16.4]) st.put(x, 0, 14.2, 0, () => writeStreetProp(p, 'callbox'));
  signs.on('phones', new Face('+z', 14.72), 15, 2.78, 2.1, 0);
  g.box(13.9, 2.56, 14.64, 16.1, 3.0, 14.7, IRON, true);
  // Benches under the windows and looking at the clock.
  for (const [x, z, turn] of [[-3.6, 24.4, 0], [2.0, 23.3, -Math.PI / 2 + 0.5], [13.8, 23.7, 0], [7.6, 22.8, Math.PI / 2 + 0.3], [-8, 22.6, Math.PI / 2]] as const) st.put(x, 0, z, turn, () => writeStreetProp(p, 'bench'));
  barrow(g, 3.9, 15.9, 0, 3);
  barrow(g, -6.9, 14.15, 0, 5, 0x7a2f26);
  for (const [x, z, k] of [[-4.3, 15.5, 1], [-8.3, 19.2, 4], [17.9, 17.3, 5], [-15.6, 15, 2]]) luggage(g, x, z, 0, k);
  for (const x of [-8.4, -5.9, 9.4, 12, 14.6, 17.2]) bollard(g, x, 26.0 - x * 0.044, GREEN);
  for (const [a, b] of [[-8.4, -5.9], [9.4, 12], [12, 14.6], [14.6, 17.2]]) for (let i = 0; i < 6; i++) {
    const at = (t: number): V3 => { const x = a + (b - a) * t; return [x, 0.62 - Math.sin(Math.PI * t) * 0.2, 26.0 - x * 0.044]; };
    beam(g, at(i / 6), at((i + 1) / 6), 0.035, IRON);
  }
  // A man with a board, and an opinion about the railway.
  st.put(17.2, 0, 22.2, 0.5, () => {
    beam(g, [0.34, 0.5, 0.1], [0.34, 2.0, 0.1], 0.04, 0x8b6a45);
    signs.board('prophet', [0.34, 2.3, 0.1], [1, 0], 0.62, tags.underLamp(0.2, 0.4));
  });
  st.person(17.2, 0, 22.2, 0.5, 'look', [9, 23.4]);
  pigeons(g, [[8.7, 0.03, 20.1, 0.4], [9.1, 0.03, 19.8, 2.1], [9.6, 0.03, 20.3, 3.6], [8.2, 0.03, 20.6, 5], [10.4, 0.03, 19.9, 1], [-1.6, 0.03, 18.2, 4.4], [-1.1, 0.03, 18.6, 0.9],
    [-8.6, 6.24, 13.3, 1.5], [-9.4, 6.24, 13.3, 4.6], [9.2, 6.24, 13.3, 1.4], [12.7, 6.24, 13.3, 1.7], [3.1, 11.5, 14.5, 1.6], [-0.8, 11.5, 14.5, 4.4], [4.9, 5.55, 22.6, 1]]);
  for (const x of [-12.4, 8.6]) p.steam(x, 5.9, 8, 0.18, 2.4, 0.35);
  // The drain in the middle breathes, as they all do here.
  p.steam(9.8, 0.05, 17.2, 0.3, 2.2, 0.3);
  flagpole(p, -6, 12.15, 14.6, 3.4, 'city', 1.35, [-1, 0.12]);
  flagpole(p, 6, 12.15, 14.6, 3.4, 'union', 1.35, [1, 0.12]);
}

function flowers(st: Stage, x: number, z: number) {
  const { p, g, signs } = st, blooms = [0xd8485a, 0xf0c04a, 0xf3ead8, 0xb65aa0, 0xe88a3c, 0xe9d7e6];
  st.put(x, 0, z, 0.12, () => {
    for (const s of [-0.72, 0.72]) tyre(g, s, 0.3, 0.46, 0.3, 0x3a2a20, 0.06);
    g.surf(SURF.wood).box(-1.1, 0.34, -0.5, 1.1, 0.6, 0.5, 0x3d6a58, true);
    for (let r = 0; r < 3; r++) {
      const y = 0.6 + r * 0.24, zz = 0.34 - r * 0.34;
      g.surf(SURF.wood).box(-1.1, 0.6, zz - 0.17, 1.1, y, zz + 0.17, 0x8b6a45);
      g.surf(SURF.plain);
      for (let i = 0; i < 7; i++) {
        const bx = -0.96 + i * 0.32, c = blooms[(i * 2 + r) % blooms.length];
        g.prism(bx, zz, y, y + 0.17, 0.1, 6, 0x7e8688);
        for (let k = 0; k < 5; k++) {
          const a = k * 1.26 + i, q = 0.085;
          g.cone(bx + Math.cos(a) * q, zz + Math.sin(a) * q, y + 0.36 + (k % 2) * 0.05, -0.2, 0.03, 4, 0x47683a);
          g.prism(bx + Math.cos(a) * q, zz + Math.sin(a) * q, y + 0.33 + (k % 2) * 0.05, y + 0.41 + (k % 2) * 0.05, 0.06, 5, c);
        }
      }
    }
    for (const s of [-1.05, 1.05]) beam(g, [s, 0.6, -0.48], [s, 2.2, -0.48], 0.05, 0x8b6a45);
    for (let i = 0; i < 8; i++) para(g, [-1.2 + i * 0.3, 2.2, -0.6], [0.3, 0, 0], [0, 0.04, 0], [0, -0.22, 1.25], i % 2 ? 0xe9dcbd : 0xb0455a);
    signs.on('flowers', new Face('+z', 0.66), 0, 1.86, 1.2, 0);
    g.box(-0.62, 1.71, 0.6, 0.62, 2.0, 0.65, 0x143c37, true);
    const tag = tags.shop(0.4, 6, 23.5);
    p.lit(-0.07, 1.6, 0, 0.07, 1.76, 0.14, LAMPLIGHT, tag);
    p.emit(0, 0.5, 0.6, { color: LAMPLIGHT, tag, pool: 2.6, power: 0.24, halo: 0.5 });
  });
  st.person(x + 1.55, 0, z + 0.1, -0.5, 'sell', [6, 23.5]);
}

function chestnuts(st: Stage, x: number, z: number) {
  const { p, g, signs } = st, tag = tags.shop(0.2, 10, 1);
  st.put(x, 0, z, -0.2, () => {
    for (const s of [-0.4, 0.4]) tyre(g, s, 0.26, 0.4, 0.26, 0x2c2320, 0.06);
    g.box(-0.62, 0.3, -0.36, 0.62, 0.92, 0.36, 0x8e3a24, true);
    g.box(-0.68, 0.92, -0.42, 0.68, 0.98, 0.42, BRASS, true);
    g.prism(-0.24, 0, 0.98, 1.18, 0.3, 10, 0x2a2523);
    p.glow.light(tag).prism(-0.24, 0, 1.1, 1.19, 0.25, 8, 0xff7a2c);
    for (let i = 0; i < 9; i++) g.box(-0.24 + Math.cos(i * 2.4) * 0.05 * (i % 4) - 0.035, 1.18, Math.sin(i * 2.4) * 0.05 * (i % 4) - 0.035, -0.17 + Math.cos(i * 2.4) * 0.05 * (i % 4), 1.24, Math.sin(i * 2.4) * 0.05 * (i % 4) + 0.035, 0x4a2a1c);
    for (let i = 0; i < 3; i++) g.cone(0.26 + i * 0.13, 0.1, 1.2, -0.22, 0.06, 6, 0xe9dcbd);
    g.prism(0.42, -0.24, 0.98, 2.1, 0.06, 7, IRON);
    g.cone(0.42, -0.24, 2.1, 0.14, 0.14, 7, IRON);
    for (const s of [-0.6, 0.6]) beam(g, [s, 0.95, -0.36], [s, 2.15, -0.36], 0.04, BRASS);
    for (let i = 0; i < 5; i++) para(g, [-0.75 + i * 0.3, 2.15, -0.5], [0.3, 0, 0], [0, 0.04, 0], [0, -0.16, 1.1], i % 2 ? 0xe9dcbd : 0xa33a2a);
    signs.on('chestnuts', new Face('+z', 0.375), 0, 0.62, 1.12, 0);
  });
  p.steam(x + 0.42, 2.25, z - 0.3, 0.16, 2.1, 0.5);
  p.emit(x - 0.2, 0.6, z + 0.5, { color: 0xff9a4a, tag, pool: 2.9, power: 0.34, halo: 0.7 });
  st.person(x + 0.1, 0, z - 0.8, 0, 'sell', [10, 1]);
}

function shoeshine(st: Stage, x: number, z: number) {
  const { g, signs } = st;
  st.put(x, 0, z, 0, () => {
    g.surf(SURF.wood).box(-0.6, 0, -0.5, 0.6, 0.36, 0.3, 0x5c3a26);
    g.box(-0.34, 0.36, -0.46, 0.34, 0.84, 0.06, 0x7a2a26);
    g.box(-0.36, 0.84, -0.5, 0.36, 1.62, -0.38, 0x7a2a26);
    g.surf(SURF.plain);
    for (const s of [-0.36, 0.36]) g.box(s - 0.05, 0.84, -0.46, s + 0.05, 1.08, 0.08, BRASS, true);
    for (const s of [-0.14, 0.14]) g.box(s - 0.06, 0.36, 0.14, s + 0.06, 0.5, 0.34, BRASS);
    for (const [k, c] of [0x2a2320, 0x6b3a20, 0x8f6a3a].entries()) g.prism(0.48, 0.1 - k * 0.14, 0.36, 0.44, 0.05, 6, c);
  });
  signs.on('shine', new Face('+z', z - 0.36), x, 1.94, 1.1, 0);
  g.box(x - 0.56, 1.82, z - 0.42, x + 0.56, 2.06, z - 0.375, IRON, true);
  st.person(x, 0.36, z - 0.1, 0, 'sit', [7, 22]);
  st.person(x, 0, z + 0.95, Math.PI, 'shine', [7, 22]);
}

export function unionStation(st: Stage) {
  greatHall(st);
  wings(st);
  clockTower(st);
  platform(st);
  footbridge(st);
  cabRank(st);
  forecourt(st);
  const { p, g } = st;
  // Iron cresting along the hall's ridge, against the smoke.
  cresting(g, [0, 12.42, 7.4], [0, 12.42, 13.5], 0.4, IRON, 0.6);
  // Tonight's paper either side of the doors, and what's left of last month's posters.
  for (const [id, x] of [['visit', -5.82], ['cruise', 5.82]] as const) p.bill(id, '+z', x, 1.1, 0.72, 15.28, 0, tags.underLamp(0.04));
  p.bill('farewell', '+z', -6.72 + -0.55, 2.6, 0.62, 13.43);
  for (const [id, x] of [['ferry', 15.65], ['lostcat', 15.6]] as const) p.bill(id, '+z', x, id === 'ferry' ? 2.9 : 1.9, 0.5, 13.43, 0.03);
  p.bill('book', '-z', 4.75, 1.9, 0.42, 6.96, -0.05);
  p.bill('stars', '-z', 6.1, 2.35, 0.75, 6.78);
}
