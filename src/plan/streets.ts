import { add, bbox, circle, cross, dist, dot, inPoly, lerp, lineLength, mul, norm, right, segOutside, sub } from './geom';
import type { CityPlan, PlanEdge, Poly, Pt } from './types';

export interface StreetCrossing {
  node: number;
  edge: number;
  center: Pt;
  /** Unit vectors facing out of the junction and to its right. */
  outward: Pt;
  across: Pt;
  /** Landings on sidewalks, on the left and right as seen from the junction. */
  left: { block: number; p: Pt };
  right: { block: number; p: Pt };
  /** Centre of the stop bar in the inbound lane. */
  stop: Pt;
}

export const CROSSWALK_HALF_DEPTH = 1.05;

/** A boulevard's planted strip, kerb to kerb. */
export const MEDIAN_WIDTH = 2.35;

/** Distance along this leg occupied by its junction, including the long corners of skew streets. */
export function junctionMouth(plan: CityPlan, node: number, edge: PlanEdge): number {
  const junction = plan.nodes[node];
  const away = (e: PlanEdge) => norm(sub(plan.nodes[e.a === node ? e.b : e.a].p, junction.p));
  const d = away(edge);
  let mouth = 0;
  for (const id of junction.edges) {
    if (id === edge.id) continue;
    const other = plan.edges[id];
    const h = away(other);
    const sin = Math.abs(cross(h, d));
    if (sin < 0.015) continue;
    mouth = Math.max(mouth, (other.width + dot(d, h) * edge.width) / (2 * sin));
  }
  for (const island of plan.islands) {
    const v = sub(island.c, junction.p);
    const radius = island.r + 5.6; // outer edge of the circulating roadway
    if (dist(island.c, junction.p) <= radius) {
      const lateral = dot(v, right(d));
      mouth = Math.max(mouth, dot(v, d) + Math.sqrt(Math.max(0, radius * radius - lateral * lateral)));
    }
  }
  return Math.min(edge.len, mouth);
}

const crossingCache = new WeakMap<CityPlan, StreetCrossing[]>();

/** Shared by the paint, pedestrians, street furniture and traffic. Each crossing joins two real blocks. */
export function getStreetCrossings(plan: CityPlan): StreetCrossing[] {
  const cached = crossingCache.get(plan);
  if (cached) return cached;
  const crossings: StreetCrossing[] = [];
  const sidewalks = plan.blocks.filter(b => b.kind !== 'beach').map(b => ({ b, bounds: bbox(b.poly) }));
  const landing = (p: Pt) => {
    for (const { b, bounds } of sidewalks) {
      if (p.x > bounds.x0 && p.x < bounds.x1 && p.y > bounds.y0 && p.y < bounds.y1 && inPoly(p, b.poly))
        return { p, block: b.id };
    }
    return null;
  };
  for (const node of plan.nodes) {
    if (node.edges.length < 3) continue;
    for (const id of node.edges) {
      const edge = plan.edges[id];
      const other = plan.nodes[edge.a === node.id ? edge.b : edge.a];
      const outward = norm(sub(other.p, node.p));
      const across = right(outward);
      const start = junctionMouth(plan, node.id, edge) + CROSSWALK_HALF_DEPTH + 0.4;
      // Leave room before the opposite junction and prevent its own crossing painting over this one.
      const limit = Math.min(edge.len * 0.5 - 1.3, edge.len - junctionMouth(plan, other.id, edge) - 2.8);
      for (let s = start; s <= Math.min(limit, start + 3); s += 0.6) {
        const center = add(node.p, mul(outward, s));
        const side = mul(across, edge.width / 2 + 0.55);
        const left = landing(sub(center, side));
        const rightSide = landing(add(center, side));
        if (!left || !rightSide || left.block === rightSide.block) continue;
        const stop = sub(add(center, mul(outward, CROSSWALK_HALF_DEPTH + 0.95)), mul(across, edge.width / 4));
        crossings.push({ node: node.id, edge: id, center, outward, across, left, right: rightSide, stop });
        break;
      }
    }
  }
  crossingCache.set(plan, crossings);
  return crossings;
}

const closedCache = new WeakMap<CityPlan, Set<number>>();

/** Junctions a boulevard's median runs straight through: side streets there are right turn only. */
export function closedJunctions(plan: CityPlan): Set<number> {
  let closed = closedCache.get(plan);
  if (!closed) {
    closed = new Set();
    for (const { id, p, edges } of plan.nodes) {
      const through = edges.filter(e => plan.roads[plan.edges[e].road].breaks);
      if (through.length !== 2 || edges.length < 3) continue;
      const { breaks } = plan.roads[plan.edges[through[0]].road];
      if (breaks!.some(q => dist(p, q) < 4) || plan.islands.some(i => dist(p, i.c) < i.r + 6.7)) continue;
      closed.add(id);
    }
    closedCache.set(plan, closed);
  }
  return closed;
}

/** How far a junction interrupts a boulevard's median along this leg: only as far as the side
 * streets' roadways would run on across the planted strip. (Their mouths at the boulevard's kerb,
 * half its width out, are much longer on a skew street, and would leave no median in town.) */
function medianMouth(plan: CityPlan, node: number, edge: PlanEdge): number {
  if (closedJunctions(plan).has(node)) return 0;
  const junction = plan.nodes[node];
  const away = (e: PlanEdge) => norm(sub(plan.nodes[e.a === node ? e.b : e.a].p, junction.p));
  const d = away(edge);
  let mouth = 0;
  for (const id of junction.edges) {
    const other = plan.edges[id];
    if (other.road === edge.road) continue;
    const h = away(other);
    const sin = Math.abs(cross(h, d));
    if (sin < 0.015) continue;
    mouth = Math.max(mouth, (other.width + dot(d, h) * MEDIAN_WIDTH) / (2 * sin) + 0.35);
  }
  // Where the boulevard only bends, its median runs straight on. At the edge of town it stops short.
  return mouth || (junction.edges.length < 2 ? 0.9 : 0);
}

/** Planted lengths in metres from edge.a. Planting, kerbs and trees all use these limits. The
 * median carries on past a crossing on both sides of it, as a refuge halfway over. */
export function getMedianSpans(plan: CityPlan, edge: PlanEdge): [number, number][] {
  if (!plan.roads[edge.road].boulevard) return [];
  const a = plan.nodes[edge.a].p;
  const b = plan.nodes[edge.b].p;
  const obstacles = [
    ...(plan.rail?.bed ?? []), ...(plan.river?.banks ?? []),
    ...plan.islands.map(island => circle(island.c, island.r + 6.7)),
  ];
  const lo = medianMouth(plan, edge.a, edge);
  const hi = edge.len - medianMouth(plan, edge.b, edge);
  let spans = segOutside(a, b, obstacles)
    .map(([l, h]): [number, number] => [Math.max(lo, l * edge.len), Math.min(hi, h * edge.len)]);
  for (const crossing of getStreetCrossings(plan)) {
    if (crossing.edge !== edge.id) continue;
    const s = dist(a, crossing.center), gap = CROSSWALK_HALF_DEPTH + 0.5;
    spans = spans.flatMap(([l, h]): [number, number][] => [[l, Math.min(h, s - gap)], [Math.max(l, s + gap), h]]);
  }
  return spans.filter(([l, h]) => h - l > 0.05);
}

/** Each unbroken island of planting as one line: spans that meet at a junction the median runs
 * through, or at a bend in the boulevard, are joined. */
export function getMedianRuns(plan: CityPlan): Poly[] {
  const runs: Poly[] = [];
  const ends = new Map<number, Poly>();
  for (const road of plan.roads) {
    if (!road.boulevard) continue;
    ends.clear();
    for (const edge of plan.edges) {
      if (edge.road !== road.id) continue;
      const a = plan.nodes[edge.a].p, b = plan.nodes[edge.b].p;
      for (const [lo, hi] of getMedianSpans(plan, edge)) {
        const before = lo < 0.01 ? ends.get(edge.a) : undefined;
        const run = before ?? [lerp(a, b, lo / edge.len)];
        if (!before) runs.push(run);
        run.push(lerp(a, b, hi / edge.len));
        if (hi > edge.len - 0.01) ends.set(edge.b, run);
      }
    }
  }
  return runs.filter(run => lineLength(run) >= MEDIAN_WIDTH + 0.4);
}

/** Where a run's trees stand, in metres along it: one even row, close enough for the crowns to
 * meet. Short refuges beside a crossing stay clear, so drivers and walkers see each other. */
export function medianTrees(run: Poly): number[] {
  const length = lineLength(run) - 2.6;
  if (length < 1) return [];
  const gaps = Math.max(1, Math.round(length / 5.2));
  return length < 2.6 ? [1.3 + length / 2] : Array.from({ length: gaps + 1 }, (_, i) => 1.3 + length * i / gaps);
}
