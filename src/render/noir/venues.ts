import * as THREE from 'three';
import { Rng } from '../../sim/rng';
import { Geo, type V3 } from '../kit/geo';
import { PARCEL_SIZE } from '../layout';
import { GROUND, IRON, STOREY, cornice, fireEscape, roofEdge, shopfront, waterTower, type Ctx } from './buildings';
import { litTextureMaterial, tags } from './light';
import { Face, NoirParts, beam, para } from './parts';
import { SHOPS } from './shops';
import { SURF } from './surface';
import { DOOR, WIN, doorUV, homeUV, leaseBoard, paintedUV, venueNameTexture } from './textures';

/**
 * The player's four venues in the noir kit, and the empty lots they're built on. Each venue keeps
 * its own neon colour (pink, magenta, violet, gold — colours no shop in the street uses), shows
 * its name in neon and is always lit: at night they are the brightest doors on the block.
 *
 *   • apartment: a brick walk-up over a laundromat; the rooms are up the side door, its name in
 *     pink over it, a fire escape across the front.
 *   • parlor: a black-glass storefront, blinds drawn and lit, a magenta tube round the window, red
 *     paper lanterns, the name across the fascia.
 *   • lounge: a deco club: a marquee of chasing bulbs over a red carpet, rope posts and a bouncer,
 *     a vertical neon fin with the name, a stepped crown.
 *   • villa: a limestone townhouse behind iron railings with gilt spear tips; gold lanterns on the
 *     gate piers, the name in gold script on the arch over the gate.
 *
 * Every venue fits the 6.2 m lot and faces +z (the lot turns it to the street). While the police
 * have one shut, its doors and windows are boarded up (`boards`).
 */

export interface NoirVenue {
  group: THREE.Group;
  /** Height of the roof (for labels and payouts). */
  height: number;
  /** Boards over the doors and windows: shown while the police have the venue shut. */
  boards: THREE.Group;
}

const CONCRETE = 0x6a6a6e;
const CHROME = 0x9aa0a8;
const darken = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

const LAUNDRY = SHOPS.find((s) => s.id === 'laundry')!;

/** Writes one venue: its parts, its name (one texture of its own), the boards for a raid. */
class Writer {
  readonly p = new NoirParts();
  readonly name = new Geo({ uv: true, light: true });
  readonly shut = new NoirParts();
  readonly rng: Rng;
  readonly c: Ctx;

  constructor(
    seed: number,
    readonly neon: number,
    wall: number,
    trim: number,
    skin: number = SURF.brick,
  ) {
    this.rng = new Rng(seed);
    this.c = {
      type: 'tenement',
      floors: 3,
      w: 5.8,
      d: 4.8,
      wall,
      trim,
      maxH: 99,
      lite: false,
      district: 'venue',
      frame: 0,
      busy: 1,
      shops: 0,
      stoop: false,
      skin,
      p: this.p,
      rng: this.rng,
      fine: true,
      lintel: trim,
    };
  }

  /** One of the venue's rooms: a window that's always lit, with its sill and lintel. */
  window(f: Face, cx: number, y0: number, ww: number, wh: number, room: number, frame: 0 | 1 = 0, out = 0) {
    const g = this.p.solid;
    const s0 = cx - ww / 2;
    const s1 = cx + ww / 2;
    this.p.pane(f.side, s0, s1, y0, y0 + wh, f.plane + f.sign * (out + 0.015), homeUV(WIN.home(frame, room)), tags.venue(this.rng.next()));
    f.box(g, s0 - 0.09, s1 + 0.09, y0 - 0.13, y0, out, out + 0.13, this.c.trim);
    f.box(g, s0 - 0.12, s1 + 0.12, y0 + wh, y0 + wh + 0.24, out, out + 0.07, this.c.lintel);
    this.boardUp(f, s0, s1, y0, y0 + wh, out + 0.09);
  }

  /** Boards nailed over an opening while the venue is shut. */
  boardUp(f: Face, s0: number, s1: number, y0: number, y1: number, out = 0.09) {
    this.shut.pane(f.side, s0 - 0.04, s1 + 0.04, y0 - 0.04, y1 + 0.04, f.plane + f.sign * out, doorUV(DOOR.boards), tags.none);
  }

  /** The venue's name in neon (the texture is 4:1), centred on s, from y0 to y1. */
  nameOn(f: Face, s: number, y0: number, y1: number, out: number) {
    const w = (y1 - y0) * 4;
    this.name.light(tags.venue()).face(f.side, s - w / 2, s + w / 2, y0, y1, f.plane + f.sign * out);
  }

  /**
   * The name read top to bottom on both faces of a fin standing out of a +z facade at x, from
   * `in0` to `out1` in front of the wall at z1.
   */
  nameDown(x: number, half: number, z1: number, in0: number, out1: number, y0: number, y1: number) {
    const g = this.name.light(tags.venue());
    const zi = z1 + in0;
    const zo = z1 + out1;
    const px = x + half + 0.006;
    const nx = x - half - 0.006;
    g.quad([px, y1, zo], [px, y0, zo], [px, y0, zi], [px, y1, zi]);
    g.quad([nx, y1, zi], [nx, y0, zi], [nx, y0, zo], [nx, y1, zo]);
  }

  /** A neon tube round a rectangle on a face. */
  tube(f: Face, s0: number, s1: number, y0: number, y1: number, out: number, color = this.neon, t = 0.05) {
    const g = this.p.glow.light(tags.venue());
    f.box(g, s0, s1, y0, y0 + t, out, out + t, color);
    f.box(g, s0, s1, y1 - t, y1, out, out + t, color);
    f.box(g, s0, s0 + t, y0, y1, out, out + t, color);
    f.box(g, s1 - t, s1, y0, y1, out, out + t, color);
  }

  /** A marquee bulb in chase phase k. */
  bulb(at: V3, k: number) {
    const r = 0.045;
    this.p.lit(at[0] - r, at[1] - r, at[2] - r, at[0] + r, at[1] + r, at[2] + r, 0xffe2a8, tags.chase(k));
  }

  /** A plain flat roof: a stair bulkhead at the back, a chimney or two, vents. */
  roof(x0: number, z0: number, x1: number, z1: number, y: number) {
    const g = this.p.solid;
    const { c, rng } = this;
    g.surf(c.skin).box(x0 + 0.4, y, z0 + 0.4, x0 + 2.1, y + 2.3, z0 + 2.3, c.wall);
    g.surf(SURF.plain);
    g.box(x0 + 0.34, y + 2.3, z0 + 0.34, x0 + 2.16, y + 2.42, z0 + 2.36, c.trim);
    this.p.pane('+z', x0 + 0.8, x0 + 1.65, y, y + 2.0, z0 + 2.315, doorUV(DOOR.steel), tags.none);
    const cz = z1 - 1.4;
    g.surf(SURF.brick).box(x0 + 0.25, y, cz, x0 + 0.75, y + 1.6, cz + 0.6, darken(c.wall, 0.9));
    g.surf(SURF.plain);
    g.box(x0 + 0.2, y + 1.6, cz - 0.05, x0 + 0.8, y + 1.7, cz + 0.65, c.trim);
    g.prism(x0 + 0.5, cz + 0.3, y + 1.7, y + 1.95, 0.1, 6, 0x5a3a2a);
    for (let i = 0; i < 2; i++) {
      const vx = x0 + 2.6 + rng.next() * (x1 - x0 - 3.2);
      const vz = z0 + 0.8 + rng.next() * (z1 - z0 - 1.6);
      g.prism(vx, vz, y, y + 0.55, 0.14, 6, 0x3a3e44);
      g.cone(vx, vz, y + 0.55, 0.16, 0.24, 6, 0x3a3e44);
    }
  }

  build(script: boolean, height: number): NoirVenue {
    const group = new THREE.Group();
    for (const m of this.p.meshes(true)) group.add(m);
    if (!this.name.empty) group.add(new THREE.Mesh(this.name.build(), nameMaterial(this.nameText, this.neon, script)));
    const boards = new THREE.Group();
    for (const m of this.shut.meshes(false)) boards.add(m);
    boards.visible = false;
    group.add(boards);
    group.userData.boards = boards;
    return { group, height, boards };
  }

  nameText = '';
}

const nameMats = new Map<string, THREE.Material>();

function nameMaterial(name: string, color: number, script: boolean) {
  const key = `${name}|${color}|${script}`;
  let m = nameMats.get(key);
  if (!m) {
    const t = venueNameTexture(name, color, script);
    m = litTextureMaterial(t, t, 'noir-venue-name', { gain: 1.4, alphaTest: 0.2, side: THREE.DoubleSide });
    nameMats.set(key, m);
  }
  return m;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A venue of the noir kit, named `name` (the player's name for it) in its neon colour. */
export function makeNoirVenue(typeId: string, name: string, neon: number): NoirVenue {
  const seed = hash(typeId);
  switch (typeId) {
    case 'apartment': {
      const v = new Writer(seed, neon, 0x6e3428, 0x8f8a80);
      v.nameText = name;
      return v.build(false, apartment(v));
    }
    case 'parlor': {
      const v = new Writer(seed, neon, 0x8a7a5a, 0x7a756c);
      v.nameText = name;
      return v.build(false, parlor(v));
    }
    case 'lounge': {
      const v = new Writer(seed, neon, DECO, CREAM, SURF.stone);
      v.nameText = name;
      return v.build(true, lounge(v));
    }
    default: {
      const v = new Writer(seed, neon, LIME, LIME_LT, SURF.stone);
      v.nameText = name;
      return v.build(true, villa(v));
    }
  }
}

// ------------------------------------------------------------------------------- apartment

/** The walk-up over a laundromat: the rooms are up the side door, under the name in pink. */
function apartment(v: Writer): number {
  const { p, c } = v;
  const g = p.solid;
  const [x0, x1, z0, z1] = [-2.9, 2.9, -2.7, 2.1];
  const G = GROUND;
  const H = G + 2 * STOREY;
  g.surf(c.skin).box(x0, 0, z0, x1, H, z1, c.wall);
  g.surf(SURF.plain);
  const front = new Face('+z', z1);

  // The laundromat downstairs keeps its own hours, like any other shop.
  const split = x0 + 3.7;
  shopfront(c, front, x0, split, G, { ...LAUNDRY, awning: null });

  // The side door: a red door, a lit transom, the name in pink neon over it, a bell plate.
  const dc = (split + x1) / 2;
  const dw = 0.95;
  front.box(g, dc - 0.75, dc + 0.75, 0, 0.18, 0, 0.5, CONCRETE);
  p.pane(front.side, dc - dw / 2, dc + dw / 2, 0.18, 2.4, z1 + 0.015, doorUV(DOOR.red), tags.none);
  p.pane(front.side, dc - dw / 2, dc + dw / 2, 2.45, 2.7, z1 + 0.015, homeUV(WIN.home(0, 3)), tags.venue());
  front.box(g, dc - dw / 2 - 0.14, dc - dw / 2, 0.18, 2.78, 0, 0.1, c.trim);
  front.box(g, dc + dw / 2, dc + dw / 2 + 0.14, 0.18, 2.78, 0, 0.1, c.trim);
  front.box(g, dc - dw / 2 - 0.2, dc + dw / 2 + 0.2, 2.7, 2.82, 0, 0.14, c.trim);
  front.box(g, dc - dw / 2 - 0.36, dc - dw / 2 - 0.2, 1.15, 1.5, 0, 0.04, 0xb08a40);
  v.boardUp(front, dc - dw / 2, dc + dw / 2, 0.18, 2.7);
  const n0 = split + 0.1;
  const n1 = x1 - 0.08;
  front.box(g, n0, n1, 2.92, 3.5, 0, 0.1, 0x101014);
  v.nameOn(front, (n0 + n1) / 2, 2.97, 3.45, 0.105);
  v.tube(front, n0, n1, 2.92, 3.5, 0.1, v.neon, 0.04);
  // A pink bulb in a cage by the door.
  const b = front.at(x1 - 0.2, 2.15, 0.14);
  p.lit(b[0] - 0.07, b[1] - 0.1, b[2] - 0.07, b[0] + 0.07, b[1] + 0.1, b[2] + 0.07, v.neon, tags.venue());
  front.box(g, x1 - 0.24, x1 - 0.16, 2.24, 2.3, 0, 0.18, IRON);

  // Upstairs: the rooms, lit all night; a silhouette at one window.
  const bw = (x1 - x0) / 3;
  const rooms = [
    [3, 0, 7],
    [0, 3, 3],
  ];
  const levels = [G, G + STOREY];
  levels.forEach((y, f) => {
    for (let i = 0; i < 3; i++) v.window(front, x0 + bw * (i + 0.5), y + 0.8, 1.0, 1.75, rooms[f][i]);
  });
  front.box(g, x0, x1, G - 0.06, G + 0.2, 0, 0.1, c.trim);
  fireEscape(c, front, x0 + 0.15, x0 + 2 * bw - 0.15, levels);
  cornice(c, front, x0, x1, H, 0x2e3430, true);

  const side = new Face('+x', x1);
  for (const y of levels) for (const z of [z0 + 1.3, z1 - 1.3]) v.window(side, z, y + 0.8, 0.85, 1.6, v.rng.pick([0, 3, 6]));
  const back = new Face('-z', z0);
  for (const y of levels) for (let i = 0; i < 3; i++) v.window(back, x0 + bw * (i + 0.5), y + 0.8, 0.9, 1.6, v.rng.pick([0, 1, 2, 3]));
  p.pane(back.side, x0 + 0.4, x0 + 1.3, 0.02, 2.3, z0 - 0.015, doorUV(DOOR.steel), tags.none);
  // A faded painted advert on the blind side wall.
  p.board('-x', z0 + 0.4, z1 - 0.4, H - 1.5, H - 0.95, x0 - 0.01, paintedUV(v.rng.int(0, 7)), tags.none);

  roofEdge(c, x0, z0, x1, z1, H, 0.7);
  v.roof(x0 + 0.25, z0 + 0.25, x1 - 0.25, z1 - 0.25, H + 0.04);
  waterTower(c, 1.25, H + 0.04, 0.2, 0.78);
  return H + 1.2;
}

// ------------------------------------------------------------------------------- parlor

const VITRO = 0x0e1316;
const LANTERN = 0xff3a22;

/** The massage parlor: black glass, blinds lit from behind, red lanterns, the name on the fascia. */
function parlor(v: Writer): number {
  const { p, c } = v;
  const g = p.solid;
  const [x0, x1, z0, z1] = [-2.9, 2.9, -2.6, 2.2];
  const G = 3.9;
  const H = G + STOREY;
  g.surf(c.skin).box(x0, 0, z0, x1, H, z1, c.wall);
  g.surf(SURF.plain);
  const front = new Face('+z', z1);

  // The ground floor faced in black glass between chrome strips.
  front.box(g, x0, x1, 0, G, 0, 0.08, VITRO);
  front.box(g, x0, x1, G - 0.1, G, 0, 0.12, CHROME);
  front.box(g, x0, x1, 0, 0.08, 0, 0.12, CHROME);

  // The window: three panes of drawn blinds, lit, outlined in neon.
  const w0 = x0 + 0.35;
  const w1 = 0.75;
  const pw = (w1 - w0) / 3;
  for (let i = 0; i < 3; i++) p.pane(front.side, w0 + pw * i + 0.03, w0 + pw * (i + 1) - 0.03, 0.65, 2.65, z1 + 0.095, homeUV(WIN.home(1, 2)), tags.venue(v.rng.next()));
  for (let i = 1; i < 3; i++) front.box(g, w0 + pw * i - 0.035, w0 + pw * i + 0.035, 0.65, 2.65, 0.08, 0.12, CHROME);
  front.box(g, w0, w1, 0.55, 0.65, 0.08, 0.2, CHROME);
  v.tube(front, w0 - 0.08, w1 + 0.08, 0.48, 2.8, 0.12);
  v.boardUp(front, w0, w1, 0.65, 2.65, 0.17);

  // The door: frosted glass, lit from within; a step; lanterns either side.
  const d0 = 1.15;
  const d1 = 2.15;
  p.pane(front.side, d0, d1, 0.1, 2.55, z1 + 0.095, doorUV(DOOR.bright), tags.venue());
  front.box(g, d0 - 0.08, d0, 0.08, 2.63, 0.08, 0.14, CHROME);
  front.box(g, d1, d1 + 0.08, 0.08, 2.63, 0.08, 0.14, CHROME);
  front.box(g, d0 - 0.08, d1 + 0.08, 2.55, 2.63, 0.08, 0.14, CHROME);
  front.box(g, d0 - 0.3, d1 + 0.3, 0, 0.1, 0.08, 0.55, CONCRETE);
  v.boardUp(front, d0, d1, 0.1, 2.55, 0.17);
  for (const s of [d0 - 0.34, d1 + 0.34]) lantern(v, front, s, 2.72);

  // The name across the fascia, in a tube frame.
  front.box(g, -2.0, 2.0, 2.95, 3.75, 0.08, 0.2, 0x0a0a0e);
  v.nameOn(front, 0, 3.0, 3.7, 0.205);
  v.tube(front, -2.0, 2.0, 2.95, 3.75, 0.2);

  // Upstairs: blinds and red curtains; an air conditioner.
  const bw = (x1 - x0) / 3;
  for (let i = 0; i < 3; i++) v.window(front, x0 + bw * (i + 0.5), G + 0.8, 1.1, 1.6, [2, 3, 2][i], 1);
  const ac = x0 + bw * 2.5;
  front.box(g, ac - 0.3, ac + 0.3, G + 0.82, G + 1.24, 0.02, 0.5, 0xa8aaa4);
  front.box(g, ac - 0.26, ac + 0.26, G + 0.88, G + 1.18, 0.5, 0.52, 0x4a4c4a);
  front.box(g, x0, x1, G - 0.02, G + 0.14, 0, 0.12, c.trim);
  cornice(c, front, x0, x1, H, c.trim, false);
  const side = new Face('+x', x1);
  for (const z of [z0 + 1.2, z1 - 1.2]) v.window(side, z, G + 0.8, 0.85, 1.5, 3);
  p.board('-x', z0 + 0.4, z1 - 0.4, H - 1.4, H - 0.88, x0 - 0.01, paintedUV(v.rng.int(0, 7)), tags.none);

  roofEdge(c, x0, z0, x1, z1, H, 0.65);
  v.roof(x0 + 0.25, z0 + 0.25, x1 - 0.25, z1 - 0.25, H + 0.04);
  return H + 1;
}

/** A red paper lantern hanging from an iron bracket. */
function lantern(v: Writer, f: Face, s: number, y: number) {
  const g = v.p.solid;
  beam(g, f.at(s, y + 0.62, 0.08), f.at(s, y + 0.62, 0.42), 0.035, IRON);
  const [x, , z] = f.at(s, 0, 0.4);
  g.box(x - 0.012, y + 0.31, z - 0.012, x + 0.012, y + 0.62, z + 0.012, IRON);
  v.p.glow.light(tags.venue()).prism(x, z, y - 0.24, y + 0.24, 0.2, 8, LANTERN);
  g.prism(x, z, y + 0.24, y + 0.31, 0.12, 8, 0x1a1410);
  g.prism(x, z, y - 0.31, y - 0.24, 0.12, 8, 0x1a1410);
  g.box(x - 0.02, y - 0.62, z - 0.02, x + 0.02, y - 0.31, z + 0.02, 0x8a1818);
}

// ------------------------------------------------------------------------------- lounge

const DECO = 0x24212a;
const CREAM = 0xb8ae96;
const BRASS = 0xb08a40;
const CARPET = 0x7a1020;

/** The deco club: marquee, carpet, ropes, a bouncer, the name down a neon fin. */
function lounge(v: Writer): number {
  const { p, c } = v;
  const g = p.solid;
  const [x0, x1, z0, z1] = [-3.0, 3.0, -2.8, 2.0];
  const H = 8.4;
  g.surf(c.skin).box(x0, 0, z0, x1, H, z1, DECO);
  g.surf(SURF.plain);
  const front = new Face('+z', z1);

  // Fluted pilasters at the corners and either side of the middle bay upstairs.
  const flute = darken(CREAM, 0.68);
  for (const [s0, s1, y0] of [
    [x0, x0 + 0.45, 0],
    [x1 - 0.45, x1, 0],
    [-1.55, -1.2, 4.0],
    [1.2, 1.55, 4.0],
  ]) {
    front.box(g, s0, s1, y0, H + 0.5, 0, 0.18, CREAM);
    for (const k of [0.33, 0.67]) {
      const s = s0 + (s1 - s0) * k;
      front.box(g, s - 0.02, s + 0.02, y0 + 0.2, H + 0.3, 0.18, 0.2, flute);
    }
  }
  // Speed lines over the ground floor.
  for (const y of [3.95, 4.12, 4.29]) front.box(g, x0 + 0.45, x1 - 0.45, y, y + 0.07, 0, 0.07, CREAM);

  // The doors, and two red-lit windows either side.
  p.pane(front.side, -0.75, 0.75, 0, 2.55, z1 + 0.015, doorUV(DOOR.double), tags.none);
  front.box(g, -0.9, -0.75, 0, 2.7, 0, 0.12, CHROME);
  front.box(g, 0.75, 0.9, 0, 2.7, 0, 0.12, CHROME);
  front.box(g, -0.9, 0.9, 2.55, 2.7, 0, 0.12, CHROME);
  v.boardUp(front, -0.75, 0.75, 0, 2.55);
  for (const s of [-2.0, 2.0]) {
    p.pane(front.side, s - 0.42, s + 0.42, 0.75, 2.45, z1 + 0.015, homeUV(WIN.home(0, 3)), tags.venue(v.rng.next()));
    v.tube(front, s - 0.48, s + 0.48, 0.69, 2.51, 0.01);
    v.boardUp(front, s - 0.42, s + 0.42, 0.75, 2.45);
  }

  // The marquee: lit underneath, the name on its front, bulbs chasing round its edges.
  const [m0, m1, my0, my1, mo] = [-2.3, 2.3, 2.85, 3.85, 2.0];
  front.box(g, m0, m1, my0, my1, 0, mo, 0x16141c, true);
  front.box(g, m0 - 0.03, m1 + 0.03, my1, my1 + 0.06, 0, mo + 0.03, CHROME);
  front.box(g, m0 - 0.03, m1 + 0.03, my0 - 0.06, my0, 0, mo + 0.03, CHROME);
  const u0 = front.at(m0 + 0.15, my0 - 0.1, 0.15);
  const u1 = front.at(m1 - 0.15, my0 - 0.06, mo - 0.15);
  p.lit(u0[0], u0[1], u0[2], u1[0], u1[1], u1[2], 0xfff0d0, tags.venue());
  v.nameOn(front, 0, 3.07, 3.63, mo + 0.008);
  for (const y of [my0 + 0.1, my1 - 0.1]) {
    let k = 0;
    for (let o = 0.2; o < mo; o += 0.2) v.bulb(front.at(m0 - 0.05, y, o), k++);
    for (let s = m0 + 0.1; s < m1; s += 0.2) v.bulb(front.at(s, y, mo + 0.05), k++);
    for (let o = mo - 0.2; o > 0.1; o -= 0.2) v.bulb(front.at(m1 + 0.05, y, o), k++);
  }
  for (const s of [m0 + 0.25, m1 - 0.25]) beam(g, front.at(s, 5.1, 0), front.at(s, my1 + 0.04, mo - 0.15), 0.035, IRON);

  // Upstairs: a tall window grid in the middle bay, a stack of two in the left bay.
  for (const [ya, yb] of [
    [4.6, 5.95],
    [6.15, 7.55],
  ]) {
    for (let i = 0; i < 3; i++) {
      const s = -0.8 + i * 0.8;
      p.pane(front.side, s - 0.34, s + 0.34, ya, yb, z1 + 0.015, homeUV(WIN.home(0, i === 1 ? 0 : 3)), tags.venue(v.rng.next()));
    }
  }
  front.box(g, -1.2, 1.2, 5.95, 6.15, 0, 0.08, CREAM);
  for (const s of [-0.4, 0.4]) front.box(g, s - 0.06, s + 0.06, 4.6, 7.55, 0, 0.06, DECO);
  front.box(g, -1.2, 1.2, 4.45, 4.6, 0, 0.12, CREAM);
  v.window(front, -2.27, 4.8, 0.85, 1.4, 3);
  v.window(front, -2.27, 6.55, 0.85, 1.2, 0);

  // The fin: the name read downwards on both faces, a tube round its edge, bulbs up its front.
  const fs = 2.05;
  const [fy0, fy1, fo0, fo1] = [4.4, 9.3, 0.25, 1.35];
  front.box(g, fs - 0.07, fs + 0.07, fy0, fy1, fo0, fo1, 0x16141c, true);
  for (const y of [fy0 + 0.3, fy1 - 0.45]) front.box(g, fs - 0.03, fs + 0.03, y, y + 0.06, 0, fo0, IRON);
  v.nameDown(fs, 0.07, z1, fo0 + 0.06, fo1 - 0.06, fy0 + 0.45, fy1 - 0.45);
  for (const side of [new Face('+x', fs + 0.07), new Face('-x', fs - 0.07)]) v.tube(side, z1 + fo0 + 0.03, z1 + fo1 - 0.03, fy0 + 0.1, fy1 - 0.1, 0, v.neon, 0.04);
  let k = 0;
  for (let y = fy0 + 0.15; y < fy1 - 0.1; y += 0.2) v.bulb(front.at(fs, y, fo1 + 0.05), k++);
  const top = front.at(fs, 0, (fo0 + fo1) / 2);
  p.glow.light(tags.venue()).prism(top[0], top[2], fy1, fy1 + 0.32, 0.15, 8, v.neon);

  // The stepped crown, with neon strips.
  roofEdge(c, x0, z0, x1, z1, H, 0.5);
  g.box(-1.55, H, z1 - 0.5, 1.55, H + 1.1, z1 + 0.02, DECO);
  g.box(-0.85, H, z1 - 0.5, 0.85, H + 1.75, z1 + 0.04, DECO);
  g.box(-1.6, H + 1.1, z1 - 0.55, 1.6, H + 1.18, z1 + 0.07, CREAM);
  g.box(-0.9, H + 1.75, z1 - 0.55, 0.9, H + 1.83, z1 + 0.09, CREAM);
  for (const s of [-0.45, 0, 0.45]) p.lit(s - 0.03, H + 0.25, z1 + 0.04, s + 0.03, H + 1.6, z1 + 0.09, v.neon, tags.venue());
  for (const s of [-1.2, 1.2]) p.lit(s - 0.03, H + 0.25, z1 + 0.02, s + 0.03, H + 0.95, z1 + 0.07, v.neon, tags.venue());

  // The red carpet to the kerb, brass posts and velvet ropes, the man on the door.
  g.box(-0.62, 0, z1, 0.62, 0.035, z1 + 2.8, CARPET);
  const posts = [0.6, 1.5, 2.4];
  for (const sx of [-0.95, 0.95]) {
    for (const o of posts) {
      g.prism(sx, z1 + o, 0, 0.05, 0.16, 8, BRASS);
      g.prism(sx, z1 + o, 0.05, 0.9, 0.045, 6, BRASS);
      g.prism(sx, z1 + o, 0.9, 1.0, 0.075, 6, BRASS);
    }
    for (let i = 0; i < posts.length - 1; i++) {
      const a = z1 + posts[i];
      const b = z1 + posts[i + 1];
      const m = (a + b) / 2;
      beam(g, [sx, 0.88, a], [sx, 0.66, m], 0.045, 0x8a1020);
      beam(g, [sx, 0.66, m], [sx, 0.88, b], 0.045, 0x8a1020);
    }
  }
  bouncer(g, 1.45, z1 + 0.45);

  const side = new Face('+x', x1);
  for (const z of [z0 + 1.2, z1 - 1.2]) v.window(side, z, 4.8, 0.85, 1.6, 3);
  const back = new Face('-z', z0);
  p.pane(back.side, x0 + 0.5, x0 + 1.4, 0.02, 2.3, z0 - 0.015, doorUV(DOOR.steel), tags.none);
  // Air handlers for a packed room.
  g.box(-2.4, H, z0 + 0.5, -0.6, H + 1.1, z0 + 1.7, 0x5a5e64);
  g.box(-2.3, H + 1.1, z0 + 0.6, -0.7, H + 1.16, z0 + 1.6, 0x3a3e44);
  g.prism(1.4, z0 + 1.2, H, H + 0.8, 0.45, 8, 0x5a5e64);
  g.prism(1.4, z0 + 1.2, H + 0.8, H + 0.9, 0.5, 8, 0x3a3e44);
  return H + 1.8;
}

/** The doorman: long coat, hat, arms folded. Facing +z. */
function bouncer(g: Geo, x: number, z: number) {
  const COAT = 0x16161c;
  const SKIN = 0x8a6a50;
  const HAT = 0x101014;
  g.box(x - 0.2, 0, z - 0.12, x - 0.03, 0.85, z + 0.12, 0x1a1a20);
  g.box(x + 0.03, 0, z - 0.12, x + 0.2, 0.85, z + 0.12, 0x1a1a20);
  g.box(x - 0.3, 0.5, z - 0.17, x + 0.3, 1.55, z + 0.17, COAT);
  g.box(x - 0.36, 1.3, z - 0.18, x + 0.36, 1.58, z + 0.18, COAT);
  g.box(x - 0.42, 0.95, z - 0.1, x - 0.3, 1.5, z + 0.1, COAT);
  g.box(x + 0.3, 0.95, z - 0.1, x + 0.42, 1.5, z + 0.1, COAT);
  g.box(x - 0.34, 1.05, z + 0.12, x + 0.34, 1.22, z + 0.26, COAT);
  g.box(x - 0.08, 1.58, z - 0.08, x + 0.08, 1.64, z + 0.08, SKIN);
  g.box(x - 0.12, 1.64, z - 0.12, x + 0.12, 1.88, z + 0.12, SKIN);
  g.box(x - 0.23, 1.86, z - 0.23, x + 0.23, 1.89, z + 0.23, HAT);
  g.box(x - 0.13, 1.89, z - 0.13, x + 0.13, 2.02, z + 0.13, HAT);
  g.box(x - 0.135, 1.9, z - 0.135, x + 0.135, 1.94, z + 0.135, 0x3a1418);
}

// ------------------------------------------------------------------------------- villa

const LIME = 0x9a9282;
const LIME_LT = 0xb0a898;
const LIME_DK = 0x7e776a;
const SLATE = 0x2e3440;
const GILT = 0xc9a24a;
const HEDGE = 0x24301f;

/** The townhouse on the hill: limestone, a porch, a mansard, iron railings and a gate. */
function villa(v: Writer): number {
  const { p, c } = v;
  const g = p.solid;
  const [x0, x1, z0, z1] = [-2.8, 2.8, -2.9, 0.6];
  const G = 3.4;
  const H = G + 2 * STOREY;
  g.surf(c.skin).box(x0, 0, z0, x1, H, z1, LIME);
  const front = new Face('+z', z1);

  // Rusticated ground floor on a plinth; belt courses; quoins up the corners.
  front.box(g, x0, x1, 0, G, 0, 0.06, LIME);
  g.surf(SURF.plain);
  for (let y = 0.95; y < G - 0.1; y += 0.45) front.box(g, x0, x1, y, y + 0.04, 0.05, 0.075, LIME_DK);
  front.box(g, x0, x1, 0, 0.5, 0, 0.12, LIME_DK);
  front.box(g, x0, x1, G - 0.05, G + 0.2, 0, 0.16, LIME_LT);
  front.box(g, x0, x1, G + STOREY - 0.05, G + STOREY + 0.1, 0, 0.1, LIME_LT);
  for (let y = G + 0.2, i = 0; y < H - 0.4; y += 0.45, i++) {
    const len = i % 2 ? 0.32 : 0.55;
    front.box(g, x0, x0 + len, y, y + 0.4, 0, 0.05, LIME_LT);
    front.box(g, x1 - len, x1, y, y + 0.4, 0, 0.05, LIME_LT);
  }

  // Ground floor: tall windows either side of the porch.
  for (const s of [-1.95, 1.95]) v.window(front, s, 0.95, 0.95, 1.95, 1, 1, 0.06);

  // The porch: steps, the door and its fanlight, columns, an entablature, gold lamps.
  for (let k = 0; k < 4; k++) front.box(g, -1.15, 1.15, 0, 0.15 * (k + 1), 0.06, 1.55 - k * 0.3, LIME_LT);
  p.pane(front.side, -0.62, 0.62, 0.6, 2.8, z1 + 0.075, doorUV(DOOR.double), tags.none);
  p.pane(front.side, -0.62, 0.62, 2.85, 3.12, z1 + 0.075, homeUV(WIN.home(1, 0)), tags.venue());
  v.boardUp(front, -0.62, 0.62, 0.6, 3.12, 0.14);
  for (const s of [-0.95, 0.95]) {
    const [x, , z] = front.at(s, 0, 0.95);
    g.prism(x, z, 0.6, 3.2, 0.13, 8, LIME_LT);
    g.box(x - 0.19, 0.6, z - 0.19, x + 0.19, 0.78, z + 0.19, LIME_LT);
    g.box(x - 0.19, 3.08, z - 0.19, x + 0.19, 3.25, z + 0.19, LIME_LT);
  }
  front.box(g, -1.25, 1.25, 3.25, 3.55, 0.06, 1.2, LIME_LT);
  front.box(g, -1.35, 1.35, 3.55, 3.65, 0.06, 1.3, LIME_DK);
  front.box(g, -1.3, 1.3, 4.45, 4.5, 1.18, 1.24, IRON);
  for (let s = -1.3; s <= 1.31; s += 0.13) front.box(g, s - 0.012, s + 0.012, 3.65, 4.47, 1.19, 1.23, IRON);
  for (const s of [-1.3, 1.27]) front.box(g, s, s + 0.03, 4.45, 4.5, 0.06, 1.24, IRON);
  for (const s of [-0.8, 0.8]) {
    const l = front.at(s, 2.35, 0.24);
    p.lit(l[0] - 0.08, l[1] - 0.15, l[2] - 0.08, l[0] + 0.08, l[1] + 0.15, l[2] + 0.08, v.neon, tags.venue());
    g.box(l[0] - 0.1, l[1] + 0.15, l[2] - 0.1, l[0] + 0.1, l[1] + 0.21, l[2] + 0.1, IRON);
    g.box(l[0] - 0.05, l[1] - 0.2, l[2] - 0.05, l[0] + 0.05, l[1] - 0.15, l[2] + 0.05, IRON);
    front.box(g, s - 0.03, s + 0.03, 2.48, 2.54, 0.06, 0.24, IRON);
  }

  // Upstairs: French windows to balconettes, smaller windows above, pediments.
  for (const s of [-1.95, 0, 1.95]) {
    v.window(front, s, G + 0.35, 1.0, 2.2, 0, 1);
    front.box(g, s - 0.72, s + 0.72, G + 2.79, G + 2.9, 0, 0.2, LIME_LT);
    if (s !== 0) balconette(g, front, s, G + 0.3, 1.3);
    v.window(front, s, G + STOREY + 0.8, 0.95, 1.6, v.rng.pick([0, 1]), 1);
  }

  // Cornice all round, bracketed on the front; the slate mansard with dormers; chimneys.
  g.box(x0 - 0.1, H, z0 - 0.1, x1 + 0.1, H + 0.3, z1 + 0.1, LIME_DK);
  cornice(c, front, x0, x1, H, LIME_DK, true);
  const m0 = H + 0.3;
  const m1 = H + 2.5;
  const i = 0.85;
  g.surf(SURF.slate);
  g.quad([x0, m0, z1], [x1, m0, z1], [x1 - i, m1, z1 - i], [x0 + i, m1, z1 - i], SLATE);
  g.quad([x1, m0, z0], [x0, m0, z0], [x0 + i, m1, z0 + i], [x1 - i, m1, z0 + i], SLATE);
  g.quad([x1, m0, z1], [x1, m0, z0], [x1 - i, m1, z0 + i], [x1 - i, m1, z1 - i], SLATE);
  g.quad([x0, m0, z0], [x0, m0, z1], [x0 + i, m1, z1 - i], [x0 + i, m1, z0 + i], SLATE);
  g.surf(SURF.tar).box(x0 + i, m1 - 0.02, z0 + i, x1 - i, m1 + 0.06, z1 - i, darken(SLATE, 0.8));
  g.surf(SURF.plain);
  for (let x = x0 + i + 0.1; x < x1 - i; x += 0.2) g.box(x - 0.015, m1 + 0.06, z1 - i - 0.015, x + 0.015, m1 + 0.32, z1 - i + 0.015, IRON);
  g.box(x0 + i, m1 + 0.26, z1 - i - 0.02, x1 - i, m1 + 0.3, z1 - i + 0.02, IRON);
  for (const s of [-1.4, 1.4]) {
    const top = m0 + 1.55;
    g.box(s - 0.5, m0 + 0.1, z1 - 1.0, s + 0.5, top, z1 - 0.12, LIME_LT);
    p.pane('+z', s - 0.3, s + 0.3, m0 + 0.3, m0 + 1.35, z1 - 0.105, homeUV(WIN.home(1, 0)), tags.venue(v.rng.next()));
    g.tri([s - 0.6, top, z1 - 0.08], [s + 0.6, top, z1 - 0.08], [s, top + 0.4, z1 - 0.08], LIME_LT);
    para(g.surf(SURF.slate), [s - 0.64, top - 0.02, z1 - 1.0], [0.64, 0.44, 0], [0, 0.07, 0], [0, 0, 0.96], SLATE);
    para(g, [s, top + 0.42, z1 - 1.0], [0.64, -0.44, 0], [0, 0.07, 0], [0, 0, 0.96], SLATE);
    g.surf(SURF.plain);
  }
  for (const cx of [x0 + 1.2, x1 - 1.2]) {
    g.surf(SURF.brick).box(cx - 0.3, H, -1.6, cx + 0.3, m1 + 1.0, -1.0, 0x6e3428);
    g.surf(SURF.plain);
    g.box(cx - 0.35, m1 + 1.0, -1.65, cx + 0.35, m1 + 1.1, -0.95, LIME_DK);
    for (const dz of [-0.15, 0.15]) g.prism(cx, -1.3 + dz, m1 + 1.1, m1 + 1.35, 0.08, 6, 0x8a4a2a);
  }
  const back = new Face('-z', z0);
  for (const y of [1.0, G + 0.6, G + STOREY + 0.6]) for (const s of [-1.6, 1.6]) v.window(back, s, y, 0.9, 1.7, v.rng.pick([0, 1]), 1);

  // The garden: lawn, a flagstone path, clipped hedges, topiaries in pots.
  const fz = 2.95;
  g.surf(SURF.grass).box(x0 - 0.25, 0, z1, x1 + 0.25, 0.06, fz, 0x2a3424);
  g.surf(SURF.paving).box(-0.62, 0.06, z1 + 1.5, 0.62, 0.08, fz, 0x6a665e);
  g.surf(SURF.plain);
  for (const k of [-1, 1]) {
    g.box(k * 1.32, 0, fz - 0.55, k * 3.0, 0.85, fz - 0.12, HEDGE);
    const tx = k * 1.75;
    const tz = z1 + 1.0;
    g.prism(tx, tz, 0, 0.4, 0.22, 8, 0x5a4a3a);
    g.prism(tx, tz, 0.4, 0.55, 0.08, 6, 0x3a2a1a);
    g.cone(tx, tz, 0.5, 1.3, 0.4, 8, HEDGE);
  }

  // Railings with gilt spear tips; the gate between stone piers, gold lanterns on top.
  const rail = (a: number, b: number) => {
    g.box(a, 0, fz - 0.08, b, 0.32, fz + 0.08, LIME_DK);
    g.box(a, 0.45, fz - 0.015, b, 0.49, fz + 0.015, IRON);
    g.box(a, 1.3, fz - 0.015, b, 1.34, fz + 0.015, IRON);
    for (let x = a + 0.07; x < b - 0.03; x += 0.13) {
      g.box(x - 0.012, 0.32, fz - 0.012, x + 0.012, 1.42, fz + 0.012, IRON);
      g.cone(x, fz, 1.42, 0.09, 0.035, 4, GILT);
    }
  };
  rail(-3.05, -1.3);
  rail(1.3, 3.05);
  for (const k of [-1, 1]) {
    const a = k * 0.85;
    const b = k * 1.3;
    const cx = (a + b) / 2;
    g.box(a, 0, fz - 0.22, b, 1.85, fz + 0.22, LIME_LT);
    g.box(a - k * 0.05, 1.85, fz - 0.27, b + k * 0.05, 1.97, fz + 0.27, LIME_DK);
    g.box(cx - 0.1, 1.97, fz - 0.1, cx + 0.1, 2.05, fz + 0.1, IRON);
    p.lit(cx - 0.12, 2.05, fz - 0.12, cx + 0.12, 2.42, fz + 0.12, v.neon, tags.venue());
    g.cone(cx, fz, 2.42, 0.2, 0.18, 4, IRON, Math.PI / 4);
    g.box(cx - 0.02, 2.6, fz - 0.02, cx + 0.02, 2.72, fz + 0.02, GILT);
  }
  // The gate's two leaves, shut, with a gilt boss.
  g.box(-0.85, 0.1, fz - 0.015, 0.85, 0.15, fz + 0.015, IRON);
  g.box(-0.85, 0.55, fz - 0.015, 0.85, 0.6, fz + 0.015, IRON);
  g.box(-0.85, 1.45, fz - 0.015, 0.85, 1.5, fz + 0.015, IRON);
  for (let x = -0.78; x < 0.8; x += 0.12) {
    g.box(x - 0.012, 0.1, fz - 0.012, x + 0.012, 1.58, fz + 0.012, IRON);
    g.cone(x, fz, 1.58, 0.09, 0.035, 4, GILT);
  }
  g.box(-0.1, 0.9, fz - 0.03, 0.1, 1.1, fz + 0.03, GILT);
  // The arch over the gate, the name in gold script on it.
  let prev: V3 = [-0.85, 1.97, fz];
  for (let k = 1; k <= 8; k++) {
    const t = k / 8;
    const next: V3 = [-0.85 + 1.7 * t, 1.97 + Math.sin(t * Math.PI) * 0.62, fz];
    beam(g, prev, next, 0.04, IRON);
    prev = next;
  }
  g.box(-0.68, 2.06, fz - 0.025, 0.68, 2.42, fz + 0.025, 0x0c0c10);
  v.nameOn(new Face('+z', fz), 0, 2.09, 2.39, 0.03);
  v.nameOn(new Face('-z', fz), 0, 2.09, 2.39, 0.03);
  return m1 + 0.4;
}

/** A shallow stone balcony with an iron railing under a French window. */
function balconette(g: Geo, f: Face, s: number, y: number, w: number) {
  f.box(g, s - w / 2, s + w / 2, y - 0.1, y, 0, 0.42, LIME_LT);
  f.box(g, s - w / 2, s + w / 2, y + 0.85, y + 0.9, 0.36, 0.41, IRON);
  for (let t = s - w / 2 + 0.03; t <= s + w / 2; t += 0.125) f.box(g, t - 0.012, t + 0.012, y, y + 0.88, 0.37, 0.4, IRON);
  for (const e of [s - w / 2, s + w / 2 - 0.03]) f.box(g, e, e + 0.03, y + 0.85, y + 0.9, 0, 0.41, IRON);
}

// ------------------------------------------------------------------------------- empty lots

const RUBBLE = [0x5a524a, 0x6a4a3a, 0x4a4844, 0x7a6a58, 0x3a3634];
const POST = 0x5a5e62;

/**
 * An empty lot: a cracked concrete pad (`pad`, always there) and, while it's to let, a chain-link
 * fence with its gate hanging open, rubble, weeds, a burnt-out drum and a lease board (`sign`).
 */
export function noirLot(seed: number, padColor: number): { pad: THREE.Mesh[]; sign: THREE.Group } {
  const rng = new Rng(seed);
  const S = PARCEL_SIZE / 2;
  const base = new NoirParts();
  const b = base.solid;
  b.surf(SURF.paving).box(-S, 0, -S, S, 0.08, S, padColor);
  for (let i = 0; i < 6; i++) {
    const x = rng.range(-S + 0.3, S - 1.5);
    const z = rng.range(-S + 0.3, S - 1.5);
    b.box(x, 0.08, z, x + rng.range(0.6, 1.6), 0.084, z + rng.range(0.4, 1.4), darken(padColor, rng.range(0.72, 0.88)));
  }
  // A puddle.
  b.surf(SURF.plain);
  const px = rng.range(-1.5, 1.0);
  b.box(px, 0.08, 0.6, px + 1.3, 0.086, 1.4, 0x1a2026);
  const pad = base.meshes(true);
  for (const m of pad) m.castShadow = false;

  const p = new NoirParts();
  const g = p.solid;
  const h = 2.1;
  const panel = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az);
    p.fence.quad([ax, 0.06, az], [bx, 0.06, bz], [bx, h, bz], [ax, h, az], 0xffffff, [0, 0, len * 8, (h - 0.06) * 8]);
    beam(g, [ax, h, az], [bx, h, bz], 0.045, POST);
    beam(g, [ax, 0.1, az], [bx, 0.1, bz], 0.02, POST);
  };
  const post = (x: number, z: number) => {
    g.prism(x, z, 0, h + 0.1, 0.045, 6, POST);
    g.prism(x, z, h + 0.1, h + 0.14, 0.06, 6, POST);
  };
  const run = (ax: number, az: number, bx: number, bz: number) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.1));
    for (let i = 0; i < n; i++) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      panel(ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1);
    }
    for (let i = 0; i <= n; i++) post(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
  };
  run(-S, S, -1.0, S);
  run(0.5, S, S, S);
  run(-S, S, -S, -S);
  run(S, S, S, -S);
  run(-S, -S, S, -S);
  // The gate, hanging open into the lot.
  const a = 1.15;
  panel(-1.0, S, -1.0 + Math.cos(-a) * 1.45, S + Math.sin(-a) * 1.45);

  // The lease board, wired to the fence.
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), new THREE.MeshStandardMaterial({ map: leaseBoard(), roughness: 0.85 }));
  board.position.set(1.85, 1.35, S + 0.05);
  board.rotation.z = rng.range(-0.04, 0.04);
  board.castShadow = true;

  // Rubble: a brick pile, broken slabs, an old tyre, a rusted drum, weeds along the fence.
  const pile = (cx: number, cz: number, r: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const ang = rng.next() * Math.PI * 2;
      const d = Math.sqrt(rng.next()) * r;
      const x = cx + Math.cos(ang) * d;
      const z = cz + Math.sin(ang) * d;
      const top = 0.08 + (1 - d / r) * 0.45 * rng.range(0.6, 1);
      const s = rng.range(0.14, 0.32);
      g.box(x - s, 0.08, z - s * 0.6, x + s, top, z + s * 0.6, rng.pick(RUBBLE));
    }
  };
  pile(rng.range(-1.8, -0.8), rng.range(-1.8, -0.6), 0.9, 18);
  pile(rng.range(0.8, 1.8), rng.range(-2.0, -1.0), 0.6, 9);
  for (let i = 0; i < 3; i++) {
    const x = rng.range(-2.2, 2.0);
    const z = rng.range(-1.0, 1.8);
    para(g, [x, 0.08, z], [rng.range(0.6, 1.1), rng.range(0.05, 0.25), 0], [0, 0.1, 0], [0.1, 0, rng.range(0.4, 0.8)], darken(padColor, 1.1));
  }
  const tx = rng.range(0.6, 2.0);
  const tz = rng.range(0.2, 1.6);
  g.prism(tx, tz, 0.08, 0.3, 0.34, 10, 0x141416);
  g.prism(tx, tz, 0.3, 0.31, 0.16, 10, 0x0a0a0c);
  const dx = rng.range(-2.4, -1.6);
  const dz = rng.range(0.6, 2.0);
  g.prism(dx, dz, 0.08, 0.95, 0.29, 10, 0x6a3420);
  for (const y of [0.35, 0.68]) g.prism(dx, dz, y, y + 0.04, 0.3, 10, 0x4a2418);
  for (let i = 0; i < 26; i++) {
    const along = rng.range(-S + 0.2, S - 0.2);
    const edge = rng.int(0, 2);
    const [x, z] = edge === 0 ? [along, -S + rng.range(0.1, 0.5)] : edge === 1 ? [-S + rng.range(0.1, 0.5), along] : [S - rng.range(0.1, 0.5), along];
    g.cone(x, z, 0.08, rng.range(0.25, 0.7), rng.range(0.08, 0.2), 4, rng.pick([0x3a4a2a, 0x4a5430, 0x5a5a34, 0x2f3d27]), rng.next() * 3);
  }

  const sign = new THREE.Group();
  for (const m of p.meshes(true)) sign.add(m);
  sign.add(board);
  return { pad, sign };
}
