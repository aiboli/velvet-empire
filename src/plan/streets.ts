import { add, bbox, circle, cross, dist, dot, inPoly, mul, norm, right, segOutside, sub } from './geom';
import type { CityPlan, PlanEdge, Pt } from './types';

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

/** Planted lengths in metres from edge.a. Planting, kerbs and trees all use these limits. */
export function getMedianSpans(plan: CityPlan, edge: PlanEdge): [number, number][] {
  if (!plan.roads[edge.road].boulevard) return [];
  const a = plan.nodes[edge.a].p;
  const b = plan.nodes[edge.b].p;
  let lo = junctionMouth(plan, edge.a, edge) + 0.9;
  let hi = edge.len - junctionMouth(plan, edge.b, edge) - 0.9;
  for (const crossing of getStreetCrossings(plan)) {
    if (crossing.edge !== edge.id) continue;
    const s = dist(a, crossing.center);
    if (crossing.node === edge.a) lo = Math.max(lo, s + CROSSWALK_HALF_DEPTH + 0.6);
    else hi = Math.min(hi, s - CROSSWALK_HALF_DEPTH - 0.6);
  }
  const obstacles = [
    ...(plan.rail?.bed ?? []), ...(plan.river?.banks ?? []),
    ...plan.islands.map(island => circle(island.c, island.r + 6.7)),
  ];
  return segOutside(a, b, obstacles)
    .map(([l, h]): [number, number] => [Math.max(lo, l * edge.len), Math.min(hi, h * edge.len)])
    .filter(([l, h]) => h - l >= 3.4);
}
