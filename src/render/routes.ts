import { add, closestOnSeg, cross, dist, dot, inAny, lerp, mul, norm, right, sub } from '../plan/geom';
import { buildFootpaths } from '../plan/footpaths';
import { closedJunctions } from '../plan/streets';
import type { CityPlan, PlanEdge, Pt } from '../plan/types';

/**
 * Drives between lots along the city's roads (the plan's road graph): the shortest way by road,
 * in the right-hand lane, curving through junctions and circulating around raised islands.
 */

/** A drive: a smooth polyline from one lot's kerb to another's, measured along its length. */
export interface Route {
  pts: Pt[];
  /** Distance along the route at each point. */
  cum: number[];
  len: number;
}

/** Where a lot meets the road: its street, and how far along it. */
export interface RoadStop {
  edge: PlanEdge;
  /** Distance from the edge's node `a`. */
  s: number;
  /** A car parks here (in the lane, a little short of the lot's drive), facing `dir` — the lot on its right. */
  spot: Pt;
  dir: Pt;
  /** How far the lane is from the centre line here. */
  off: number;
}

/** Lane offset from the centre line, as a share of the road's width (as in the plan's lot approaches). */
const LANE = 0.24;
/** A parked car stands this far short of the lot's drive (the police car pulls up on the drive itself). */
const PARK_BACK = 5;
/** From a junction mouth to the far side of its zebra crossing (planSurfaces), and half a car's length. */
const CROSSING = 3.5;
const CAR_HALF = 2;
/** A car turning round in the street first runs on this far. */
const RUN_ON = 2.5;
/** A driver goes this much further round before turning back at a circle. */
const TURN_BACK = 12;
/** Points on a U-turn's half circle. */
const TURN_STEPS = 10;

export class RoadRouter {
  private kerbs = new Map<number, RoadStop | null>();
  private cache = new Map<string, Route | null>();
  private stopClearance = new Map<number, number>();
  /** The junctions a planted median runs through. */
  private planted: Set<Pt>;

  constructor(private plan: CityPlan) {
    this.planted = new Set([...closedJunctions(plan)].map(id => plan.nodes[id].p));
    if (plan.id === 'rustport') for (const crossing of buildFootpaths(plan).crossings) {
      const node = plan.nodes[crossing.node];
      this.stopClearance.set(crossing.edge * 2 + Number(plan.edges[crossing.edge].b === node.id),
        dot(sub(crossing.stop, node.p), crossing.outward) + CAR_HALF);
    }
  }

  /** Where a car parks in front of a lot, and which way it faces: every drive starts and ends here. */
  parking(lot: number): { at: Pt; dir: Pt } | null {
    const k = this.kerb(lot);
    return k ? { at: k.spot, dir: k.dir } : null;
  }

  /** The drive from one lot to another (cached), or null if the roads don't connect them. */
  route(from: number, to: number): Route | null {
    const key = `${from}>${to}`;
    if (!this.cache.has(key)) this.cache.set(key, this.driveBetween(this.kerb(from), this.kerb(to)));
    return this.cache.get(key)!;
  }

  /** A curbside destination near a landmark or map point, clear of junctions and median islands. */
  roadside(point: Pt): RoadStop | null {
    let best: RoadStop | null = null;
    let bestDistance = Infinity;
    const { nodes, edges, roads, islands } = this.plan;
    for (const edge of edges) {
      if (roads[edge.road].boulevard) continue;
      const a = nodes[edge.a].p;
      const b = nodes[edge.b].p;
      const lo = this.clearance(edge.a, edge.id) + RUN_ON;
      const hi = edge.len - this.clearance(edge.b, edge.id) - RUN_ON;
      if (hi < lo) continue;
      const along = norm(sub(b, a));
      const s = Math.max(lo, Math.min(hi, dot(sub(point, a), along)));
      const center = add(a, mul(along, s));
      const dir = dot(right(along), sub(point, center)) >= 0 ? along : mul(along, -1);
      const off = edge.width * LANE;
      const spot = add(center, mul(right(dir), off));
      const d = dist(point, spot);
      if (d >= bestDistance || islands.some(i => dist(spot, i.c) < i.r + 6)) continue;
      best = { edge, s, dir, off, spot };
      bestDistance = d;
    }
    return best;
  }

  /** Right in front of a lot's door, in the near lane (where a company car stops a little short of it). */
  door(lot: number): RoadStop | null {
    const parked = this.kerb(lot);
    return parked && { ...parked, spot: this.plan.lots[lot].lane };
  }

  /** The other side of the street: the same stretch, facing the other way. */
  across(stop: RoadStop): RoadStop {
    const dir = mul(stop.dir, -1);
    return { ...stop, dir, spot: add(stop.spot, mul(right(stop.dir), -2 * stop.off)) };
  }

  /**
   * The way a car standing at `stop` would go on for about `length` metres; with `back`, the way it
   * came. As straight on as the streets allow, without turning round, and shorter where they run out.
   */
  onwards(stop: RoadStop, length: number, back = false): { route: Route; end: RoadStop } {
    const { nodes, edges } = this.plan;
    interface Leg {
      edge: PlanEdge;
      /** Walking away from the stop, along this street towards its b. */
      toB: boolean;
    }
    const first: Leg = { edge: stop.edge, toB: dot(stop.dir, sub(nodes[stop.edge.b].p, nodes[stop.edge.a].p)) > 0 !== back };
    let best = [first], short = Infinity, tries = 0;
    const search = (legs: Leg[], left: number): boolean => {
      if (left < short) [best, short] = [legs, left];
      if (left <= 0 || ++tries > 400) return true;
      const { edge, toB } = legs[legs.length - 1], node = toB ? edge.b : edge.a, here = nodes[node].p;
      const way = norm(sub(here, nodes[toB ? edge.a : edge.b].p));
      const next = nodes[node].edges.map((id) => ({ e: edges[id], k: dot(norm(sub(nodes[edges[id].a === node ? edges[id].b : edges[id].a].p, here)), way) }))
        .filter(({ e, k }) => k > -0.6 && !legs.some((l) => l.edge.id === e.id) && (back ? this.mayTurn(node, e.id, edge.id) : this.mayTurn(node, edge.id, e.id)));
      return next.sort((a, b) => b.k - a.k).some(({ e }) => search([...legs, { edge: e, toB: e.a === node }], left - e.len));
    };
    search([first], length - (first.toB ? first.edge.len - stop.s : stop.s));
    const { edge, toB } = best[best.length - 1];
    const s = Math.max(1, Math.min(edge.len - 1, toB ? edge.len + Math.min(0, short) : Math.max(0, -short)));
    const a = nodes[edge.a].p, along = norm(sub(nodes[edge.b].p, a)), dir = toB !== back ? along : mul(along, -1), off = edge.width * LANE;
    const end: RoadStop = { edge, s, dir, off, spot: add(add(a, mul(along, s)), mul(right(dir), off)) };
    const centre = (k: RoadStop) => lerp(nodes[k.edge.a].p, nodes[k.edge.b].p, k.s / k.edge.len);
    const pts = [centre(stop), ...best.slice(0, -1).map((l) => nodes[l.toB ? l.edge.b : l.edge.a].p), centre(end)], widths = best.map((l) => l.edge.width);
    if (back) {
      pts.reverse();
      widths.reverse();
    }
    return { route: this.lay({ pts, widths }, back ? end : stop, back ? stop : end), end };
  }

  /** A dispatch leaves the precinct, pulls up at the venue, and drives back in the proper lane. */
  policeDispatch(index: number): { inbound: Route; outbound: Route } | null {
    const station = this.plan.landmarks.find(l => l.kind === 'police');
    const lot = this.plan.lots[index];
    const parked = this.kerb(index);
    if (!station || !lot || !parked) return null;
    const precinct = this.roadside(station.at);
    const target = { ...parked, spot: lot.lane };
    const inbound = this.driveBetween(precinct, target);
    const outbound = this.driveBetween(target, precinct);
    return inbound && outbound ? { inbound, outbound } : null;
  }

  private kerb(index: number): RoadStop | null {
    if (this.kerbs.has(index)) return this.kerbs.get(index)!;
    const lot = this.plan.lots[index];
    let best: RoadStop | null = null;
    let bd = Infinity;
    if (lot) {
      const { nodes, edges } = this.plan;
      for (const e of edges) {
        const A = nodes[e.a].p;
        const B = nodes[e.b].p;
        const c = closestOnSeg(lot.lane, A, B);
        if (c.d < bd) {
          bd = c.d;
          // Facing along the street with the lot on the right (the way the plan parks the police car).
          const along = norm(sub(B, A));
          const dir = dot(right(along), sub(lot.door, c.p)) >= 0 ? along : mul(along, -1);
          const off = Math.max(0.8, dot(sub(lot.lane, c.p), right(dir)));
          // A little short of the drive, but clear of the junctions (their crossings) at either end.
          const s = c.t * e.len;
          const lo = this.clearance(e.a, e.id);
          const hi = e.len - this.clearance(e.b, e.id);
          const want = s - PARK_BACK * dot(dir, along);
          const at = lo <= hi ? Math.min(hi, Math.max(lo, want)) : (lo + hi) / 2;
          best = { edge: e, s, spot: add(lot.lane, mul(along, at - s)), dir, off };
        }
      }
    }
    this.kerbs.set(index, best);
    return best;
  }

  /** How far from a junction a car can stand without blocking it: past the crossing streets and their zebra crossings. */
  private clearance(node: number, except: number): number {
    const { nodes, edges } = this.plan;
    const ids = nodes[node].edges;
    const painted = this.stopClearance.get(except * 2 + Number(edges[except].b === node));
    if (painted !== undefined) return painted;
    if (ids.length < 2) return CAR_HALF;
    let w = 0;
    for (const id of ids) if (id !== except) w = Math.max(w, edges[id].width);
    return w / 2 + CROSSING + CAR_HALF;
  }

  driveBetween(A: RoadStop | null, B: RoadStop | null): Route | null {
    if (!A || !B) return null;
    const centre = this.centreLine(A, B);
    return centre && this.lay(centre, A, B);
  }

  /** A drive in the right-hand lane along a centre line, round any raised island on it. */
  private lay(centre: { pts: Pt[]; widths: number[] }, A: RoadStop, B: RoadStop): Route {
    let pts = this.lanePath(centre, A, B);
    if (this.plan.id === 'rustport') for (const island of this.plan.islands) {
      pts = aroundIsland(pts, island.c, island.r + 2.6);
    }
    return measure(pts);
  }

  /** Whether a car arriving at a junction by one street may leave by another. Where a boulevard's
   * median runs through, it can only go straight on or turn right, and it turns back at a circle. */
  private mayTurn(node: number, from: number, to: number): boolean {
    const { nodes, edges, roads, islands } = this.plan;
    const planted = (id: number) => roads[edges[id].road].breaks !== null;
    if (from === to) return planted(from) && islands.some(i => dist(i.c, nodes[node].p) < 1);
    if (!closedJunctions(this.plan).has(node)) return true;
    const away = (id: number) => sub(nodes[edges[id].a === node ? edges[id].b : edges[id].a].p, nodes[node].p);
    if (planted(from)) return planted(to) || dot(right(away(from)), away(to)) < 0;
    return planted(to) && dot(right(away(to)), away(from)) > 0;
  }

  /** The shortest way by road between two kerbs (Dijkstra over the streets, each taken in one
   * direction, so turns can be ruled out): centre-line points and the road under each stretch. */
  private centreLine(A: RoadStop, B: RoadStop): { pts: Pt[]; widths: number[] } | null {
    const { nodes, edges, roads: named } = this.plan;
    const pAt = (k: RoadStop) => {
      const a = nodes[k.edge.a].p;
      const b = nodes[k.edge.b].p;
      const t = k.edge.len > 0 ? k.s / k.edge.len : 0;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    };
    const qA = pAt(A);
    const qB = pAt(B);
    // Beside a planted median a car can only leave, and arrive, the way it's parked: 1 towards b, -1 towards a.
    const heading = (k: RoadStop) => named[k.edge.road].breaks ? Math.sign(dot(k.dir, sub(nodes[k.edge.b].p, nodes[k.edge.a].p))) : 0;
    const hA = heading(A), hB = heading(B);
    // Same street: straight along it.
    const direct = A.edge.id === B.edge.id && (!hA || (hA === hB && (B.s - A.s) * hA > 0)) ? Math.abs(A.s - B.s) : Infinity;

    // A street taken towards its b is edge id * 2 + 1, towards its a is id * 2.
    const n = edges.length * 2;
    const distTo = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const heap = new MinHeap();
    const reach = (leg: number, d: number, from: number) => {
      if (d >= distTo[leg]) return;
      distTo[leg] = d;
      prev[leg] = from; // -2: straight from the start kerb
      heap.push(leg, d);
    };
    const end = (leg: number) => leg & 1 ? edges[leg >> 1].b : edges[leg >> 1].a;
    if (hA <= 0) reach(A.edge.id * 2, A.s, -2);
    if (hA >= 0) reach(A.edge.id * 2 + 1, A.edge.len - A.s, -2);
    let bestEnd = -1;
    let bestCost = direct;
    while (heap.size) {
      const [leg, d] = heap.pop();
      if (d > distTo[leg]) continue;
      if (d >= bestCost) break;
      const u = end(leg), from = leg >> 1;
      for (const id of nodes[u].edges) {
        const e = edges[id];
        if (id === from && !named[e.road].breaks) continue;
        if (!this.mayTurn(u, from, id)) continue;
        const start = d + (id === from ? TURN_BACK : 0);
        const ahead = e.a === u ? 1 : 0;
        if (id === B.edge.id && (!hB || (hB > 0) === (ahead === 1))) {
          const g = start + (ahead ? B.s : B.edge.len - B.s);
          if (g < bestCost) {
            bestCost = g;
            bestEnd = leg;
          }
        }
        reach(id * 2 + ahead, start + e.len, leg);
      }
    }
    if (bestEnd < 0) {
      if (direct === Infinity) return null;
      return { pts: [qA, qB], widths: [A.edge.width] };
    }
    const chain: number[] = [];
    const roads: number[] = [];
    for (let leg = bestEnd; leg >= 0; leg = prev[leg]) {
      chain.push(end(leg));
      roads.push(leg >> 1);
    }
    chain.reverse();
    roads.reverse();
    const pts = [qA, ...chain.map((id) => nodes[id].p), qB];
    const widths = [...roads.map((id) => edges[id].width), B.edge.width];
    return { pts, widths };
  }

  /**
   * Offsets a centre line into the right-hand lane and rounds the corners. A car leaves its parking
   * spot facing the way it's parked; when its way lies behind it, it turns round in the street first,
   * and it turns round again at the far end when it arrives on the other side from the lot — so it
   * always pulls up facing the way it parks, with no jumps.
   */
  private lanePath(c: { pts: Pt[]; widths: number[] }, A: RoadStop, B: RoadStop): Pt[] {
    const pts = dedupe(c.pts);
    if (pts.length < 2) return [A.spot, B.spot];
    const seg = (i: number) => norm(sub(pts[i + 1], pts[i]));
    const off = (i: number) => mul(right(seg(i)), (c.widths[Math.min(i, c.widths.length - 1)] ?? 6) * LANE);
    const out: Pt[] = [A.spot];
    // Pulling out: a U-turn first when the way out is behind the car.
    const first = seg(0);
    if (dot(first, A.dir) < 0) out.push(...uTurn(add(A.spot, mul(A.dir, RUN_ON)), A.dir, A.off));
    /** Where the last bend began in `out`, and the straight stretch after it. */
    let bend = 1, stretch = 1;
    /** After a turn beside the median: the way ahead starts here, not before. */
    let past: { p: Pt; d: Pt } | null = null;
    const push = (p: Pt) => {
      if (past && dot(sub(p, past.p), past.d) < 0) return;
      past = null;
      out.push(p);
    };
    for (let i = 1; i < pts.length - 1; i++) {
      const d1 = seg(i - 1);
      const d2 = seg(i);
      const o1 = off(i - 1);
      const o2 = off(i);
      const turn = cross(d1, d2);
      if (this.planted.has(pts[i]) && Math.abs(turn) > 0.1) {
        // A right turn where the median runs through: rounded between the two lanes, which meet
        // short of the junction or past it on a skew street, so the car keeps clear of the kerb.
        const exit = add(pts[i], o2);
        const meet = (p: Pt, d: Pt) => add(p, mul(d, cross(sub(exit, p), d2) / cross(d, d2)));
        let corner = meet(add(pts[i], o1), d1);
        let from = sub(corner, mul(d1, 3));
        while (out.length > stretch && dot(sub(out[out.length - 1], from), d1) > 0) out.pop();
        if (i > 1 && out.length === stretch && dot(sub(out[stretch - 1], from), d1) > 0 && Math.abs(cross(seg(i - 2), d2)) > 0.1) {
          // The street in between is too short for both bends: take them as one.
          const before = out[bend - 1], d0 = seg(i - 2);
          const merged = meet(before, d0);
          if (dot(sub(merged, before), d0) > 0) {
            out.length = bend;
            corner = merged;
            from = dist(before, merged) > 3 ? sub(merged, mul(d0, 3)) : before;
          }
        }
        const to = add(corner, mul(d2, 3));
        bend = out.length;
        for (let k = 0; k <= 6; k++) {
          const u = k / 6;
          push(add(add(mul(from, (1 - u) * (1 - u)), mul(corner, 2 * (1 - u) * u)), mul(to, u * u)));
        }
        past = { p: to, d: d2 };
        stretch = out.length;
        continue;
      }
      const r = Math.min(4.5, dist(pts[i - 1], pts[i]) / 2, dist(pts[i], pts[i + 1]) / 2);
      const p0 = add(sub(pts[i], mul(d1, r)), o1);
      const p2 = add(add(pts[i], mul(d2, r)), o2);
      const ctrl = add(pts[i], mul(add(o1, o2), 0.5));
      // A quadratic curve through the junction (a straight line when the road runs straight on).
      const steps = dot(d1, d2) > 0.995 ? 1 : 6;
      if (steps > 1) bend = out.length;
      for (let k = 0; k <= steps; k++) {
        const u = k / steps;
        push(add(add(mul(p0, (1 - u) * (1 - u)), mul(ctrl, 2 * (1 - u) * u)), mul(p2, u * u)));
      }
      if (steps > 1) stretch = out.length;
    }
    // Pulling in: arriving on the far side, it runs past the spot and turns round to come back to it.
    const last = seg(pts.length - 2);
    if (dot(last, B.dir) < 0) {
      const end = sub(B.spot, mul(B.dir, RUN_ON));
      out.push(...uTurn(add(end, mul(right(B.dir), -2 * B.off)), last, B.off));
    }
    out.push(B.spot);
    return dedupe(out);
  }
}

/** Replace the portion of a drive inside a roundabout lane with its counterclockwise arc. */
function aroundIsland(pts: Pt[], center: Pt, radius: number): Pt[] {
  if (!pts.some((p, i) => i > 0 && closestOnSeg(center, pts[i - 1], p).d < radius)) return pts;
  const out: Pt[] = [pts[0]];
  let entry: Pt | null = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const d = sub(b, a), ac = sub(a, center);
    const dd = dot(d, d);
    if (dd < 0.000001) continue;
    const u = -dot(ac, d) / dd;
    const near = add(ac, mul(d, u));
    const gap = radius * radius - dot(near, near);
    if (gap > 0) {
      const half = Math.sqrt(gap / dd);
      const enter = u - half, leave = u + half;
      if (enter >= 0 && enter < 1) {
        entry = lerp(a, b, enter);
        out.push(entry);
      }
      if (entry && leave > 0 && leave <= 1) {
        const exit = lerp(a, b, leave);
        const start = Math.atan2(entry.y - center.y, entry.x - center.x);
        const end = Math.atan2(exit.y - center.y, exit.x - center.x);
        const sweep = (start - end + Math.PI * 2) % (Math.PI * 2);
        const steps = Math.max(1, Math.ceil(sweep / 0.17));
        for (let k = 1; k <= steps; k++) {
          const t = start - sweep * k / steps;
          out.push({ x: center.x + radius * Math.cos(t), y: center.y + radius * Math.sin(t) });
        }
        entry = null;
      }
    }
    if (!entry) out.push(b);
  }
  return dedupe(out);
}

/** Cars sit on the bridge deck where the road crosses the river. */
export function roadHeight(plan: CityPlan, p: Pt): number {
  return plan.id === 'rustport' && plan.river && inAny(p, plan.river.water) ? 0.32 : 0.04;
}

/**
 * A U-turn to the left across the road: from `p`, heading `h` in the right-hand lane `o` from the
 * centre line, round a half circle to the other lane, heading back.
 */
function uTurn(p: Pt, h: Pt, o: number): Pt[] {
  const r = right(h);
  const c = sub(p, mul(r, o));
  const out: Pt[] = [];
  for (let k = 0; k <= TURN_STEPS; k++) {
    const a = (k / TURN_STEPS) * Math.PI;
    out.push(add(c, add(mul(r, o * Math.cos(a)), mul(h, o * Math.sin(a)))));
  }
  return out;
}

function dedupe(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) if (!out.length || dist(out[out.length - 1], p) > 0.05) out.push(p);
  return out;
}

export function measure(pts: Pt[]): Route {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  return { pts, cum, len: cum[cum.length - 1] };
}

/** Where the route is `s` along it. */
export function pointAt(r: Route, s: number): Pt {
  if (r.pts.length === 1) return r.pts[0];
  const d = Math.max(0, Math.min(r.len, s));
  let i = 1;
  while (i < r.cum.length - 1 && r.cum[i] < d) i++;
  const a = r.pts[i - 1];
  const b = r.pts[i];
  const t = (d - r.cum[i - 1]) / (r.cum[i] - r.cum[i - 1] || 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** How far ahead and behind the car looks to steer: its heading turns smoothly through the bends. */
const STEER = 1.4;

/** A point `s` along a route, and the direction of travel there. */
export function along(r: Route, s: number): { p: Pt; dir: Pt } {
  const p = pointAt(r, s);
  const ahead = pointAt(r, Math.min(r.len, s + STEER));
  const behind = pointAt(r, Math.max(0, s - STEER));
  const d = sub(ahead, behind);
  return { p, dir: Math.hypot(d.x, d.y) > 1e-4 ? norm(d) : norm(sub(r.pts[Math.min(1, r.pts.length - 1)], r.pts[0])) };
}

/** A small binary heap of (node, cost). */
class MinHeap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size() {
    return this.ids.length;
  }
  push(id: number, key: number) {
    this.ids.push(id);
    this.keys.push(key);
    let i = this.ids.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= this.keys[i]) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): [number, number] {
    const top: [number, number] = [this.ids[0], this.keys[0]];
    const id = this.ids.pop()!;
    const key = this.keys.pop()!;
    if (this.ids.length) {
      this.ids[0] = id;
      this.keys[0] = key;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.ids.length && this.keys[l] < this.keys[m]) m = l;
        if (r < this.ids.length && this.keys[r] < this.keys[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number) {
    [this.ids[a], this.ids[b]] = [this.ids[b], this.ids[a]];
    [this.keys[a], this.keys[b]] = [this.keys[b], this.keys[a]];
  }
}
