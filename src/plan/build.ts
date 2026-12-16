import { PLAN_DEFS } from '../config/plans';
import { CITIES } from '../config/cities';
import { Rng } from '../sim/rng';
import {
  add,
  area,
  band,
  bbox,
  centroid,
  circle,
  closestOnLine,
  closestOnSeg,
  convexOverlap,
  difference,
  dist,
  distTo,
  dot,
  fromXY,
  inAny,
  inPoly,
  intersection,
  lerp,
  lineLength,
  mul,
  norm,
  offset,
  outers,
  pt,
  rect,
  right,
  segCross,
  segInside,
  segOutside,
  sub,
  union,
  dir as unit,
} from './geom';
import type { CityPlan, CityPlanDef, PlanBlock, PlanEdge, PlanLot, PlanNode, PlanParcel, PlanRoad, Poly, Pt, RoadKind } from './types';

/** Width of the sidewalk around every block. */
export const SIDEWALK = 1.4;
/** Venue lots are this square (the venue models are built for it). */
export const LOT_SIZE = 6.2;
const BORDER_W = 8;
const STREET_W = 7;
/** Quay between the river and the blocks along it, each side. */
const RIVER_WALK = 2.6;
const RAIL_BED = 6.6;

const cache = new Map<string, CityPlan>();

/** The city's plan (built once, then cached). */
export function getPlan(cityId: string): CityPlan {
  let p = cache.get(cityId);
  if (!p) {
    const def = PLAN_DEFS[cityId];
    if (!def) throw new Error(`No city plan for ${cityId}`);
    p = buildPlan(cityId, def, CITIES[cityId]?.theme.seed ?? 1);
    cache.set(cityId, p);
  }
  return p;
}

/** How many venue lots a city has. */
export const lotCount = (cityId: string) => PLAN_DEFS[cityId]?.lots.length ?? 0;

/** The ground every landmark keeps to itself. Those without a site of their own take a square. */
export const landmarkLand = (plan: CityPlan): Poly[] =>
  plan.landmarks.flatMap((l) => l.site?.land ?? [rect(add(l.at, pt(0, 0.2)), pt(1, 0), 15, 15.4)]);

/** Cuts the parts of a polyline that fall inside any of the polygons. */
function clipLine(line: Poly, polys: Poly[]): Poly[] {
  const out: Poly[] = [];
  let cur: Poly | null = null;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    const keep = polys.length ? segOutside(a, b, polys) : ([[0, 1]] as [number, number][]);
    for (const [t0, t1] of keep) {
      const p0 = lerp(a, b, t0);
      const p1 = lerp(a, b, t1);
      if (cur && t0 < 1e-6) cur.push(p1);
      else {
        if (cur) out.push(cur);
        cur = [p0, p1];
      }
    }
    if (!keep.length || keep[keep.length - 1][1] < 1 - 1e-6) {
      if (cur) out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out.filter((l) => lineLength(l) > 2);
}

export function buildPlan(id: string, def: CityPlanDef, seed: number): CityPlan {
  const rng = new Rng(seed * 7 + 13);
  const problems: string[] = [];
  const dPolys = def.districts.map((d) => fromXY(d.poly));
  const sea = def.sea ? [fromXY(def.sea)] : [];
  const land = outers(difference(dPolys, sea));
  const zone = fromXY(def.zone);

  // ---- water and railway
  let river: CityPlan['river'] = null;
  if (def.river) {
    const line = fromXY(def.river.line);
    river = { name: def.river.name, line, width: def.river.width, water: band([line], def.river.width), banks: band([line], def.river.width + RIVER_WALK * 2) };
  }
  let rail: CityPlan['rail'] = null;
  if (def.rail) {
    const line = fromXY(def.rail.line);
    let station = null;
    if (def.rail.station) {
      const c = closestOnLine(pt(...def.rail.station.at), line);
      station = { name: def.rail.station.name, at: c.p, dir: c.dir };
    }
    rail = { name: def.rail.name, line, bed: band([line], RAIL_BED), station };
  }
  // A square in front of the station (on the side towards town) for its hall.
  const extraAreas: { kind: 'plaza'; name: string | null; poly: Poly }[] = [];
  if (rail?.station) {
    const st = rail.station;
    const start = pt(...def.start);
    const side = dot(right(st.dir), sub(start, st.at)) >= 0 ? 1 : -1;
    const c = add(st.at, mul(right(st.dir), side * (RAIL_BED / 2 + 8.5)));
    extraAreas.push({ kind: 'plaza', name: null, poly: rect(c, st.dir, 40, 15) });
  }

  // ---- roads
  const roads: PlanRoad[] = [];
  const addRoad = (kind: RoadKind, name: string | null, line: Poly, width: number, boulevard = false, breaks: Pt[] | null = null) =>
    roads.push({ id: roads.length, kind, name, line, width, boulevard, breaks });
  for (const r of def.roads) for (const piece of clipLine(fromXY(r.line), sea)) addRoad('avenue', r.name, piece, r.width, !!r.boulevard, r.breaks ? fromXY(r.breaks) : null);
  const avenues = roads.map((r) => r.line);
  // Streets stop at water, the railway, parks, quays and squares (avenues go over or through).
  const barriers = [...sea, ...(river?.banks ?? []), ...(rail?.bed ?? []), ...def.areas.map((a) => fromXY(a.poly)), ...extraAreas.map((a) => a.poly)];

  // Border roads: where two districts meet (not along water, the railway or an avenue).
  const seen = new Set<string>();
  const key = (p: Pt) => `${Math.round(p.x * 2)},${Math.round(p.y * 2)}`;
  dPolys.forEach((poly) => {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (dist(a, b) < 3) continue;
      const k = [key(a), key(b)].sort().join('|');
      if (seen.has(k)) continue;
      seen.add(k);
      const mid = lerp(a, b, 0.5);
      const n = right(norm(sub(b, a)));
      const sides = [add(mid, mul(n, 2.5)), add(mid, mul(n, -2.5))].map((s) => dPolys.findIndex((q) => inPoly(s, q)));
      if (sides[0] < 0 || sides[1] < 0 || sides[0] === sides[1]) continue;
      if (!inAny(mid, land)) continue;
      if (river && distTo(mid, river.line) < river.width / 2 + 3) continue;
      if (rail && distTo(mid, rail.line) < 5) continue;
      if (avenues.some((l) => distTo(mid, l) < 3.5 && distTo(a, l) < 4 && distTo(b, l) < 4)) continue;
      for (const piece of clipLine([a, b], barriers)) addRoad('border', null, piece, BORDER_W);
    }
  });

  // Each district's own street grid.
  const mains = roads.map((r) => r.line);
  def.districts.forEach((d, di) => {
    const poly = dPolys[di];
    const u = unit((d.grid.angle * Math.PI) / 180);
    const v = right(u);
    const [pu, pv] = d.grid.pitch;
    const o = d.grid.origin ? pt(...d.grid.origin) : centroid(poly);
    const w = d.grid.street ?? STREET_W;
    const families: [Pt, Pt, number][] = [
      [u, v, pv],
      [v, u, pu],
    ];
    for (const [along, across, step] of families) {
      const proj = poly.map((p) => dot(sub(p, o), across));
      const k0 = Math.ceil(Math.min(...proj) / step);
      const k1 = Math.floor(Math.max(...proj) / step);
      for (let k = k0; k <= k1; k++) {
        const base = add(o, mul(across, k * step));
        const a = add(base, mul(along, -2000));
        const b = add(base, mul(along, 2000));
        for (const [t0, t1] of segInside(a, b, poly)) {
          const p0 = lerp(a, b, t0);
          const p1 = lerp(a, b, t1);
          if (dist(p0, p1) < 10) continue;
          // Skip a street that would hug the district's edge or an avenue (it would leave slivers).
          let near = 0;
          for (let s = 1; s <= 5; s++) {
            const q = lerp(p0, p1, s / 6);
            if (distTo(q, poly, true) < step * 0.42 || mains.some((l) => distTo(q, l) < step * 0.42)) near++;
          }
          if (near >= 4) continue;
          // Cut at the neighbouring street centrelines before deriving asphalt, plots and
          // both routing networks. A gap ends in a T even on a rotated street grid.
          const axis = along === u ? 'x' : 'y';
          const pitch = along === u ? pu : pv;
          const min = dot(sub(p0, base), along), max = dot(sub(p1, base), along);
          let spans = [[min, max]];
          for (const gap of d.grid.gaps ?? []) {
            if (gap.along !== axis || gap.line !== k) continue;
            const lo = (gap.from ?? -Infinity) * pitch, hi = (gap.to ?? Infinity) * pitch;
            spans = spans.flatMap(([start, end]) => [
              [start, Math.min(end, lo)], [Math.max(start, hi), end],
            ]).filter(([start, end]) => end - start >= 8);
          }
          for (const [start, end] of spans) {
            const line = [start === min ? p0 : add(base, mul(along, start)), end === max ? p1 : add(base, mul(along, end))];
            for (const piece of clipLine(line, barriers)) if (lineLength(piece) >= 8) addRoad('street', null, piece, w);
          }
        }
      }
    }
  });

  // Street names: the road nearest each named point, and any road continuing it in a straight line.
  for (const n of def.names) {
    const at = pt(...n.at);
    let best: PlanRoad | null = null;
    let bd = Infinity;
    for (const r of roads) {
      const d = distTo(at, r.line);
      if (d < bd) {
        bd = d;
        best = r;
      }
    }
    if (!best || bd > 12) {
      problems.push(`Street name “${n.name}” has no street near (${n.at.join(', ')})`);
      continue;
    }
    best.name ??= n.name;
    if (best.line.length !== 2) continue;
    const d0 = norm(sub(best.line[1], best.line[0]));
    for (const r of roads) {
      if (r === best || r.name || r.line.length !== 2) continue;
      const d1 = norm(sub(r.line[1], r.line[0]));
      if (Math.abs(Math.abs(dot(d0, d1)) - 1) > 0.002) continue;
      if (Math.abs(dot(sub(r.line[0], best.line[0]), right(d0))) < 1.5) r.name = n.name;
    }
  }

  // ---- surfaces
  const circles = def.roads.flatMap((r) => r.circles ?? []);
  const roadArea = union([...roads.flatMap((r) => band([r.line], r.width)), ...circles.map((c) => circle(pt(...c.at), c.r, 32))]);
  const islands = circles.filter((c) => c.r >= 8).map((c) => ({ c: pt(...c.at), r: c.r - 5.6, name: c.name ?? null }));

  const blocks: PlanBlock[] = [];
  const districtAt = (p: Pt) => def.districts[dPolys.findIndex((q) => inPoly(p, q))]?.id ?? def.districts[0].id;
  const allAreas = [...def.areas.map((a) => ({ kind: a.kind, name: a.name ?? null, poly: fromXY(a.poly) })), ...extraAreas];
  const areaPolys = allAreas.map((a) => a.poly);
  const cut = [...roadArea, ...(river?.banks ?? []), ...(rail?.bed ?? [])];
  const addBlock = (kind: PlanBlock['kind'], poly: Poly, district: string) => {
    const a = area(poly);
    const inner = kind === 'city' ? outers(offset([poly], -SIDEWALK)) : [];
    blocks.push({ id: blocks.length, district, kind, poly, inner, area: a });
  };
  allAreas.forEach((a, i) => {
    for (const piece of outers(difference(intersection([areaPolys[i]], land), cut))) {
      if (area(piece) > 12) addBlock(a.kind, piece, districtAt(centroid(piece)));
    }
  });
  // The town's outer edge (not the coast): blocks thin out towards it, so it frays into fields.
  const outerEdges: [Pt, Pt][] = [];
  dPolys.forEach((poly) => {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const mid = lerp(a, b, 0.5);
      const n = right(norm(sub(b, a)));
      const out = [add(mid, mul(n, 2.5)), add(mid, mul(n, -2.5))].filter((s) => !dPolys.some((q) => inPoly(s, q)));
      if (out.length === 1 && !sea.some((s) => inPoly(out[0], s))) outerEdges.push([a, b]);
    }
  });
  const edgeDist = (p: Pt) => outerEdges.reduce((m, [a, b]) => Math.min(m, closestOnSeg(p, a, b).d), Infinity);
  const cutCity = [...cut, ...areaPolys];
  def.districts.forEach((d, di) => {
    for (const piece of outers(difference(intersection([dPolys[di]], land), cutCity))) {
      const a = area(piece);
      if (a < 30) continue;
      const c = centroid(piece);
      const fray = Math.max(0, Math.min(1, (34 - edgeDist(c)) / 34)) * 0.8;
      if (!inPoly(c, zone) && rng.chance(fray)) continue;
      addBlock(a < 95 ? 'plaza' : 'city', piece, d.id);
    }
  });

  // ---- road graph (traffic, markings, lot approaches)
  const { nodes, edges } = buildGraph(roads);

  // ---- lots, then building plots around them
  const parcels: PlanParcel[] = [];
  const taken = new Map<number, Poly[]>();
  const lots: PlanLot[] = [];
  const zoneOut = (p: Pt) => (inPoly(p, zone) ? 0 : distTo(p, zone, true));
  def.lots.forEach((at, index) => {
    const lot = placeLot(index, pt(...at), blocks, taken, edges, nodes, roads);
    if (!lot) {
      problems.push(`Lot ${index + 1} at (${at.join(', ')}) doesn't fit on a street front`);
      return;
    }
    if (!inPoly(lot.c, zone)) problems.push(`Lot ${index + 1} is outside the playable zone`);
    lots.push(lot);
  });

  // A small open court belongs to the surrounding block. Its sidewalk stays continuous.
  const courts: CityPlan['courts'] = [];
  for (const { kind, at, angle } of def.courts ?? []) {
    const c = pt(...at);
    const axis = unit(angle * Math.PI / 180);
    const footprint = rect(c, axis, 14, 6.4);
    const block = blocks.find(b => b.inner.some(poly => footprint.every(q => inPoly(q, poly))));
    if (!block || taken.get(block.id)?.some(r => convexOverlap(r, footprint))) {
      problems.push(`No room for ${kind} court at (${at.join(', ')})`);
      continue;
    }
    taken.set(block.id, [...(taken.get(block.id) ?? []), footprint]);
    courts.push({ kind, c, front: right(axis), footprint, block: block.id });
  }

  for (const b of blocks) {
    if (b.kind !== 'city') continue;
    const d = def.districts.find((x) => x.id === b.district)!;
    const pw = d.parcel?.w ?? [5.4, 7.4];
    const pd = d.parcel?.d ?? [5.8, 7.6];
    const gap = d.parcel?.gap ?? 0.45;
    const mine = taken.get(b.id) ?? [];
    taken.set(b.id, mine);
    for (const inner of b.inner) {
      if (area(inner) < 20) continue;
      const order = inner.map((_, i) => i).sort((i, j) => dist(inner[j], inner[(j + 1) % inner.length]) - dist(inner[i], inner[(i + 1) % inner.length]));
      for (const i of order) {
        const a = inner[i];
        const c = inner[(i + 1) % inner.length];
        const L = dist(a, c);
        if (L < pw[0]) continue;
        const t = norm(sub(c, a));
        let n = right(t);
        if (inPoly(add(lerp(a, c, 0.5), mul(n, 0.3)), inner)) n = mul(n, -1);
        let s = 0.25;
        while (s + pw[0] * 0.7 <= L - 0.25) {
          const w0 = rng.range(pw[0], pw[1]);
          const d0 = rng.range(pd[0], pd[1]);
          let placed = false;
          // Try the plot as rolled, then narrower and shallower ones (shallow blocks, corners).
          for (const [kw, kd] of [
            [1, 1],
            [1, 0.8],
            [0.8, 1],
            [1, 0.66],
            [0.8, 0.66],
            [0.7, 0.8],
          ]) {
            const w = Math.min(w0 * kw, L - 0.25 - s);
            const dp = Math.max(4.4, d0 * kd);
            if (w < Math.min(4.4, pw[0] * 0.7)) continue;
            const cc = add(add(a, mul(t, s + w / 2)), mul(n, -(dp / 2 + 0.12)));
            const r = rect(cc, t, w - 0.1, dp - 0.1);
            if (!r.every((q) => inPoly(q, inner)) || mine.some((o) => convexOverlap(o, r))) continue;
            mine.push(r);
            const far = zoneOut(cc);
            parcels.push({ block: b.id, district: b.district, c: cc, w, d: dp, f: n, far: Math.min(1, far / 140), lite: far > 24, cleared: false });
            s += w + gap;
            placed = true;
            break;
          }
          if (!placed) s += 0.9;
        }
      }
      // Back buildings filling what's left inside the block, each facing its nearest street.
      const t = norm(sub(inner[order[0]], inner[(order[0] + 1) % inner.length]));
      const n = right(t);
      const bb = bbox(inner);
      const span = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0);
      const c0 = centroid(inner);
      const step = (pw[0] + pw[1]) / 2 + gap;
      const stepD = (pd[0] + pd[1]) / 2 + 0.3;
      for (let i = -Math.ceil(span / step); i <= Math.ceil(span / step); i++)
        for (let j = -Math.ceil(span / stepD); j <= Math.ceil(span / stepD); j++) {
          const cc = add(add(c0, mul(t, i * step)), mul(n, j * stepD));
          if (!inPoly(cc, inner)) continue;
          const w = rng.range(pw[0], pw[1]) * 0.9;
          const dp = rng.range(pd[0], pd[1]) * 0.9;
          const r = rect(cc, t, w, dp);
          if (!r.every((q) => inPoly(q, inner)) || mine.some((o) => convexOverlap(o, r))) continue;
          // Face the nearest edge of the block.
          let f = n;
          let fd = Infinity;
          for (let e = 0; e < inner.length; e++) {
            const q = closestOnSeg(cc, inner[e], inner[(e + 1) % inner.length]);
            if (q.d < fd) {
              fd = q.d;
              f = norm(sub(q.p, cc));
            }
          }
          const facesT = Math.abs(dot(f, t)) > Math.abs(dot(f, n));
          const fa = facesT ? mul(t, Math.sign(dot(f, t))) : mul(n, Math.sign(dot(f, n)));
          mine.push(r);
          const far = zoneOut(cc);
          parcels.push({ block: b.id, district: b.district, c: cc, w: facesT ? dp : w, d: facesT ? w : dp, f: fa, far: Math.min(1, far / 140), lite: far > 24, cleared: false });
        }
    }
  }

  // ---- districts, landmarks
  const districts = def.districts.map((d, i) => {
    const pieces = intersection([dPolys[i]], land).filter((p) => area(p) > 0);
    const main = pieces.sort((a, b) => area(b) - area(a))[0] ?? dPolys[i];
    const playable = intersection([dPolys[i]], [zone]).reduce((s, p) => s + Math.abs(area(p)), 0) > 60;
    return {
      id: d.id,
      name: d.name,
      blurb: d.blurb,
      poly: dPolys[i],
      label: { at: d.label?.at ? pt(...d.label.at) : centroid(main), size: d.label?.size ?? 1, angle: d.label?.angle ?? 0 },
      playable,
      character: { styles: d.styles, heights: d.heights, tall: d.tall, pitched: d.pitched },
    };
  });
  const landmarks = def.landmarks.map((l) => {
    const at = pt(...l.at);
    if (!dPolys.some((q) => inPoly(at, q))) problems.push(`Landmark ${l.name} is outside every district`);
    const origin = l.site && pt(...l.site.origin);
    const u = unit(((l.site?.angle ?? 0) * Math.PI) / 180);
    const site = l.site && origin ? {
      origin,
      angle: l.site.angle,
      walls: l.site.walls.map((w) => w.map(([x, y]) => add(origin, add(mul(u, x), mul(right(u), y))))),
      land: l.site.land.map(fromXY),
    } : null;
    // The plots are laid out as if it weren't there, so the rest of town stays as it was.
    for (const p of parcels) if (site?.land.some((q) => convexOverlap(q, rect(p.c, right(p.f), p.w, p.d)))) p.cleared = true;
    return { id: l.id, name: l.name, at, kind: l.kind, person: l.person ?? null, district: districtAt(at), site };
  });

  checkDistricts(def, dPolys, problems);

  const bb = bbox(land);
  return {
    id,
    bounds: { x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1 },
    land,
    sea,
    river,
    rail,
    roads,
    roadArea,
    islands,
    nodes,
    edges,
    blocks,
    courts,
    parcels,
    lots,
    districts,
    landmarks,
    areas: allAreas,
    zone,
    view: def.view ? fromXY(def.view) : zone,
    start: pt(...def.start),
    problems,
  };
}

// ------------------------------------------------------------------ graph

function buildGraph(roads: PlanRoad[]): { nodes: PlanNode[]; edges: PlanEdge[] } {
  interface Seg {
    a: Pt;
    b: Pt;
    road: number;
    ts: number[];
  }
  const segs: Seg[] = [];
  for (const r of roads) for (let i = 0; i < r.line.length - 1; i++) segs.push({ a: r.line[i], b: r.line[i + 1], road: r.id, ts: [0, 1] });
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const li = dist(s.a, s.b);
    for (let j = i + 1; j < segs.length; j++) {
      const o = segs[j];
      if (Math.max(s.a.x, s.b.x) + 1 < Math.min(o.a.x, o.b.x) || Math.max(o.a.x, o.b.x) + 1 < Math.min(s.a.x, s.b.x)) continue;
      if (Math.max(s.a.y, s.b.y) + 1 < Math.min(o.a.y, o.b.y) || Math.max(o.a.y, o.b.y) + 1 < Math.min(s.a.y, s.b.y)) continue;
      const x = segCross(s.a, s.b, o.a, o.b);
      if (!x) continue;
      const lj = dist(o.a, o.b);
      const ei = 0.9 / li;
      const ej = 0.9 / lj;
      if (x.t < -ei || x.t > 1 + ei || x.u < -ej || x.u > 1 + ej) continue;
      s.ts.push(Math.max(0, Math.min(1, x.t)));
      o.ts.push(Math.max(0, Math.min(1, x.u)));
    }
  }
  const nodes: PlanNode[] = [];
  const grid = new Map<string, number[]>();
  const nodeAt = (p: Pt): number => {
    const gx = Math.floor(p.x / 2);
    const gy = Math.floor(p.y / 2);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) for (const id of grid.get(`${gx + dx},${gy + dy}`) ?? []) if (dist(nodes[id].p, p) < 1.2) return id;
    const id = nodes.length;
    nodes.push({ id, p, edges: [] });
    const k = `${gx},${gy}`;
    grid.set(k, [...(grid.get(k) ?? []), id]);
    return id;
  };
  const edges: PlanEdge[] = [];
  const pairs = new Set<string>();
  for (const s of segs) {
    const L = dist(s.a, s.b);
    const ts = [...new Set(s.ts)].sort((p, q) => p - q).filter((t, i, arr) => i === 0 || (t - arr[i - 1]) * L > 0.8);
    for (let i = 0; i < ts.length - 1; i++) {
      const a = nodeAt(lerp(s.a, s.b, ts[i]));
      const b = nodeAt(lerp(s.a, s.b, ts[i + 1]));
      if (a === b) continue;
      const k = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (pairs.has(k)) continue;
      pairs.add(k);
      const id = edges.length;
      edges.push({ id, a, b, road: s.road, width: roads[s.road].width, len: dist(nodes[a].p, nodes[b].p) });
      nodes[a].edges.push(id);
      nodes[b].edges.push(id);
    }
  }
  return { nodes, edges };
}

// ------------------------------------------------------------------ lots

function placeLot(index: number, at: Pt, blocks: PlanBlock[], taken: Map<number, Poly[]>, edges: PlanEdge[], nodes: PlanNode[], roads: PlanRoad[]): PlanLot | null {
  const candidates = blocks.filter((b) => b.kind === 'city').sort((a, b) => distTo(at, a.poly, true) * (inPoly(at, a.poly) ? 0 : 1) - distTo(at, b.poly, true) * (inPoly(at, b.poly) ? 0 : 1));
  const block = candidates[0];
  if (!block) return null;
  let best: { inner: Poly; i: number; d: number } | null = null;
  for (const inner of block.inner)
    for (let i = 0; i < inner.length; i++) {
      const c = closestOnSeg(at, inner[i], inner[(i + 1) % inner.length]);
      if (dist(inner[i], inner[(i + 1) % inner.length]) < LOT_SIZE + 0.6) continue;
      if (!best || c.d < best.d) best = { inner, i, d: c.d };
    }
  if (!best) return null;
  const { inner, i } = best;
  const a = inner[i];
  const b = inner[(i + 1) % inner.length];
  const t = norm(sub(b, a));
  let n = right(t);
  if (inPoly(add(lerp(a, b, 0.5), mul(n, 0.3)), inner)) n = mul(n, -1);
  const base = closestOnSeg(at, a, b).p;
  const mine = taken.get(block.id) ?? [];
  for (const shift of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, 3, -3, 4.5, -4.5, 6, -6, 8, -8]) {
    const c = add(add(base, mul(t, shift)), mul(n, -(LOT_SIZE / 2 + 0.25)));
    const r = rect(c, t, LOT_SIZE + 0.4, LOT_SIZE + 0.2);
    if (!r.every((q) => inPoly(q, inner)) || mine.some((o) => convexOverlap(o, r))) continue;
    mine.push(r);
    taken.set(block.id, mine);
    const door = add(c, mul(n, LOT_SIZE / 2));
    const walk = add(door, mul(n, SIDEWALK * 0.55));
    // How far you can walk along the sidewalk each way before the block ends.
    const far0 = add(walk, mul(t, -40));
    const far1 = add(walk, mul(t, 40));
    const span: [number, number] = [6, 6];
    for (const [s0, s1] of segInside(far0, far1, block.poly)) {
      if (s0 <= 0.5 && s1 >= 0.5) {
        span[0] = Math.max(0, Math.min(16, (0.5 - s0) * 80 - 1.2));
        span[1] = Math.max(0, Math.min(16, (s1 - 0.5) * 80 - 1.2));
      }
    }
    // The street in front, and a drive up to the kerb with the lot on the driver's right.
    let edge: PlanEdge | null = null;
    let ed = Infinity;
    for (const e of edges) {
      const c2 = closestOnSeg(door, nodes[e.a].p, nodes[e.b].p);
      if (c2.d < ed) {
        ed = c2.d;
        edge = e;
      }
    }
    if (!edge) return null;
    const A = nodes[edge.a].p;
    const B = nodes[edge.b].p;
    const q = closestOnSeg(door, A, B).p;
    let travel = norm(sub(B, A));
    if (dot(right(travel), sub(door, q)) < 0) travel = mul(travel, -1);
    const laneOff = edge.width * 0.24;
    const lane = add(q, mul(right(travel), laneOff));
    const approach = drive(q, travel, edge, edges, nodes, 46).map((p, k, arr) => {
      const d = norm(sub(arr[Math.min(arr.length - 1, k + 1)], arr[Math.max(0, k - 1)]));
      return add(p, mul(right(d), laneOff));
    });
    approach[approach.length - 1] = lane;
    return {
      index,
      district: block.district,
      c,
      f: n,
      door,
      walk,
      along: t,
      span,
      lane,
      approach,
      street: roads[edge.road].name,
    };
  }
  return null;
}

/** A path of about `length` along the streets that ends at `end` travelling in `travel`. */
function drive(end: Pt, travel: Pt, edge: PlanEdge, edges: PlanEdge[], nodes: PlanNode[], length: number): Poly {
  const back = mul(travel, -1);
  const pts: Pt[] = [end];
  let left = length;
  // Back along this edge to the junction behind us.
  const A = nodes[edge.a].p;
  const B = nodes[edge.b].p;
  let node = dot(sub(A, end), back) > dot(sub(B, end), back) ? edge.a : edge.b;
  let came = edge.id;
  let heading = back;
  let d = dist(end, nodes[node].p);
  if (d >= left) return [add(end, mul(back, left)), end];
  pts.push(nodes[node].p);
  left -= d;
  for (let guard = 0; guard < 8 && left > 0; guard++) {
    const here = nodes[node];
    let next: PlanEdge | null = null;
    let bestDot = -0.2;
    for (const id of here.edges) {
      if (id === came) continue;
      const e = edges[id];
      const other = nodes[e.a === node ? e.b : e.a].p;
      const dd = dot(norm(sub(other, here.p)), heading);
      if (dd > bestDot) {
        bestDot = dd;
        next = e;
      }
    }
    if (!next) break;
    const to = next.a === node ? next.b : next.a;
    const seg = sub(nodes[to].p, here.p);
    d = Math.hypot(seg.x, seg.y);
    heading = norm(seg);
    if (d >= left) {
      pts.push(add(here.p, mul(heading, left)));
      break;
    }
    pts.push(nodes[to].p);
    left -= d;
    came = next.id;
    node = to;
  }
  return pts.reverse();
}

// ------------------------------------------------------------------ authoring checks

function checkDistricts(def: CityPlanDef, polys: Poly[], problems: string[]) {
  polys.forEach((poly, i) => {
    if (area(poly) === 0) problems.push(`${def.districts[i].name} has no area`);
    for (const v of poly) {
      polys.forEach((other, j) => {
        if (i === j) return;
        for (let k = 0; k < other.length; k++) {
          const a = other[k];
          const b = other[(k + 1) % other.length];
          if (dist(v, a) < 0.3 || dist(v, b) < 0.3) continue;
          const c = closestOnSeg(v, a, b);
          if (c.d < 0.4 && c.t > 0.01 && c.t < 0.99)
            problems.push(`Corner (${v.x}, ${v.y}) of ${def.districts[i].name} lies on an edge of ${def.districts[j].name} but isn't one of its corners`);
        }
      });
    }
  });
  const total = polys.reduce((s, p) => s + Math.abs(area(p)), 0);
  const merged = union(polys).reduce((s, p) => s + area(p), 0);
  if (total - merged > 4) problems.push(`Districts overlap by about ${Math.round(total - merged)} square units`);
}
