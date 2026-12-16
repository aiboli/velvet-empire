import * as THREE from 'three';
import { BILLS, BILL_IDS, type BillId, type BillShape } from '../../config/bills';
import { LOT_SIZE, landmarkLand } from '../../plan/build';
import { add, closestOnLine, convexOverlap, dist, inPoly, mul, rect, right } from '../../plan/geom';
import type { CityPlan, Poly, Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import { BASE_Y } from '../layout';
import type { Surfaces } from '../planSurfaces';
import { billSize, isPainted } from './billArt';
import { fixtureSize, type Fixture } from './frontages';
import { tags } from './light';
import { para, type NoirParts } from './parts';
import type { Round } from './rounds';
import { SURF } from './surface';
import { billUV } from './textures';

/**
 * Pastes the bills (config/bills.ts) up round Rustport: on advertising columns and notice boards
 * set back from the footway, on lamp posts, on the newsstands, and on whatever bare wall the
 * buildings left at street level (closed shutters, sides of houses, tin sheds, hoardings). Nothing
 * stands on the walking line, and the choice is seeded, so the town is the same every time.
 *
 * Round the corners and down the alleys behind the blocks it's the small, wide ones instead:
 * trades, neighbours' messages, and paint straight on the brick (`pasteAlleys`).
 */

const IRON = 0x232a2c, TEAL = 0x1d4846, BRASS = 0xa88348, WOOD = 0x5c4030, PLANK = 0x7a5a3e, CORK = 0x9a7a52, WARM = 0xffc27a;

/** The Herald's headlines: only on newsstands, and outside its own door. */
const PLACARDS: readonly BillId[] = ['fog', 'denies', 'paid'];

/** Dealt so the same bill doesn't turn up twice in one place, and all of them turn up somewhere. */
class Dealer {
  private readonly dealt = new Map<BillId, number>();
  private readonly seen: { id: BillId; p: Pt }[] = [];
  constructor(private readonly rng: Rng) {}

  near(id: BillId, p: Pt, apart: number) {
    return this.seen.some(s => s.id === id && dist(s.p, p) < apart);
  }
  pick(shapes: readonly BillShape[], p: Pt, apart: number, district?: string): BillId {
    const id = this.choose(shapes, p, apart, district);
    this.note(id, p);
    return id;
  }
  /** The same, for one that may turn out not to fit: `note` it once it's up. */
  choose(shapes: readonly BillShape[], p: Pt, apart: number, district?: string, painted = false): BillId {
    const pool = BILL_IDS.filter(id => shapes.includes(BILLS[id].shape) && !PLACARDS.includes(id) && !REPLIES.includes(id) && isPainted(id) === painted);
    const free = pool.filter(id => !this.near(id, p, apart));
    return this.rng.weighted(free.length ? free : pool, b =>
      (district && BILLS[b].near?.includes(district) ? 3 : 1) / (1 + (this.dealt.get(b) ?? 0)) ** 2);
  }
  note(id: BillId, p: Pt) {
    this.dealt.set(id, (this.dealt.get(id) ?? 0) + 1);
    this.seen.push({ id, p });
  }
}

// ------------------------------------------------------------------------------- things to paste on

type StandKind = 'column' | 'board';
const STAND_SIZE: Record<StandKind, [number, number]> = { column: [1.7, 1.7], board: [2.9, 0.9] };

interface StandSpec {
  kind: StandKind;
  /** As near here as there's room. */
  by: Pt;
  bills: readonly BillId[];
  /** Past where you play. */
  out?: boolean;
}
const at = (x: number, y: number): Pt => ({ x, y });
type LampSpot = { x: number; z: number; ry: number };

/** Boards: a poster, two notices and two scraps on the front; two posters and a notice on the back. */
const STANDS: readonly StandSpec[] = [
  // Outside Precinct 9 and City Hall, on the way to the ferry, and along Dockside Row.
  { kind: 'board', by: at(52, 31), bills: ['neighbour', 'hat', 'wanted', 'whistle', 'foundcat', 'eyes', 'purdy', 'lawyer'] },
  { kind: 'board', by: at(-38, -54), bills: ['purdy', 'nobills', 'gulls', 'trumpet', 'crypto', 'nimbus', 'stars', 'mortgage'] },
  { kind: 'board', by: at(84, 30), bills: ['cruise', 'ferry', 'gulls', 'swim', 'lostcat', 'visit', 'cargo', 'hospital'] },
  { kind: 'board', by: at(44, 56), bills: ['farewell', 'room', 'painter', 'thanks', 'book', 'glass', 'cash', 'lawyer'] },
  { kind: 'board', by: at(17, -8), bills: ['dots', 'daycare', 'nobills', 'lostcat', 'crypto', 'flirtr', 'auto', 'mortgage'] },
  { kind: 'board', by: at(-46, 33), bills: ['laundry', 'radios', 'room', 'foundcat', 'book', 'farewell', 'cargo', 'painter'] },
  { kind: 'board', by: at(2, -68), bills: ['visit', 'mortgage', 'ferry', 'trumpet', 'thanks', 'herald', 'eyes', 'daycare'] },
  { kind: 'board', by: at(44, -50), bills: ['nimbus', 'hospital', 'daycare', 'whistle', 'swim', 'auto', 'stars', 'wanted'] },
  { kind: 'column', by: at(1, 3), bills: ['purdy', 'eyes', 'farewell', 'flirtr', 'book', 'trumpet', 'crypto'] },
  { kind: 'column', by: at(36, -2), bills: ['herald', 'neighbour', 'dots', 'visit', 'lostcat', 'whistle', 'thanks'] },
  { kind: 'column', by: at(-15, -56), bills: ['nimbus', 'cash', 'purdy', 'cruise', 'foundcat', 'crypto', 'book'] },
  { kind: 'column', by: at(59, -22), bills: ['auto', 'stars', 'herald', 'flirtr', 'trumpet', 'swim', 'lostcat'] },
  { kind: 'column', by: at(86, -12), bills: ['eyes', 'glass', 'cruise', 'neighbour', 'whistle', 'book', 'foundcat'] },
  { kind: 'column', by: at(-28, 5), bills: ['laundry', 'cash', 'cargo', 'farewell', 'swim', 'thanks', 'whistle'] },
  { kind: 'column', by: at(-12, 52), bills: ['glass', 'dots', 'laundry', 'cargo', 'lostcat', 'book', 'swim'] },
  // In Northgate round the corner from the hotel, in the East End, and where Saltmarsh begins.
  { kind: 'board', by: at(-64, -112), bills: ['trumpet', 'lawyer', 'daycare', 'mortgage', 'stars', 'visit', 'flirtr', 'herald'], out: true },
  { kind: 'board', by: at(136, -56), bills: ['room', 'auto', 'lostcat', 'daycare', 'hospital', 'cash', 'purdy', 'laundry'], out: true },
  { kind: 'board', by: at(-112, 16), bills: ['gulls', 'cargo', 'wanted', 'foundcat', 'ferry', 'swim', 'nobills', 'thanks'], out: true },
];

/** The cast-iron column: posters round a drum under a little roof, with a lamp in the eaves. */
function writeColumn(p: NoirParts, bills: readonly BillId[], seed: number) {
  const g = p.solid.surf(SURF.plain), lamp = tags.underLamp(seed, 0.34), R = 0.62;
  g.prism(0, 0, 0, 0.2, 0.76, 12, IRON);
  g.prism(0, 0, 0.2, 0.36, 0.69, 12, TEAL);
  // Years of old paste.
  g.prism(0, 0, 0.36, 2.64, 0.605, 16, 0x8a7c62, 0, Math.PI * 2, false);
  g.prism(0, 0, 2.6, 2.74, 0.7, 12, BRASS);
  g.prism(0, 0, 2.74, 3.02, 0.62, 12, TEAL);
  g.prism(0, 0, 3.02, 3.13, 0.84, 12, IRON);
  g.cone(0, 0, 3.13, 0.5, 0.78, 12, TEAL);
  g.prism(0, 0, 3.5, 3.74, 0.09, 8, BRASS);
  g.cone(0, 0, 3.74, 0.2, 0.1, 8, BRASS);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6, x = Math.cos(a) * 0.76, z = Math.sin(a) * 0.76;
    p.lit(x - 0.035, 2.93, z - 0.035, x + 0.035, 3.0, z + 0.035, WARM, tags.lamp(seed));
  }
  p.emit(0, 0.5, 0, { color: WARM, tag: tags.lamp(seed), pool: 3.6, power: 0.5, halo: 0.7 });
  // Wrapped round the drum in upright strips.
  const wrap = (id: BillId, turn: number, y: number, w: number) => {
    const [pw, ph] = billSize(id), h = (w * ph) / pw, [u0, v0, u1, v1] = billUV(id), arc = w / R, n = 5;
    const rim = (k: number, up: number): [number, number, number] => {
      const a = turn + (k / n - 0.5) * arc;
      return [Math.sin(a) * R, up, Math.cos(a) * R];
    };
    for (let k = 0; k < n; k++) {
      const a = u0 + ((u1 - u0) * k) / n, b = u0 + ((u1 - u0) * (k + 1)) / n;
      p.sign.light(lamp).quad(rim(k, y - h / 2), rim(k + 1, y - h / 2), rim(k + 1, y + h / 2), rim(k, y + h / 2), 0xffffff, [a, v0, b, v1]);
    }
    p.post(id, [Math.sin(turn) * R, y, Math.cos(turn) * R], [Math.cos(turn), 0, -Math.sin(turn)], [Math.sin(turn), 0, Math.cos(turn)], w, h);
  };
  bills.slice(0, 4).forEach((id, i) => wrap(id, (i * Math.PI) / 2, 1.86, 0.88));
  bills.slice(4).forEach((id, i) => wrap(id, ((i * 2 + 1) * Math.PI) / 3, 0.82, 0.46));
}

/** A roofed notice board on two posts, read from both sides. */
function writeBoard(p: NoirParts, bills: readonly BillId[], rng: Rng, seed: number) {
  const g = p.solid.surf(SURF.wood), lamp = tags.underLamp(seed, 0.34), X = 1.22;
  for (const s of [-1, 1]) g.box(s * X - 0.07, 0, -0.07, s * X + 0.07, 2.62, 0.07, WOOD);
  g.box(-X, 0.78, -0.035, X, 2.42, 0.035, PLANK, true);
  for (const s of [-1, 1]) {
    for (const [y0, y1] of [[0.72, 0.8], [2.38, 2.48]]) g.box(-X, y0, s * 0.035, X, y1, s * 0.08, WOOD, true);
    g.box(-X + 0.07, 0.8, s * 0.035, X - 0.07, 2.38, s * 0.045, CORK);
    para(g, [-X - 0.28, 2.56, s * 0.36], [2 * X + 0.56, 0, 0], [0, 0.05, 0], [0, 0.3, -s * 0.36], 0x33403c);
  }
  g.surf(SURF.plain).box(-X - 0.28, 2.85, -0.04, X + 0.28, 2.92, 0.04, IRON);
  for (const s of [-1, 1]) p.lit(-0.7, 2.5, s * 0.17 - 0.025, 0.7, 2.54, s * 0.17 + 0.025, WARM, tags.lamp(seed));
  p.emit(0, 0.5, 0.3, { color: WARM, tag: tags.lamp(seed), pool: 3.4, power: 0.5, halo: 0.6 });
  const pin = (id: BillId, side: '+z' | '-z', x: number, y: number, w: number) => {
    const e = side === '+z' ? 1 : -1, h = (w * billSize(id)[1]) / billSize(id)[0];
    p.bill(id, side, x * e, y, w, e * 0.052, rng.range(-0.05, 0.05), lamp);
    g.box(x * e - 0.02, y + h / 2 - 0.07, e * 0.05, x * e + 0.02, y + h / 2 - 0.03, e * 0.075, rng.pick([0xa8342a, BRASS, 0x2f5f86]));
  };
  const [poster, noticeA, noticeB, noteA, noteB, backA, backB, backC] = bills;
  pin(poster, '+z', -0.69, 1.59, 0.92);
  pin(noticeA, '+z', 0.11, 1.9, 0.6);
  pin(noteA, '+z', 0.09, 1.14, 0.5);
  pin(noteB, '+z', 0.8, 2.06, 0.48);
  pin(noticeB, '+z', 0.78, 1.31, 0.66);
  pin(backA, '-z', -0.66, 1.59, 0.9);
  pin(backB, '-z', 0.28, 1.6, 0.86);
  pin(backC, '-z', 0.96, 1.5, 0.36);
}

// ------------------------------------------------------------------------------- where

/** Finds room for each stand: on the frontage behind the footway, clear of plots, lots and furniture. */
function placeStands(plan: CityPlan, kerbs: Surfaces['kerbs'], fixtures: readonly Fixture[], lamps: readonly LampSpot[]) {
  const taken: Poly[] = [
    ...plan.parcels.map(p => rect(p.c, right(p.f), p.w, p.d)),
    ...plan.courts.map(c => c.footprint),
    ...plan.lots.map(l => rect(l.c, right(l.f), LOT_SIZE + 1, LOT_SIZE + 1)),
    ...fixtures.map(f => rect(f.at, right(f.front), fixtureSize[f.kind][0] + 0.8, fixtureSize[f.kind][1] + 0.6)),
    // The buildings with ground of their own.
    ...landmarkLand(plan),
  ];
  const out: (StandSpec & { c: Pt; front: Pt })[] = [];
  for (const spec of STANDS) {
    const [w, d] = STAND_SIZE[spec.kind];
    let best: { c: Pt; front: Pt; r: Poly } | null = null, score = 34;
    for (const { p: kerb, out: front, block } of kerbs) {
      const b = plan.blocks[block];
      if (!b.inner.length || plan.lots.some(l => dist(l.walk, kerb) < 4.5)) continue;
      for (const along of [0, 1.3, -1.3]) {
        const p = add(kerb, mul(right(front), along));
        // Boards had rather look south, towards the usual view.
        const far = dist(p, spec.by) + (spec.kind === 'board' ? (1 - front.y) * 5 : 0);
        // Not with a lamp post down the middle of it.
        if (far >= score || lamps.some(l => Math.hypot(l.x - p.x, l.z - p.y) < 1.25)) continue;
        // Kerb samples are 0.55 m from the road; the footway ends at 1.4 m.
        const c = add(p, mul(front, -1.12 - d / 2)), r = rect(c, right(front), w + 0.3, d + 0.2);
        if (!inPoly(c, spec.out ? plan.view : plan.zone) || !b.inner.some(q => r.every(v => inPoly(v, q)))) continue;
        if (taken.some(q => convexOverlap(q, r)) || out.some(o => dist(o.c, c) < 15)) continue;
        [best, score] = [{ c, front, r }, far];
      }
    }
    if (!best) continue;
    taken.push(best.r);
    out.push({ ...spec, c: best.c, front: best.front });
  }
  return out;
}

const _m = new THREE.Matrix4(), _t = new THREE.Matrix4();
const facing = (c: Pt, f: Pt) => _m.makeTranslation(c.x, BASE_Y, c.y).multiply(_t.makeRotationY(Math.atan2(f.x, f.y))).clone();

/**
 * Puts up the columns and the notice boards, and hangs the Herald's placards on the newsstands.
 * Returns where the stands are, so no tree grows in front of them.
 */
export function writeStands(p: NoirParts, plan: CityPlan, kerbs: Surfaces['kerbs'], fixtures: readonly Fixture[], lamps: readonly LampSpot[]): Pt[] {
  const rng = new Rng(6120);
  const stands = placeStands(plan, kerbs, fixtures, lamps);
  for (const s of stands) {
    p.at(facing(s.c, s.front));
    const seed = rng.next();
    if (s.kind === 'column') writeColumn(p, s.bills, seed);
    else writeBoard(p, s.bills, rng, seed);
  }
  fixtures.filter(f => f.kind === 'stand').forEach((f, i) => {
    p.at(facing(f.at, f.front));
    [-0.82, 0.82].forEach((x, k) => p.bill(PLACARDS[(i * 2 + k) % 3], '+z', x, 0.48, 0.64, 0.625, 0, tags.underLamp(0.38, 0.25)));
  });
  p.at(null);
  return stands.map(s => s.c);
}

/** Whether a point is inside a building (its plot, near enough). */
function inBuilding(plan: CityPlan) {
  const plots = plan.parcels.map(q => ({ c: q.c, r: rect(q.c, right(q.f), q.w, q.d), reach: Math.hypot(q.w, q.d) / 2 }));
  return (q: Pt) => plots.some(x => dist(x.c, q) < x.reach && inPoly(q, x.r));
}

/** Fly posters on the bare walls the buildings noted: a run of the same one, or whatever was to hand. */
export function pasteWalls(p: NoirParts, plan: CityPlan, round: Round) {
  const rng = new Rng(6121 + round.seed), dealer = new Dealer(rng);
  for (const b of p.bills) dealer.note(b.id, at(b.at.x, b.at.z));
  const built = inBuilding(plan);
  const toRoad = (q: Pt) => Math.min(...plan.roads.map(r => closestOnLine(q, r.line).d - r.width / 2));
  const chance = { boards: 1, shutter: 0.95, tin: 0.6, side: 0.7 };
  const groups: Pt[] = [];
  for (const wall of p.walls) {
    if (wall.kind === 'yard') continue;
    const go = rng.chance(chance[wall.kind]), jig = rng.next();
    const spot = (s: number, off = 0): Pt => at(wall.at.x + wall.u.x * s + wall.n.x * off, wall.at.z + wall.u.z * s + wall.n.z * off);
    const mid = spot(wall.w / 2);
    if (!go || wall.w < 0.8 || !round.has(mid)) continue;
    let from = jig * 0.3, span = wall.w - from, backwards = false;
    if (wall.kind === 'side') {
      // Only where there's a gap to see it from, starting from the corner nearest the street.
      const gaps = [toRoad(spot(0, 1)), toRoad(spot(wall.w, 1))];
      backwards = gaps[1] < gaps[0];
      const end = (s: number, off: number) => spot(backwards ? wall.w - s : s, off);
      if (Math.min(...gaps) > 6 || [0.6, 1.8].some(s => [0.8, 2.2].some(o => built(end(s, o))))) continue;
      from = jig * 0.5;
      span = Math.min(wall.w - from, 5);
    }
    if (groups.some(q => dist(q, mid) < (wall.kind === 'boards' ? 3 : 8))) continue;
    const size = Math.min(0.98, wall.w - 0.04, (wall.h - 0.06) / 1.5) * rng.range(0.93, 1);
    const most = Math.floor((span + 0.05) / (size + 0.03));
    if (size < 0.6 || most < 1) continue;
    groups.push(mid);
    const n = Math.min(most, wall.kind === 'side' ? rng.int(2, 5) : rng.int(Math.min(2, most), 6));
    const base = wall.at.y + size * 0.75 + rng.next() * Math.max(0, wall.h - size * 1.5) * 0.55;
    let id: BillId | null = null, run = 0;
    for (let i = 0; i < n; i++) {
      const s0 = from + size / 2 + i * (size + 0.03), s = backwards ? wall.w - s0 : s0, q = spot(s);
      if (!id || run <= 0) {
        id = dealer.pick(['poster'], q, 15, wall.district);
        run = rng.chance(0.3) ? rng.int(2, 3) : 1;
      }
      run--;
      // Somebody official has been round as well, and pasted right over the end of it.
      const last = i === n - 1 && n > 2 && rng.chance(0.4);
      if (last) dealer.note('nobills', q);
      p.paste(last ? 'nobills' : id, wall, s, base + rng.range(-0.04, 0.04), last ? size * 0.82 : size, 0.014 + (i % 3) * 0.006, rng.range(-0.035, 0.035));
    }
  }
}

/** Messages that answer each other, so they go up together. */
const TALK: readonly (readonly BillId[])[] = [['mop', 'hasmop', 'mopback'], ['stolen', 'bike']];
const PAINTED = BILL_IDS.filter(isPainted);
/** Those that make no sense without what they answer. */
const REPLIES: readonly BillId[] = TALK.flatMap(t => t.slice(1));

/**
 * The small, wide ads: stacked up untidily at the corners of the buildings, dotted along the walls
 * of the alleys behind the blocks, tucked in under back windows, and now and then painted straight
 * on the brick. Only where there's room in front to see them, and never over another bill.
 */
export function pasteAlleys(p: NoirParts, plan: CityPlan, round: Round) {
  const rng = new Rng(6123 + round.seed), dealer = new Dealer(rng), built = inBuilding(plan);
  for (const b of p.bills) dealer.note(b.id, at(b.at.x, b.at.z));
  for (const wall of p.walls) {
    if (wall.kind !== 'yard' && wall.kind !== 'side') continue;
    // Sides were noted from a little way in; these go right up to the corner.
    const lip = wall.kind === 'side' ? 0.24 : 0, top = wall.at.y + wall.h, high = wall.at.y > BASE_Y + 2.5;
    const spot = (s: number, off = 0): Pt => at(wall.at.x + wall.u.x * s + wall.n.x * off, wall.at.z + wall.u.z * s + wall.n.z * off);
    if (!round.has(spot(wall.w / 2))) continue;
    const open = (s: number) => ![0.5, 0.9, 1.4].some(o => built(spot(s, o)));
    let layer = 0;
    /** Puts one up with its middle at (s, y), if there's room: `over` how far it may lap over its neighbours. */
    const put = (id: BillId, s: number, y: number, w: number, over = 0.03): boolean => {
      const [pw, ph] = billSize(id), h = (w * ph) / pw;
      if (s - w / 2 < -lip || s + w / 2 > wall.w + lip || y - h / 2 < wall.at.y || y + h / 2 > top || !open(s)) return false;
      const c = spot(s);
      for (const b of p.bills) {
        const dx = b.at.x - c.x, dz = b.at.z - c.y;
        if (Math.abs(dx) + Math.abs(dz) > 4 || Math.abs(dx * wall.n.x + dz * wall.n.z) > 0.15 || b.n.dot(wall.n) < 0.9) continue;
        const lap = BILLS[b.id].shape === 'strip' || BILLS[b.id].shape === 'label' ? over : -0.03;
        if (Math.abs(dx * wall.u.x + dz * wall.u.z) < (b.w + w) / 2 - lap && Math.abs(b.at.y - y) < (b.h + h) / 2 - lap) return false;
      }
      const painted = isPainted(id);
      p.paste(id, wall, s, y, w, painted ? 0.008 : 0.012 + (layer++ % 5) * 0.004, painted ? rng.range(-0.015, 0.015) : rng.range(-0.055, 0.055));
      dealer.note(id, c);
      return true;
    };
    const wide = () => rng.range(1.5, 1.75), small = () => rng.range(0.82, 0.96);

    // Paint first: it was there before the paper.
    if (wall.brick && rng.chance(high ? 0.6 : 0.34)) {
      const strip = wall.w > 2.2 && rng.chance(0.65), k = strip ? 0.3125 : 0.5;
      const w = Math.min(wall.w - 0.2, (wall.h - 0.08) / k, strip ? rng.range(2.3, 3) : rng.range(1.2, 1.5)), h = w * k;
      const s = rng.range(w / 2 + 0.1, Math.max(w / 2 + 0.1, wall.w - w / 2 - 0.1));
      // Nobody paints the same thing twice in one street.
      const fresh = PAINTED.some(id => BILLS[id].shape === (strip ? 'strip' : 'label') && !dealer.near(id, spot(s), 30));
      if (fresh) put(dealer.choose([strip ? 'strip' : 'label'], spot(s), 30, wall.district, true), s, Math.min(top - h / 2 - 0.03, wall.at.y + h / 2 + 0.03 + rng.next() * 1.1), w);
    }
    if (high) continue;

    // Neighbours talking to each other, side by side and in the right order.
    if (wall.w > 3.2 && rng.chance(0.5)) {
      const q = spot(wall.w / 2), talk = TALK.filter(t => !dealer.near(t[1], q, 30));
      const said = talk.length ? rng.pick(talk) : [], sizes = said.map(small), long = sizes.reduce((a, b) => a + b + 0.05, 0);
      let x = rng.range(0.1, Math.max(0.1, wall.w - long - 0.1));
      const y = wall.h > 1.5 ? Math.min(top - 0.35, BASE_Y + rng.range(1.5, 2)) : wall.at.y + wall.h / 2;
      if (sizes.every((w, i) => open(x + sizes.slice(0, i).reduce((a, b) => a + b, w / 2)))) said.forEach((id, i) => {
        put(id, x + sizes[i] / 2, y + rng.range(-0.04, 0.04), sizes[i]);
        x += sizes[i] + 0.05;
      });
    }

    // The corners, from eye level down: whatever sticks.
    for (const end of [0, 1]) {
      const go = rng.chance(0.62), most = rng.int(2, wall.h > 1.5 ? 5 : 2);
      const s = (from: number) => (end ? wall.w + lip - from : from - lip);
      if (!go || wall.w < 0.9 || !open(s(0.5))) continue;
      let y = Math.min(top - 0.02, BASE_Y + rng.range(1.9, 2.4));
      for (let i = 0; i < most; i++) {
        const strip = wall.w > 1.9 && rng.chance(0.42), w = strip ? wide() : small(), h = strip ? w * 0.3125 : w / 2;
        if (y - h < wall.at.y) break;
        const from = 0.04 + rng.range(0, 0.14), q = spot(s(from));
        put(dealer.choose([strip ? 'strip' : 'label'], q, 13, wall.district), s(from + w / 2), y - h / 2, w);
        // Another beside it, while there's an arm's length to spare.
        if (!strip && wall.w > 2.3 && rng.chance(0.4)) {
          const w2 = small();
          put(dealer.choose(['label'], q, 13, wall.district), s(from + w + 0.03 + w2 / 2), y - h / 2 + rng.range(-0.06, 0.06), w2);
        }
        y -= h * rng.range(0.96, 1.2);
      }
    }

    // Along the wall.
    for (let s = rng.range(1.2, 2.4); s < wall.w - 0.5; s += rng.range(1.7, 3.4)) {
      if (!rng.chance(0.55)) continue;
      const q = spot(s), y = wall.at.y + wall.h * 0.5 + (wall.h > 1.5 ? rng.range(-0.45, 0.5) : 0);
      if (rng.chance(0.2)) {
        // Somebody was paid by the dozen.
        const id = dealer.choose(['strip'], q, 13, wall.district), w = 1.3;
        for (let i = 0, n = rng.int(2, 3); i < n; i++) put(id, wall.h > 1.5 ? s : s + i * (w + 0.02), wall.h > 1.5 ? y + (i - 1) * (w * 0.3125 + 0.015) : y, w);
      } else {
        const strip = rng.chance(0.6);
        put(dealer.choose([strip ? 'strip' : 'label'], q, 13, wall.district), s, y, strip ? wide() : small());
      }
    }
  }
}

/** Notices tied to the lamp posts, on the side that walkers (and the usual view) see. */
export function tagLamps(p: NoirParts, lamps: readonly LampSpot[], districtOf: (q: Pt) => string | undefined, round: Round) {
  const rng = new Rng(6122 + round.seed), dealer = new Dealer(rng);
  for (const b of p.bills) dealer.note(b.id, at(b.at.x, b.at.z));
  for (const l of lamps) {
    const q = at(l.x, l.z), go = rng.chance(0.6), seed = rng.next();
    if (!go || !round.has(q)) continue;
    // The arm reaches out over the road along local +x, so read it from the other three sides.
    const turns = [-Math.PI / 2, 0, Math.PI].map(a => l.ry + a);
    const turn = turns.reduce((a, b) => (Math.cos(b) > Math.cos(a) + 0.05 ? b : a));
    p.at(facing(q, at(Math.sin(turn), Math.cos(turn))));
    let y = 1.95;
    for (let i = 0, n = rng.chance(0.35) ? 2 : 1; i < n; i++) {
      const id = dealer.pick(['notice', 'note', 'note'], q, 26, districtOf(q)), w = 0.46, h = (w * billSize(id)[1]) / billSize(id)[0];
      y -= h / 2;
      p.solid.surf(SURF.plain).box(-w / 2 - 0.015, y - h / 2 - 0.015, 0.09, w / 2 + 0.015, y + h / 2 + 0.015, 0.104, 0x6e5840, true);
      for (const dy of [-0.3, 0.3]) p.solid.prism(0, 0, y + dy * h - 0.012, y + dy * h + 0.012, 0.094, 8, 0x8a8d8c);
      p.bill(id, '+z', 0, y, w, 0.11, 0, tags.underLamp(seed, 0.26));
      y -= h / 2 + 0.07;
    }
  }
  p.at(null);
}
