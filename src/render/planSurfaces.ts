import * as THREE from 'three';
import type { CityTheme } from '../config/cities';
import { add, area, band, circle, difference, dist, inPoly, intersection, lerp, mul, norm, offset, outers, right, segInside, segOutside, shapes, sub, union, type Shape } from '../plan/geom';
import type { CityPlan, PlanBlock, Poly, Pt } from '../plan/types';
import { Geo } from './kit/geo';
import { BASE_Y } from './layout';
import { SURF } from './noir/surface';
import { buildFootpaths } from '../plan/footpaths';
import { CROSSWALK_HALF_DEPTH, getMedianRuns, getMedianSpans, junctionMouth, MEDIAN_WIDTH } from '../plan/streets';

/**
 * The flat parts of a city, written straight from its plan: ground, roads and their markings,
 * kerbed blocks, parks and quays, the river with its walls and bridges, and the railway bed.
 * Everything goes into one vertex-coloured triangle soup (one draw call).
 */

const POP_STONE = 0xcfc5b4;
const POP_QUAY = 0xd9d2c6;
const POP_GRAVEL = 0x9d958a;
const POP_RAILING = 0xf4f1ea;
const SAND = 0xf3e2c0;

/** A flat triangle facing up. */
function upTri(g: Geo, a: Pt, b: Pt, c: Pt, y: number, color: number) {
  const cr = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (cr > 0) g.tri([a.x, y, a.y], [c.x, y, c.y], [b.x, y, b.y], color);
  else g.tri([a.x, y, a.y], [b.x, y, b.y], [c.x, y, c.y], color);
}

/** Fills polygons (with holes) at height y. */
export function fillShapes(g: Geo, list: Shape[], y: number, color: number) {
  for (const s of list) {
    const outer = s.outer.map((p) => new THREE.Vector2(p.x, p.y));
    const holes = s.holes.map((h) => h.map((p) => new THREE.Vector2(p.x, p.y)));
    const all = [...outer, ...holes.flat()];
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(outer, holes)) {
      const a = all[i];
      const b = all[j];
      const c = all[k];
      upTri(g, { x: a.x, y: a.y }, { x: b.x, y: b.y }, { x: c.x, y: c.y }, y, color);
    }
  }
}

export const fillPolys = (g: Geo, polys: Poly[], y: number, color: number) =>
  fillShapes(
    g,
    polys.map((p) => ({ outer: p, holes: [] })),
    y,
    color,
  );

/** An upright quad along p→q, facing `face` (a direction on the map). */
export function wallEdge(g: Geo, p: Pt, q: Pt, y0: number, y1: number, color: number, face: Pt) {
  const d = sub(q, p);
  const r = right(d);
  const [a, b] = r.x * face.x + r.y * face.y >= 0 ? [p, q] : [q, p];
  g.quad([a.x, y0, a.y], [b.x, y0, b.y], [b.x, y1, b.y], [a.x, y1, a.y], color);
}

/** Upright walls all round a polygon, facing out (or in). */
export function walls(g: Geo, poly: Poly, y0: number, y1: number, color: number, inward = false) {
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    if (dist(p, q) < 0.01) continue;
    const n = right(norm(sub(q, p)));
    const mid = { x: (p.x + q.x) / 2 + n.x * 0.05, y: (p.y + q.y) / 2 + n.y * 0.05 };
    const out = inPoly(mid, poly) ? mul(n, -1) : n;
    wallEdge(g, p, q, y0, y1, color, inward ? mul(out, -1) : out);
  }
}

/** A flat strip along a→b, `w` wide. */
export function strip(g: Geo, a: Pt, b: Pt, w: number, y: number, color: number) {
  const n = mul(right(norm(sub(b, a))), w / 2);
  const p = [add(a, n), add(b, n), sub(b, n), sub(a, n)];
  upTri(g, p[0], p[1], p[2], y, color);
  upTri(g, p[0], p[2], p[3], y, color);
}

/** A box between two points on the map (a low wall, a rail, a kerb). */
export function bar(g: Geo, a: Pt, b: Pt, w: number, y0: number, y1: number, color: number) {
  const n = mul(right(norm(sub(b, a))), w / 2);
  const p = [add(a, n), add(b, n), sub(b, n), sub(a, n)];
  for (let i = 0; i < 4; i++) {
    const s = p[i];
    const e = p[(i + 1) % 4];
    const mid = { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 };
    const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    wallEdge(g, s, e, y0, y1, color, sub(mid, c));
  }
  upTri(g, p[0], p[1], p[2], y1, color);
  upTri(g, p[0], p[2], p[3], y1, color);
}

/** Inside a set of outlines and holes (even-odd), e.g. the road area. */
export const inArea = (p: Pt, paths: Poly[]) => paths.reduce((n, q) => (inPoly(p, q) ? n + 1 : n), 0) % 2 === 1;

const darken = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

export interface Surfaces {
  geo: Geo;
  /** Points on sidewalks for lamps and trees: position, facing the road. `taken` by something on the pavement. */
  kerbs: { p: Pt; out: Pt; block: number; taken?: boolean }[];
  /** Drain grates in the gutters: the kerb beside the middle of each, facing the road. */
  drains: { p: Pt; out: Pt }[];
  /** Quay edges along the water (for cranes and bollards). */
  quayEdges: [Pt, Pt][];
}

/** Writes the city's ground surfaces. `near` limits detail (markings, crossings) to around where the camera goes. */
export function buildSurfaces(plan: CityPlan, th: CityTheme, near: Poly): Surfaces {
  // The noir kit textures its ground by surface kind (render/noir/surface.ts).
  const g = new Geo({ color: true, surface: th.kit === 'noir' });
  // Stone, quays, gravel and railings take the city's colours where it has its own (noir Rustport).
  const STONE = th.stone ?? POP_STONE;
  const QUAY = th.quay ?? POP_QUAY;
  const GRAVEL = th.gravel ?? POP_GRAVEL;
  const RAILING = th.railing ?? POP_RAILING;
  const kerbs: Surfaces['kerbs'] = [];
  const drains: Surfaces['drains'] = [];
  const quayEdges: [Pt, Pt][] = [];
  const isNear = (p: Pt) => inPoly(p, near);

  // Ground out to the horizon, with the sea cut away.
  const c = { x: (plan.bounds.x0 + plan.bounds.x1) / 2, y: (plan.bounds.y0 + plan.bounds.y1) / 2 };
  const R = 900;
  const world: Poly = [
    { x: c.x - R, y: c.y - R },
    { x: c.x + R, y: c.y - R },
    { x: c.x + R, y: c.y + R },
    { x: c.x - R, y: c.y + R },
  ];
  // One after the other: where the river runs out into the sea, the two overlap.
  const ground = [plan.sea, plan.river?.water ?? []].reduce((left, cut) => (cut.length ? difference(left, cut) : left), [world]);
  fillShapes(g.surf(SURF.gravel), shapes(ground), 0, th.ground);
  g.surf(SURF.stone);

  // Sea walls along the coast.
  for (const land of plan.land) {
    for (let i = 0; i < land.length; i++) {
      const p = land[i];
      const q = land[(i + 1) % land.length];
      const n = right(norm(sub(q, p)));
      const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      const out = inPoly(add(mid, mul(n, 0.3)), land) ? mul(n, -1) : n;
      if (!plan.sea.some((s) => inPoly(add(mid, mul(out, 1.5)), s))) continue;
      if (th.water === 'beach') continue;
      // Not across the river's mouth.
      for (const [lo, hi] of segOutside(p, q, plan.river?.water ?? [])) wallEdge(g, lerp(p, q, lo), lerp(p, q, hi), -1.6, BASE_Y, STONE, out);
    }
  }

  // Roads, then the bits over the river become bridges.
  const water = plan.river?.water ?? [];
  // Streets that meet at a slant can leave a scrap too small for a block between them: that's road too.
  const roads = shapes(plan.roadArea).map((s) => ({ outer: s.outer, holes: s.holes.filter((h) => Math.abs(area(h)) > 60 || plan.blocks.some((b) => b.poly.some((p) => dist(p, h[0]) < 0.6))) }));
  fillShapes(g.surf(SURF.asphalt), roads, 0.02, th.road);
  const bridgePaths: Poly[] = [];
  if (water.length) {
    if (plan.id === 'rustport') {
      for (const { line, side } of buildFootpaths(plan).bridges) {
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1], b = line[i];
          const out = mul(right(norm(sub(b, a))), side);
          // Stone footway with an iron parapet on the river side. The bank rail
          // below is cut at the approaches, so it never blocks a pedestrian.
          bar(g.surf(SURF.paving), a, b, 1.8, -0.65, 0.36, th.sidewalk);
          const off = (p: Pt, t: number) => add(p, mul(out, t));
          bridgePaths.push([off(a, -1), off(b, -1), off(b, 1), off(a, 1)]);
          const length = dist(a, b), n = Math.ceil(length / 1.45);
          for (const y of [0.46, 0.94, 1.32]) bar(g.surf(SURF.plain), off(a, 0.76), off(b, 0.76), 0.09, y, y + 0.08, RAILING);
          for (let j = 0; j <= n; j++) {
            const p = off(lerp(a, b, j / n), 0.76);
            g.prism(p.x, p.y, 0.36, 1.46, 0.1, 6, RAILING);
          }
        }
      }
    }
    for (const deck of intersection(plan.roadArea, water)) {
      fillPolys(g.surf(SURF.asphalt), [deck], 0.3, th.road);
      g.surf(SURF.stone);
      for (let i = 0; i < deck.length; i++) {
        const p = deck[i];
        const q = deck[(i + 1) % deck.length];
        if (dist(p, q) < 0.2) continue;
        const n = right(norm(sub(q, p)));
        const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        const out = inPoly(add(mid, mul(n, 0.2)), deck) ? mul(n, -1) : n;
        wallEdge(g, p, q, -1.4, 0.3, STONE, out);
        // A parapet on the sides that face the water, not the road.
        if (!bridgePaths.length && !inArea(add(mid, mul(out, 0.6)), plan.roadArea))
          bar(g.surf(SURF.plain), add(p, mul(out, -0.2)), add(q, mul(out, -0.2)), 0.35, 0.3, 1.15, RAILING);
      }
    }
  }

  if (th.kit === 'noir') paintRustport(g, plan, th, isNear);
  else paintPop(g, plan, th, isNear);

  // Blocks: kerbed slabs with paving where buildings stand; parks, quays, plazas and beaches.
  const paving = darken(th.sidewalk, 0.93);
  const kerb = darken(th.sidewalk, 0.86);
  for (const b of plan.blocks) {
    const top = b.kind === 'beach' ? 0.06 : BASE_Y;
    walls(g.surf(b.kind === 'quay' ? SURF.stone : SURF.kerb), b.poly, 0, top, b.kind === 'quay' ? STONE : kerb);
    g.surf(SURF.paving);
    if (b.kind === 'city') {
      fillPolys(g, [b.poly], top, th.sidewalk);
      fillPolys(g, b.inner, top + 0.012, paving);
    } else if (b.kind === 'park') {
      fillPolys(g, [b.poly], top, th.sidewalk);
      const lawn = offset([b.poly], -1.4);
      fillPolys(g.surf(SURF.grass), lawn, top + 0.02, th.park);
      parkPaths(g.surf(SURF.gravel), b, lawn, top + 0.03, paving);
    } else if (b.kind === 'quay') {
      fillPolys(g.surf(SURF.setts), [b.poly], top, QUAY);
      for (let i = 0; i < b.poly.length; i++) {
        const p = b.poly[i];
        const q = b.poly[(i + 1) % b.poly.length];
        const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        const n = right(norm(sub(q, p)));
        const out = inPoly(add(mid, mul(n, 0.2)), b.poly) ? mul(n, -1) : n;
        const beyond = add(mid, mul(out, 2));
        if (plan.sea.some((s) => inPoly(beyond, s)) || water.some((w) => inPoly(beyond, w))) quayEdges.push([p, q]);
      }
    } else if (b.kind === 'beach') fillPolys(g.surf(SURF.gravel), [b.poly], top, SAND);
    else fillPolys(g.surf(SURF.setts), [b.poly], top, paving);

    if (b.kind === 'city' || b.kind === 'park' || b.kind === 'plaza') {
      for (let i = 0; i < b.poly.length; i++) {
        const p = b.poly[i];
        const q = b.poly[(i + 1) % b.poly.length];
        const L = dist(p, q);
        if (L < 3) continue;
        const d = norm(sub(q, p));
        const n = right(d);
        const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        const out = inPoly(add(mid, mul(n, 0.2)), b.poly) ? mul(n, -1) : n;
        if (th.kit === 'noir' && isNear(mid) && inArea(add(mid, mul(out, 0.35)), plan.roadArea)) {
          const drain = (i + b.id) % 3 === 0 && L > 7;
          gutter(g, p, q, out, drain);
          if (drain) drains.push({ p: add(p, mul(d, L * 0.42 + 0.42)), out });
        }
        for (let s = 2; s < L - 2; s += 3.5) kerbs.push({ p: add(add(p, mul(d, s)), mul(out, -0.55)), out, block: b.id });
      }
    }
  }

  // The river: water below, stone walls, a quay walk with railings on both banks.
  if (plan.river) {
    // It all stops at the coast: the river runs on into the sea.
    const walk = difference(difference(plan.river.banks, water), [...plan.roadArea, ...plan.sea]);
    for (const w of walk) {
      fillPolys(g.surf(SURF.paving), [w], BASE_Y, th.sidewalk);
      walls(g.surf(SURF.kerb), w, 0, BASE_Y, kerb);
    }
    for (const w of water) {
      for (let i = 0; i < w.length; i++) {
        const p = w[i];
        const q = w[(i + 1) % w.length];
        const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        if (inArea(mid, plan.roadArea)) continue;
        const n = right(norm(sub(q, p)));
        const inward = inPoly(add(mid, mul(n, 0.2)), w) ? n : mul(n, -1);
        for (const [lo, hi] of segOutside(p, q, plan.sea)) wallEdge(g.surf(SURF.stone), lerp(p, q, lo), lerp(p, q, hi), -1.6, BASE_Y, STONE, inward);
        if (dist(p, q) > 0.5 && plan.land.some((l) => inPoly(mid, l))) {
          const a = add(p, mul(inward, -0.25)), b = add(q, mul(inward, -0.25));
          const spans = bridgePaths.length ? segOutside(a, b, [...bridgePaths, ...plan.roadArea]) : [[0, 1]];
          for (const [lo, hi] of spans) bar(g.surf(SURF.plain), lerp(a, b, lo), lerp(a, b, hi), 0.12, BASE_Y, BASE_Y + 0.95, RAILING);
        }
      }
    }
  }

  // The railway bed (rails, sleepers and the bridge deck are props).
  if (plan.rail) {
    const bed = difference(intersection(plan.rail.bed, plan.land), [...plan.roadArea, ...water]);
    for (const b of bed) {
      fillPolys(g.surf(SURF.gravel), [b], 0.12, GRAVEL);
      walls(g, b, 0, 0.12, darken(GRAVEL, 0.85));
    }
    for (const deck of intersection(plan.rail.bed, water)) {
      // Level with the bed on either side, so the rails run on across it.
      fillPolys(g.surf(SURF.gravel), [deck], 0.12, darken(GRAVEL, 0.8));
      walls(g.surf(SURF.stone), deck, -1.4, 0.12, STONE);
    }
  }

  return { geo: g, kerbs, drains, quayEdges };
}

function paintPop(g: Geo, plan: CityPlan, th: CityTheme, isNear: (p: Pt) => boolean) {
  const STONE = th.stone ?? POP_STONE;
  const line = th.roadLine;
  const reach = (nodeId: number, except: number) => {
    const n = plan.nodes[nodeId];
    let w = 0;
    for (const id of n.edges) if (id !== except) w = Math.max(w, plan.edges[id].width);
    return n.edges.length <= 1 ? 0 : w / 2 + 1.4;
  };
  for (const e of plan.edges) {
    const A = plan.nodes[e.a].p;
    const B = plan.nodes[e.b].p;
    const road = plan.roads[e.road];
    const d = norm(sub(B, A));
    const r0 = reach(e.a, e.id);
    const r1 = reach(e.b, e.id);
    if (e.len - r0 - r1 < 2) continue;
    if (road.boulevard) {
      // A planted median down the middle.
      const a = add(A, mul(d, r0 + 1));
      const b = sub(B, mul(d, r1 + 1));
      if (dist(a, b) > 2) {
        bar(g.surf(SURF.kerb), a, b, 2.6, 0, 0.2, STONE);
        strip(g.surf(SURF.grass), a, b, 2.1, 0.205, th.park);
      }
      continue;
    }
    const near0 = isNear(A) || isNear(B);
    for (let s = r0 + 1.2; s < e.len - r1 - 1.6; s += 4) strip(g.surf(SURF.paint), add(A, mul(d, s)), add(A, mul(d, s + 1.8)), near0 ? 0.16 : 0.22, 0.05, line);
  }
  // Zebra crossings at the junctions where you play, on streets long enough to want one.
  for (const n of plan.nodes) {
    if (n.edges.length < 3 || !inPoly(n.p, plan.zone)) continue;
    for (const id of n.edges) {
      const e = plan.edges[id];
      const other = plan.nodes[e.a === n.id ? e.b : e.a].p;
      const d = norm(sub(other, n.p));
      const r = reach(n.id, id);
      if (e.len < 15 || plan.roads[e.road].boulevard) continue;
      const c0 = add(n.p, mul(d, r + 0.9));
      const across = right(d);
      for (let k = -e.width / 2 + 0.7; k <= e.width / 2 - 0.6; k += 0.9) {
        const m = add(c0, mul(across, k));
        strip(g.surf(SURF.paint), sub(m, mul(d, 0.85)), add(m, mul(d, 0.85)), 0.45, 0.05, line);
      }
    }
  }
}

/** Two gravel paths crossing a park. */
function parkPaths(g: Geo, b: PlanBlock, lawn: Poly[], y: number, color: number) {
  if (b.area < 220) return;
  const xs = b.poly.map((p) => p.x);
  const ys = b.poly.map((p) => p.y);
  const c = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  for (const d of [
    { x: 1, y: 0.15 },
    { x: -0.15, y: 1 },
  ]) {
    const u = norm(d);
    const a = add(c, mul(u, -80));
    const e = add(c, mul(u, 80));
    for (const piece of intersection(lawn, [
      [add(a, mul(right(u), 1)), add(e, mul(right(u), 1)), add(e, mul(right(u), -1)), add(a, mul(right(u), -1))],
    ]))
      fillPolys(g, [piece], y, color);
  }
}

/** Markings are measured from the pavement mouths, including skew and very short junctions. */
function paintRustport(g: Geo, plan: CityPlan, th: CityTheme, isNear: (p: Pt) => boolean) {
  const white = 0xc7be9e;
  const ends = new Map<number, number>();
  const paint = g.surf(SURF.paint);
  // Broken inner ring around each rotary. The outer edge stays open to incoming streets.
  for (const { c, r } of plan.islands) {
    const at = (theta: number) => ({ x: c.x + (r + 0.64) * Math.cos(theta), y: c.y + (r + 0.64) * Math.sin(theta) });
    const n = Math.ceil(Math.PI * (r + 0.64));
    for (let i = 0; i < n; i++) {
      const angle = 2 * Math.PI / n;
      strip(paint, at(i * angle), at((i + 0.72) * angle), 0.16, 0.047, th.roadLine);
    }
  }
  for (const c of buildFootpaths(plan).crossings) {
    if (!isNear(c.center)) continue;
    const e = plan.edges[c.edge];
    const count = Math.max(4, Math.floor((e.width - 0.35) / 0.84));
    const step = (e.width - 0.52) / count;
    const depth = mul(c.outward, CROSSWALK_HALF_DEPTH);
    for (let i = 0; i < count; i++) {
      const p = add(c.center, mul(c.across, (i + 0.5 - count / 2) * step));
      strip(paint, sub(p, depth), add(p, depth), step * 0.54, 0.051, white);
    }
    const half = mul(c.across, e.width / 4 - 0.33);
    const inner = plan.roads[e.road].boulevard ? sub(half, mul(c.across, 1.22)) : half;
    strip(paint, sub(c.stop, half), add(c.stop, inner), 0.32, 0.052, white);
    ends.set(e.id * 2 + Number(e.b === c.node), dist(c.center, plan.nodes[c.node].p) + CROSSWALK_HALF_DEPTH + 0.45);
  }
  // The boulevard's median: one kerbed island per unbroken run, rounded at the ends.
  const nose = MEDIAN_WIDTH / 2;
  for (const run of getMedianRuns(plan)) {
    const core = [...run], n = run.length;
    core[0] = add(run[0], mul(norm(sub(run[1], run[0])), nose));
    core[n - 1] = add(run[n - 1], mul(norm(sub(run[n - 2], run[n - 1])), nose));
    const island = outers(union([...band([core], MEDIAN_WIDTH), circle(core[0], nose, 14), circle(core[n - 1], nose, 14)]));
    for (const poly of island) walls(g.surf(SURF.kerb), poly, 0, 0.2, th.stone!);
    fillPolys(g, island, 0.2, th.stone!);
    fillPolys(g.surf(SURF.grass), offset(island, -0.2), 0.21, th.park);
  }
  for (const e of plan.edges) {
    const a = plan.nodes[e.a].p, b = plan.nodes[e.b].p;
    const d = norm(sub(b, a)), r = right(d);
    const at = (s: number, side = 0) => add(add(a, mul(d, s)), mul(r, side));
    const lo = ends.get(e.id * 2) ?? junctionMouth(plan, e.a, e) + 0.5;
    const hi = e.len - (ends.get(e.id * 2 + 1) ?? junctionMouth(plan, e.b, e) + 0.5);
    for (const water of plan.river?.water ?? []) {
      for (const [u, v] of segInside(a, b, water)) {
        for (const side of [-0.14, 0.14]) strip(g.surf(SURF.paint), at(u * e.len, side), at(v * e.len, side), 0.12, 0.325, 0xc79950);
      }
    }
    if (plan.roads[e.road].boulevard) {
      for (const [l, h] of getMedianSpans(plan, e)) {
        for (const side of [-1, 1]) strip(g.surf(SURF.paint), at(l, 1.45 * side), at(h, 1.45 * side), 0.14, 0.05, th.roadLine);
      }
      continue;
    }
    if (hi - lo < 1.4) continue;
    g.surf(SURF.paint);
    if (e.width >= 8) {
      for (const side of [-0.14, 0.14]) strip(g, at(lo, side), at(hi, side), 0.12, 0.045, 0xc79950);
    } else {
      const count = Math.ceil((hi - lo) / 4);
      const step = (hi - lo) / count;
      for (let i = 0; i < count; i++) strip(g, at(lo + (i + 0.2) * step), at(lo + (i + 0.72) * step), 0.14, 0.046, th.roadLine);
    }
  }
}

/** A stone gutter, its wet seam, and cast-iron drain grates along the curb. */
function gutter(g: Geo, p: Pt, q: Pt, out: Pt, drain: boolean) {
  const d = norm(sub(q, p));
  const at = (s: number, t: number) => add(add(p, mul(d, s)), mul(out, t));
  const length = dist(p, q);
  strip(g.surf(SURF.kerb), at(0.1, 0.17), at(length - 0.1, 0.17), 0.34, 0.033, 0x484545);
  strip(g.surf(SURF.plain), at(0.1, 0.065), at(length - 0.1, 0.065), 0.095, 0.04, 0x191f24);
  if (drain) {
    const s = length * 0.42;
    strip(g, at(s, 0.24), at(s + 0.84, 0.24), 0.42, 0.045, 0x13171c);
    for (let i = 0; i < 7; i++) {
      const x = s + i * 0.13 + 0.03;
      strip(g, at(x, 0.06), at(x, 0.42), 0.052, 0.049, 0x616361);
    }
  }
}
