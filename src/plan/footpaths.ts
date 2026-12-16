import { add, closestOnLine, dist, inPoly, lerp, mul, norm, offset, outers, right, segInside, sub } from './geom';
import { getStreetCrossings, type StreetCrossing } from './streets';
import type { CityPlan, Poly, Pt } from './types';

/** The walking graph is independent of rendering and game state. A curb is only traversable
 * at an explicit crossing. Venue entrances split sidewalk links, ready for door-to-door trips. */
export interface FootNode {
  p: Pt;
  block: number;
  links: { to: FootNode; crossing?: StreetCrossing; bridge?: boolean }[];
}

/** Extend the two sidewalks of through avenues over the river, joining bends on the deck. */
function bridgeWalks(plan: CityPlan) {
  const walks: { line: Poly; side: number }[] = [];
  if (!plan.river) return walks;
  for (const road of plan.roads) {
    if (road.kind !== 'avenue') continue;
    for (const side of [-1, 1]) {
      const margin = road.line.map((p, i, line) => {
        const d = norm(sub(line[i + 1] ?? p, line[i - 1] ?? p));
        return add(p, mul(right(d), side * (road.width / 2 + 0.85)));
      });
      for (const bank of plan.river.banks) {
        let line: Poly = [];
        for (let i = 1; i < margin.length; i++) {
          const a = margin[i - 1], b = margin[i];
          for (const [lo, hi] of segInside(a, b, bank)) {
            const start = lerp(a, b, lo);
            if (!line.length || dist(start, line[line.length - 1]) > 0.01) {
              line = [start];
              walks.push({ line, side });
            }
            line.push(lerp(a, b, hi));
          }
        }
      }
    }
  }
  return walks.filter(({ line }) => dist(line[0], line[line.length - 1]) >= plan.river!.width);
}

const cache = new WeakMap<CityPlan, ReturnType<typeof makeFootpaths>>();
export function buildFootpaths(plan: CityPlan) {
  let graph = cache.get(plan);
  if (!graph) {
    graph = makeFootpaths(plan);
    cache.set(plan, graph);
  }
  return graph;
}

function makeFootpaths(plan: CityPlan) {
  const nodes: FootNode[] = [];
  const doors = new Map<number, FootNode>();
  const rings: FootNode[][] = [];
  const join = (a: FootNode, b: FootNode, crossing?: StreetCrossing, bridge = false) => {
    if (a === b || a.links.some(l => l.to === b)) return;
    a.links.push({ to: b, crossing, bridge });
    b.links.push({ to: a, crossing, bridge });
  };
  const landings = new Map<StreetCrossing, FootNode>();
  const candidates = getStreetCrossings(plan);
  const crossings: StreetCrossing[] = [];
  for (const block of plan.blocks) {
    if (block.kind === 'beach') continue;
    // Keep the outer strip available for lamps and street furniture. The inner edge is at 1.4 m.
    for (const ring of outers(offset([block.poly], -0.98))) {
      if (ring.length < 3) continue;
      const loop = [...ring, ring[0]];
      const stops: { at: number; node: FootNode }[] = [];
      const insert = (p: Pt, at: number) => {
        const existing = stops.find(s => dist(s.node.p, p) < 0.12);
        if (existing) return existing.node;
        const node: FootNode = { p, block: block.id, links: [] };
        stops.push({ at, node });
        nodes.push(node);
        return node;
      };
      let walked = 0;
      for (let i = 0; i < ring.length; i++) {
        insert(loop[i], walked);
        walked += dist(loop[i], loop[i + 1]);
      }
      for (const c of candidates) {
        const side = c.left.block === block.id ? c.left : c.right.block === block.id ? c.right : null;
        if (!side) continue;
        const q = closestOnLine(side.p, loop);
        if (q.d > 0.85 || !inPoly(add(side.p, mul(sub(q.p, side.p), 0.5)), block.poly)) continue;
        const landing = insert(q.p, q.at);
        const other = landings.get(c);
        if (other && other.block !== block.id) {
          join(other, landing, c);
          crossings.push(c);
        } else landings.set(c, landing);
      }
      for (const l of plan.lots) {
        if (!inPoly(l.walk, block.poly)) continue;
        const q = closestOnLine(l.walk, loop);
        if (q.d < 0.8) doors.set(l.index, insert(q.p, q.at));
      }
      stops.sort((a, b) => a.at - b.at);
      rings.push(stops.map(s => s.node));
      stops.forEach((s, i) => join(s.node, stops[(i + 1) % stops.length].node));
    }
  }
  const bridges = bridgeWalks(plan);
  for (const { line } of bridges) {
    const nearest = (p: Pt) => nodes.reduce((a, b) => dist(a.p, p) < dist(b.p, p) ? a : b);
    const first = nearest(line[0]), last = nearest(line[line.length - 1]);
    if (dist(first.p, line[0]) > 2 || dist(last.p, line[line.length - 1]) > 2) continue;
    const deck: FootNode[] = line.map(p => ({ p, block: -1, links: [] }));
    nodes.push(...deck);
    join(first, deck[0]);
    for (let i = 1; i < deck.length; i++) join(deck[i - 1], deck[i], undefined, true);
    join(deck[deck.length - 1], last);
  }
  return { nodes, doors, crossings, bridges, rings };
}

/** Shortest walk between two venue entrances. Nodes retain the crossing and bridge
 * links, so a caller can stop at a curb or animate the change of elevation. */
export function walkBetween(plan: CityPlan, from: number, to: number): FootNode[] | null {
  const { doors } = buildFootpaths(plan);
  const start = doors.get(from), end = doors.get(to);
  if (!start || !end) return null;
  const previous = new Map<FootNode, FootNode>();
  const cost = new Map([[start, 0]]);
  const open = new Map([[start, dist(start.p, end.p)]]);
  while (open.size) {
    let current = start, best = Infinity;
    for (const [node, score] of open) {
      if (score >= best) continue;
      current = node;
      best = score;
    }
    if (current === end) {
      const path = [end];
      while (current !== start) {
        current = previous.get(current)!;
        path.push(current);
      }
      return path.reverse();
    }
    open.delete(current);
    for (const { to: next } of current.links) {
      const length = cost.get(current)! + dist(current.p, next.p);
      if (length >= (cost.get(next) ?? Infinity)) continue;
      previous.set(next, current);
      cost.set(next, length);
      open.set(next, length + dist(next.p, end.p));
    }
  }
  return null;
}
