import type { Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import { BASE_Y } from '../layout';
import { xf } from '../props';
import { billSize } from './billArt';
import { lorry } from './courts';
import type { CurioSign } from './curioSigns';
import {
  GALV, IRON, PAINTS, RUBBER, STEEL, TIMBER, barbedFence, buoy, crate, drum, fallenDrum, forklift, gateLeaf, gull, handTruck,
  pallet, palletOfDrums, pallets, pot, reel, rope, sacks, scrap, shade, stain, tarped, tube, tyre, upturnedBoat, weeds, type Wire,
} from './dockGear';
import { dockCargo, dockCrane } from './harbour';
import { tags } from './light';
import { Face, beam, para, type NoirParts } from './parts';
import { SEA, freighter, hulk, lighter, smack, tug } from './ships';
import { SURF } from './surface';
import { DOOR, curioUV, doorUV, officeUV } from './textures';

/**
 * Harbour Quay as a working port. From west to east: the corner nobody looks after, the container
 * rows, the goods shed, Sorrel's office, the freight gate, the drum store, the ferry hall, more
 * containers, the main gate at the foot of Harbour Boulevard and the coal bunker. Inland there's a
 * wire fence along the footway; towards the water the apron belongs to the cranes, and the last
 * two metres to whoever walks the quay.
 *
 * Laid out by hand on the plan's own metres (x east, z south), so nothing lands on the walkers'
 * paths (z = 65.5, z = 79, and round the circle), the ferry hall or the porters' lane to the pier.
 */

/** The fence, the two rows of containers, the crane rails and the water's edge. */
const FENCE = 66.7, ROW_A = 68.25, ROW_B = 70.65, RAILS = [72.7, 77.3], EDGE = 80;
const WEST = -93, EAST = 57.6;
/** The circle at the foot of the boulevard, and the fence round it. */
const CIRCLE = { x: 30, z: 60, r: 11.2 };
const COOL = 0xd6ece4, WARM = 0xffc27a, FIRE = 0xff8a3a;

export function writeDockyard(p: NoirParts, cranes: readonly Pt[], craneColor: number, paints: readonly number[], cap: (at: Pt) => number) {
  const rng = new Rng(9091), g = p.solid;
  const home = xf(0, BASE_Y, 0);
  /** Draws something in its own frame, then comes back to the quay's. */
  const put = (x: number, z: number, turn: number, draw: () => void, y = 0, rx = 0, rz = 0) => {
    p.at(xf(x, BASE_Y + y, z, turn, rx, rz));
    g.surf(SURF.plain);
    draw();
    p.at(home);
    g.surf(SURF.plain);
  };
  /** The same notice on both sides of a board. */
  const notice = (key: CurioSign, x: number, z: number, y: number, w: number, h: number, tag = tags.none) => {
    g.box(x - w / 2 - 0.04, y - 0.04, z - 0.02, x + w / 2 + 0.04, y + h + 0.04, z + 0.02, IRON, true);
    p.board('+z', x - w / 2, x + w / 2, y, y + h, z + 0.035, curioUV(key), tag);
    p.board('-z', x - w / 2, x + w / 2, y, y + h, z - 0.035, curioUV(key), tag);
  };
  const lampAt = (x: number, y: number, z: number, pool: number, power: number, color = WARM, halo = 0.8) =>
    p.emit(x, y, z, { color, tag: tags.lamp(rng.next()), pool, power, halo });
  p.at(home);
  g.surf(SURF.plain);

  // ---------------------------------------------------------------- the quay itself
  // Coping stones, bollards with hawsers, tyres down the wall, ladders, and the cranes' rails.
  for (let x = -95.6; x < 59.2; x += 2.4) {
    g.surf(SURF.stone).box(x, 0, EDGE - 0.55, Math.min(59.5, x + 2.36), 0.03, EDGE + 0.06, rng.pick([0x77756e, 0x6c6a64, 0x827f76]));
  }
  g.surf(SURF.plain);
  const pier = (x: number) => x > -12.4 && x < -3.6;
  for (let x = -91, i = 0; x < 58; x += 7.4, i++) {
    if (!pier(x)) {
      g.prism(x, EDGE - 0.24, 0, 0.12, 0.25, 10, IRON);
      g.prism(x, EDGE - 0.24, 0.12, 0.44, 0.15, 10, IRON);
      g.prism(x, EDGE - 0.24, 0.44, 0.56, 0.23, 10, i % 3 ? 0xb9912f : 0x8f3026);
      if (i % 4 === 1) gull(g, x, 0.56, EDGE - 0.24, rng.range(0, 6));
    }
    for (const dx of [2.4, 4.9]) {
      if (pier(x + dx)) continue;
      const y = -0.42 + rng.range(-0.08, 0.08);
      tube(g, [x + dx, y, EDGE + 0.04], [x + dx, y, EDGE + 0.28], 0.38, 12, RUBBER, 0x202023);
      tube(g, [x + dx, y, EDGE + 0.2], [x + dx, y, EDGE + 0.29], 0.17, 10, 0x0d0d0f);
      beam(g, [x + dx, y + 0.3, EDGE + 0.16], [x + dx, 0.04, EDGE - 0.02], 0.035, 0x5a3322);
    }
  }
  for (const x of [-66.5, -20.5, 22, 50.4]) {
    for (const s of [-0.2, 0.2]) {
      beam(g, [x + s, SEA - 0.1, EDGE + 0.1], [x + s, 0.5, EDGE + 0.1], 0.05, 0x6e3a24);
      beam(g, [x + s, 0.5, EDGE + 0.1], [x + s, 0.45, EDGE - 0.35], 0.05, 0x6e3a24);
    }
    for (let y = SEA; y < 0.1; y += 0.26) beam(g, [x - 0.2, y, EDGE + 0.1], [x + 0.2, y, EDGE + 0.1], 0.04, 0x6e3a24);
  }
  for (const [a, b] of [[WEST + 1, -17.4], [2, EAST - 1]]) for (const z of RAILS) {
    g.box(a, 0, z - 0.14, b, 0.012, z + 0.14, 0x202226);
    g.box(a, 0, z - 0.04, b, 0.035, z + 0.04, 0x8a8d8c);
    for (const x of [a, b]) g.box(x - 0.14, 0, z - 0.25, x + 0.14, 0.62, z + 0.25, 0xb9912f);
  }

  // ---------------------------------------------------------------- the wire
  const fence = (a: readonly [number, number], b: readonly [number, number], state: (t: number) => Wire) => barbedFence(p, rng, a, b, state);
  const fresh = (): Wire => 'new';
  const mostly = (old: number) => (): Wire => (rng.chance(old) ? 'old' : 'new');
  fence([WEST, 78], [WEST, FENCE], t => (t > 0.18 && t < 0.42 ? 'down' : t > 0.6 && t < 0.8 ? 'torn' : 'old'));
  fence([WEST, FENCE], [-88, FENCE], () => 'old');
  fence([-82, FENCE], [-72, FENCE], t => (t < 0.25 ? 'torn' : t > 0.5 && t < 0.75 ? 'torn' : 'old'));
  fence([-72, FENCE], [-56, FENCE], t => (t < 0.35 ? 'old' : 'new'));
  fence([-56, FENCE], [-35, FENCE], fresh);
  fence([-29, FENCE], [-15.6, FENCE], mostly(0.2));
  fence([-15.6, FENCE], [-15.6, 72.4], fresh);
  fence([0, 72.4], [0, FENCE], fresh);
  fence([0, FENCE], [21.03, FENCE], t => (t > 0.45 && t < 0.58 ? 'torn' : rng.chance(0.3) ? 'old' : 'new'));
  const round = (x: number): readonly [number, number] => [x, CIRCLE.z + Math.sqrt(CIRCLE.r ** 2 - (x - CIRCLE.x) ** 2)];
  fence([21.03, FENCE], round(23.1), fresh);
  fence(round(23.1), round(25.5), fresh);
  fence(round(34.5), round(36.9), fresh);
  fence(round(36.9), [38.97, FENCE], fresh);
  fence([38.97, FENCE], [EAST, FENCE], mostly(0.3));
  fence([EAST, FENCE], [EAST, 78], mostly(0.5));
  // What the Harbour Office would like you to know, and Sorrel's lost property.
  for (const [x, id] of [[-58.5, 'gulls'], [-46, 'pier'], [-39, 'radios'], [5.5, 'pier'], [17.6, 'gulls'], [53, 'cargo']] as const) {
    const [w, h] = billSize(id), k = 0.72, t = (k * h) / w;
    g.box(x - k / 2 - 0.04, 1.6 - t / 2 - 0.04, FENCE - 0.02, x + k / 2 + 0.04, 1.6 + t / 2 + 0.04, FENCE + 0.02, 0x4a3a2a, true);
    for (const side of ['-z', '+z'] as const) p.bill(id, side, x, 1.6, k, FENCE + (side === '+z' ? 0.03 : -0.03));
  }
  for (const [x, key] of [[-90.4, 'trespass'], [-77, 'trespass'], [-64, 'trespass'], [-21, 'flammable'], [12, 'trespass'], [48, 'trespass']] as const) notice(key, x, FENCE, 1.05, 1.2, 0.8);

  // The west gate, chained up for years; the freight gate, open for business.
  for (const [x, turn] of [[-88, 0.05], [-82, Math.PI - 0.12]]) put(x, FENCE, turn, () => gateLeaf(p, 2.95, true));
  beam(g, [-85.2, 1.2, FENCE], [-84.8, 1, FENCE + 0.1], 0.07, STEEL);
  for (const [x, turn] of [[-35, -1.35], [-29, -1.8]]) put(x, FENCE, turn, () => gateLeaf(p, 2.9, false));
  put(-27.5, 68.15, 0, () => hut(p, rng));
  g.box(-29.25, 0, 67.3, -28.95, 1.0, 67.6, 0xb9912f);
  for (let i = 0; i < 8; i++) beam(g, [-29.1 - i * 0.28, 0.95 + i * 0.46, 67.45], [-29.1 - (i + 1) * 0.28, 0.95 + (i + 1) * 0.46, 67.45], 0.1, i % 2 ? 0xd8d0bc : 0x9a2f24);

  // The main gate: an iron gantry with the port's name, right down the middle of the boulevard.
  const gz = round(25.5)[1];
  for (const x of [25.5, 34.5]) {
    g.surf(SURF.brick).box(x - 0.42, 0, gz - 0.42, x + 0.42, 2.6, gz + 0.42, 0x6e3428);
    g.surf(SURF.stone).box(x - 0.52, 2.6, gz - 0.52, x + 0.52, 2.82, gz + 0.52, 0x8f8a80);
    g.surf(SURF.plain);
    for (const s of [-0.22, 0.22]) g.box(x + s - 0.06, 2.8, gz - 0.06, x + s + 0.06, 5.5, gz + 0.06, IRON);
    for (let y = 2.9; y < 5.3; y += 0.6) beam(g, [x - 0.22, y, gz], [x + 0.22, y + 0.5, gz], 0.045, IRON);
    g.prism(x, gz, 5.5, 5.68, 0.3, 8, IRON);
    p.lit(x - 0.16, 5.68, gz - 0.16, x + 0.16, 6, gz + 0.16, WARM, tags.lamp(0.2));
    g.cone(x, gz, 6, 0.18, 0.3, 8, IRON);
    lampAt(x, 2, gz, 5, 0.55);
  }
  for (const y of [4.1, 5.4]) g.box(25.5, y, gz - 0.07, 34.5, y + 0.12, gz + 0.07, IRON, true);
  notice('port', 30, gz, 4.26, 7, 1.1, tags.lamp(0.25));
  for (const x of [27.5, 30, 32.5]) for (const s of [-1, 1]) {
    beam(g, [x, 5.5, gz], [x, 5.75, gz + s * 0.8], 0.045, IRON);
    g.cone(x, gz + s * 0.85, 5.6, 0.16, 0.22, 8, 0x1d4846);
  }
  for (const [x, turn] of [[25.9, -1.3], [34.1, Math.PI + 1.3]]) put(x, gz + 0.3, turn, () => gateLeaf(p, 3.8, false, 2.4));
  put(37, 73.2, 0, () => hut(p, rng));

  // ---------------------------------------------------------------- cargo in rows
  const stack = (x: number, z: number, levels: number, turn = 0) => {
    const room = Math.max(1, Math.min(levels, Math.floor(cap({ x, y: z }) / 2.32)));
    dockCargo(p, { x, y: z }, turn, room, rng.pick(paints));
    p.at(home);
    g.surf(SURF.plain);
  };
  for (const [x, z, n] of [
    [-68.8, ROW_A, 2], [-62.7, ROW_A, 3], [-68.6, ROW_B, 1], [-62.6, ROW_B, 2],
    [5.3, ROW_A, 2], [11.4, ROW_A, 1], [17.6, ROW_A, 2], [11.5, ROW_B, 3], [17.5, ROW_B, 1],
    [42.5, ROW_A, 1], [48.6, ROW_A, 2], [48.5, ROW_B, 1],
  ]) stack(x, z, n);

  // ---------------------------------------------------------------- the forgotten corner
  weeds(g, rng, WEST, FENCE + 0.3, -72, FENCE + 0.4, 60);
  weeds(g, rng, WEST + 0.3, FENCE, WEST + 0.4, 77.6, 26);
  put(-89.8, 72.6, Math.PI / 2 + 0.06, () => openContainer(p, rng));
  put(-83.3, 75, 0.55, () => forklift(p, rng, { paint: 0xb98429, dead: true }), 0, 0, 0.035);
  for (const [x, z] of [[-79.6, 68], [-78.9, 68.1], [-79.9, 68.75], [-79.1, 68.85], [-78.4, 68.6], [-80.6, 68.3], [-78.1, 69.4], [-76, 72.6], [-87, 68.2]]) drum(g, rng, x, z, 0, true);
  drum(g, rng, -79.35, 68.4, 0.9, true);
  for (const [x, z] of [[-80.5, 70.1], [-77, 70.6], [-81.6, 68.9], [-86.6, 76.6]]) fallenDrum(g, rng, x, z);
  for (const [x, z, n] of [[-85.4, 68.6, 3], [-84.5, 68.9, 2], [-85, 69.5, 1]]) for (let k = 0; k < n; k++) tyre(g, x + rng.range(-0.05, 0.05), z, k * 0.22);
  put(-74.2, 69.2, 0.3, () => scrap(g, rng, 1.6));
  put(-79.6, 76, 1.1, () => reel(g, false, false));
  put(-78.2, 73.4, 0.4, () => upturnedBoat(g, 0x3f6a66));
  pallets(g, rng, -87.3, 70.2, 4);
  put(-82.6, 71.1, 0.7, () => pallet(g, 0, 0, 0.5, 0x856544), 0.1, 1.1);
  // Somebody's fire, and the cable drum they play cards on.
  fireDrum(p, rng, -86, 72.6);
  put(-85.6, 74.2, 0, () => reel(g, true, false, 0.55), -0.22);
  crate(g, -86.9, 73.9, 0, 0.5, 0.45, 0.45);
  crate(g, -84.6, 73.5, 0, 0.5, 0.45, 0.45, 0x8a6a48);
  stain(g, -83, 76.3, 0.8);

  // ---------------------------------------------------------------- goods shed, Sorrel's office
  put(-48.5, 69.5, 0, () => goodsShed(p, rng));
  put(-38.6, 69.1, 0, () => office(p, rng));
  put(-45.2, 74.7, 2.9, () => {
    const at = forklift(p, rng, { paint: 0xc08a2e, lift: 0.2, seed: 0.2 });
    pallet(g, at[0], 0, at[1]);
    crate(g, at[0], 0, at[1] + 0.135, 1, 0.7, 0.85);
  });
  sacks(g, rng, -53.4, 73.6, 4);
  sacks(g, rng, -51.9, 73.5, 3);
  pallets(g, rng, -53.2, 75.3, 6);
  tarped(g, -57.6, 74.9, 3, 1.5, 2, 0x55604a);
  put(-41.9, 72.4, -0.6, () => handTruck(g));

  // ---------------------------------------------------------------- through the freight gate
  put(-32.9, 68.2, -Math.PI / 2, () => lorry(g, 0x6e2f27));
  drumStore(p, rng);
  put(-19.4, 74.9, 0.15, () => {
    const at = forklift(p, rng, { paint: 0x8f3026, lift: 0.55, seed: 0.55 });
    palletOfDrums(g, rng, at[0], 0, 1, PAINTS[0], at[1]);
  });
  palletOfDrums(g, rng, -32.2, 75.4, 1, PAINTS[2]);
  stain(g, -18.4, 72.8, 0.6);

  // ---------------------------------------------------------------- beside the lighthouse
  for (const [x, z, y, turn] of [[0.9, 68, 0, 0], [1.75, 68, 0, 0], [0.9, 68.65, 0, 0], [1.75, 68.65, 0, 1], [1.2, 68.3, 0.37, 0], [0.9, 69.5, 0, 1], [1.3, 68.4, 0.74, 1]] as const) pot(p, x, z, y, turn === 1);
  for (const [x, z] of [[1.4, 70.9], [2.6, 71.2]]) g.cone(x, z, 0, 0.5, 0.75, 9, x < 2 ? 0x46584a : 0x5a5138);
  buoy(g, 2.1, 74.6, 0x8f3026);
  buoy(g, 3.9, 75.4, 0x2e5c46);
  rope(g, 2.4, 76.6, 0.45);

  // ---------------------------------------------------------------- the main apron
  put(16.6, 75.6, 0.05, () => reel(g, false, true));
  put(18.4, 75.5, 0.12, () => reel(g, false, true));
  put(20.1, 74.7, 0, () => reel(g, true, true, 0.7));
  tarped(g, 15.4, 73.2, 2.4, 1.1, 1.1, 0x6a5a40);
  put(27.4, 76.2, Math.PI, () => lorry(g, 0x2e4a5a));
  put(24.3, 72.6, -1.5, () => {
    const at = forklift(p, rng, { paint: 0xc08a2e, lift: 1.05, seed: 0.35 });
    pallet(g, at[0], 0, at[1], undefined, true);
    crate(g, at[0], 0, at[1] + 0.135, 0.95, 0.8, 1.05, 0x8a6a48);
  });
  pallets(g, rng, 39.6, 75.4, 8);
  pallets(g, rng, 40.9, 75.5, 5);
  sacks(g, rng, 38.4, 76.9, 5);
  tarped(g, 36.2, 76.2, 2.2, 1.3, 1.7, 0x4c5a62);
  for (const [x, z] of [[41.4, 70.5], [42.1, 70.4], [42.8, 70.6], [41.7, 71.2]]) drum(g, rng, x, z, 0, rng.chance(0.4));
  fallenDrum(g, rng, 44.2, 70.9, false);
  coalBunker(p, rng);
  rope(g, 53.4, 78.1 - 0.5, 0.42);
  rope(g, -55, 77.9, 0.42);

  // ---------------------------------------------------------------- light
  for (const [x, z, turn, dead] of [[-91.6, 68, 0.5, 1], [-57.4, 67.5, 0, 0], [-16.6, 71.4, 0, 0], [21.4, 71.6, 0, 0], [51.2, 72.2, 0, 0]]) put(x, z, turn, () => floodMast(p, rng, dead > 0));

  // ---------------------------------------------------------------- the cranes, the ships
  // Old Number Four hasn't turned since the war: it stands over the forgotten corner.
  for (const at of cranes) dockCrane(p, at, 0, craneColor);
  dockCrane(p, { x: -69.8, y: 75 }, 0, 0x5b3a2a);
  p.at(home);
  g.surf(SURF.plain);
  put(-31, 95.4, Math.PI, () => freighter(p, rng));
  put(-29, 85.2, 0.03, () => lighter(p, 13, 2.4, 0x4a5a52, y => {
    for (const x of [-4, -1.6, 0.8]) crate(g, x, rng.range(-0.5, 0.5), y, 1.7, rng.range(0.9, 1.4), 1.6, rng.pick([0x9e744d, 0x8a6a48]));
    palletOfDrums(g, rng, 3.1, 0.8, 1, PAINTS[1], y);
    palletOfDrums(g, rng, 3.1, -0.7, 1, PAINTS[1], y);
  }));
  put(45.4, 90.4, 0.02, () => lighter(p, 15, 2.6, 0x3a4450, y => {
    for (const [x, c] of [[-3.1, paints[1]], [3.1, paints[4] ?? paints[0]]]) {
      g.surf(SURF.corrugated).box(x - 2.8, y, -1.1, x + 2.8, y + 2.2, 1.1, c);
      g.surf(SURF.plain);
      for (const e of [-2.8, -1.4, 0, 1.4, 2.8]) g.box(x + e - 0.05, y, -1.13, x + e + 0.05, y + 2.23, 1.13, IRON);
    }
  }));
  put(-50.5, 84, Math.PI + 0.05, () => tug(p, rng, 0x8f3026));
  put(19, 84.4, 0.08, () => tug(p, rng, 0x2e5c46));
  put(-1.9, 85.5, -Math.PI / 2 - 0.06, () => smack(p, rng, 0x2f4f63));
  put(3.6, 84.2, -Math.PI / 2 + 0.1, () => smack(p, rng, 0x6a2f28));
  put(-82, 85, 0.28, () => hulk(p, rng), -0.32, 0.16, -0.07);
  // Hawsers from the bollards to whatever lies alongside.
  for (const [x0, x1, z1, y1] of [[-31.8, -34.6, 82.9, 0.1], [-24.4, -23.4, 83, 0.1], [-54, -54.2, 83.2, 0.7], [-46.6, -46.8, 82.9, 0.1], [20, 15.2, 83.4, 0.1], [27.4, 22.6, 83.6, 0.6]]) {
    const mid = (x0 + x1) / 2;
    beam(g, [x0, 0.3, EDGE - 0.2], [mid, -0.25, (EDGE + z1) / 2], 0.05, 0xa38a5c);
    beam(g, [mid, -0.25, (EDGE + z1) / 2], [x1, y1, z1], 0.05, 0xa38a5c);
  }
  p.at(null);
}

// ------------------------------------------------------------------------------- buildings

/** A gateman's hut: boards, a tin roof, a window all round and a lamp over the door. */
function hut(p: NoirParts, rng: Rng) {
  const g = p.solid, lamp = tags.lamp(rng.next());
  g.surf(SURF.clap).box(-0.8, 0, -0.8, 0.8, 2.25, 0.8, 0x2c4f4c);
  g.surf(SURF.corrugated);
  for (const s of [-1, 1]) para(g, [0, 2.75, -1], [s * 1.02, -0.52, 0], [0, 0.06, 0], [0, 0, 2], 0x7a3a2a);
  g.surf(SURF.clap).tri([-0.8, 2.25, 0.8], [0.8, 2.25, 0.8], [0, 2.72, 0.8], 0x2c4f4c);
  g.tri([0.8, 2.25, -0.8], [-0.8, 2.25, -0.8], [0, 2.72, -0.8], 0x2c4f4c);
  g.surf(SURF.plain);
  for (const side of ['+x', '-x', '-z'] as const) {
    const f = new Face(side, side[0] === '+' ? 0.8 : -0.8);
    p.pane(side, -0.5, 0.5, 1.05, 1.95, f.plane + f.sign * 0.012, officeUV(1), lamp);
    f.box(g, -0.58, 0.58, 0.95, 1.05, 0, 0.1, 0xd6ccb4);
  }
  p.pane('+z', -0.4, 0.4, 0, 2, 0.812, doorUV(DOOR.green), tags.none);
  p.lit(-0.1, 2.06, 0.82, 0.1, 2.2, 1, WARM, lamp);
  p.emit(0, 1, 1, { color: WARM, tag: lamp, pool: 4, power: 0.5, halo: 0.7 });
}

/** Sorrel & Sons, stevedores: a clapboard office on blocks, its light on at all hours. */
function office(p: NoirParts, rng: Rng) {
  const g = p.solid, x = 2.4, z = 1.65, lamp = tags.lamp(0.08), wall = 0x6f6a58;
  for (const a of [-2, 0, 2]) for (const b of [-1.3, 1.3]) g.surf(SURF.stone).box(a - 0.25, 0, b - 0.25, a + 0.25, 0.35, b + 0.25, 0x777269);
  g.surf(SURF.clap).box(-x, 0.35, -z, x, 3.05, z, wall);
  g.surf(SURF.corrugated);
  for (const s of [-1, 1]) para(g, [-x - 0.25, 3.95, 0], [x * 2 + 0.5, 0, 0], [0, 0.07, 0], [0, -0.98, s * (z + 0.32)], 0x4a3a34);
  g.surf(SURF.clap).tri([x, 3.05, z], [x, 3.05, -z], [x, 3.93, 0], wall);
  g.tri([-x, 3.05, -z], [-x, 3.05, z], [-x, 3.93, 0], wall);
  g.surf(SURF.plain);
  // Door and steps on the apron, blinds down, a stovepipe, the name on both long sides.
  p.pane('+z', 0.95, 1.85, 0.35, 2.4, z + 0.012, doorUV(DOOR.wood), tags.none);
  for (let i = 0; i < 2; i++) g.surf(SURF.wood).box(0.8, 0, z + 0.02, 2, 0.17 + i * 0.17, z + 0.62 - i * 0.3, TIMBER);
  g.surf(SURF.plain);
  for (const side of ['+z', '-z'] as const) {
    const f = new Face(side, side === '+z' ? z : -z);
    for (const a of side === '+z' ? [-1.5, -0.1] : [-1.4, 0.2, 1.6]) {
      p.pane(side, a - 0.45, a + 0.45, 1.15, 2.25, f.plane + f.sign * 0.012, officeUV(a < 0 ? 0 : 1), lamp);
      f.box(g, a - 0.55, a + 0.55, 1.03, 1.15, 0, 0.12, 0xb7aa8c);
    }
    // The name stands along the eave, where it can be read from a ship's bridge.
    f.box(g, -x + 0.15, x - 0.15, 2.92, 3.66, 0.34, 0.42, 0x17130f);
    p.board(side, -x + 0.2, x - 0.2, 2.97, 3.61, f.plane + f.sign * 0.435, curioUV('sorrel'), tags.neon(0.4, 18.4, 5));
    g.cone(0, f.plane + f.sign * 0.3, 2.56, 0.16, 0.2, 8, 0x1d4846);
    p.emit(0, 1.4, f.plane + f.sign * 0.8, { color: WARM, tag: lamp, pool: 4.4, power: 0.5, halo: 0.7 });
  }
  g.prism(-1.7, -0.6, 3.5, 4.9, 0.1, 8, IRON);
  g.cone(-1.7, -0.6, 4.95, 0.16, 0.2, 8, IRON);
  p.lit(0.72, 2.2, z + 0.02, 0.86, 2.4, z + 0.16, WARM, lamp);
  crate(g, -1.9, z + 0.55, 0, 0.7, 0.55, 0.6);
  drum(g, rng, -x - 0.4, 0.9, 0, true);
}

/** The goods shed: a tin roof on timber posts, open to the apron, lit by three shaded lamps. */
function goodsShed(p: NoirParts, rng: Rng) {
  const g = p.solid, x = 6.5, z = 2.3, lamp = tags.lamp(0.35), tin = 0x66504a;
  g.surf(SURF.setts).box(-x, 0, -z, x, 0.1, z, 0x5a5856);
  g.surf(SURF.corrugated).box(-x, 0, -z, x, 3.7, -z + 0.08, 0x6a6258);
  for (const s of [-1, 1]) g.box(s * x - 0.04, 0, -z, s * x + 0.04, 3.7, z - 1.2, 0x6a6258);
  for (let i = 0; i < 8; i++) para(g, [-x - 0.4 + i * 1.725, 4.9, z + 0.9], [1.715, 0, 0], [0, 0.07, 0], [0, -1.16, -2 * z - 1.2], i === 2 || i === 5 ? 0x8a5236 : i === 6 ? 0x4c5254 : shade(tin, rng.range(0.9, 1.1)));
  g.surf(SURF.wood);
  for (const a of [-x + 0.12, -2.2, 2.2, x - 0.12]) {
    g.box(a - 0.11, 0, z - 0.11, a + 0.11, 4.72, z + 0.11, TIMBER);
    beam(g, [a, 3.8, z], [a, 4.7, z + 0.75], 0.1, TIMBER);
    beam(g, [a, 4.55, z - 0.1], [a, 3.72, -z], 0.12, TIMBER);
    g.surf(SURF.plain).box(a - 0.15, 0, z - 0.15, a + 0.15, 0.8, z + 0.15, 0xb9912f);
    g.surf(SURF.wood);
  }
  g.box(-x, 4.36, z - 0.07, x, 4.64, z + 0.07, TIMBER, true);
  // Hung from the eave, clear of the tin.
  g.surf(SURF.plain).box(-3.1, 4.06, z + 0.96, 3.1, 4.94, z + 1.02, IRON, true);
  for (const a of [-2.6, 2.6]) beam(g, [a, 4.5, z], [a, 4.5, z + 0.96], 0.06, IRON);
  p.board('+z', -3, 3, 4.12, 4.88, z + 1.035, curioUV('berth'), tags.lamp(0.35));
  p.board('-z', -3, 3, 2.5, 3.28, -z - 0.02, curioUV('berth'), tags.none);
  p.board('-z', 3.8, 4.8, 0.7, 2.2, -z - 0.02, curioUV('posterA'), tags.none);
  p.board('-z', 5, 5.9, 0.8, 2.15, -z - 0.02, curioUV('posterD'), tags.none);
  p.bill('cargo', '-z', -4.3, 1.5, 0.96, -z - 0.02, -0.02);
  p.bill('cargo', '-z', -5.35, 1.44, 0.96, -z - 0.02, 0.03);
  for (const a of [-4.3, 0, 4.3]) {
    beam(g, [a, 4.2, 0.4], [a, 3.3, 0.4], 0.03, IRON);
    g.cone(a, 0.4, 3.1, 0.24, 0.36, 10, 0x1d4846);
    p.lit(a - 0.1, 2.96, 0.3, a + 0.1, 3.12, 0.5, WARM, lamp);
    p.emit(a, 2, 1.1, { color: WARM, tag: lamp, pool: 5, power: 0.6, halo: 0.8 });
  }
  // What's waiting for the next boat.
  for (const [a, b, y, w, h, d] of [[-5.5, -1.2, 0, 1.5, 1.3, 1.4], [-3.9, -1.3, 0, 1.3, 1, 1.2], [-4.9, -1.25, 1.3, 1.1, 0.8, 1], [-5.5, 0.6, 0, 1.1, 0.9, 1.1], [1.1, -1.3, 0, 1.6, 1.5, 1.4], [2.7, -1.3, 0, 1.2, 1.1, 1.3], [5.4, -1.3, 0, 1.4, 1.2, 1.4], [5.3, -1.3, 1.2, 1, 0.8, 1]]) crate(g, a, b, y + 0.1, w, h, d, rng.pick([0x9e744d, 0x8a6a48, 0xa98458]));
  put(g, 0.1, () => {
    sacks(g, rng, -2.2, -1.2, 5);
    sacks(g, rng, -0.9, -1.2, 4);
    for (const [a, b] of [[3.9, -1.5], [3.9, -0.85], [4, 0.1]]) drum(g, rng, a, b);
    palletOfDrums(g, rng, 5.4, 0.7, 1);
  });
  // A platform scale by the post.
  g.box(0.5, 0.1, 0.7, 1.5, 0.2, 1.6, 0x4a5054);
  g.box(0.9, 0.2, 0.62, 1.1, 1.3, 0.74, 0x4a5054);
  g.prism(1, 0.7, 1.3, 1.34, 0.05, 6, IRON);
  tube(g, [1, 1.5, 0.64], [1, 1.5, 0.76], 0.24, 12, 0x8a6f3a, 0xe0d6bc);
}

/** Lifts what `draw` writes onto a floor `y` above the ground. */
function put(g: NoirParts['solid'], y: number, draw: () => void) {
  const m = g.matrix;
  if (!m) return draw();
  g.at(m.clone().multiply(xf(0, y, 0)));
  draw();
  g.at(m);
}

/** Last of a lost consignment: a box with its doors hanging, something living in it. */
function openContainer(p: NoirParts, rng: Rng) {
  const g = p.solid, x = 2.9, z = 1.13, c = 0x6a3826, dark = 0x1c1715;
  g.surf(SURF.corrugated);
  g.box(-x, 0, -z, x, 0.12, z, 0x3a2a22);
  g.box(-x, 0.12, -z, x, 2.3, -z + 0.05, c);
  g.box(-x, 0.12, z - 0.05, x, 2.3, z, c);
  g.box(-x, 0.12, -z, -x + 0.05, 2.3, z, c);
  g.box(-x, 2.24, -z, x, 2.3, z, shade(c, 0.9), true);
  g.box(-x + 0.06, 0.13, -z + 0.06, -x + 0.08, 2.23, z - 0.06, dark);
  // Doors on the +x end: one open flat, one off its top hinge.
  para(g, [x, 0.1, z], [0.35, 0, 1.02], [0, 2.15, 0], [0.05, 0, 0], c);
  para(g, [x, 0.02, -z], [0.75, 0.1, -0.75], [0.12, 2.1, 0.1], [0.05, 0, 0.03], shade(c, 0.8));
  g.surf(SURF.plain);
  for (const a of [-x, -x / 2, 0, x / 2, x]) for (const s of [-1, 1]) g.box(a - 0.05, 0, s * z - 0.04, a + 0.05, 2.33, s * z + 0.04, 0x4a2e24);
  g.box(x - 1.5, 0.13, -0.7, x - 0.4, 0.28, 0.1, 0x7a7460);
  crate(g, x - 2, 0.6, 0.12, 0.7, 0.5, 0.6, 0x7d6040);
  weeds(g, rng, -x, z + 0.15, x, z + 0.2, 10);
}

function fireDrum(p: NoirParts, rng: Rng, x: number, z: number) {
  const g = p.solid, tag = tags.lamp(0.05);
  drum(g, rng, x, z, 0, true);
  p.glow.light(tag).prism(x, z, 0.86, 0.93, 0.24, 8, 0xff7a24);
  p.glow.cone(x - 0.05, z, 0.9, 0.52, 0.17, 5, 0xffa63c);
  p.glow.cone(x + 0.09, z + 0.06, 0.9, 0.34, 0.12, 5, 0xffd070);
  p.emit(x, 0.6, z, { color: FIRE, tag, pool: 5.4, power: 0.95, halo: 1.5 });
}

/** New drums by the pallet, in the company's colours, with a chalked notice. */
function drumStore(p: NoirParts, rng: Rng) {
  const g = p.solid;
  for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) {
    if ((i === 4 && k === 2) || (i === 1 && k === 2)) continue;
    palletOfDrums(g, rng, -24.4 + i * 1.42, 68 + k * 1.28, k === 2 ? 1 : i % 3 === 2 ? 1 : 2, PAINTS[(i + (k > 0 ? 1 : 0)) % 4]);
  }
  for (const [x, z] of [[-22.7, 70.4], [-22.3, 71], [-18.8, 70.6]]) drum(g, rng, x, z, 0, false, PAINTS[1]);
}

/** Coal for the tugs, in a pen of old sleepers, with the cranes' grab standing by. */
function coalBunker(p: NoirParts, rng: Rng) {
  const g = p.solid, [x0, x1, z0, z1] = [52.4, 57.2, 67.15, 71.6];
  g.surf(SURF.wood);
  for (let k = 0; k < 6; k++) {
    const c = rng.pick([0x4a3a2c, 0x54422f, 0x3f3226]);
    g.box(x0, k * 0.28, z0, x1, k * 0.28 + 0.26, z0 + 0.2, c);
    g.box(x0, k * 0.28, z0 + 0.2, x0 + 0.2, k * 0.28 + 0.26, z1 - k * 0.2, c);
    g.box(x1 - 0.2, k * 0.28, z0 + 0.2, x1, k * 0.28 + 0.26, z1 - k * 0.2, c);
  }
  g.surf(SURF.gravel);
  g.cone(54.3, 69, 0, 1.9, 2.1, 11, 0x1b1b1f);
  g.cone(55.6, 69.6, 0, 1.4, 1.7, 9, 0x202024);
  g.cone(53.9, 70.6, 0, 0.8, 1.3, 9, 0x18181b);
  g.surf(SURF.plain);
  for (let i = 0; i < 22; i++) {
    const x = rng.range(53, 57), z = rng.range(70.6, 73), s = rng.range(0.06, 0.16);
    g.box(x, 0, z, x + s, s * 0.8, z + s, 0x1b1b1f);
  }
  // The grab: two jaws, a head and its chains gone slack.
  const x = 54.4, z = 75;
  for (const s of [-1, 1]) {
    para(g, [x + s * 0.08, 0.05, z - 0.55], [s * 0.75, 0.75, 0], [s * -0.1, 0.12, 0], [0, 0, 1.1], 0x6e3a24);
    beam(g, [x + s * 0.8, 0.85, z - 0.45], [x, 1.75, z - 0.2], 0.09, 0x4a5054);
    beam(g, [x + s * 0.8, 0.85, z + 0.45], [x, 1.75, z + 0.2], 0.09, 0x4a5054);
  }
  g.box(x - 0.28, 1.65, z - 0.3, x + 0.28, 1.95, z + 0.3, 0xb9912f, true);
  tube(g, [x, 2.1, z - 0.07], [x, 2.1, z + 0.07], 0.2, 10, IRON);
}

/** A floodlight mast over the yard; in the forgotten corner the bulbs were never replaced. */
function floodMast(p: NoirParts, rng: Rng, dead: boolean) {
  const g = p.solid, tag = tags.lamp(rng.next() * 0.5), iron = dead ? 0x6e3a24 : GALV, h = 8.6;
  g.surf(SURF.concrete).box(-0.35, 0, -0.35, 0.35, 0.5, 0.35, 0x6a6a68);
  g.surf(SURF.plain).prism(0, 0, 0.5, h * 0.55, 0.12, 8, iron);
  g.prism(0, 0, h * 0.55, h, 0.08, 8, iron);
  for (let y = 1.2; y < h - 0.6; y += 0.42) g.box(-0.2, y, -0.015, 0.2, y + 0.03, 0.015, iron);
  g.box(-1, h, -0.06, 1, h + 0.12, 0.06, iron, true);
  for (const x of [-0.8, 0, 0.8]) {
    para(g, [x - 0.24, h + 0.14, -0.14], [0.48, 0, 0], [0, 0.34, 0.16], [0, -0.1, 0.3], dead ? 0x4a2e24 : 0x3a4448);
    if (!dead) p.lit(x - 0.19, h + 0.06, 0.12, x + 0.19, h + 0.3, 0.22, COOL, tag);
  }
  if (!dead) p.emit(0, h - 0.4, 2.6, { color: COOL, tag, pool: 10.5, power: 0.72, halo: 2.6 });
}
