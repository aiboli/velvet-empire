import { dist, inPoly, lerp, lineLength, pointAlong } from './geom';
import type { CityPlan, PlanEdge, Pt } from './types';

/**
 * Where the street scenes are (config/scenes.ts): the 3D streets and the City plan both look them
 * up here, so they always agree.
 */

/** A scene's whereabouts: one of your lots, or a place in town. */
export interface Whereabouts {
  kind: string;
  lot?: number;
  /** A landmark's id, or `street:`, a street's name and how far along it: `street:Mill Street@0.25`. */
  place?: string;
}

/** The point on the map a scene is at, or null for one that moves about (a patrol) or a place this city doesn't have. */
export function whereIs(plan: CityPlan, x: Whereabouts): Pt | null {
  if (x.lot !== undefined) return plan.lots[x.lot]?.door ?? null;
  if (x.kind === 'checkpoint') return checkpointAt(plan)?.at ?? null;
  if (!x.place) return null;
  if (!x.place.startsWith('street:')) return plan.landmarks.find((l) => l.id === x.place)?.at ?? null;
  const [name, share] = x.place.slice(7).split('@');
  const road = plan.roads.filter((r) => r.name === name).sort((a, b) => lineLength(b.line) - lineLength(a.line))[0];
  return road ? pointAlong(road.line, lineLength(road.line) * Number(share ?? 0.5)).p : null;
}

const checkpoints = new WeakMap<CityPlan, { at: Pt; edge: PlanEdge } | null>();

/** Where the police stop the traffic: the long stretch of avenue nearest the middle of your part of town, clear of your doors and of any roundabout. */
export function checkpointAt(plan: CityPlan) {
  const known = checkpoints.get(plan);
  if (known !== undefined) return known;
  const n = plan.lots.length || 1;
  const mid = { x: plan.lots.reduce((s, l) => s + l.c.x, 0) / n, y: plan.lots.reduce((s, l) => s + l.c.y, 0) / n };
  const spots = plan.edges.flatMap((edge) => {
    const road = plan.roads[edge.road], at = lerp(plan.nodes[edge.a].p, plan.nodes[edge.b].p, 0.5);
    if (road.boulevard || edge.len < 26 || !inPoly(at, plan.zone) || plan.lots.some((l) => dist(l.lane, at) < 20) || plan.islands.some((i) => dist(i.c, at) < i.r + 10)) return [];
    // The busier the street the better, then the nearer the better.
    return [{ at, edge, cost: dist(at, mid) + (road.kind === 'avenue' ? 0 : road.kind === 'border' ? 25 : 60) }];
  });
  const best = spots.sort((a, b) => a.cost - b.cost)[0] ?? null;
  checkpoints.set(plan, best);
  return best;
}
