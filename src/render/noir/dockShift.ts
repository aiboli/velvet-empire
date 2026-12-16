import * as THREE from 'three';
import type { Pt } from '../../plan/types';
import { Geo } from '../kit/geo';
import { BASE_Y } from '../layout';
import { noirMaterials } from './light';
import { PedestrianBatch } from './pedestrians';
import { PIER } from './quayHouse';

// The two porters keep opposite sides of the 2.5 m aisle between stacked crates.
// A case changes lanes on the end rollers while both porters return empty.
const PERIOD = 24, LAG = 3.6;
const REACH = 0.49, HEIGHT = 0.99, DROP = 0.53;
const REST = PIER.roller + 0.25;
const CROUCH = (HEIGHT - REST) / DROP;

function ease(t: number, start: number, end: number) {
  const s = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return s * s * (3 - 2 * s);
}

// Constant speed between short acceleration and braking ramps.
function travel(t: number, start: number, end: number) {
  const span = end - start, ramp = 0.52;
  const d = Math.max(0, Math.min(span, t - start));
  const tail = span - d;
  const s = d < ramp ? d * d / (2 * ramp) :
    tail < ramp ? span - ramp - tail * tail / (2 * ramp) : d - ramp / 2;
  return s / (span - ramp);
}

function porter(id: number, t: number, at: Pt) {
  const direction = id === 0 ? 1 : -1;
  const loaded = travel(t, 3.45, 12);
  const empty = travel(t, 15.55, 22.5);
  const lane = PIER.berth - PIER.hall - 2 * REACH;
  const start = id === 0 ? PIER.hall + REACH : PIER.berth - REACH;
  const z = start + direction * lane * (loaded - empty);
  const y = BASE_Y + PIER.deck * ease(z, PIER.threshold - 0.16, PIER.threshold);
  // Turn outwards so the raised case never swings across the other porter's path.
  const turn = ease(t, 1.9, 3.45) - ease(t, 14, 15.55);
  const yaw = Math.PI * (turn + id - 1);
  const bend = CROUCH * (ease(t, 0.1, 0.78) - ease(t, 1, 1.86) + ease(t, 12, 12.8) - ease(t, 13.1, 13.95));
  const carry = ease(t, 0, 0.8) - ease(t, 13, 13.7);
  const stride = (loaded + empty) * lane * 5.3;
  const walk = 0.75 * (ease(t, 3.45, 4.02) - ease(t, 11.43, 12)) + ease(t, 15.55, 16.12) - ease(t, 21.93, 22.5);
  return { id, x: at.x - direction * PIER.lane, y, z: at.y + z, yaw, stride, walk, bend, carry, scale: 1 };
}

/** Footprint matches the two-handed grip of the dock rig. Use real slats and iron strapping
 * so the grain stays with the case as it turns, even under the pier lights. */
function cargo() {
  const g = new Geo({ color: true, surface: true });
  g.box(-0.316, -0.247, -0.229, 0.316, 0.247, 0.229, 0x784329, true);
  for (let n = 0; n < 4; n++) {
    const x = -0.315 + n * 0.158;
    const wood = n % 2 ? 0xd49e5c : 0xba8148;
    g.box(x, -0.243, -0.237, x + 0.152, 0.247, 0.237, wood);
  }
  for (const s of [-1, 1]) {
    const x = s * 0.208;
    g.box(x - 0.021, -0.25, -0.24, x + 0.021, 0.25, 0.24, 0x333238, true);
    g.box(-0.126, -0.06, s * 0.237, 0.126, 0.088, s * 0.24, 0xf7e8ae);
  }
  return g.build();
}

export class DockShift {
  private readonly crew: PedestrianBatch;
  private readonly cases = new THREE.InstancedMesh(cargo(), noirMaterials().solid, 2);
  private readonly pose = new THREE.Matrix4();
  private time = 9;

  constructor(root: THREE.Group, private readonly at: Pt) {
    this.crew = new PedestrianBatch(root, 2, 'dock');
    this.cases.name = 'Rustport • quay freight';
    this.cases.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cases.boundingSphere = new THREE.Sphere(new THREE.Vector3(at.x, 1, at.y + 10), 6.5);
    this.cases.castShadow = this.cases.receiveShadow = true;
    root.add(this.cases);
  }

  update(dt: number, hour: number) {
    // The port works around the clock, with the fastest turnaround on the morning shift.
    const rush = ease(hour, 4, 6) - ease(hour, 13, 18);
    this.time = (this.time + dt * (0.88 + 0.19 * rush)) % (2 * PERIOD);
    const porters = [porter(0, this.time % PERIOD, this.at), porter(1, (this.time + PERIOD - LAG) % PERIOD, this.at)];
    this.crew.begin();
    for (const person of porters) this.crew.draw(person);
    this.crew.end();

    // Follow each physical case through a round trip. The second case starts half a
    // round trip later. Neither cargo nor workers snap back when the clock wraps.
    for (let i = 0; i < 2; i++) {
      const cycle = (this.time + i * PERIOD) % (2 * PERIOD);
      const inbound = cycle >= PERIOD + LAG;
      const elapsed = inbound ? cycle - PERIOD - LAG : cycle;
      const person = porters[inbound ? 1 : 0];
      if (elapsed >= 0.8 && elapsed <= 13) {
        const { yaw, x, y, z, bend } = person;
        this.pose.makeRotationY(yaw).setPosition(x + REACH * Math.sin(yaw), y + HEIGHT - DROP * bend, z + REACH * Math.cos(yaw));
      } else {
        const deposited = elapsed > 13;
        const berth = inbound !== deposited;
        const transfer = ease(elapsed, 15.65, 18.45);
        const x = this.at.x + (inbound ? 1 : -1) * PIER.lane * (1 - 2 * transfer);
        this.pose.makeRotationY(berth ? 0 : Math.PI).setPosition(x, BASE_Y + REST + (berth ? PIER.deck : 0), this.at.y + (berth ? PIER.berth : PIER.hall));
      }
      this.cases.setMatrixAt(i, this.pose);
    }
    this.cases.instanceMatrix.needsUpdate = true;
  }
}
