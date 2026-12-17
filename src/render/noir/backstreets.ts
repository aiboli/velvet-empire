import * as THREE from 'three';
import { LOT_SIZE, landmarkLand } from '../../plan/build';
import { buildFootpaths } from '../../plan/footpaths';
import { add, closestOnLine, convexOverlap, dist, dot, inPoly, lerp, mul, norm, rect, right, segCross, sub } from '../../plan/geom';
import type { CityPlan, Poly, Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import type { V3 } from '../kit/geo';
import { BASE_Y } from '../layout';
import type { Surfaces } from '../planSurfaces';
import { CLUTTER, cat, downpipe, duct, kerbside, steamStack, writeClutter, type Clutter } from './alleyProps';
import { fixtureSize, type Fixture } from './frontages';
import type { Facade, NoirParts } from './parts';
import type { Round } from './rounds';
import type { ScrapId } from './scrapArt';

/**
 * The grubby half of Rustport: covers and drains in the streets, steam out of the old heating
 * mains, rubbish blown along the gutters, and whatever has piled up in the alleys behind the
 * blocks, with the ducts and downpipes that come down the walls there. Some blocks are worse than
 * others. Nothing solid stands on the footways, in front of a back door or over a poster, and it's
 * all seeded, so the town is the same every time.
 */

const at = (x: number, y: number): Pt => ({ x, y });
/** Left to right along a wall facing `n`, seen from in front of it. */
const along = (n: Pt): Pt => at(n.y, -n.x);
const flat = (v: THREE.Vector3): Pt => at(v.x, v.z);

const _m = new THREE.Matrix4(), _t = new THREE.Matrix4();
/** Local space with its origin on the pavement at `c` and +z towards `n`. */
export const facing = (c: Pt, n: Pt, y = BASE_Y) => _m.makeTranslation(c.x, y, c.y).multiply(_t.makeRotationY(Math.atan2(n.x, n.y))).clone();

// ------------------------------------------------------------------------------- what stands where

/** One wall of a building, `at` its left corner seen from in front. */
export interface Wall {
  at: Pt;
  u: Pt;
  n: Pt;
  w: number;
}
export interface House {
  front: Facade;
  back: Facade;
  walls: Record<'front' | 'back' | 'left' | 'right', Wall>;
  c: Pt;
  h: number;
  block: number;
  district: string;
  /** Put up in the second round (rounds.ts). */
  outer: boolean;
}

/** The buildings as they were really built, and everything else that takes up room on the ground. */
export class Ground {
  readonly houses: House[] = [];
  /** What's strung across the streets, and the washing across the alleys, so far. */
  readonly hung: { q: Pt; kind: string; banner?: ScrapId }[] = [];
  readonly washing: V3[] = [];
  private readonly solid: { r: Poly; c: Pt; reach: number; house: boolean }[] = [];

  constructor(readonly plan: CityPlan, p: NoirParts, fixtures: readonly Fixture[], stands: readonly Pt[]) {
    for (let i = 0; i + 1 < p.facades.length; i += 2) {
      const front = p.facades[i], back = p.facades[i + 1], w = front.w;
      const u = flat(front.u), f = flat(front.n), a = flat(front.at), b = add(a, mul(u, w)), c = flat(back.at), d = add(c, mul(u, -w));
      const deep = dist(b, c), mid = lerp(a, c, 0.5), block = plan.blocks.findIndex(x => inPoly(mid, x.poly));
      this.houses.push({
        front, back, c: mid, h: front.h, block, district: front.district ?? '', outer: !!front.outer,
        walls: { front: { at: a, u, n: f, w }, back: { at: c, u: mul(u, -1), n: mul(f, -1), w }, right: { at: b, u: mul(f, -1), n: u, w: deep }, left: { at: d, u: f, n: mul(u, -1), w: deep } },
      });
      this.take([a, b, c, d], true);
      const step = mul(f, (front.dock ?? 0) + 0.2);
      if (front.dock) this.take([add(a, step), add(b, step), b, a]);
    }
    for (const q of plan.parcels) if (!this.houses.some(h => dist(h.c, q.c) < 2.5)) this.take(rect(q.c, right(q.f), q.w, q.d), true);
    for (const l of plan.lots) this.take(rect(l.c, right(l.f), LOT_SIZE + 1.2, LOT_SIZE + 1.2));
    for (const c of plan.courts) this.take(c.footprint);
    for (const q of landmarkLand(plan)) this.take(q);
    for (const f of fixtures) this.take(rect(f.at, right(f.front), fixtureSize[f.kind][0] + 0.5, fixtureSize[f.kind][1] + 0.4));
    for (const s of stands) this.take(rect(s, at(1, 0), 3, 3));
  }

  take(r: Poly, house = false) {
    const c = lerp(r[0], r[2], 0.5);
    this.solid.push({ r, c, reach: Math.max(...r.map(v => dist(v, c))), house });
  }

  /** Whether there's room for this, behind the footway of its block. */
  free(r: Poly, block: number): boolean {
    const c = lerp(r[0], r[2], 0.5), reach = dist(r[0], c);
    return this.plan.blocks[block]?.inner.some(q => r.every(v => inPoly(v, q))) && !this.solid.some(s => dist(s.c, c) < s.reach + reach && convexOverlap(s.r, r));
  }

  /** How far it is from `q` along `d` to the next building (from just in front of a wall), up to `most`. */
  gap(q: Pt, d: Pt, most: number): number {
    const a = add(q, mul(d, 0.04)), b = add(q, mul(d, most));
    let near = most;
    for (const s of this.solid) {
      if (!s.house || dist(s.c, q) > s.reach + most) continue;
      for (let i = 0; i < s.r.length; i++) {
        const x = segCross(a, b, s.r[i], s.r[(i + 1) % s.r.length]);
        if (x && x.t >= 0 && x.t <= 1 && x.u >= 0 && x.u <= 1) near = Math.min(near, x.t * most);
      }
    }
    return near;
  }

  /** The wall a straight line from `q` along `d` runs into, if it's one of these houses' and near enough square on. */
  opposite(q: Pt, d: Pt, most: number, square = 0.9): { house: House; side: keyof House['walls']; s: number; gap: number } | null {
    const gap = this.gap(q, d, most);
    if (gap >= most) return null;
    const hit = add(q, mul(d, gap));
    for (const house of this.houses) {
      if (dist(house.c, hit) > 16) continue;
      for (const side of ['front', 'back', 'left', 'right'] as const) {
        const w = house.walls[side], v = sub(hit, w.at), s = dot(v, w.u);
        if (Math.abs(dot(v, w.n)) < 0.12 && s > 0 && s < w.w && dot(w.n, d) < -square) return { house, side, s, gap };
      }
    }
    return null;
  }
}

/** Whether a bill is pasted on this stretch of wall, between two heights above the pavement. */
export function billThere(p: NoirParts, w: Wall, s0: number, s1: number, y0: number, y1: number) {
  return p.bills.some(b => {
    const v = sub(flat(b.at), w.at);
    if (Math.abs(v.x) + Math.abs(v.y) > w.w + 3 || Math.abs(dot(v, w.n)) > 0.16 || dot(flat(b.n), w.n) < 0.9) return false;
    const s = dot(v, w.u), y = b.at.y - BASE_Y;
    return s + b.w / 2 > s0 && s - b.w / 2 < s1 && y + b.h / 2 > y0 && y - b.h / 2 < y1;
  });
}

// ------------------------------------------------------------------------------- how bad it gets

const GRIME: Record<string, number> = { docks: 1.05, cannery: 1.2, mill: 1, market: 1.05, oldtown: 0.75, ferry: 0.55, eastend: 0.5 };
/** Some blocks get swept, and some haven't been since the war. */
export function grimeOf(plan: CityPlan) {
  const rng = new Rng(6130), each = plan.blocks.map(b => (GRIME[b.district] ?? 0.4) * rng.weighted([0.35, 0.8, 1.25, 2], k => (k === 2 ? 0.7 : 1)));
  return (block: number) => each[block] ?? 0.4;
}

const LITTER: readonly (readonly [ScrapId, number, number])[] = [
  ['news', 0.66, 3], ['page', 0.42, 3], ['flyer', 0.32, 2], ['ball', 0.25, 3], ['beer', 0.32, 1.4], ['gin', 0.32, 1],
  ['can', 0.22, 2], ['smokes', 0.4, 1.6], ['bones', 0.36, 0.7], ['leaves', 0.66, 2.4], ['glass', 0.42, 0.8], ['flatbox', 0.95, 0.7],
];
const ROAD = 0.058, PATH = BASE_Y + 0.036;

// ------------------------------------------------------------------------------- the streets

export interface StreetThings {
  drains: Surfaces['drains'];
  /** Every spot along the kerbs, and the ones nothing has been put on yet. */
  kerbs: Surfaces['kerbs'];
  spare: Surfaces['kerbs'];
  /** Lamps and trees along them. */
  posts: readonly Pt[];
}

/** Covers, grates and drains, the steam that comes out of them, and the rubbish in between. */
export function litterStreets(p: NoirParts, ground: Ground, { drains, kerbs, spare, posts }: StreetThings, round: Round) {
  const { plan } = ground, rng = new Rng(6131 + round.seed), grime = grimeOf(plan), land = landmarkLand(plan);
  const crossings = buildFootpaths(plan).crossings.map(c => c.center), steaming: Pt[] = [];
  const puff = (q: Pt, apart: number, y: number, size: number, rise: number, thick: number) => {
    if (steaming.some(s => dist(s, q) < apart) || plan.lots.some(l => dist(l.door, q) < 7)) return false;
    steaming.push(q);
    p.steam(q.x, y, q.y, size, rise, thick);
    return true;
  };
  p.at(null);

  // Covers down the lanes.
  for (const e of plan.edges) {
    const A = plan.nodes[e.a].p, B = plan.nodes[e.b].p, d = norm(sub(B, A)), side = right(d), road = plan.roads[e.road];
    for (let s = rng.range(6, 12); s < e.len - 5; s += rng.range(13, 24)) {
      const go = rng.chance(0.8), k = rng.chance(0.5) ? 1 : -1, id = rng.pick<ScrapId>(['sewer', 'sewer', 'power', 'water']), turn = rng.range(0, 6.28), hot = rng.chance(0.42);
      const q = add(add(A, mul(d, s)), mul(side, k * (road.boulevard ? 0.65 + e.width / 4 : e.width * rng.range(0.16, 0.26))));
      if (!go || !round.has(q) || crossings.some(c => dist(c, q) < 2.8) || plan.river?.water.some(w => inPoly(q, w)) || (plan.rail && closestOnLine(q, plan.rail.line).d < 4)) continue;
      p.scrap.lay(id, q.x, ROAD, q.y, 0.92, turn);
      if (hot && id !== 'water') puff(q, 20, 0.1, 0.62, 6.2, 0.75);
    }
  }

  // Mouths in the kerb over the gutter grates, with what the rain has brought them.
  for (const { p: q, out } of drains) {
    if (!round.has(q)) continue;
    const u = along(out), o = add(add(q, mul(out, 0.014)), mul(u, -0.47));
    p.scrap.board('mouth', [o.x, 0.04, o.y], [u.x, 0, u.y], 0.94);
    const r = add(add(q, mul(out, rng.range(0.2, 0.34))), mul(u, rng.range(0.4, 0.8) * (rng.chance(0.5) ? 1 : -1)));
    p.scrap.lay(rng.pick<ScrapId>(['leaves', 'leaves', 'ball', 'page']), r.x, ROAD, r.y, 0.46, rng.range(0, 6));
  }

  // Long gratings in the footway, warm enough to stand on in January.
  const vents: Pt[] = [];
  for (const { p: k, out, block } of kerbs) {
    const go = rng.chance(0.16), hot = rng.chance(0.72), c = add(k, mul(out, -0.36)), d = plan.blocks[block].district;
    if (!go || !round.has(c) || d === 'docks' || land.some(q => inPoly(c, q)) || vents.length >= 16 || vents.some(v => dist(v, c) < 24) || posts.some(q => dist(q, k) < 1.7) || plan.lots.some(l => dist(l.walk, c) < 5)) continue;
    if (!spare.some(s => s.p === k) || ![-1.4, 1.4].every(t => inPoly(add(add(c, mul(along(out), t)), mul(out, 0.6)), plan.blocks[block].poly))) continue;
    vents.push(c);
    p.scrap.lay('vent', c.x, PATH + 0.004, c.y, 2.3, Math.atan2(out.x, out.y));
    if (hot && puff(c, 12, BASE_Y + 0.05, 0.6, 4.4, 0.6)) {
      const q = add(c, mul(along(out), 0.7));
      p.steam(q.x, BASE_Y + 0.05, q.y, 0.5, 3.4, 0.5);
    }
  }

  // A few striped stacks behind the footway.
  const stacks: Pt[] = [];
  for (const { p: k, out, block } of kerbs) {
    const go = rng.chance(0.16), c = add(k, mul(out, -1.62));
    if (!go || stacks.length >= 8 || !round.has(c) || stacks.some(s => dist(s, c) < 34) || plan.lots.some(l => dist(l.c, c) < 10) || posts.some(q => dist(q, k) < 1.3)) continue;
    const r = rect(c, out, 1, 1);
    if (!ground.free(r, block)) continue;
    stacks.push(c);
    steaming.push(c);
    ground.take(r);
    p.at(facing(c, out));
    steamStack(p);
  }
  p.at(null);

  // Rubbish put out for a collection that may come.
  const heaps: Pt[] = [];
  for (const { p: k, out, block, taken } of spare) {
    const go = rng.chance(Math.min(0.55, 0.2 * grime(block))), q = add(k, mul(out, 0.2));
    if (!go || taken || !round.has(q) || heaps.some(h => dist(h, q) < 11) || posts.some(o => dist(o, k) < 1.9) || vents.some(v => dist(v, k) < 3) || plan.lots.some(l => dist(l.walk, q) < 5)) continue;
    heaps.push(q);
    p.at(facing(q, mul(out, -1)));
    kerbside(p, rng);
    p.at(null);
    scatter(p, rng, add(k, mul(out, -0.2)), 1, 3);
  }

  // And what nobody put out: along the gutters, blown against the walls.
  for (const { p: k, out, block } of kerbs) {
    const much = grime(block) * 1.5;
    for (let n = Math.floor(much) + (rng.chance(much % 1) ? 1 : 0); n > 0; n--) {
      const where = rng.next(), [id, w] = rng.weighted([...LITTER], x => x[2]), t = rng.range(-1.7, 1.7), turn = rng.range(0, 6.28);
      const off = where < 0.48 ? rng.range(0.62, 0.95) : where < 0.82 ? rng.range(-0.7, 0.45) : rng.range(-1.6, -0.8);
      const q = add(add(k, mul(along(out), t)), mul(out, off));
      if (!round.has(q) || plan.lots.some(l => dist(l.walk, q) < 3)) continue;
      const path = inPoly(q, plan.blocks[block].poly);
      // Not half up the kerb.
      if (path && !inPoly(add(q, mul(out, w * 0.5)), plan.blocks[block].poly)) continue;
      p.scrap.lay(id, q.x, (path ? PATH : ROAD) + rng.range(0, 0.004), q.y, w * rng.range(0.88, 1.1), turn);
    }
  }
}

function scatter(p: NoirParts, rng: Rng, c: Pt, spread: number, n: number) {
  for (let i = 0; i < n; i++) {
    const [id, w] = rng.weighted([...LITTER], x => x[2]);
    p.scrap.lay(id, c.x + rng.range(-spread, spread), PATH + 0.004 + i * 0.001, c.y + rng.range(-spread, spread), w, rng.range(0, 6.28));
  }
}

// ------------------------------------------------------------------------------- the alleys

const ODDS: Record<Clutter, number> = { bins: 5, spilt: 1.6, sacks: 2.6, skip: 10, cartons: 3.8, pallets: 1.6, tyres: 0.8, mattress: 0.8, armchair: 0.7, drum: 0.7, chiller: 1.3, ladder: 0.6 };
const KINDS = Object.keys(ODDS) as Clutter[];
const HARBOUR: Partial<Record<Clutter, number>> = { pallets: 2.6, tyres: 2, drum: 2, cartons: 1.3, chiller: 0.4, armchair: 0.6 };

export function fillAlleys(p: NoirParts, ground: Ground, round: Round) {
  const { plan } = ground, rng = new Rng(6132 + round.seed), grime = grimeOf(plan), dealt: { kind: Clutter; q: Pt }[] = [];
  let boxes: Pt | null = null;
  const apart: Partial<Record<Clutter, number>> = { skip: 14, mattress: 34, armchair: 34, drum: 32, ladder: 32, tyres: 20, chiller: 9, spilt: 10, pallets: 5 };

  for (const house of ground.houses) {
    if (!round.has(house.c)) continue;
    const bad = grime(house.block), rough = ['docks', 'mill', 'cannery'].includes(house.district);
    for (const side of ['back', 'left', 'right'] as const) {
      const wall = house.walls[side], door = side === 'back' && house.back.door;
      for (let s = rng.range(0.5, 1.3); s < wall.w - 0.4; s += rng.range(0.9, 2.1)) {
        if (!rng.chance(Math.min(0.94, 0.6 + 0.3 * bad))) continue;
        const q = add(wall.at, mul(wall.u, s)), deep = ground.gap(q, wall.n, 12);
        const place = (k: Clutter) => rect(add(q, mul(wall.n, CLUTTER[k][1] / 2 + 0.06)), wall.u, CLUTTER[k][0] + 0.08, CLUTTER[k][1]);
        const fits = KINDS.filter(k => {
          const [w, d, h] = CLUTTER[k];
          // Room for the thing and for somebody to squeeze past it.
          if (s < w / 2 - 0.1 || s > wall.w - w / 2 + 0.1 || deep < d + 0.5) return false;
          if (door && s + w / 2 > door[0] - 0.1 && s - w / 2 < door[1] + 0.1) return false;
          if (dealt.some(x => x.kind === k && dist(x.q, q) < (apart[k] ?? 0))) return false;
          return ground.free(place(k), house.block) && !billThere(p, wall, s - w / 2, s + w / 2, 0, h);
        });
        if (!fits.length) continue;
        const kind = rng.weighted(fits, k => ODDS[k] * (rough ? HARBOUR[k] ?? 1 : 1)), [w, d] = CLUTTER[kind];
        ground.take(place(kind));
        dealt.push({ kind, q });
        p.at(facing(add(q, mul(wall.n, 0.06)), wall.n));
        writeClutter(p, kind, rng);
        if (kind === 'chiller' && (!boxes || dist(q, plan.start) < dist(boxes, plan.start))) boxes = add(q, mul(wall.n, 0.42));
        p.at(null);
        if (rng.chance(0.5 * bad)) scatter(p, rng, add(q, mul(wall.n, d + 0.3)), 0.6, rng.int(1, 3));
        s += w / 2;
      }
      // A drain in the middle of the alley, and the odd thing nobody has picked up.
      const s = rng.range(0.3, 0.7) * wall.w, q = add(wall.at, mul(wall.u, s)), gap = ground.gap(q, wall.n, 8);
      if (side === 'back' && gap > 1.6 && rng.chance(0.4)) {
        const c = add(q, mul(wall.n, Math.min(gap / 2, 1.5)));
        if (plan.blocks[house.block]?.inner.some(i => inPoly(c, i))) p.scrap.lay('gully', c.x, PATH + 0.006, c.y, 0.6, Math.atan2(wall.n.x, wall.n.y));
      }
      if (gap > 1 && rng.chance(0.4 * bad)) {
        const c = add(q, mul(wall.n, rng.range(0.4, Math.min(gap, 2.2) - 0.3)));
        if (plan.blocks[house.block]?.inner.some(i => inPoly(c, i))) scatter(p, rng, c, 0.5, rng.int(1, 2));
      }
    }
  }
  // There's only the one cat. It sits where it's warm.
  if (boxes && !round.seed) {
    p.at(facing(boxes, norm(sub(plan.start, boxes))));
    cat(p, 0, 0.98, 0);
    p.at(null);
  }
}

/** Ducts up the backs and downpipes at the corners. */
export function pipeWalls(p: NoirParts, ground: Ground, round: Round) {
  const rng = new Rng(6133 + round.seed);
  for (const house of ground.houses) {
    const { back, front } = house, go = rng.chance(0.6), steamy = rng.chance(0.4);
    if (!round.has(house.c)) continue;
    const piers = Array.from({ length: Math.max(0, back.bays - 1) }, (_, i) => ((i + 1) * back.w) / back.bays)
      .filter(s => !back.taken.some(([a, b]) => s > a - 0.5 && s < b + 0.5) && ground.gap(add(house.walls.back.at, mul(house.walls.back.u, s)), house.walls.back.n, 12) > 1.2);
    const open = (s0: number, s1: number, y0: number) => !billThere(p, house.walls.back, s0, s1, y0, back.h);
    const origin = add(house.walls.back.at, mul(house.walls.back.u, 0));
    if (go && piers.length && back.floors.length) {
      const x = rng.pick(piers), far = piers.filter(q => Math.abs(q - x) > 1);
      const high = back.floors[0] - 0.28;
      p.at(facing(origin, house.walls.back.n));
      if (far.length && rng.chance(0.5)) {
        const from = rng.pick(far);
        if (open(Math.min(from, x) - 0.4, Math.max(from, x) + 0.4, 3)) duct(p, rng, from, x, high, back.h + 0.8, steamy);
      } else if (open(x - 0.4, x + 0.4, 1.2)) duct(p, rng, x, x, 1.45, back.h + 0.8, steamy);
      p.at(null);
    }
    for (const [face, wall, odds] of [[front, house.walls.front, 0.62], [back, house.walls.back, 0.55]] as const) {
      const pipe = rng.chance(odds), s = rng.chance(0.5) ? 0.13 : face.w - 0.13, c = rng.pick([0x2c3133, 0x3a3230, 0x34403c]);
      if (!pipe || face.h < 4.5 || face.taken.some(([a, b]) => s > a - 0.2 && s < b + 0.2) || billThere(p, wall, s - 0.1, s + 0.1, 0, face.h)) continue;
      p.at(facing(wall.at, wall.n));
      downpipe(p, s, face.h - 0.1, face === front ? 0.17 : 0.03, c);
      p.at(null);
    }
  }
}
