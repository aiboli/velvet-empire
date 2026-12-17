import * as THREE from 'three';
import { buildFootpaths } from '../../plan/footpaths';
import { closestOnSeg, inPoly } from '../../plan/geom';
import type { CityPlan, Pt } from '../../plan/types';
import type { Solid } from './solid';

/**
 * As high as a foot is lifted without thinking (m): kerbs and stairs, but not a crate. It's as far
 * down as you'll step, too, so there's always a way back out of wherever you've got to.
 */
const STEP = 0.42;
const TALL = 1.7;
const GIRTH = 0.27;
/** Below the road (m): the quay's edge, and the harbour. */
const WATERLINE = -0.05;
/** Ways round something, when straight on won't do: left or right of where you were going. */
const ROUND = [0, 0.5, -0.5, 1, -1, 1.35, -1.35];

/** Someone, or a car, that's in the way for now. A car has a length, and the way it points. */
export interface Bump {
  x: number;
  z: number;
  r: number;
  car?: { dx: number; dz: number; half: number };
}

/** Your feet: they go where you send them, round what stands in the way, up steps and down kerbs. */
export class Stroller {
  readonly feet = new THREE.Vector3();

  constructor(private readonly solid: Solid, private readonly plan: CityPlan) {}

  move(dx: number, dz: number, bumps: readonly Bump[]) {
    // In strides much shorter than a wall is thick.
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
    for (let i = 0; i < n; i++) this.step(dx / n, dz / n, bumps);
  }

  private step(dx: number, dz: number, bumps: readonly Bump[]) {
    const { feet, solid } = this;
    for (const a of ROUND) {
      const c = Math.cos(a), s = Math.sin(a), p = { x: feet.x + (dx * c - dz * s) * c, z: feet.z + (dx * s + dz * c) * c };
      for (const b of bumps) dodge(p, b);
      // Kept off the walls, but never by so much that you'd come out on the far side of a fence.
      const { x, z } = p;
      if (solid.clear(p, GIRTH, feet.y + STEP, feet.y + TALL) && Math.hypot(p.x - x, p.z - z) < GIRTH && inPoly({ x: p.x, y: p.z }, this.plan.view)) {
        const y = solid.floor(p.x, p.z, feet.y + STEP);
        if (y > WATERLINE && y > feet.y - STEP) {
          feet.set(p.x, y, p.z);
          return;
        }
      }
      if (!dx && !dz) return;
    }
  }

  /** Puts you on the pavement nearest a spot, or right on the spot if `exact`, on the floor `under` a height. */
  put(at: Pt, exact = false, under = 1.2) {
    const from = exact ? at : pavement(this.plan, at), o = new THREE.Vector3(from.x, Math.max(0, this.solid.floor(from.x, from.y, under)) + 1, from.y), d = new THREE.Vector3();
    for (let r = 0; r < 6; r += 0.3) for (let i = 0, n = r ? 12 : 1; i < n; i++) {
      const a = (i / n) * Math.PI * 2, p = { x: from.x + Math.cos(a) * r, z: from.y + Math.sin(a) * r }, y = this.solid.floor(p.x, p.z, under);
      if (y < WATERLINE) continue;
      const q = { ...p };
      if (!this.solid.clear(q, GIRTH + 0.05, y + STEP, y + TALL) || Math.hypot(q.x - p.x, q.z - p.z) > 1e-3) continue;
      // Not through a wall.
      if (r && this.solid.ray(o, d.set(p.x - from.x, 0, p.z - from.y).normalize(), r) < r) continue;
      this.feet.set(p.x, y, p.z);
      return;
    }
    this.feet.set(from.x, Math.max(0, this.solid.floor(from.x, from.y, under)), from.y);
  }
}

/** Out of the way of someone, or of a car. */
function dodge(p: { x: number; z: number }, { x, z, r, car }: Bump) {
  let cx = x, cz = z;
  if (car) {
    const s = Math.max(-car.half, Math.min(car.half, (p.x - x) * car.dx + (p.z - z) * car.dz));
    cx += car.dx * s;
    cz += car.dz * s;
  }
  const d = Math.hypot(p.x - cx, p.z - cz), reach = r + GIRTH;
  if (d >= reach || d < 1e-6) return;
  p.x = cx + ((p.x - cx) / d) * reach;
  p.z = cz + ((p.z - cz) / d) * reach;
}

/** The nearest bit of pavement to a point. */
function pavement(plan: CityPlan, at: Pt): Pt {
  let best = at, bd = Infinity;
  for (const { p, links } of buildFootpaths(plan).nodes) for (const { to, crossing } of links) {
    if (crossing) continue;
    const q = closestOnSeg(at, p, to.p);
    if (q.d < bd && inPoly(q.p, plan.view)) [best, bd] = [q.p, q.d];
  }
  return best;
}
