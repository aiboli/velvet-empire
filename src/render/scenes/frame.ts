import { add, closestOnSeg, dist, dot, inPoly, mul, norm, right, sub } from '../../plan/geom';
import { checkpointAt, whereIs, type Whereabouts } from '../../plan/places';
import type { CityPlan, Pt } from '../../plan/types';
import { along, measure, pointAt, type RoadRouter, type RoadStop, type Route } from '../routes';

/**
 * Where a street scene plays, with directions of its own, so a set (sets.ts) is laid out once and
 * fits every door in every city:
 *
 *   • `u` runs along the street, the way the traffic on this side drives (it keeps the door on its
 *     right); `v` runs out from the door, over the pavement and across the road.
 *   • the near kerb is at `kerb`, the far one at `kerb + road`.
 */
export interface Frame {
  /** The middle of the front, on the ground: u = 0, v = 0. */
  o: Pt;
  /** Unit vectors along u and v. */
  t: Pt;
  n: Pt;
  kerb: number;
  road: number;
  /** How far the pavement runs each way from the door, towards −u and +u. */
  span: [number, number];
  /** In front of the door in the near lane, and in the far one. */
  near: RoadStop;
  far: RoadStop;
}

/** From the front of a building to the kerb, where there's no lot to measure it by. */
const PAVEMENT = 1.65;

function frame(plan: CityPlan, router: RoadRouter, stop: RoadStop, door: Pt | null, span: [number, number]): Frame {
  const t = stop.dir, n = mul(right(t), -1);
  const a = plan.nodes[stop.edge.a].p, b = plan.nodes[stop.edge.b].p, road = stop.edge.width;
  const middle = closestOnSeg(door ?? stop.spot, a, b).p;
  const o = door ?? add(middle, mul(n, -(road / 2 + PAVEMENT)));
  return { o, t, n, kerb: dot(sub(middle, o), n) - road / 2, road, span, near: stop, far: router.across(stop) };
}

/** The frame of a scene, or null for one with no fixed place in this city. */
export function frameOf(plan: CityPlan, router: RoadRouter, x: Whereabouts): Frame | null {
  if (x.lot !== undefined) {
    const lot = plan.lots[x.lot], stop = router.door(x.lot);
    if (!lot || !stop) return null;
    const flip = dot(lot.along, stop.dir) < 0;
    return frame(plan, router, stop, lot.door, flip ? [lot.span[1], lot.span[0]] : [lot.span[0], lot.span[1]]);
  }
  const at = whereIs(plan, x);
  const stop = at && router.roadside(at);
  if (!stop) return null;
  if (x.kind === 'checkpoint') {
    const edge = checkpointAt(plan)?.edge;
    if (edge && edge.id !== stop.edge.id) return null;
  }
  return frame(plan, router, stop, null, [9, 9]);
}

/** A point of the frame, on the map. */
export const spot = (f: Frame, u: number, v: number): Pt => add(f.o, add(mul(f.t, u), mul(f.n, v)));

/** What's underfoot: the pavement, a building (or a lawn), or the road. */
export function ground(plan: CityPlan, p: Pt): 'pavement' | 'plot' | 'road' {
  for (const b of plan.blocks) if (inPoly(p, b.poly)) return b.kind === 'city' && b.inner.some((i) => inPoly(p, i)) ? 'plot' : 'pavement';
  return 'road';
}

// ------------------------------------------------------------------------------- drives

/** One of the two lanes past the door. Places along it are metres from the door, the way it drives. */
export interface Lane {
  dir: Pt;
  /** 1 for the near lane (it drives towards +u), -1 for the far one. */
  side: 1 | -1;
  /** How far out from the door it is. */
  v: number;
  /** The way in, ending level with the door, and the way on from there. */
  from: Route;
  on: Route;
  /** The street is a dead end on the side this lane comes from: the way in is up the other lane, turning round at the door. */
  round: boolean;
}

/** The last `s` metres of a drive. */
export function tail(r: Route, s: number): Route {
  if (r.len <= s) return r;
  const from = r.len - s;
  return measure([pointAt(r, from), ...r.pts.filter((_, i) => r.cum[i] > from + 0.05)]);
}

/** The first `s` metres of a drive. */
export function head(r: Route, s: number): Route {
  if (r.len <= s) return r;
  return measure([...r.pts.filter((_, i) => r.cum[i] < s - 0.05), pointAt(r, Math.max(0, s))]);
}

const join = (a: Route, b: Route): Route => measure([...a.pts, ...b.pts.filter((p, i) => i > 0 || dist(p, a.pts[a.pts.length - 1]) > 0.05)]);

/** The same drive backwards. */
const reversed = (r: Route): Route => measure([...r.pts].reverse());

/** How far off a car comes into sight, and how far it drives before it's gone. */
const LEAD = 78, GONE = 95;
/** A street that runs out sooner than this past the door is a dead end: nobody comes from there, or leaves that way. */
const BLIND = 45;

export function lanesOf(router: RoadRouter, f: Frame): { near: Lane; far: Lane } {
  const ways = (stop: RoadStop) => ({ stop, from: router.onwards(stop, LEAD + 20, true), on: router.onwards(stop, GONE + 10) });
  const near = ways(f.near), far = ways(f.far);
  const lane = ({ stop, from, on }: typeof near, other: typeof near, side: 1 | -1): Lane => {
    const round = from.route.len < BLIND && other.from.route.len >= BLIND;
    return {
      dir: stop.dir, side, round, v: dot(sub(stop.spot, f.o), f.n),
      from: (round && router.driveBetween(other.from.end, stop)) || from.route,
      on: (on.route.len < BLIND && router.driveBetween(stop, other.on.end)) || on.route,
    };
  };
  return { near: lane(near, far, 1), far: lane(far, near, -1) };
}

/** A lane's drive up to `s` past the door, and from there on. */
const upTo = (l: Lane, s: number) => (s <= 0 ? head(l.from, l.from.len + s) : join(l.from, head(l.on, s)));
const onFrom = (l: Lane, s: number) => (s < 0 ? join(tail(l.from, -s), l.on) : tail(l.on, l.on.len - s));

/** A smooth bend from one spot and heading into another. */
function bend(p: Pt, d: Pt, q: Pt, e: Pt): Route {
  const a = dist(p, q) * 0.42, c1 = add(p, mul(d, a)), c2 = sub(q, mul(e, a)), out: Pt[] = [];
  for (let i = 0; i <= 14; i++) {
    const k = i / 14, m = 1 - k;
    out.push(add(add(mul(p, m * m * m), mul(c1, 3 * m * m * k)), add(mul(c2, 3 * m * k * k), mul(q, k * k * k))));
  }
  return measure(out);
}

const heading = (r: Route) => norm(sub(r.pts[r.pts.length - 1], r.pts[r.pts.length - 2] ?? r.pts[0]));

/** A car in the street, for the others to get round. */
export interface Standing {
  p: Pt;
  dir: Pt;
}

/** How far apart two cars pass, middle to middle. */
const PASS = 1.95;
const smooth = (x: number) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

/** How far to the left somebody driving past (p, dir) swings out for the cars standing there (to the right: negative). */
function swerve(p: Pt, dir: Pt, others: readonly Standing[]): number {
  let out = 0;
  for (const q of others) {
    const v = sub(q.p, p), x = Math.abs(dot(v, dir)), side = dot(v, right(dir));
    if (x > 9.4 || side > PASS || side < -4) continue;
    // Past it on the left; past one on the other side of the street, over a little to let others by.
    const want = side > -1 ? PASS - side : side > -PASS ? -(PASS + side) : -0.45;
    const k = want * smooth((9.4 - x) / 5.8);
    if (Math.abs(k) > Math.abs(out)) out = k;
  }
  return out;
}

/** `s` metres into a drive, swinging out round what stands in the way. `k` eases that in and out. */
export function steer(r: Route, s: number, others: readonly Standing[], k = 1): { p: Pt; dir: Pt } {
  const here = along(r, s);
  if (k <= 0 || !others.some((q) => dist(q.p, here.p) < 11)) return here;
  const at = (x: number) => {
    const a = along(r, Math.max(0, Math.min(r.len, x)));
    return add(a.p, mul(right(a.dir), -swerve(a.p, a.dir, others) * k));
  };
  const way = sub(at(s + 0.8), at(s - 0.8));
  return { p: at(s), dir: Math.hypot(way.x, way.y) > 0.1 ? norm(way) : here.dir };
}

/** How a car gets to its place in a scene, and away again. */
export interface Moves {
  arrive: Route;
  /** Backing out first, when it stands across the lane. */
  back: Route | null;
  away: Route;
}

/**
 * To (u, v), nose along `face`: up the lane, and out of it over the last `swing` metres. A car
 * standing along the lane pulls out forwards again; one standing across it backs out the way it
 * came, to `rest` metres past the door (so less than nothing), and goes on from there.
 */
export function moves(f: Frame, lane: Lane, u: number, v: number, face: Pt, swing: number, rest = Infinity): Moves {
  const end = spot(f, u, v), s = lane.side * u, room = Math.max(0, s - swing - rest);
  const way = upTo(lane, s - swing), turn = bend(way.pts[way.pts.length - 1], heading(way), end, face);
  const arrive = tail(join(way, turn), LEAD);
  if (dot(face, lane.dir) > 0.9) {
    const on = onFrom(lane, s + 7.5);
    return { arrive, back: null, away: head(join(bend(end, face, on.pts[0], lane.dir), on), GONE) };
  }
  return { arrive, back: reversed(tail(join(way, turn), turn.len + room)), away: head(onFrom(lane, s - swing - room), GONE) };
}
