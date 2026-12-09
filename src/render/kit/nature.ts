import * as THREE from 'three';
import type { TreeKind } from '../../config/cities';
import { beam } from '../noir/parts';
import { Geo, type V3 } from './geo';

/**
 * Trees for the city-pop kit, as single vertex-coloured geometries meant for instancing with a
 * double-sided material (`foliageMaterial`). The palm is the star: tall, leaning, with drooping
 * two-tone fronds.
 */

let foliage: THREE.MeshStandardMaterial | null = null;

export function foliageMaterial() {
  foliage ??= new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide });
  return foliage;
}

const BARK = 0x9b7d5e;
const BARK_DARK = 0x7f6347;

function palm(g: Geo, leaf: [number, number]) {
  const segs = 8;
  const H = 7.4;
  const lean = 1.0;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const x = (lean * (t0 * t0 + t1 * t1)) / 2;
    const r = 0.25 - 0.1 * t0;
    g.prism(x, 0, t0 * H, t1 * H + 0.04, r, 6, i % 2 ? BARK : 0x8d6f53, 0, Math.PI * 2, false);
    g.prism(x, 0, t1 * H - 0.12, t1 * H + 0.03, r + 0.04, 6, BARK_DARK, 0, Math.PI * 2, false);
  }
  const tx = lean;
  const ty = H;
  g.prism(tx, 0, ty - 0.25, ty + 0.22, 0.3, 6, 0x6f8a3a);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4;
    const cx = tx + Math.cos(a) * 0.26;
    const cz = Math.sin(a) * 0.26;
    g.box(cx - 0.12, ty - 0.5, cz - 0.12, cx + 0.12, ty - 0.26, cz + 0.12, 0x5a3e2a);
  }
  // Fronds: a spine that rises, arcs over and droops, with a leaf on each side folded down.
  const spine: Array<[number, number]> = [
    [0, 0.12],
    [1.0, 0.5],
    [2.0, 0.42],
    [2.85, -0.1],
    [3.45, -0.85],
    [3.75, -1.55],
  ];
  const n = 10;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + (k % 2) * 0.22;
    const len = 0.82 + ((k * 7) % 4) * 0.07;
    const droop = k % 2 ? 1.15 : 0.9;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = -sa;
    const pz = ca;
    const pt = (j: number): V3 => [tx + ca * spine[j][0] * len, ty + spine[j][1] * droop, sa * spine[j][0] * len];
    for (let j = 0; j < spine.length - 1; j++) {
      const p0 = pt(j);
      const p1 = pt(j + 1);
      const w0 = j === 0 ? 0.08 : 0.15 + 0.42 * Math.sin((Math.PI * j) / (spine.length - 1));
      const w1 = 0.15 + 0.42 * Math.sin((Math.PI * (j + 1)) / (spine.length - 1)) * (j + 1 === spine.length - 1 ? 0.2 : 1);
      const dip = 0.2;
      const l0: V3 = [p0[0] + px * w0, p0[1] - dip, p0[2] + pz * w0];
      const l1: V3 = [p1[0] + px * w1, p1[1] - dip, p1[2] + pz * w1];
      const r0: V3 = [p0[0] - px * w0, p0[1] - dip, p0[2] - pz * w0];
      const r1: V3 = [p1[0] - px * w1, p1[1] - dip, p1[2] - pz * w1];
      g.quad(p0, p1, l1, l0, leaf[1]);
      g.quad(p1, p0, r0, r1, leaf[0]);
    }
  }
}

function blob(g: Geo, cx: number, cy: number, cz: number, r: number, color: number) {
  const ico = new THREE.IcosahedronGeometry(r, 0).toNonIndexed();
  const pos = ico.getAttribute('position');
  for (let i = 0; i < pos.count; i += 3) {
    const v = (k: number): V3 => [cx + pos.getX(i + k), cy + pos.getY(i + k) * 0.85, cz + pos.getZ(i + k)];
    g.tri(v(0), v(1), v(2), color);
  }
  ico.dispose();
}

function round(g: Geo, leaf: [number, number]) {
  g.prism(0, 0, 0, 1.6, 0.18, 6, 0x7a5a40);
  blob(g, 0, 2.35, 0, 1.35, leaf[1]);
  blob(g, 0.55, 2.0, 0.3, 0.9, leaf[0]);
  blob(g, -0.45, 2.75, -0.2, 0.8, leaf[1]);
}

function cypress(g: Geo, leaf: [number, number]) {
  g.prism(0, 0, 0, 0.7, 0.15, 6, 0x6b4a32);
  g.cone(0, 0, 0.5, 5.4, 0.85, 7, leaf[0]);
  g.cone(0, 0, 1.4, 4.4, 0.72, 7, leaf[1], 0.4);
}

/** A London plane (the noir kit's street tree): a mottled trunk, limbs, a broad heavy crown. */
function plane(g: Geo, leaf: [number, number]) {
  const bark = [0x8a8770, 0x6a6856, 0x9e9a80, 0x5e5c4c];
  for (let i = 0; i < 6; i++) g.prism(0, 0, i * 0.55, (i + 1) * 0.55 + 0.02, 0.2 - i * 0.012, 7, bark[(i * 3) % 4], 0, Math.PI * 2, false);
  const limbs: V3[] = [
    [1.1, 4.4, 0.3],
    [-0.9, 4.6, 0.6],
    [0.1, 4.9, -1.0],
  ];
  for (const l of limbs) beam(g, [0, 3.1, 0], l, 0.16, bark[1]);
  blob(g, 0, 5.0, 0, 2.0, leaf[0]);
  blob(g, 1.25, 4.6, 0.4, 1.45, leaf[1]);
  blob(g, -1.2, 4.75, 0.55, 1.4, leaf[0]);
  blob(g, 0.2, 4.8, -1.3, 1.35, leaf[1]);
  blob(g, -0.3, 5.9, -0.2, 1.3, leaf[1]);
}

/** A bare winter tree: a dark trunk forking into branches and twigs. */
function bare(g: Geo) {
  const BARK_NOIR = 0x342c26;
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  g.prism(0, 0, 0, 2.2, 0.17, 7, BARK_NOIR, 0, Math.PI * 2, false);
  const grow = (p: V3, dir: V3, len: number, t: number, depth: number) => {
    const q: V3 = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len];
    beam(g, p, q, t, BARK_NOIR);
    if (depth === 0) return;
    const n = depth > 1 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const spread = 0.45 + rnd() * 0.4;
      const d: V3 = [dir[0] + Math.cos(a) * spread, dir[1] + 0.25, dir[2] + Math.sin(a) * spread];
      const l = Math.hypot(d[0], d[1], d[2]);
      grow(q, [d[0] / l, d[1] / l, d[2] / l], len * (0.62 + rnd() * 0.15), t * 0.62, depth - 1);
    }
  };
  grow([0, 2.1, 0], [0.12, 1, 0.05], 1.3, 0.22, 3);
}

export function treeGeometry(kind: TreeKind, leaf: [number, number]): THREE.BufferGeometry {
  const g = new Geo({ color: true });
  if (kind === 'palm') palm(g, leaf);
  else if (kind === 'cypress') cypress(g, leaf);
  else if (kind === 'plane') plane(g, leaf);
  else if (kind === 'bare') bare(g);
  else round(g, leaf);
  return g.build();
}
