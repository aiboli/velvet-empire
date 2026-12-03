import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glows } from './glow';
import { writeVenue } from './kit/buildings';
import { Parts } from './kit/materials';
import { foliageMaterial, treeGeometry } from './kit/nature';

/**
 * Low-poly prop factory. Props are built from primitive shapes, coloured with vertex
 * colours and merged into a single geometry each, so a whole prop is one draw call.
 */

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();

/** Transform helper: translation, rotation (radians) and scale. */
export function xf(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

/** Converts to non-indexed, applies a transform and paints a flat vertex colour. */
export function tint(geo: THREE.BufferGeometry, color: number | THREE.Color, m?: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  if (m) g.applyMatrix4(m);
  const c = typeof color === 'number' ? new THREE.Color(color) : color;
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Same as tint but without a colour attribute (for meshes using instance colours). */
export function plain(geo: THREE.BufferGeometry, m?: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  if (m) g.applyMatrix4(m);
  return g;
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!g) throw new Error('mergeGeometries failed');
  g.computeBoundingSphere();
  return g;
}

export const box = (w: number, h: number, d: number, color: number, m?: THREE.Matrix4) =>
  tint(new THREE.BoxGeometry(w, h, d), color, m);
export const cyl = (rt: number, rb: number, h: number, seg: number, color: number, m?: THREE.Matrix4) =>
  tint(new THREE.CylinderGeometry(rt, rb, h, seg), color, m);
export const cone = (r: number, h: number, seg: number, color: number, m?: THREE.Matrix4) =>
  tint(new THREE.ConeGeometry(r, h, seg), color, m);
export const ico = (r: number, color: number, m?: THREE.Matrix4) => tint(new THREE.IcosahedronGeometry(r, 0), color, m);

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

export const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
export const instMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 });

export { glows } from './glow';

// ---------------------------------------------------------------------------
// Vehicles & people
// ---------------------------------------------------------------------------

const carGeoCache = new Map<number, THREE.BufferGeometry>();

function carBody(color: number) {
  let g = carGeoCache.get(color);
  if (!g) {
    const parts = [
      box(3.2, 0.7, 1.5, color, xf(0, 0.62, 0)),
      box(1.7, 0.6, 1.32, 0x1d2733, xf(-0.2, 1.25, 0)),
      box(1.2, 0.08, 1.36, color, xf(-0.2, 1.58, 0)),
    ];
    for (const [x, z] of [
      [1.05, 0.72],
      [-1.05, 0.72],
      [1.05, -0.72],
      [-1.05, -0.72],
    ]) {
      parts.push(cyl(0.32, 0.32, 0.3, 8, 0x161616, xf(x, 0.32, z, 0, Math.PI / 2)));
    }
    g = merge(parts);
    carGeoCache.set(color, g);
  }
  return g;
}

let headGeo: THREE.BufferGeometry | null = null;
let tailGeo: THREE.BufferGeometry | null = null;

/** A car pointing along +x. */
export function makeCar(color: number): THREE.Group {
  headGeo ??= merge([box(0.08, 0.18, 0.32, 0xffffff, xf(1.61, 0.68, 0.48)), box(0.08, 0.18, 0.32, 0xffffff, xf(1.61, 0.68, -0.48))]);
  tailGeo ??= merge([box(0.08, 0.16, 0.3, 0xffffff, xf(-1.61, 0.7, 0.5)), box(0.08, 0.16, 0.3, 0xffffff, xf(-1.61, 0.7, -0.5))]);
  const g = new THREE.Group();
  const body = new THREE.Mesh(carBody(color), vcMat);
  body.castShadow = true;
  g.add(body, new THREE.Mesh(headGeo, glows.get(0xfff3d6, 0.2, 2)), new THREE.Mesh(tailGeo, glows.get(0xff2a2a, 0.4, 1.6)));
  return g;
}

/** Police cruiser with a light bar. Returns the group plus its red/blue bar materials. */
export function makePoliceCar() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    merge([
      box(3.4, 0.7, 1.55, 0xf2f2f2, xf(0, 0.62, 0)),
      box(3.42, 0.25, 1.57, 0x1b2f6b, xf(0, 0.55, 0)),
      box(1.8, 0.6, 1.36, 0x1d2733, xf(-0.2, 1.25, 0)),
      box(1.3, 0.08, 1.4, 0xf2f2f2, xf(-0.2, 1.58, 0)),
      ...[
        [1.1, 0.74],
        [-1.1, 0.74],
        [1.1, -0.74],
        [-1.1, -0.74],
      ].map(([x, z]) => cyl(0.32, 0.32, 0.3, 8, 0x161616, xf(x, 0.32, z, 0, Math.PI / 2))),
    ]),
    vcMat,
  );
  body.castShadow = true;
  const red = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2030, emissiveIntensity: 0 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x000033, emissive: 0x2060ff, emissiveIntensity: 0 });
  const r = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.55), red);
  r.position.set(-0.2, 1.72, 0.3);
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.55), blue);
  b.position.set(-0.2, 1.72, -0.3);
  g.add(body, r, b);
  return { group: g, red, blue };
}

const SKIN = [0xf1c6a5, 0xe0ac86, 0xc68b5e, 0x9c6a43, 0x6e4a2e, 0x4a3020];
const HAIR = [0x1c1410, 0x3b2a1c, 0x7a5230, 0xc9a15a, 0x8a8a8a, 0x5a1a1a];
const OUTFIT = [0x2d3a8c, 0x8c2d4a, 0x2d8c6a, 0xd9a13a, 0x5a5a6a, 0x7a3fa0, 0xc0392b, 0x1f6f8b];
const PANTS = [0x22252b, 0x2f3b52, 0x4a3b2a, 0x3a3a3a];

/** A small low-poly person, ~1.9 units tall, facing +x. */
export function makePerson(seed: number, suit = false): THREE.Mesh {
  const pick = <T,>(a: T[], k: number) => a[Math.abs(Math.floor(seed * 7919 + k * 104729)) % a.length];
  const outfit = suit ? 0x1e2230 : pick(OUTFIT, 1);
  const g = merge([
    box(0.18, 0.8, 0.2, suit ? 0x15161c : pick(PANTS, 2), xf(0, 0.4, 0.12)),
    box(0.18, 0.8, 0.2, suit ? 0x15161c : pick(PANTS, 2), xf(0, 0.4, -0.12)),
    box(0.3, 0.72, 0.52, outfit, xf(0, 1.16, 0)),
    box(0.12, 0.62, 0.12, outfit, xf(0, 1.15, 0.33)),
    box(0.12, 0.62, 0.12, outfit, xf(0, 1.15, -0.33)),
    ico(0.21, pick(SKIN, 3), xf(0, 1.74, 0)),
    box(0.36, 0.12, 0.36, pick(HAIR, 4), xf(-0.02, 1.9, 0)),
  ]);
  const mesh = new THREE.Mesh(g, vcMat);
  mesh.castShadow = true;
  return mesh;
}

// ---------------------------------------------------------------------------
// Venue models (one per venue type). All face +z; the lot rotates them.
// ---------------------------------------------------------------------------

export interface VenueModel {
  group: THREE.Group;
  height: number;
}

function addMesh(group: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

/** A venue model from the city-pop kit (src/render/kit/buildings.ts). */
export function makeVenueModel(typeId: string, neonColor: number): VenueModel {
  const g = new THREE.Group();
  const parts = new Parts();
  const height = writeVenue(parts, typeId, neonColor);
  for (const m of parts.meshes()) g.add(m);
  if (typeId === 'villa') {
    const palm = new THREE.Mesh(treeGeometry('palm', [0x2f7a3e, 0x4c9a4f]), foliageMaterial());
    palm.position.set(-2.45, 0, 2.35);
    palm.scale.setScalar(0.72);
    palm.castShadow = true;
    g.add(palm);
  }
  return { group: g, height };
}

/** Yellow police tape around a lot. */
export function makeTape(size: number): THREE.Mesh {
  const h = size / 2;
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, z] of [
    [-h, -h],
    [h, -h],
    [-h, h],
    [h, h],
  ]) {
    parts.push(cyl(0.06, 0.06, 1.1, 5, 0x333333, xf(x, 0.55, z)));
  }
  parts.push(box(size, 0.12, 0.03, 0xffd400, xf(0, 0.95, h)), box(size, 0.12, 0.03, 0xffd400, xf(0, 0.95, -h)));
  parts.push(box(0.03, 0.12, size, 0xffd400, xf(h, 0.95, 0)), box(0.03, 0.12, size, 0xffd400, xf(-h, 0.95, 0)));
  return new THREE.Mesh(merge(parts), vcMat);
}

let leaseTex: THREE.CanvasTexture | null = null;

/** "FOR LEASE" sign on a post, facing +z. */
export function makeLeaseSign(): THREE.Group {
  if (!leaseTex) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#f7f1e6';
    x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#d9284f';
    x.fillRect(0, 0, 256, 28);
    x.fillStyle = '#1b1b24';
    x.font = 'bold 46px sans-serif';
    x.textAlign = 'center';
    x.fillText('FOR', 128, 72);
    x.fillText('LEASE', 128, 118);
    leaseTex = new THREE.CanvasTexture(c);
    leaseTex.colorSpace = THREE.SRGBColorSpace;
  }
  const g = new THREE.Group();
  addMesh(g, merge([cyl(0.07, 0.07, 2.2, 5, 0x5a4a3a, xf(-0.7, 1.1, 0)), cyl(0.07, 0.07, 2.2, 5, 0x5a4a3a, xf(0.7, 1.1, 0))]), vcMat);
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.95, 0.06), [
    instMat,
    instMat,
    instMat,
    instMat,
    new THREE.MeshStandardMaterial({ map: leaseTex, roughness: 0.8 }),
    instMat,
  ]);
  board.position.set(0, 1.85, 0.05);
  board.castShadow = true;
  g.add(board);
  return g;
}
