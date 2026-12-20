import * as THREE from 'three';
import { sound } from '../../audio/engine';
import type { SoundId } from '../../config/sounds';
import { add, dist, dot, mul, norm, right, sub } from '../../plan/geom';
import type { CityPlan, PlanLandmark, Pt } from '../../plan/types';
import type { LiveScene } from '../../sim/scenes';
import { Rng } from '../../sim/rng';
import { BASE_Y } from '../layout';
import type { PedestrianBatch, PedestrianPose } from '../noir/pedestrians';
import { along, roadHeight, type RoadRouter } from '../routes';
import { ground, lanesOf, moves, spot, steer, type Frame, type Lane, type Moves, type Standing } from './frame';
import type { SceneGlow } from './glow';
import { makeProp, type PropId } from './props';
import { makeVehicle, type Ride, type Vehicle } from './vehicles';
import type { Shot } from './viewpoint';

/**
 * One scene being played in the streets: its cars, its people, the things they leave about, and
 * what each of them does. What's in it is laid out in sets.ts; this file only moves it.
 *
 * A set has its own clock in real seconds, so a bust takes as long to watch at 8× as at 1×. It
 * starts with everybody on their way, holds for as long as the scene lasts, and once it's struck
 * people get back in their cars and the cars drive off. A set that was already under way when the
 * city came on screen (a loaded game, a flight in from another city) is simply there.
 */

/** A place in a set: (u, v) in its frame (frame.ts), or a point on the map. */
export type Spot = readonly [u: number, v: number] | Pt;

/** What somebody's doing: the pose they ease into. */
const ACTS = {
  stand: {},
  carry: { carry: 1 },
  /** Hands flat on the roof of a car. */
  hands: { carry: 1, bend: 0.1 },
  sit: { sit: 1 },
  read: { paper: 1 },
  point: { reach: 1 },
  aim: { carry: 0.62 },
  stoop: { bend: 0.75 },
  sweep: { carry: 0.35, bend: 0.12 },
} satisfies Record<string, Partial<Pick<PedestrianPose, 'sit' | 'paper' | 'reach' | 'carry' | 'bend'>>>;
type Act = keyof typeof ACTS;

export interface Step {
  at: Spot;
  /** What they look at once there. Left out, they keep facing the way they came. */
  face?: Spot;
  act?: Act;
  /** Seconds there before the next step. */
  stay?: number;
  /** Walking speed, m/s. */
  pace?: number;
  /** Has the prop in hand, on the way here and while here (with `prop`, unless said otherwise). */
  holds?: boolean;
  /** Out of sight here: indoors, or in a car. */
  inside?: boolean;
}

export interface PersonOpts {
  cop?: boolean;
  /** Coat (0 tan, 1 slate, 2 rust, 3 green, 4 plum, 5 cream, 6 charcoal) and skin (0–4). */
  coat?: number;
  skin?: number;
  scale?: number;
  /** When they turn up, in seconds. With `car`, when it has stopped, plus this. */
  enter?: number;
  /** The car they get out of, and back into when it's over. `door`: 1 for its right side, −1 left. */
  car?: number;
  door?: 1 | -1;
  /** Once through the steps, again from this one. */
  loop?: number;
  prop?: PropId;
  /** Where it's held: forwards and up from the feet. */
  hold?: readonly [number, number];
  /** They belong there and don't walk off at the end, only fade. */
  local?: boolean;
  /** Takes photographs. */
  flash?: boolean;
}

interface CarOpts {
  lane?: 'near' | 'far';
  at: readonly [u: number, v: number];
  /** Where its nose points; without, along its lane. */
  face?: Spot;
  /** Seconds in that it comes into sight. `there`: it has been standing here all along. */
  comes?: number | 'there';
  /** Over how many metres it turns out of its lane. */
  swing?: number;
  /** Where it backs out to at the end before it drives off: metres past the door, along its lane (so less than nothing). */
  rest?: number;
  /** The car it drives off behind. */
  behind?: number;
  speed?: number;
  beacons?: boolean;
  /** Its lamps are lit while it stands there (they are unless this says no), and shine on the road. */
  lamps?: boolean;
  beam?: boolean;
  /** At the end, seconds after everybody's in before this one pulls out. */
  goes?: number;
  /** Drives off by itself this many seconds in. */
  off?: number;
}

interface Car extends Moves {
  v: Vehicle;
  start: number;
  speed: number;
  /** The set's clock when it has come to a stop, when it moves off again, and when it has backed out and drives on. */
  stands: number;
  leaves: number;
  pulls: number;
  goes: number;
  behind: number;
  beacons: boolean;
  lamps: boolean;
  beam: boolean;
  phase: number;
  /** Where it stands, or will. */
  at: Pt;
  dir: Pt;
  there: boolean;
  gone: boolean;
}

interface Person {
  o: PersonOpts;
  id: number;
  scale: number;
  enter: number;
  steps: (Step & { p: Pt })[];
  i: number;
  stayed: number;
  p: Pt;
  y: number;
  floor: number;
  yaw: number;
  stride: number;
  walk: number;
  fade: number;
  pose: { sit: number; paper: number; reach: number; carry: number; bend: number };
  out: boolean;
  gone: boolean;
  prop?: THREE.Mesh;
  /** For a photographer: seconds to the next picture. */
  next: number;
}

interface Thing {
  obj: THREE.Object3D;
  /** When it appears, and when somebody picks it up again. */
  from: number;
  until: number;
  size: number;
}

/** What every set works with. */
export interface Backstage {
  plan: CityPlan;
  router: RoadRouter;
  noir: boolean;
  root: THREE.Group;
  glow: SceneGlow;
  civilians: PedestrianBatch;
  police: PedestrianBatch;
  /** The other cars in the streets: your drivers' and other sets'. */
  others: (than: object) => Standing[];
  /** Metres to the next car of the city's own traffic, going this way. */
  gapAhead: (p: Pt, dir: Pt) => number;
}

/** What the stage needs of a scene being played (a set, or a patrol driving round). */
export interface Playing {
  scene: LiveScene;
  readonly done: boolean;
  /** Still on their way in, with a siren or without. */
  readonly arriving: boolean;
  readonly siren: boolean;
  /** How it lights the street: 0 not at all, 0.5 a lit doorway, 1 turning beacons, over 2 a photographer's flash. */
  readonly flare: number;
  readonly flareAt: Pt;
  /** Which way the street runs there. */
  readonly flareWay: Pt;
  /** The cars standing or driving there. */
  readonly vehicles: Standing[];
  /** The first car, for the siren. */
  readonly lead: THREE.Object3D | null;
  strike(): void;
  update(dt: number, time: number, night: number, eye: THREE.Vector3): void;
  /** What traffic and people on foot have to mind. */
  collect(cars: THREE.Object3D[], person: (p: Pt) => void): void;
  clear(): void;
}

/** Braking distance, and the pull away (m/s²). */
const BRAKE = 11, PULL = 5.5;
/** How long the cars wait for everybody to get in, at the end. */
const BOARDING = 7;
/** Headlamps and their light on the road. */
const HEADLAMP = 0xffe2b0;
const LANTERN = 0xffc070, FIRE = 0xff7a28;
const TAU = Math.PI * 2;
/** Turns of a beacon per second. Slow enough to be easy on the eyes. */
export const SPIN = 0.85;

const ease = (x: number, to: number, k: number) => x + (to - x) * Math.min(1, k);
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const yawTo = (d: Pt) => Math.atan2(d.x, d.y);

/** Metres done after `t` seconds of a drive `len` long that ends at a standstill. */
function pullUp(len: number, speed: number, t: number) {
  if (t <= 0) return 0;
  const b = Math.min(BRAKE, len), cruise = (len - b) / speed;
  if (t < cruise) return speed * t;
  const k = Math.min(1, (t - cruise) / ((2 * b) / speed));
  return len - b * (1 - k) ** 2;
}
const pullUpTime = (len: number, speed: number) => (len - Math.min(BRAKE, len)) / speed + (2 * Math.min(BRAKE, len)) / speed;
/** Seconds it takes to back out, at walking pace. */
const backing = (m: Moves) => (m.back ? m.back.len / 5 + 0.7 : 0);
const pullAway = (speed: number, t: number) => (t < speed / PULL ? (PULL * t * t) / 2 : speed * t - (speed * speed) / (2 * PULL));

/** A car's lamps and what they light up: the road ahead, and with the beacons on, everything round it. */
export function shine(glow: SceneGlow, v: Vehicle, o: { time: number; night: number; eye: THREE.Vector3; phase: number; head: number; lit: boolean; show: number }) {
  const { position: p, rotation: r } = v.group, cos = Math.cos(r.y), sin = Math.sin(r.y), { night, show, eye } = o;
  if (o.head > 0) glow.beam(p.x + cos * v.half, p.y + 0.27, p.z - sin * v.half, r.y, 8.5, 4.6, HEADLAMP, 0.34 * o.head * night * show);
  for (const [i, b] of v.beacons.entries()) {
    const [bx, by, bz] = b.at, x = p.x + bx * cos + bz * sin, z = p.z - bx * sin + bz * cos;
    const spin = o.time * SPIN * TAU + o.phase + i * Math.PI;
    // A turning lamp flares as it comes round to you.
    const view = Math.atan2(-(eye.z - z), eye.x - x), flare = Math.max(0, Math.cos(spin - view)) ** 5;
    glow.lamp(x, p.y + by, z, 0.21 * show, b.color, o.lit ? 1.1 + 7 * flare : 0.06, r.y, 1.5);
    if (o.lit) glow.wedge(x, 0.3, z, spin, 7.2, b.color, 1.05 * (0.12 + 0.88 * night) * show);
  }
}

export class SceneSet implements Playing {
  /** Seconds since it began. */
  clock = 0;
  /** The clock when it was over, or null while it's on. */
  private struck: number | null = null;
  /** When everybody was in and the cars could leave. */
  private boarded: number | null = null;
  /** It stays at least this long, however fast the game is running. */
  hold = 6;
  /** There's a siren while its cars come in. */
  siren = false;
  /** The door is quiet (no police tape on it yet) until this moment. */
  tapeFrom = 0;
  /** The car somebody sits smoking in. */
  smoulder = -1;
  /** Lanterns out at the door for the evening: how far each side of it. */
  lanterns = 0;
  /** A fire in a drum, if there's one: where it stands. */
  fire: Spot | null = null;
  /** Where to watch it from: the door and the street in front of it, unless a set says otherwise. */
  readonly shot: Shot;
  flare = 0;
  flareAt: Pt;
  get flareWay() {
    return this.f.t;
  }
  private readonly lit: Pt[] = [];
  private readonly cars: Car[] = [];
  private readonly people: Person[] = [];
  private readonly things: Thing[] = [];
  private readonly noises: { id: SoundId; from: number; p: Pt }[] = [];
  readonly rng: Rng;
  readonly lanes: { near: Lane; far: Lane };
  private readonly landmark: PlanLandmark | undefined;

  constructor(
    public scene: LiveScene,
    private readonly b: Backstage,
    readonly f: Frame,
    /** Already under way: everybody is where they end up. */
    readonly placed: boolean,
  ) {
    let seed = 7;
    for (const c of `${scene.key}:${scene.lot ?? scene.place}`) seed = (seed * 31 + c.charCodeAt(0)) | 0;
    this.rng = new Rng(seed);
    this.lanes = lanesOf(b.router, f);
    this.flareAt = spot(f, 0, f.kerb + 2.4);
    const street = [[-5, 1], [5, 1], [0, 3], [-3, f.road - 1.6], [3, f.road - 1.6]].map(([u, v]) => spot(f, u, f.kerb + v));
    this.shot = { door: f.o, front: f.n, focus: street, cars: [], size: 36 };
    this.landmark = b.plan.landmarks.find((l) => l.id === scene.place);
    if (placed) this.clock = 600;
  }

  // ------------------------------------------------------------------ laying it out

  /** To be watched from `size` metres off, with these in the picture as well as the door. */
  watch(size: number, ...focus: Spot[]) {
    this.shot.size = size;
    if (focus.length) this.shot.focus = focus.map((s) => this.at(s));
  }

  get look() {
    return this.scene.look;
  }

  /** The far kerb. */
  get over() {
    return this.f.kerb + this.f.road;
  }

  /** The middle of each lane, out from the door. */
  get nearLane() {
    return this.lanes.near.v;
  }

  get farLane() {
    return this.lanes.far.v;
  }

  at(s: Spot): Pt {
    return 'x' in s ? s : spot(this.f, s[0], s[1]);
  }

  /** A point in a landmark's own space (as its model's: x along it, z to its front), or null where it has none. */
  site(x: number, z: number): Pt | null {
    const s = this.landmark?.site;
    if (!s) return null;
    const a = (s.angle * Math.PI) / 180, c = Math.cos(a), k = Math.sin(a);
    return { x: s.origin.x + x * c - z * k, y: s.origin.y + x * k + z * c };
  }

  underfoot(s: Spot) {
    return ground(this.b.plan, this.at(s));
  }

  /** Returns its number. */
  car(ride: Ride, o: CarOpts): number {
    const lane = this.lanes[o.lane ?? 'near'];
    const [u, v] = o.at, here = spot(this.f, u, v);
    const face = o.face ? norm(sub(this.at(o.face), here)) : lane.dir;
    const m = moves(this.f, lane, u, v, face, o.swing ?? 9, o.rest), speed = o.speed ?? 14;
    const there = this.placed || o.comes === 'there', start = there ? -60 : typeof o.comes === 'number' ? o.comes : 0;
    const vehicle = makeVehicle(ride, this.b.noir);
    vehicle.group.visible = false;
    this.b.root.add(vehicle.group);
    const last = along(m.arrive, m.arrive.len);
    vehicle.group.position.set(m.arrive.pts[0].x, BASE_Y, m.arrive.pts[0].y);
    this.cars.push({
      ...m, v: vehicle, start, speed, stands: there ? 0 : start + pullUpTime(m.arrive.len, speed), leaves: o.off ?? Infinity, pulls: (o.off ?? Infinity) + backing(m), goes: o.goes ?? 0, behind: o.behind ?? -1,
      beacons: o.beacons ?? false, lamps: o.lamps ?? true, beam: o.beam ?? !!o.beacons, phase: this.rng.next() * TAU, at: last.p, dir: last.dir, there, gone: this.placed && o.off !== undefined,
    });
    if (o.off === undefined) for (const end of [-vehicle.half, vehicle.half]) this.shot.cars.push(add(last.p, mul(last.dir, end)));
    return this.cars.length - 1;
  }

  /** When a car has come to a stop. */
  stands(car: number) {
    return this.cars[car]?.stands ?? 0;
  }

  /** Next to where a car stands: `side` 1 on its right, −1 on its left, `x` metres ahead of its middle. */
  beside(car: number, side: 1 | -1, x = 0.15, out = 1.15): Pt {
    const c = this.cars[car];
    return c ? add(c.at, add(mul(c.dir, x), mul(right(c.dir), side * out))) : this.f.o;
  }

  /**
   * A place at the kerb for a car this long, at the first of these distances from the door that's
   * beside a pavement and has nothing standing in it; or null.
   */
  kerbside(half: number, us: readonly number[], lane: 'near' | 'far' = 'near'): [number, number] | null {
    const l = this.lanes[lane], v = l.v - 0.3 * l.side, pave = lane === 'near' ? this.f.kerb - 0.5 : this.over + 0.5;
    const parked = [...this.b.others(this), ...this.cars.map((c) => ({ p: c.at }))];
    for (const u of us) {
      if ([-half, 0, half].some((d) => this.underfoot([u + d, pave]) !== 'pavement' || this.underfoot([u + d, v]) !== 'road')) continue;
      const p = spot(this.f, u, v);
      if (parked.every((q) => dist(q.p, p) > half + 2.3)) return [u, v];
    }
    return null;
  }

  /** Whether a car standing at (u, v) would be on the road and clear of those parked there. */
  free(u: number, v: number) {
    const p = spot(this.f, u, v);
    return this.underfoot([u, v]) === 'road' && this.b.others(this).every((q) => dist(q.p, p) > 3);
  }

  person(o: PersonOpts, steps: Step[]): number {
    const skin = o.skin ?? this.rng.int(0, 4), coat = o.coat ?? this.rng.pick([0, 1, 3, 4, 5, 6]);
    const car = o.car !== undefined ? this.cars[o.car] : undefined;
    const list = steps.map((s) => ({ ...s, p: this.at(s.at) }));
    const enter = car ? car.stands + (o.enter ?? 0.4) : o.enter ?? 0;
    const p: Person = {
      // The one id in 35 with this coat (id % 7) and this skin (id % 5).
      o, id: (coat * 15 + skin * 21) % 35, scale: (o.scale ?? 1) * this.rng.range(0.97, 1.03), enter, steps: list,
      i: 0, stayed: 0, p: car && !this.placed ? this.beside(o.car!, o.door ?? 1) : list[0].p, y: -1, floor: 0, yaw: 0, stride: this.rng.range(0, 6), walk: 0, fade: 0,
      pose: { sit: 0, paper: 0, reach: 0, carry: 0, bend: 0 }, out: false, gone: false, next: this.rng.range(0.6, 2.5),
    };
    // Already there when the curtain goes up: the last thing they do, or somewhere round their loop.
    if (this.placed || (!car && enter <= 0)) {
      const still = this.placed ? (o.loop !== undefined ? this.rng.int(o.loop, list.length - 1) : list.length - 1) : 0, at = list[still];
      p.i = still;
      p.p = at.p;
      p.fade = at.inside ? 0 : 1;
      p.stayed = this.rng.range(0, Math.min(at.stay ?? 0, 20));
      Object.assign(p.pose, ACTS[at.act ?? 'stand']);
    }
    const look = list[p.i].face;
    p.yaw = look ? yawTo(sub(this.at(look), p.p)) : yawTo(this.f.n);
    if (o.prop) {
      p.prop = makeProp(o.prop, this.b.noir);
      p.prop.visible = false;
      this.b.root.add(p.prop);
    }
    this.people.push(p);
    return this.people.length - 1;
  }

  /** Something standing or lying there, its front turned towards `face`. */
  thing(id: PropId, at: Spot, o: { face?: Spot; yaw?: number; from?: number; until?: number; size?: number } = {}) {
    const obj = makeProp(id, this.b.noir), p = this.at(at);
    obj.position.set(p.x, this.floor(p), p.y);
    obj.rotation.y = o.face ? yawTo(sub(this.at(o.face), p)) : yawTo(this.f.n) + (o.yaw ?? 0);
    obj.scale.setScalar(0.001);
    obj.visible = false;
    this.b.root.add(obj);
    this.things.push({ obj, from: o.from ?? 0, until: o.until ?? Infinity, size: o.size ?? 1 });
  }

  /** A sound, once, `from` seconds in. Nobody hears it who wasn't there. */
  noise(id: SoundId, at: Spot, from = 0) {
    if (!this.placed) this.noises.push({ id, from, p: this.at(at) });
  }

  /** People on the pavements who've stopped to look at the door: up to `n`, from `from` metres away. */
  onlookers(n: number, from = 6.5, enter = 0) {
    const spots: [number, number][] = [];
    for (let u = from; u < 15; u += 0.75) for (const s of [-1, 1]) for (const v of [0.45, 1.1]) spots.push([s * u, v]);
    for (let u = -8; u <= 8; u += 0.8) spots.push([u, this.over + 0.62]);
    const open = spots.filter((p) => this.underfoot(p) === 'pavement');
    const taken: Pt[] = this.people.map((p) => p.steps[p.steps.length - 1].p);
    for (let k = 0; k < n && open.length; ) {
      const [s] = open.splice(this.rng.int(0, open.length - 1), 1), p = this.at([s[0] + this.rng.range(-0.2, 0.2), s[1]]);
      if (taken.some((q) => dist(q, p) < 0.75)) continue;
      k++;
      taken.push(p);
      const u = s[0], away = u + Math.sign(u || 1) * 5, come: Spot = this.underfoot([away, s[1]]) === 'pavement' ? [away, s[1]] : [u, s[1]];
      this.person({ enter: enter + this.rng.range(0, 5) }, [{ at: come, stay: 0 }, { at: p, face: [0, 0], pace: this.rng.range(1.1, 1.7) }]);
    }
  }

  // ------------------------------------------------------------------ playing it

  /** The scene is over: everybody packs up (once it has been on long enough to be seen). */
  strike() {
    this.struck ??= Math.max(this.clock, this.hold);
  }

  private get ending() {
    return this.struck !== null && this.clock >= this.struck;
  }

  get done() {
    return this.ending && this.cars.every((c) => c.gone) && this.people.every((p) => p.gone);
  }

  get arriving() {
    return !this.placed && !this.ending && this.cars.some((c) => !c.there && !c.gone && this.clock < c.stands);
  }

  get lead() {
    return this.cars.find((c) => !c.there)?.v.group ?? null;
  }

  get vehicles() {
    // The ones still on their way in are on their way out of the way too.
    return this.cars.filter((c) => c.v.group.visible).map((c) => {
      const { position: p, rotation: r } = c.v.group;
      return { p: { x: p.x, y: p.z }, dir: { x: Math.cos(r.y), y: -Math.sin(r.y) } };
    });
  }

  private floor(p: Pt) {
    return ground(this.b.plan, p) === 'road' ? roadHeight(this.b.plan, p) : BASE_Y;
  }

  update(dt: number, time: number, night: number, eye: THREE.Vector3) {
    this.clock += dt;
    this.flare = 0;
    if (this.ending && this.boarded === null && (this.clock > this.struck! + BOARDING || this.people.every((p) => p.o.car === undefined || p.gone))) this.depart(this.clock + 0.6);
    if (this.lanterns && !this.ending) this.lightUp(night);
    if (this.fire && !this.ending) this.burn(this.fire, time, night);
    const others = this.b.others(this);
    this.lit.length = 0;
    for (const c of this.cars) this.drive(c, time, night, eye, others);
    // In the middle of the cars with their beacons on, wherever they've got to.
    if (this.lit.length) this.flareAt = mul(this.lit.reduce(add), 1 / this.lit.length);
    for (const t of this.things) {
      const want = !this.ending && this.clock >= t.from && this.clock < t.until ? t.size : 0;
      const k = this.placed && want ? want : ease(t.obj.scale.y, want, dt * 7);
      t.obj.scale.setScalar(Math.max(0.001, k));
      t.obj.visible = this.clock >= t.from && k > 0.01;
    }
    for (const p of this.people) this.act(p, dt, night);
    while (this.noises.length && this.clock >= this.noises[0].from) {
      const { id, p } = this.noises.shift()!;
      sound.play(id, { at: { x: p.x, y: 1, z: p.y } });
    }
  }

  private lightUp(night: number) {
    if (night < 0.05) return;
    for (const s of [-1, 1]) {
      const p = spot(this.f, s * this.lanterns, 0.28);
      this.b.glow.lamp(p.x, 2.15, p.y, 0.24, LANTERN, 3.2 * night);
      this.b.glow.disc(p.x, 0.31, p.y, 3.4, LANTERN, 0.34 * night);
    }
    this.flare = 0.5;
    this.flareAt = spot(this.f, 0, 1.5);
  }

  /** Flames over the rim that never hold still, and the light they throw round the drum. */
  private burn(at: Spot, time: number, night: number) {
    const p = this.at(at), y = this.floor(p), k = 0.3 + 0.7 * night, flicker = 0.82 + 0.18 * Math.sin(time * 9.1) * Math.sin(time * 5.3);
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4, r = i ? 0.12 : 0, up = 0.5 + 0.5 * Math.sin(time * (6 + i * 1.3) + i * 2);
      this.b.glow.lamp(p.x + Math.cos(a) * r, y + 0.9 + (i ? 0.1 : 0.2) * up, p.y + Math.sin(a) * r, (i ? 0.1 : 0.17) * (0.7 + 0.5 * up), i % 2 ? LANTERN : FIRE, 2.4 * k * flicker, time * 2 + a);
    }
    this.b.glow.disc(p.x, y + 0.03, p.y, 3.2, FIRE, 0.42 * night * flicker);
    this.flare = 0.5;
    this.flareAt = p;
  }

  /** Everybody's in. They back out in their own time, and drive off one behind the other. */
  private depart(at: number) {
    this.boarded = at;
    const cars = this.cars.filter((c) => c.leaves === Infinity);
    for (const c of cars) {
      c.leaves = at + c.goes;
      c.pulls = c.leaves + backing(c);
    }
    for (let i = 0; i < cars.length; i++) for (const c of cars) if (c.behind >= 0) c.pulls = Math.max(c.pulls, this.cars[c.behind].pulls + 0.55);
  }

  private drive(c: Car, time: number, night: number, eye: THREE.Vector3, others: readonly Standing[]) {
    const g = c.v.group, t = this.clock;
    if (c.gone || (t < c.start && !c.there)) {
      g.visible = false;
      return;
    }
    let p = c.at, dir = c.dir, show = 1, rolling = false, pitch = 0;
    if (t >= c.leaves) {
      if (t < c.pulls && c.back) {
        // Out backwards, looking over a shoulder.
        const away = t - c.leaves, s = Math.min(c.back.len, 5 * Math.max(0, away - 0.1) * Math.min(1, away / 0.8)), at = steer(c.back, s, others, Math.min(1, s / 4));
        p = at.p;
        dir = mul(at.dir, -1);
      } else {
        const s = pullAway(c.speed, Math.max(0, t - c.pulls));
        if (s >= c.away.len) {
          c.gone = true;
          g.visible = false;
          return;
        }
        ({ p, dir } = steer(c.away, s, others, Math.min(1, s / 4)));
        show = Math.min(1, (c.away.len - s) / 5);
        pitch = t > c.pulls && t - c.pulls < c.speed / PULL ? 0.018 : 0;
      }
      rolling = true;
    } else if (t < c.stands && !c.there) {
      const s = pullUp(c.arrive.len, c.speed, t - c.start);
      ({ p, dir } = steer(c.arrive, s, others, Math.min(1, (c.arrive.len - s) / 4)));
      show = Math.min(1, s / 5 + 0.1);
      rolling = true;
      pitch = c.arrive.len - s < BRAKE ? -0.028 : 0;
    } else if (!c.there && t < c.stands + 1.2) {
      // Rocking back on its springs.
      const k = t - c.stands;
      pitch = -0.028 * Math.exp(-5 * k) * Math.cos(11 * k);
    }
    g.visible = true;
    g.position.set(p.x, roadHeight(this.b.plan, p), p.y);
    g.rotation.y = Math.atan2(-dir.y, dir.x);
    g.rotation.z = ease(g.rotation.z, pitch, 0.25);
    g.scale.setScalar(show);
    // Off duty on the way out; the headlamps stay on as long as the engine runs.
    const lit = c.beacons && (this.struck === null || t < this.struck + 1.5);
    c.v.lamps.visible = c.lamps || rolling;
    shine(this.b.glow, c.v, { time, night, eye, phase: c.phase, head: rolling || c.beam ? 1 : 0, lit, show });
    if (lit) {
      this.flare = Math.max(this.flare, 1);
      this.lit.push(p);
    }
    if (!rolling && c === this.cars[this.smoulder]) {
      // One cigarette between two men, behind the windshield.
      const draw = Math.max(0, Math.sin(time * 0.9 + c.phase)) ** 6, side = right(dir);
      this.b.glow.lamp(p.x + dir.x * 0.42 + side.x * 0.34, g.position.y + 1.12, p.y + dir.y * 0.42 + side.y * 0.34, 0.07, 0xff5a1e, (0.5 + 5 * draw) * (0.3 + 0.7 * night));
    }
  }

  private act(p: Person, dt: number, night: number) {
    if (p.gone) return;
    const hide = () => {
      if (p.prop) p.prop.visible = false;
    };
    if (this.clock < p.enter) {
      // Over before they turned up.
      p.gone = this.ending;
      return hide();
    }
    if (this.ending && !p.out) this.sendOff(p);
    let step = p.steps[p.i], want = 0;
    const away = sub(step.p, p.p), gap = Math.hypot(away.x, away.y), pace = step.pace ?? 1.3;
    if (gap > 0.03) {
      const go = Math.min(gap, pace * dt);
      p.p = add(p.p, mul(norm(away), go));
      p.stride += go * 5.3;
      want = Math.min(1, pace / 1.1);
      p.yaw += turn(p.yaw, yawTo(away)) * Math.min(1, dt * 9);
    } else {
      if (step.face) p.yaw += turn(p.yaw, yawTo(sub(this.at(step.face), p.p))) * Math.min(1, dt * 6);
      p.stayed += dt;
      if (p.out) p.gone = p.fade <= 0.02;
      else if (p.stayed >= (step.stay ?? (p.i < p.steps.length - 1 ? 0 : Infinity))) {
        if (p.i < p.steps.length - 1) p.i++;
        else if (p.o.loop !== undefined) p.i = p.o.loop;
        p.stayed = 0;
        step = p.steps[p.i];
      }
    }
    const there = gap <= 0.03;
    p.walk = ease(p.walk, want, dt * 8);
    // In at the door, or away down the street.
    const seen = !(there && (step.inside || p.out));
    p.fade = Math.max(0, Math.min(1, p.fade + dt * (seen ? 4 : -4)));
    const holding = !!p.prop && step.holds !== false && !p.out;
    const act: { [K in keyof Person['pose']]?: number } = there || holding ? ACTS[step.act ?? 'stand'] : {};
    for (const k of Object.keys(p.pose) as (keyof Person['pose'])[]) p.pose[k] = ease(p.pose[k], act[k] ?? 0, dt * 5);
    if (p.y < 0) p.y = p.floor = this.floor(p.p);
    else if (gap > 0.03) p.floor = this.floor(p.p);
    p.y = ease(p.y, p.floor, dt * 12);
    if (p.fade <= 0.02) return hide();

    // Nobody stands perfectly still.
    const scale = p.scale * p.fade, yaw = p.yaw + (there ? Math.sin(this.clock * 0.7 + p.id) * 0.09 : 0);
    (p.o.cop ? this.b.police : this.b.civilians).draw({ id: p.id, x: p.p.x, y: p.y, z: p.p.y, yaw, scale, stride: p.stride, walk: p.walk, ...p.pose });
    if (p.prop) {
      const [out, up] = p.o.hold ?? [0.5, 1.02];
      p.prop.visible = holding;
      p.prop.position.set(p.p.x + Math.sin(yaw) * out * scale, p.y + up * scale, p.p.y + Math.cos(yaw) * out * scale);
      p.prop.rotation.y = yaw;
      p.prop.scale.setScalar(p.fade);
    }
    if (p.o.flash && there && !p.out) this.photograph(p, dt, night);
  }

  /** A flash pan going off, every few seconds. */
  private photograph(p: Person, dt: number, night: number) {
    const waiting = p.next > 0;
    p.next -= dt;
    if (p.next < -0.16) p.next = this.rng.range(0.9, 4.2);
    if (p.next > 0) return;
    if (waiting) sound.play('city.flash', { at: { x: p.p.x, y: p.y + 1.3, z: p.p.y } });
    const k = Math.max(0, 1 + p.next / 0.16), f = { x: Math.sin(p.yaw), y: Math.cos(p.yaw) }, at = add(p.p, mul(f, 0.5));
    this.b.glow.lamp(at.x, p.y + 1.33, at.y, 0.17, 0xf4f8ff, 7 * k);
    const on = add(p.p, mul(f, 2));
    this.b.glow.disc(on.x, 0.31, on.y, 3.2, 0xdfe8ff, 0.3 * k * (0.2 + 0.8 * night));
    if (this.flare < 2 + k) {
      this.flare = 2 + k;
      this.flareAt = add(p.p, mul(f, 1.2));
    }
  }

  /** It's over: back to the car they came in, or off down the pavement. */
  private sendOff(p: Person) {
    p.out = true;
    p.stayed = 0;
    const car = p.o.car !== undefined ? this.cars[p.o.car] : undefined;
    let to = p.p;
    if (car && !car.gone) to = this.beside(p.o.car!, p.o.door ?? 1);
    else if (!p.o.local) {
      const u = dot(sub(p.p, this.f.o), this.f.t), s = Math.abs(u) < 0.5 ? (this.rng.chance(0.5) ? 1 : -1) : Math.sign(u);
      const walk = add(p.p, mul(this.f.t, s * 4));
      if (ground(this.b.plan, walk) === 'pavement') to = walk;
    }
    p.steps = [{ at: to, p: to, pace: car ? 2.4 : 1.6 }];
    p.i = 0;
  }

  collect(cars: THREE.Object3D[], person: (p: Pt) => void) {
    for (const c of this.cars) if (c.v.group.visible) cars.push(c.v.group);
    for (const p of this.people) if (p.fade > 0.5 && !p.gone && this.clock >= p.enter) person(p.p);
  }

  clear() {
    for (const c of this.cars) c.v.group.removeFromParent();
    for (const t of this.things) t.obj.removeFromParent();
    for (const p of this.people) p.prop?.removeFromParent();
  }
}
