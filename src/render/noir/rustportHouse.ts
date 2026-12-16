import type { V3 } from '../kit/geo';
import { tags } from './light';
import {
  IRON, LAMPLIGHT, archWindow, awning, balustrade, beam, bollard, column, cornice, cresting, dome, fan, flagpole, globeLamp,
  lantern, luggage, mansard, marquee, para, pigeons, planter, quoins, railings, rope, sash, shade, steps, topiary, tyre,
} from './masonry';
import { Face } from './parts';
import type { Stage } from './stage';
import { writeCar } from './street';
import { SURF } from './surface';
import { DOOR, doorUV, factoryUV, homeUV } from './textures';

/**
 * Rustport House: the one good address in town, straight over the tracks from the station so that
 * nobody who matters has to walk far. Nine storeys of cream brick with a green copper roof, a round
 * tower on the corner the town can see, a palm court, a carriage drive and its name in red script
 * on the roof. The top window of the tower is never dark, and the desk doesn't discuss it.
 *
 * Local space: the front faces the railway (+z). The grid of Northgate leans six degrees.
 */

const CREAM = 0xbfa57a, STONE = 0xd2c3a1, GRANITE = 0x57504a, WINE = 0x7a1f2b, GILT = 0xc79a4e, PATINA = 0x4c8571;
const X0 = -8.6, X1 = 8, Z0 = -9.6, Z1 = 1.1;
/** Where the round tower stands, and how wide it is. */
const TX = 6.3, TZ = -0.75, TR = 2.55;
const BASE = 5.1, FLOOR = 3.05, FLOORS = 5, EAVES = 21.4, ROOF = 25.6;
/** The middle of the front door. */
export const HOTEL_DOOR = { x: -2.35, z: 1.6 } as const;

const storey = (i: number) => BASE + 0.75 + i * FLOOR;
const room = (seed: number) => tags.window((seed * 0.61803) % 1, 1.12);

function walls({ p, g }: Stage) {
  g.surf(SURF.stone).box(X0 - 0.12, 0, Z0 - 0.12, X1 + 0.12, 0.8, Z1 + 0.12, GRANITE);
  g.box(X0, 0.8, Z0, X1, BASE, Z1, STONE);
  for (let y = 1.3; y < BASE - 0.2; y += 0.55) g.box(X0 - 0.025, y, Z0 - 0.025, X1 + 0.025, y + 0.05, Z1 + 0.025, shade(STONE, 0.7), true);
  cornice(g, [X0, Z0, X1, Z1], BASE - 0.1, 0.6, 0.42, STONE);
  g.surf(SURF.brick).box(X0 + 0.06, BASE, Z0 + 0.06, X1 - 0.06, EAVES, Z1 - 0.06, CREAM);
  quoins(g, [X0 + 0.06, Z0 + 0.06, X1 - 0.06, Z1 - 0.06], BASE + 0.5, EAVES - 0.6, STONE, 0.5);
  // String courses, and a heavy cornice with brackets.
  g.surf(SURF.stone);
  for (const i of [1, 4]) g.box(X0 - 0.06, storey(i) - 0.42, Z0 - 0.06, X1 + 0.06, storey(i) - 0.2, Z1 + 0.06, STONE, true);
  cornice(g, [X0, Z0, X1, Z1], EAVES - 0.7, 0.9, 0.75, STONE, 0.55);

  const front = new Face('+z', Z1 - 0.06), back = new Face('-z', Z0 + 0.06), west = new Face('-x', X0 + 0.06), east = new Face('+x', X1 - 0.06);
  let n = 1;
  for (let i = 0; i < FLOORS; i++) {
    const y = storey(i), top = i === FLOORS - 1;
    for (const [k, x] of [-7.35, -4.85, -2.35, 0.15, 2.65].entries()) {
      const tag = room(n++);
      if (top) archWindow(p, front, x, y + 0.2, 1.1, 1.15, tag, STONE, { uv: homeUV(8 + (n % 8)) });
      else sash(p, front, x, y + 0.1, 1.12, 1.9, n, tag, STONE, i === 1 ? 'gable' : 'flat');
      // Stone balconies on the first floor, iron ones above, awnings where the sun gets in.
      if (i === 0) {
        g.surf(SURF.stone);
        front.box(g, x - 0.95, x + 0.95, y - 0.2, y - 0.04, 0, 0.75, STONE, true);
        for (const s of [-0.7, 0.7]) front.box(g, x + s - 0.1, x + s + 0.1, y - 0.6, y - 0.2, 0, 0.5, STONE, true);
        balustrade(g, [x - 0.88, Z1 + 0.6], [x + 0.88, Z1 + 0.6], y - 0.04, 0.62, STONE, 0.26);
      } else if ((i === 2 && k % 2 === 0) || (i === 3 && k % 2)) ironBalcony(g, front, x, y - 0.04);
      if (i === 3 && k % 2 === 0) awning(g, front, x - 0.72, x + 0.72, y + 2.08, 0.62, 0.5, WINE, 0xe2d2ae, 0.24);
      if (i === 1) planterBox(g, front, x, y - 0.02);
    }
    for (const z of [-8.4, -6.2, -4.1]) sash(p, east, z, y + 0.1, 1.05, 1.85, n, room(n++), STONE);
    for (const z of [-8.1, -5.6, -3.1, -0.6]) sash(p, west, z, y + 0.1, 1.05, 1.85, n, room(n++), STONE);
    for (const x of [-7.2, -4.9, -2.6, 2.4, 4.7, 6.8]) sash(p, back, x, y + 0.1, 0.95, 1.6, n, room(n++), STONE, 'none');
  }
  // Tall windows on the ground floor: the bar to the right, the desk to the left.
  const warm = tags.underLamp(0.05, 0.62);
  archWindow(p, new Face('+z', Z1), 2.1, 1, 1.5, 2.1, warm, STONE, { uv: homeUV(8) });
  for (const z of [-8.2, -5.9, -3.9]) archWindow(p, new Face('+x', X1), z, 1, 1.25, 2, warm, STONE, { uv: homeUV(9) });
  for (const z of [-7.8, -5, -2.2]) archWindow(p, new Face('-x', X0), z, 1, 1.35, 2, warm, STONE, { uv: homeUV(10) });
  // The wine-dark awnings along the bar.
  for (const z of [-8.2, -5.9, -3.9]) awning(g, new Face('+x', X1), z - 0.95, z + 0.95, 4.1, 1.0, 0.75, WINE, 0xe2d2ae, 0.3);
}

function ironBalcony(g: Stage['g'], f: Face, x: number, y: number) {
  f.box(g, x - 0.82, x + 0.82, y - 0.07, y, 0, 0.6, IRON, true);
  for (let i = 0; i <= 10; i++) f.box(g, x - 0.8 + i * 0.16 - 0.015, x - 0.8 + i * 0.16 + 0.015, y, y + 0.62, 0.55, 0.58, IRON);
  f.box(g, x - 0.84, x + 0.84, y + 0.6, y + 0.66, 0.52, 0.61, IRON, true);
  for (const s of [-0.82, 0.82]) f.box(g, x + s - 0.02, x + s + 0.02, y + 0.6, y + 0.66, 0, 0.6, IRON, true);
}

function planterBox(g: Stage['g'], f: Face, x: number, y: number) {
  f.box(g, x - 0.55, x + 0.55, y, y + 0.2, 0.12, 0.36, 0x3c4a42, true);
  for (let i = 0; i < 7; i++) f.box(g, x - 0.5 + i * 0.15, x - 0.39 + i * 0.15, y + 0.18, y + 0.3 + (i % 3) * 0.04, 0.16, 0.32, i % 2 ? 0x4d6b40 : 0xb04650);
}

/** The round tower: rooms nobody can afford, under a copper cone with a lit window in it. */
function tower({ p, g }: Stage) {
  const n = 16, top = 23.2;
  g.surf(SURF.stone).prism(TX, TZ, 0, 0.82, TR + 0.14, n, GRANITE);
  g.prism(TX, TZ, 0.8, BASE, TR, n, STONE, 0, Math.PI * 2, false);
  for (let y = 1.3; y < BASE - 0.2; y += 0.55) g.prism(TX, TZ, y, y + 0.05, TR + 0.03, n, shade(STONE, 0.7));
  for (const [y, r] of [[BASE - 0.1, 0.2], [BASE + 0.15, 0.36], [BASE + 0.35, 0.5]]) g.prism(TX, TZ, y, y + 0.18, TR + r, n, STONE);
  g.surf(SURF.brick).prism(TX, TZ, BASE + 0.4, top, TR - 0.04, n, CREAM, 0, Math.PI * 2, false);
  g.surf(SURF.stone);
  for (let i = 1; i < 6; i++) g.prism(TX, TZ, storey(i) - 0.42, storey(i) - 0.24, TR + (i % 3 ? 0.08 : 0.22), n, STONE);
  for (const [y, r] of [[top - 0.5, 0.2], [top - 0.25, 0.42], [top, 0.66]]) g.prism(TX, TZ, y, y + 0.26, TR + r, n, STONE);
  g.surf(SURF.plain);
  // Windows all round the outside, one to each facet that faces the street.
  let k = 40;
  for (let i = 0; i < 6; i++) for (let a = -2; a <= 7; a++) {
    if (a % 2 && i !== 5) continue;
    const t = ((a + 0.5) * Math.PI * 2) / n, r = TR * Math.cos(Math.PI / n) - 0.02;
    if (t < -0.5 && i < 5) continue;
    pane(p, g, t, r, storey(i) + 0.1, i === 5 ? 1.5 : 1.95, 0.74, room(k++), i === 5);
  }
  const bar = tags.underLamp(0.05, 0.62);
  for (const a of [-1, 1, 3, 5]) pane(p, g, ((a + 0.5) * Math.PI * 2) / n, TR * Math.cos(Math.PI / n), 1, 2.9, 0.78, bar, false);
  // The cone, flared at the eaves, with ribs and a gilt ball.
  const cone = (y0: number, y1: number, r0: number, r1: number, c: number) => {
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n, b = (2 * Math.PI * (i + 1)) / n, at = (t: number, r: number, y: number): V3 => [TX + Math.cos(t) * r, y, TZ + Math.sin(t) * r];
      g.surf(SURF.slate).quad(at(b, r0, y0), at(a, r0, y0), at(a, r1, y1), at(b, r1, y1), i % 2 ? c : shade(c, 0.93));
      if (i % 2 === 0) beam(g.surf(SURF.plain), at(a, r0 + 0.02, y0), at(a, r1 + 0.02, y1), 0.1, shade(c, 1.25));
    }
  };
  cone(top + 0.26, top + 1.3, TR + 0.62, TR - 0.12, PATINA);
  cone(top + 1.3, 32.6, TR - 0.12, 0.05, PATINA);
  g.surf(SURF.plain);
  g.prism(TX, TZ, 32.2, 34.4, 0.05, 6, GILT);
  dome(g, TX, TZ, 32.9, 0.24, 0.24, GILT, 8, null, 3);
  dome(g, TX, TZ, 32.9, 0.24, -0.24, GILT, 8, null, 3);
  flagpole(p, TX, 33.2, TZ, 2.2, 'saint', 1.5, [0.94, 0.34], 0.04);
  // The window that's never dark.
  for (const t of [Math.PI / 2 - 0.62]) {
    const c = Math.cos(t), s = Math.sin(t), y = top + 1.9, r = 2.15, at = (a: number, yy: number, o: number): V3 => [TX + c * o + s * a, yy, TZ + s * o - c * a];
    p.win.light(tags.venue(0.5)).quad(at(0.42, y, r + 0.02), at(-0.42, y, r + 0.02), at(-0.42, y + 1.25, r + 0.02), at(0.42, y + 1.25, r + 0.02), 0xffffff, homeUV(8));
    for (const a of [-0.5, 0.5]) para(g, at(a - 0.06, y - 0.1, r - 1.1), [s * 0.12, 0, -c * 0.12], [0, 1.5, 0], [c * 1.16, 0, s * 1.16], STONE);
    para(g, at(-0.62, y - 0.16, r - 0.9), [s * 1.24, 0, -c * 1.24], [0, 0.1, 0], [c * 1.1, 0, s * 1.1], STONE);
    const ridge = at(0, y + 2.0, r + 0.14), ridgeBack = at(0, y + 2.0, r - 1.6);
    for (const k of [-1, 1]) {
      const e = at(k * 0.72, y + 1.34, r + 0.14), eb = at(k * 0.72, y + 1.34, r - 1.4);
      if (k > 0) g.quad(e, eb, ridgeBack, ridge, PATINA);
      else g.quad(eb, e, ridge, ridgeBack, PATINA);
    }
    g.tri(at(0.6, y + 1.36, r + 0.06), at(-0.6, y + 1.36, r + 0.06), at(0, y + 1.94, r + 0.06), STONE);
  }
}

/** A window on one facet of the tower: at angle `t`, `r` from its middle. */
function pane(p: Stage['p'], g: Stage['g'], t: number, r: number, y: number, h: number, w: number, tag: Parameters<Stage['p']['win']['light']>[0], round: boolean) {
  const c = Math.cos(t), s = Math.sin(t), at = (a: number, yy: number, o: number): V3 => [TX + c * (r + o) + s * a, yy, TZ + s * (r + o) - c * a];
  p.win.light(tag).quad(at(w / 2, y, 0.03).slice() as unknown as V3, at(-w / 2, y, 0.03), at(-w / 2, y + h, 0.03), at(w / 2, y + h, 0.03), 0xffffff, homeUV(8 + (Math.round(t * 7 + y) & 7)));
  g.surf(SURF.stone);
  for (const e of [-1, 1]) beam(g, at((e * (w + 0.1)) / 2, y, 0.04), at((e * (w + 0.1)) / 2, y + h, 0.04), 0.11, STONE);
  beam(g, at(-w / 2 - 0.12, y - 0.05, 0.08), at(w / 2 + 0.12, y - 0.05, 0.08), 0.14, STONE);
  beam(g, at(-w / 2 - 0.12, y + h + 0.06, 0.07), at(w / 2 + 0.12, y + h + 0.06, 0.07), round ? 0.22 : 0.15, STONE);
  g.surf(SURF.plain);
}

function roof({ p, g, signs }: Stage) {
  mansard(g, [X0 - 0.3, Z0 - 0.3, X1 + 0.3, Z1 + 0.3], EAVES + 0.2, ROOF - EAVES - 0.2, 1.75, PATINA, shade(PATINA, 1.3));
  const dormer = (f: Face, x: number, seed: number) => {
    const y = EAVES + 0.75, out = -0.62;
    g.surf(SURF.stone);
    f.box(g, x - 0.62, x + 0.62, y - 0.2, y + 1.5, out - 1.3, out, STONE);
    p.pane(f.side, x - 0.4, x + 0.4, y, y + 1.3, f.plane + f.sign * (out + 0.02), homeUV(seed % 8), room(seed + 70));
    f.box(g, x - 0.74, x + 0.74, y + 1.5, y + 1.64, out - 1.4, out + 0.12, STONE, true);
    const q = (s: number, yy: number, o: number): V3 => f.at(x + f.right * s, yy, o);
    g.tri(q(-0.74, y + 1.64, out + 0.1), q(0.74, y + 1.64, out + 0.1), q(0, y + 2.22, out + 0.1), STONE);
    g.surf(SURF.slate);
    g.quad(q(0.78, y + 1.64, out + 0.14), q(0.78, y + 1.64, out - 1.8), q(0, y + 2.26, out - 2), q(0, y + 2.26, out + 0.14), PATINA);
    g.quad(q(-0.78, y + 1.64, out - 1.8), q(-0.78, y + 1.64, out + 0.14), q(0, y + 2.26, out + 0.14), q(0, y + 2.26, out - 2), PATINA);
    g.surf(SURF.plain);
  };
  const front = new Face('+z', Z1 + 0.3), back = new Face('-z', Z0 - 0.3), west = new Face('-x', X0 - 0.3), east = new Face('+x', X1 + 0.3);
  for (const [i, x] of [-6.1, -3.6, -1.1, 1.4].entries()) dormer(front, x, i);
  for (const [i, x] of [-6, -2.4, 1.2, 4.8].entries()) dormer(back, x, i + 4);
  for (const [i, z] of [-7.2, -4.2, -1.2].entries()) dormer(west, z, i + 9);
  for (const [i, z] of [-7.4, -5].entries()) dormer(east, z, i + 13);
  const a = X0 + 1.45, b = X1 - 1.45, c = Z0 + 1.45, d = Z1 - 1.45;
  for (const [q, r] of [[[a, c], [b, c]], [[a, c], [a, d]], [[b, c], [b, d]]] as const) cresting(g, [q[0], ROOF + 0.08, q[1]], [r[0], ROOF + 0.08, r[1]], 0.42, GILT, 0.55);
  // Chimneys, in fours, as a hotel with that many fireplaces has.
  for (const [x, z] of [[-6, -6.6], [3.6, -6.9]]) {
    g.surf(SURF.brick).box(x - 0.95, ROOF - 0.5, z - 0.4, x + 0.95, ROOF + 2.5, z + 0.4, shade(CREAM, 0.82));
    g.surf(SURF.stone).box(x - 1.08, ROOF + 2.2, z - 0.52, x + 1.08, ROOF + 2.44, z + 0.52, STONE, true);
    g.surf(SURF.plain);
    for (let i = 0; i < 4; i++) g.prism(x - 0.72 + i * 0.48, z, ROOF + 2.44, ROOF + 2.95, 0.15, 7, 0x8a4a34);
    p.steam(x - 0.2, ROOF + 2.95, z, 0.22, 3.2, 0.42);
  }
  // The name, in red script three metres high, on a frame that hums when it rains.
  const z = -0.75, mid = -2.1, wide = 12.4, low = ROOF + 0.05, tag = tags.neon(0.97, 18, 6.2);
  signs.on('house', new Face('+z', z), mid, ROOF + 2.25, wide, 0.1, tag);
  for (let i = 0; i <= 8; i++) {
    const x = mid - wide * 0.47 + (wide * 0.94 * i) / 8;
    beam(g, [x, low, z - 0.06], [x, ROOF + 3.7, z - 0.06], 0.07, IRON);
    beam(g, [x, low, z - 1.5], [x, ROOF + 2.8, z - 0.06], 0.05, IRON);
    if (i < 8) {
      const x2 = x + (wide * 0.94) / 8;
      beam(g, [x, low + (i % 2 ? 3.6 : 0.2), z - 0.07], [x2, low + (i % 2 ? 0.2 : 3.6), z - 0.07], 0.035, IRON);
    }
  }
  for (const y of [0.7, 2.2, 3.65]) beam(g, [mid - wide * 0.47, low + y, z - 0.06], [mid + wide * 0.47, low + y, z - 0.06], 0.055, IRON);
  p.emit(mid, ROOF + 2.2, z + 0.6, { color: 0xff3a2c, tag, pool: 0, power: 0, halo: 5 });
  // Lift house, and the pigeons' best view in Rustport.
  g.surf(SURF.brick).box(-1.6, ROOF - 0.4, -6.4, 1.2, ROOF + 1.9, -3.8, shade(CREAM, 0.8));
  g.surf(SURF.stone).box(-1.75, ROOF + 1.9, -6.55, 1.35, ROOF + 2.08, -3.65, STONE, true);
  g.surf(SURF.plain);
  pigeons(g, [[-0.8, ROOF + 2.08, -3.9, 1.5], [0.3, ROOF + 2.08, -3.9, 4.6], [0.8, ROOF + 2.08, -4.1, 1.2], [-6.4, BASE + 0.5, 1.4, 1.5]]);
}

function entrance(st: Stage) {
  const { p, g, signs } = st, { x } = HOTEL_DOOR, f = new Face('+z', Z1), warm = tags.underLamp(0.03, 0.6);
  // Revolving doors between bronze pilasters, a fanlight over them.
  p.pane('+z', x - 1.0, x + 1.0, 0.36, 2.95, Z1 + 0.03, doorUV(DOOR.double), warm);
  for (const s of [-1, 1]) {
    p.pane('+z', x + s * 1.75 - 0.5, x + s * 1.75 + 0.5, 0.36, 2.95, Z1 + 0.03, doorUV(DOOR.bright), warm);
    f.box(g, x + s * 1.12 - 0.1, x + s * 1.12 + 0.1, 0.3, 3.1, 0, 0.2, GILT);
    f.box(g, x + s * 2.4 - 0.12, x + s * 2.4 + 0.12, 0.3, 3.1, 0, 0.2, GILT);
  }
  f.box(g, x - 2.55, x + 2.55, 2.95, 3.12, 0, 0.26, GILT, true);
  fan(p, f, x, 3.12, 1.5, 1.2, 0.04, homeUV(8), warm, 10);
  signs.on('crest', f, x, 3.62, 1.1, 0.12, tags.underLamp(0.03, 0.5));
  // The porte-cochère: four columns, a coffered ceiling, the name in gold and bulbs that run.
  const out = 5.4, half = 3.0, top = 4.0;
  for (const s of [-1, 1]) for (const z of [Z1 + 2.2, Z1 + out - 0.4]) column(g, x + s * (half - 0.35), z, 0.02, top - 0.35, 0.22, STONE, 10);
  marquee(p, f, x - half, x + half, top, out, { glass: 0x6b5a45, trim: GILT, wall: 1.35, drop: 0.6 });
  g.surf(SURF.stone).box(x - half + 0.1, top, Z1, x + half - 0.1, top + 0.14, Z1 + out - 0.1, STONE, true);
  balustrade(g, [x - half + 0.2, Z1 + out - 0.25], [x + half - 0.2, Z1 + out - 0.25], top + 0.14, 0.55, STONE, 0.3);
  for (const s of [-1, 1]) balustrade(g, [x + s * (half - 0.2), Z1 + 0.3], [x + s * (half - 0.2), Z1 + out - 0.3], top + 0.14, 0.55, STONE, 0.3);
  signs.on('houseName', new Face('+z', Z1 + out + 0.08), x, top - 0.25, 5.0, 0.02, tags.lamp(0.04));
  for (const s of [-1, 1]) flagpole(p, x + s * (half - 0.35), top + 0.6, Z1 + out - 0.3, 2.2, s < 0 ? 'city' : 'saint', 1.15, [s * 0.9, 0.42], 0.035);
  // Steps, and a red carpet that goes all the way to the kerb.
  steps(g, f, x - 2.6, x + 2.6, 0.34, 0, 1.1, 2, STONE);
  for (const [z0, z1, y] of [[Z1, Z1 + 0.55, 0.35], [Z1 + 0.5, Z1 + 1.12, 0.185], [Z1 + 1.1, 8.1, 0.04]]) g.box(x - 0.75, y - 0.01, z0, x + 0.75, y + 0.012, z1, 0x8c1f2c);
  for (const s of [-1, 1]) {
    for (const z of [3.3, 5.1]) rope(g, x + s * 1.15, z - 0.75, x + s * 1.15, z + 0.75);
    topiary(g, x + s * 3.55, Z1 + 0.65, 0, WINE, 3);
    topiary(g, x + s * 3.55, Z1 + out + 0.3, 0, WINE, 2);
    lantern(p, f, x + s * 2.72, 2.0, 0.02, { size: 0.17 });
    st.person(x + s * 1.5, 0.02, 6.9, s * -0.4, 'stand');
  }
  // A bellhop's trolley: brass hoops, somebody's whole life.
  const bx = 1.2, bz = 4.6;
  for (const a of [-0.55, 0.55]) for (const b of [-0.28, 0.28]) tyre(g, bx + a, 0.1, bz + b, 0.1);
  g.box(bx - 0.7, 0.18, bz - 0.38, bx + 0.7, 0.26, bz + 0.38, WINE, true);
  for (const b of [-0.3, 0.3]) {
    beam(g, [bx - 0.62, 0.26, bz + b], [bx - 0.62, 1.55, bz + b], 0.05, GILT);
    beam(g, [bx + 0.62, 0.26, bz + b], [bx + 0.62, 1.55, bz + b], 0.05, GILT);
    beam(g, [bx - 0.62, 1.55, bz + b], [bx - 0.3, 1.8, bz + b], 0.05, GILT);
    beam(g, [bx - 0.3, 1.8, bz + b], [bx + 0.3, 1.8, bz + b], 0.05, GILT);
    beam(g, [bx + 0.3, 1.8, bz + b], [bx + 0.62, 1.55, bz + b], 0.05, GILT);
  }
  luggage(g, bx - 0.1, bz, 0.26, 3);
  luggage(g, bx + 0.1, bz, 0.68, 4);
  st.person(2.3, 0, 4.7, -1.4, 'stand');
}

/** A glasshouse against the west corner, with palms that have never seen the sun set over anything but freight. */
function palmCourt(st: Stage) {
  const { p, g, signs } = st, x0 = -8.5, x1 = -6.0, z0 = Z1, z1 = 4.7, top = 2.7, n = 8, glass = factoryUV(0), warm = tags.underLamp(0.09, 0.34), WHITE = 0xd8d4c2;
  g.surf(SURF.stone).box(x0, 0, z0, x1, 0.55, z1, STONE);
  g.surf(SURF.plain);
  p.pane('+z', x0, x1, 0.55, top, z1, glass, warm);
  p.pane('+x', z0, z1, 0.55, top, x1, glass, warm);
  p.pane('-x', z0, z1, 0.55, top, x0, glass, warm);
  for (let i = 0; i <= 4; i++) new Face('+z', z1).box(g, x0 + ((x1 - x0) * i) / 4 - 0.035, x0 + ((x1 - x0) * i) / 4 + 0.035, 0.5, top, 0, 0.06, WHITE);
  for (let i = 0; i <= 5; i++) for (const f of [new Face('+x', x1), new Face('-x', x0)]) f.box(g, z0 + ((z1 - z0) * i) / 5 - 0.035, z0 + ((z1 - z0) * i) / 5 + 0.035, 0.5, top, 0, 0.06, WHITE);
  g.box(x0 - 0.08, top, z0, x1 + 0.08, top + 0.12, z1 + 0.08, WHITE, true);
  // A bowed roof over it, quarter round, against the wall of the hotel.
  const at = (i: number, x: number, k = 1): V3 => {
    const a = (Math.PI / 2) * (i / n);
    return [x, top + 0.1 + Math.sin(a) * 1.75 * k, z0 + Math.cos(a) * (z1 - z0) * k];
  };
  for (let i = 0; i < n; i++) {
    p.win.light(warm).quad(at(i, x0), at(i, x1), at(i + 1, x1), at(i + 1, x0), 0xffffff, glass);
    for (let k = 0; k <= 4; k++) beam(g, at(i, x0 + ((x1 - x0) * k) / 4, 1.01), at(i + 1, x0 + ((x1 - x0) * k) / 4, 1.01), 0.06, WHITE);
    for (const [x, s] of [[x1, 1], [x0, -1]]) {
      const c: V3 = [x, top + 0.1, z0];
      p.win.light(warm);
      if (s > 0) p.win.tri(c, at(i + 1, x), at(i, x), 0xffffff, [glass[0], glass[1]], [glass[0], glass[3]], [glass[2], glass[1]]);
      else p.win.tri(c, at(i, x), at(i + 1, x), 0xffffff, [glass[0], glass[1]], [glass[2], glass[1]], [glass[0], glass[3]]);
    }
  }
  signs.on('palm', new Face('+z', z1 + 0.06), (x0 + x1) / 2, top + 0.3, 2.3, 0.02);
  // Palms against the glass, and one that got out.
  const palm = (x: number, z: number, y: number, h: number) => {
    beam(g, [x, y, z], [x + 0.08, y + h, z], 0.09, 0x6a5238);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7, c = Math.cos(a), s = Math.sin(a), m: V3 = [x + 0.08 + c * 0.42, y + h + 0.24, z + s * 0.42], e: V3 = [x + 0.08 + c * 0.86, y + h - 0.16, z + s * 0.86];
      beam(g, [x + 0.08, y + h, z], m, 0.07, 0x47683e);
      beam(g, m, e, 0.05, 0x557a48);
    }
  };
  for (const x of [-5.4]) {
    g.prism(x, 4.3, 0, 0.5, 0.3, 8, WINE);
    palm(x, 4.3, 0.5, 1.7);
  }
  p.emit(-7.2, 0.5, 5.4, { color: LAMPLIGHT, tag: tags.lamp(0.09), pool: 3.6, power: 0.24, halo: 0.8 });
}

function drive(st: Stage) {
  const { p, g, signs } = st;
  // Setts round an oval of grass and clipped box, gravel to the railings.
  g.surf(SURF.gravel).quad([X0 - 1.6, 0.02, 10.6], [X1 + 1.9, 0.02, 12.9], [X1 + 1.9, 0.02, Z1], [X0 - 1.6, 0.02, Z1], 0x7c7362);
  const oval = (rx: number, rz: number, y: number, c: number, surf: number, cx = 4.4, cz = 7) => {
    g.surf(surf);
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * i) / 12, b = (Math.PI * (i + 1)) / 12;
      g.tri([cx, y, cz], [cx + Math.cos(b) * rx, y, cz + Math.sin(b) * rz], [cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz], c);
    }
  };
  g.surf(SURF.setts).quad([X0 - 1.4, 0.03, 8.9], [0.6, 0.03, 9.2], [0.6, 0.03, 6.3], [X0 - 1.4, 0.03, 6.3], 0x5d5d5f);
  oval(5.0, 4.0, 0.034, 0x5d5d5f, SURF.setts);
  oval(2.75, 1.95, 0.05, 0x9c927c, SURF.stone);
  oval(2.5, 1.72, 0.07, 0x44603a, SURF.grass);
  g.surf(SURF.plain);
  // A small fountain in the middle of it: a heron, in bronze, unimpressed.
  g.surf(SURF.stone).prism(4.4, 7, 0, 0.42, 0.95, 12, STONE);
  g.surf(SURF.plain).prism(4.4, 7, 0.36, 0.44, 0.8, 12, 0x37606c);
  g.surf(SURF.stone).prism(4.4, 7, 0.4, 1.0, 0.2, 8, STONE);
  const H = 0x4a5a4c;
  for (const s of [-0.05, 0.07]) beam(g, [4.4 + s, 1.0, 7], [4.42 + s * 0.5, 1.5, 7], 0.035, H);
  beam(g, [4.2, 1.5, 7], [4.62, 1.72, 7], 0.2, H);
  beam(g, [4.58, 1.7, 7], [4.68, 2.15, 7], 0.07, H);
  beam(g, [4.68, 2.15, 7], [4.56, 2.36, 7], 0.07, H);
  beam(g, [4.56, 2.35, 7], [4.98, 2.28, 7], 0.04, GILT);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.2;
    dome(g, 4.4 + Math.cos(a) * 1.85, 7 + Math.sin(a) * 1.2, 0.06, 0.26, 0.32, i % 2 ? 0x3f5c36 : 0xa5404c, 7, null, 2);
  }
  // The long black car that's always here, and whoever is driving it tonight.
  st.put(-3.2, 0.03, 8.35, 0.05, () => {
    writeCar(p, 0x15141a, 0x15141a);
    g.surf(SURF.plain).box(-1.5, 0.8, -0.7, -0.6, 1.36, 0.7, 0x15141a);
    g.box(1.72, 0.8, -0.03, 1.8, 0.96, 0.03, GILT);
  });
  st.person(-1.0, 0, 7.5, 2.9, 'stand');
  for (const [i, [x, z]] of ([[-9.2, 6], [-9.2, 9.6], [0.9, 8.9], [8.6, 4], [8.9, 9.4]] as const).entries()) globeLamp(p, x, z, 3.1, i % 2 ? 1 : 3, 0.03 + i * 0.07, { iron: 0x2a3a34 });
  // Railings along the line, with stone piers: the view is of trains, and one is meant to like it.
  railings(g, [-10.2, 10.5], [-7.2, 10.8]);
  railings(g, [2.2, 12.2], [9.9, 13.2]);
  for (const [x, z] of [[-10.2, 10.5], [-7.2, 10.8], [2.2, 12.2], [9.9, 13.2]]) {
    g.surf(SURF.stone).box(x - 0.24, 0, z - 0.24, x + 0.24, 1.35, z + 0.24, STONE);
    g.box(x - 0.31, 1.35, z - 0.31, x + 0.31, 1.47, z + 0.31, STONE, true);
    dome(g, x, z, 1.47, 0.2, 0.26, STONE, 8, null, 3);
  }
  g.surf(SURF.plain);
  planter(g, 6.2, 2.9, 8.4, 3.6, STONE);
  for (const x of [6.8, 7.8]) topiary(g, x, 3.25, 0.45, WINE, 1);
  for (const z of [5.7, 9.4]) bollard(g, -9.9, z);
  // Round the back, where the hotel is run from.
  const back = new Face('-z', Z0);
  p.pane('-z', -0.6, 0.6, 0.1, 2.4, Z0 - 0.03, doorUV(DOOR.steel), tags.lamp(0.3));
  p.pane('-z', 2.6, 4.9, 0.1, 2.9, Z0 - 0.03, doorUV(DOOR.loading), tags.none);
  back.box(g, -0.9, 0.9, 2.5, 2.62, 0, 0.8, IRON, true);
  signs.on('service', back, -1.6, 1.9, 1.1, 0.04);
  lantern(p, back, 1.1, 2.0, 0.3);
  for (const [i, x] of [-5.2, -4.1, -3].entries()) {
    g.box(x - 0.42, 0.18, Z0 - 1.2, x + 0.42, 0.95, Z0 - 0.55, 0xc9c2ac, true);
    g.box(x - 0.36, 0.95, Z0 - 1.14, x + 0.36, 1.05 + (i % 2) * 0.14, Z0 - 0.61, 0xe9e4d6);
    for (const a of [-0.32, 0.32]) tyre(g, x + a, 0.1, Z0 - 0.62, 0.09);
  }
  for (const x of [-7.6, -7, 6.4]) {
    g.prism(x, Z0 - 0.6, 0, 0.78, 0.25, 9, 0x6d7573);
    g.prism(x, Z0 - 0.6, 0.78, 0.86, 0.28, 9, 0x565d5c);
  }
  p.steam(1.9, 3.1, Z0 - 0.2, 0.2, 2.2, 0.4);
  // The desk's tall mirror of a fire escape, painted to match and hoped not to be noticed.
  for (let i = 0; i < FLOORS; i++) {
    const y = storey(i) - 0.1;
    back.box(g, -0.9, 1.5, y, y + 0.06, 0, 1.0, IRON, true);
    for (const yy of [0.5, 0.95]) back.box(g, -0.9, 1.5, y + yy, y + yy + 0.04, 0.96, 1.0, IRON, true);
    if (i) beam(g, back.at(i % 2 ? 1.3 : -0.7, y, 0.6), back.at(i % 2 ? -0.7 : 1.3, y - FLOOR, 0.6), 0.1, IRON);
  }
}

export function rustportHouse(st: Stage) {
  walls(st);
  tower(st);
  roof(st);
  entrance(st);
  palmCourt(st);
  drive(st);
}
