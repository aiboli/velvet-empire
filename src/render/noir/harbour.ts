import * as THREE from 'three';
import type { Pt } from '../../plan/types';
import type { V3 } from '../kit/geo';
import { BASE_Y } from '../layout';
import { xf } from '../props';
import { tags } from './light';
import type { NoirParts } from './parts';
import { SURF } from './surface';

const IRON = 0x303438;
const BRASS = 0xa97d41;
const RUST = 0x803e2d;

/** A square steel section between two points in the current local frame. */
function strut(p: NoirParts, a: V3, b: V3, width: number, color: number) {
  const g = p.solid;
  const frame = g.matrix!;
  const v = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  const half = v.length() / 2;
  const m = new THREE.Matrix4().makeRotationFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()),
  );
  m.setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  const r = width / 2;
  g.at(m.premultiply(frame)).box(-r, -half, -r, r, half, r, color, true);
  g.at(frame);
}

/** Riveted portal crane. The jib and the braced legs are open, leaving sight lines to the road. */
export function dockCrane(p: NoirParts, at: Pt, rotation: number, color: number) {
  p.at(xf(at.x, BASE_Y, at.y, rotation));
  const g = p.solid.surf(SURF.plain);
  for (const side of [-1, 1]) {
    const x = side * 2.8;
    g.box(x - 0.52, 0, -3.1, x + 0.52, 0.69, 3.1, IRON);
    for (const z of [-2.3, 2.3]) {
      strut(p, [x, 0.5, z], [x, 12, z * 0.62], 0.46, color);
      strut(p, [x, 1.1, z], [x, 6.5, -z * 0.8], 0.16, color);
      strut(p, [x, 6.5, z * 0.8], [x, 12, -z * 0.62], 0.16, color);
    }
    g.box(x - 0.31, 6.25, -2, x + 0.31, 6.6, 2, IRON);
    const s = side * 0.82;
    for (const y of [13.1, 14.5]) g.box(s - 0.13, y, -6.5, s + 0.13, y + 0.2, 21, color, true);
    for (let i = 0; i < 14; i++) {
      const z = -6.45 + i * 1.95;
      strut(p, [s, i % 2 ? 14.5 : 13.2, z], [s, i % 2 ? 13.2 : 14.5, z + 1.95], 0.14, color);
    }
    strut(p, [s, 14.6, 0], [s, 19.2, -1.2], 0.28, color);
    for (const z of [-6.3, 11, 20.8]) strut(p, [s, 19.1, -1.2], [s, 14.6, z], 0.072, IRON);
    strut(p, [s, 13.2, 16], [s, 5.2, 16], 0.055, IRON);
  }
  g.box(-3.65, 11.8, -2.35, 3.65, 12.7, 2.35, color, true);
  g.prism(0, 0, 12.7, 13.24, 2.1, 16, IRON);
  g.box(-1.6, 12.8, -6.6, 1.6, 15.1, -3.5, IRON, true);
  g.box(-1.22, 4.8, 15.56, 1.22, 5.4, 16.44, BRASS, true);
  g.box(1.03, 12.7, -0.8, 3.28, 15, 1.83, IRON);
  g.box(0.95, 14.95, -0.91, 3.38, 15.08, 1.96, color);
  p.lit(1.01, 13.53, -0.68, 3.31, 14.74, 1.86, 0xf6bf78, tags.lamp(0.45));
  for (const x of [1.05, 2.16, 3.25]) g.box(x - 0.05, 13.45, 1.85, x + 0.05, 14.8, 1.89, IRON);
  p.lit(-0.16, 14.74, 20.63, 0.16, 15.06, 20.95, 0xff2514, tags.beacon(0.1, 2.3));
  g.box(-1, 14.5, 20.6, 1, 14.76, 21, color);
  p.at(null);
}

/** Timber export crates and stacked steel lockboxes with doors and bands. */
export function dockCargo(p: NoirParts, at: Pt, rotation: number, levels: number, color: number) {
  p.at(xf(at.x, BASE_Y, at.y, rotation));
  const g = p.solid;
  for (let i = 0; i < levels; i++) {
    const y = i * 2.32;
    const wood = i === levels - 1 && (Math.floor(at.x) & 1) === 0;
    const tint = wood ? 0x95714c : color;
    g.surf(wood ? SURF.wood : SURF.corrugated).box(-2.91, y, -1.13, 2.91, y + 2.29, 1.13, tint);
    g.surf(SURF.plain);
    for (const x of [-2.9, -1.48, 0, 1.48, 2.9]) g.box(x - 0.055, y, -1.16, x + 0.055, y + 2.32, 1.16, wood ? 0x604531 : IRON);
    for (const side of [-1, 1]) {
      const z = side * 1.16;
      g.box(-2.95, y + 2.16, z - 0.03, 2.95, y + 2.3, z + 0.03, IRON);
      if (wood) {
        for (const x of [-2.9, 0]) strut(p, [x, y + 0.09, z], [x + 2.9, y + 2.19, z], 0.13, 0xbb975c);
      } else {
        g.box(-2.61, y + 1.45, z - 0.02, -1.8, y + 1.87, z + 0.02, 0xdbbf89);
        for (const s of [-0.18, 0.18]) g.box(side * 2.96 - 0.04, y + 0.15, s - 0.04, side * 2.96 + 0.04, y + 2.14, s + 0.04, 0x999084);
      }
    }
  }
  p.at(null);
}

/** A four-faced clock in Founders Circle and a salvaged admiralty anchor by the docks. */
export function monument(p: NoirParts, center: Pt, radius: number) {
  p.at(xf(center.x, 0.33, center.y));
  const g = p.solid;
  const large = radius > 4;
  for (let i = 0; i < 3; i++) {
    const r = (large ? 2.4 : 1.3) - i * 0.21;
    g.surf(SURF.stone).prism(0, 0, i * 0.27, i * 0.27 + 0.27, r, 12, 0x999282);
  }
  g.surf(SURF.plain);
  if (large) {
    const copper = 0x44695f;
    g.surf(SURF.stone).box(-1.13, 0.81, -1.13, 1.13, 5.3, 1.13, 0xb09f83);
    g.surf(SURF.plain);
    for (const x of [-1.12, 1.12]) for (const z of [-1.12, 1.12]) {
      g.box(x - 0.14, 0.8, z - 0.14, x + 0.14, 5.56, z + 0.14, copper);
    }
    g.box(-1.45, 4.85, -1.45, 1.45, 5.18, 1.45, BRASS, true);
    g.box(-1.29, 5.18, -1.29, 1.29, 7.76, 1.29, copper);
    g.box(-1.45, 7.76, -1.45, 1.45, 7.96, 1.45, BRASS, true);
    g.cone(0, 0, 7.96, 1.45, 1.91, 4, copper, Math.PI / 4);
    g.prism(0, 0, 9.15, 10.2, 0.075, 6, BRASS);
    for (let k = 0; k < 4; k++) {
      p.at(xf(center.x, 0.33, center.y, k * Math.PI / 2));
      p.lit(-1, 5.48, 1.29, 1, 7.48, 1.31, 0xf2d398, tags.lamp(0.3));
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        const x = 0.83 * Math.sin(a), y = 6.48 + 0.83 * Math.cos(a);
        g.box(x - 0.054, y - 0.065, 1.31, x + 0.054, y + 0.065, 1.335, IRON);
      }
    }
    p.at(xf(center.x, 0.33, center.y));
    for (let i = 0; i < 8; i++) {
      const x = Math.sin(i * Math.PI / 4) * 4.1, z = Math.cos(i * Math.PI / 4) * 4.1;
      g.prism(x, z, 0, 0.55, 0.24, 8, IRON);
      p.lit(x - 0.15, 0.55, z - 0.15, x + 0.15, 0.74, z + 0.15, 0xffd696, tags.lamp(i / 8));
    }
  } else {
    g.prism(0, 0, 0.8, 4.3, 0.2, 8, RUST);
    g.box(-1.12, 3.35, -0.14, 1.12, 3.58, 0.14, IRON);
    for (const s of [-1, 1]) {
      strut(p, [0, 0.96, 0], [s * 1.15, 1.35, 0], 0.31, RUST);
      strut(p, [s * 1.15, 1.35, 0], [s * 1.66, 2.14, 0], 0.3, RUST);
    }
    for (let i = 0; i < 8; i++) {
      const ring = (a: number): V3 => [0.36 * Math.sin(a), 4.57 + 0.36 * Math.cos(a), 0];
      strut(p, ring(i * Math.PI / 4), ring((i + 1) * Math.PI / 4), 0.13, IRON);
    }
  }
  p.emit(0, 1, 0, { color: 0xffc478, tag: tags.lamp(0.18), pool: radius + 2, power: 0.65, halo: 0 });
  p.at(null);
}

/** All eight hands share a draw call. Their pivots are at the centre of each dial. */
export function towerClock(root: THREE.Group, center: Pt) {
  const shape = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ color: 0x151c20 }), 8);
  mesh.position.set(center.x, 6.81, center.y);
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  root.add(mesh);
  const rotation = new THREE.Matrix4(), local = new THREE.Matrix4();
  const pivot = new THREE.Matrix4().makeTranslation(0, 0, 1.35);
  const size = new THREE.Vector3();
  let previous = -1;
  return (hour: number) => {
    const minute = Math.floor(hour * 60);
    if (minute === previous) return;
    previous = minute;
    for (let side = 0; side < 4; side++) {
      for (const hand of [0, 1]) {
        const angle = -2 * Math.PI * minute / (hand ? 60 : 720);
        rotation.makeRotationZ(angle).scale(size.set(hand ? 0.065 : 0.1, hand ? 0.74 : 0.52, 0.05));
        local.makeRotationY(side * Math.PI / 2).multiply(pivot).multiply(rotation);
        mesh.setMatrixAt(2 * side + hand, local);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}
