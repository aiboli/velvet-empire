import * as THREE from 'three';
import type { CityDef, CityTheme } from '../config/cities';
import { Rng } from '../sim/rng';
import {
  BASE_Y,
  BLOCK,
  GRID,
  HALF,
  LOTS,
  PARCEL_OFFSET,
  PARCEL_SIZE,
  ROAD,
  ROAD_LINES,
  SIDEWALK,
  blockCenter,
  isLotBlock,
  lotPlacement,
  viewHeightCap,
} from './layout';
import { box, cone, cyl, glows, instMat, makeCar, makeLeaseSign, makePerson, makeTape, merge, plain, tint, vcMat, xf } from './props';

export interface LotView {
  index: number;
  center: THREE.Vector3;
  facing: 1 | -1;
  door: THREE.Vector3;
  walkZ: number;
  laneZ: number;
  group: THREE.Group;
  hit: THREE.Mesh;
  ring: THREE.Mesh;
  sign: THREE.Group;
  marker: THREE.Mesh;
  tape: THREE.Mesh;
  light: THREE.PointLight;
  model: THREE.Group | null;
  modelType: string | null;
  height: number;
}

export interface Car {
  obj: THREE.Group;
  axis: 'x' | 'z';
  line: number;
  dir: 1 | -1;
  pos: number;
  speed: number;
}

export interface Ped {
  obj: THREE.Mesh;
  axis: 'x' | 'z';
  line: number;
  min: number;
  max: number;
  pos: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
}

export interface CityView {
  id: string;
  theme: CityTheme;
  root: THREE.Group;
  lots: LotView[];
  windowMats: THREE.MeshStandardMaterial[];
  cars: Car[];
  peds: Ped[];
  water: { mesh: THREE.Mesh; base: Float32Array } | null;
}

// ---------------------------------------------------------------------------
// Window textures: a 16×16 grid of windows; lit ones glow at night via emissiveMap.
// ---------------------------------------------------------------------------

const WIN_CELLS = 16;
const WIN_W = 2.3;
const FLOOR_H = 3;
/** A UV inside the wall margin of the texture: plain wall, never a window. */
const WALL_UV = 0.002;

function makeWindowTextures(rng: Rng, lit: string[], litChance: number) {
  const C = 64;
  const S = WIN_CELLS * C;
  const a = document.createElement('canvas');
  const e = document.createElement('canvas');
  a.width = a.height = e.width = e.height = S;
  const ga = a.getContext('2d')!;
  const ge = e.getContext('2d')!;
  ga.fillStyle = '#ffffff';
  ga.fillRect(0, 0, S, S);
  ge.fillStyle = '#000000';
  ge.fillRect(0, 0, S, S);
  for (let i = 0; i < WIN_CELLS; i++) {
    for (let j = 0; j < WIN_CELLS; j++) {
      const x = i * C + 14;
      const y = j * C + 12;
      const w = C - 28;
      const h = C - 24;
      ga.fillStyle = '#4a5462';
      ga.fillRect(x, y, w, h);
      ga.fillStyle = '#6f7b8c';
      ga.fillRect(x, y, w, h * 0.35);
      ga.fillStyle = '#d6d6d6';
      ga.fillRect(x - 3, y + h, w + 6, 4);
      if (rng.chance(litChance)) {
        ge.fillStyle = rng.pick(lit);
        ge.fillRect(x, y, w, h);
      } else if (rng.chance(0.15)) {
        ge.fillStyle = '#3a2a14';
        ge.fillRect(x, y, w, h);
      }
    }
  }
  const map = new THREE.CanvasTexture(a);
  const emissiveMap = new THREE.CanvasTexture(e);
  for (const t of [map, emissiveMap]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
  }
  return { map, emissiveMap };
}

/** Box with UVs remapped so each side shows a whole number of windows and floors. */
function windowBox(rng: Rng, w: number, h: number, d: number, m: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const floors = Math.max(1, Math.round(h / FLOOR_H));
  for (let f = 0; f < 6; f++) {
    const side = f !== 2 && f !== 3; // faces 2/3 are top/bottom
    const cols = Math.max(1, Math.round((f < 2 ? d : w) / WIN_W));
    const u0 = rng.int(0, WIN_CELLS - 1) / WIN_CELLS;
    const v0 = rng.int(0, WIN_CELLS - 1) / WIN_CELLS;
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (!side) uv.setXY(i, WALL_UV, WALL_UV);
      else uv.setXY(i, u0 + (uv.getX(i) * cols) / WIN_CELLS, v0 + (uv.getY(i) * floors) / WIN_CELLS);
    }
  }
  return plain(g, m);
}

/** Collects building geometry per material so the whole city is a handful of draw calls. */
class Batches {
  windowParts = new Map<number, THREE.BufferGeometry[]>();
  plainParts: THREE.BufferGeometry[] = [];
  glowParts = new Map<number, THREE.BufferGeometry[]>();

  addWindow(colorIdx: number, g: THREE.BufferGeometry) {
    const arr = this.windowParts.get(colorIdx) ?? [];
    arr.push(g);
    this.windowParts.set(colorIdx, arr);
  }

  addGlow(color: number, g: THREE.BufferGeometry) {
    const arr = this.glowParts.get(color) ?? [];
    arr.push(g);
    this.glowParts.set(color, arr);
  }
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

export function buildCity(def: CityDef): CityView {
  const th = def.theme;
  const rng = new Rng(th.seed);
  const root = new THREE.Group();
  root.name = def.id;
  const batches = new Batches();
  const plainParts = batches.plainParts;

  // Ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: th.ground, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  // Roads and lane markings
  const L = HALF * 2;
  const roadParts: THREE.BufferGeometry[] = [];
  for (const r of ROAD_LINES) {
    roadParts.push(box(L, 0.04, ROAD, th.road, xf(0, 0.02, r)), box(ROAD, 0.04, L, th.road, xf(r, 0.021, 0)));
    for (let p = -HALF + 2; p < HALF - 2; p += 4) {
      if (ROAD_LINES.some((c) => Math.abs(p - c) < ROAD / 2 + 1)) continue;
      roadParts.push(box(1.8, 0.03, 0.16, 0xd8c46a, xf(p, 0.05, r)), box(0.16, 0.03, 1.8, 0xd8c46a, xf(r, 0.05, p)));
    }
  }
  const roads = new THREE.Mesh(merge(roadParts), vcMat);
  roads.receiveShadow = true;
  root.add(roads);

  // Parks: a couple of non-lot blocks become parks
  const parkBlocks = new Set<string>();
  const parkCount = th.extras.includes('park') ? 3 : th.treeDensity > 0.3 ? 2 : 1;
  for (let tries = 0; parkBlocks.size < parkCount && tries < 50; tries++) {
    const bx = rng.int(0, GRID - 1);
    const bz = rng.int(0, GRID - 1);
    if (!isLotBlock(bx, bz)) parkBlocks.add(`${bx},${bz}`);
  }

  const treeSpots: { x: number; z: number; s: number }[] = [];
  const lampSpots: { x: number; z: number; ry: number }[] = [];
  const darker = new THREE.Color(th.sidewalk).multiplyScalar(0.82).getHex();

  for (let bx = 0; bx < GRID; bx++) {
    for (let bz = 0; bz < GRID; bz++) {
      const cx = blockCenter(bx);
      const cz = blockCenter(bz);
      const centrality = 1 - Math.min(1, Math.hypot(cx, cz) / 70);
      plainParts.push(box(BLOCK, BASE_Y, BLOCK, th.sidewalk, xf(cx, BASE_Y / 2, cz)));
      const inner = BLOCK - SIDEWALK * 2;
      // Lamps on each edge, arm pointing at the road
      lampSpots.push(
        { x: cx, z: cz - BLOCK / 2 + 0.5, ry: Math.PI / 2 },
        { x: cx, z: cz + BLOCK / 2 - 0.5, ry: -Math.PI / 2 },
        { x: cx - BLOCK / 2 + 0.5, z: cz, ry: Math.PI },
        { x: cx + BLOCK / 2 - 0.5, z: cz, ry: 0 },
      );
      // Street trees
      for (const [ox, oz] of [
        [-4.5, -BLOCK / 2 + 0.7],
        [4.5, -BLOCK / 2 + 0.7],
        [-4.5, BLOCK / 2 - 0.7],
        [4.5, BLOCK / 2 - 0.7],
        [-BLOCK / 2 + 0.7, 4.5],
        [BLOCK / 2 - 0.7, -4.5],
      ]) {
        if (rng.chance(th.treeDensity)) treeSpots.push({ x: cx + ox, z: cz + oz, s: rng.range(0.7, 1.0) });
      }

      if (parkBlocks.has(`${bx},${bz}`)) {
        plainParts.push(box(inner, 0.08, inner, th.park, xf(cx, BASE_Y + 0.04, cz)));
        plainParts.push(box(inner, 0.09, 1.4, th.sidewalk, xf(cx, BASE_Y + 0.05, cz)), box(1.4, 0.09, inner, th.sidewalk, xf(cx, BASE_Y + 0.05, cz)));
        plainParts.push(cyl(1.6, 1.8, 0.5, 10, darker, xf(cx, BASE_Y + 0.25, cz)), cyl(1.2, 1.2, 0.52, 10, 0x5aa9d6, xf(cx, BASE_Y + 0.27, cz)));
        for (let i = 0; i < 14; i++) {
          const x = cx + rng.range(-inner / 2 + 1, inner / 2 - 1);
          const z = cz + rng.range(-inner / 2 + 1, inner / 2 - 1);
          if (Math.abs(x - cx) < 1.6 || Math.abs(z - cz) < 1.6) continue;
          treeSpots.push({ x, z, s: rng.range(0.8, 1.35) });
        }
        continue;
      }

      plainParts.push(box(inner, 0.05, inner, darker, xf(cx, BASE_Y + 0.02, cz)));
      for (let q = 0; q < 4; q++) {
        if (LOTS.some((l) => l.bx === bx && l.bz === bz && l.q === q)) continue;
        const px = cx + (q % 2 === 0 ? -PARCEL_OFFSET : PARCEL_OFFSET);
        const pz = cz + (q < 2 ? -PARCEL_OFFSET : PARCEL_OFFSET);
        addBuilding(rng, th, batches, px, pz, PARCEL_SIZE, PARCEL_SIZE, centrality);
      }
    }
  }

  // Outskirts beyond the ring road (fills the horizon)
  const sides: Array<'-x' | '+x' | '-z' | '+z'> = ['-x', '-z'];
  if (th.water !== 'beach') sides.push('+x');
  if (th.water !== 'harbor') sides.push('+z');
  for (const side of sides) {
    for (let i = 0; i < 26; i++) {
      const along = rng.range(-HALF - 30, HALF + 30);
      const out = HALF + rng.range(6, 46);
      const x = side === '-x' ? -out : side === '+x' ? out : along;
      const z = side === '-z' ? -out : side === '+z' ? out : along;
      if (rng.chance(0.55)) addBuilding(rng, th, batches, x, z, rng.range(5, 9), rng.range(5, 9), 0, 0.7);
      else for (let t = 0; t < 3; t++) treeSpots.push({ x: x + rng.range(-3, 3), z: z + rng.range(-3, 3), s: rng.range(0.8, 1.3) });
    }
  }

  // Water features
  let water: CityView['water'] = null;
  if (th.water === 'harbor') {
    plainParts.push(box(HALF * 2 + 60, 1.2, 14, 0x5f5a52, xf(0, -0.35, HALF + 7)));
    const containerColors = [0xc0392b, 0x2471a3, 0xd68910, 0x1e8449, 0x7d3c98, 0xa04000];
    for (let i = 0; i < 26; i++) {
      const x = rng.range(-HALF + 4, HALF - 4);
      const z = HALF + rng.range(3, 11);
      const stack = rng.int(1, 3);
      const c = rng.pick(containerColors);
      for (let k = 0; k < stack; k++) plainParts.push(box(6, 2.5, 2.4, c, xf(x, 0.25 + 1.25 + k * 2.5, z)));
    }
    for (const x of [-34, 2, 38]) {
      const col = 0xe0a100;
      for (const [lx, lz] of [
        [-3, -2],
        [3, -2],
        [-3, 2],
        [3, 2],
      ]) {
        plainParts.push(box(0.7, 16, 0.7, col, xf(x + lx, 8.25, HALF + 8 + lz)));
      }
      plainParts.push(box(7.4, 1.4, 5, col, xf(x, 16.6, HALF + 8)), box(2, 1.2, 30, col, xf(x, 17.8, HALF + 16)));
      plainParts.push(box(2.4, 2, 2.4, 0x333333, xf(x, 18.2, HALF + 4)));
    }
    // A cargo ship
    plainParts.push(
      box(40, 4, 9, 0x5a1f1f, xf(10, 0.6, HALF + 30)),
      box(40.2, 0.6, 9.2, 0x222222, xf(10, -0.9, HALF + 30)),
      box(7, 6, 7, 0xeeeeee, xf(-6, 5.6, HALF + 30)),
    );
    for (let i = 0; i < 10; i++) plainParts.push(box(6, 2.4, 2.4, rng.pick(containerColors), xf(4 + (i % 5) * 6.2, 3.8, HALF + 28 + Math.floor(i / 5) * 3)));
    water = makeWater(root, new THREE.Vector3(0, -0.8, HALF + 160), 700, 290, 0x1d4e5f, rng);
  } else if (th.water === 'beach') {
    plainParts.push(box(30, 0.3, HALF * 2 + 80, 0xead7a6, xf(HALF + 14, 0.05, 0)));
    const umbrellaColors = [0xff6f91, 0x00c2a8, 0xffc75f, 0x845ec2, 0xff9671];
    for (let i = 0; i < 22; i++) {
      const x = HALF + rng.range(8, 24);
      const z = rng.range(-HALF, HALF);
      const c = rng.pick(umbrellaColors);
      plainParts.push(cyl(0.06, 0.06, 2.4, 4, 0xeeeeee, xf(x, 1.3, z)), cone(1.5, 0.7, 8, c, xf(x, 2.5, z)));
      plainParts.push(box(1.8, 0.06, 0.9, rng.pick(umbrellaColors), xf(x + 1.2, 0.24, z + 0.4, rng.range(0, Math.PI))));
    }
    for (let i = 0; i < 18; i++) treeSpots.push({ x: HALF + rng.range(2, 6), z: rng.range(-HALF - 20, HALF + 20), s: rng.range(1.0, 1.4) });
    water = makeWater(root, new THREE.Vector3(HALF + 175, -0.5, 0), 300, 700, 0x2bb0c4, rng);
  }

  // Merge static geometry
  const windowMats: THREE.MeshStandardMaterial[] = [];
  const tex = makeWindowTextures(rng, th.windowLit, th.windowChance);
  for (const [colorIdx, parts] of batches.windowParts) {
    const mat = new THREE.MeshStandardMaterial({
      color: th.buildings[colorIdx] ?? 0x888888,
      map: tex.map,
      emissiveMap: tex.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughness: 0.92,
      flatShading: true,
    });
    windowMats.push(mat);
    const mesh = new THREE.Mesh(merge(parts), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  const statics = new THREE.Mesh(merge(plainParts), vcMat);
  statics.castShadow = statics.receiveShadow = true;
  root.add(statics);
  for (const [color, parts] of batches.glowParts) root.add(new THREE.Mesh(merge(parts), glows.get(color, 0.5, 2)));

  addLamps(root, th, lampSpots);
  addTrees(root, th, treeSpots, rng);

  const lots = LOTS.map((l, i) => makeLot(i, l));
  for (const lot of lots) root.add(lot.group);

  const cars = makeCars(root, rng);
  const peds = makePeds(root, rng);

  return { id: def.id, theme: th, root, lots, windowMats, cars, peds, water };
}

function addBuilding(
  rng: Rng,
  th: CityTheme,
  b: Batches,
  x: number,
  z: number,
  maxW: number,
  maxD: number,
  centrality: number,
  heightScale = 1,
) {
  const w = rng.range(maxW * 0.72, maxW);
  const d = rng.range(maxD * 0.72, maxD);
  let h = rng.range(th.heights[0], th.heights[1]) * (1 + centrality * 0.5) * heightScale;
  if (heightScale >= 1 && rng.chance(th.tallChance * (0.4 + centrality * 1.5))) h = rng.range(th.tallHeights[0], th.tallHeights[1]);
  h = Math.max(FLOOR_H, Math.round(h / FLOOR_H) * FLOOR_H);
  // Keep venue lots visible from the default camera.
  const cap = viewHeightCap(x, z);
  if (h > cap) h = Math.max(FLOOR_H, Math.floor(cap / FLOOR_H) * FLOOR_H);
  const colorIdx = rng.int(0, th.buildings.length - 1);
  b.addWindow(colorIdx, windowBox(rng, w, h, d, xf(x, BASE_Y + h / 2, z)));
  let top = BASE_Y + h;

  const h2 = Math.max(FLOOR_H, Math.round(rng.range(6, h * 0.6) / FLOOR_H) * FLOOR_H);
  if (h >= 15 && h + h2 <= cap && rng.chance(0.55)) {
    b.addWindow(colorIdx, windowBox(rng, w * 0.7, h2, d * 0.7, xf(x, top + h2 / 2, z)));
    top += h2;
  }

  const pitched = th.roofStyle === 'pitched' || (th.roofStyle === 'mixed' && rng.chance(0.45));
  if (pitched && h <= 14) {
    const roofH = rng.range(1.6, 2.6);
    const g = new THREE.ConeGeometry(1, roofH, 4);
    g.rotateY(Math.PI / 4);
    g.scale((w / 2 / Math.SQRT1_2) * 1.08, 1, (d / 2 / Math.SQRT1_2) * 1.08);
    b.plainParts.push(tint(g, rng.pick(th.roofs), xf(x, top + roofH / 2, z)));
  } else {
    b.plainParts.push(box(w + 0.2, 0.25, d + 0.2, rng.pick(th.roofs), xf(x, top + 0.12, z)));
    if (rng.chance(0.6)) b.plainParts.push(box(rng.range(0.8, 1.6), 0.7, rng.range(0.8, 1.6), 0x8a8f96, xf(x + rng.range(-w / 4, w / 4), top + 0.6, z + rng.range(-d / 4, d / 4))));
    if (th.water === 'harbor' && rng.chance(0.3)) {
      b.plainParts.push(cyl(0.9, 0.9, 1.6, 7, 0x6b4a32, xf(x - w / 4, top + 1.6, z + d / 4)), cone(1.0, 0.7, 7, 0x4a3a2a, xf(x - w / 4, top + 2.75, z + d / 4)));
      b.plainParts.push(box(1.6, 0.8, 1.6, 0x444444, xf(x - w / 4, top + 0.4, z + d / 4)));
    }
    if (h >= 20 && rng.chance(0.5)) b.plainParts.push(cyl(0.05, 0.05, 4, 4, 0xaaaaaa, xf(x, top + 2, z)));
    if (th.extras.includes('park') && h >= 9 && rng.chance(0.25)) {
      const dome = new THREE.SphereGeometry(Math.min(w, d) * 0.35, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2);
      b.plainParts.push(tint(dome, 0x6f9a8a, xf(x, top + 0.2, z)));
    }
  }

  // Neon accents on taller buildings
  if (th.extras.includes('neon') && h >= 12 && rng.chance(0.55)) {
    const c = rng.pick(th.accents);
    const sh = h * rng.range(0.5, 0.9);
    const fz = z + d / 2 + 0.06;
    b.addGlow(c, plain(new THREE.BoxGeometry(0.18, sh, 0.12), xf(x - w / 2 + 0.2, BASE_Y + h - sh / 2 - 0.5, fz)));
    if (rng.chance(0.6)) b.addGlow(c, plain(new THREE.BoxGeometry(0.18, sh, 0.12), xf(x + w / 2 - 0.2, BASE_Y + h - sh / 2 - 0.5, fz)));
    if (rng.chance(0.5)) {
      const c2 = rng.pick(th.accents);
      b.addGlow(c2, plain(new THREE.BoxGeometry(w * 0.7, 1.6, 0.15), xf(x, top + 1.3, z + d / 4)));
      b.plainParts.push(box(0.15, 1.2, 0.15, 0x333333, xf(x, top + 0.4, z + d / 4)));
    }
  } else if (rng.chance(0.15)) {
    // Shop sign at street level
    b.addGlow(rng.pick(th.accents), plain(new THREE.BoxGeometry(Math.min(w * 0.6, 3), 0.5, 0.12), xf(x, BASE_Y + 2.6, z + d / 2 + 0.07)));
  }
}

function addLamps(root: THREE.Group, th: CityTheme, spots: { x: number; z: number; ry: number }[]) {
  const poleGeo = merge([cyl(0.07, 0.09, 3.4, 5, 0x3a3a40, xf(0, 1.7, 0)), box(0.9, 0.08, 0.08, 0x3a3a40, xf(0.42, 3.36, 0))]);
  const headGeo = plain(new THREE.BoxGeometry(0.5, 0.12, 0.28), xf(0.84, 3.28, 0));
  const poles = new THREE.InstancedMesh(poleGeo, vcMat, spots.length);
  const heads = new THREE.InstancedMesh(headGeo, glows.get(th.lamp, 0.1, 2.2), spots.length);
  spots.forEach((s, i) => {
    const m = xf(s.x, BASE_Y, s.z, s.ry);
    poles.setMatrixAt(i, m);
    heads.setMatrixAt(i, m);
  });
  poles.castShadow = true;
  root.add(poles, heads);
}

function addTrees(root: THREE.Group, th: CityTheme, spots: { x: number; z: number; s: number }[], rng: Rng) {
  if (spots.length === 0) return;
  let trunk: THREE.BufferGeometry;
  let crown: THREE.BufferGeometry;
  if (th.trees === 'pine') {
    trunk = cyl(0.12, 0.16, 1.0, 5, 0x5a3e2a, xf(0, 0.5, 0));
    crown = merge([plain(new THREE.ConeGeometry(1.2, 1.9, 6), xf(0, 1.8, 0)), plain(new THREE.ConeGeometry(0.85, 1.5, 6), xf(0, 2.8, 0))]);
  } else if (th.trees === 'palm') {
    trunk = merge([
      cyl(0.16, 0.2, 1.5, 5, 0x8a6a48, xf(0, 0.75, 0)),
      cyl(0.14, 0.16, 1.5, 5, 0x7f6040, xf(0.15, 2.2, 0, 0, 0, -0.12)),
      cyl(0.12, 0.14, 1.5, 5, 0x8a6a48, xf(0.42, 3.6, 0, 0, 0, -0.25)),
    ]);
    const leaves: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 6; k++) {
      const g = new THREE.BoxGeometry(2.3, 0.06, 0.55);
      g.translate(1.1, 0, 0);
      g.rotateZ(-0.38);
      g.rotateY((k / 6) * Math.PI * 2);
      g.translate(0.6, 4.35, 0);
      leaves.push(plain(g));
    }
    crown = merge(leaves);
  } else {
    trunk = cyl(0.14, 0.2, 1.4, 5, 0x6b4a32, xf(0, 0.7, 0));
    crown = plain(new THREE.IcosahedronGeometry(1.1, 0), xf(0, 2.15, 0));
  }
  const trunks = new THREE.InstancedMesh(trunk, vcMat, spots.length);
  const crowns = new THREE.InstancedMesh(crown, instMat, spots.length);
  const col = new THREE.Color();
  spots.forEach((s, i) => {
    const m = xf(s.x, BASE_Y, s.z, rng.range(0, Math.PI * 2), 0, 0, s.s, s.s, s.s);
    trunks.setMatrixAt(i, m);
    crowns.setMatrixAt(i, m);
    crowns.setColorAt(i, col.set(rng.pick(th.foliage)));
  });
  trunks.castShadow = crowns.castShadow = true;
  root.add(trunks, crowns);
}

function makeWater(root: THREE.Group, center: THREE.Vector3, w: number, d: number, color: number, rng: Rng) {
  const geo = new THREE.PlaneGeometry(w, d, 70, 30);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, rng.range(-0.25, 0.25));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1, flatShading: true }));
  mesh.position.copy(center);
  mesh.receiveShadow = true;
  root.add(mesh);
  return { mesh, base: Float32Array.from(pos.array as ArrayLike<number>) };
}

function makeLot(index: number, def: (typeof LOTS)[number]): LotView {
  const p = lotPlacement(def);
  const group = new THREE.Group();
  group.position.set(p.cx, BASE_Y, p.cz);
  if (p.facing < 0) group.rotation.y = Math.PI;

  const pad = new THREE.Mesh(box(PARCEL_SIZE, 0.08, PARCEL_SIZE, 0x45403a, xf(0, 0.04, 0)), vcMat);
  pad.receiveShadow = true;
  group.add(pad);

  const sign = makeLeaseSign();
  sign.position.set(1.3, 0, 2.2);
  group.add(sign);

  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), glows.get(0xff3d7f, 1.0, 2));
  marker.position.set(0, 3.2, 0);
  group.add(marker);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.3, 4.75, 40),
    new THREE.MeshBasicMaterial({ color: 0xff3d7f, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.12;
  ring.visible = false;
  group.add(ring);

  const tape = makeTape(PARCEL_SIZE + 0.4);
  tape.visible = false;
  group.add(tape);

  const hit = new THREE.Mesh(new THREE.BoxGeometry(PARCEL_SIZE + 0.4, 9, PARCEL_SIZE + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 4.5;
  hit.userData.lot = index;
  group.add(hit);

  const light = new THREE.PointLight(0xff3d7f, 0, 22, 2);
  light.position.set(0, 2.6, PARCEL_SIZE / 2 + 1.6);
  group.add(light);

  return {
    index,
    center: new THREE.Vector3(p.cx, BASE_Y, p.cz),
    facing: p.facing,
    door: new THREE.Vector3(p.cx, BASE_Y, p.doorZ),
    walkZ: p.walkZ,
    laneZ: p.laneZ,
    group,
    hit,
    ring,
    sign,
    marker,
    tape,
    light,
    model: null,
    modelType: null,
    height: 3.5,
  };
}

const CAR_COLORS = [0xd64045, 0x3c91e6, 0xf2c14e, 0xeeeeee, 0x333333, 0x5fad56, 0x9b5de5, 0xf15bb5, 0x8d99ae];

function makeCars(root: THREE.Group, rng: Rng): Car[] {
  const cars: Car[] = [];
  for (let i = 0; i < 16; i++) {
    const obj = makeCar(rng.pick(CAR_COLORS));
    const axis = rng.chance(0.5) ? 'x' : 'z';
    const dir = rng.chance(0.5) ? 1 : -1;
    const line = rng.pick(ROAD_LINES) + dir * ROAD * 0.22;
    const car: Car = { obj, axis, line, dir, pos: rng.range(-HALF, HALF), speed: rng.range(7, 12) };
    if (axis === 'x') obj.rotation.y = dir > 0 ? 0 : Math.PI;
    else obj.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    root.add(obj);
    cars.push(car);
  }
  return cars;
}

function makePeds(root: THREE.Group, rng: Rng): Ped[] {
  const peds: Ped[] = [];
  for (let i = 0; i < 28; i++) {
    const obj = makePerson(rng.next());
    const axis = rng.chance(0.5) ? 'x' : 'z';
    const bA = blockCenter(rng.int(0, GRID - 1));
    const bB = blockCenter(rng.int(0, GRID - 1));
    const line = bA + (rng.chance(0.5) ? 1 : -1) * (BLOCK / 2 - SIDEWALK / 2);
    const ped: Ped = {
      obj,
      axis,
      line,
      min: bB - BLOCK / 2 + 0.8,
      max: bB + BLOCK / 2 - 0.8,
      pos: bB + rng.range(-6, 6),
      dir: rng.chance(0.5) ? 1 : -1,
      speed: rng.range(1.0, 1.7),
      phase: rng.range(0, 10),
    };
    root.add(obj);
    peds.push(ped);
  }
  return peds;
}
