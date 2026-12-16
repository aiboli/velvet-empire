import * as THREE from 'three';
import { sound, type Loop } from '../../audio/engine';
import type { CityPlan, Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import { BASE_Y } from '../layout';
import { Geo } from '../kit/geo';
import { DWELL } from './coastLine';
import { noirMaterials } from './light';
import type { PedestrianBatch, PedestrianPose } from './pedestrians';
import { HOTEL_DOOR } from './rustportHouse';
import type { Extra } from './stage';
import { SURF } from './surface';
import { BRIDGE, PLACES, PLATFORM } from './unionStation';

/**
 * The people of Union Station: they come in off the street, by cab and over the footbridge from the
 * hotel, buy a paper, argue with the board, telephone somebody, and wait on the platform for a
 * train that's late; and when it comes in they pour out of it the other way. The doormen, newsboys
 * and customers who belong to the four big buildings are drawn here too.
 *
 * Everyone walks in the station's own space (x along the line, z towards the town) on a small graph
 * of places that keeps them out of the furniture. Whoever steps over from the street, or back onto
 * it, is the same person there (see StreetLife), so nobody appears or vanishes in the open.
 */

const { clamp, smoothstep, lerp } = THREE.MathUtils;
type P3 = readonly [x: number, y: number, z: number];

const GROUND = 0.03, HIGH = PLATFORM.y + 0.012, LANE = 3.2;
/** How far the hips move back onto a seat while the feet stay put (as the rig's sitting pose). */
const SEAT = 0.54;

/** Travellers about at each hour; the last train leaves at 11:52. */
const HOURS = [0, 1, 3, 5, 7, 9, 12, 15, 17, 19, 22, 24];
const CROWD = [18, 8, 5, 15, 58, 44, 42, 40, 66, 58, 46, 18];
function demand(hour: number) {
  const h = ((hour % 24) + 24) % 24, i = HOURS.findIndex(t => t > h);
  return Math.round(CROWD[i - 1] + ((CROWD[i] - CROWD[i - 1]) * (h - HOURS[i - 1])) / (HOURS[i] - HOURS[i - 1]));
}
/** Nobody else is let in past this many. */
export const STATION_MOST = 90;
/** On the platform, before people find they have time for a coffee. */
const PLATFORM_FULL = 24;

// ------------------------------------------------------------------ where people walk

const PLATFORM_STOPS = [-16.3, -13, -9.4, -6.2, -3.2, 0, 3.2, 6.5, 9.8, 13, 16.2];
const NODES: Record<string, P3> = {
  // The hall: three pairs of doors to the town, two to the trains. Inside, nobody can see them.
  d0: [PLACES.front[0], GROUND, 15.05], d1: [PLACES.front[1], GROUND, 15.05], d2: [PLACES.front[2], GROUND, 15.05],
  hall: [0, 0.35, 10.6], b0: [PLACES.back[0], HIGH, 6.25], b1: [PLACES.back[1], HIGH, 6.25],
  // In front of the doors, from the cabs to the telephones.
  a0: [-5.4, GROUND, 18], a1: [-2.3, GROUND, 17.4], a2: [0, GROUND, 17.4], a3: [2.3, GROUND, 17.4], a4: [4.9, GROUND, 17.9], a5: [9.4, GROUND, 17.9], a6: [12, GROUND, 16.6], a7: [15.2, GROUND, 16.1],
  w0: [-6.95, GROUND, 16.45], w1: [-8.4, GROUND, 15.35], w2: [-11.3, GROUND, 15.2], w3: [-13.6, GROUND, 15.2],
  // Round the clock and between the benches.
  c0: [-7, GROUND, 20.8], c1: [-3.6, GROUND, 20.5], c2: [0.4, GROUND, 20.7], c3: [2.6, GROUND, 20], c4: [6.9, GROUND, 20.9], c5: [9.6, GROUND, 21.5], c6: [12.2, GROUND, 21.2],
  e1: [0.75, GROUND, 22.5], g1: [0.9, 0, 25.48], e2: [9.1, GROUND, 22.5], g2: [9, 0, 25.12], f2: [10.4, GROUND, 24.55],
  // Ways out of sight: the lunch room, the waiting room, two cabs.
  l0: [12.1, GROUND, 14.4], lunch: [12.1, GROUND, 12.5], r0: [-8.8, HIGH, 6.35], waiting: [-8.8, HIGH, 7.9],
  q0: [-9.4, GROUND, 16.1], cab0: [-9.4, GROUND, 17.15], q1: [-13.35, GROUND, 16.1], cab1: [-13.35, GROUND, 17.15],
  // Up over the line and down at the hotel's door.
  s0: [-9.8, HIGH, 5.3], s1: [BRIDGE.foot, HIGH, BRIDGE.south], s2: [-17.7, BRIDGE.y, BRIDGE.south], s3: [BRIDGE.x, BRIDGE.y, BRIDGE.south - 0.1],
  s4: [BRIDGE.x, BRIDGE.y, BRIDGE.north + 0.1], s5: [-17.7, BRIDGE.y, BRIDGE.north], s6: [BRIDGE.foot, 0, BRIDGE.north],
  ...Object.fromEntries(PLATFORM_STOPS.map((x, i) => [`p${i}`, [x, HIGH, LANE] as P3])),
};
const LINKS = [
  'd0 hall', 'd1 hall', 'd2 hall', 'hall b0', 'hall b1', 'b0 p4', 'b1 p6', 'd0 a1', 'd1 a2', 'd2 a3',
  'a0 a1', 'a1 a2', 'a2 a3', 'a3 a4', 'a4 a5', 'a5 a6', 'a6 a7', 'a6 l0', 'l0 lunch', 'a0 w0', 'w0 w1', 'w1 w2', 'w2 w3', 'w1 q0', 'q0 cab0', 'w3 q1', 'q1 cab1',
  'a0 c0', 'a0 c1', 'a1 c1', 'a2 c2', 'a3 c3', 'a4 c4', 'a5 c5', 'a5 c6', 'c0 c1', 'c1 c2', 'c2 c3', 'c3 c4', 'c4 c5', 'c5 c6', 'c2 e1', 'e1 g1', 'c5 e2', 'c4 e2', 'e2 g2', 'e2 f2', 'g1 g2',
  'r0 waiting', 'p2 r0', 'p2 s0', 's0 s1', 's1 s2', 's2 s3', 's3 s4', 's4 s5', 's5 s6', 's6 h0', 'h0 h1', 'h1 h2', 'h2 h3', 'h3 hotel',
  ...PLATFORM_STOPS.slice(1).map((_, i) => `p${i} p${i + 1}`),
].map(l => l.split(' '));

/** Out of sight, one way or another. */
type Exit = 'hall' | 'lunch' | 'waiting' | 'cab0' | 'cab1' | 'hotel' | 'g1' | 'g2';

// ------------------------------------------------------------------ what they do there

type Kind = 'paper' | 'board' | 'luggage' | 'flowers' | 'chestnuts' | 'phone' | 'clock' | 'seat' | 'chat' | 'wait' | 'bench';
interface Spot {
  kind: Kind;
  /** The nearest place on the graph. */
  node: string;
  p: P3;
  yaw: number;
  sit: boolean;
  busy: boolean;
}

function spots(): Spot[] {
  const list: Spot[] = [], N = Math.PI;
  const add = (kind: Kind, node: string, x: number, z: number, yaw: number, y = GROUND, sit = false) => list.push({ kind, node, p: [x, y, z], yaw, sit, busy: false });
  for (const x of [-5.95, -4.95]) add('paper', 'a0', x, 16.85, N);
  for (const x of [-10.6, -9.6, -8.6]) add('board', x < -10 ? 'w2' : 'w1', x, 14.65 + (x === -9.6 ? 0.1 : 0), N);
  for (const x of [-12.6, -11.5]) add('luggage', 'w2', x, 14.5, N);
  for (const x of [6.5, 7.4]) add('flowers', 'a4', x, 17.15, N);
  for (const x of [14, 14.75]) add('chestnuts', 'c6', x, 21.35, N);
  for (const x of [13.6, 15, 16.4]) add('phone', x < 14 ? 'a6' : 'a7', x, 15.1, N);
  const [cx, cz] = PLACES.clock;
  for (const [x, z, node] of [[3.4, 21, 'c3'], [5.7, 20.9, 'c4'], [4.5, 20.65, 'c3'], [2.75, 21.9, 'c3'], [6.45, 22.1, 'c4']] as const) add('clock', node, x, z, Math.atan2(x - cx, z - cz));
  // Two by two, with things to tell each other.
  for (const [x, z, node] of [[-4.4, 21.5, 'c1'], [11.4, 19.2, 'a5'], [0.2, 19.1, 'a2']] as const) for (const s of [-1, 1]) add('chat', node, x + s * 0.42, z, s > 0 ? -N / 2 : N / 2);
  // The benches: two to each, as `forecourt` in unionStation.ts has them.
  for (const [x, z, yaw, node] of [[-3.6, 24.4, 0, 'g1'], [2, 23.3, -N / 2 + 0.5, 'e1'], [13.8, 23.7, 0, 'f2'], [7.6, 22.8, N / 2 + 0.3, 'e2'], [-8, 22.6, N / 2, 'c0']] as const) for (const s of [-0.33, 0.33]) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    add('seat', node, x + fx * SEAT + fz * s, z + fz * SEAT - fx * s, yaw, 0, true);
  }
  // Along the platform, behind the painted line, and on its benches.
  const lane = (x: number) => `p${PLATFORM_STOPS.reduce((b, v, i) => (Math.abs(v - x) < Math.abs(PLATFORM_STOPS[b] - x) ? i : b), 0)}`;
  for (let x = -15.2; x < 16.5; x += 1.55) add('wait', lane(x), x, 2.52 + 0.14 * Math.sin(x * 5), N + 0.3 * Math.sin(x * 3), HIGH);
  for (const x of [-7.2, 0, 8.2, 12.6]) for (const s of [-0.33, 0.33]) add('bench', lane(x), x + s, 5.15 - SEAT, N, PLATFORM.y, true);
  return list;
}

type Goal = Kind | Exit | 'platform' | 'train';

interface Traveller {
  id: number;
  scale: number;
  speed: number;
  pace: number;
  stride: number;
  yaw: number;
  x: number;
  y: number;
  z: number;
  /** How far they keep to the right of the line they walk. */
  ox: number;
  oz: number;
  dx: number;
  dz: number;
  /** Where they've got to on the way, and what's left of it. */
  at: P3;
  path: P3[];
  /** The place on the graph they're at or heading for. */
  node: string;
  goals: Goal[];
  spot?: Spot;
  /** Seconds left of what they're doing, and spent on it. */
  stay: number;
  spent: number;
  /** Getting up again. */
  up: number;
  exit?: Exit;
  sit: number;
  paper: number;
  reads: boolean;
  reach: number;
  bag: number;
  /** The bag: in the hand, or stood beside them. */
  held: number;
  stuck: number;
  squeeze: number;
  fade: number;
  gone: boolean;
  seed: number;
}

/** Someone stepping over between the street and the station. */
export interface Handover {
  id: number;
  scale: number;
  speed: number;
  stride: number;
  yaw: number;
  /** In the city. */
  p: Pt;
}

const HIDES = [0x7d4b2c, 0x5b3626, 0x8c6a3f, 0x3f4a52, 0x6e2d28, 0x9a7d55].map(c => new THREE.Color(c));

function suitcase() {
  const g = new Geo({ color: true, surface: true });
  g.surf(SURF.plain).box(-0.075, -0.2, -0.26, 0.075, 0.14, 0.26, 0xffffff, true);
  for (const z of [-0.15, 0.15]) g.box(-0.082, -0.205, z - 0.02, 0.082, 0.147, z + 0.02, 0x8a7a68, true);
  for (const z of [-0.07, 0.07]) g.box(-0.012, 0.14, z - 0.012, 0.012, 0.2, z + 0.012, 0x6a5a4c);
  g.box(-0.015, 0.19, -0.085, 0.015, 0.215, 0.085, 0x6a5a4c, true);
  return g.build();
}

export class StationLife {
  /** Everyone on foot out in the open, in the city: the people in the street mind them. */
  readonly afoot: Pt[] = [];
  /** Off to the street this frame. */
  readonly leaving: Handover[] = [];
  /** The two spots where the forecourt meets the pavement, in the city. */
  readonly gates: Pt[];
  private readonly rng = new Rng(1152);
  private readonly nodes: Record<string, P3>;
  private readonly near = new Map<string, string[]>();
  private readonly ways = new Map<string, Map<string, string>>();
  private readonly spots = spots();
  private readonly people: Traveller[] = [];
  private readonly toCity: THREE.Matrix4;
  private readonly fromCity: THREE.Matrix4;
  private readonly turn: number;
  private readonly bags: THREE.InstancedMesh;
  private time = 0;
  private nextId = 1_000_003;
  private change = 0;
  /** Someone from the street would be welcome. */
  private calls = 0;
  private doors: P3[] = [];
  private alight: number[] = [];
  private left = 0;
  private readonly middle: THREE.Vector3;
  /** Voices, footsteps and a stationmaster under one big roof. */
  private hum: Loop | null = null;

  /** `pavement` finds the nearest spot that people in the street walk over. */
  constructor(root: THREE.Group, plan: CityPlan, private readonly cast: readonly Extra[], pavement: (p: Pt) => Pt) {
    const frame = (id: string) => {
      const { origin, angle } = plan.landmarks.find(l => l.id === id)!.site!;
      return { m: new THREE.Matrix4().makeRotationY((-angle * Math.PI) / 180).setPosition(origin.x, BASE_Y, origin.y), turn: (-angle * Math.PI) / 180 };
    };
    const { m, turn } = frame('station');
    this.toCity = m;
    this.turn = turn;
    this.fromCity = m.clone().invert();
    // The hotel's forecourt: past the fountain, up the red carpet and in.
    const hotel = this.fromCity.clone().multiply(frame('hotel').m);
    const at = (x: number, y: number, z: number): P3 => {
      _v.set(x, y, z).applyMatrix4(hotel);
      return [_v.x, _v.y, _v.z];
    };
    this.nodes = { ...NODES, h0: at(0.35, 0.03, 8.5), h1: at(0.1, 0.04, 6.4), h2: at(HOTEL_DOOR.x, 0.05, 6.1), h3: at(HOTEL_DOOR.x, 0.05, 2.5), hotel: at(HOTEL_DOOR.x, 0.4, 0.5) };
    for (const [a, b] of LINKS) {
      this.near.set(a, [...(this.near.get(a) ?? []), b]);
      this.near.set(b, [...(this.near.get(b) ?? []), a]);
    }
    this.gates = ['g1', 'g2'].map(id => {
      _v.set(...this.nodes[id] as [number, number, number]).applyMatrix4(m);
      const p = pavement({ x: _v.x, y: _v.z });
      _v.set(p.x, BASE_Y, p.y).applyMatrix4(this.fromCity);
      this.nodes[id] = [_v.x, 0, _v.z];
      return p;
    });
    this.bags = new THREE.InstancedMesh(suitcase(), noirMaterials().solid, STATION_MOST);
    this.bags.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(STATION_MOST * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.bags.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bags.castShadow = true;
    this.bags.frustumCulled = false;
    root.add(this.bags);
    this.middle = new THREE.Vector3(0, 2, 12).applyMatrix4(m);
  }

  /** No more of its noise (the city is no longer on screen). */
  silence() {
    this.hum?.stop(1);
    this.hum = null;
  }

  get count() {
    return this.people.length;
  }

  /** The most people it may ask the crowd's batch to draw. */
  get most() {
    return STATION_MOST + this.cast.length;
  }

  /** The station as it would be at this hour, with nobody having watched it get that way. */
  populate(hour: number) {
    for (const s of this.spots) s.busy = false;
    this.people.length = this.alight.length = this.leaving.length = 0;
    this.doors = [];
    for (let i = 0; i < 300; i++) this.step(0.25, hour, true);
    this.leaving.length = 0;
  }

  // ------------------------------------------------------------------ comings and goings

  /** Whether someone walking past a gate should turn in. */
  wants() {
    return this.calls > 0 && this.people.length < STATION_MOST;
  }

  adopt(w: Handover, gate: number) {
    this.calls--;
    _v.set(w.p.x, BASE_Y, w.p.y).applyMatrix4(this.fromCity);
    const t = this.add(gate ? 'g2' : 'g1', this.errands('street'), [_v.x, 0, _v.z]);
    Object.assign(t, { id: w.id, scale: w.scale, speed: w.speed, pace: w.speed, stride: w.stride, yaw: w.yaw - this.turn, bag: 0, fade: 1 });
  }

  private errands(from: 'street' | 'hall' | 'cab' | 'lunch' | 'hotel' | 'train'): Goal[] {
    const { rng } = this, g: Goal[] = [], maybe = (p: number, k: Kind) => void (rng.chance(p) && g.push(k));
    const out = (bag = true): Exit => rng.weighted<Exit>(['cab0', 'cab1', 'g1', 'g2', 'lunch', 'hotel'], e => (e === 'hotel' ? 1.6 : e[0] === 'g' ? (bag ? 1.6 : 0) : 1));
    if (from === 'train') {
      if (rng.chance(0.14)) return ['hotel'];
      g.push('hall');
      maybe(0.12, 'paper');
      maybe(0.1, 'phone');
      maybe(0.14, 'clock');
      maybe(0.08, 'luggage');
      return [...g.slice(1), out()];
    }
    if (from === 'hotel') return rng.chance(0.75) ? ['platform'] : [rng.pick<Kind>(['paper', 'chestnuts', 'clock']), 'hotel'];
    if (from === 'hall' || from === 'lunch') {
      maybe(0.3, 'clock');
      maybe(0.22, 'seat');
      maybe(0.2, 'phone');
      maybe(0.14, 'chestnuts');
      maybe(0.14, 'flowers');
      if (rng.chance(0.3)) g.push('chat');
      return [...g, rng.chance(0.35) ? 'platform' : out()];
    }
    maybe(0.55, 'board');
    maybe(0.32, 'paper');
    maybe(0.14, 'luggage');
    maybe(0.14, 'chestnuts');
    maybe(0.08, 'flowers');
    maybe(0.1, 'phone');
    maybe(0.12, 'clock');
    maybe(0.16, 'seat');
    maybe(0.16, 'chat');
    return [...g.slice(0, 3), rng.chance(0.8) ? 'platform' : out()];
  }

  private add(node: string, goals: Goal[], at: P3 = this.nodes[node]): Traveller {
    const { rng } = this;
    const t: Traveller = {
      id: this.nextId++, scale: rng.range(0.9, 1.06), speed: rng.range(1.05, 1.65), pace: 0, stride: rng.next() * 6, yaw: 0, x: at[0], y: at[1], z: at[2], ox: 0, oz: 0, dx: 0, dz: 1,
      at, path: [], node, goals, stay: 0, spent: 0, up: 0, sit: 0, paper: 0, reads: rng.chance(0.4), reach: 0, bag: rng.chance(0.5) ? 1 + rng.int(0, 5) : 0, held: 1, stuck: 0, squeeze: 0, fade: 1, gone: false, seed: rng.next() * 20,
    };
    this.people.push(t);
    this.next(t);
    t.yaw = Math.atan2(t.dx, t.dz);
    return t;
  }

  private arrivals(dt: number, hour: number, unseen: boolean) {
    const { rng } = this;
    // Off the train, a few seconds apart at every door.
    for (let i = this.alight.length - 1; i >= 0; i--) {
      this.alight[i] -= dt;
      if (this.alight[i] > 0 || !this.doors.length) continue;
      this.alight.splice(i, 1);
      if (this.people.length >= STATION_MOST) continue;
      const d = rng.pick(this.doors), t = this.add('', this.errands('train'), [d[0], HIGH + 0.1, 0.5]);
      t.path.unshift([d[0], HIGH + 0.05, PLATFORM.edge + 0.15], [d[0], HIGH, LANE]);
    }
    this.change -= dt;
    if (this.change > 0) return;
    this.change = unseen ? 0.5 : 0.8;
    if (this.people.length + this.calls >= demand(hour)) return;
    const from = rng.weighted(['street', 'hall', 'cab', 'lunch', 'hotel'] as const, k => ({ street: 4, hall: 3, cab: 2, lunch: 1.2, hotel: 1.4 })[k]);
    if (from === 'street') {
      if (unseen) this.add(rng.chance(0.5) ? 'g1' : 'g2', this.errands('street')).bag = 0;
      else if (this.calls < 4) this.calls++;
      return;
    }
    const t = this.add(from === 'cab' ? rng.pick(['cab0', 'cab1']) : from, this.errands(from));
    if (from === 'cab') t.fade = 0.1;
  }

  // ------------------------------------------------------------------ finding the way

  /** From every place, the next one on the shortest way to `to`. */
  private way(to: string) {
    let next = this.ways.get(to);
    if (next) return next;
    next = new Map();
    const far = new Map<string, number>([[to, 0]]), open = [to];
    while (open.length) {
      open.sort((a, b) => far.get(b)! - far.get(a)!);
      const n = open.pop()!;
      for (const m of this.near.get(n) ?? []) {
        const d = far.get(n)! + span(this.nodes[n], this.nodes[m]);
        if (d >= (far.get(m) ?? Infinity)) continue;
        if (!far.has(m)) open.push(m);
        far.set(m, d);
        next.set(m, n);
      }
    }
    this.ways.set(to, next);
    return next;
  }

  private route(t: Traveller, to: string) {
    const next = this.way(to);
    let n = t.node;
    // Somewhere along the platform: whichever way along it is shorter.
    if (!n) n = PLATFORM_STOPS.map((x, i) => [`p${i}`, Math.abs(x - t.at[0]) + this.length(`p${i}`, to)] as const).reduce((a, b) => (b[1] < a[1] ? b : a))[0];
    t.path.push(this.nodes[n]);
    for (let i = 0; n !== to && i < 40; i++) {
      n = next.get(n)!;
      if (!n) break;
      t.path.push(this.nodes[n]);
    }
    t.node = to;
  }

  private length(from: string, to: string) {
    const next = this.way(to);
    let d = 0;
    for (let n = from, i = 0; n !== to && i < 40; i++) {
      const m = next.get(n);
      if (!m) return Infinity;
      d += span(this.nodes[n], this.nodes[m]);
      n = m;
    }
    return d;
  }

  /** On to the next thing on their mind. */
  private next(t: Traveller): void {
    t.path.length = 0;
    const goal = t.goals.shift() ?? this.rng.pick<Exit>(['hall', 'lunch', 'cab0', 'cab1']);
    if (goal === 'platform') {
      if (this.spots.reduce((n, s) => n + +(s.busy && (s.kind === 'wait' || s.kind === 'bench')), 0) >= PLATFORM_FULL && this.rng.chance(0.85)) {
        t.goals = [this.rng.pick<Kind>(['seat', 'seat', 'chat', 'clock', 'clock', 'phone', 'paper', 'chestnuts', 'flowers']), 'platform'];
        return this.next(t);
      }
      const seat = this.free('bench', 0.4) ?? this.free('wait') ?? this.free('bench');
      if (seat) return this.take(t, seat);
      return this.leave(t, this.rng.pick<Exit>(['hall', 'waiting']));
    }
    if (goal === 'train') {
      const d = this.doors.length ? this.doors.reduce((a, b) => (Math.abs(b[0] - t.x) + (b[0] * 7 + t.seed) % 1.6 < Math.abs(a[0] - t.x) + (a[0] * 7 + t.seed) % 1.6 ? b : a)) : null;
      if (d) {
        if (t.z > LANE) t.path.push([t.x, HIGH, LANE], [d[0] + Math.sign(t.x - d[0]) * 0.8, HIGH, LANE - 0.4]);
        t.path.push([d[0], HIGH, PLATFORM.edge + 0.7], [d[0], HIGH + 0.05, PLATFORM.edge + 0.1], [d[0], HIGH + 0.15, 0.4]);
        t.exit = 'waiting';
        t.node = '';
        return;
      }
      t.goals.unshift('platform');
      return this.next(t);
    }
    if (goal in this.nodes) return this.leave(t, goal as Exit);
    const spot = this.free(goal as Kind);
    if (spot) this.take(t, spot);
    else this.next(t);
  }

  private leave(t: Traveller, exit: Exit) {
    t.exit = exit;
    this.route(t, exit);
  }

  private free(kind: Kind, keen = 1): Spot | undefined {
    if (keen < 1 && !this.rng.chance(keen)) return undefined;
    const list = this.spots.filter(s => s.kind === kind && !s.busy);
    // Someone's already waiting to be talked to.
    if (kind === 'chat') {
      const all = this.spots.filter(s => s.kind === 'chat'), half = list.find(s => all[all.indexOf(s) ^ 1].busy);
      if (half) return half;
    }
    return list.length ? this.rng.pick(list) : undefined;
  }

  private take(t: Traveller, spot: Spot) {
    spot.busy = true;
    t.spot = spot;
    this.route(t, spot.node);
    t.path.push(spot.p);
    const { rng } = this;
    t.stay = { paper: rng.range(7, 13), board: rng.range(5, 16), luggage: rng.range(6, 12), flowers: rng.range(5, 10), chestnuts: rng.range(5, 10), phone: rng.range(14, 40), clock: rng.range(16, 55), seat: rng.range(25, 80), chat: rng.range(20, 50), wait: Infinity, bench: Infinity }[spot.kind];
    t.spent = 0;
  }

  // ------------------------------------------------------------------ every frame

  update(dt: number, hour: number, doors: readonly THREE.Vector3[], left: number, street: readonly Pt[]) {
    this.time += dt;
    this.leaving.length = 0;
    if (doors.length && !this.doors.length) {
      this.doors = doors.map(d => {
        _v.copy(d).applyMatrix4(this.fromCity);
        return [_v.x, _v.y, _v.z];
      });
      const n = Math.round(6 + demand(hour) * 0.22);
      this.alight = Array.from({ length: n }, () => this.rng.range(0.6, 9));
    } else if (!doors.length && this.doors.length) {
      this.doors = [];
      this.alight.length = 0;
      // One foot on the step and they're away with it; the rest have missed it.
      for (const t of this.people) {
        if (t.node || t.exit !== 'waiting') continue;
        if (t.z < PLATFORM.edge + 0.3) t.gone = true;
        else {
          t.exit = undefined;
          t.at = [t.x, HIGH, t.z];
          t.goals = ['platform'];
          this.next(t);
        }
      }
    }
    this.left = left;
    this.street = street;
    this.step(dt, hour, false);
    const loud = Math.round((0.25 + 0.75 * Math.min(1, this.people.length / 60)) * 20) / 20;
    this.hum ??= sound.loop('city.station', { at: this.middle, vol: loud });
    if (this.hum.vol !== loud) this.hum.setVol(loud, 2);
    this.afoot.length = 0;
    for (const t of this.people) {
      if (t.z < 19 || t.y > 1) continue;
      _v.set(t.x, t.y, t.z).applyMatrix4(this.toCity);
      this.afoot.push({ x: _v.x, y: _v.z });
    }
  }
  private street: readonly Pt[] = [];

  private step(dt: number, hour: number, unseen: boolean) {
    this.arrivals(dt, hour, unseen);
    for (const t of this.people) {
      if (t.path.length) this.walk(t, dt);
      else if (t.spot) this.linger(t, t.spot, dt);
      else this.next(t);
    }
    for (let i = this.people.length - 1; i >= 0; i--) if (this.people[i].gone) this.people.splice(i, 1);
  }

  private walk(t: Traveller, dt: number) {
    const to = t.path[0], vx = to[0] - t.at[0], vz = to[2] - t.at[2], left = Math.hypot(vx, vz);
    const flat = left > 0.01;
    if (flat) [t.dx, t.dz] = [vx / left, vz / left];
    const last = t.path.length === 1 && (t.spot || t.exit?.[0] === 'g');
    let want = this.crowd(t, dt, last ? left : 9);
    if (last && t.spot) want = Math.min(want, left * 2.4 + 0.25);
    t.pace = want < t.pace ? Math.max(want, t.pace - dt * 6) : Math.min(want, t.pace + dt * 3);
    // Slower on the stairs.
    const rise = Math.abs(to[1] - t.at[1]) / Math.max(left, 0.01), go = t.pace * dt * (rise > 0.3 ? 0.62 : 1);
    if (go >= left) {
      t.at = to;
      t.path.shift();
      if (!t.path.length) this.arrive(t);
    } else {
      const k = go / left;
      t.at = [t.at[0] + vx * k, t.at[1] + (to[1] - t.at[1]) * k, t.at[2] + vz * k];
    }
    // Keep to the right, except for the last steps up to something.
    const side = last ? clamp(left / 1.6 - 0.3, 0, 1) * 0.28 : 0.28, e = 1 - Math.exp(-dt * 5);
    t.ox += (-t.dz * side - t.ox) * e;
    t.oz += (t.dx * side - t.oz) * e;
    t.x = t.at[0] + t.ox;
    t.y = t.at[1];
    t.z = t.at[2] + t.oz;
    t.stride += t.pace * dt * 5.3;
    this.face(t, Math.atan2(t.dx, t.dz), dt);
    const e2 = Math.min(1, dt * 3);
    t.sit += -t.sit * e2;
    t.paper += -t.paper * Math.min(1, dt * 5);
    t.reach += -t.reach * e2;
    t.held += (1 - t.held) * Math.min(1, dt * 5);
    // Ducking into a cab, or out of one.
    t.fade = t.exit?.startsWith('cab') && t.path.length < 2 ? clamp(left / 0.85, 0, 1) : Math.min(1, t.fade + dt * 2);
  }

  private arrive(t: Traveller) {
    if (!t.exit) return;
    if (t.exit === 'g1' || t.exit === 'g2') {
      _v.set(t.x, 0, t.z).applyMatrix4(this.toCity);
      if (t.bag === 0) this.leaving.push({ id: t.id, scale: t.scale, speed: t.speed, stride: t.stride, yaw: t.yaw + this.turn, p: { x: _v.x, y: _v.z } });
    }
    t.gone = true;
  }

  private linger(t: Traveller, spot: Spot, dt: number) {
    const { kind } = spot, train = this.doors.length > 0;
    t.spent += dt;
    t.pace = 0;
    const s = t.spent, over = t.up > 0;
    if (!over) {
      if (kind === 'wait' || kind === 'bench') {
        // Let them off first. Then everyone at once.
        const when = 5 + (t.seed % 7);
        if (train && this.left > 9 && DWELL - this.left > when) t.up = 0.001;
        else if (s > 260 && this.rng.chance(dt * 0.02)) {
          t.up = 0.001;
          t.goals = ['hall'];
        }
      } else if (s > t.stay) t.up = 0.001;
    }
    const reads = !over && (kind === 'paper' ? s > 2.6 && s < t.stay - 1.2 : t.reads && (spot.sit || kind === 'wait' || kind === 'clock') && s > 2.5 && s < t.stay - 1.5);
    const asks = !over && (kind === 'paper' || kind === 'flowers' || kind === 'chestnuts' || kind === 'luggage' || kind === 'phone') && s > 0.7 && s < (kind === 'phone' ? t.stay - 0.8 : 2.2);
    const ease = (v: number, to: number, r: number) => v + clamp(to - v, -dt * r, dt * r);
    t.sit = ease(t.sit, spot.sit && !over && s > 0.4 ? 1 : 0, 1.3);
    t.paper = ease(t.paper, reads ? 1 : 0, 1.6);
    t.reach = ease(t.reach, asks ? (kind === 'phone' ? 0.45 : 1) : 0, 2.2);
    t.held = ease(t.held, over ? 1 : 0, 2);
    const glance = reads || spot.sit ? 0 : kind === 'clock' ? 0.8 * Math.sin(this.time * 0.37 + t.seed) : kind === 'wait' ? 0.6 * Math.sin(this.time * 0.22 + t.seed) ** 3 : 0.12 * Math.sin(this.time * 0.6 + t.seed);
    this.face(t, spot.yaw + glance, dt * 0.6);
    const back = SEAT * smoothstep(t.sit, 0, 1);
    t.x = spot.p[0] - Math.sin(spot.yaw) * back;
    t.y = spot.p[1];
    t.z = spot.p[2] - Math.cos(spot.yaw) * back;
    t.ox = t.oz = 0;
    if (!over) return;
    t.up += dt;
    if (t.sit > 0.02 || t.paper > 0.02 || t.up < 0.5) return;
    t.up = 0;
    spot.busy = false;
    t.spot = undefined;
    t.at = spot.p;
    if ((kind === 'wait' || kind === 'bench') && !t.goals.length) {
      if (kind === 'bench') t.node = spot.node;
      t.goals = ['train'];
    }
    this.next(t);
  }

  /** Falls in behind slower people and lets others by, as the crowd in the streets does. */
  private crowd(t: Traveller, dt: number, room: number) {
    t.squeeze -= dt;
    if (t.squeeze > 0) return t.speed;
    let want = t.speed;
    const mind = (x: number, z: number, o?: Traveller) => {
      const vx = x - t.x, vz = z - t.z;
      if (vx > 1.6 || vx < -1.6 || vz > 1.6 || vz < -1.6) return;
      const ahead = vx * t.dx + vz * t.dz;
      if (ahead <= 0 || ahead > 1.6 || ahead > room || Math.abs(vx * t.dz - vz * t.dx) > 0.36) return;
      if (o && vx * o.dx + vz * o.dz < 0 && t.id < o.id) return;
      want = Math.min(want, Math.max(0, ahead - 0.6) * 2.5);
    };
    for (const o of this.people) if (o !== t && Math.abs(o.y - t.y) < 0.8) mind(o.x, o.z, o);
    if (t.z > 19) for (const p of this.street) {
      _v.set(p.x, 0, p.y).applyMatrix4(this.fromCity);
      mind(_v.x, _v.z);
    }
    t.stuck = want < 0.05 ? t.stuck + dt : 0;
    if (t.stuck > 1.6) {
      t.stuck = 0;
      t.squeeze = 1.4;
    }
    return want;
  }

  private face(t: Traveller, yaw: number, dt: number) {
    const d = yaw - t.yaw;
    t.yaw += clamp(Math.atan2(Math.sin(d), Math.cos(d)), -dt * 6, dt * 6);
  }

  // ------------------------------------------------------------------ drawing them

  draw(batch: PedestrianBatch, hour: number) {
    const { bags } = this;
    let n = 0;
    for (const t of this.people) {
      // Nobody can see into the hall, the lunch room or the coaches.
      if (t.y < 2 && ((t.z > 7.4 && t.z < 13.1) || (t.z < 0.8 && t.z > -1))) continue;
      _v.set(t.x, t.y, t.z).applyMatrix4(this.toCity);
      const yaw = t.yaw + this.turn, scale = t.scale * Math.max(0.05, t.fade), walk = clamp(t.pace / 1.1, 0, 1);
      _pose.id = t.id;
      _pose.x = _v.x;
      _pose.y = _v.y;
      _pose.z = _v.z;
      _pose.yaw = yaw;
      _pose.scale = scale;
      _pose.stride = t.stride;
      _pose.walk = walk;
      _pose.sit = smoothstep(t.sit, 0, 1);
      _pose.paper = t.paper;
      _pose.reach = t.reach;
      _pose.carry = _pose.bend = 0;
      batch.draw(_pose);
      if (!t.bag || n >= STATION_MOST) continue;
      const k = t.held, swing = walk * Math.sin(t.stride);
      _m.makeRotationY(yaw).scale(_s.setScalar(scale)).setPosition(_v.x, _v.y, _v.z);
      _m.multiply(_l.makeRotationX(0.12 * swing * k).setPosition(lerp(0.4, 0.27, k), lerp(0.205, 0.55, k), lerp(0.12, 0.08 - 0.1 * swing, k)));
      bags.setMatrixAt(n, _m);
      bags.setColorAt(n++, HIDES[t.bag % HIDES.length]);
    }
    bags.count = n;
    bags.instanceMatrix.needsUpdate = true;
    bags.instanceColor!.needsUpdate = true;

    for (const [i, e] of this.cast.entries()) {
      if (e.hours && !within(hour, e.hours)) continue;
      const t = this.time + i * 7.3;
      Object.assign(_pose, { id: e.coat, x: e.at.x, y: e.at.y, z: e.at.z, yaw: e.yaw, scale: 0.94 + ((i * 0.377) % 0.1), stride: 0, walk: 0, sit: 0, paper: 0, reach: 0, carry: 0, bend: 0 });
      if (e.act === 'sit') {
        _pose.sit = 1;
        if (i % 3 === 0) _pose.paper = 1;
        else _pose.reach = 0.6 * smoothstep(Math.sin(t * 0.5), 0.75, 0.95);
      } else if (e.act === 'read') _pose.paper = 1;
      else if (e.act === 'sell') {
        _pose.reach = smoothstep(Math.sin(t * 0.8), 0.3, 0.8);
        _pose.yaw += 0.3 * Math.sin(t * 0.31);
      } else if (e.act === 'shine') {
        _pose.bend = 0.62;
        _pose.reach = 0.6 + 0.4 * Math.sin(t * 7);
      } else if (e.act === 'carry') _pose.carry = 1;
      else if (e.act === 'look') _pose.yaw += 0.85 * Math.sin(t * 0.4);
      else _pose.yaw += 0.22 * Math.sin(t * 0.27) ** 3;
      batch.draw(_pose);
    }
  }
}

const span = (a: P3, b: P3) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.4, a[2] - b[2]);
const within = (hour: number, [from, to]: readonly [number, number]) => {
  const h = ((hour % 24) + 24) % 24;
  return from < to ? h >= from && h < to : h >= from || h < to;
};
const _v = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _l = new THREE.Matrix4();
const _pose: PedestrianPose = { id: 0, x: 0, y: 0, z: 0, yaw: 0, scale: 1, stride: 0, walk: 0, sit: 0, paper: 0, reach: 0, carry: 0, bend: 0 };
