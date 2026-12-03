import { ClipType, Clipper, EndType, FillRule, JoinType, PolyTreeD, type PathsD } from 'clipper2-ts';
import type { Poly, Pt, XY } from './types';

/**
 * 2D geometry for the city plan. Points are {x, y} with y running south (world z), the same shape
 * Clipper uses, so polygons go straight into its boolean and offset operations.
 */

export const pt = (x: number, y: number): Pt => ({ x, y });
export const fromXY = (a: readonly XY[]): Poly => a.map(([x, y]) => ({ x, y }));
export const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
export const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;
export const cross = (a: Pt, b: Pt) => a.x * b.y - a.y * b.x;
export const len = (a: Pt) => Math.hypot(a.x, a.y);
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const norm = (a: Pt): Pt => {
  const l = Math.hypot(a.x, a.y) || 1;
  return { x: a.x / l, y: a.y / l };
};
/** Rotated 90° clockwise on the map (to the right of a direction, since y runs south). */
export const right = (d: Pt): Pt => ({ x: -d.y, y: d.x });
export const dir = (angleRad: number): Pt => ({ x: Math.cos(angleRad), y: Math.sin(angleRad) });

/** Signed area; positive when the vertices run clockwise on the map (y down). */
export function area(p: Poly): number {
  let s = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j].x * p[i].y - p[i].x * p[j].y;
  return s / 2;
}

export function centroid(p: Poly): Pt {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const f = p[j].x * p[i].y - p[i].x * p[j].y;
    a += f;
    cx += (p[j].x + p[i].x) * f;
    cy += (p[j].y + p[i].y) * f;
  }
  if (Math.abs(a) < 1e-9) return p[0] ?? pt(0, 0);
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

export function bbox(ps: Poly | Poly[]) {
  const all = (Array.isArray(ps[0]) ? (ps as Poly[]).flat() : (ps as Poly)) as Pt[];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of all) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x0, y0, x1, y1 };
}

export function inPoly(p: Pt, poly: Poly): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export const inAny = (p: Pt, polys: Poly[]) => polys.some((q) => inPoly(p, q));

/** Closest point on segment ab to p, and how far along it is (0..1). */
export function closestOnSeg(p: Pt, a: Pt, b: Pt): { p: Pt; t: number; d: number } {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const l2 = vx * vx + vy * vy;
  let t = l2 > 0 ? ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const q = { x: a.x + vx * t, y: a.y + vy * t };
  return { p: q, t, d: dist(p, q) };
}

/** Distance from p to a polyline (open) or polygon outline (closed). */
export function distTo(p: Pt, line: Poly, closed = false): number {
  let m = Infinity;
  const n = line.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) m = Math.min(m, closestOnSeg(p, line[i], line[(i + 1) % n]).d);
  return m;
}

/** Closest point on a polyline, with the unit direction of the segment it lies on. */
export function closestOnLine(p: Pt, line: Poly): { p: Pt; d: number; dir: Pt; seg: number; at: number } {
  let best = { p: line[0], d: Infinity, dir: pt(1, 0), seg: 0, at: 0 };
  let run = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const c = closestOnSeg(p, line[i], line[i + 1]);
    const l = dist(line[i], line[i + 1]);
    if (c.d < best.d) best = { p: c.p, d: c.d, dir: norm(sub(line[i + 1], line[i])), seg: i, at: run + c.t * l };
    run += l;
  }
  return best;
}

export function lineLength(line: Poly): number {
  let s = 0;
  for (let i = 0; i < line.length - 1; i++) s += dist(line[i], line[i + 1]);
  return s;
}

/** The point `d` along a polyline, and the direction there. */
export function pointAlong(line: Poly, d: number): { p: Pt; dir: Pt } {
  let run = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const l = dist(line[i], line[i + 1]);
    if (d <= run + l || i === line.length - 2) {
      const t = l > 0 ? Math.max(0, Math.min(1, (d - run) / l)) : 0;
      return { p: lerp(line[i], line[i + 1], t), dir: norm(sub(line[i + 1], line[i])) };
    }
    run += l;
  }
  return { p: line[0], dir: pt(1, 0) };
}

/** Where segments ab and cd cross: the fractions along each, or null if parallel. */
export function segCross(a: Pt, b: Pt, c: Pt, d: Pt): { t: number; u: number } | null {
  const r = sub(b, a);
  const s = sub(d, c);
  const den = cross(r, s);
  if (Math.abs(den) < 1e-9) return null;
  const ac = sub(c, a);
  return { t: cross(ac, s) / den, u: cross(ac, r) / den };
}

/** The parts of segment ab inside the polygon (concave is fine), as fractions [t0, t1]. */
export function segInside(a: Pt, b: Pt, poly: Poly): [number, number][] {
  const ts = [0, 1];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const x = segCross(a, b, poly[j], poly[i]);
    if (x && x.t > 0 && x.t < 1 && x.u >= 0 && x.u <= 1) ts.push(x.t);
  }
  ts.sort((p, q) => p - q);
  const out: [number, number][] = [];
  for (let i = 0; i < ts.length - 1; i++) {
    const t0 = ts[i];
    const t1 = ts[i + 1];
    if (t1 - t0 < 1e-6) continue;
    if (!inPoly(lerp(a, b, (t0 + t1) / 2), poly)) continue;
    const last = out[out.length - 1];
    if (last && Math.abs(last[1] - t0) < 1e-6) last[1] = t1;
    else out.push([t0, t1]);
  }
  return out;
}

/** The parts of segment ab outside all the polygons, as fractions [t0, t1]. */
export function segOutside(a: Pt, b: Pt, polys: Poly[]): [number, number][] {
  let keep: [number, number][] = [[0, 1]];
  for (const poly of polys) {
    const inside = segInside(a, b, poly);
    if (!inside.length) continue;
    const next: [number, number][] = [];
    for (const [k0, k1] of keep) {
      let cur = k0;
      for (const [i0, i1] of inside) {
        if (i1 <= cur || i0 >= k1) continue;
        if (i0 > cur) next.push([cur, i0]);
        cur = Math.max(cur, i1);
      }
      if (cur < k1) next.push([cur, k1]);
    }
    keep = next;
  }
  return keep;
}

/** A circle as a polygon. */
export function circle(c: Pt, r: number, sides = 28): Poly {
  return Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r };
  });
}

/** An oriented rectangle: centre, width along `along`, depth across it. */
export function rect(c: Pt, along: Pt, w: number, d: number): Poly {
  const n = right(along);
  const hw = w / 2;
  const hd = d / 2;
  return [
    add(add(c, mul(along, -hw)), mul(n, -hd)),
    add(add(c, mul(along, hw)), mul(n, -hd)),
    add(add(c, mul(along, hw)), mul(n, hd)),
    add(add(c, mul(along, -hw)), mul(n, hd)),
  ];
}

/** Separating-axis overlap test for two convex polygons. */
export function convexOverlap(a: Poly, b: Poly): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const ax = { x: q.y - p.y, y: p.x - q.x };
      let amin = Infinity;
      let amax = -Infinity;
      let bmin = Infinity;
      let bmax = -Infinity;
      for (const v of a) {
        const d = dot(v, ax);
        amin = Math.min(amin, d);
        amax = Math.max(amax, d);
      }
      for (const v of b) {
        const d = dot(v, ax);
        bmin = Math.min(bmin, d);
        bmax = Math.max(bmax, d);
      }
      if (amax <= bmin || bmax <= amin) return false;
    }
  }
  return true;
}

// ------------------------------------------------------------------ Clipper

const P = 3;
const asPaths = (ps: Poly[]): PathsD => ps.map((p) => p.map((q) => ({ x: q.x, y: q.y })));
const outs = (ps: PathsD): Poly[] => ps.filter((p) => p.length >= 3).map((p) => p.map((q) => ({ x: q.x, y: q.y })));

export const union = (ps: Poly[]): Poly[] => (ps.length ? outs(Clipper.unionD(asPaths(ps), FillRule.NonZero)) : []);
export const difference = (a: Poly[], b: Poly[]): Poly[] => (b.length ? outs(Clipper.differenceD(asPaths(a), asPaths(b), FillRule.NonZero, P)) : union(a));
export const intersection = (a: Poly[], b: Poly[]): Poly[] => outs(Clipper.intersectD(asPaths(a), asPaths(b), FillRule.NonZero, P));

/** Grows (or with a negative delta, shrinks) closed polygons. */
export const offset = (ps: Poly[], delta: number, join: JoinType = JoinType.Miter): Poly[] =>
  outs(Clipper.inflatePathsD(asPaths(ps), delta, join, EndType.Polygon, 3, P));

/** Turns open polylines into bands `width` wide. */
export const band = (lines: Poly[], width: number, round = true): Poly[] =>
  outs(Clipper.inflatePathsD(asPaths(lines), width / 2, round ? JoinType.Round : JoinType.Miter, EndType.Butt, 3, P));

/** Only the outer outlines (Clipper marks holes with the opposite winding). */
export const outers = (ps: Poly[]): Poly[] => ps.filter((p) => area(p) > 0);

export interface Shape {
  outer: Poly;
  holes: Poly[];
}

/** Polygons with their holes, for triangulating or drawing with the even-odd rule. */
export function shapes(ps: Poly[]): Shape[] {
  if (!ps.length) return [];
  const tree = new PolyTreeD();
  Clipper.booleanOpDWithPolyTree(ClipType.Union, asPaths(ps), null, tree, FillRule.NonZero, P);
  const out: Shape[] = [];
  const walk = (node: PolyTreeD | ReturnType<PolyTreeD['child']>) => {
    for (let i = 0; i < node.count; i++) {
      const c = node.child(i);
      const poly = c.poly;
      if (!poly) continue;
      const shape: Shape = { outer: poly.map((q) => ({ x: q.x, y: q.y })), holes: [] };
      for (let k = 0; k < c.count; k++) {
        const h = c.child(k);
        if (h.poly) shape.holes.push(h.poly.map((q) => ({ x: q.x, y: q.y })));
        walk(h);
      }
      out.push(shape);
    }
  };
  walk(tree);
  return out;
}

export { JoinType };
