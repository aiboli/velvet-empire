import * as THREE from 'three';
import { Geo } from '../kit/geo';
import { noirMaterials } from './light';

/** Local front is +z. The origin follows the hips on the ground. Actions blend from 0 to 1. */
export interface PedestrianPose {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  stride: number;
  walk: number;
  sit?: number;
  paper?: number;
  reach?: number;
  carry?: number;
  bend?: number;
}

const coats = [0xb7936b, 0x68798e, 0x9a4e3b, 0x576f68, 0x705966, 0xd1b58a, 0x53545e].map(c => new THREE.Color(c));
const shirts = [0xb19367, 0x899ca3, 0xaa6b4e].map(c => new THREE.Color(c));
/** Uniforms are painted as they are, brass and all. */
const uniform = [new THREE.Color(0xffffff)];
const NAVY = 0x2c3a58, NAVY_DARK = 0x1d2740, BRASS = 0xd9b25c;
/** The same seven people in the sunnier cities, where nobody wears a hat to the office. */
const jackets = [0xf2b56b, 0x5aa9e6, 0xd9534a, 0x4fbf9f, 0x9b7fe0, 0xf7f3ea, 0x343847].map(c => new THREE.Color(c));
/** Who a batch draws: people in coats, the porters on the quay, the police, or people in the other cities. */
export type Wardrobe = 'dock' | 'police' | 'pop';
const skin = [0xf2c59c, 0xaf7555, 0xe0a47c, 0xd2966d, 0x90563a].map(c => new THREE.Color(c));
const down = new THREE.Vector3(0, -1, 0);
const mix = THREE.MathUtils.lerp;
const plain = () => new Geo({ color: true, surface: true });

/** A police tunic: brass buttons, a badge, a white belt that can be seen from across the street. */
function tunic() {
  const g = plain();
  g.box(-0.182, 0.76, -0.128, 0.182, 1.02, 0.134, NAVY, true);
  g.box(-0.176, 1, -0.128, 0.176, 1.4, 0.137, NAVY, true);
  g.box(-0.186, 0.97, -0.134, 0.186, 1.026, 0.143, 0xe4e0d4);
  g.box(-0.03, 0.972, 0.14, 0.03, 1.024, 0.15, BRASS);
  g.box(-0.1, 1.38, -0.11, 0.1, 1.43, 0.08, NAVY_DARK);
  for (const y of [1.08, 1.17, 1.26, 1.35]) g.box(-0.012, y, 0.136, 0.012, y + 0.024, 0.146, BRASS);
  g.box(0.06, 1.24, 0.136, 0.118, 1.31, 0.148, BRASS);
  for (const s of [-1, 1]) g.box(s * 0.12, 1.39, -0.06, s * 0.2, 1.412, 0.06, BRASS);
  return g;
}

/** A peaked cap with a badge on it. */
function peakedCap() {
  const g = plain();
  g.box(-0.064, -0.021, -0.057, 0.064, 0.089, 0.069, 0xdebda9);
  g.box(-0.104, 0.053, -0.096, 0.104, 0.275, 0.116, 0xffffff, true);
  g.box(-0.111, 0.108, -0.111, 0.111, 0.25, -0.055, 0x3d302c);
  g.box(-0.027, 0.132, 0.114, 0.027, 0.189, 0.146, 0xe4c8b7);
  g.prism(0, 0.005, 0.25, 0.315, 0.135, 10, NAVY_DARK);
  g.prism(0, 0.012, 0.31, 0.385, 0.186, 10, NAVY);
  g.box(-0.1, 0.245, 0.09, 0.1, 0.27, 0.222, 0x0e1016, true);
  g.box(-0.028, 0.3, 0.17, 0.028, 0.37, 0.2, BRASS);
  return g;
}

/** A short jacket over a light shirt, for warmer evenings. */
function blouson() {
  const g = plain();
  g.box(-0.172, 0.8, -0.12, 0.172, 1.02, 0.126, 0x2f3c5e, true);
  g.box(-0.184, 0.93, -0.132, 0.184, 1.39, 0.137, 0xffffff, true);
  g.box(-0.188, 0.9, -0.136, 0.188, 0.97, 0.141, 0xd2d2d8);
  g.tri([0, 1.12, 0.139], [0.1, 1.392, 0.139], [-0.1, 1.392, 0.139], 0xfff6e8);
  g.box(-0.13, 1.36, -0.14, 0.13, 1.425, 0.03, 0xe6e6ec);
  return g;
}

/** Hair, and no hat. */
function bareHead() {
  const g = plain();
  g.box(-0.064, -0.021, -0.057, 0.064, 0.089, 0.069, 0xdebda9);
  g.box(-0.104, 0.053, -0.096, 0.104, 0.303, 0.116, 0xffffff, true);
  g.box(-0.118, 0.1, -0.122, 0.118, 0.32, -0.04, 0x4a3430, true);
  g.box(-0.12, 0.266, -0.118, 0.12, 0.362, 0.126, 0x553b34, true);
  g.box(-0.027, 0.132, 0.114, 0.027, 0.189, 0.146, 0xe4c8b7);
  return g;
}

function jacket(dock: boolean) {
  const g = plain();
  g.box(-0.178, 0.72, -0.125, 0.178, 1.04, 0.13, dock ? 0x596574 : 0xe4d8c9, true);
  g.box(-0.174, 1, -0.126, 0.174, 1.39, 0.135, 0xffffff, true);
  g.box(-0.18, 0.976, -0.13, 0.18, 1.023, 0.139, 0x45372f);
  if (dock) {
    g.box(-0.145, 1.02, 0.13, 0.145, 1.23, 0.141, 0x596574);
    for (const x of [-0.121, 0.084]) g.box(x, 1.02, -0.134, x + 0.037, 1.398, 0.143, 0x424856);
  } else {
    // Double-breasted topcoat with contrasting lapels and a turned-up collar.
    g.box(-0.139, 1.34, -0.148, 0.139, 1.44, 0.079, 0xa6978a);
    for (const s of [-1, 1]) {
      g.tri([0, 1.14, 0.137], [s * 0.123, 1.39, 0.137], [s * 0.038, 1.39, 0.14], 0x5a4c43);
      if (s < 0) g.tri([0, 1.14, 0.137], [-0.038, 1.39, 0.14], [-0.123, 1.39, 0.137], 0x5a4c43);
      for (const y of [1.063, 1.146]) g.face('+z', 0.058 * s - 0.013, 0.058 * s + 0.013, y, y + 0.025, 0.14, 0x473529);
    }
  }
  return g;
}

function head(dock: boolean) {
  const g = plain();
  g.box(-0.064, -0.021, -0.057, 0.064, 0.089, 0.069, 0xdebda9);
  g.box(-0.104, 0.053, -0.096, 0.104, 0.303, 0.116, 0xffffff, true);
  g.box(-0.111, 0.108, -0.111, 0.111, 0.276, -0.055, 0x503e39);
  g.box(-0.027, 0.132, 0.114, 0.027, 0.189, 0.146, 0xe4c8b7);
  if (dock) {
    g.prism(0, 0, 0.24, 0.347, 0.153, 8, 0x404653);
    g.box(-0.116, 0.239, 0.075, 0.116, 0.268, 0.205, 0x302d2d, true);
  } else {
    g.prism(0, 0, 0.254, 0.285, 0.213, 10, 0x584944);
    g.prism(0, 0, 0.285, 0.335, 0.159, 8, 0x2f292a);
    g.prism(0, 0, 0.335, 0.41, 0.147, 8, 0x705f52);
  }
  return g;
}

/** A centre fold, a heavy masthead and two columns of print readable from either side. */
function eveningEdition() {
  const g = plain();
  for (const s of [-1, 1]) {
    g.at(new THREE.Matrix4().makeRotationY(s * 0.21));
    g.box(0, -0.137, -0.006, s * 0.286, 0.265, 0.006, 0xefdfba, true);
    for (const side of ['+z', '-z'] as const) {
      const ink = (left: number, right: number, bottom: number, top: number, color = 0x544942) => {
        g.face(side, s > 0 ? left : -right, s > 0 ? right : -left, bottom, top, side === '+z' ? 0.007 : -0.007, color);
      };
      ink(0.015, 0.269, 0.198, 0.239, 0x312b27);
      ink(0.015, 0.269, 0.174, 0.184);
      ink(0.015, 0.132, 0.032, 0.157, s > 0 ? 0x695248 : 0x46464a);
      for (let i = 0; i < 9; i++) {
        const y = 0.143 - i * 0.03;
        ink(0.15, 0.268, y, y + 0.01);
        if (i > 4) ink(0.015, 0.132, y, y + 0.01);
      }
    }
  }
  return g;
}

/** Every joint of a given type shares one instanced draw across the crowd. */
export class PedestrianBatch {
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly body: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private readonly legs: THREE.InstancedMesh;
  private readonly boots: THREE.InstancedMesh;
  private readonly sleeves: THREE.InstancedMesh;
  private readonly hands: THREE.InstancedMesh;
  private readonly papers?: THREE.InstancedMesh;
  private readonly origin = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly world = new THREE.Matrix4();
  private readonly vector = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly palette: THREE.Color[];

  constructor(root: THREE.Group, count: number, style?: Wardrobe, material: THREE.Material = noirMaterials().solid) {
    const dock = style === 'dock', police = style === 'police', pop = style === 'pop';
    this.palette = dock ? shirts : police ? uniform : pop ? jackets : coats;
    const batch = (g: Geo, copies = 1, tint = false) => {
      const n = count * copies;
      const mesh = new THREE.InstancedMesh(g.build(), material, n);
      if (tint) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.castShadow = true;
      // The visible population and its bounds change every frame.
      mesh.frustumCulled = false;
      root.add(mesh);
      this.meshes.push(mesh);
      return mesh;
    };
    this.body = batch(police ? tunic() : pop ? blouson() : jacket(dock), 1, true);
    this.body.name = 'Rustport • people';
    this.heads = batch(police ? peakedCap() : pop ? bareHead() : head(dock), 1, true);
    const leg = plain(), shoe = plain(), sleeve = plain(), glove = plain();
    leg.box(-0.073, -1.023, -0.076, 0.073, 0.04, 0.076, dock ? 0x384252 : police ? NAVY_DARK : pop ? 0x3a4a78 : 0x39363a, true);
    shoe.box(-0.072, 0, -0.079, 0.072, 0.116, 0.173, 0x271e1b, true);
    sleeve.box(-0.056, -1.034, -0.056, 0.056, 0.09, 0.056, police ? NAVY : 0xf2ede3, true);
    glove.box(-0.045, -0.058, -0.051, 0.045, 0.058, 0.051, dock ? 0xb48254 : police ? 0xe4e0d4 : pop ? 0xd2a284 : 0x503a2d, true);
    this.legs = batch(leg, 4);
    this.boots = batch(shoe, 2);
    this.sleeves = batch(sleeve, 4, true);
    this.hands = batch(glove, 2);
    if (!style || pop) this.papers = batch(eveningEdition());
  }

  begin() {
    for (const mesh of this.meshes) mesh.count = 0;
  }

  private put(mesh: THREE.InstancedMesh, tint?: THREE.Color) {
    const i = mesh.count++;
    mesh.setMatrixAt(i, this.world.multiplyMatrices(this.origin, this.local));
    if (tint) mesh.setColorAt(i, tint);
  }

  private limb(mesh: THREE.InstancedMesh, x: number, y: number, z: number, tx: number, ty: number, tz: number, tint?: THREE.Color) {
    const v = this.vector.set(tx - x, ty - y, tz - z);
    const length = v.length();
    this.rotation.setFromUnitVectors(down, v.normalize());
    this.local.makeRotationFromQuaternion(this.rotation).scale(v.set(1, length, 1)).setPosition(x, y, z);
    this.put(mesh, tint);
  }

  draw({ id, x, y, z, yaw, scale, stride, walk, sit = 0, bend = 0, carry = 0, paper = 0, reach = 0 }: PedestrianPose) {
    // A full house.
    if (this.body.count >= this.body.instanceMatrix.count) return;
    const color = this.palette[id % this.palette.length];
    this.origin.makeRotationY(yaw).scale(this.vector.setScalar(scale)).setPosition(x, y, z);
    // The hem meets a 52 cm seat, even for a shorter reader. The hips move back during a lift.
    const hipY = mix(0.81, 0.52 / scale + 0.09, sit) - 0.39 * bend;
    const hipZ = -0.255 * bend;
    const lean = 0.63 * bend + 0.072 * sit + 0.08 * reach;
    const c = Math.cos(lean), s = Math.sin(lean);
    this.local.makeRotationX(lean).setPosition(0, hipY - 0.81 * c, hipZ - 0.81 * s);
    this.put(this.body, color);
    this.local.makeRotationX(lean * 0.64 + 0.26 * paper + 0.12 * reach)
      .setPosition(0, hipY + 0.58 * c + 0.013 * walk * Math.cos(2 * stride), hipZ + 0.58 * s);
    this.put(this.heads, skin[id % skin.length]);

    const swing = walk * Math.sin(stride);
    const step = walk * Math.cos(stride);
    const shoulderY = hipY + 0.505 * c;
    const shoulderZ = hipZ + 0.505 * s;
    const readY = hipY + 0.291;
    for (let side = -1; side <= 1; side += 2) {
      // Feet stay over the same spot while the hips settle back onto the bench.
      const footY = 0.104 * Math.max(0, step * side);
      const footZ = 0.26 * swing * side + 0.54 * sit / scale;
      const legX = side * 0.103;
      const kneeY = mix((hipY + 0.082 + footY) / 2, hipY, sit + bend);
      const kneeZ = mix(0.04 + footZ * 0.5 + footY, 0.415 / scale, sit) + 0.086 * bend;
      this.limb(this.legs, legX, hipY, hipZ, legX, kneeY, kneeZ);
      this.limb(this.legs, legX, kneeY, kneeZ, legX, 0.082 + footY, footZ);
      this.local.makeTranslation(legX, footY, footZ);
      this.put(this.boots);

      // Counter-swing the arms, then open the elbows to reach around a crate or take the paper.
      const take = side < 0 ? reach : 0;
      const arm = -swing * side;
      const handX = side * (mix(0.226, 0.158, sit) + 0.121 * carry + 0.072 * Math.sin(Math.PI * carry));
      let handY = mix(hipY - 0.059 + 0.065 * arm * arm, hipY + 0.152, sit);
      let handZ = mix(0.09 + 0.221 * arm, 0.329, sit);
      handY = mix(mix(mix(handY, 1.19, take), readY, paper), 0.99 - 0.53 * bend, carry);
      handZ = mix(mix(mix(handZ, 0.64, take), 0.314, paper), 0.49, carry);
      const elbowX = side * (0.237 + 0.172 * carry);
      const elbowY = mix(shoulderY - 0.303 + 0.064 * (paper + take), shoulderY - 0.29, carry);
      const elbowZ = mix(-0.032 + 0.124 * arm + 0.115 * sit, 0.158, carry);
      const forward = mix(elbowZ, 0.31, take * (1 - paper));
      this.limb(this.sleeves, side * 0.202, shoulderY, shoulderZ, elbowX, elbowY, forward, color);
      this.limb(this.sleeves, elbowX, elbowY, forward, handX, handY, handZ, color);
      this.local.makeTranslation(handX, handY, handZ);
      this.put(this.hands);
    }

    if (this.papers && paper > 0.01) {
      // A single folded copy changes hands, then opens out into the two-page spread.
      this.local.makeRotationX(0.48).scale(this.vector.set(paper, 0.45 + paper * 0.55, 1))
        .setPosition(-0.226 * (1 - paper), mix(1.19, readY, paper), mix(0.64, 0.36, paper));
      this.put(this.papers);
    }
  }

  end() {
    for (const mesh of this.meshes) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
