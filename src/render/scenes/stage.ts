import * as THREE from 'three';
import { dist } from '../../plan/geom';
import type { Pt } from '../../plan/types';
import { scenesIn, type LiveScene } from '../../sim/scenes';
import type { Game } from '../../sim/game';
import { sound, type Loop } from '../../audio/engine';
import type { CityView } from '../cityBuilder';
import { PedestrianBatch } from '../noir/pedestrians';
import { vcMat } from '../props';
import { frameOf, type Standing } from './frame';
import { SceneGlow } from './glow';
import { Patrol, type Stop } from './patrol';
import { SceneSet, SPIN, type Backstage, type Playing } from './set';
import { SETS } from './sets';

/**
 * What you did last night, out in the street. The stage plays the scenes the simulation says are
 * going on (sim/scenes.ts) in the streets of the city on screen: it puts a set up when a scene
 * begins, strikes it when it's over, and lights it.
 *
 *   • A scene that begins while you're in town is played from the start: the cars drive up. One
 *     that was already going on when you got here is simply there.
 *   • Nobody drives up behind a dialog or the City plan. They wait round the corner (the siren can
 *     be heard) until there's somebody to see it.
 *   • The number of lights in the scene never changes: that would recompile every shader in the
 *     city. Two lamps stand by whichever scene needs them; everything else that shines is drawn
 *     (glow.ts).
 */

/** Crowd sizes: enough for a raid, a press conference and a gala at once. */
const CIVILIANS = 72, POLICE = 28;
/** A scene older than this when it's first seen has begun without you (game minutes), and this is how old when you've only just got to the city. */
const MISSED = 25, ARRIVED = 3;
const PREVIEW = 'preview';
/** Seconds the siren goes on round the corner, while something covers the streets. */
const PATIENCE = 9;
/** A scene that began within these seconds waits for a dialog to close: the dialog comes up a frame or two after it. */
const JUST_BEGUN = 0.3;
const RED = new THREE.Color(0xff2030), BLUE = new THREE.Color(0x2060ff), FLASH = new THREE.Color(0xe8f0ff), LANTERN = new THREE.Color(0xffbe78);

export class SceneStage {
  /** Always in the 3D scene, whatever the city: the lamps, the glow and the crowd (empty when nothing's on). */
  readonly root = new THREE.Group();
  /** The people in the scenes, for traffic and the city's own walkers to mind. */
  readonly guests: { obj: THREE.Object3D }[] = [];
  /** Something is in front of the streets (a dialog): whoever is on the way waits. */
  covered = false;
  private readonly glow = new SceneGlow();
  /** Rustport dresses for the weather, the other cities don't. Either way they're drawn in a handful of batches. */
  private readonly crowds = {
    noir: { civilians: new PedestrianBatch(this.root, CIVILIANS), police: new PedestrianBatch(this.root, POLICE, 'police') },
    pop: { civilians: new PedestrianBatch(this.root, CIVILIANS, 'pop', vcMat), police: new PedestrianBatch(this.root, POLICE, 'police', vcMat) },
  };
  private readonly lamps: [THREE.PointLight, THREE.PointLight] = [new THREE.PointLight(0xff2030, 0, 26, 2), new THREE.PointLight(0x2060ff, 0, 26, 2)];
  private readonly playing: Playing[] = [];
  private view: CityView | null = null;
  private back: Backstage | null = null;
  /** The game on stage: another one (a loaded save) starts from what's already going on. */
  private state: object | null = null;
  private minute = -1;
  private readonly dummies: THREE.Object3D[] = [];
  private readonly cars: THREE.Object3D[] = [];
  private siren: { loop: Loop; of: Playing } | null = null;
  private waited = 0;

  constructor() {
    this.root.name = 'Street scenes';
    for (const l of this.lamps) l.position.y = -60;
    this.root.add(this.glow.root, ...this.lamps);
  }

  setCity(view: CityView) {
    this.clear();
    this.view = view;
    this.state = null;
    const standing = (than: object) => {
      const out: Standing[] = [];
      for (const { position: p, rotation: r } of this.cars) out.push({ p: { x: p.x, y: p.z }, dir: { x: Math.cos(r.y), y: -Math.sin(r.y) } });
      for (const s of this.playing) if (s !== than) out.push(...s.vehicles);
      return out;
    };
    const noir = view.theme.kit === 'noir';
    this.back = {
      plan: view.plan, router: view.fleet.router, noir, root: view.root, glow: this.glow, ...this.crowds[noir ? 'noir' : 'pop'],
      others: standing, gapAhead: (p, dir) => view.traffic.gapAhead(p, dir),
    };
  }

  private clear() {
    for (const s of this.playing) s.clear();
    this.playing.length = this.guests.length = 0;
    this.hush(0.3);
    for (const l of this.lamps) l.intensity = 0;
  }

  // ------------------------------------------------------------------ what's on

  /** Something changed, maybe within the same game minute (the clock stands still while you look). */
  stir() {
    this.minute = -1;
  }

  /** The scene being played under this key, if it is. */
  find(key: string): Playing | undefined {
    return this.playing.find((s) => s.scene.key === key);
  }

  /** Sets up what has begun and strikes what's over. */
  sync(game: Game) {
    const { view, back } = this;
    if (!view || !back) return;
    const fresh = this.state !== game.state;
    if (!fresh && this.minute === game.state.minute) return;
    if (fresh) {
      this.clear();
      this.state = game.state;
      // Your drivers' cars, parked: the scenes are laid out round them.
      view.fleet.update(game);
    }
    this.minute = game.state.minute;
    this.cars.length = 0;
    view.fleet.collectVehicles(this.cars);
    const live = scenesIn(game, view.id);
    for (const s of this.playing) {
      const x = live.find((x) => x.key === s.scene.key);
      if (x) s.scene = x;
      else if (s.scene.key !== PREVIEW) s.strike();
    }
    for (const x of live) {
      if (this.find(x.key)) continue;
      // The last patrol car comes once the others have gone.
      if (x.kind === 'posted' && this.playing.some((s) => s.scene.lot === x.lot && s.vehicles.length)) continue;
      const age = x.at === undefined ? (fresh ? Infinity : 0) : game.state.minute - x.at, placed = age > (fresh ? ARRIVED : MISSED);
      const s = x.kind === 'patrol' ? new Patrol(x, back) : this.build(x, back, placed);
      if (s) this.playing.push(s);
    }
    for (const s of this.playing) if (s instanceof Patrol) s.route(this.beat(game, view));
  }

  /** Plays a scene that isn't really going on, to have a look at it (dev/rustport.ts). Null ends it. */
  preview(x: Omit<LiveScene, 'key' | 'city'> | null, placed = false) {
    this.find(PREVIEW)?.strike();
    if (!x || !this.view || !this.back) return;
    for (const s of this.playing.filter((s) => s.scene.key === PREVIEW)) this.playing.splice(this.playing.indexOf(s), 1)[0].clear();
    const s = this.build({ ...x, key: PREVIEW, city: this.view.id }, this.back, placed);
    if (s) this.playing.push(s);
  }

  private build(x: LiveScene, back: Backstage, placed: boolean) {
    const lay = SETS[x.kind], f = lay && frameOf(back.plan, back.router, x);
    if (!lay || !f) return null;
    const set = new SceneSet(x, back, f, placed);
    lay(set);
    return set;
  }

  /** The patrol's beat: the precinct (or a corner a good way off), then each of your doors. */
  private beat(game: Game, view: CityView): Stop[] {
    const { router } = view.fleet, station = view.plan.landmarks.find((l) => l.kind === 'police');
    const doors = game.venuesIn(view.id).flatMap((v) => {
      const at = router.door(v.lot);
      return at ? [{ at, door: view.plan.lots[v.lot].door }] : [];
    });
    if (!doors.length) return [];
    const far = station ? router.roadside(station.at) : null;
    const out: Stop[] = [{ at: far ?? router.onwards(doors[0].at, 110).end }];
    // The nearest door next, every time.
    for (let from = out[0].at.spot; doors.length; from = out[out.length - 1].at.spot) {
      doors.sort((a, b) => dist(a.at.spot, from) - dist(b.at.spot, from));
      out.push(doors.shift()!);
    }
    return out;
  }

  /** The way the patrol goes round, as a line on the map (the City plan draws it). */
  round(game: Game): Pt[] {
    if (!this.view) return [];
    const stops = this.beat(game, this.view), { router } = this.view.fleet;
    return stops.flatMap((s, i) => router.driveBetween(s.at, stops[(i + 1) % stops.length].at)?.pts ?? []);
  }

  /** Whether the police have got round to putting the tape up at this door yet. */
  taped(lot: number) {
    return !this.playing.some((s) => s instanceof SceneSet && s.scene.lot === lot && s.clock < s.tapeFrom);
  }

  // ------------------------------------------------------------------ every frame

  /** `target` is what the camera looks at, `eye` where it is. */
  update(dt: number, o: { time: number; night: number; fog: number; eye: THREE.Vector3; target: THREE.Vector3 }) {
    this.guests.length = 0;
    this.glow.begin();
    const crowd = [this.crowds.noir.civilians, this.crowds.noir.police, this.crowds.pop.civilians, this.crowds.pop.police];
    for (const c of crowd) c.begin();
    // Thick fog swallows some of it.
    const night = o.night * (1 - 0.35 * o.fog);
    for (const s of this.playing) if (!this.waits(s)) s.update(dt, o.time, night, o.eye);
    for (let i = this.playing.length - 1; i >= 0; i--) if (this.playing[i].done) this.playing.splice(i, 1)[0].clear();
    this.glow.end();
    for (const c of crowd) c.end();
    this.light(o.time, o.night, o.target);
    this.waited = this.covered ? this.waited + dt : 0;
    this.wail(o.target);
  }

  /** Still round the corner, while something covers the streets. */
  private waits(s: Playing) {
    return this.covered && s instanceof SceneSet && !s.placed && s.clock < JUST_BEGUN;
  }

  /** The two lamps, by the nearest scene that has any use for them. */
  private light(time: number, night: number, target: THREE.Vector3) {
    const [a, b] = this.lamps, at = { x: target.x, y: target.z };
    let best: Playing | null = null, near = 90;
    for (const s of this.playing) {
      const d = s.flare > 0 ? dist(s.flareAt, at) : Infinity;
      if (d < near) [best, near] = [s, d];
    }
    if (!best) {
      a.intensity = b.intensity = 0;
      return;
    }
    const { flareAt: p, flareWay: w } = best, k = 0.3 + 0.7 * night, flash = best.flare > 2 ? best.flare - 2 : 0, doorway = best.flare < 1;
    a.color.copy(flash ? FLASH : doorway ? LANTERN : RED);
    b.color.copy(flash ? FLASH : doorway ? LANTERN : BLUE);
    const apart = flash ? 1.4 : 2.7, high = flash ? 1.7 : 2.5, beat = time * SPIN * Math.PI * 2;
    a.position.set(p.x - w.x * apart, high, p.y - w.y * apart);
    b.position.set(p.x + w.x * apart, high, p.y + w.y * apart);
    const glow = flash ? 9 * flash * k : doorway ? 16 * night : 0;
    a.intensity = glow || 85 * k * Math.max(0, Math.cos(beat)) ** 1.4;
    b.intensity = glow || 85 * k * Math.max(0, -Math.cos(beat)) ** 1.4;
  }

  /** One siren at a time, the nearest one. It winds down once they've pulled up. */
  private wail(target: THREE.Vector3) {
    let best: Playing | null = null, near = Infinity;
    for (const s of this.playing) {
      if (!s.siren || !s.arriving || !s.lead || (this.waited > PATIENCE && this.waits(s))) continue;
      const d = s.lead.position.distanceTo(target);
      if (d < near) [best, near] = [s, d];
    }
    if (best === (this.siren?.of ?? null)) return;
    this.hush(best ? 0.4 : 1.6);
    if (best) this.siren = { loop: sound.loop('city.siren', { at: best.lead!.position }), of: best };
  }

  private hush(fade: number) {
    this.siren?.loop.stop(fade);
    this.siren = null;
  }

  /** What traffic has to mind: the cars, and (in `guests`) the people. */
  collect(cars: THREE.Object3D[]) {
    const person = (p: Pt) => {
      const obj = (this.dummies[this.guests.length] ??= new THREE.Object3D());
      obj.position.set(p.x, 0, p.y);
      this.guests.push({ obj });
    };
    for (const s of this.playing) s.collect(cars, person);
  }

  /** The streets are out of sight (the City plan is up). */
  silence() {
    this.hush(0.4);
  }
}
