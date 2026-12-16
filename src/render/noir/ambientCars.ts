import * as THREE from 'three';
import { buildFootpaths } from '../../plan/footpaths';
import { dist, dot, segCross, sub } from '../../plan/geom';
import type { StreetCrossing } from '../../plan/streets';
import type { CityPlan, Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import { along, roadHeight, RoadRouter, type Route } from '../routes';
import { makeNoirCar } from './street';

type Pose = ReturnType<typeof along>;
type Shift = (hour: number) => boolean;

interface Car {
  body: THREE.Group;
  route: Route;
  shift: Shift;
  s: number;
  speed: number;
  cruise: number;
  marks: { crossing: StreetCrossing; at: number; stop: boolean }[];
  wait: number;
  stoppedAt: number;
  ahead: Pose[];
  clearance: number;
}

// Chrome bumpers extend to 1.82 m, wheels to 0.78 m. Pad the oriented footprints
// for braking, mirror clearance and the movement between successive samples.
const LENGTH = 1.98, WIDTH = 1.07;
function overlap(a: Pose, b: Pose) {
  const x = b.p.x - a.p.x, y = b.p.y - a.p.y;
  if (x * x + y * y > 21) return false;
  const u = a.dir, v = b.dir;
  const c = Math.abs(dot(u, v)), s = Math.abs(u.x * v.y - u.y * v.x);
  const long = LENGTH * (1 + c) + WIDTH * s;
  const wide = WIDTH * (1 + c) + LENGTH * s;
  return Math.abs(x * u.x + y * u.y) < long && Math.abs(x * v.x + y * v.y) < long &&
    Math.abs(x * u.y - y * u.x) < wide && Math.abs(x * v.y - y * v.x) < wide;
}

function nearPerson({ p, dir }: Pose, q: Pt, radius: number) {
  const x = q.x - p.x, y = q.y - p.y;
  return Math.abs(x * dir.x + y * dir.y) < 1.92 + radius && Math.abs(x * dir.y - y * dir.x) < 0.89 + radius;
}

/** Different services use different parts of town. The docks start early, the factories
 * have two shift changes and the market keeps the cabs busy late into the evening. */
function services(plan: CityPlan) {
  const mark = (id: string) => plan.landmarks.find(l => l.id === id)?.at;
  const court = (kind: string) => plan.courts.find(c => c.kind === kind)?.c;
  const [harbour, mill, town, cannery, ferry] = plan.lots.map(l => l.walk);
  const hall = mark('cityhall'), press = mark('herald'), pier = mark('sorrel'), police = mark('precinct');
  const market = court('market'), freight = court('freight');
  const allDay: Shift = () => true;
  const rush: Shift = h => (h >= 6 && h < 10) || (h >= 16 && h < 19);
  const pairs: [Pt | undefined, Pt | undefined, Shift][] = [
    [press, police, allDay], [plan.start, hall, allDay], [ferry, market, allDay],
    [hall, harbour, h => h >= 6 && h < 22], [press, mill, h => h >= 6 && h < 20],
    [police, town, h => h >= 7 && h < 23], [pier, cannery, h => h >= 4 && h < 18],
    [harbour, ferry, h => h >= 5 && h < 20], [mill, plan.start, h => h >= 7 && h < 19],
    [cannery, hall, h => h >= 6 && h < 17], [market, pier, h => h >= 9 || h < 1],
    [freight, harbour, rush], [freight, pier, rush], [cannery, mill, rush],
    [town, market, rush], [ferry, hall, rush], [mill, ferry, rush],
    [market, plan.start, h => h >= 17 || h < 2], [press, ferry, h => h >= 19 || h < 1],
    [press, pier, h => h >= 18],
  ];
  return pairs;
}

/** A curved approach can meet the same crossing twice, and a crossing near the route
 * seam must still be visible to an approaching driver on the previous lap. */
function marksOn(route: Route, plan: CityPlan): Car['marks'] {
  const marks: Car['marks'] = [];
  for (const crossing of buildFootpaths(plan).crossings) {
    for (let i = 1; i < route.pts.length; i++) {
      const a = route.pts[i - 1], b = route.pts[i];
      const hit = segCross(a, b, crossing.left.p, crossing.right.p);
      if (!hit || hit.t < 0 || hit.t >= 1 || hit.u < 0 || hit.u > 1) continue;
      const at = route.cum[i - 1] + hit.t * dist(a, b);
      const stop = dot(sub(b, a), crossing.outward) < 0 && plan.roads[plan.edges[crossing.edge].road].kind !== 'avenue';
      marks.push({ crossing, at, stop });
    }
  }
  return marks.sort((a, b) => a.at - b.at);
}

const ahead = (c: Car, d: number) => along(c.route, (c.s + d) % c.route.len);

/** These are scenery vehicles only. Bookings and dispatches keep their own clocks. */
export class AmbientCars {
  private readonly rng = new Rng(55291);
  private readonly cars: Car[] = [];
  private readonly active: Car[] = [];
  private readonly priority: Pose[] = [];
  private pedestrians: readonly Pt[] = [];
  private initialized = false;
  private changeIn = 0;
  readonly blocked = new Set<StreetCrossing>();

  constructor(private readonly root: THREE.Group, private readonly plan: CityPlan) {
    const router = new RoadRouter(plan);
    const rng = this.rng;
    for (const [from, to, shift] of services(plan)) {
      if (!from || !to) continue;
      const a = router.roadside(from), b = router.roadside(to);
      const out = router.driveBetween(a, b), back = router.driveBetween(b, a);
      if (!out || !back || out.len < 20 || back.len < 20) continue;
      const route = { pts: [...out.pts, ...back.pts.slice(1)], cum: [...out.cum, ...back.cum.slice(1).map(s => s + out.len)], len: out.len + back.len };
      const taxi = this.cars.length % 3 === 0 || this.cars.length >= 17;
      const body = makeNoirCar(taxi ? 0xc99335 : rng.pick([0x334645, 0x784338, 0x45546a, 0xa99e85]));
      if (taxi) {
        const light = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.19, 0.62), new THREE.MeshStandardMaterial({ color: 0xf3ce81, emissive: 0xa37d36 }));
        light.position.set(-0.12, 1.46, 0);
        body.add(light);
      }
      body.visible = false;
      this.cars.push({ body, route, shift, s: 0, speed: 0, cruise: rng.range(4.8, 7.2), marks: marksOn(route, plan), wait: 0, stoppedAt: -1, ahead: [], clearance: Infinity });
    }
  }

  get count() { return this.active.length; }

  private place(car: Car, pose: Pose) {
    car.ahead.length = 1;
    car.ahead[0] = pose;
    car.body.position.set(pose.p.x, roadHeight(this.plan, pose.p), pose.p.y);
    car.body.rotation.y = Math.atan2(-pose.dir.y, pose.dir.x);
  }

  private join(car: Car, focus?: Pt) {
    let best = -1, start = 0;
    for (let i = 0; i < 24; i++) {
      const s = this.rng.next() * car.route.len;
      const pose = along(car.route, s);
      const score = focus ? dist(pose.p, focus) : 1;
      if (score <= best || car.marks.some(m => Math.abs(m.at - s) < 5)) continue;
      if (this.active.some(c => dist(c.ahead[0].p, pose.p) < 9) || this.priority.some(q => dist(q.p, pose.p) < 9)) continue;
      if (this.pedestrians.some(p => nearPerson(pose, p, 1))) continue;
      start = s;
      best = score;
      if (!focus || best > 60) break;
    }
    if (best < 0) return false;
    car.s = start;
    car.wait = car.speed = 0;
    car.stoppedAt = -1;
    this.place(car, along(car.route, start));
    this.active.push(car);
    car.body.visible = true;
    if (!car.body.parent) this.root.add(car.body);
    return true;
  }

  private leave(car: Car) {
    car.body.visible = false;
    this.active.splice(this.active.indexOf(car), 1);
  }

  prepare(hour: number, dt: number, priority: readonly THREE.Object3D[] = [], pedestrians: readonly Pt[] = [], focus?: Pt) {
    this.pedestrians = pedestrians;
    this.priority.length = 0;
    for (const obj of priority) {
      if (!obj.visible) continue;
      const angle = obj.rotation.y;
      this.priority.push({ p: { x: obj.position.x, y: obj.position.z }, dir: { x: Math.cos(angle), y: -Math.sin(angle) } });
    }
    // A simulation-time jump can place a returning driver directly on a scenery car.
    // Withdraw that scenery car and let it rejoin at the next free spot elsewhere.
    for (let i = this.active.length - 1; i >= 0; i--) {
      const car = this.active[i];
      if (this.priority.some(q => overlap(q, car.ahead[0]))) this.leave(car);
    }
    this.changeIn -= dt;
    if (!this.initialized) {
      for (const car of this.cars) if (car.shift(hour)) this.join(car);
      this.initialized = true;
    } else if (dt > 0 && this.changeIn <= 0) {
      // Stagger the change of shift, starting with the least visible streets.
      let retire: Car | undefined;
      for (const c of this.active) {
        if (c.shift(hour)) continue;
        if (!retire || (focus && dist(c.ahead[0].p, focus) > dist(retire.ahead[0].p, focus))) retire = c;
      }
      if (retire) this.leave(retire);
      else this.cars.some(c => !c.body.visible && c.shift(hour) && this.join(c, focus));
      this.changeIn = 0.45;
    }
    this.blocked.clear();
    for (const car of this.active) for (const m of car.marks) {
      const gap = m.at - car.s;
      const forward = gap < 0 ? gap + car.route.len : gap;
      if (forward < 3.3 + car.speed * 0.8 || forward > car.route.len - 3.1) this.blocked.add(m.crossing);
    }
  }

  /** Reserve the next fraction of a second too, so walkers do not step into a bumper. */
  conflicts(p: Pt, radius: number) {
    if (this.priority.some(q => nearPerson(q, p, radius))) return true;
    for (const car of this.active) {
      const pose = car.ahead[0];
      if (dist(p, pose.p) > 5 + radius) continue;
      if (nearPerson(pose, p, radius) || nearPerson(ahead(car, car.speed * 0.25), p, radius)) return true;
    }
    return false;
  }

  update(dt: number, occupied: Set<StreetCrossing>) {
    if (dt <= 0) return;
    this.reserveLanes();
    for (const car of this.active) this.drive(car, dt, occupied);
  }

  /** Measure distance to conflict along each lane, not in a straight line. Reserve
   * all merges in one pass before advancing anyone, breaking ties in fleet order. */
  private reserveLanes() {
    const scan = (car: Car) => {
      if (car.ahead.length > 1) return;
      for (let i = 1; i <= 10; i++) car.ahead.push(ahead(car, i));
    };
    for (const car of this.active) {
      car.clearance = Infinity;
      for (const q of this.priority) {
        if (dist(q.p, car.ahead[0].p) > 15) continue;
        scan(car);
        const i = car.ahead.findIndex(p => overlap(q, p));
        if (i >= 0) car.clearance = Math.min(car.clearance, i - 1);
      }
    }
    for (let i = 0; i < this.active.length; i++) {
      const a = this.active[i];
      for (let j = i + 1; j < this.active.length; j++) {
        const b = this.active[j];
        if (dist(a.ahead[0].p, b.ahead[0].p) > 22) continue;
        scan(a);
        scan(b);
        let first = Infinity, second = Infinity;
        for (let u = 0; u < a.ahead.length; u++) {
          for (let v = 0; v < b.ahead.length; v++) {
            if (!overlap(a.ahead[u], b.ahead[v])) continue;
            first = Math.min(first, u);
            second = Math.min(second, v);
          }
        }
        if (first === Infinity) continue;
        const yieldToOther = first > second ? a : b;
        yieldToOther.clearance = Math.min(yieldToOther.clearance, Math.max(first, second) - 1.15);
      }
    }
  }

  private drive(car: Car, dt: number, occupied: Set<StreetCrossing>) {
    const { route, marks } = car;
    const next = marks.find(m => m.at > car.s) ?? marks[0];
    let speed = Math.min(car.cruise, Math.max(0, car.clearance * 1.65));
    if (next) {
      const gap = (next.at - car.s + route.len) % route.len - 3.9;
      if (next.stop && next.at !== car.stoppedAt && gap < 0.12) {
        car.stoppedAt = next.at;
        car.wait = 0.75;
      }
      if ((next.stop && next.at !== car.stoppedAt) || occupied.has(next.crossing))
        speed = Math.min(speed, Math.sqrt(7 * Math.max(0, gap)), Math.max(0, gap) / dt);
    }
    car.wait = Math.max(0, car.wait - dt);
    car.speed = car.wait > 0 ? 0 : Math.min(speed, car.speed + dt * 3.2);
    const step = car.speed * dt;
    const pose = ahead(car, step);
    // Final check against already-advanced neighbours, including tight U turns.
    if (this.active.some(c => c !== car && overlap(c.ahead[0], pose)) || this.priority.some(q => overlap(q, pose)) ||
      this.pedestrians.some(p => nearPerson(pose, p, 0.43))) {
      car.speed = 0;
      car.ahead.length = 1;
      return;
    }
    car.s += step;
    if (car.s >= route.len) {
      car.s %= route.len;
      car.stoppedAt = -1;
    }
    this.place(car, pose);
  }
}
