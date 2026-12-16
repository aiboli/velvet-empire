import * as THREE from 'three';
import { sound, type Loop } from '../../audio/engine';
import { closestOnLine, lineLength, pointAlong, right } from '../../plan/geom';
import type { CityPlan, Poly } from '../../plan/types';
import { Geo } from '../kit/geo';
import { BASE_Y } from '../layout';
import { glows } from '../props';
import { tube } from './dockGear';
import { noirMaterials } from './light';
import { beam, dome, shade, tyre } from './masonry';
import { SmokeTrail } from './steam';
import { SURF } from './surface';

/**
 * The Coast Line's train: a black engine with a coal tender, and three maroon coaches. It slows
 * down for Union Station, stands half a minute with its doors open and its safety valve
 * complaining, whistles, and goes. Between midnight and five it runs straight through: the last
 * train out is at 11:52, and everyone here knows it.
 *
 * Models run along x, their front at +x, standing on the rails at y = 0.
 */

const BLACK = 0x24272b, MAROON = 0x5a2020, CREAM = 0xd9c79c, BRASS = 0xb08c4c, IRON = 0x33383d, RED = 0x8f2c22, RAIL_Y = 0.2;
/** Each vehicle: the middle of it behind the front of the train, and half its wheelbase. */
const ENGINE = { back: 4.5, base: 2.4 }, TENDER = { back: 11.2, base: 1.3 };
const COACHES = [17.9, 26.5, 35.1].map(back => ({ back, base: 2.7 }));
/** Doors, along a coach from its middle. */
const DOORS = [-3.15, 3.15];
export const TRAIN_LENGTH = 39.3;
const SPEED = 14, BRAKE = 1.5, PULL = 0.85;
/** How long it stands at the platform (s). */
export const DWELL = 30;
/** Where the middle of a standing train is along the platform (station x). */
const PLATFORM_MIDDLE = -1.2;
const WHEELS = [1.95, 0.45, -1.05], RADIUS = 0.64;

function engine() {
  const g = new Geo({ color: true, surface: true });
  g.surf(SURF.plain);
  // Frames, running boards and the red beam in front.
  g.box(-3.9, 0.72, -0.5, 4.0, 1.02, 0.5, 0x1b1d20);
  for (const s of [-1, 1]) {
    g.box(-1.9, 1.34, s * 0.62, 3.7, 1.42, s * 1.16, BLACK, true);
    g.box(-1.9, 1.3, s * 1.12, 3.7, 1.36, s * 1.18, RED, true);
    for (let x = -1.2; x < 3.6; x += 1.55) beam(g, [x, 1.42, s * 1.08], [x, 2.12, s * 0.72], 0.04, BRASS);
    beam(g, [-1.7, 2.12, s * 0.74], [3.75, 2.12, s * 0.74], 0.045, BRASS);
    // Cylinders over the leading wheels, and the pipe down to them.
    tube(g, [2.75, 0.86, s * 0.98], [3.75, 0.86, s * 0.98], 0.32, 12, BLACK, 0x3a3f44);
    g.box(2.9, 1.1, s * 0.74, 3.6, 1.36, s * 1.12, BLACK);
    beam(g, [3.35, 1.3, s * 0.82], [3.5, 2.3, s * 0.5], 0.14, BLACK);
    // Steps up to the cab.
    for (const y of [0.45, 0.85]) g.box(-3.35, y, s * 0.98, -2.75, y + 0.05, s * 1.22, IRON, true);
    g.box(-3.3, 0.45, s * 1.0, -3.24, 1.3, s * 1.06, IRON);
  }
  g.box(3.95, 0.62, -1.18, 4.12, 1.12, 1.18, RED);
  for (const s of [-0.7, 0.7]) {
    tube(g, [4.1, 0.9, s], [4.34, 0.9, s], 0.09, 8, IRON);
    tube(g, [4.32, 0.9, s], [4.4, 0.9, s], 0.2, 10, IRON);
  }
  // The pilot that moves cows, carts and the odd crate of Moxley's whisky off the line.
  for (let i = -5; i <= 5; i++) beam(g, [4.06, 0.66, i * 0.2], [4.5 - Math.abs(i) * 0.045, 0.12, i * 0.1], 0.06, i % 2 ? RED : 0x7a2620);
  beam(g, [4.28, 0.14, -0.56], [4.28, 0.14, 0.56], 0.06, RED);
  // Boiler, smokebox, and brass bands round it.
  const y = 2.0;
  tube(g, [-1.9, y, 0], [2.85, y, 0], 0.72, 18, 0x2c3a38);
  tube(g, [2.8, y, 0], [3.85, y, 0], 0.76, 18, BLACK, 0x2f3338);
  for (const x of [-1.5, -0.3, 0.9, 2.1]) tube(g, [x, y, 0], [x + 0.07, y, 0], 0.735, 18, BRASS);
  tube(g, [3.84, y, 0], [3.92, y, 0], 0.6, 16, 0x3b4046);
  tube(g, [3.9, y, 0], [3.97, y, 0], 0.13, 8, BRASS);
  for (const [a, b] of [[-0.42, 0], [0, 0.42]]) beam(g, [3.96, y + a, 0], [3.96, y + b, 0], 0.05, IRON);
  // Chimney, sand dome, steam dome, safety valves, whistle and bell.
  g.prism(3.35, 0, y + 0.62, y + 1.42, 0.2, 12, BLACK);
  g.prism(3.35, 0, y + 1.36, y + 1.5, 0.29, 12, BLACK);
  g.prism(3.35, 0, y + 1.5, y + 1.54, 0.2, 10, 0x0a0b0c);
  g.prism(1.9, 0, y + 0.6, y + 0.92, 0.3, 12, 0x2c3a38);
  dome(g, 1.9, 0, y + 0.92, 0.3, 0.24, 0x2c3a38, 12, null, 3);
  g.prism(0.2, 0, y + 0.6, y + 1.0, 0.36, 12, BRASS);
  dome(g, 0.2, 0, y + 1.0, 0.36, 0.3, BRASS, 12, null, 4);
  for (const s of [-0.12, 0.12]) g.prism(-0.9, s, y + 0.66, y + 1.08, 0.06, 7, BRASS);
  g.prism(-1.35, 0.14, y + 0.66, y + 1.0, 0.05, 7, BRASS);
  for (const s of [-0.16, 0.16]) beam(g, [2.65, y + 0.66, s], [2.65, y + 1.06, s], 0.04, BRASS);
  beam(g, [2.65, y + 1.06, -0.18], [2.65, y + 1.06, 0.18], 0.04, BRASS);
  g.cone(2.65, 0, y + 0.78, 0.26, 0.15, 9, BRASS);
  // Headlamp bracket, and number plates nobody can read at speed.
  g.box(3.72, y + 0.72, -0.2, 4.0, y + 1.12, 0.2, BLACK);
  g.box(3.6, y + 1.12, -0.24, 4.06, y + 1.17, 0.24, BRASS, true);
  // The cab.
  g.box(-3.75, 1.02, -1.2, -1.85, 2.05, 1.2, MAROON);
  g.box(-3.76, 1.5, -1.215, -1.84, 1.56, 1.215, BRASS);
  for (const s of [-1, 1]) {
    for (const x of [-3.72, -2.86, -1.93]) g.box(x - 0.05, 2.05, s * 1.12, x + 0.05, 2.9, s * 1.2, MAROON);
    g.box(-3.76, 2.78, s * 1.1, -1.84, 2.92, s * 1.2, MAROON);
  }
  g.box(-1.95, 2.05, -1.12, -1.86, 2.9, 1.12, MAROON);
  for (const s of [-1, 1]) g.box(-1.85, 2.2, s * 0.8, -1.83, 2.75, s * 1.08, 0x11161a);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8 - 0.5) * 1.9, b = ((i + 1) / 8 - 0.5) * 1.9, at = (t: number) => [2.36 + Math.cos(t) * 0.82, Math.sin(t) * 1.62] as const;
    const [ya, za] = at(a), [yb, zb] = at(b);
    g.quad([-4.05, ya, za], [-1.6, ya, za], [-1.6, yb, zb], [-4.05, yb, zb], shade(BLACK, 1.15));
    g.quad([-1.6, ya, za], [-4.05, ya, za], [-4.05, yb, zb], [-1.6, yb, zb], 0x17191b);
    g.tri([-1.62, 2.8, 0], [-1.62, ya, za], [-1.62, yb, zb], MAROON);
    g.tri([-4.0, 2.8, 0], [-4.0, yb, zb], [-4.0, ya, za], 0x17191b);
  }
  // The firebox glows in there, and two men keep it that way.
  g.box(-2.3, 1.2, -0.5, -1.96, 2.2, 0.5, 0x1c1410);
  for (const [x, z, c] of [[-3.05, 0.72, 0x3a5a7a], [-3.25, -0.55, 0x596574]] as const) {
    g.box(x - 0.14, 1.1, z - 0.2, x + 0.14, 2.14, z + 0.2, c);
    g.box(x - 0.1, 2.16, z - 0.1, x + 0.1, 2.42, z + 0.1, 0xc58a62);
    g.prism(x, z, 2.4, 2.5, 0.13, 8, 0x2b2f36);
  }
  // Small wheels, which nobody watches turning.
  for (const s of [-1, 1]) for (const [x, r] of [[3.3, 0.37], [-2.75, 0.42]]) tyre(g, x, r, s * 0.78, r, 0x3c4146, 0.13);
  for (const [x, r] of [[3.3, 0.37], [-2.75, 0.42]]) tube(g, [x, r, -0.8], [x, r, 0.8], 0.07, 6, IRON);
  return g.build();
}

/** A driving wheel: a tyre, a crank boss, a balance weight and spokes. */
function driver() {
  const g = new Geo({ color: true, surface: true });
  g.surf(SURF.plain);
  tyre(g, 0, 0, 0, RADIUS, 0x3f454a, 0.15);
  for (const z of [-0.076, 0.076]) for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    beam(g, [0, 0, z], [Math.cos(a) * (RADIUS - 0.04), Math.sin(a) * (RADIUS - 0.04), z], 0.055, RED);
  }
  tube(g, [0, 0, -0.1], [0, 0, 0.1], 0.14, 10, IRON);
  beam(g, [-0.3, -0.36, 0], [-0.36, 0.3, 0], 0.17, 0x2a2d31);
  tube(g, [0.27, 0, 0.02], [0.27, 0, 0.2], 0.07, 8, BRASS);
  return g.build();
}

/** The rod that couples the driving wheels on one side. */
function rod() {
  const g = new Geo({ color: true, surface: true });
  g.surf(SURF.plain).box(WHEELS[2] - 0.1, -0.06, -0.035, WHEELS[0] + 0.1, 0.06, 0.035, 0xa8adb0, true);
  for (const x of WHEELS) tube(g, [x, 0, -0.05], [x, 0, 0.05], 0.12, 9, 0x8d9396);
  return g.build();
}

function tender() {
  const g = new Geo({ color: true, surface: true });
  g.surf(SURF.plain);
  g.box(-2.25, 0.6, -1.1, 2.2, 0.8, 1.1, 0x1b1d20, true);
  g.box(-2.2, 0.8, -1.18, 2.1, 2.1, 1.18, 0x2c3a38);
  for (const z of [0.98, 1.94]) g.box(-2.21, z, -1.19, 2.11, z + 0.045, 1.19, BRASS);
  g.box(-2.26, 2.1, -1.24, 2.16, 2.18, 1.24, BLACK);
  for (let i = 0; i < 46; i++) {
    const x = -1.95 + ((i * 0.618) % 1) * 3.7, z = -0.9 + ((i * 0.377) % 1) * 1.8, h = 0.5 * (1 - Math.abs(z) * 0.7) * (0.5 + 0.5 * Math.min(1, (x + 2.2) * 0.7)), r = 0.16 + (i % 4) * 0.05;
    g.box(x - r, 2.1, z - r, x + r, 2.18 + h + (i % 3) * 0.05, z + r, i % 3 ? 0x191a1c : 0x232528, true);
  }
  for (const s of [-1, 1]) {
    for (const x of [-1.45, -0.6, 0.75, 1.6]) tyre(g, x, 0.4, s * 0.78, 0.4, 0x3c4146, 0.13);
    for (const x of [-1.02, 1.17]) g.box(x - 0.75, 0.42, s * 0.88, x + 0.75, 0.6, s * 0.98, IRON, true);
    g.box(-2.3, 0.3, s * 0.6 - 0.2, -2.2, 0.95, s * 0.6 + 0.2, IRON);
  }
  return g.build();
}

function coach() {
  const g = new Geo({ color: true, surface: true });
  g.surf(SURF.plain);
  const L = 4.1, W = 1.3;
  g.box(-L, 0.72, -W + 0.06, L, 0.9, W - 0.06, 0x1b1d20, true);
  g.surf(SURF.clap).box(-L, 0.9, -W, L, 1.52, W, MAROON);
  g.surf(SURF.plain).box(-L, 1.52, -W, L, 2.52, W, CREAM);
  for (const [y0, y1, c] of [[1.48, 1.55, BRASS], [2.46, 2.56, MAROON]] as const) g.box(-L - 0.01, y0, -W - 0.015, L + 0.01, y1, W + 0.015, c);
  // A curved roof with a clerestory along it.
  const ring = (t: number) => [2.52 + Math.cos(t) * 0.42, Math.sin(t) * (W + 0.14)] as const;
  for (let i = 0; i < 8; i++) {
    const [ya, za] = ring((i / 8 - 0.5) * Math.PI), [yb, zb] = ring(((i + 1) / 8 - 0.5) * Math.PI);
    g.quad([-L - 0.1, ya, za], [L + 0.1, ya, za], [L + 0.1, yb, zb], [-L - 0.1, yb, zb], 0x3a3f43);
    g.tri([L + 0.1, 2.52, 0], [L + 0.1, yb, zb], [L + 0.1, ya, za], MAROON);
    g.tri([-L - 0.1, 2.52, 0], [-L - 0.1, ya, za], [-L - 0.1, yb, zb], MAROON);
  }
  g.box(-L + 0.5, 2.88, -0.5, L - 0.5, 3.16, 0.5, MAROON);
  g.box(-L + 0.4, 3.16, -0.6, L - 0.4, 3.24, 0.6, 0x3a3f43, true);
  for (let x = -2.6; x < 3; x += 1.3) g.prism(x, 0, 3.24, 3.38, 0.09, 8, IRON);
  for (const s of [-1, 1]) {
    for (const d of DOORS) {
      g.box(d - 0.4, 0.92, s * W, d + 0.4, 2.44, s * (W + 0.02), 0x2d1414);
      g.box(d - 0.33, 1.0, s * (W + 0.02), d + 0.33, 1.5, s * (W + 0.035), MAROON);
      beam(g, [d + 0.25, 1.35, s * (W + 0.07)], [d + 0.25, 1.75, s * (W + 0.07)], 0.035, BRASS);
      for (const [y, o] of [[0.55, 0.2], [0.3, 0.32]]) g.box(d - 0.36, y, s * (W - 0.12), d + 0.36, y + 0.05, s * (W + o - 0.06), IRON, true);
    }
    for (let x = -2.45; x < 2.5; x += 0.82) g.box(x - 0.36, 1.62, s * W, x + 0.36, 2.4, s * (W + 0.02), 0x2d1414);
    for (const x of [-2.75, 2.75]) {
      for (const dx of [-0.55, 0.55]) tyre(g, x + dx, 0.4, s * 0.78, 0.4, 0x3c4146, 0.13);
      g.box(x - 0.95, 0.42, s * 0.88, x + 0.95, 0.6, s * 0.98, IRON, true);
    }
    beam(g, [-1.6, 0.72, s * 1.05], [-0.7, 0.36, s * 1.05], 0.05, IRON);
    beam(g, [-0.7, 0.36, s * 1.05], [0.7, 0.36, s * 1.05], 0.05, IRON);
    beam(g, [0.7, 0.36, s * 1.05], [1.6, 0.72, s * 1.05], 0.05, IRON);
  }
  // Bellows between the coaches.
  for (const s of [-1, 1]) g.box(s * L, 0.95, -0.55, s * (L + 0.22), 2.6, 0.55, 0x1d1f22);
  return g.build();
}

function panes() {
  const w = new Geo();
  for (const s of [-1, 1]) {
    for (let x = -2.45; x < 2.5; x += 0.82) w.box(x - 0.3, 1.68, s * 1.31, x + 0.3, 2.34, s * 1.328, 0xffffff);
    for (const d of DOORS) w.box(d - 0.26, 1.62, s * 1.31, d + 0.26, 2.34, s * 1.328, 0xffffff);
    for (let x = -3.2; x < 3.3; x += 0.64) w.box(x - 0.2, 2.94, s * 0.49, x + 0.2, 3.11, s * 0.515, 0xffffff);
  }
  return w.build();
}

export class CoastLine {
  /** While it stands at the platform: where its doors are, in the city. Empty otherwise. */
  readonly doors: THREE.Vector3[] = [];
  /** Seconds until it goes, while it stands there. */
  left = 0;
  private readonly engine: THREE.Group;
  private readonly tender: THREE.Mesh;
  private readonly wheels: THREE.InstancedMesh;
  private readonly rods: THREE.Mesh[] = [];
  private readonly coaches: THREE.InstancedMesh;
  private readonly windows: THREE.InstancedMesh;
  private readonly smoke = new SmokeTrail(96);
  private readonly group = new THREE.Group();
  private readonly line: Poly;
  private readonly len: number;
  /** Along the line: the middle of the platform. */
  private readonly middle: number;
  /** The front of the train from where it came in, its way along the line, and its speed. */
  private s = -20;
  private dir: 1 | -1 = 1;
  private speed = SPEED;
  private wait: number;
  private phase: 'away' | 'coming' | 'in' | 'going' | 'through' = 'away';
  private turned = 0;
  private breath = 0;
  private hiss = 0;
  private whistled = false;
  private rumble: Loop | null = null;

  constructor(root: THREE.Group, plan: CityPlan, wait: number) {
    const rail = plan.rail!, solid = noirMaterials().solid;
    this.line = rail.line;
    this.len = lineLength(rail.line);
    this.middle = closestOnLine(rail.station!.at, rail.line).at + PLATFORM_MIDDLE;
    this.wait = wait;
    const cast = <T extends THREE.Mesh>(m: T) => {
      m.castShadow = true;
      m.frustumCulled = false;
      return m;
    };
    this.engine = new THREE.Group();
    this.engine.add(cast(new THREE.Mesh(engine(), solid)));
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.3), glows.get(0xfff1c8, 0.6, 2.4));
    lamp.position.set(4.02, 2.92, 0);
    const fire = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.6), glows.get(0xff7a2c, 0.8, 2.2));
    fire.position.set(-2.33, 1.62, 0);
    this.wheels = cast(new THREE.InstancedMesh(driver(), solid, WHEELS.length * 2));
    this.engine.add(lamp, fire, this.wheels);
    const r = rod();
    for (const s of [-1, 1]) {
      const m = cast(new THREE.Mesh(r, solid));
      m.position.z = s * 0.98;
      this.rods.push(m);
      this.engine.add(m);
    }
    this.tender = cast(new THREE.Mesh(tender(), solid));
    this.coaches = cast(new THREE.InstancedMesh(coach(), solid, COACHES.length));
    this.windows = new THREE.InstancedMesh(panes(), glows.get(0xf0b868, 0.05, 0.62), COACHES.length);
    this.windows.frustumCulled = false;
    this.group.name = 'Rustport • Coast Line train';
    this.group.add(this.engine, this.tender, this.coaches, this.windows);
    this.group.visible = false;
    root.add(this.group, this.smoke.mesh);
  }

  silence() {
    this.rumble?.stop(1.5);
    this.rumble = null;
  }

  /** Where a vehicle is, `back` metres behind the front, on two axles so that it takes the bends. */
  private place(m: THREE.Matrix4, back: number, base: number) {
    const at = (b: number) => {
      const d = this.s - b, q = pointAlong(this.line, this.dir > 0 ? Math.max(0, Math.min(this.len, d)) : Math.max(0, Math.min(this.len, this.len - d)));
      return q.p;
    };
    const a = at(back - base), b = at(back + base);
    _x.set(a.x - b.x, 0, a.y - b.y);
    if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
    _x.normalize();
    return m.makeBasis(_x, _y, _z.crossVectors(_x, _y)).setPosition((a.x + b.x) / 2, RAIL_Y, (a.y + b.y) / 2);
  }

  update(dt: number, hour: number) {
    const h = ((hour % 24) + 24) % 24;
    if (this.phase === 'away') {
      this.wait -= dt;
      if (this.wait > 0) return;
      this.s = 2;
      this.speed = SPEED;
      this.whistled = false;
      this.phase = h >= 5 || h < 0.4 ? 'coming' : 'through';
      this.group.visible = true;
    }
    this.rumble ??= sound.loop('city.train', { at: this.engine.position, vol: 0.9 });
    const stop = (this.dir > 0 ? this.middle : this.len - this.middle) + TRAIN_LENGTH / 2, before = this.speed;
    if (this.phase === 'coming') {
      const left = stop - this.s;
      this.speed = Math.min(SPEED, Math.sqrt(Math.max(0, 2 * BRAKE * left)) + 0.05);
      if (left < 70 && !this.whistled) this.whistle(0.8);
      if (left < 0.04) {
        this.s = stop;
        this.speed = 0;
        this.phase = 'in';
        this.left = DWELL;
        this.hiss = 2.4;
        this.whistled = false;
        this.open();
        sound.play('city.steam', { at: this.engine.position });
      }
    } else if (this.phase === 'in') {
      this.left -= dt;
      if (this.left < 2.6 && !this.whistled) this.whistle(1);
      if (this.left <= 0) {
        this.doors.length = 0;
        this.phase = 'going';
        this.hiss = 3;
        sound.play('city.steam', { at: this.engine.position, vol: 0.8 });
      }
    } else this.speed = Math.min(SPEED, this.speed + PULL * dt);
    this.s += this.speed * dt;
    if (this.phase === 'coming' && this.s > stop) this.s = stop;
    if (Math.abs(before - this.speed) > 0.01 || this.phase === 'in') this.rumble?.setVol(0.06 + 0.84 * (this.speed / SPEED), 0.4);
    if (this.s > this.len + TRAIN_LENGTH) {
      this.silence();
      this.phase = 'away';
      this.group.visible = false;
      this.dir = this.dir === 1 ? -1 : 1;
      this.wait = h < 5 ? 70 : 22 + Math.random() * 26;
      return;
    }
    this.pose(dt);
  }

  private whistle(vol: number) {
    this.whistled = true;
    this.hiss = Math.max(this.hiss, 0.9);
    sound.play('city.whistle', { at: this.engine.position, vol });
  }

  private open() {
    this.doors.length = 0;
    for (const { back } of COACHES) for (const d of DOORS) {
      const at = this.s - back + d, q = pointAlong(this.line, this.dir > 0 ? at : this.len - at), n = right(q.dir);
      // The platform is on the town's side of the line, to the right of east.
      this.doors.push(new THREE.Vector3(q.p.x + n.x * 1.3, BASE_Y, q.p.y + n.y * 1.3));
    }
  }

  private pose(dt: number) {
    const { engine: e } = this, inLine = (back: number) => this.s - back > 0.5 && this.s - back < this.len - 0.5;
    this.place(_m, ENGINE.back, ENGINE.base).decompose(e.position, e.quaternion, e.scale);
    e.visible = inLine(ENGINE.back);
    this.place(_m, TENDER.back, TENDER.base).decompose(this.tender.position, this.tender.quaternion, this.tender.scale);
    this.tender.visible = inLine(TENDER.back);
    for (const [i, c] of COACHES.entries()) {
      this.place(_m, c.back, c.base);
      if (!inLine(c.back)) _m.makeScale(0, 0, 0);
      this.coaches.setMatrixAt(i, _m);
      this.windows.setMatrixAt(i, _m);
    }
    this.coaches.instanceMatrix.needsUpdate = this.windows.instanceMatrix.needsUpdate = true;
    // Wheels and rods, a quarter of a turn apart on either side.
    this.turned -= (this.speed * dt) / RADIUS;
    let k = 0;
    for (const s of [-1, 1]) {
      const a = this.turned + (s > 0 ? 0 : Math.PI / 2);
      for (const x of WHEELS) {
        _m.makeRotationZ(a);
        if (s < 0) _m.multiply(_flip);
        this.wheels.setMatrixAt(k++, _m.setPosition(x, RADIUS, s * 0.8));
      }
      const r = this.rods[s < 0 ? 0 : 1];
      // The crank pin sits at +x of a wheel; on the far side the wheel is turned about.
      const b = s > 0 ? a : a + Math.PI;
      r.position.set(Math.cos(b) * 0.27, RADIUS + Math.sin(b) * 0.27, s * 1.0);
    }
    this.wheels.instanceMatrix.needsUpdate = true;
    if (!e.visible) return;

    // Four beats to a turn of the wheels, faster with speed; a lazy breath when it stands.
    const pace = this.speed > 0.3 ? Math.min(9, 1.6 + this.speed * 0.6) : 1.5, work = this.phase === 'going' ? 1 : this.phase === 'in' ? 0.45 : 0.7;
    this.breath += dt * pace;
    e.updateMatrixWorld();
    while (this.breath > 1) {
      this.breath -= 1;
      _v.set(3.35, 3.6, 0).applyMatrix4(e.matrixWorld);
      if (this.phase === 'going' && this.speed < 10) sound.play('city.chuff', { at: e.position, vol: 1 - this.speed * 0.06 });
      this.smoke.puff(_v.x, _v.y, _v.z, 0.4 + 0.24 * work, 3.4 + 2.6 * work, 0.5 + 0.42 * work, 4 + 1.6 * work);
    }
    if (this.hiss > 0) {
      const n = Math.floor(this.hiss * 9) - Math.floor((this.hiss - dt) * 9);
      this.hiss -= dt;
      for (let i = 0; i < n; i++) {
        const s = i % 2 === Math.floor(this.hiss * 9) % 2 ? 1 : -1;
        _v.set(3.3, 0.75, s * 1.5).applyMatrix4(e.matrixWorld);
        this.smoke.puff(_v.x, _v.y, _v.z, 0.5, 1.6, 0.75, 2.1);
      }
    }
  }
}

const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(), _v = new THREE.Vector3();
const _flip = new THREE.Matrix4().makeRotationY(Math.PI);
