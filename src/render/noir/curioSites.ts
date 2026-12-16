import { add, closestOnLine, dist, dot, inPoly, mul, right, sub } from '../../plan/geom';
import type { CityPlan, PlanParcel, Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import type { Curio, CurioSpec } from './curios';

/**
 * Where Rustport's one-off buildings (curios.ts) stand. Each kind looks for a plot that suits it:
 * the right part of town, wide and deep enough, with headroom that keeps the venue lots in view,
 * and well away from another of its kind. Wide ones take two neighbouring plots. The choice is
 * seeded, so the town is the same every time.
 */

interface Rule {
  kind: Curio;
  count: number;
  /** Width of the plot, least depth, and least headroom, in metres. */
  w: [number, number];
  d: number;
  h: number;
  /** District → how much it belongs there. */
  where: Record<string, number>;
  /** May also stand out of town, where buildings are simplified. */
  far?: boolean;
  /** Least distance from a venue lot: bare ground nearby would look like one for lease. */
  clear?: number;
  /** Cars and fire engines must be able to pull in: the front is on a street, not a waterside walk. */
  street?: boolean;
}

/** The fussiest first, so they get the pick of the plots. */
const RULES: Rule[] = [
  { kind: 'cinema', count: 2, w: [7.6, 13], d: 5.4, h: 10.5, where: { market: 3, oldtown: 1.6, eastend: 1.4, cannery: 0.8 } },
  { kind: 'radio', count: 1, w: [5, 9], d: 5, h: 22, where: { northgate: 1.6, oldtown: 1.5, market: 1.5, eastend: 1.3, mill: 1 } },
  { kind: 'bank', count: 2, w: [5.4, 10.5], d: 5.4, h: 9, where: { oldtown: 3, market: 2, northgate: 1.2 } },
  { kind: 'gas', count: 3, w: [7.6, 14], d: 5, h: 6.6, where: { eastend: 2, mill: 1.6, northgate: 1.5, ferry: 1.2, docks: 1.2 }, street: true },
  { kind: 'diner', count: 3, w: [7.6, 13], d: 4.6, h: 5.2, where: { docks: 2, cannery: 1.6, eastend: 1.5, mill: 1.2, ferry: 1.1, market: 1 } },
  { kind: 'gasholder', count: 4, w: [6.4, 16], d: 6.2, h: 9, where: { railyards: 2, ropewalk: 2, mill: 1.8, docks: 1, cannery: 0.7 }, far: true },
  { kind: 'firehouse', count: 2, w: [5.2, 9], d: 5.4, h: 10.5, where: { eastend: 2, oldtown: 1.6, cannery: 1.6, ferry: 1.2, market: 1 }, street: true },
  { kind: 'mission', count: 2, w: [4.6, 7.4], d: 5, h: 12, where: { docks: 3, cannery: 2, ferry: 2, saltmarsh: 1 } },
  { kind: 'frame', count: 3, w: [5.4, 9], d: 5.2, h: 13, where: { market: 1.6, eastend: 1.6, mill: 1.5, northgate: 1.2, cannery: 1 } },
  { kind: 'smokehouse', count: 4, w: [4.6, 8], d: 4.8, h: 8.8, where: { ferry: 3, saltmarsh: 1.6, docks: 1.3, cannery: 1.2 } },
  { kind: 'condemned', count: 4, w: [4.2, 7.4], d: 4.6, h: 10.5, where: { cannery: 2, eastend: 1.6, mill: 1.2, ferry: 1, saltmarsh: 1 } },
  { kind: 'vacant', count: 4, w: [4.4, 13], d: 4.6, h: 2, where: { cannery: 2, docks: 1.6, eastend: 1.6, mill: 1.4, ferry: 1.2, saltmarsh: 0.8 }, clear: 26 },
];

/** Two of a kind keep this far apart, and any two one-offs this far. */
const SAME = 46;
const ANY = 12;

export interface CurioSite extends CurioSpec {
  c: Pt;
  /** Towards the street. */
  f: Pt;
}

/**
 * The one-offs by parcel index: the site on the first plot of each, null on a second plot it also
 * takes. `cap` is how tall a building at a point may be; plots in `taken` blocks are left alone.
 */
export function planCurios(plan: CityPlan, taken: Set<number>, cap: (p: Pt) => number): Map<number, CurioSite | null> {
  const rng = new Rng(7307);
  const { parcels } = plan;
  const free = (p: PlanParcel) => !taken.has(p.block);
  interface Plot { at: number[]; c: Pt; f: Pt; w: number; d: number; h: number; lite: boolean; district: string; block: number }
  const plots: Plot[] = [];
  const plot = (at: number[], c: Pt, w: number, d: number): Plot => {
    const { f, district, block } = parcels[at[0]];
    return { at, c, f, w, d, h: Math.min(...at.map(i => cap(parcels[i].c))), lite: at.some(i => parcels[i].lite), district, block };
  };
  parcels.forEach((p, i) => {
    if (!free(p)) return;
    plots.push(plot([i], p.c, p.w - 0.2, p.d - 0.1));
    // With the next plot along, if both front the same stretch of street.
    const along = right(p.f);
    for (let j = i + 1; j < parcels.length; j++) {
      const q = parcels[j];
      if (q.block !== p.block || dot(p.f, q.f) < 0.999) continue;
      const step = dot({ x: q.c.x - p.c.x, y: q.c.y - p.c.y }, along), fronts = [p, q].map(k => dot(k.c, p.f) + k.d / 2);
      if (Math.abs(Math.abs(step) - (p.w + q.w) / 2) > 1.2 || Math.abs(fronts[0] - fronts[1]) > 0.3) continue;
      const lo = Math.min(-p.w / 2, step - q.w / 2), hi = Math.max(p.w / 2, step + q.w / 2), d = Math.min(p.d, q.d);
      plots.push(plot([i, j], add(add(p.c, mul(along, (lo + hi) / 2)), mul(p.f, (p.d - d) / 2)), hi - lo - 0.2, d - 0.1));
    }
  });

  /** Whether a carriageway runs past the front, a pavement's width away. */
  const onStreet = (q: Plot) => {
    const front = add(q.c, mul(q.f, q.d / 2));
    return plan.roads.some(r => {
      const n = closestOnLine(front, r.line);
      return n.d - r.width / 2 < 4.2 && dot(sub(n.p, front), q.f) > n.d * 0.8;
    });
  };

  const out = new Map<number, CurioSite | null>();
  const placed: CurioSite[] = [];
  for (const rule of RULES) {
    for (let n = 0; n < rule.count; n++) {
      let best: Plot | null = null, score = 0;
      for (const q of plots) {
        const fit = rule.where[q.district] ?? 0;
        // A fresh draw for every plot, whether or not it fits, keeps one rule's change local.
        const luck = rng.range(0.55, 1);
        if (!fit || q.w < rule.w[0] || q.w > rule.w[1] || q.d < rule.d || q.h < rule.h || (q.lite && !rule.far)) continue;
        if (rule.street && !onStreet(q)) continue;
        if (rule.clear && plan.lots.some(l => dist(l.c, q.c) < rule.clear!)) continue;
        if (q.at.some(i => out.has(i) || parcels[i].cleared) || placed.some(s => dist(s.c, q.c) < (s.kind === rule.kind ? SAME : ANY))) continue;
        // In town before the edges; two plots only where one won't do.
        const here = fit * luck * (inPoly(q.c, plan.zone) ? 1 : rule.far ? 0.8 : 0.4) * (q.at.length > 1 && rule.w[0] < 7 ? 0.6 : 1);
        if (here > score) [best, score] = [q, here];
      }
      if (!best) break;
      const site: CurioSite = { kind: rule.kind, w: best.w, d: best.d, maxH: best.h, district: best.district, lite: best.lite, c: best.c, f: best.f };
      placed.push(site);
      best.at.forEach((i, k) => out.set(i, k ? null : site));
    }
  }
  return out;
}
