import * as THREE from 'three';
import type { Dial } from './parts';

/** The hands of every public clock in town, moved once a minute in a single draw. */
export function clockHands(root: THREE.Group, dials: readonly Dial[]) {
  const shape = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ color: 0x151c20 }), dials.length * 2);
  mesh.name = 'Rustport • clock hands';
  // They're all over town.
  mesh.frustumCulled = false;
  root.add(mesh);
  const faces = dials.map(({ at, n }) => new THREE.Matrix4().makeRotationY(Math.atan2(n.x, n.z)).setPosition(at.x + n.x * 0.03, at.y, at.z + n.z * 0.03));
  const local = new THREE.Matrix4(), size = new THREE.Vector3();
  let previous = -1;
  return (hour: number) => {
    const minute = Math.floor(hour * 60);
    if (minute === previous) return;
    previous = minute;
    dials.forEach(({ r }, i) => {
      for (const hand of [0, 1]) {
        const angle = (-2 * Math.PI * minute) / (hand ? 60 : 720);
        local.makeRotationZ(angle).scale(size.set(r * (hand ? 0.07 : 0.11), r * (hand ? 0.8 : 0.56), 0.05)).premultiply(faces[i]);
        mesh.setMatrixAt(2 * i + hand, local);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
