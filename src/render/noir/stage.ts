import * as THREE from 'three';
import type { Geo } from '../kit/geo';
import type { CivicSigns } from './civicSigns';
import { NoirParts } from './parts';

/** Someone who belongs to a place: a doorman, a newsboy, a customer on a stool. */
export interface Extra {
  /** In the city, on the ground they stand or sit on. */
  at: THREE.Vector3;
  yaw: number;
  act: 'stand' | 'sit' | 'read' | 'sell' | 'shine' | 'carry' | 'look';
  /** The hours they're about; all day if left out. */
  hours?: readonly [from: number, to: number];
  coat: number;
}

/**
 * Where a one-of-a-kind building is put up: its own solid parts (so it can be pointed at), with its
 * windows, lights, lettering and cloth in the city's own batches, and the people who come with it.
 * Local space: x along the site's own axis, z towards the front, the pavement at y = 0.
 */
export class Stage {
  readonly p: NoirParts;
  readonly g: Geo;

  constructor(private readonly m: THREE.Matrix4, city: NoirParts, readonly signs: CivicSigns, private readonly cast: Extra[]) {
    this.p = new NoirParts(city).at(m);
    this.g = this.p.solid;
    signs.geo.at(m);
  }

  /** Writes something at (x, y, z), turned by `turn` about the vertical. */
  put(x: number, y: number, z: number, turn: number, write: () => void) {
    const m = new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z).premultiply(this.m);
    this.p.at(m);
    this.signs.geo.at(m);
    write();
    this.p.at(this.m);
    this.signs.geo.at(this.m);
  }

  /** Someone at (x, y, z), facing `yaw` (0 = towards the front, π/2 = +x). */
  person(x: number, y: number, z: number, yaw: number, act: Extra['act'], hours?: readonly [number, number]) {
    const at = new THREE.Vector3(x, y, z).applyMatrix4(this.m), f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(this.m);
    this.cast.push({ at, yaw: Math.atan2(f.x, f.z), act, hours, coat: this.cast.length * 5 + 3 });
  }

  /** A local point, in the city. */
  world(x: number, y: number, z: number) {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.m);
  }

  /** Done: nothing written after this belongs here. */
  close() {
    this.p.at(null);
    this.signs.geo.at(null);
  }
}
