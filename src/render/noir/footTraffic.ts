import { buildFootpaths, type FootNode } from '../../plan/footpaths';
import { add, area, closestOnSeg, dist, dot, inPoly, lerp, mul, right, sub } from '../../plan/geom';
import type { CityPlan, Pt } from '../../plan/types';
import type { Fixture } from './frontages';

// People on the street at each hour, interpolated through midnight. The first shift is at
// the docks, the mill runs two commuter peaks, and the market stays open late.
const hours = [0, 3, 5, 7, 9, 12, 15, 17, 19, 22, 24];
const rhythms: Record<string, number[]> = {
  docks:   [5, 3,  9, 15, 12, 10, 10, 13,  9,  6, 5],
  mill:    [2, 1,  5, 14, 10,  8,  7, 14,  7,  3, 2],
  cannery: [5, 2,  7, 16, 14, 15, 12, 18, 14, 10, 5],
  market:  [8, 3,  5, 11, 17, 21, 19, 20, 23, 16, 8],
  oldtown: [3, 1,  2, 10, 14, 15, 12, 14, 10,  6, 3],
  ferry:   [4, 2,  6, 17, 16, 19, 17, 21, 16,  9, 4],
  eastend: [3, 1,  4, 13, 10,  9, 11, 15, 12,  6, 3],
  northgate: [3, 1, 3, 12, 11, 11, 10, 14, 12,  6, 3],
  saltmarsh: [3, 1, 6,  9,  6,  7,  7, 11,  9,  5, 3],
  railyards: [3, 3, 6,  7,  4,  5,  4,  7,  4,  3, 3],
};

export function demand(district: string, hour: number) {
  const curve = rhythms[district];
  const h = ((hour % 24) + 24) % 24;
  const i = hours.findIndex(t => t > h);
  return Math.round(curve[i - 1] + (curve[i] - curve[i - 1]) * (h - hours[i - 1]) / (hours[i] - hours[i - 1]));
}

export interface Stop {
  kind: 'bench' | 'stand';
  gate: Pt;
  distance: number;
  feet: Pt;
  front: Pt;
  busy: boolean;
}

export interface Pavement {
  from: FootNode;
  to: FootNode;
  length: number;
  district: string;
  stops: Stop[];
}

/** The street simulation uses the actual rendered fixtures. Project a perpendicular
 * approach onto that block's pavement, keeping the seat and counter clear of the bike. */
export function pavements(plan: CityPlan, fixtures: Fixture[]) {
  const { rings, bridges, nodes } = buildFootpaths(plan);
  const next = new Map<FootNode, Pavement>();
  const byDistrict = new Map<string, Pavement[]>();
  const market = plan.courts.find(c => c.kind === 'market');
  for (const ring of rings) {
    const block = plan.blocks[ring[0].block];
    // The quay has its own loading lanes. The station and traffic islands have no through walk.
    if (block.kind !== 'city' || !rhythms[block.district] || !ring.some(n => inPoly(n.p, plan.view))) continue;
    // Sidewalks are narrow. Opposite pavements carry opposite streams, so nobody has
    // to step into a storefront or onto the asphalt to pass a walker coming head on.
    const reverse = area(ring.map(n => n.p)) > 0;
    const legs = byDistrict.get(block.district) ?? [];
    byDistrict.set(block.district, legs);
    const local = ring.map((from, i): Pavement => {
      const to = ring[(i + (reverse ? -1 : 1) + ring.length) % ring.length];
      const leg = { from, to, length: dist(from.p, to.p), district: block.district, stops: [] };
      next.set(from, leg);
      if (leg.length > 1.8 && inPoly(lerp(from.p, to.p, 0.5), plan.view)) legs.push(leg);
      return leg;
    });
    for (const { kind, at, front, block: id } of fixtures) {
      if (id !== block.id || (kind !== 'bench' && kind !== 'stand')) continue;
      const feet = add(add(at, mul(front, kind === 'bench' ? 0.54 : 1.1)), mul(right(front), kind === 'bench' ? 0.3 : -0.18));
      for (const leg of local) {
        const q = closestOnSeg(feet, leg.from.p, leg.to.p);
        if (q.d > 5 || q.t <= 0 || q.t >= 1 || dot(sub(q.p, feet), front) < q.d * 0.997) continue;
        leg.stops.push({ kind, gate: q.p, distance: q.t * leg.length, feet, front, busy: false });
        break;
      }
    }
  }

  // One direction per bridge sidewalk, retaining both approaches from the shared walking graph.
  const deck = new Map<FootNode, FootNode>();
  for (const { line, side } of bridges) {
    const lane = line.map(p => nodes.find(n => n.block < 0 && n.p === p));
    if (side < 0) lane.reverse();
    const a = lane[0], b = lane[lane.length - 1];
    const entry = a?.links.find(l => next.has(l.to))?.to;
    const exit = b?.links.find(l => next.has(l.to))?.to;
    if (!entry || !exit) continue;
    let prev = entry;
    for (const n of lane) if (n) {
      deck.set(prev, n);
      prev = n;
    }
    deck.set(prev, exit);
  }
  return { next, byDistrict, deck, market: market?.block };
}
