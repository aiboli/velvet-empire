import * as THREE from 'three';
import { Geo, type V3 } from '../kit/geo';
import { noirMaterials } from '../noir/light';
import { beam, para } from '../noir/parts';
import { vcMat } from '../props';
import { Rng } from '../../sim/rng';

/** Things the street scenes leave lying, standing or carried about. Local space: the ground at y = 0, the front at +z. */

const WOOD = 0x9a7a52, DARK = 0x2a2c30;

const WRITERS = {
  /** A police sawhorse across the street: an orange-and-white bar on two trestles. */
  sawhorse(g: Geo) {
    for (let i = 0; i < 6; i++) g.box(-1.05 + i * 0.35, 0.78, -0.03, -0.7 + i * 0.35, 0.98, 0.03, i % 2 ? 0xe9e4d6 : 0xd9622a, true);
    for (const x of [-0.82, 0.82]) for (const s of [-1, 1]) beam(g, [x, 0.8, 0], [x, 0, s * 0.3], 0.06, WOOD);
  },
  /** A broken shop window's worth of glass: slivers on the pavement and a few still standing up. */
  glass(g: Geo) {
    const rng = new Rng(91);
    for (let i = 0; i < 150; i++) {
      const x = rng.range(-2.6, 2.6), z = Math.abs(rng.range(-1, 1) + rng.range(-1, 1)) * 0.95 + 0.06, r = rng.range(0.035, i < 24 ? 0.2 : 0.1), a = rng.range(0, 6.28);
      const p = (k: number, w: number): V3 => [x + Math.cos(a + k) * r * w, 0.012 + rng.next() * 0.03, z + Math.sin(a + k) * r * w];
      g.tri(p(0, 1), p(-2.2, 0.7), p(-4.1, 0.9), rng.pick([0xbfd4dc, 0xdcebef, 0x9db8c4, 0xf3fafc]));
    }
    // A brick among it, with a note tied round it.
    g.box(0.5, 0, 1.1, 0.76, 0.1, 1.23, 0x8a4632);
    g.box(0.58, -0.005, 1.09, 0.67, 0.108, 1.24, 0xe9e2cc);
  },
  /** A sheet of plywood leaning on the wall, waiting for somebody with nails. */
  plywood(g: Geo) {
    for (const [x, w, h, z, c] of [[-0.42, 1.1, 1.7, 0.42, 0xb08d5c], [0.35, 0.95, 1.5, 0.5, 0xa17f50]] as const) para(g, [x - w / 2, 0, z], [w, 0, 0], [0, h, -z * 0.86], [0, 0, 0.04], c);
  },
  /** White roses, a lot of them, in paper. */
  bouquet(g: Geo) {
    const rng = new Rng(17);
    g.cone(0, 0, 0.02, 0.001, 0.2, 8, 0x3f5a38);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, b = a + Math.PI / 4, q = (t: number, r: number, y: number): V3 => [Math.cos(t) * r, y, Math.sin(t) * r];
      g.quad(q(b, 0.07, 0), q(a, 0.07, 0), q(a, 0.24, 0.42), q(b, 0.24, 0.42), i % 2 ? 0xe6dcc4 : 0xd8ccb0);
    }
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, r = 0.055 * Math.sqrt(i), x = Math.cos(a) * r, z = Math.sin(a) * r, s = rng.range(0.05, 0.07), y = 0.5 - r * 0.35;
      g.box(x - s, y, z - s, x + s, y + s * 1.7, z + s, i % 5 === 4 ? 0x55794c : 0xf6f1e6, true);
    }
  },
  /** A press camera with its flash pan. */
  camera(g: Geo) {
    g.box(-0.09, -0.07, -0.05, 0.09, 0.08, 0.05, DARK, true);
    g.box(-0.05, -0.05, 0.05, 0.05, 0.05, 0.15, 0x4a4d52, true);
    beam(g, [0.12, -0.05, 0], [0.12, 0.16, 0], 0.03, 0xb4bac0);
    g.box(0.06, 0.13, 0.01, 0.18, 0.25, 0.04, 0xd8dde0, true);
  },
  /** A man's hat, lying where it landed. */
  hat(g: Geo) {
    g.prism(0, 0, 0, 0.03, 0.2, 10, 0x584944);
    g.prism(0, 0, 0.03, 0.13, 0.13, 8, 0x6e5f54);
  },
  /** A box of somebody's private papers. */
  evidence(g: Geo) {
    g.box(-0.23, -0.13, -0.15, 0.23, 0.13, 0.15, 0xb99a6a, true);
    g.box(-0.24, 0.1, -0.16, 0.24, 0.15, 0.16, 0xcbb084, true);
    g.box(-0.1, -0.06, 0.15, 0.1, 0.05, 0.16, 0xe9e2cc);
  },
  /** One of the good chairs, gilt and red, on its way out. */
  chair(g: Geo) {
    g.box(-0.24, 0.0, -0.22, 0.24, 0.09, 0.22, 0x8c2433, true);
    g.box(-0.24, 0.09, -0.24, 0.24, 0.62, -0.17, 0x8c2433, true);
    g.box(-0.27, 0.6, -0.25, 0.27, 0.68, -0.16, 0xc9a050, true);
    for (const x of [-0.21, 0.21]) for (const z of [-0.2, 0.19]) beam(g, [x, 0, z], [x * 1.1, -0.4, z * 1.1], 0.045, 0xc9a050);
  },
  /** Two carpets that will never be the same, rolled up and dripping. */
  carpets(g: Geo) {
    for (const [z, y, c] of [[0, 0.16, 0x7d3b46], [0.36, 0.16, 0x3d5568], [0.18, 0.45, 0x8a6a3c]] as const) {
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5, b = ((i + 1) * Math.PI) / 5, r = 0.165;
        g.quad([-1, y + Math.sin(a) * r, z + Math.cos(a) * r], [1, y + Math.sin(a) * r, z + Math.cos(a) * r], [1, y + Math.sin(b) * r, z + Math.cos(b) * r], [-1, y + Math.sin(b) * r, z + Math.cos(b) * r], c);
        g.tri([1, y, z], [1, y + Math.sin(b) * r, z + Math.cos(b) * r], [1, y + Math.sin(a) * r, z + Math.cos(a) * r], 0xc9b48c);
        g.tri([-1, y, z], [-1, y + Math.sin(a) * r, z + Math.cos(a) * r], [-1, y + Math.sin(b) * r, z + Math.cos(b) * r], 0xc9b48c);
      }
    }
  },
  /** Fire hose, from the kerb to the door, more or less directly. */
  hose(g: Geo) {
    const at = (k: number): V3 => [Math.sin(k * 5.4) * 0.75 * (1 - k * 0.5), 0.05, 0.1 + k * 3.6];
    for (let i = 0; i < 22; i++) beam(g, at(i / 22), at((i + 1) / 22), 0.1, 0xd9ceb0);
  },
  /** The red carpet: from the door to the kerb, with brass posts and a rope. */
  carpet(g: Geo) {
    g.box(-0.72, 0, 0, 0.72, 0.025, 1.62, 0x9c1f2c);
    for (const s of [-1, 1]) {
      for (const z of [0.28, 1.46]) {
        g.prism(s * 0.95, z, 0, 0.04, 0.14, 10, 0xc9a050);
        g.prism(s * 0.95, z, 0.04, 0.86, 0.028, 6, 0xc9a050);
        g.prism(s * 0.95, z, 0.84, 0.93, 0.055, 8, 0xe0bd6a);
      }
      for (let i = 0; i < 6; i++) {
        const q = (k: number): V3 => [s * 0.95, 0.78 - Math.sin(k * Math.PI) * 0.22, 0.28 + 1.18 * k];
        beam(g, q(i / 6), q((i + 1) / 6), 0.05, 0x8c2433);
      }
    }
  },
  /** An oil drum with the lid off and holes punched round the foot, burning somebody's old papers. */
  drum(g: Geo) {
    g.prism(0, 0, 0, 0.84, 0.29, 12, 0x6b3f2c);
    for (const y of [0.02, 0.28, 0.55, 0.8]) g.prism(0, 0, y, y + 0.045, 0.31, 12, 0x4c2f24);
    g.prism(0, 0, 0.845, 0.855, 0.25, 12, 0x1c1512);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + 0.3, x = Math.cos(a) * 0.285, z = Math.sin(a) * 0.285;
      g.box(x - 0.035, 0.13, z - 0.035, x + 0.035, 0.2, z + 0.035, 0xff8a3a, true);
    }
    // What's left of a ledger, sticking out of the top.
    para(g, [-0.16, 0.8, -0.05], [0.2, 0.05, 0.02], [-0.02, 0.2, 0.03], [0, 0, 0.03], 0xd8ccb0);
  },
  /** A broom, held upright. */
  broom(g: Geo) {
    beam(g, [0, 0.1, 0], [0, 1.45, -0.1], 0.035, WOOD);
    g.box(-0.16, 0, -0.04, 0.16, 0.16, 0.05, 0xc9a45c, true);
  },
  /** A policeman's flashlight. */
  torch(g: Geo) {
    g.box(-0.028, -0.028, -0.08, 0.028, 0.028, 0.1, DARK, true);
    g.box(-0.042, -0.042, 0.1, 0.042, 0.042, 0.15, 0xb4bac0, true);
  },
} satisfies Record<string, (g: Geo) => void>;

export type PropId = keyof typeof WRITERS;

const built = new Map<PropId, THREE.BufferGeometry>();

export function makeProp(id: PropId, noir: boolean): THREE.Mesh {
  let geo = built.get(id);
  if (!geo) {
    const g = new Geo({ color: true });
    WRITERS[id](g);
    geo = g.build();
    built.set(id, geo);
  }
  const m = new THREE.Mesh(geo, noir ? noirMaterials().solid : vcMat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
