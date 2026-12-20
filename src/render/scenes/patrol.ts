import * as THREE from 'three';
import { dist, dot, sub } from '../../plan/geom';
import type { Pt } from '../../plan/types';
import type { LiveScene } from '../../sim/scenes';
import { BASE_Y } from '../layout';
import { roadHeight, type RoadStop, type Route } from '../routes';
import { steer, type Standing } from './frame';
import { shine, type Backstage, type Playing } from './set';
import { makeVehicle, type Vehicle } from './vehicles';

/**
 * Patrol cars circling your venues while the city is hot: past each of your doors in turn, slowly,
 * with a spot lamp on it, back by the precinct, and round again. They drive like everybody else:
 * behind the car in front, and round whatever stands at the kerb.
 */

const CRUISE = 8, CREEP = 2.1, PULL = 3, BRAKE = 7;
/** They slow down this far from a door. */
const NEAR = 13;
/** Two cars can each be waiting for the other: after this many seconds, this one goes, for as long as it takes to get by. */
const PATIENCE = 4, GO = 3;

interface Round {
  v: Vehicle;
  /** The stretch it's on, how far along it, and where it ends: one of the stops. */
  leg: Route | null;
  to: number;
  s: number;
  speed: number;
  /** Seconds it has stood waiting; less than nothing while it isn't waiting for anybody. */
  wait: number;
  show: number;
  /** Told to go: it drives on, and is gone once nobody would notice. */
  off: boolean;
  gone: boolean;
}

/** A place it drives by: one of your doors, or a corner on the way. */
export interface Stop {
  at: RoadStop;
  door?: Pt;
}

export class Patrol implements Playing {
  readonly siren = false;
  readonly arriving = false;
  readonly flare = 0;
  readonly flareAt: Pt = { x: 0, y: 0 };
  readonly flareWay: Pt = { x: 1, y: 0 };
  private readonly rounds: Round[] = [];
  private stops: Stop[] = [];
  private key = '';
  private struck = false;

  constructor(public scene: LiveScene, private readonly b: Backstage) {}

  /** Your doors, as they are now. A round that's under way is finished first. */
  route(stops: Stop[]) {
    const key = stops.map((s) => `${s.at.edge.id}:${s.at.s.toFixed(1)}`).join();
    if (key === this.key) return;
    this.key = key;
    this.stops = stops;
    for (const r of this.rounds) r.to = Math.min(r.to, stops.length - 1);
  }

  private get wanted() {
    return this.struck || this.stops.length < 2 ? 0 : this.scene.look === 'two' ? 2 : 1;
  }

  get done() {
    return this.struck && this.rounds.every((r) => r.gone);
  }

  get lead() {
    return this.rounds.find((r) => !r.gone)?.v.group ?? null;
  }

  get vehicles(): Standing[] {
    return this.rounds.filter((r) => r.v.group.visible).map((r) => {
      const { position: p, rotation: t } = r.v.group;
      return { p: { x: p.x, y: p.z }, dir: { x: Math.cos(t.y), y: -Math.sin(t.y) } };
    });
  }

  strike() {
    this.struck = true;
  }

  /** The next stretch, from where this car is now. */
  private next(r: Round, from: RoadStop) {
    for (let i = 1; i <= this.stops.length; i++) {
      const to = (r.to + i) % this.stops.length, leg = this.b.router.driveBetween(from, this.stops[to].at);
      if (!leg || leg.len < 4) continue;
      r.leg = leg;
      r.to = to;
      r.s = 0;
      return;
    }
    r.leg = null;
  }

  update(dt: number, time: number, night: number, eye: THREE.Vector3) {
    const on = this.rounds.filter((r) => !r.off);
    if (on.length > this.wanted) on[on.length - 1].off = true;
    if (on.length < this.wanted) {
      const v = makeVehicle('police', this.b.noir);
      v.group.visible = false;
      this.b.root.add(v.group);
      const r: Round = { v, leg: null, to: 0, s: 0, speed: CRUISE, wait: 0, show: 0, off: false, gone: false };
      // The second car comes round half a lap after the first.
      const lead = on[0];
      r.to = lead ? (lead.to + Math.floor(this.stops.length / 2)) % this.stops.length : 0;
      this.next(r, this.stops[r.to].at);
      this.rounds.push(r);
    }
    const others = this.b.others(this);
    for (const r of this.rounds) this.drive(r, dt, time, night, eye, others);
    for (let i = this.rounds.length - 1; i >= 0; i--) if (this.rounds[i].gone) this.rounds.splice(i, 1)[0].v.group.removeFromParent();
  }

  private drive(r: Round, dt: number, time: number, night: number, eye: THREE.Vector3, others: readonly Standing[]) {
    if (r.gone) return;
    if (!r.leg) {
      r.gone = true;
      return;
    }
    const here = steer(r.leg, r.s, others), ahead = steer(r.leg, r.s + 5, others);
    let want = CRUISE;
    // Slow round a corner, slower past one of your doors, and behind somebody else's bumper.
    if (dot(here.dir, ahead.dir) < 0.86) want = 4.6;
    let lit: Pt | null = null;
    for (const s of this.stops) {
      if (!s.door) continue;
      const d = dist(here.p, s.door);
      if (d < NEAR) want = Math.min(want, CREEP + Math.max(0, d - 7) * 0.5);
      if (d < 11.5 && dot(here.dir, sub(s.door, here.p)) > -5) lit = s.door;
    }
    const gap = r.wait < 0 ? Infinity : this.b.gapAhead(here.p, here.dir);
    if (gap < 12) want = Math.min(want, Math.max(0, (gap - 5) * 1.1));
    r.wait = r.wait < 0 ? Math.min(0, r.wait + dt) : want < 0.4 ? r.wait + dt : 0;
    if (r.wait > PATIENCE) r.wait = -GO;
    for (const o of this.rounds) {
      if (o === r || o.gone) continue;
      const v = sub({ x: o.v.group.position.x, y: o.v.group.position.z }, here.p), x = dot(v, here.dir);
      if (x > 0 && x < 12 && Math.abs(v.x * here.dir.y - v.y * here.dir.x) < 1.5) want = Math.min(want, Math.max(0, (x - 5) * 1.1));
    }
    r.speed += Math.max(-BRAKE * dt, Math.min(PULL * dt, want - r.speed));
    r.s += Math.max(0, r.speed) * dt;
    if (r.s >= r.leg.len) {
      const over = r.s - r.leg.len;
      this.next(r, this.stops[r.to].at);
      r.s = over;
    }
    const gone = r.off && dist({ x: eye.x, y: eye.z }, here.p) > 45;
    r.show = Math.max(0, Math.min(1, r.show + dt * (gone ? -1.5 : 1.5)));
    if (gone && r.show <= 0) {
      r.gone = true;
      return;
    }
    const g = r.v.group;
    g.visible = true;
    g.position.set(here.p.x, roadHeight(this.b.plan, here.p), here.p.y);
    g.rotation.y = Math.atan2(-here.dir.y, here.dir.x);
    g.scale.setScalar(r.show);
    shine(this.b.glow, r.v, { time, night, eye, phase: 0, head: 1, lit: false, show: r.show });
    if (lit && night > 0.2) {
      // The spot lamp by the windshield, going over your front door.
      const sway = Math.sin(time * 0.8) * 1.6, door = { x: lit.x + here.dir.x * sway, y: lit.y + here.dir.y * sway };
      const d = sub(door, here.p), yaw = Math.atan2(-d.y, d.x), k = night * r.show;
      this.b.glow.beam(here.p.x, BASE_Y + 0.05, here.p.y, yaw, dist(door, here.p) + 1.5, 2.4, 0xeef4ff, 0.5 * k);
      this.b.glow.disc(door.x, BASE_Y + 0.07, door.y, 1.7, 0xeef4ff, 0.5 * k);
    }
  }

  collect(cars: THREE.Object3D[]) {
    for (const r of this.rounds) if (r.v.group.visible) cars.push(r.v.group);
  }

  clear() {
    for (const r of this.rounds) r.v.group.removeFromParent();
  }
}
