import * as THREE from 'three';
import type { CityDef, CityTheme, TreeKind } from '../config/cities';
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
import { planBuilding, writeBuilding, FLOOR } from './kit/buildings';
import { Parts } from './kit/materials';
import { foliageMaterial, treeGeometry } from './kit/nature';
import { box, cone, cyl, glows, makeCar, makeLeaseSign, makePerson, makeTape, merge, plain, vcMat, xf } from './props';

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
  cars: Car[];
  peds: Ped[];
  water: { mesh: THREE.Mesh; base: Float32Array } | null;
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

const QUAY = 0xd9d2c6;
const PASTEL_CONTAINERS = [0xff8fa3, 0x7fc8f8, 0xffd166, 0x8fd3b6, 0xc3a6ff, 0xffb385];
const UMBRELLAS = [0xff6f91, 0x00c2a8, 0xffc75f, 0x2f6fde, 0xff9671, 0xffffff];

export function buildCity(def: CityDef): CityView {
  const th = def.theme;
  const rng = new Rng(th.seed);
  const root = new THREE.Group();
  root.name = def.id;
  const kit = new Parts();
  const plainParts: THREE.BufferGeometry[] = [];

  // Ground
  // Land stops at the shore so the sea can run out to the horizon.
  const gx1 = th.water === 'beach' ? HALF + 29 : 450;
  const gz1 = th.water === 'harbor' ? HALF + 14 : 450;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(gx1 + 450, gz1 + 450), new THREE.MeshStandardMaterial({ color: th.ground, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((gx1 - 450) / 2, 0, (gz1 - 450) / 2);
  ground.receiveShadow = true;
  root.add(ground);

  // Roads: lane dashes and zebra crossings in clean white.
  const L = HALF * 2;
  const roadParts: THREE.BufferGeometry[] = [];
  const line = th.roadLine;
  for (const r of ROAD_LINES) {
    roadParts.push(box(L, 0.04, ROAD, th.road, xf(0, 0.02, r)), box(ROAD, 0.04, L, th.road, xf(r, 0.021, 0)));
    for (let p = -HALF + 2; p < HALF - 2; p += 4) {
      if (ROAD_LINES.some((c) => Math.abs(p - c) < ROAD / 2 + 3)) continue;
      roadParts.push(box(1.8, 0.03, 0.16, line, xf(p, 0.05, r)), box(0.16, 0.03, 1.8, line, xf(r, 0.05, p)));
    }
  }
  const lim = HALF - ROAD;
  for (const rx of ROAD_LINES) {
    for (const rz of ROAD_LINES) {
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const cx = rx + dx * (ROAD / 2 + 1.1);
        const cz = rz + dz * (ROAD / 2 + 1.1);
        if (Math.abs(cx) > lim + ROAD / 2 || Math.abs(cz) > lim + ROAD / 2) continue;
        for (let k = -ROAD / 2 + 0.7; k <= ROAD / 2 - 0.6; k += 0.9) {
          if (dx !== 0) roadParts.push(box(1.7, 0.03, 0.45, line, xf(cx, 0.05, rz + k)));
          else roadParts.push(box(0.45, 0.03, 1.7, line, xf(rx + k, 0.05, cz)));
        }
      }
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

  const treeSpots: TreeSpot[] = [];
  const tree = (x: number, z: number, s: number) => treeSpots.push({ x, z, s, kind: rng.pick(th.trees) });
  const lampSpots: { x: number; z: number; ry: number }[] = [];
  const paving = new THREE.Color(th.sidewalk).multiplyScalar(0.93).getHex();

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
        if (rng.chance(th.treeDensity)) tree(cx + ox, cz + oz, rng.range(0.7, 1.0));
      }

      if (parkBlocks.has(`${bx},${bz}`)) {
        plainParts.push(box(inner, 0.08, inner, th.park, xf(cx, BASE_Y + 0.04, cz)));
        plainParts.push(box(inner, 0.09, 1.4, th.sidewalk, xf(cx, BASE_Y + 0.05, cz)), box(1.4, 0.09, inner, th.sidewalk, xf(cx, BASE_Y + 0.05, cz)));
        plainParts.push(cyl(1.7, 1.8, 0.5, 12, 0xffffff, xf(cx, BASE_Y + 0.25, cz)), cyl(1.35, 1.35, 0.52, 12, 0x5fd0e6, xf(cx, BASE_Y + 0.27, cz)));
        plainParts.push(cyl(0.18, 0.25, 1.4, 8, 0xffffff, xf(cx, BASE_Y + 0.7, cz)), cyl(0.6, 0.15, 0.25, 8, 0xffffff, xf(cx, BASE_Y + 1.45, cz)));
        for (let i = 0; i < 9; i++) {
          const x = cx + rng.range(-inner / 2 + 1, inner / 2 - 1);
          const z = cz + rng.range(-inner / 2 + 1, inner / 2 - 1);
          if (Math.abs(x - cx) < 1.6 || Math.abs(z - cz) < 1.6) continue;
          tree(x, z, rng.range(0.8, 1.3));
        }
        continue;
      }

      plainParts.push(box(inner, 0.05, inner, paving, xf(cx, BASE_Y + 0.02, cz)));
      for (let q = 0; q < 4; q++) {
        if (LOTS.some((l) => l.bx === bx && l.bz === bz && l.q === q)) continue;
        const px = cx + (q % 2 === 0 ? -PARCEL_OFFSET : PARCEL_OFFSET);
        const pz = cz + (q < 2 ? -PARCEL_OFFSET : PARCEL_OFFSET);
        // Face the street: the block's near z edge, or sometimes its near x edge.
        const rot = rng.chance(0.6) ? (q < 2 ? Math.PI : 0) : q % 2 === 0 ? -Math.PI / 2 : Math.PI / 2;
        addBuilding(kit, rng, th, px, pz, rot, PARCEL_SIZE, centrality, 1, false);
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
      // Face the city.
      const rot = side === '-x' ? Math.PI / 2 : side === '+x' ? -Math.PI / 2 : side === '-z' ? 0 : Math.PI;
      if (rng.chance(0.55)) addBuilding(kit, rng, th, x, z, rot, rng.range(5, 8), 0, 0.7, true);
      else for (let t = 0; t < 2; t++) tree(x + rng.range(-3, 3), z + rng.range(-3, 3), rng.range(0.8, 1.2));
    }
  }

  // Water features
  let water: CityView['water'] = null;
  if (th.water === 'harbor') {
    plainParts.push(box(HALF * 2 + 60, 1.2, 14, QUAY, xf(0, -0.35, HALF + 7)));
    plainParts.push(box(HALF * 2 + 60, 0.08, 0.5, 0xffffff, xf(0, 0.29, HALF + 13.6)));
    for (let i = 0; i < 26; i++) {
      const x = rng.range(-HALF + 4, HALF - 4);
      const z = HALF + rng.range(3, 11);
      const stack = rng.int(1, 3);
      const c = rng.pick(PASTEL_CONTAINERS);
      for (let k = 0; k < stack; k++) plainParts.push(box(6, 2.5, 2.4, c, xf(x, 0.25 + 1.25 + k * 2.5, z)));
    }
    for (const x of [-34, 2, 38]) {
      const col = 0xff6f61;
      for (const [lx, lz] of [
        [-3, -2],
        [3, -2],
        [-3, 2],
        [3, 2],
      ]) {
        plainParts.push(box(0.7, 16, 0.7, col, xf(x + lx, 8.25, HALF + 8 + lz)));
      }
      plainParts.push(box(7.4, 1.4, 5, col, xf(x, 16.6, HALF + 8)), box(2, 1.2, 30, 0xffffff, xf(x, 17.8, HALF + 16)));
      plainParts.push(box(2.4, 2, 2.4, 0x2f6fde, xf(x, 18.2, HALF + 4)));
    }
    // A white ferry with a blue stripe
    plainParts.push(
      box(40, 4, 9, 0xf7f7f7, xf(10, 0.6, HALF + 30)),
      box(40.2, 0.6, 9.2, 0x2f6fde, xf(10, 2.0, HALF + 30)),
      box(40.2, 0.8, 9.2, 0xd64545, xf(10, -1.0, HALF + 30)),
      box(14, 3, 7, 0xffffff, xf(-2, 4.1, HALF + 30)),
      box(14.1, 0.9, 7.1, 0x2b4f9e, xf(-2, 4.3, HALF + 30)),
      box(6, 2.4, 5, 0xffffff, xf(-4, 6.8, HALF + 30)),
      cyl(0.9, 1.0, 2.6, 10, 0xff6f61, xf(6, 6.7, HALF + 30)),
    );
    // Yachts moored off the quay
    for (let i = 0; i < 5; i++) {
      const x = -50 + i * 21 + rng.range(-4, 4);
      const z = HALF + 19 + rng.range(-1, 2);
      plainParts.push(box(6, 1.1, 2.2, 0xffffff, xf(x, 0.0, z)), box(6.05, 0.25, 2.25, rng.pick([0x2f6fde, 0x18a999, 0xff6f91]), xf(x, 0.35, z)));
      plainParts.push(box(2.6, 0.9, 1.6, 0xf4f4f4, xf(x - 0.4, 1.0, z)), box(2.62, 0.35, 1.62, 0x2b4f9e, xf(x - 0.4, 1.15, z)));
      if (rng.chance(0.6)) plainParts.push(cyl(0.06, 0.06, 7, 4, 0xffffff, xf(x + 0.6, 4.0, z)));
    }
    water = makeWater(root, new THREE.Vector3(0, -0.8, HALF + 160), 700, 290, 0x2a63c4, rng);
    openSea(root, -1500, 1500, HALF + 14, 1500, 0x2a63c4);
  } else if (th.water === 'beach') {
    plainParts.push(box(30, 0.3, HALF * 2 + 80, 0xf3e2c0, xf(HALF + 14, 0.05, 0)));
    // The seaside promenade railing
    for (let z = -HALF - 38; z < HALF + 38; z += 1.6) plainParts.push(box(0.12, 1.0, 0.12, 0xffffff, xf(HALF + 1.4, 0.7, z)));
    plainParts.push(box(0.16, 0.12, HALF * 2 + 76, 0xffffff, xf(HALF + 1.4, 1.2, 0)), box(0.1, 0.08, HALF * 2 + 76, 0xffffff, xf(HALF + 1.4, 0.75, 0)));
    for (let i = 0; i < 22; i++) {
      const x = HALF + rng.range(8, 24);
      const z = rng.range(-HALF, HALF);
      const c = rng.pick(UMBRELLAS);
      plainParts.push(cyl(0.06, 0.06, 2.4, 4, 0xeeeeee, xf(x, 1.3, z)), cone(1.5, 0.7, 8, c, xf(x, 2.5, z)));
      plainParts.push(box(1.8, 0.06, 0.9, rng.pick(UMBRELLAS), xf(x + 1.2, 0.24, z + 0.4, rng.range(0, Math.PI))));
    }
    for (let i = 0; i < 18; i++) tree(HALF + rng.range(3, 7), rng.range(-HALF - 20, HALF + 20), rng.range(1.0, 1.35));
    water = makeWater(root, new THREE.Vector3(HALF + 175, -0.5, 0), 300, 700, 0x2c7fd6, rng);
    openSea(root, HALF + 29, 1500, -1500, 1500, 0x2c7fd6);
  }

  // Merge static geometry
  const statics = new THREE.Mesh(merge(plainParts), vcMat);
  statics.castShadow = statics.receiveShadow = true;
  root.add(statics);
  for (const mesh of kit.meshes()) root.add(mesh);

  addLamps(root, th, lampSpots);
  addTrees(root, th, treeSpots, rng);

  const lots = LOTS.map((l, i) => makeLot(i, l));
  for (const lot of lots) root.add(lot.group);

  const cars = makeCars(root, rng);
  const peds = makePeds(root, rng);

  return { id: def.id, theme: th, root, lots, cars, peds, water };
}

const _place = new THREE.Matrix4();
const _turn = new THREE.Matrix4();

function addBuilding(
  kit: Parts,
  rng: Rng,
  th: CityTheme,
  x: number,
  z: number,
  rot: number,
  size: number,
  centrality: number,
  heightScale: number,
  lite: boolean,
) {
  const w = rng.range(size * 0.78, size);
  const d = rng.range(size * 0.78, size);
  let h = rng.range(th.heights[0], th.heights[1]) * (1 + centrality * 0.5) * heightScale;
  if (!lite && rng.chance(th.tallChance * (0.4 + centrality * 1.5))) h = rng.range(th.tallHeights[0], th.tallHeights[1]);
  // Keep venue lots visible from the default camera.
  const cap = Math.min(viewHeightCap(x, z), 60);
  const spec = planBuilding(rng, th, w, d, Math.max(FLOOR, h), Math.max(FLOOR + 0.5, cap), lite);
  kit.at(_place.makeTranslation(x, BASE_Y, z).multiply(_turn.makeRotationY(rot)));
  writeBuilding(kit, rng, spec);
  kit.at(null);
}

function addLamps(root: THREE.Group, th: CityTheme, spots: { x: number; z: number; ry: number }[]) {
  const poleGeo = merge([cyl(0.07, 0.09, 3.4, 6, 0xeef0f4, xf(0, 1.7, 0)), box(0.9, 0.08, 0.08, 0xeef0f4, xf(0.42, 3.36, 0))]);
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

interface TreeSpot {
  x: number;
  z: number;
  s: number;
  kind: TreeKind;
}

function addTrees(root: THREE.Group, th: CityTheme, spots: TreeSpot[], rng: Rng) {
  const col = new THREE.Color();
  for (const kind of new Set(spots.map((s) => s.kind))) {
    const mine = spots.filter((s) => s.kind === kind);
    const mesh = new THREE.InstancedMesh(treeGeometry(kind, th.foliage), foliageMaterial(), mine.length);
    mine.forEach((s, i) => {
      mesh.setMatrixAt(i, xf(s.x, BASE_Y, s.z, rng.range(0, Math.PI * 2), 0, 0, s.s, s.s, s.s));
      const k = rng.range(0.88, 1.08);
      mesh.setColorAt(i, col.setRGB(k, k, k));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}

function makeWater(root: THREE.Group, center: THREE.Vector3, w: number, d: number, color: number, rng: Rng) {
  const geo = new THREE.PlaneGeometry(w, d, 70, 30);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, rng.range(-0.25, 0.25));
  // No fog on the sea: it stays a deep blue band right up to the horizon, as in city-pop art.
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1, flatShading: true, fog: false }));
  mesh.position.copy(center);
  mesh.receiveShadow = true;
  root.add(mesh);
  return { mesh, base: Float32Array.from(pos.array as ArrayLike<number>) };
}

/** Flat open sea under and beyond the animated water, out to the horizon. */
function openSea(root: THREE.Group, x0: number, x1: number, z0: number, z1: number, color: number) {
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(x1 - x0, z1 - z0),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.92), roughness: 0.4, metalness: 0.1, fog: false }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set((x0 + x1) / 2, -0.9, (z0 + z1) / 2);
  root.add(sea);
}

function makeLot(index: number, def: (typeof LOTS)[number]): LotView {
  const p = lotPlacement(def);
  const group = new THREE.Group();
  group.position.set(p.cx, BASE_Y, p.cz);
  if (p.facing < 0) group.rotation.y = Math.PI;

  const pad = new THREE.Mesh(box(PARCEL_SIZE, 0.08, PARCEL_SIZE, 0xe2d6ca, xf(0, 0.04, 0)), vcMat);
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

/** Eighties paint: red convertibles, white coupés, teal, lemon, navy, pink. */
const CAR_COLORS = [0xe63946, 0xffffff, 0x2ec4b6, 0xffd166, 0x1d3557, 0xff8fab, 0x8ecae6, 0xf4f1ea];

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
