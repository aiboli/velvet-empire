import * as THREE from 'three';
import type { Game } from '../sim/game';
import type { Booking } from '../sim/types';
import { legsOf } from '../sim/schedule';
import { makeNoirCompanyCar } from './noir/street';
import { box, glows, makeCar, merge, xf } from './props';
import { headingOf } from './traffic';
import { RoadRouter, along, roadHeight, type Route } from './routes';
import type { CityPlan, Pt } from '../plan/types';

/**
 * Your drivers' cars on the streets. Every driver in the city has a car; while it has nothing to
 * do it is parked at a venue's kerb. When a companion is driven to another venue (a ride —
 * sim/schedule.ts), the car drives there by road in step with the game clock, and back:
 *
 *   • the drives the simulation books — with the companion there, and with the companion back —
 *     take exactly their minutes (legsOf), and always say where the car is while they last;
 *   • between them each car makes its own way, deciding from where it stands now: after dropping
 *     someone off it drives home (to the companion's venue) when there's time before its next
 *     drive, and it sets off for a drive that starts somewhere else in time to be there for it.
 *     A trip it has started it finishes, so new bookings never move a car that's standing still.
 *
 * Booked rides stay on simulation time, independent of decorative street traffic.
 */

/** Company car: a black saloon with a small pink roof light. */
const CAR_COLOR = 0x1d1726;
/** A second car parked at the same lot stands this far behind the first. */
const PARK_GAP = 5.2;
/** Share of a drive spent pulling away, and again slowing down to stop. */
const EASE = 0.12;
/** Its own trips (home after a drop-off, out to a pick-up) take as long as the ride's drive, at least this. */
const MIN_TRIP = 4;

/** One drive along a route over a span of game minutes, from fraction u0 to u1 of the route. */
interface Drive {
  from: number;
  to: number;
  t0: number;
  t1: number;
  u0: number;
  u1: number;
}

/** A drive the simulation booked: part of a ride, whose companion lives at lot `home`. */
interface Leg extends Drive {
  home: number;
  /** The ride's driving time each way. */
  minutes: number;
}

interface Car {
  obj: THREE.Group;
  /** The lot it stands at (or is headed for, while on a ride's drive). */
  lot?: number;
  /** A trip of its own under way. */
  trip?: Drive;
}

/** Where a drive starts and ends, or null partway along the road (a ride turned round on the way). */
const startLot = (x: Drive) => (x.u0 <= 0 ? x.from : x.u0 >= 1 ? x.to : null);
const endLot = (x: Drive) => (x.u1 >= 1 ? x.to : x.u1 <= 0 ? x.from : null);

let roofLight: THREE.BufferGeometry | null = null;

function makeCompanyCar(): THREE.Group {
  const g = makeCar(CAR_COLOR);
  roofLight ??= merge([box(0.5, 0.16, 0.34, 0xffffff, xf(-0.2, 1.7, 0))]);
  g.add(new THREE.Mesh(roofLight, glows.get(0xff5c93, 0.7, 2.4)));
  return g;
}

export class Fleet {
  readonly router: RoadRouter;
  private cars = new Map<number, Car>();
  /** The game last frame: when it changes (a new or loaded game), every car starts afresh. */
  private game: object | null = null;

  constructor(
    private root: THREE.Group,
    private readonly cityPlan: CityPlan,
    private cityId: string,
    /** Rustport's noir kit: black 1950s sedans. */
    private noir = false,
  ) {
    this.router = new RoadRouter(cityPlan);
  }

  /** Booked rides keep their timetable. Ambient traffic yields around their rendered poses. */
  collectVehicles(out: THREE.Object3D[]) {
    for (const { obj } of this.cars.values()) if (obj.visible) out.push(obj);
  }

  /** Every frame: where each of the city's drivers' cars is right now. */
  update(game: Game) {
    const s = game.state;
    const now = game.minuteFloat;
    const drivers = s.staff.filter((x) => x.role === 'driver' && x.cityId === this.cityId).sort((a, b) => a.id - b.id);
    const venues = s.venues.filter((v) => v.cityId === this.cityId).sort((a, b) => a.id - b.id);
    const lotOf = new Map(venues.map((v) => [v.id, v.lot]));
    const atVenue = new Set(lotOf.values());

    // Cars for drivers who left go away; after loading a game every car starts afresh.
    const reload = s !== this.game;
    this.game = s;
    for (const [id, car] of this.cars) {
      if (reload || !drivers.some((d) => d.id === id)) {
        car.obj.removeFromParent();
        this.cars.delete(id);
      }
    }
    if (!venues.length) {
      for (const car of this.cars.values()) car.obj.visible = false;
      return;
    }

    const rides = s.bookings.filter((b) => b.cityId === this.cityId && b.ride && !b.ride.taxi);
    /** Parked cars per lot, so a second car stands behind the first. */
    const parked = new Map<number, number>();

    drivers.forEach((d, k) => {
      let car = this.cars.get(d.id);
      if (!car) {
        car = { obj: this.noir ? makeNoirCompanyCar() : makeCompanyCar() };
        this.root.add(car.obj);
        this.cars.set(d.id, car);
      }
      const legs = this.legs(rides, d.id, lotOf);
      const fallback = venues[k % venues.length].lot;

      // On a ride's drive: the simulation says where the car is.
      const on = legs.find((x) => x.t0 <= now && now < x.t1);
      if (on) {
        car.trip = undefined;
        car.lot = endLot(on) ?? on.from;
        if (this.drive(car, on, now)) return;
      }
      // On a trip of its own.
      if (car.trip && (now < car.trip.t0 || now >= car.trip.t1)) {
        if (now >= car.trip.t1) car.lot = car.trip.to;
        car.trip = undefined;
      }
      if (!on && !car.trip) this.plan(car, legs, now, atVenue, fallback);
      if (car.trip && this.drive(car, car.trip, now)) return;

      const lot = car.lot ?? fallback;
      const n = parked.get(lot) ?? 0;
      parked.set(lot, n + 1);
      this.park(car, lot, n);
    });
  }

  /** A driver's drives booked by the simulation, in time order. */
  private legs(rides: Booking[], driverId: number, lotOf: Map<number, number>): Leg[] {
    const out: Leg[] = [];
    for (const b of rides) {
      const r = b.ride!;
      const home = lotOf.get(r.from);
      const there = lotOf.get(b.venueId);
      if (home === undefined || there === undefined) continue;
      const minutes = r.minutes;
      for (const l of legsOf(b, driverId)) {
        const [t0, t1] = l.at;
        const part = Math.min(1, (t1 - t0) / minutes);
        if (l.leg === 'out') out.push({ from: home, to: there, t0, t1, u0: 0, u1: part, home, minutes });
        // A full drive back from the venue, or — turned around on the road — back down the same road.
        else if (part >= 0.999) out.push({ from: there, to: home, t0, t1, u0: 0, u1: 1, home, minutes });
        else out.push({ from: home, to: there, t0, t1, u0: part, u1: 0, home, minutes });
      }
    }
    return out.sort((a, b) => a.t0 - b.t0);
  }

  /**
   * A standing car decides where to go next, from what it knows now: out to its next drive when
   * that starts somewhere else and it's time to leave, home when it has time for the round trip,
   * and away from a lot that's no longer yours.
   */
  private plan(car: Car, legs: Leg[], now: number, atVenue: Set<number>, fallback: number) {
    const done = legs.filter((x) => x.t1 <= now).pop();
    const next = legs.find((x) => x.t0 > now);
    if (car.lot === undefined) {
      // A car just hired, or a game just loaded: wherever its rides left it, home if long enough ago.
      const ago = done ? now - done.t1 : Infinity;
      car.lot = done ? (ago > done.minutes ? done.home : (endLot(done) ?? done.home)) : next ? (startLot(next) ?? fallback) : fallback;
      return;
    }
    const at = car.lot;
    const trip = (to: number, t1: number) => {
      if (to !== at) car.trip = { from: at, to, t0: now, t1: Math.max(t1, now + 0.5), u0: 0, u1: 1 };
    };
    const goal = next ? startLot(next) : null;
    if (next && goal !== null && goal !== at) {
      // Its next drive starts elsewhere: set off in time to be there.
      const lead = Math.max(MIN_TRIP, next.minutes);
      if (now >= next.t0 - lead) return trip(goal, next.t0);
      const home = done?.home;
      if (home !== undefined && home !== at && atVenue.has(home) && next.t0 - now >= lead * 2 + 2) {
        return trip(home, now + Math.max(MIN_TRIP, done!.minutes));
      }
      return;
    }
    const home = done?.home;
    if (home !== undefined && home !== at && atVenue.has(home)) {
      // Home after a drop-off, if there's time to come back for the pick-up.
      const away = Math.max(MIN_TRIP, done!.minutes);
      if (!next || next.t0 - now >= away * 2 + 2) return trip(home, now + away);
      return;
    }
    if (!atVenue.has(at) && !next) trip(fallback, now + MIN_TRIP * 2);
  }

  /** Puts the car on a drive's road; false if the roads don't join its two lots. */
  private drive(car: Car, x: Drive, now: number): boolean {
    const route = this.router.route(x.from, x.to);
    if (!route) return false;
    this.place(car, route, x, now);
    return true;
  }

  private place(car: Car, route: Route, x: Drive, now: number) {
    const p = Math.min(1, Math.max(0, (now - x.t0) / (x.t1 - x.t0)));
    const u = x.u0 + (x.u1 - x.u0) * cruise(p);
    const at = along(route, u * route.len);
    const dir = x.u1 >= x.u0 ? at.dir : { x: -at.dir.x, y: -at.dir.y };
    car.obj.visible = true;
    car.obj.position.set(at.p.x, roadHeight(this.cityPlan, at.p), at.p.y);
    car.obj.rotation.y = headingOf(dir);
  }

  private park(car: Car, lot: number, n: number) {
    const spot = this.router.parking(lot);
    if (!spot) {
      car.obj.visible = false;
      return;
    }
    const back = n * PARK_GAP;
    const p: Pt = { x: spot.at.x - spot.dir.x * back, y: spot.at.y - spot.dir.y * back };
    car.obj.visible = true;
    car.obj.position.set(p.x, roadHeight(this.cityPlan, p), p.y);
    car.obj.rotation.y = headingOf(spot.dir);
  }
}

/**
 * How far along a drive the car is at time share `p` (both 0..1): it pulls away, cruises at an even
 * speed, and slows to a stop.
 */
function cruise(p: number): number {
  const v = 1 / (1 - EASE);
  if (p < EASE) return (v * p * p) / (2 * EASE);
  if (p > 1 - EASE) return 1 - (v * (1 - p) * (1 - p)) / (2 * EASE);
  return v * (p - EASE / 2);
}
