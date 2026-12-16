import { LOT_SIZE } from '../../plan/build';
import { add, convexOverlap, dist, inPoly, mul, rect, right } from '../../plan/geom';
import type { CityPlan, PlanCourt, Poly, Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import type { Surfaces } from '../planSurfaces';
import type { Round } from './rounds';
import type { StreetProp } from './streetProps';

export const fixtureSize: Record<StreetProp, [number, number]> = {
  callbox: [1.3, 1.2], stand: [3, 1.9], bench: [2.1, 0.85],
  cart: [2.3, 1.4], bike: [1.9, 0.6], barrels: [2.1, 1.5],
};

export type Fixture = { at: Pt; front: Pt; kind: StreetProp; block: number };

/** Dress vacant frontage behind the through footway, never the crossing or the plot itself, nor next to what's `there`. */
export function streetFixtures(plan: CityPlan, kerbs: Surfaces['kerbs'], reserved: Pt[], sites: Set<number>, round: Round, there: readonly Fixture[] = []) {
  const rng = new Rng(4201 + round.seed);
  const land = plan.landmarks.flatMap(l => l.site?.land ?? []);
  const used: Poly[][] = plan.blocks.map(() => []);
  for (const p of plan.parcels) used[p.block].push(rect(p.c, right(p.f), p.w, p.d));
  for (const court of plan.courts) used[court.block].push(court.footprint);
  const lots = plan.lots.map(l => rect(l.c, right(l.f), LOT_SIZE + 1, LOT_SIZE + 1));
  const fixtures: Fixture[] = [];
  for (const { p, out, block } of kerbs) {
    const b = plan.blocks[block];
    if (!b.inner.length || sites.has(block) || !round.has(p)) continue;
    if (plan.lots.some(l => dist(l.walk, p) < 5) || reserved.some(q => dist(p, q) < 1.85)) continue;
    if (fixtures.some(f => dist(p, f.at) < 8) || there.some(f => dist(p, f.at) < 8)) continue;
    const wharf = ['cannery', 'mill', 'docks', 'railyards', 'ropewalk'].includes(b.district);
    const retail = ['market', 'ferry'].includes(b.district);
    let kind = rng.pick<StreetProp>(wharf ? ['barrels', 'bike', 'barrels', 'callbox'] :
      retail ? ['cart', 'stand', 'callbox', 'bench', 'bike'] : ['bench', 'callbox', 'bike']);
    if (kind === 'callbox' && (fixtures.some(f => f.kind === kind && dist(p, f.at) < 34) ||
      plan.courts.some(c => c.kind === 'market' && dist(p, c.c) < 28))) {
      kind = wharf ? 'barrels' : retail ? 'cart' : 'bench';
    }
    const [w, d] = fixtureSize[kind];
    // Kerb samples sit 0.55 m from the road, the inner edge of the sidewalk is at 1.4 m.
    const at = add(p, mul(out, -1.16 - d / 2));
    const r = rect(at, right(out), w + 0.5, d + 0.36);
    if (!b.inner.some(inner => r.every(v => inPoly(v, inner)))) continue;
    if (land.some(q => convexOverlap(q, r)) || used[block].some(q => convexOverlap(q, r)) || lots.some(q => convexOverlap(q, r))) continue;
    fixtures.push({ kind, at, front: out, block });
  }
  return fixtures;
}

/** Compose within a reserved 14 × 6.4 m forecourt, in metres along and back from its centre. */
export function courtFixtures({ kind, c, front, block }: PlanCourt): Fixture[] {
  const prop = (kind: StreetProp, x: number, z: number): Fixture =>
    ({ kind, at: add(add(c, mul(right(front), -x)), mul(front, z)), front, block });
  if (kind === 'market') return [
    prop('callbox', -5.63, -0.93), prop('stand', -3.12, -0.77), prop('bike', -4.55, 1.73),
    prop('cart', 0.18, 0.23), prop('cart', 3.14, 0.23), prop('bench', 4.63, 2.36),
  ];
  return [
    prop('barrels', -4.8, -0.7), prop('barrels', -2.38, -0.7),
    prop('barrels', -3.6, 1.25), prop('bike', 4.58, 1.68),
  ];
}
