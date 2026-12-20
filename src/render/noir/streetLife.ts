import * as THREE from 'three';
import { buildFootpaths, type FootNode } from '../../plan/footpaths';
import { add, closestOnSeg, cross, dist, dot, inPoly, lerp, mul, norm, right, sub } from '../../plan/geom';
import type { StreetCrossing } from '../../plan/streets';
import type { CityPlan, Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import { BASE_Y } from '../layout';
import { AmbientCars } from './ambientCars';
import { DockShift } from './dockShift';
import { demand, pavements, type Pavement, type Stop } from './footTraffic';
import type { Fixture } from './frontages';
import { PedestrianBatch, type PedestrianPose } from './pedestrians';
import type { Extra } from './stage';
import { StationLife, type Handover } from './stationLife';

const { clamp, smoothstep } = THREE.MathUtils;

const ROAD_Y = 0.04, DECK_Y = 0.36;
/** Someone waiting to cross stands this far back from the edge of the kerb, clear of the walking line. */
const KERB_WAIT = 0.25;
/** How far to the right of a crossing's middle people walk: two abreast, each way. */
const LANES = [0.3, 0.76];
const RUN = 3;
/** Centre to centre, nose to tail. */
const PERSONAL = 0.64;
/** How far the hips move back onto the seat while the feet stay put (as the rig's sitting pose). */
const SEAT = 0.54;
/** The newsstands' shutters (as their lamps). */
const papersOut = (hour: number) => hour >= 5 && hour < 23.5;

interface Walker {
  id: number;
  from: FootNode;
  to: FootNode;
  s: number;
  length: number;
  dir: Pt;
  district: string;
  p: Pt;
  yaw: number;
  scale: number;
  /** Natural walking speed, and the speed right now. */
  speed: number;
  pace: number;
  stride: number;
  /** Grows in and shrinks away at the edge of sight, when the streets fill and empty. */
  fade: number;
  leaving: boolean;
  /** Seconds stood behind someone, and then left to squeeze past. */
  stuck: number;
  squeeze: number;
  /** Seconds stood on the roadway behind a car. */
  held: number;
  crossing?: StreetCrossing;
  /** On a crossing: metres of sidewalk at either end, and the offset from its middle. */
  kerb: number;
  lane: number;
  /** A bench or a newsstand along this pavement, and seconds into the visit (negative on the way). */
  stop?: Stop;
  visit: number;
  read: number;
  /** Seconds before the next visit. */
  errand: number;
}

/** The scenery in Rustport's streets: people on the sidewalks and crossings, other people's cars,
 * and the porters on the quay. A separate seed and seconds clock keep all of it from changing
 * booking and dispatch times. */
export class StreetLife {
  private readonly rng = new Rng(3101932);
  private readonly paths: ReturnType<typeof pavements>;
  private readonly walkers: Walker[] = [];
  private readonly people: PedestrianBatch;
  private readonly cars: AmbientCars;
  private readonly docks?: DockShift;
  /** Union Station, and the people who belong to the big buildings. */
  private readonly station?: StationLife;
  /** Everyone on the pavements, for the station's own crowd to mind. */
  private readonly strollers: Pt[] = [];
  private readonly crossings: StreetCrossing[];
  /** Crossings with someone on the roadway, for the drivers. */
  private readonly occupied = new Set<StreetCrossing>();
  /** Crossings a booked ride or the police is about to run over: they don't stop for anyone. */
  private readonly danger = new Set<StreetCrossing>();
  private readonly urgent: { p: Pt; dir: Pt; speed: number }[] = [];
  private readonly lastSeen = new WeakMap<THREE.Object3D, Pt>();
  /** Everyone a car could hit. The drivers hold on to this list, so it's refilled in place. */
  private readonly afoot: Pt[] = [];
  /** The player's guests, walking to a venue's door. */
  private readonly guests: Pt[] = [];
  /** People over (or short of) the number each district has at this hour. */
  private readonly surplus = new Map<string, number>();
  /** Which district each bridge sidewalk leads to, from the corner where it starts. */
  private readonly across = new Map<FootNode, string>();
  private hour = 12;
  private nextId = 0;
  private changeIn = 0;

  constructor(root: THREE.Group, private readonly plan: CityPlan, fixtures: Fixture[] = [], cast: readonly Extra[] = []) {
    this.paths = pavements(plan, fixtures);
    this.crossings = buildFootpaths(plan).crossings;
    const { byDistrict, deck, next } = this.paths;
    for (const start of deck.keys()) {
      if (start.block < 0) continue;
      let end = deck.get(start);
      while (end && end.block < 0) end = deck.get(end);
      const there = end && next.get(end);
      if (there) this.across.set(start, there.district);
    }
    let most = 0;
    for (const d of byDistrict.keys()) most += Math.max(...Array.from({ length: 24 }, (_, h) => demand(d, h)));
    if (cast.length) this.station = new StationLife(root, plan, cast, p => this.beside(p).q.p);
    this.people = new PedestrianBatch(root, most + 8 + (this.station?.most ?? 0));
    this.cars = new AmbientCars(root, plan);
    const quay = plan.landmarks.find(l => l.kind === 'quay');
    if (quay) this.docks = new DockShift(root, quay.at);
    this.populate();
    this.update(0);
  }

  /** How much is going on in the streets right now. */
  get activity() {
    return { people: this.walkers.length, cars: this.cars.count, station: this.station?.count ?? 0 };
  }

  /** Metres to the next car ahead, for somebody driving in the streets (a patrol). */
  gapAhead(p: Pt, dir: Pt) {
    return this.cars.gapAhead(p, dir);
  }

  silence() {
    this.station?.silence();
  }

  update(dt: number, hour = this.hour, priority: readonly THREE.Object3D[] = [], focus?: Pt, guests: readonly { obj: THREE.Object3D }[] = [],
    train?: { doors: readonly THREE.Vector3[]; left: number }) {
    // A loaded game, or a skip ahead: the streets are already as they should be at this hour.
    const skipped = Math.abs(hour - this.hour);
    this.hour = hour;
    if (Math.min(skipped, 24 - skipped) > 1) {
      this.cars.clear();
      this.populate();
    }
    this.guests.length = 0;
    for (const { obj } of guests) this.guests.push({ x: obj.position.x, y: obj.position.z });
    this.lookOut(priority, dt);
    this.cars.prepare(hour, dt, priority, this.afoot, focus);
    this.balance(dt, focus);
    this.visit(dt, hour, train);

    this.occupied.clear();
    this.afoot.length = 0;
    this.afoot.push(...this.guests);
    this.people.begin();
    for (const w of this.walkers) this.people.draw(w.stop && w.visit >= 0 ? this.browse(w, w.stop, dt) : this.walk(w, dt));
    this.station?.draw(this.people, hour);
    this.people.end();
    for (let i = this.walkers.length - 1; i >= 0; i--) if (this.walkers[i].leaving && this.walkers[i].fade <= 0) this.walkers.splice(i, 1);

    this.cars.update(dt, this.occupied);
    this.docks?.update(dt, hour);
  }

  // ------------------------------------------------------------------ the crowd

  /** Fills the streets for this hour at once, some people already reading their paper. */
  private populate() {
    for (const w of this.walkers) if (w.stop) w.stop.busy = false;
    this.walkers.length = 0;
    this.station?.populate(this.hour);
    for (const d of this.paths.byDistrict.keys()) {
      for (let n = demand(d, this.hour); n > 0; n--) {
        const w = this.spawn(d);
        if (!w) break;
        w.fade = 1;
        if (!w.stop) continue;
        w.s = w.stop.distance;
        w.visit = this.rng.range(6, 10);
      }
    }
  }

  private spawn(district: string, focus?: Pt): Walker | null {
    const legs = this.paths.byDistrict.get(district);
    if (!legs?.length) return null;
    const { rng } = this;
    let leg: Pavement | null = null, s = 0, best = -1;
    for (let i = 0; i < 16; i++) {
      const l = rng.weighted(legs, l => l.length);
      const at = rng.next() * l.length;
      const p = lerp(l.from.p, l.to.p, at / l.length);
      const far = focus ? dist(p, focus) : 1;
      if (far <= best || this.walkers.some(w => dist(w.p, p) < 1.3)) continue;
      [leg, s, best] = [l, at, far];
      if (!focus || best > 60) break;
    }
    if (!leg) return null;
    const w: Walker = {
      id: this.nextId++, from: leg.from, to: leg.to, s, length: leg.length, dir: pointing(leg.from, leg.to), district,
      p: lerp(leg.from.p, leg.to.p, s / leg.length), yaw: 0, scale: rng.range(0.9, 1.06), speed: rng.range(1.05, 1.6), pace: 0,
      stride: rng.next() * 6, fade: 0.05, leaving: false, stuck: 0, squeeze: 0, held: 0, kerb: 0, lane: 0, visit: -1, read: 0, errand: 0,
    };
    this.seekStop(w, leg);
    w.yaw = yawOf(w.dir);
    this.walkers.push(w);
    return w;
  }

  /** People come and go out of sight, a few at a time, as each district's day goes on. */
  private balance(dt: number, focus?: Pt) {
    const { surplus, walkers } = this;
    let over = 0;
    for (const d of this.paths.byDistrict.keys()) {
      const want = demand(d, this.hour);
      surplus.set(d, -want);
      over -= want;
    }
    for (const w of walkers) {
      if (w.leaving) continue;
      surplus.set(w.district, (surplus.get(w.district) ?? 0) + 1);
      over++;
    }
    this.changeIn -= dt;
    if (this.changeIn > 0 || dt <= 0) return;
    this.changeIn = 0.4;
    let [crowded, quiet] = ['', ''];
    for (const [d, n] of surplus) {
      if (!crowded || n > surplus.get(crowded)!) crowded = d;
      if (!quiet || n < surplus.get(quiet)!) quiet = d;
    }
    if (over < 0) this.spawn(quiet, focus);
    else if (over > 0 || surplus.get(crowded)! > 3) {
      let home: Walker | undefined;
      for (const w of walkers) {
        if (w.leaving || w.crossing || w.stop || w.district !== crowded || w.to.block < 0 || w.from.block < 0) continue;
        if (!home || (focus && dist(w.p, focus) > dist(home.p, focus))) home = w;
      }
      if (home) home.leaving = true;
    }
  }

  /** The nearest stretch of pavement to a point. */
  private beside(p: Pt) {
    let best: { leg: Pavement; q: ReturnType<typeof closestOnSeg> } | null = null;
    for (const leg of this.paths.next.values()) {
      const q = closestOnSeg(p, leg.from.p, leg.to.p);
      if (!best || q.d < best.q.d) best = { leg, q };
    }
    return best!;
  }

  /** People turn in at the station, and others come out of it into the street. */
  private visit(dt: number, hour: number, train?: { doors: readonly THREE.Vector3[]; left: number }) {
    const { station, walkers } = this;
    if (!station) return;
    this.strollers.length = 0;
    for (const w of walkers) this.strollers.push(w.p);
    station.update(dt, hour, train?.doors ?? [], train?.left ?? 0, this.strollers);
    for (const h of station.leaving) this.join(h);
    for (let i = walkers.length - 1; i >= 0 && station.wants(); i--) {
      const w = walkers[i];
      if (w.leaving || w.crossing || w.stop || w.fade < 1) continue;
      const gate = station.gates.findIndex(g => dist(g, w.p) < 0.2);
      if (gate < 0) continue;
      station.adopt(w, gate);
      walkers.splice(i, 1);
    }
  }

  private join({ id, scale, speed, stride, yaw, p }: Handover) {
    const { leg, q } = this.beside(p);
    this.walkers.push({
      id, from: leg.from, to: leg.to, s: q.t * leg.length, length: leg.length, dir: pointing(leg.from, leg.to), district: leg.district,
      p: q.p, yaw, scale, speed, pace: speed, stride, fade: 1, leaving: false, stuck: 0, squeeze: 0, held: 0, kerb: 0, lane: 0, visit: -1, read: 0, errand: 30,
    });
  }

  // ------------------------------------------------------------------ on foot

  private enter(w: Walker, to: FootNode, crossing?: StreetCrossing, lane = 0) {
    w.from = w.to;
    w.to = to;
    w.length = dist(w.from.p, to.p);
    w.dir = pointing(w.from, to);
    w.s = 0;
    w.crossing = crossing;
    w.lane = lane;
    if (crossing) w.kerb = Math.max(0.5, (w.length - this.plan.edges[crossing.edge].width) / 2);
  }

  /** Picks out a free bench or newsstand along the pavement. The evening market draws the most. */
  private seekStop(w: Walker, leg: Pavement) {
    if (w.errand > 0) return;
    const keen = leg.from.block === this.paths.market ? 0.6 : 0.3;
    for (const stop of leg.stops) {
      if (stop.busy || stop.distance < w.s + 0.5 || (stop.kind === 'stand' && !papersOut(this.hour)) || !this.rng.chance(keen)) continue;
      stop.busy = true;
      w.stop = stop;
      w.read = stop.kind === 'bench' ? this.rng.range(20, 55) : this.rng.range(6, 15);
      return;
    }
  }

  /** At a corner: round the block, over the road, or onto a bridge, wherever more people are wanted. */
  private turn(w: Walker) {
    const { next, deck } = this.paths;
    const here = w.to;
    const onDeck = here.block < 0;
    const crossed = !!w.crossing;
    const ahead = deck.get(here);
    if (onDeck && ahead) return this.enter(w, ahead);
    const over = (d: string) => this.surplus.get(d) ?? 0;
    const shore = this.across.get(here);
    if (ahead && shore && w.from.block >= 0 && over(shore) < over(w.district) && this.rng.chance(0.5)) return this.enter(w, ahead);
    if (!crossed) {
      for (const { to, crossing } of here.links) {
        const there = next.get(to);
        if (!crossing || !there || !inPoly(to.p, this.plan.view)) continue;
        const keen = there.district === w.district ? 0.35 : over(there.district) < over(w.district) ? 0.6 : 0;
        if (!this.rng.chance(keen)) continue;
        // Two can wait side by side at the kerb. Anyone else walks on round the block.
        const lane = LANES.find(l => !this.walkers.some(o => o.crossing === crossing && o.from === here && o.lane === l && o.s < o.kerb + 1));
        if (lane) return this.enter(w, to, crossing, lane);
      }
    }
    const leg = next.get(here);
    if (!leg) return this.enter(w, w.from);
    this.enter(w, leg.to);
    w.district = leg.district;
    this.seekStop(w, leg);
  }

  /** Where someone is `s` along the way: a crossing is walked on its right-hand side. */
  private spot(w: Walker, s: number): Pt {
    const p = add(w.from.p, mul(w.dir, s));
    return w.lane ? add(p, mul(right(w.dir), w.lane * clamp(Math.min(s, w.length - s) / 0.7, 0, 1))) : p;
  }

  private height(w: Walker) {
    if (w.crossing) {
      const edge = Math.min(w.s, w.length - w.s) - w.kerb;
      return BASE_Y - (BASE_Y - ROAD_Y) * smoothstep(edge, -0.12, 0.16);
    }
    const y = (n: FootNode) => n.block < 0 ? DECK_Y : BASE_Y;
    return y(w.from) + (y(w.to) - y(w.from)) * clamp(w.s / w.length, 0, 1);
  }

  private walk(w: Walker, dt: number): PedestrianPose {
    const { crossing } = w;
    w.errand -= dt;
    w.fade = clamp(w.fade + dt * (w.leaving ? -2 : 2), w.leaving ? 0 : 0.05, 1);
    let want = this.crowd(w, dt);
    /** Walks no further than this for now. */
    let end = w.stop ? w.stop.distance : Infinity;
    const wait = crossing ? w.kerb - KERB_WAIT : 0;
    let held = false, run = false;
    if (crossing) {
      if (w.s <= wait) {
        if (!this.clear(w, crossing)) end = wait;
      } else if (w.s < w.length - w.kerb) {
        run = this.hunted(w.p);
        const to = this.spot(w, w.s + Math.max(0.05, want * dt));
        if (run) want = RUN;
        else if (this.hunted(to) || this.cars.conflicts(to, 0.28)) {
          want = 0;
          held = true;
        }
      }
    }
    w.held = held ? w.held + dt : 0;
    want = Math.min(want, Math.max(0, end - w.s) * 4 + (w.stop ? 0.3 : 0));
    w.pace = want < w.pace ? Math.max(want, w.pace - dt * 6) : Math.min(want, w.pace + dt * (run ? 12 : 3));
    const before = w.s;
    w.s = Math.min(end, w.s + w.pace * dt);
    w.stride += (w.s - before) * 5.3;
    if (w.stop && w.s >= w.stop.distance) {
      w.visit = 0;
    } else if (w.s >= w.length) {
      const rest = w.s - w.length;
      this.turn(w);
      w.s = Math.min(rest, w.length);
    }
    w.p = this.spot(w, w.s);
    if (w.crossing && w.s > w.kerb - KERB_WAIT + 0.01 && w.s < w.length - w.kerb + 0.1) {
      // Someone stuck halfway behind a car waves the others on, so nobody waits in a circle.
      if (w.held < 1.5) this.occupied.add(w.crossing);
      this.afoot.push(w.p);
    }
    this.face(w, w.dir, dt);
    return { id: w.id, x: w.p.x, y: this.height(w), z: w.p.y, yaw: w.yaw, scale: w.scale * Math.max(0.05, w.fade), stride: w.stride, walk: clamp(w.pace / 1.1, 0, 1) };
  }

  /** Falls in behind slower people, and gives way where two streams meet. */
  private crowd(w: Walker, dt: number): number {
    w.squeeze -= dt;
    if (w.squeeze > 0) return w.speed;
    let want = w.speed;
    const { dir } = w;
    const follow = (p: Pt, o?: Walker) => {
      const v = sub(p, w.p);
      if (Math.abs(v.x) > 1.6 || Math.abs(v.y) > 1.6) return;
      const ahead = dot(v, dir);
      if (ahead <= 0 || ahead > 1.6 || Math.abs(cross(v, dir)) > 0.4) return;
      // Face to face, or both at the same corner: whoever came first goes first.
      if (o && dot(v, o.dir) < 0 && Math.abs(cross(v, o.dir)) < 0.4 && w.id < o.id) return;
      want = Math.min(want, Math.max(0, ahead - PERSONAL) * 2.5);
    };
    for (const o of this.walkers) if (o !== w) follow(o.p, o);
    for (const p of this.guests) follow(p);
    if (this.station) for (const p of this.station.afoot) follow(p);
    w.stuck = want < 0.05 ? w.stuck + dt : 0;
    if (w.stuck > 2.5) {
      w.stuck = 0;
      w.squeeze = 1.2;
    }
    return want;
  }

  private face(w: Walker, dir: Pt, dt: number) {
    const turn = yawOf(dir) - w.yaw;
    const short = Math.atan2(Math.sin(turn), Math.cos(turn));
    w.yaw += clamp(short, -dt * 6, dt * 6);
  }

  // ------------------------------------------------------------------ crossing the road

  /** Where the cars that stop for nobody are heading. */
  private lookOut(priority: readonly THREE.Object3D[], dt: number) {
    this.danger.clear();
    this.urgent.length = 0;
    for (const obj of priority) {
      const p = { x: obj.position.x, y: obj.position.z };
      const last = this.lastSeen.get(obj);
      this.lastSeen.set(obj, p);
      if (!last || !obj.visible || dt <= 0) continue;
      const way = sub(p, last), speed = dist(p, last) / dt;
      // Standing at the kerb, or just put somewhere else.
      if (speed < 0.4 || speed > 60) continue;
      const dir = norm(way);
      this.urgent.push({ p, dir, speed });
      for (const c of this.crossings) {
        const v = sub(c.center, p);
        const ahead = dot(v, dir);
        if (ahead > -3.5 && ahead < 5 + speed * 2.5 && Math.abs(cross(v, dir)) < this.plan.edges[c.edge].width / 2 + 1) this.danger.add(c);
      }
    }
  }

  /** Nothing coming, and nothing standing on the crossing. */
  private clear(w: Walker, crossing: StreetCrossing) {
    if (this.cars.blocked.has(crossing) || this.danger.has(crossing)) return false;
    for (let s = w.kerb + 0.6; s < w.length - w.kerb; s += 1.1) if (this.cars.conflicts(this.spot(w, s), 0.5)) return false;
    return true;
  }

  /** In the way of someone who won't stop. Then there's only one thing to do: run for the kerb. */
  private hunted(p: Pt) {
    return this.urgent.some(q => {
      const v = sub(p, q.p), ahead = dot(v, q.dir);
      return ahead > -2.3 && ahead < 2.5 + q.speed * 2 && Math.abs(cross(v, q.dir)) < 1.4;
    });
  }

  // ------------------------------------------------------------------ the evening edition

  /** Steps aside to a bench or a newsstand, reads for a while, and slips back into the stream. */
  private browse(w: Walker, stop: Stop, dt: number): PedestrianPose {
    const bench = stop.kind === 'bench';
    const approach = dist(stop.gate, stop.feet) / 1.05;
    const there = 0.35 + approach;
    const settled = there + (bench ? 1.6 : 0.1);
    const opened = settled + 1.5, done = opened + w.read, folded = done + 1.8;
    const off = folded + (bench ? 1 : 0.55);
    const t = w.visit;
    const free = t < off || t > off + dt || !this.walkers.some(o => o !== w && !(o.stop && o.visit >= 0) && dist(o.p, stop.gate) < 1.2);
    if (free) w.visit += dt;

    const sit = bench ? smoothstep(t, settled - 0.9, settled) - smoothstep(t, folded, off) : 0;
    const way = smoothstep(t, 0.35, there) - smoothstep(t, off, off + approach);
    const walking = (t > 0.35 && t < there) || t > off;
    if (walking && free) w.stride += dt * 1.05 * 5.3;
    const away = mul(stop.front, -1);
    this.face(w, t < there ? sub(stop.feet, stop.gate) : bench || t > folded ? stop.front : away, dt);
    w.p = add(lerp(stop.gate, stop.feet, way), mul(stop.front, -SEAT * sit));
    w.pace = 0;
    // One hand takes the paper, and puts it away again once it's folded.
    const reach = smoothstep(t, settled, settled + 0.6) - smoothstep(t, opened, opened + 0.4) +
      smoothstep(t, done, done + 0.4) - smoothstep(t, done + 1.2, folded);
    const paper = smoothstep(t, settled + 0.5, opened) - smoothstep(t, done + 0.4, done + 1.2);
    if (t >= off + approach) {
      stop.busy = false;
      w.stop = undefined;
      w.visit = -1;
      w.errand = this.rng.range(40, 120);
    }
    return {
      id: w.id, x: w.p.x, y: BASE_Y, z: w.p.y, yaw: w.yaw, scale: w.scale, stride: w.stride,
      walk: walking && free ? 0.8 : 0, sit, reach, paper,
    };
  }
}

const pointing = (a: FootNode, b: FootNode) => norm(sub(b.p, a.p));
/** The rig faces +z. */
const yawOf = (d: Pt) => Math.atan2(d.x, d.y);
