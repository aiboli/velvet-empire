import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

/** Emissive materials whose intensity follows the day/night cycle. */
class GlowRegistry {
  private items: { mat: THREE.MeshStandardMaterial; day: number; night: number }[] = [];
  private cache = new Map<string, THREE.MeshStandardMaterial>();

  get(color: number, day: number, night: number, base = 0x111111): THREE.MeshStandardMaterial {
    const key = `${color}:${day}:${night}:${base}`;
    let mat = this.cache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: base, emissive: color, emissiveIntensity: day, roughness: 0.5, flatShading: true });
      this.cache.set(key, mat);
      this.items.push({ mat, day, night });
    }
    return mat;
  }

  apply(nightness: number) {
    for (const it of this.items) it.mat.emissiveIntensity = it.day + (it.night - it.day) * nightness;
  }
}
export const glows = new GlowRegistry();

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

const WARM = 0xffd9a0;

export function makeVenueModel(typeId: string, neonColor: number): VenueModel {
  const g = new THREE.Group();
  const neon = glows.get(neonColor, 0.6, 2.4);
  const warm = glows.get(WARM, 0.05, 1.0, 0x222222);
  switch (typeId) {
    case 'apartment': {
      addMesh(
        g,
        merge([
          box(5.2, 6.4, 4.8, 0xb9a48a, xf(0, 3.2, 0)),
          box(5.6, 0.3, 5.2, 0x4a4038, xf(0, 6.55, 0)),
          box(1.2, 2.1, 0.12, 0x2a1d18, xf(-1.3, 1.05, 2.42)),
          box(2.6, 0.16, 0.9, 0x6a5a4a, xf(0.9, 3.4, 2.8)),
          box(2.6, 0.7, 0.06, 0x3a3030, xf(0.9, 3.8, 3.22)),
          box(0.5, 0.5, 0.5, 0x8a8a8a, xf(1.6, 6.95, -1)),
        ]),
        vcMat,
      );
      addMesh(
        g,
        merge([
          box(1.0, 1.1, 0.08, 0xffffff, xf(0.9, 1.6, 2.42)),
          box(1.0, 1.1, 0.08, 0xffffff, xf(-1.3, 4.6, 2.42)),
          box(1.0, 1.1, 0.08, 0xffffff, xf(0.9, 4.6, 2.42)),
        ]),
        warm,
        false,
      );
      addMesh(g, merge([box(1.4, 0.5, 0.12, 0xffffff, xf(-1.3, 2.5, 2.5))]), neon, false);
      return { group: g, height: 7 };
    }
    case 'parlor': {
      const stripes: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) {
        stripes.push(box(0.95, 0.12, 1.5, i % 2 ? 0xffffff : 0xd94f7a, xf(-2.4 + i * 0.96, 2.9, 2.95, 0, 0.3)));
      }
      addMesh(
        g,
        merge([
          box(5.8, 4.2, 5.0, 0xe7cfc4, xf(0, 2.1, 0)),
          box(6.1, 0.3, 5.3, 0x6a4a4a, xf(0, 4.35, 0)),
          box(1.2, 2.2, 0.12, 0x3a1d22, xf(-1.6, 1.1, 2.52)),
          ...stripes,
        ]),
        vcMat,
      );
      addMesh(g, merge([box(2.6, 1.5, 0.08, 0xffffff, xf(1.1, 1.5, 2.52))]), glows.get(0xffb0c8, 0.15, 1.0, 0x221418), false);
      addMesh(g, merge([box(3.4, 0.7, 0.14, 0xffffff, xf(0, 3.85, 2.56))]), neon, false);
      addMesh(
        g,
        merge([cyl(0.22, 0.22, 0.55, 6, 0xffffff, xf(-2.5, 2.1, 2.7)), cyl(0.22, 0.22, 0.55, 6, 0xffffff, xf(-0.7, 2.1, 2.7))]),
        glows.get(0xff2a2a, 0.5, 2),
        false,
      );
      return { group: g, height: 5 };
    }
    case 'lounge': {
      addMesh(
        g,
        merge([
          box(6.0, 6.0, 5.6, 0x2a1d3a, xf(0, 3.0, 0)),
          box(6.2, 0.3, 5.8, 0x161020, xf(0, 6.15, 0)),
          box(3.8, 0.3, 1.8, 0x1a1024, xf(0, 2.9, 3.4)),
          box(1.4, 2.4, 0.12, 0x5a4a20, xf(0, 1.2, 2.82)),
          box(1.4, 0.04, 2.6, 0xa0182a, xf(0, 0.02, 4.0)),
          cyl(0.05, 0.05, 0.9, 5, 0xc9a24a, xf(-0.9, 0.45, 4.8)),
          cyl(0.05, 0.05, 0.9, 5, 0xc9a24a, xf(0.9, 0.45, 4.8)),
        ]),
        vcMat,
      );
      addMesh(g, merge([box(3.9, 0.14, 0.14, 0xffffff, xf(0, 2.72, 4.3)), box(6.1, 0.18, 0.18, 0xffffff, xf(0, 5.9, 2.85))]), glows.get(0xffd27a, 0.4, 2), false);
      addMesh(g, merge([box(0.5, 4.0, 1.3, 0xffffff, xf(2.75, 4.2, 2.6))]), neon, false);
      addMesh(
        g,
        merge([box(1.0, 1.0, 0.08, 0xffffff, xf(-2.0, 4.4, 2.82)), box(1.0, 1.0, 0.08, 0xffffff, xf(0.6, 4.4, 2.82))]),
        glows.get(0xff5fd2, 0.1, 1.2, 0x22101e),
        false,
      );
      return { group: g, height: 7.5 };
    }
    default: {
      // villa
      addMesh(
        g,
        merge([
          box(5.6, 3.0, 3.6, 0xf4efe6, xf(0, 1.5, -1.0)),
          box(3.8, 2.6, 3.0, 0xf4efe6, xf(-0.7, 4.3, -1.3)),
          box(6.0, 0.25, 4.0, 0x3a3a3a, xf(0, 3.1, -1.0)),
          box(4.2, 0.25, 3.4, 0x3a3a3a, xf(-0.7, 5.72, -1.3)),
          box(2.8, 0.1, 1.7, 0xd9d2c4, xf(1.2, 0.05, 1.7)),
          box(0.8, 0.9, 6.0, 0x3f6b35, xf(-2.7, 0.45, 0)),
          box(0.8, 0.9, 6.0, 0x3f6b35, xf(2.7, 0.45, 0)),
          box(1.6, 1.0, 0.5, 0x3f6b35, xf(-1.9, 0.5, 2.8)),
          cyl(0.12, 0.16, 1.6, 5, 0x6b4a32, xf(-1.4, 0.8, 1.6)),
          ico(0.9, 0x4f7f3f, xf(-1.4, 2.0, 1.6)),
        ]),
        vcMat,
      );
      addMesh(g, merge([box(2.4, 0.12, 1.3, 0xffffff, xf(1.2, 0.12, 1.7))]), glows.get(0x3ad1e6, 0.35, 1.4, 0x2a8fb0), false);
      addMesh(
        g,
        merge([box(2.6, 1.6, 0.08, 0xffffff, xf(0.6, 1.4, 0.82)), box(2.0, 1.2, 0.08, 0xffffff, xf(-0.7, 4.3, 0.22))]),
        warm,
        false,
      );
      addMesh(g, merge([box(1.8, 0.4, 0.1, 0xffffff, xf(1.6, 2.7, 0.9))]), neon, false);
      return { group: g, height: 6.5 };
    }
  }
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
