import * as THREE from 'three';
import { buildFootpaths, type FootNode } from '../../plan/footpaths';
import { dist, dot, inPoly, lerp, segCross, sub } from '../../plan/geom';
import type { StreetCrossing } from '../../plan/streets';
import type { CityPlan, Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import { Geo } from '../kit/geo';
import { BASE_Y } from '../layout';
import { along, pointAt, roadHeight, RoadRouter, type Route } from '../routes';
import { noirMaterials } from './light';
import { makeNoirCar } from './street';

interface Walker {
  from: FootNode;
  link: FootNode['links'][number];
  s: number;
  stride: number;
  scale: number;
  speed: number;
}

interface Car {
  body: THREE.Group;
  route: Route;
  s: number;
  speed: number;
  cruise: number;
  marks: { crossing: StreetCrossing; at: number; stop: boolean }[];
  wait: number;
  stoppedAt: number;
  ahead: Pt[];
  clearance: number;
}

/** Two batches for the entire crowd. Legs pivot at hip height, independently of the coats. */
function crowd(root: THREE.Group, count: number) {
  const batch = (geo: Geo, n: number) => {
    const mesh = new THREE.InstancedMesh(geo.build(), noirMaterials().solid, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    // Instances travel between blocks, well beyond their first frame's bounding sphere.
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  const coat = new Geo({ color: true, surface: true });
  coat.box(-0.16, 0.55, -0.24, 0.15, 1.02, 0.24, 0xc9b9a3);
  coat.box(-0.14, 0.98, -0.25, 0.15, 1.39, 0.25, 0xe0d3b8);
  coat.box(-0.16, 0.99, -0.25, 0.16, 1.04, 0.25, 0x41382f);
  coat.box(-0.1, 1.38, -0.12, 0.14, 1.67, 0.12, 0xf7d7b6);
  coat.prism(0, 0, 1.62, 1.67, 0.24, 8, 0x53493c);
  coat.prism(0, 0, 1.67, 1.8, 0.15, 8, 0x75685d);
  const leg = new Geo({ color: true, surface: true });
  leg.box(-0.08, -0.65, -0.078, 0.07, 0, 0.078, 0x393738);
  leg.box(-0.08, -0.69, -0.083, 0.18, -0.58, 0.083, 0x241d1b);
  return { bodies: batch(coat, count), legs: batch(leg, count * 2) };
}

/** Use geometric intersections, not proximity to the junction: this works on skew approaches
 * and when a car leaves a junction by a different road from the one it entered by. */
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

/** A separate seed and seconds clock keep scenery from changing booking and dispatch times. */
export class StreetLife {
  private readonly rng = new Rng(3101932);
  private readonly walkers: Walker[] = [];
  private readonly cars: Car[] = [];
  private readonly people: ReturnType<typeof crowd>;
  private readonly occupied = new Set<StreetCrossing>();
  private readonly blocked = new Set<StreetCrossing>();
  private readonly pose = new THREE.Matrix4();
  private readonly leg = new THREE.Matrix4();
  private readonly pivot = new THREE.Matrix4();

  constructor(root: THREE.Group, private readonly plan: CityPlan) {
    const { nodes } = buildFootpaths(plan);
    const starts = nodes.filter(n => n.links.length > 1 && inPoly(n.p, plan.zone));
    const rng = this.rng;
    for (let i = 0; i < 70 && starts.length; i++) {
      const from = rng.pick(starts);
      const link = rng.pick(from.links.filter(l => !l.crossing));
      if (!link) continue;
      this.walkers.push({ from, link, s: rng.next() * dist(from.p, link.to.p), stride: rng.next() * 6, scale: rng.range(0.85, 1.06), speed: rng.range(1.03, 1.65) });
    }
    this.people = crowd(root, this.walkers.length);
    this.walkers.forEach((_, i) => this.people.bodies.setColorAt(i, new THREE.Color(rng.pick([0x987559, 0x646d73, 0x9e5144, 0x516056, 0x514756, 0xcdad80]))));

    // Closed circuits between curbside stops. Every turn, including the join at the loop
    // boundary, is driven by the same router as player rides and precinct dispatches.
    const router = new RoadRouter(plan);
    const points = [...plan.landmarks.filter(l => l.kind !== 'quay').map(l => l.at), ...plan.lots.map(l => l.walk), plan.start];
    const stops = points.map(p => router.roadside(p)).filter(s => s !== null);
    for (let i = 0; i < stops.length; i++) {
      const a = stops[i], b = stops[(i + 4) % stops.length];
      const out = router.driveBetween(a, b), back = router.driveBetween(b, a);
      if (!out || !back || out.len < 20 || back.len < 20) continue;
      const route = { pts: [...out.pts, ...back.pts.slice(1)], cum: [...out.cum, ...back.cum.slice(1).map(s => s + out.len)], len: out.len + back.len };
      const taxi = i % 3 === 0;
      const body = makeNoirCar(taxi ? 0xc99335 : rng.pick([0x334645, 0x784338, 0x45546a, 0xa99e85]));
      if (taxi) {
        const light = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.19, 0.62), new THREE.MeshStandardMaterial({ color: 0xf3ce81, emissive: 0xa37d36 }));
        light.position.set(-0.12, 1.46, 0);
        body.add(light);
      }
      root.add(body);
      this.cars.push({ body, route, s: rng.next() * route.len, speed: 0, cruise: rng.range(4.8, 7.2), marks: marksOn(route, plan), wait: 0, stoppedAt: -1, ahead: [], clearance: Infinity });
    }
    this.update(0);
  }

  update(dt: number) {
    this.blocked.clear();
    this.occupied.clear();
    for (const car of this.cars) for (const m of car.marks) {
      const gap = m.at - car.s;
      if (gap > -2.9 && gap < 3.2 + car.speed * 0.65) this.blocked.add(m.crossing);
    }
    this.walkers.forEach((w, i) => {
      const { from, link } = w;
      const to = link.to;
      const length = dist(from.p, to.p);
      const waiting = link.crossing && w.s === 0 && this.blocked.has(link.crossing);
      if (!waiting) {
        w.s += dt * w.speed;
        w.stride += dt * w.speed * 5.3;
        if (link.crossing) this.occupied.add(link.crossing);
      }
      const p = lerp(from.p, to.p, Math.min(1, w.s / length));
      const curb = link.crossing ? Math.min(1, Math.min(w.s, length - w.s) / 1.2) : 0;
      const y = link.bridge ? 0.36 : BASE_Y - Math.max(0, curb) * (BASE_Y - 0.04);
      this.pose.makeRotationY(Math.atan2(from.p.y - to.p.y, to.p.x - from.p.x));
      this.pose.scale(this.scale.setScalar(w.scale)).setPosition(p.x, y, p.y);
      this.people.bodies.setMatrixAt(i, this.pose);
      for (const side of [-1, 1]) {
        this.pivot.makeRotationZ(waiting ? 0 : Math.sin(w.stride) * 0.42 * side).setPosition(0, 0.69, 0.11 * side);
        this.people.legs.setMatrixAt(i * 2 + (side + 1) / 2, this.leg.multiplyMatrices(this.pose, this.pivot));
      }
      if (w.s >= length) {
        const options = to.links.filter(l => l.to !== from);
        w.from = to;
        w.link = this.rng.pick(options.length ? options : to.links);
        w.s = 0;
      }
    });
    this.people.bodies.instanceMatrix.needsUpdate = true;
    this.people.legs.instanceMatrix.needsUpdate = true;
    this.reserveLanes();
    for (const car of this.cars) this.drive(car, dt);
  }

  private readonly scale = new THREE.Vector3();

  /** Compare short stretches of the actual lanes, including curved turns and merges.
   * The closest car has priority, with stable array order for a tie. Decide every pair
   * before advancing any car so this also handles queues across a loop boundary. */
  private reserveLanes() {
    for (const car of this.cars) {
      car.clearance = Infinity;
      car.ahead.length = 0;
      car.ahead.push(pointAt(car.route, car.s));
    }
    const scan = (car: Car) => {
      if (car.ahead.length > 1) return;
      for (let i = 1; i <= 10; i++) car.ahead.push(pointAt(car.route, (car.s + i) % car.route.len));
    };
    for (let i = 0; i < this.cars.length; i++) {
      const a = this.cars[i];
      for (let j = i + 1; j < this.cars.length; j++) {
        const b = this.cars[j];
        if (dist(a.ahead[0], b.ahead[0]) > 19) continue;
        scan(a);
        scan(b);
        let first = Infinity, second = Infinity;
        for (let u = 0; u < a.ahead.length; u++) {
          for (let v = 0; v < b.ahead.length; v++) {
            if (dist(a.ahead[u], b.ahead[v]) > 2.3) continue;
            first = Math.min(first, u);
            second = Math.min(second, v);
          }
        }
        if (first === Infinity) continue;
        const yieldToOther = first > second ? a : b;
        yieldToOther.clearance = Math.min(yieldToOther.clearance, Math.max(first, second) - 2.35);
      }
    }
  }

  private drive(car: Car, dt: number) {
    const { route, marks } = car;
    const next = marks.find(m => m.at > car.s);
    let speed = car.cruise;
    if (next) {
      const gap = next.at - car.s - 3.9;
      if (next.stop && next.at !== car.stoppedAt && gap < 0.12) {
        car.stoppedAt = next.at;
        car.wait = 0.75;
      }
      if ((next.stop && next.at !== car.stoppedAt) || this.occupied.has(next.crossing))
        speed = Math.min(speed, Math.sqrt(7 * Math.max(0, gap)));
    }
    speed = Math.min(speed, Math.max(0, car.clearance * 1.8));
    car.wait = Math.max(0, car.wait - dt);
    car.speed = car.wait > 0 ? 0 : Math.min(speed, car.speed + dt * 3.2);
    car.s += dt * car.speed;
    if (car.s >= route.len) {
      car.s %= route.len;
      car.stoppedAt = -1;
    }
    const at = along(route, car.s);
    car.body.position.set(at.p.x, roadHeight(this.plan, at.p), at.p.y);
    car.body.rotation.y = Math.atan2(-at.dir.y, at.dir.x);
  }
}
