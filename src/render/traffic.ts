import * as THREE from 'three';
import { add, dist, inPoly, lineLength, mul, norm, pointAlong, right, sub } from '../plan/geom';
import type { CityPlan, PlanEdge, Poly, Pt } from '../plan/types';
import type { Rng } from '../sim/rng';
import { BASE_Y } from './layout';
import { box, glows, makeCar, makePerson, merge, vcMat, xf } from './props';
import { sound, type Loop } from '../audio/engine';

/**
 * Everything that moves on its own: cars following the streets (curving through junctions),
 * people walking round the blocks, and a train on the railway now and then.
 */

/** Eighties paint: red convertibles, white coupés, teal, lemon, navy, pink. */
const CAR_COLORS = [0xe63946, 0xffffff, 0x2ec4b6, 0xffd166, 0x1d3557, 0xff8fab, 0x8ecae6, 0xf4f1ea];

/** Rotation about y that points a model's +x along a map direction. */
export const headingOf = (d: Pt) => Math.atan2(-d.y, d.x);

interface Car {
  obj: THREE.Group;
  edge: PlanEdge;
  /** Node it's heading for. */
  to: number;
  s: number;
  speed: number;
  /** A turn through a junction in progress: quadratic curve and how far along. */
  turn: { p0: Pt; c: Pt; p2: Pt; len: number; t: number; next: PlanEdge; to: number } | null;
}

interface Walker {
  obj: THREE.Mesh;
  path: Poly;
  len: number;
  s: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
}

interface Train {
  group: THREE.Group;
  cars: THREE.Object3D[];
  line: Poly;
  len: number;
  s: number;
  dir: 1 | -1;
  wait: number;
  speed: number;
}

const CAR_GAP = 8.6;

export class Traffic {
  private cars: Car[] = [];
  private walkers: Walker[] = [];
  private train: Train | null = null;
  /** The train's rumble while it's running (follows the lead car). */
  private rumble: Loop | null = null;
  private allowed: Set<number>;

  constructor(
    root: THREE.Group,
    private plan: CityPlan,
    rng: Rng,
    region: Poly,
    walks: Poly[],
  ) {
    const inside = (id: number) => inPoly(plan.nodes[id].p, region);
    this.allowed = new Set(plan.edges.filter((e) => inside(e.a) && inside(e.b) && e.len > 3).map((e) => e.id));
    const pool = [...this.allowed].map((id) => plan.edges[id]);
    for (let i = 0; i < Math.min(26, pool.length); i++) {
      const edge = rng.pick(pool);
      const obj = makeCar(rng.pick(CAR_COLORS));
      root.add(obj);
      this.cars.push({ obj, edge, to: rng.chance(0.5) ? edge.a : edge.b, s: rng.range(0, edge.len), speed: rng.range(7, 11.5), turn: null });
    }
    for (let i = 0; i < Math.min(34, walks.length * 2); i++) {
      const path = rng.pick(walks);
      const len = lineLength([...path, path[0]]);
      if (len < 10) continue;
      const obj = makePerson(rng.next());
      root.add(obj);
      this.walkers.push({ obj, path, len, s: rng.range(0, len), dir: rng.chance(0.5) ? 1 : -1, speed: rng.range(1.0, 1.7), phase: rng.range(0, 10) });
    }
    if (plan.rail) this.train = makeTrain(root, plan.rail.line, rng);
  }

  private lane(e: PlanEdge, to: number) {
    const from = e.a === to ? e.b : e.a;
    const A = this.plan.nodes[from].p;
    const B = this.plan.nodes[to].p;
    const d = norm(sub(B, A));
    return { A, B, d, off: mul(right(d), e.width * 0.24) };
  }

  /** How far from a junction a car starts turning. */
  private reach(node: number, e: PlanEdge) {
    const n = this.plan.nodes[node];
    let w = 0;
    for (const id of n.edges) w = Math.max(w, this.plan.edges[id].width);
    return n.edges.length <= 1 ? 0 : Math.min(w / 2 + 0.8, e.len / 2 - 0.2);
  }

  private startTurn(car: Car) {
    const plan = this.plan;
    const node = plan.nodes[car.to];
    const cur = this.lane(car.edge, car.to);
    const options = node.edges.filter((id) => id !== car.edge.id && this.allowed.has(id));
    let next: PlanEdge;
    let to: number;
    if (!options.length) {
      next = car.edge;
      to = car.to === car.edge.a ? car.edge.b : car.edge.a;
    } else {
      // Mostly straight on, sometimes a turn.
      const scored = options.map((id) => {
        const e = plan.edges[id];
        const other = e.a === node.id ? e.b : e.a;
        const d = norm(sub(plan.nodes[other].p, node.p));
        return { e, other, w: 0.6 + Math.max(0, d.x * cur.d.x + d.y * cur.d.y) * 2 };
      });
      let r = Math.random() * scored.reduce((s, o) => s + o.w, 0);
      let pick = scored[0];
      for (const o of scored) {
        r -= o.w;
        if (r <= 0) {
          pick = o;
          break;
        }
      }
      next = pick.e;
      to = pick.other;
    }
    const nxt = this.lane(next, to);
    const r0 = this.reach(car.to, car.edge);
    const r1 = this.reach(car.to, next);
    const p0 = add(sub(cur.B, mul(cur.d, r0)), cur.off);
    const p2 = add(add(nxt.A, mul(nxt.d, r1)), nxt.off);
    let c = add(node.p, mul(add(cur.off, nxt.off), 0.5));
    if (next === car.edge) c = add(add(node.p, mul(cur.d, 3)), mul(cur.off, 0));
    const len = Math.max(0.5, (dist(p0, c) + dist(c, p2) + dist(p0, p2)) / 2);
    car.turn = { p0, c, p2, len, t: 0, next, to };
  }

  /** Stops the train's sound (it has gone, or the city is no longer on screen). */
  silence() {
    this.rumble?.stop(1.5);
    this.rumble = null;
  }

  update(dt: number, time: number) {
    for (const car of this.cars) {
      if (car.turn) {
        const t = car.turn;
        t.t += (car.speed * 0.8 * dt) / t.len;
        if (t.t >= 1) {
          car.edge = t.next;
          car.to = t.to;
          car.s = this.reach(car.edge.a === car.to ? car.edge.b : car.edge.a, car.edge);
          car.turn = null;
        } else {
          const u = t.t;
          const p = add(add(mul(t.p0, (1 - u) * (1 - u)), mul(t.c, 2 * (1 - u) * u)), mul(t.p2, u * u));
          const d = add(mul(sub(t.c, t.p0), 2 * (1 - u)), mul(sub(t.p2, t.c), 2 * u));
          car.obj.position.set(p.x, 0.04, p.y);
          car.obj.rotation.y = headingOf(norm(d));
          continue;
        }
      }
      const ln = this.lane(car.edge, car.to);
      car.s += car.speed * dt;
      if (car.s >= car.edge.len - this.reach(car.to, car.edge)) {
        this.startTurn(car);
        continue;
      }
      const p = add(add(ln.A, mul(ln.d, car.s)), ln.off);
      car.obj.position.set(p.x, 0.04, p.y);
      car.obj.rotation.y = headingOf(ln.d);
    }

    for (const w of this.walkers) {
      w.s = (w.s + w.dir * w.speed * dt + w.len) % w.len;
      const at = pointAlong([...w.path, w.path[0]], w.s);
      const bob = Math.abs(Math.sin((time + w.phase) * 6)) * 0.08;
      w.obj.position.set(at.p.x, BASE_Y + bob, at.p.y);
      w.obj.rotation.y = headingOf(mul(at.dir, w.dir));
    }

    const tr = this.train;
    if (tr) {
      if (tr.wait > 0) {
        tr.wait -= dt;
        tr.group.visible = false;
        return;
      }
      tr.group.visible = true;
      this.rumble ??= sound.loop('city.train', { at: tr.cars[0].position });
      tr.s += tr.speed * dt;
      const total = tr.len + tr.cars.length * CAR_GAP + 40;
      if (tr.s > total) {
        this.silence();
        tr.s = -40;
        tr.dir = tr.dir === 1 ? -1 : 1;
        tr.wait = 25 + Math.random() * 35;
      }
      tr.cars.forEach((c, i) => {
        let d = tr.s - i * CAR_GAP;
        if (tr.dir < 0) d = tr.len - d;
        const at = pointAlong(tr.line, Math.max(0, Math.min(tr.len, d)));
        c.visible = d > 0 && d < tr.len;
        c.position.set(at.p.x, 0.16, at.p.y);
        c.rotation.y = headingOf(mul(at.dir, tr.dir));
      });
    }
  }
}

/** A cream and blue four-car train with a lit headlamp. */
function makeTrain(root: THREE.Group, line: Poly, rng: Rng): Train {
  const group = new THREE.Group();
  const body = merge([
    box(8, 2.2, 2.6, 0xf4efe2, xf(0, 1.55, 0)),
    box(8.02, 0.5, 2.62, 0x2f6fde, xf(0, 1.0, 0)),
    box(7.4, 0.7, 2.64, 0x223047, xf(0, 2.05, 0)),
    box(7.6, 0.25, 2.2, 0xd8d2c4, xf(0, 2.75, 0)),
    box(6.6, 0.45, 2.0, 0x3a3a40, xf(0, 0.35, 0)),
  ]);
  const cars: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(body, vcMat);
    m.castShadow = true;
    if (i === 0) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 0.8), glows.get(0xfff1c8, 0.6, 2.4));
      lamp.position.set(4.02, 1.2, 0);
      m.add(lamp);
    }
    group.add(m);
    cars.push(m);
  }
  root.add(group);
  return { group, cars, line, len: lineLength(line), s: -40, dir: 1, wait: rng.range(3, 12), speed: 15 };
}
