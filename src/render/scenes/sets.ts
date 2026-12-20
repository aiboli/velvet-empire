import { norm, sub } from '../../plan/geom';
import type { SceneKind } from '../../sim/types';
import type { PersonOpts, SceneSet, Spot, Step } from './set';

/**
 * What each street scene looks like: who turns up, in what, where they stand and what they do with
 * themselves. Laid out in the frame of the door (frame.ts): `u` along the street, `v` out from the
 * wall, so `s.f.kerb` is the near kerb and `s.over` the far one.
 *
 * Patrols don't stand anywhere: they're in patrol.ts.
 */

/** Coats with somebody in them. */
const TAN = 0, CALLOWAY = 1, RUBY = 2, GREEN = 3, PLUM = 4, CREAM = 5, CHARCOAL = 6;
/** Sorrel's men come in one size. */
const BIG = 1.13;

const rad = Math.PI / 180;
const TAU = Math.PI * 2;

/** Who the police are walking out: Ruby has her coat, everybody else has one of the others. */
const coatOf = (s: SceneSet) => (s.scene.p.name === 'Ruby' ? RUBY : [TAN, GREEN, PLUM, CREAM][String(s.scene.p.name ?? '').length % 4]);

/** A patrol car of the ring: how far round it stands, seen from the door (0° is straight across the street). */
interface Ringed {
  car: number;
  deg: number;
  lane: 'near' | 'far';
}

/** Round one of your own cars, if it's parked by the door. */
const SQUEEZED: Record<number, number> = { 31: 23, [-31]: -23 };
/**
 * Both ways are open: they come up both lanes by turns, whoever has furthest to go up each lane
 * first. `rest` is where each backs out to at the end, and `goes` when, so that nobody's in
 * anybody's way.
 */
const OPEN = [
  { deg: 0, rest: -8.5, goes: 1.6 }, { deg: -31, rest: -12, goes: 0.8 }, { deg: 31, rest: -14.5, goes: 0.8 },
  { deg: -62, rest: -20, goes: 0 }, { deg: 62, rest: -21, goes: 0 },
];
/** A dead end, on the right: they all come from the left, the one for the far side first, and leave in the same order. */
const BLIND = [
  { deg: 62, rest: -14.7, goes: 3.2 }, { deg: 31, rest: -20.4, goes: 2.4 }, { deg: 0, rest: -16, goes: 1.6 }, { deg: -31, rest: -21.7, goes: 0.8 }, { deg: -62, rest: -27.4, goes: 0 },
];

/**
 * Patrol cars in a half circle round the door, noses in, headlamps on it: as many as the street
 * has room for.
 */
function ring(s: SceneSet): Ringed[] {
  const r = Math.min(s.f.road - 0.37, 7), out: Ringed[] = [];
  const { near, far } = s.lanes, blind = far.round ? 1 : near.round ? -1 : 0;
  const at = (deg: number) => [r * Math.sin(deg * rad), r * Math.cos(deg * rad)] as const;
  for (const slot of blind ? BLIND : OPEN) {
    const turned = slot.deg * (blind || 1), deg = [turned, SQUEEZED[turned] ?? turned].find((d) => s.free(...at(d)));
    if (deg === undefined) continue;
    // Straight across the street is the far lane's, unless nobody can come that way.
    const lane = deg > 0 || (deg === 0 && !far.round) ? 'far' : 'near';
    const ahead = out.filter((c) => blind || (c.lane === lane && Math.abs(c.deg) < Math.abs(deg))).sort((a, b) => (blind ? 0 : Math.abs(b.deg) - Math.abs(a.deg)));
    const behind = blind ? ahead[ahead.length - 1]?.car : ahead[0]?.car;
    out.push({ deg, lane, car: s.car('police', { lane, at: at(deg), face: [0, -0.4], comes: out.length * 0.75, beacons: true, swing: 8.5, rest: slot.rest, goes: slot.goes, behind, speed: 15 }) });
  }
  return out;
}

/** The side of a car in the ring that's turned to the middle of it. */
const inner = (x: Ringed): 1 | -1 => (x.deg < 0 ? -1 : 1);
const outer = (x: Ringed): 1 | -1 => (x.deg < 0 ? 1 : -1);
const onSide = (cars: readonly Ringed[], side: 1 | -1) => cars.filter((c) => Math.sign(c.deg) === side).sort((a, b) => Math.abs(b.deg) - Math.abs(a.deg))[0] ?? cars[0];

/** An officer keeping people back on the pavement, `u` metres along it. */
function cordon(s: SceneSet, car: Ringed | undefined, u: number) {
  if (!car || s.underfoot([u, 0.9]) !== 'pavement') return;
  s.person({ cop: true, car: car.car, door: outer(car) }, [{ at: [u, 1.05], face: [u + Math.sign(u) * 4, 0.95], pace: 2.4 }]);
}

/** Carries things out of the door to a car, all night if need be. */
function carrying(s: SceneSet, o: PersonOpts, to: Spot, side = 1) {
  s.person({ hold: [0.52, 1.0], ...o, loop: 0 }, [
    { at: [0.25 * side, 0.1], inside: true, stay: s.rng.range(3, 7), holds: false },
    { at: [0.5 * side, 1.3], act: 'carry' },
    { at: to, act: 'carry', stay: 1.4 },
    { at: [0.75 * side, 1.5], holds: false },
  ]);
}

/** Somebody walked out of the door between two officers, along `way`, and put in a car. */
function walkOut(s: SceneSet, coat: number, enter: number, way: readonly (readonly [number, number])[], car: Spot, post: number) {
  const pace = 0.95, [hu, hv] = way[way.length - 1];
  s.person({ coat, enter }, [{ at: [0, 0.05], inside: true, stay: 0.2 }, ...way.map((at): Step => ({ at, pace })), { at: [hu, hv], face: car, stay: 0.9 }, { at: car, inside: true, pace: 0.8 }]);
  for (const side of [-1, 1]) {
    const last = way.length - 1;
    s.person({ cop: true, enter: enter + (side > 0 ? 0 : 0.9) }, [
      { at: [0.42 * side, 0.05], inside: true, stay: 0.2 },
      ...way.map(([u, v], i): Step => ({ at: [u + 0.5 * side, v - (i === last ? 0.35 : 0)], pace })),
      { at: [hu + 0.62 * side, hv - 0.4], face: car, stay: 2.8, act: side > 0 ? 'point' : 'stand' },
      { at: [post + side * 0.5, 1.3], face: [post * 2, 9], pace: 1.2 },
    ]);
  }
}

/** Two officers on the door itself. */
function doormen(s: SceneSet, cars: readonly Ringed[]) {
  for (const u of [-1.15, 1.15]) {
    const from = cars.find((c) => Math.sign(c.deg) === Math.sign(u)) ?? cars[0];
    s.person({ cop: true, car: from?.car, door: from && inner(from) }, [{ at: [u, 0.62], face: [u * 1.4, 8], pace: 2.6 }]);
  }
}

export const SETS: Partial<Record<SceneKind, (s: SceneSet) => void>> = {
  // ------------------------------------------------------------------ the police
  sting(s) {
    const cars = ring(s), all = Math.max(0, ...cars.map((c) => s.stands(c.car))), first = s.stands(cars[0]?.car ?? -1);
    s.siren = true;
    s.tapeFrom = first + 3;
    s.hold = all + 12;
    doormen(s, cars);
    // To the nearest car on the left of the door, in by its back door.
    const to = cars.find((c) => c.deg < 0) ?? cars[0];
    if (to) {
      const side = inner(to), k = to.deg < 0 ? -1 : 1;
      walkOut(s, coatOf(s), first + 5, [[0, 1.2], [1.0 * k, 3.4], [1.35 * k, 5.6]], s.beside(to.car, side, -0.4, 0.7), 2.4 * k);
    }
    cordon(s, onSide(cars, -1), -7.2);
    cordon(s, onSide(cars, 1), 7.2);
    // Somebody's books, somebody's address book.
    const trunk = cars.find((c) => c.deg > 0);
    if (trunk) carrying(s, { cop: true, enter: all + 9, prop: 'evidence' }, s.beside(trunk.car, inner(trunk), -0.5, 1.2));
    s.onlookers(9, 8, first + 1);
  },

  raid(s) {
    const cars = ring(s), all = Math.max(0, ...cars.map((c) => s.stands(c.car))), first = s.stands(cars[0]?.car ?? -1);
    // The wagon, up against the pavement inside the ring, its back doors by the door.
    const near = s.nearLane - 0.45;
    if (s.free(1.4, near)) s.car('wagon', { at: [1.4, near], comes: 0, beacons: true, swing: 7, speed: 16, goes: 5 });
    // The street's shut at both ends.
    for (const u of [-13, 13]) {
      const v = s.f.kerb + s.f.road / 2, lane = u < 0 ? 'near' : 'far';
      if (s.lanes[lane].round || ![-2, 0, 2].every((d) => s.underfoot([u, v + d]) === 'road')) continue;
      const car = s.car('police', { lane, at: [u, v], face: [u, u < 0 ? s.over + 3 : -3], comes: 4.4 + (u > 0 ? 0.6 : 0), beacons: true, swing: 8, speed: 15, rest: -34 });
      s.person({ cop: true, car, door: u < 0 ? -1 : 1 }, [{ at: [u + Math.sign(u) * 1.9, v], face: [u * 2, v] }]);
    }
    s.siren = true;
    s.tapeFrom = first + 3;
    s.hold = all + 14;
    s.watch(39);
    doormen(s, cars);
    if (s.look === 'caught') [TAN, CHARCOAL].forEach((coat, i) => walkOut(s, coat, first + 5 + i * 6, [[0, 1.1], [-1.5, 1.9], [-1.95, near]], [-0.9, near], i ? -2.6 : 2.2));
    cordon(s, onSide(cars, -1), -7.2);
    cordon(s, onSide(cars, 1), 7.2);
    const left = cars.find((c) => c.deg < 0);
    carrying(s, { cop: true, enter: all + 6, prop: 'evidence' }, [-1.75, near + 0.35]);
    if (left) carrying(s, { cop: true, enter: all + 11, prop: 'evidence' }, s.beside(left.car, inner(left), -0.5, 1.2), -1);
    s.onlookers(13, 8, first + 1);
  },

  posted(s) {
    const at = s.kerbside(1.82, [2.9, 3.4, -2.9, 7.4]) ?? [2.9, s.nearLane - 0.3];
    const car = s.car('police', { at, comes: 0, swing: 7 });
    s.watch(25, at);
    s.person({ cop: true, car, loop: 0 }, [
      { at: [0.95, 0.95], face: [1.2, 8], stay: 14 },
      { at: [-1.6, 1.15], face: [-3, 8], stay: 5, pace: 0.8 },
      { at: [1.9, 1.15], face: [6, 3], stay: 6, pace: 0.8 },
    ]);
  },

  spotted(s) {
    // Parked across the road for the last hour, and leaving.
    const at = s.kerbside(1.82, [3.2, 4.2, -3.2, -4.2, 6], 'far') ?? [3.2, s.farLane + 0.3];
    s.watch(26, at);
    s.car('unmarked', { lane: 'far', at, comes: 'there', off: 5, speed: 11 });
    s.person({ coat: CHARCOAL, scale: 1.06, local: true, loop: 1 }, [
      { at: [0.9, 0.6], face: at, stay: 11 },
      { at: [0.2, 0.1], inside: true, stay: 12, pace: 1 },
      { at: [0.9, 0.6], face: [1.4, 8], stay: 16, pace: 1 },
    ]);
  },

  stakeout(s) {
    const at = s.kerbside(1.82, [4.2, 3.2, -4.2, 5.4, -3.2], 'far') ?? [4.2, s.farLane + 0.3];
    s.watch(25, at);
    s.smoulder = s.car('unmarked', { lane: 'far', at, comes: 0, lamps: false, swing: 7, speed: 8 });
  },

  checkpoint(s) {
    const v = s.nearLane - 0.1;
    s.watch(26, [-2, v], [3, v]);
    const car = s.car('police', { at: [0, v], comes: 0, beacons: true, speed: 11 });
    for (const u of [-3.1, 3.4]) s.thing('sawhorse', [u, v], { face: [u + 4, v], from: s.stands(car) + 2 });
    s.person({ cop: true, car, door: -1, prop: 'torch', hold: [0.6, 1.16] }, [{ at: [-3.9, v + 0.5], face: [-12, v + 1], act: 'point' }]);
    s.person({ cop: true, car, loop: 0 }, [
      { at: [1.6, 0.95], face: [-6, 3], stay: 9 },
      { at: [-2.4, 1.05], face: [-9, 3], stay: 9, pace: 0.8 },
    ]);
  },

  arrest(s) {
    // Boxed in: one car across its nose, another behind it.
    const v = s.nearLane;
    s.watch(29, [-3, v], [3, v + 1]);
    s.car('black', { at: [0, v], comes: 'there', goes: 2.4 });
    const ahead = s.car('police', { lane: 'far', at: [4.1, v + 0.5], face: [2.6, s.f.kerb - 1.5], comes: 0, beacons: true, speed: 15, swing: 7 });
    const behind = s.car('police', { at: [-4.3, v + 0.35], face: [0, v], comes: 0.4, beacons: true, speed: 15, goes: 3.4 });
    s.siren = true;
    s.hold = s.stands(behind) + 10;
    for (const [u, side] of [[-0.75, 1], [0.35, 1], [-0.2, -1]] as const)
      s.person({ coat: CHARCOAL, scale: BIG, enter: s.placed ? 0 : s.stands(ahead) + 1.2 + s.rng.range(0, 1) }, [{ at: [u, v + side * 1.12], face: [u, v], act: 'hands' }]);
    s.person({ cop: true, car: ahead, door: -1 }, [{ at: [1.3, v + 2.3], face: [0, v + 1], act: 'point' }]);
    s.person({ cop: true, car: behind, door: -1 }, [{ at: [-1.7, v + 2.2], face: [-0.5, v + 1], act: 'point' }]);
    s.person({ cop: true, car: behind }, [{ at: [-0.6, 1.0], face: [-0.2, v - 1] }]);
    s.onlookers(5, 5.5, 4);
  },

  // ------------------------------------------------------------------ at your door
  assault(s) {
    const at = s.kerbside(2.5, [3.6, 4.4, -3.8]) ?? [3.6, s.nearLane - 0.3];
    s.watch(28, at, [-1.9, s.farLane - 0.5]);
    const van = s.car('ambulance', { at, comes: 0, beacons: true, speed: 15, swing: 8, goes: 1 });
    const police = s.car('police', { lane: 'far', at: [-1.9, s.farLane - 0.5], face: [-4.8, s.f.kerb + 1], comes: 1.1, beacons: true, speed: 15, swing: 7 });
    s.siren = true;
    s.hold = s.stands(police) + 8;
    // In somebody else's coat on the kerb, with a cup of something hot.
    const seat: Spot = [at[0] - 3.1, s.f.kerb - 0.35];
    s.person({ coat: CREAM, enter: s.placed ? 0 : s.stands(van) + 3.5 }, [{ at: [0, 0.05], inside: true, stay: 0.1 }, { at: seat, face: [seat[0] - 0.4, 9], act: 'sit', pace: 0.8 }]);
    s.person({ coat: CREAM, car: van }, [
      { at: [0.2, 0.4], inside: true, stay: 2, pace: 2.6 },
      { at: [seat[0] - 0.9, s.f.kerb - 0.5], face: seat, act: 'stoop', stay: 6 },
      { at: [seat[0] - 0.85, s.f.kerb - 0.6], face: seat },
    ]);
    s.person({ cop: true, car: police }, [{ at: [-1.0, 1.0], face: [-0.2, 0], stay: 5, pace: 2.2 }, { at: [seat[0] - 1.7, 0.75], face: seat }]);
    s.onlookers(6, 5.5, 3);
  },

  ejected(s) {
    const bouncer: PersonOpts = { coat: CHARCOAL, scale: s.look === 'guards' ? BIG : 1.06, local: true };
    s.watch(22, [2.4, s.f.kerb]);
    s.person(bouncer, [{ at: [0.3, 0.62], face: [1.8, 2], stay: 13 }, { at: [0.1, 0.1], inside: true, stay: 6 }, { at: [0.85, 0.4], face: [1.2, 8] }]);
    if (s.look === 'guards') s.person(bouncer, [{ at: [-0.7, 0.62], face: [1.8, 2] }]);
    if (s.placed) return;
    // Sat where he landed, thinking about it; then the hat, then home.
    const kerb = s.f.kerb - 0.2, way = s.f.span[1] > 5 ? Math.min(12, s.f.span[1]) : -Math.min(12, s.f.span[0]);
    s.person({ coat: TAN }, [
      { at: [1.9, kerb], face: [2.4, 8], act: 'sit', stay: 7 },
      { at: [2.75, s.f.kerb + 0.75], face: [3.3, s.f.kerb + 0.8], act: 'stoop', stay: 1.1, pace: 0.7 },
      { at: [3.2, 1.1], face: [0, 0], stay: 1.4, pace: 0.8 },
      { at: [way, 1.1], inside: true, pace: 1.5 },
    ]);
    s.thing('hat', [3.15, s.f.kerb + 0.85], { until: 8.6 });
  },

  glass(s) {
    s.watch(22, [0.6, s.f.kerb]);
    s.thing('glass', [0, 0.35], { from: 0.1 });
    s.noise('city.glass', [0, 0.2]);
    s.thing('plywood', [2.35, 0.1], { from: 9 });
    // Whoever did it isn't stopping.
    if (!s.placed) s.car('black', { lane: 'far', at: [2.4, s.farLane], comes: 'there', off: 1.2, speed: 17 });
    const sweep = (u: number, v: number, pace: number): Step => ({ at: [u, v], face: [u + (u < 1 ? 1.1 : -1.1), v + 0.2], act: 'sweep', stay: 5, pace });
    s.person({ enter: 6, prop: 'broom', hold: [0.36, 0], local: true, loop: 1 }, [{ at: [-0.4, 0.1], inside: true, stay: 0.2 }, sweep(-1.5, 0.85, 0.8), sweep(0.3, 1.25, 0.6), sweep(1.7, 0.8, 0.6)]);
    s.onlookers(3, 5, 3);
  },

  guards(s) {
    s.watch(22, [0, s.f.kerb]);
    for (const u of [-1.2, 1.2]) s.person({ coat: CHARCOAL, scale: BIG, enter: u > 0 ? 0.6 : 0.1 }, [{ at: [u * 4, 1], stay: 0 }, { at: [u, 0.42], face: [u * 1.7, 9] }]);
  },

  muscle(s) {
    const at = s.kerbside(1.82, [3.3, 4.2, -3.2, 7.6, -9.4]) ?? [3.3, s.nearLane - 0.3];
    const car = s.car('black', { at, comes: 0, swing: 7, speed: 9 }), kerb = s.f.kerb - 0.42;
    s.watch(24, at);
    s.person({ coat: CHARCOAL, scale: BIG, car }, [{ at: [at[0] - 0.7, kerb], face: [0, 0] }]);
    s.person({ coat: CHARCOAL, scale: BIG * 1.03, car, enter: 1.1, loop: 0 }, [
      { at: [at[0] + 0.5, kerb], face: [0.6, 0], stay: 16 },
      { at: [1.1, 1.05], face: [0, 0], stay: 7, pace: 0.8 },
    ]);
  },

  press(s) {
    const at = s.kerbside(1.82, [6.4, 7.4, 5.4, -8.8]);
    if (at) s.car('press', { at, comes: 0, swing: 7, speed: 12 });
    const kerb = s.f.kerb - 0.28;
    s.watch(24, [0, kerb + 1], at ?? [1, kerb + 1]);
    for (const [u, v] of [[-2.3, kerb], [-0.6, kerb + 0.95], [1.5, kerb], [2.6, kerb - 0.35]] as const) photographer(s, [u, v], [0, 0.2]);
  },

  flowers(s) {
    for (const [u, v, size] of [[-1.35, 0.3, 1.5], [-2.0, 0.42, 1.25], [-1.7, 0.85, 1.35], [1.3, 0.3, 1.5], [1.95, 0.36, 1.3], [1.6, 0.85, 1.25], [2.55, 0.45, 1.1]] as const)
      s.thing('bouquet', [u, v], { from: s.placed ? 0 : 4 + (u + 2) * 1.5, size });
    const at = s.kerbside(2.35, [4.2, 5, -3.6, 8]);
    s.watch(18, at ?? [1, s.f.kerb]);
    const car = at ? s.car('florist', { at, comes: 0, swing: 7, speed: 10 }) : -1;
    const from: Spot = at ? [at[0] - 2.8, s.f.kerb - 0.4] : [5, 1];
    s.person({ coat: GREEN, car, prop: 'bouquet', hold: [0.5, 0.86], loop: 0 }, [
      { at: from, act: 'carry', stay: 2 },
      { at: [0.5, 1.1], face: [0, 0], act: 'carry', stay: 4 },
      { at: [0.1, 0.1], inside: true, stay: 3, holds: false },
      { at: [0.8, 1.2], holds: false },
    ]);
  },

  // ------------------------------------------------------------------ around town
  coffee(s) {
    // The far table on the corner, with two cups already on it (noir/blueAnchor.ts).
    const x = 0.9, z = -8, seat = (i: number) => s.site(x + Math.cos(1.4 + (i * TAU) / 3) * 0.82, z + Math.sin(1.4 + (i * TAU) / 3) * 0.82), table = s.site(x, z);
    const hers = seat(1), other = seat(2);
    if (!table || !hers || !other) return;
    // From the street, with the ship behind them: her old anchor is in the way on the other side.
    Object.assign(s.shot, { door: table, front: norm(sub(s.site(x + 0.73, z - 0.68)!, table)) });
    s.watch(22, table);
    const her: PersonOpts = { coat: CALLOWAY, skin: 3, local: true };
    if (s.look === 'alone' || s.look === 'phone') {
      s.person({ ...her, loop: 0 }, [{ at: hers, face: table, act: 'sit', stay: 9 }, { at: hers, face: s.look === 'phone' ? other : s.site(x - 3, z - 3) ?? table, act: 'sit', stay: 5 }]);
    } else s.person(her, [{ at: hers, face: other, act: 'sit' }]);
    if (s.look === 'ruby') s.person({ coat: RUBY, skin: 0, local: true }, [{ at: other, face: hers, act: 'sit' }]);
  },

  sprinklers(s) {
    const at = s.kerbside(3, [3.4, 4.4, -3.6]) ?? [3.4, s.nearLane - 0.3];
    s.watch(27, at, [-2, s.f.kerb]);
    const car = s.car('engine', { at, comes: 0, beacons: true, speed: 14, swing: 8 });
    s.siren = true;
    s.hold = s.stands(car) + 8;
    s.thing('hose', [0.4, 0.1], { from: s.stands(car) + 4 });
    s.thing('carpets', [-2.6, 0.7], { from: s.placed ? 0 : s.stands(car) + 9, yaw: 0.2 });
    for (const i of [0, 1]) s.person({ coat: PLUM, scale: 1.05, car, enter: i * 0.8 }, [{ at: [0.4 + i * 0.5, 0.75 + i * 0.6], face: [0.2, -1], act: 'aim' }]);
    // The competitor, in his shirtsleeves, explaining water to a fireman.
    s.person({ coat: CREAM, enter: s.placed ? 0 : s.stands(car) + 3, loop: 1 }, [
      { at: [-0.6, 0.1], inside: true, stay: 0.2 },
      { at: [-1.4, 1.25], face: [0.4, 1.2], act: 'point', stay: 4 },
      { at: [-1.9, 1.3], face: [-2.6, 0.4], stay: 5 },
    ]);
    s.onlookers(5, 5.5, 4);
  },

  scandal(s) {
    // At the foot of the steps of City Hall, shouting up them.
    const doors = s.site(0, 4.6), side = s.site(3.6, -13.4), corner = s.site(7.2, -13.2);
    if (!doors || !side || !corner) return;
    s.flareAt = s.site(0, 11.6) ?? s.flareAt;
    Object.assign(s.shot, { door: doors, front: norm(sub(s.flareAt, doors)) });
    s.watch(30, s.flareAt);
    for (const [x, z] of [[-2.6, 11.4], [-1.3, 12.1], [0.1, 11.3], [1.3, 12.2], [2.6, 11.5]] as const) photographer(s, s.site(x, z)!, doors);
    for (const [x, z] of [[-0.7, 11.0], [0.8, 13.1], [-2.0, 12.9]] as const) s.person({ local: true }, [{ at: s.site(x, z)!, face: doors, act: x > 0 ? 'point' : 'read' }]);
    s.person({ coat: PLUM, skin: 2, scale: 1.06, loop: 0, local: true }, [
      { at: side, inside: true, stay: 5 },
      { at: corner, face: s.site(9, 6) ?? doors, stay: 2.2, pace: 1.1 },
      { at: side, inside: true, stay: 4, pace: 2.6 },
    ]);
  },

  pier(s) {
    const police = s.look === 'calloway', kerb = s.f.kerb - 0.35;
    s.watch(26, [1.5, s.nearLane]);
    const car = s.car(police ? 'unmarked' : 'black', { at: [0, s.nearLane - 0.3], comes: 0, speed: 8, beam: true });
    if (police) {
      s.person({ coat: CALLOWAY, skin: 3, car, door: -1, loop: 0 }, [
        { at: [2.9, kerb], face: [9, 2], stay: 12 },
        { at: [4.4, kerb - 0.2], face: [10, 8], stay: 12, pace: 0.7 },
        { at: [2.9, kerb], face: [-4, 3], stay: 8, pace: 0.7 },
      ]);
      return;
    }
    // Friday: the fire's been lit already, and two of them are warming their hands at it.
    const friday = s.look === 'friday', drum: Spot = [3.75, 0.6];
    if (friday) {
      s.thing('drum', drum);
      s.fire = drum;
    }
    for (const [i, u] of [1.9, friday ? 2.95 : 2.85, 4.5].entries())
      s.person({ coat: CHARCOAL, scale: BIG, car, door: i === 1 ? -1 : 1, enter: 0.5 + i * 0.6 }, [
        // Round the drum, not through it.
        ...(friday && i === 2 ? [{ at: [u, kerb] as Spot }] : []),
        { at: [u, i === 2 ? 1 : kerb], face: friday && i ? drum : [8, i === 2 ? 3 : 7] },
      ]);
  },

  gala(s) {
    s.watch(27, [1, s.nearLane]);
    s.lanterns = 1.75;
    s.thing('carpet', [0, 0.02], { size: s.f.kerb / 1.65 });
    s.person({ coat: CHARCOAL, scale: 1.08, enter: 0, local: true }, [{ at: [-1.35, 0.6], face: [-0.2, 4], act: 'read' }]);
    photographer(s, [2.0, s.f.kerb - 0.3], [0, 1]);
    photographer(s, [-2.4, s.f.kerb - 0.3], [0, 1]);
    for (const [i, u] of [3.4, 9.6, -5.2].entries()) {
      const at = s.kerbside(2.6, [u]);
      if (at) s.car('limo', { at, comes: i * 2.2, speed: 9 });
    }
    // Two by two up the carpet, and somebody always a little late.
    for (const [i, coat] of [PLUM, CREAM, GREEN, TAN].entries()) {
      for (const j of [0, 1]) s.person({ coat: j ? CHARCOAL : coat, enter: s.placed ? 0 : 8 + i * 5, loop: 0 }, [
        { at: [1.6 + j * 0.5, s.f.kerb - 0.2], inside: true, stay: 3 + i * 2.5 },
        { at: [j * 0.56 - 0.28, s.f.kerb - 0.15], pace: 0.9, stay: 0.5 },
        { at: [j * 0.56 - 0.28, 0.1], inside: true, pace: 0.75, stay: 14 + i * 3 },
      ]);
    }
  },

  salon(s) {
    const at = s.kerbside(2.5, [3.8, 4.8, -3.8]) ?? [3.8, s.nearLane - 0.3];
    s.watch(26, at);
    s.car('van', { at, comes: 0, speed: 9, swing: 8 });
    const back: Spot = [at[0] - 3, s.f.kerb - 0.35];
    for (const i of [0, 1]) carrying(s, { coat: i ? TAN : GREEN, enter: s.placed ? 0 : 7 + i * 5, prop: 'chair', hold: [0.56, 0.96] }, back, i ? 1 : -1);
    for (const u of [-2.4, -3.5]) photographer(s, [u, s.f.kerb - 0.3], [0, 0.4]);
    s.onlookers(4, 5, 2);
  },
};

/** Somebody from the Herald. */
function photographer(s: SceneSet, at: Spot, face: Spot) {
  s.person({ coat: s.rng.pick([TAN, CREAM, GREEN, PLUM]), prop: 'camera', hold: [0.5, 1.2], flash: true, enter: s.rng.range(0, 3), local: s.scene.lot === undefined }, [{ at, face, act: 'aim' }]);
}
