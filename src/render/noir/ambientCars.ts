import * as THREE from 'three';
import { buildFootpaths } from '../../plan/footpaths';
import { add, closestOnSeg, cross, dist, dot, mul, norm, right, segCross, sub } from '../../plan/geom';
import type { StreetCrossing } from '../../plan/streets';
import type { CityPlan, Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import { along, pointAt, roadHeight, RoadRouter, type Route } from '../routes';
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
  /** Seconds since it last got anywhere, and where on the route that was. */
  held: number;
  from: number;
  /** It turns round just where a car is parked now: no service until that has gone. */
  barred: boolean;
  ahead: Pose[];
  clearance: number;
}

// Chrome bumpers extend to 1.82 m, wheels to 0.78 m. Pad the oriented footprints
// for braking, mirror clearance and the movement between successive samples.
const LENGTH = 1.98, WIDTH = 1.07;
// Squeezing past a car that stands still takes less room.
const TIGHT = 0.95, PASS = 1.95;
// Two drivers who have been eye to eye for a while breathe in and edge past.
const PATIENCE = 3, EDGE = 0.85;
/** A car that has got nowhere for this long is in a knot that won't undo itself. */
const JAMMED = 25;
/** Metres of lane a driver keeps an eye on: across a junction and out the other side. */
const LOOK = 16;
/** How far ahead and behind a car looks to steer (as RoadRouter's drives). */
const STEER = 1.4;

/** A booked ride or a police car. They keep their own clocks and stop for nobody. */
interface Priority extends Pose {
  still: number;
  /** Standing at the kerb of an ordinary street: the opposite lane's distance from it, and how far
   * the traffic there has to keep over. Null in a junction or on the boulevard, where nobody passes. */
  kerbside: { lane: number; over: number } | null;
  /** 0 to 1, as other drivers pull out to pass. */
  room: number;
  seen: boolean;
}

function overlap(a: Pose, b: Pose, width = WIDTH) {
  const x = b.p.x - a.p.x, y = b.p.y - a.p.y;
  if (x * x + y * y > 21) return false;
  const u = a.dir, v = b.dir;
  const c = Math.abs(dot(u, v)), s = Math.abs(u.x * v.y - u.y * v.x);
  const long = LENGTH * (1 + c) + width * s;
  const wide = width * (1 + c) + LENGTH * s;
  return Math.abs(x * u.x + y * u.y) < long && Math.abs(x * v.x + y * v.y) < long &&
    Math.abs(x * u.y - y * u.x) < wide && Math.abs(x * v.y - y * v.x) < wide;
}

const meet = (a: Car, b: Car) => a.held > PATIENCE && b.held > PATIENCE ? EDGE : WIDTH;
const blocks = (q: Priority, pose: Pose) => overlap(q, pose, q.room > 0 ? TIGHT : WIDTH);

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
  const hall = mark('cityhall'), press = mark('herald'), pier = mark('sorrel'), police = mark('precinct'), hotel = mark('hotel');
  const school: Pt = { x: -70, y: -118 }, eastEnd: Pt = { x: 138, y: -50 }, marsh: Pt = { x: -118, y: 14 }, point: Pt = { x: 142, y: 40 };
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
    [hotel, eastEnd, h => h >= 7 || h < 1], [marsh, hotel, h => h >= 6 && h < 21], [point, school, h => h >= 6 && h < 20], [eastEnd, point, h => h >= 8 && h < 23],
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

/** These are scenery vehicles only. Bookings and dispatches keep their own clocks. */
export class AmbientCars {
  private readonly rng = new Rng(55291);
  private readonly cars: Car[] = [];
  private readonly active: Car[] = [];
  private readonly priority: Priority[] = [];
  private readonly known = new Map<THREE.Object3D, Priority>();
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
      this.cars.push({ body, route, shift, s: 0, speed: 0, cruise: rng.range(4.8, 7.2), marks: marksOn(route, plan), wait: 0, stoppedAt: -1, held: 0, from: 0, barred: false, ahead: [], clearance: Infinity });
    }
  }

  get count() { return this.active.length; }

  /** Whether a car stands in the kerbside lane of an ordinary street, where others can get past. */
  private standing(p: Pt, dir: Pt): Priority['kerbside'] {
    const { edges, nodes, roads } = this.plan;
    for (const { a, b, road, width } of edges) {
      if (roads[road].boulevard) continue;
      const from = nodes[a].p, to = nodes[b].p;
      const { d, t } = closestOnSeg(p, from, to);
      const lane = width * 0.24;
      if (t <= 0 || t >= 1 || Math.abs(d - lane) > 0.4 || Math.abs(cross(norm(sub(to, from)), dir)) > 0.1) continue;
      // A narrow street only fits three abreast if the oncoming traffic keeps to its kerb.
      const over = Math.max(0, Math.min(PASS + 2.16 - 2 * lane, width / 2 - lane - 0.98));
      return { lane: 2 * lane, over };
    }
    return null;
  }

  /** Round the cars standing at the kerb: out towards the middle of the street and back in. */
  private aside(p: Pt): Pt {
    for (const { p: at, dir, kerbside, room } of this.priority) {
      if (!kerbside || room <= 0) continue;
      const { lane, over } = kerbside;
      const v = sub(p, at), x = Math.abs(dot(v, dir)), left = -dot(v, right(dir));
      if (x > 13 || left < -1.5 || left > lane + 1.5) continue;
      // Eases off beyond either lane, for anyone crossing at the corner. The oncoming traffic
      // makes room first, before the car that's passing swings out.
      const far = Math.max(0, Math.min(1, left / lane));
      const out = left < 0 ? PASS * (1 + left / 1.5) : left > lane ? over * (1 - (left - lane) / 1.5) : PASS + (over - PASS) * far;
      p = add(p, mul(right(dir), -out * room * (1 - THREE.MathUtils.smoothstep(x, 4 + 3 * far, 10 + 3 * far))));
    }
    return p;
  }

  /** Whether a parked car leaves no way through, even once everyone has made room. */
  private bars(car: Car) {
    for (const q of this.priority) {
      if (!q.kerbside) continue;
      const { room } = q;
      q.room = 1;
      let shut = false;
      for (let s = 0; s < car.route.len && !shut; s += 0.5)
        shut = dist(pointAt(car.route, s), q.p) < 6 && overlap(q, this.pose(car, s), TIGHT);
      q.room = room;
      if (shut) return true;
    }
    return false;
  }

  private pose({ route }: Car, s: number): Pose {
    s %= route.len;
    if (!this.priority.some(q => q.room > 0)) return along(route, s);
    const at = (s: number) => this.aside(pointAt(route, s));
    const way = sub(at(s + STEER), at(s - STEER));
    return { p: at(s), dir: Math.hypot(way.x, way.y) > 1e-4 ? norm(way) : along(route, s).dir };
  }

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
      const pose = this.pose(car, s);
      const score = focus ? dist(pose.p, focus) : 1;
      if (score <= best || car.marks.some(m => Math.abs(m.at - s) < 5)) continue;
      if (this.active.some(c => dist(c.ahead[0].p, pose.p) < 9) || this.priority.some(q => dist(q.p, pose.p) < 9)) continue;
      if (this.pedestrians.some(p => nearPerson(pose, p, 1))) continue;
      start = s;
      best = score;
      if (!focus || best > 60) break;
    }
    if (best < 0) return false;
    car.s = car.from = start;
    car.wait = car.speed = car.held = 0;
    car.stoppedAt = -1;
    this.place(car, this.pose(car, start));
    this.active.push(car);
    car.body.visible = true;
    if (!car.body.parent) this.root.add(car.body);
    return true;
  }

  private leave(car: Car) {
    car.body.visible = false;
    this.active.splice(this.active.indexOf(car), 1);
  }

  /** Empties the streets. The next `prepare` fills them again for its hour. */
  clear() {
    for (const car of this.active) car.body.visible = false;
    this.active.length = 0;
    this.initialized = false;
  }

  prepare(hour: number, dt: number, priority: readonly THREE.Object3D[] = [], pedestrians: readonly Pt[] = [], focus?: Pt) {
    this.pedestrians = pedestrians;
    this.priority.length = 0;
    let parking = false;
    for (const q of this.known.values()) q.seen = false;
    for (const obj of priority) {
      if (!obj.visible) continue;
      const p = { x: obj.position.x, y: obj.position.z };
      let q = this.known.get(obj);
      if (!q || dist(q.p, p) > 0.02) {
        const dir = { x: Math.cos(obj.rotation.y), y: -Math.sin(obj.rotation.y) };
        // One that was already parked when we first see it is passed from the start.
        const kerbside = q ? null : this.standing(p, dir);
        parking ||= !!(kerbside || q?.kerbside);
        q = { p, dir, still: 0, kerbside, room: kerbside ? 1 : 0, seen: true };
        this.known.set(obj, q);
      } else if (q.still < 1.5 && (q.still += dt) >= 1.5 && !q.kerbside) {
        q.kerbside = this.standing(q.p, q.dir);
        parking ||= !!q.kerbside;
      }
      q.seen = true;
      if (q.kerbside) q.room = Math.min(1, q.room + dt / 2.5);
      this.priority.push(q);
    }
    for (const [obj, q] of this.known) if (!q.seen) {
      this.known.delete(obj);
      parking ||= !!q.kerbside;
    }
    if (parking) for (const car of this.cars) car.barred = this.bars(car);
    // A simulation-time jump can place a returning driver directly on a scenery car.
    // Withdraw that scenery car and let it rejoin at the next free spot elsewhere.
    for (let i = this.active.length - 1; i >= 0; i--) {
      const car = this.active[i];
      if (this.priority.some(q => blocks(q, car.ahead[0]))) this.leave(car);
      else if (car.held > JAMMED) {
        this.leave(car);
        if (!car.barred) this.join(car, focus);
      }
    }
    this.changeIn -= dt;
    if (!this.initialized) {
      for (const car of this.cars) if (car.shift(hour) && !car.barred) this.join(car);
      this.initialized = true;
    } else if (dt > 0 && this.changeIn <= 0) {
      // Stagger the change of shift, starting with the least visible streets.
      let retire: Car | undefined;
      for (const c of this.active) {
        if (c.shift(hour) && !c.barred) continue;
        if (!retire || (focus && dist(c.ahead[0].p, focus) > dist(retire.ahead[0].p, focus))) retire = c;
      }
      if (retire) this.leave(retire);
      else this.cars.some(c => !c.body.visible && c.shift(hour) && !c.barred && this.join(c, focus));
      this.changeIn = 0.45;
    }
    this.blocked.clear();
    for (const car of this.active) for (const m of car.marks) {
      const gap = m.at - car.s;
      const forward = gap < 0 ? gap + car.route.len : gap;
      if (forward < 3.3 + car.speed * 0.8 || forward > car.route.len - 3.1) this.blocked.add(m.crossing);
    }
  }

  /** Metres to the next car ahead in the same lane, for somebody driving at `p`. */
  gapAhead(p: Pt, dir: Pt) {
    let gap = Infinity;
    for (const { ahead: [q] } of this.active) {
      const v = sub(q.p, p), x = dot(v, dir);
      if (x > 0 && x < gap && Math.abs(cross(v, dir)) < 1.3) gap = x;
    }
    return gap;
  }

  /** Reserve the next fraction of a second too, so walkers do not step into a bumper. */
  conflicts(p: Pt, radius: number) {
    if (this.priority.some(q => nearPerson(q, p, radius))) return true;
    for (const car of this.active) {
      const pose = car.ahead[0];
      if (dist(p, pose.p) > 5 + radius) continue;
      if (nearPerson(pose, p, radius) || nearPerson(this.pose(car, car.s + car.speed * 0.25), p, radius)) return true;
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
      for (let i = 1; i <= LOOK; i++) car.ahead.push(this.pose(car, car.s + i));
    };
    for (const car of this.active) {
      car.clearance = Infinity;
      for (const q of this.priority) {
        if (dist(q.p, car.ahead[0].p) > LOOK + 5) continue;
        scan(car);
        const i = car.ahead.findIndex(p => blocks(q, p));
        if (i >= 0) car.clearance = Math.min(car.clearance, i - 1);
      }
    }
    for (let i = 0; i < this.active.length; i++) {
      const a = this.active[i];
      for (let j = i + 1; j < this.active.length; j++) {
        const b = this.active[j];
        if (dist(a.ahead[0].p, b.ahead[0].p) > 2 * LOOK + 2) continue;
        scan(a);
        scan(b);
        const width = meet(a, b);
        let first = Infinity, second = Infinity;
        // How soon each would run into the other where it stands now.
        let intoB = Infinity, intoA = Infinity;
        for (let u = 0; u < a.ahead.length; u++) {
          for (let v = 0; v < b.ahead.length; v++) {
            if (!overlap(a.ahead[u], b.ahead[v], width)) continue;
            first = Math.min(first, u);
            second = Math.min(second, v);
            if (v === 0) intoB = Math.min(intoB, u);
            if (u === 0) intoA = Math.min(intoA, v);
          }
        }
        if (first === Infinity) continue;
        if (first === 0 && second === 0) {
          // Each stands somewhere on the other's way, as when two cars turn round in one street.
          // If both waited they would wait for ever: each drives on as far as there's room.
          a.clearance = Math.min(a.clearance, intoB - 1.15);
          b.clearance = Math.min(b.clearance, intoA - 1.15);
          continue;
        }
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
    car.held += dt;
    if (Math.abs(car.s - car.from) > 2) {
      car.from = car.s;
      car.held = 0;
    }
    car.wait = Math.max(0, car.wait - dt);
    car.speed = car.wait > 0 ? 0 : Math.min(speed, car.speed + dt * 3.2);
    const step = car.speed * dt;
    const pose = this.pose(car, car.s + step);
    // Nose to nose with someone who can't get past either, a driver edges round them.
    const nerve = car.held > 2 ? 0.15 : 0.43;
    // Final check against already-advanced neighbours, including tight U turns.
    if (this.active.some(c => c !== car && overlap(c.ahead[0], pose, meet(c, car))) || this.priority.some(q => blocks(q, pose)) ||
      this.pedestrians.some(p => nearPerson(pose, p, nerve))) {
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
