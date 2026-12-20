import * as THREE from 'three';
import { add, dist, dot, mul, right, sub } from '../../plan/geom';
import type { Pt } from '../../plan/types';
import type { CityView } from '../cityBuilder';
import { BASE_Y, CAMERA_OFFSET, PARCEL_SIZE } from '../layout';

/**
 * Where to watch a street scene from. Half the doors in town face away from the way the camera
 * usually looks, and there's a row of houses across every street: this picks the direction and the
 * height from which the door and the road in front of it can both be seen, as near to the usual
 * view as it gets.
 */

/** What there is to see. */
export interface Shot {
  /** The door, or whatever else it's about, and the way that faces. */
  door: Pt;
  front: Pt;
  /** The rest of it. */
  focus: readonly Pt[];
  /** Both ends of every car that stays: better seen than not. */
  cars: Pt[];
  /** How far off to stand. */
  size: number;
}

/** A building (or one storey of it) as a box: its middle, the way it faces, how wide and deep it is, and from where up to where. */
export interface Roof {
  c: Pt;
  f: Pt;
  w: number;
  d: number;
  y0: number;
  y1: number;
}

/** Whether a building stands between two points, or comes within `room` metres of it. */
function hides(r: Roof, a: THREE.Vector3, b: THREE.Vector3, room = 0) {
  const side = right(r.f);
  let t0 = 0, t1 = 1;
  const slab = (x: number, d: number, half: number) => {
    if (Math.abs(d) < 1e-6) return Math.abs(x) <= half;
    const u = (-half - x) / d, v = (half - x) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    return t0 < t1;
  };
  const p = sub({ x: a.x, y: a.z }, r.c), d = { x: b.x - a.x, y: b.z - a.z };
  return slab(dot(p, side), dot(d, side), r.w / 2 + room) && slab(dot(p, r.f), dot(d, r.f), r.d / 2 + room) && slab(a.y - (r.y0 + r.y1) / 2, b.y - a.y, (r.y1 - r.y0) / 2);
}

/** Boxes for a building's own shape, one every few metres up: a water tank is narrower than the house it stands on. */
const STOREY = 3;
const measured = new WeakMap<THREE.Mesh, Roof[]>();

function measure(mesh: THREE.Mesh, f: Pt): Roof[] {
  const known = measured.get(mesh);
  if (known) return known;
  const at = mesh.geometry.getAttribute('position'), index = mesh.geometry.getIndex(), n = index?.count ?? at.count, side = right(f);
  const storeys: { u0: number; u1: number; v0: number; v1: number; top: number }[] = [];
  const u = [0, 0, 0], v = [0, 0, 0], y = [0, 0, 0];
  for (let i = 0; i + 2 < n; i += 3) {
    for (let k = 0; k < 3; k++) {
      const j = index ? index.getX(i + k) : i + k, x = at.getX(j), z = at.getZ(j);
      u[k] = x * side.x + z * side.y;
      v[k] = x * f.x + z * f.y;
      y[k] = at.getY(j) - BASE_Y;
    }
    const top = Math.max(y[0], y[1], y[2]), last = Math.floor(Math.max(0, top - 0.01) / STOREY);
    for (let s = Math.max(0, Math.floor(Math.min(y[0], y[1], y[2]) / STOREY)); s <= last; s++) {
      const b = (storeys[s] ??= { u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity, top: 0 });
      b.u0 = Math.min(b.u0, u[0], u[1], u[2]);
      b.u1 = Math.max(b.u1, u[0], u[1], u[2]);
      b.v0 = Math.min(b.v0, v[0], v[1], v[2]);
      b.v1 = Math.max(b.v1, v[0], v[1], v[2]);
      b.top = Math.max(b.top, Math.min(top, (s + 1) * STOREY));
    }
  }
  const out: Roof[] = [];
  storeys.forEach((b, s) => out.push({
    c: add(mul(side, (b.u0 + b.u1) / 2), mul(f, (b.v0 + b.v1) / 2)), f, w: b.u1 - b.u0, d: b.v1 - b.v0, y0: BASE_Y + s * STOREY, y1: BASE_Y + b.top,
  }));
  measured.set(mesh, out);
  return out;
}

/** Everything that stands within `reach` of a spot. */
function standing(view: CityView, c: Pt, reach: number): Roof[] {
  const out = view.roofs.filter((r) => dist(r.c, c) < reach);
  const look = (mesh: THREE.Mesh, f: Pt) => {
    const g = mesh.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const { center, radius } = g.boundingSphere!;
    if (dist({ x: center.x, y: center.z }, c) < reach + radius) out.push(...measure(mesh, f));
  };
  for (const mesh of view.landmarkBlockers) look(mesh, (mesh.userData.front as Pt | undefined) ?? { x: 0, y: 1 });
  for (const l of view.landmarks) for (const mesh of l.meshes) look(mesh, l.landmark.site ? { x: Math.sin(l.landmark.site.angle), y: Math.cos(l.landmark.site.angle) } : { x: 0, y: 1 });
  for (const l of view.lots) {
    const at = { x: l.center.x, y: l.center.z };
    // Not the house itself.
    if (l.model && dist(at, c) < reach && dist(at, c) > PARCEL_SIZE * 1.5) out.push({ c: at, f: { x: Math.sin(l.rot), y: Math.cos(l.rot) }, w: PARCEL_SIZE, d: PARCEL_SIZE, y0: BASE_Y, y1: BASE_Y + l.height });
  }
  return out;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const rad = Math.PI / 180;

/**
 * For keeping a car in sight as it drives about: the way to look at it that's nearest to how it's
 * looked at now (`off`, from the car to the camera) with no house in between.
 */
export function inSight(view: CityView, at: THREE.Vector3, off: THREE.Vector3): THREE.Spherical {
  const now = new THREE.Spherical().setFromVector3(off), near = standing(view, { x: at.x, y: at.z }, off.length());
  const car = at.clone().setY(0.9), e = new THREE.Vector3(), s = new THREE.Spherical(now.radius), best = now.clone();
  let least = Infinity;
  for (const turn of [0, 15, -15, 30, -30, 45, -45, 65, -65]) for (const up of [0, 8, 16, 24, 32]) {
    s.theta = now.theta + turn * rad;
    s.phi = Math.max(0.36, now.phi - up * rad);
    const cost = Math.abs(turn) * 0.8 + up;
    if (cost >= least || near.some((b) => hides(b, e.setFromSpherical(s).add(at), car))) continue;
    least = cost;
    best.copy(s);
  }
  return best;
}

const TURNS = [-80, -70, -60, -50, -40, -30, -15, 0, 15, 30, 40, 50, 60, 70, 80].map((a) => a * rad);
const UPS = [34, 41, 48, 55].map((a) => a * rad);
/** Places across the picture (from −1 to 1) that had better not be the back of some chimney. */
const PICTURE = [[-0.55, -0.5], [0.55, -0.5], [0, -0.8], [-0.85, -0.85], [0.85, -0.85], [-0.6, 0.2], [0.6, 0.2]];

/** How much of the screen has something in front of it, from the left and from the bottom up (0–1). */
export interface Cover {
  left: number;
  bottom: number;
}

/** The scene goes in the middle of the part of the screen that isn't covered. */
export function viewpoint({ door, front: n, focus, cars, size: off }: Shot, view: CityView, camera: THREE.PerspectiveCamera, cover: Cover): { eye: THREE.Vector3; at: THREE.Vector3 } {
  // Half way between the door and the rest of it.
  const c = mul(add(add(door, n), mul(focus.reduce(add), 1 / focus.length)), 0.5), at = new THREE.Vector3();
  // Further off on a phone held upright, to get it all in.
  const size = off * Math.max(1, 0.62 / camera.aspect);
  const near = standing(view, c, size * 1.5), trees = view.crowns.filter((t) => dist(t.c, c) < size * 1.5);
  const angle = (d: Pt) => Math.atan2(d.y, d.x), front = angle(n), usual = wrap(angle({ x: CAMERA_OFFSET.x, y: CAMERA_OFFSET.z }) - front);
  const see = [new THREE.Vector3(door.x + n.x * 0.25, 1.6, door.y + n.y * 0.25), ...focus.map((p) => new THREE.Vector3(p.x, 1, p.y))];
  const ends = cars.map((p) => new THREE.Vector3(p.x, 0.9, p.y));
  const tall = Math.tan((camera.fov * Math.PI) / 360) * size, wide = tall * camera.aspect;
  const turns = Math.abs(usual) < 1.3 ? [...TURNS, usual] : TURNS;
  let best = Infinity;
  const eye = new THREE.Vector3(), e = new THREE.Vector3(), a = new THREE.Vector3(), q = new THREE.Vector3();
  for (const turn of turns) {
    const d = add(mul(n, Math.cos(turn)), mul(right(n), Math.sin(turn))), across = right(d);
    for (const up of UPS) {
      const flat = Math.cos(up), rise = Math.sin(up);
      // Nearer over the ground is up in the picture, and to the left is to the right in it.
      const m = add(c, add(mul(d, (cover.bottom * tall) / rise), mul(across, cover.left * wide)));
      a.set(m.x, 0.6, m.y);
      e.set(a.x + d.x * flat * size, a.y + rise * size, a.z + d.y * flat * size);
      // No house in the way first, nor a tree; then the front of the house, the way you usually look, and not from too high up.
      let cost = (Math.abs(turn) / 1.4) ** 2 * 0.9 + (Math.abs(wrap(turn - usual)) / Math.PI) * 1.5 + ((up - UPS[0]) / (UPS[3] - UPS[0])) * 0.8;
      if (cost >= best) continue;
      for (const p of see) cost += near.some((b) => hides(b, e, p, 0.5)) ? 2.2 : trees.some((b) => hides(b, e, p)) ? 0.7 : 0;
      for (const p of ends) {
        if (cost >= best) break;
        cost += near.some((b) => hides(b, e, p, 0.3)) ? 0.7 : trees.some((b) => hides(b, e, p)) ? 0.2 : 0;
      }
      for (const [x, y] of PICTURE) {
        if (cost >= best) break;
        // As far as three quarters of the way to the scene.
        q.set(a.x - across.x * x * wide - d.x * rise * y * tall, a.y + flat * y * tall, a.z - across.y * x * wide - d.y * rise * y * tall).lerp(e, 0.25);
        if (near.some((b) => hides(b, e, q))) cost += 0.45;
      }
      if (cost < best) {
        best = cost;
        eye.copy(e);
        at.copy(a);
      }
    }
  }
  return { eye, at };
}
