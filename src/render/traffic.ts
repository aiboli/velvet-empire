import * as THREE from 'three';
import { lineLength, mul, pointAlong } from '../plan/geom';
import type { CityPlan, Poly, Pt } from '../plan/types';
import type { Rng } from '../sim/rng';
import { box, glows, merge, vcMat, xf } from './props';
import { sound, type Loop } from '../audio/engine';
import { CoastLine } from './noir/coastLine';
import { noirMaterials } from './noir/light';
import type { Extra } from './noir/stage';
import { noirCarriage } from './noir/street';
import { StreetLife } from './noir/streetLife';
import type { Fixture } from './noir/frontages';

/**
 * Ambient city motion. Player bookings and their drivers live in render/fleet.ts.
 */

/** Rotation about y that points a model's +x along a map direction. */
export const headingOf = (d: Pt) => Math.atan2(-d.y, d.x);

interface Train {
  group: THREE.Group;
  cars: THREE.Object3D[];
  line: Poly;
  len: number;
  s: number;
  dir: 1 | -1;
  wait: number;
  speed: number;
}

const CAR_GAP = 8.6;

export class Traffic {
  private readonly streetLife?: StreetLife;
  private train: Train | null = null;
  /** Rustport's train stops at Union Station. */
  private readonly coast?: CoastLine;
  /** The train's rumble while it's running (follows the lead car). */
  private rumble: Loop | null = null;

  constructor(root: THREE.Group, plan: CityPlan, rng: Rng, noir = false, fixtures: Fixture[] = [], cast: readonly Extra[] = []) {
    if (plan.id === 'rustport') this.streetLife = new StreetLife(root, plan, fixtures, cast);
    if (cast.length && plan.rail?.station) this.coast = new CoastLine(root, plan, rng.range(3, 12));
    else if (plan.rail) this.train = makeTrain(root, plan.rail.line, rng, noir);
  }

  /** Stops the train's sound (it has gone, or the city is no longer on screen), and the station's. */
  silence() {
    this.rumble?.stop(1.5);
    this.rumble = null;
    this.coast?.silence();
    this.streetLife?.silence();
  }

  get activity() {
    return this.streetLife?.activity;
  }

  /** Metres to the next car ahead, for somebody driving in the streets. */
  gapAhead(p: Pt, dir: Pt) {
    return this.streetLife?.gapAhead(p, dir) ?? Infinity;
  }

  update(dt: number, hour: number, priority: THREE.Object3D[], focus: THREE.Vector3, guests: { obj: THREE.Object3D }[]) {
    this.coast?.update(Math.min(dt, 0.15), hour);
    this.streetLife?.update(Math.min(dt, 0.15), hour, priority, { x: focus.x, y: focus.z }, guests, this.coast);
    const tr = this.train;
    if (!tr) return;
    if (tr.wait > 0) {
      tr.wait -= dt;
      tr.group.visible = false;
      return;
    }
    tr.group.visible = true;
    this.rumble ??= sound.loop('city.train', { at: tr.cars[0].position });
    tr.s += tr.speed * dt;
    const total = tr.len + tr.cars.length * CAR_GAP + 40;
    if (tr.s > total) {
      this.silence();
      tr.s = -40;
      tr.dir = tr.dir === 1 ? -1 : 1;
      tr.wait = 25 + Math.random() * 35;
    }
    tr.cars.forEach((c, i) => {
      let d = tr.s - i * CAR_GAP;
      if (tr.dir < 0) d = tr.len - d;
      const at = pointAlong(tr.line, Math.max(0, Math.min(tr.len, d)));
      c.visible = d > 0 && d < tr.len;
      c.position.set(at.p.x, 0.16, at.p.y);
      c.rotation.y = headingOf(mul(at.dir, tr.dir));
    });
  }
}

/** A cream and blue four-car train with a lit headlamp (maroon and cream, windows lit, in noir). */
function makeTrain(root: THREE.Group, line: Poly, rng: Rng, noir: boolean): Train {
  const group = new THREE.Group();
  const carriage = noir ? noirCarriage() : null;
  const body = carriage?.body ?? merge([
    box(8, 2.2, 2.6, 0xf4efe2, xf(0, 1.55, 0)),
    box(8.02, 0.5, 2.62, 0x2f6fde, xf(0, 1.0, 0)),
    box(7.4, 0.7, 2.64, 0x223047, xf(0, 2.05, 0)),
    box(7.6, 0.25, 2.2, 0xd8d2c4, xf(0, 2.75, 0)),
    box(6.6, 0.45, 2.0, 0x3a3a40, xf(0, 0.35, 0)),
  ]);
  const cars: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(body, carriage ? noirMaterials().solid : vcMat);
    m.castShadow = true;
    if (carriage) m.add(new THREE.Mesh(carriage.windows, glows.get(0xffd890, 0.05, 1.5)));
    if (i === 0) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 0.8), glows.get(0xfff1c8, 0.6, 2.4));
      lamp.position.set(4.02, 1.2, 0);
      m.add(lamp);
    }
    group.add(m);
    cars.push(m);
  }
  root.add(group);
  return { group, cars, line, len: lineLength(line), s: -40, dir: 1, wait: rng.range(3, 12), speed: 15 };
}
