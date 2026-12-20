import * as THREE from 'three';

/**
 * Light the street scenes throw about: the sweep of a police beacon, a headlamp's pool on the
 * asphalt, a photographer's flash, the tip of a cigarette. A few instanced batches that never leave
 * the scene, so a bust adds no lights and no shaders to the game (the two point lights that go with
 * it are always there too, see SceneStage).
 *
 * Additive and drawn without fog: black is invisible, so a colour is also its strength.
 */

const MAX = 160;

/** What's left of 1, never less than nothing (a hair over 1 would come out as not a number). */
const left = (x: number) => Math.max(0, 1 - x);

/** Vertex brightness over a flat shape, `at` giving the brightness at (x, z). */
function shade(g: THREE.BufferGeometry, at: (x: number, z: number) => number) {
  const p = g.getAttribute('position'), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) col.fill(Math.max(0, at(p.getX(i), p.getZ(i))), i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** A pool of light, radius 1. */
const disc = () => shade(new THREE.RingGeometry(0.001, 1, 28, 6).rotateX(-Math.PI / 2), (x, z) => left(x * x + z * z) ** 2);

/** The sweep of a turning lamp: a wedge from the middle out along +x, radius 1. */
function wedge() {
  const half = 0.5;
  return shade(new THREE.RingGeometry(0.06, 1, 12, 6, -half, half * 2).rotateX(-Math.PI / 2), (x, z) => {
    const r = Math.hypot(x, z), a = Math.abs(Math.atan2(z, x)) / half;
    return left(r) ** 1.4 * Math.max(0, Math.cos((Math.min(1, a) * Math.PI) / 2)) ** 1.5;
  });
}

/** What a pair of headlamps lights up: from a car's nose out along +x, length 1, width 1 at the far end. */
function beam() {
  const g = new THREE.PlaneGeometry(1, 1, 10, 8).rotateX(-Math.PI / 2).translate(0.5, 0, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (0.34 + 0.66 * p.getX(i)));
  return shade(g, (x, z) => {
    const side = Math.min(1, Math.abs(z) / (0.5 * (0.34 + 0.66 * x)));
    return Math.min(1, x * 7) * left(x) ** 1.2 * Math.max(0, Math.cos((side * Math.PI) / 2));
  });
}

type Shape = 'disc' | 'wedge' | 'beam' | 'lamp';

export class SceneGlow {
  readonly root = new THREE.Group();
  private readonly meshes: Record<Shape, THREE.InstancedMesh>;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const thrown = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const make = (g: THREE.BufferGeometry, mat: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(g, mat, MAX);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // The colour buffer from the start: the shader stays the same from the first frame on.
      for (let i = 0; i < MAX; i++) mesh.setColorAt(i, this.c.setRGB(0, 0, 0));
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      return mesh;
    };
    this.meshes = {
      disc: make(disc(), thrown),
      wedge: make(wedge(), thrown),
      beam: make(beam(), thrown),
      // The lamps themselves: brighter than white, so they bloom.
      lamp: make(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff })),
    };
    for (const k of ['disc', 'wedge', 'beam'] as const) this.meshes[k].renderOrder = 4;
  }

  begin() {
    for (const m of Object.values(this.meshes)) m.count = 0;
  }

  private put(shape: Shape, x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number, color: number, k: number) {
    const mesh = this.meshes[shape];
    if (mesh.count >= MAX || k <= 0.002) return;
    this.m.compose(this.p.set(x, y, z), this.q.setFromAxisAngle(this.up, yaw), this.s.set(sx, sy, sz));
    mesh.setMatrixAt(mesh.count, this.m);
    mesh.setColorAt(mesh.count++, this.c.setHex(color).multiplyScalar(k));
  }

  /** A pool of light on the ground. */
  disc(x: number, y: number, z: number, r: number, color: number, k: number) {
    this.put('disc', x, y, z, 0, r, 1, r, color, k);
  }

  /** The sweep of a turning lamp, pointing along `yaw` (0 = +x). */
  wedge(x: number, y: number, z: number, yaw: number, r: number, color: number, k: number) {
    this.put('wedge', x, y, z, yaw, r, 1, r, color, k);
  }

  /** A pair of headlamps' light on the road, from (x, z) along `yaw`. */
  beam(x: number, y: number, z: number, yaw: number, length: number, width: number, color: number, k: number) {
    this.put('beam', x, y, z, yaw, length, 1, width, color, k);
  }

  /** A lamp: a small lit box, `k` times as bright as its colour. */
  lamp(x: number, y: number, z: number, size: number, color: number, k: number, yaw = 0, wide = 1) {
    this.put('lamp', x, y, z, yaw, size, size, size * wide, color, k);
  }

  end() {
    for (const m of Object.values(this.meshes)) {
      if (!m.count) continue;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.needsUpdate = true;
    }
  }
}
