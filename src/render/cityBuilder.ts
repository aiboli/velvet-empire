import * as THREE from 'three';
import type { CityDef, CityTheme, TreeKind } from '../config/cities';
import { getPlan } from '../plan/build';
import { buildFootpaths } from '../plan/footpaths';
import { getMedianRuns, medianTrees } from '../plan/streets';
import { add, bbox, dist, inPoly, lineLength, mul, norm, offset, pointAlong, right, sub } from '../plan/geom';
import type { CityPlan, PlanLot, Poly, Pt } from '../plan/types';
import { Rng } from '../sim/rng';
import { FLOOR, planBuilding, writeBuilding } from './kit/buildings';
import { Parts } from './kit/materials';
import { foliageMaterial, treeGeometry } from './kit/nature';
import { BASE_Y, PARCEL_SIZE, viewHeightCap } from './layout';
import { buildSurfaces, inArea } from './planSurfaces';
import { box, cone, cyl, glows, makeLeaseSign, makeTape, merge, plain, vcMat, xf } from './props';
import { Traffic } from './traffic';
import { Fleet } from './fleet';
import { Ground, fillAlleys, litterStreets, pipeWalls } from './noir/backstreets';
import { pasteAlleys, pasteWalls, tagLamps, writeStands } from './noir/billPosting';
import { planNoir, roofHeight, writeNoirBuilding, type NoirSpec } from './noir/buildings';
import { billboard, writeCurio } from './noir/curios';
import { planCurios } from './noir/curioSites';
import { writeDockyard } from './noir/dockyard';
import { clockHands } from './noir/clocks';
import { monument } from './noir/harbour';
import { bakePools, buildCones, harbourWater, noirMaterials, type PoolMaps } from './noir/light';
import { NoirParts, type PostedBill } from './noir/parts';
import { dressFronts, plantPoles, stringAlleys, stringStreets } from './noir/overhead';
import { writeLamp } from './noir/street';
import { noirLot } from './noir/venues';
import { SURF } from './noir/surface';
import { buildLandmarks, type LandmarkView } from './noir/landmarks';
import type { Roof } from './scenes/viewpoint';
import { dressStreets } from './noir/roadDetails';
import { inTown, outskirts } from './noir/rounds';

/**
 * Builds a city in 3D from its plan (plan/build.ts): the ground and streets, every building on
 * its plot facing its street, the venue lots, trees, street lamps, the harbour or beach, the
 * station, and the traffic. The same plan draws the paper city map, so the two always match.
 */

export interface LotView {
  index: number;
  center: THREE.Vector3;
  /** Rotation about y that turns the lot's front (local +z) towards its street. */
  rot: number;
  door: THREE.Vector3;
  /** On the sidewalk in front of the door, the street's direction, and how far you can walk each way. */
  walk: THREE.Vector3;
  along: THREE.Vector3;
  span: [number, number];
  /** A drive along the streets to the kerb in front (police cars). */
  approach: THREE.Vector3[];
  group: THREE.Group;
  hit: THREE.Mesh;
  ring: THREE.Mesh;
  sign: THREE.Group;
  marker: THREE.Mesh;
  tape: THREE.Mesh;
  light: THREE.PointLight;
  model: THREE.Group | null;
  modelType: string | null;
  /** What the model shows: its type (and, in noir, its name). */
  modelKey: string | null;
  height: number;
}

export interface CityView {
  id: string;
  theme: CityTheme;
  plan: CityPlan;
  root: THREE.Group;
  lots: LotView[];
  landmarks: LandmarkView[];
  landmarkBlockers: THREE.Mesh[];
  /** Posters and notices that can be read close up (noir kit). */
  bills: PostedBill[];
  /** The simpler buildings as boxes, for finding a clear view of a street scene (the others are in landmarkBlockers). */
  roofs: Roof[];
  /** The crowns of the trees, for the same. */
  crowns: Roof[];
  traffic: Traffic;
  setClock?: (hour: number) => void;
  /** Your drivers' cars. */
  fleet: Fleet;
  water: { mesh: THREE.Mesh; base: Float32Array } | null;
  /** Noir kit: the baked pools of street light and neon (render/noir/light.ts). */
  pools: PoolMaps | null;
}

const PASTEL_CONTAINERS = [0xff8fa3, 0x7fc8f8, 0xffd166, 0x8fd3b6, 0xc3a6ff, 0xffb385];
const UMBRELLAS = [0xff6f91, 0x00c2a8, 0xffc75f, 0x2f6fde, 0xff9671, 0xffffff];

/** Rotation about y that turns local +z towards a map direction. */
const facing = (f: Pt) => Math.atan2(f.x, f.y);

export function buildCity(def: CityDef): CityView {
  const th = def.theme;
  const plan = getPlan(def.id);
  const rng = new Rng(th.seed);
  const root = new THREE.Group();
  root.name = def.id;
  // Around where you play, around where the camera goes, and how far off the simple buildings start.
  const near = offset([plan.zone], 45)[0] ?? plan.zone;
  const far = plan.view === plan.zone ? near : offset([plan.view], 45)[0] ?? near;
  const full = plan.view === plan.zone ? plan.zone : offset([plan.view], 20)[0] ?? plan.view;

  // Ground, streets, blocks, river, railway bed.
  const noir = th.kit === 'noir';
  const solidMat = noir ? noirMaterials().solid : vcMat;
  const surf = buildSurfaces(plan, th, far);
  const ground = new THREE.Mesh(surf.geo.build(), noir ? noirMaterials().ground : vcMat);
  ground.receiveShadow = true;
  root.add(ground);

  const kit = new Parts();
  // The noir kit writes buildings, lamps and their lights into one set of parts.
  const np = noir ? new NoirParts() : null;
  const sites = np && plan.id === 'rustport' ? buildLandmarks(plan, root, np) : null;
  const landmarks = sites?.landmarks ?? [];
  const landmarkBlockers: THREE.Mesh[] = [];
  const roofs: Roof[] = [];
  const ranges: [number, number, Pt?][] = [];
  // Every spot along the kerbs: dressing the streets uses some of them up.
  const kerbs = [...surf.kerbs];
  const fixtures = np ? dressStreets(root, np, plan, surf.kerbs, near, far, sites?.blocks) : [];
  const parts: THREE.BufferGeometry[] = [];
  const treeSpots: TreeSpot[] = [];
  // The one-off buildings look after their own ground: no ordinary tree or lamp goes on it.
  const land = sites ? plan.landmarks.flatMap((l) => l.site?.land ?? []) : [];
  const tree = (p: Pt, s: number, kind = rng.pick(th.trees)) => {
    if (!inArea(p, land)) treeSpots.push({ x: p.x, z: p.y, s, kind });
  };
  const lampSpots: { x: number; z: number; ry: number }[] = [];

  // Buildings, each on its plot and facing its street.
  // Keep the lots, and the spot the camera opens on, in view from the default camera.
  const lotPts = [...plan.lots.map((l) => l.c), plan.start];
  const themes = new Map<string, CityTheme>();
  const themeOf = (id: string) => {
    let t = themes.get(id);
    if (!t) {
      const d = plan.districts.find((x) => x.id === id)?.character;
      t = {
        ...th,
        styles: d?.styles ?? th.styles,
        heights: (d?.heights as [number, number]) ?? th.heights,
        tallChance: d?.tall ?? th.tallChance,
        pitched: d?.pitched ?? th.pitched,
      };
      themes.set(id, t);
    }
    return t;
  };
  const hotels: Pt[] = [];
  const headroom = (p: Pt) => Math.min(viewHeightCap(p.x, p.y, lotPts), 60);
  const curios = sites ? planCurios(plan, sites.blocks, headroom) : null;
  const ads: { p: Pt; ad: number }[] = [];
  // Simple on the plan, but close enough to see properly: built once the rest of town stands, from
  // seeds of their own, so nothing else changes.
  const later: (() => void)[] = [];
  for (const [index, p] of plan.parcels.entries()) {
    const dt = themeOf(p.district);
    const w = p.w * rng.range(0.88, 1);
    const d = p.d * rng.range(0.86, 1);
    let h = rng.range(dt.heights[0], dt.heights[1]) * (1 + (1 - p.far) * 0.3) * (p.lite ? 0.85 : 1);
    if (!p.lite && rng.chance(dt.tallChance * (0.4 + (1 - p.far) * 1.5))) h = rng.range(dt.tallHeights[0], dt.tallHeights[1]);
    const cap = headroom(p.c);
    const spec = planBuilding(rng, dt, w, d, Math.max(FLOOR, h), Math.max(FLOOR + 0.5, cap), p.lite);
    // Keep the facade on the street line when the building is shallower than its plot.
    const c = add(p.c, mul(p.f, (p.d - d) / 2));
    if (np) {
      const plot = (rng: Rng, lite: boolean) => planNoir(rng, spec.style, p.district, w, d, Math.max(FLOOR, h), Math.max(FLOOR + 0.5, cap), lite);
      /** Settles a design on its plot, and says where the middle of it comes. */
      const settle = (design: NoirSpec): Pt => {
        // Keep the neon hotel blades as landmarks, with other businesses between them.
        if (design.commercial === 'hotel') {
          if (hotels.some(other => dist(other, p.c) < 34)) design.commercial = undefined;
          else hotels.push(p.c);
        }
        // Loading docks and brownstone steps belong inside their parcel, not across the footway.
        const recess = Math.min(Math.max(0, d - 2.5), design.stoop ? 1.95 : design.type === 'loft' ? 1.6 : 0);
        if (design.lite || !recess) return c;
        design.d -= recess;
        return add(c, mul(p.f, -recess / 2));
      };
      const raise = (write: () => void, c: Pt, f: Pt, lite: boolean) => {
        const start = np.solid.pos.length;
        np.at(_place.makeTranslation(c.x, BASE_Y, c.y).multiply(_turn.makeRotationY(facing(f))));
        write();
        np.at(null);
        for (const wall of [...np.walls, ...np.facades]) wall.district ??= p.district;
        if (sites && !lite) ranges.push([start, np.solid.pos.length, f]);
      };
      const house = (rng: Rng, design: NoirSpec, c: Pt, within: Poly) => raise(() => {
        writeNoirBuilding(np, rng, design);
        // Here and there an advertisement over the roof line, on a front the camera looks at.
        const roof = roofHeight(design), wide = Math.min(design.w - 0.3, 6.2);
        if (!sites || design.lite) roofs.push({ c, f: p.f, w: design.w, d: design.d, y0: BASE_Y, y1: BASE_Y + roof });
        if (curios && !design.lite && design.type !== 'shed' && !design.commercial && wide > 4.2 && p.f.y > 0.2 && roof + 1.1 + wide / 2 < design.maxH
          && inPoly(p.c, within) && !ads.some(q => dist(q.p, p.c) < 30)) {
          // Never the same one as on the nearest roof.
          const next = ads.reduce<{ p: Pt; ad: number } | null>((a, b) => (a && dist(a.p, p.c) < dist(b.p, p.c) ? a : b), null);
          const ad = next ? next.ad + 1 : 0;
          ads.push({ p: p.c, ad });
          billboard(np, new Rng(th.seed * 37 + index), wide, design.d / 2 - 0.4, roof, 0.95, ad);
        }
      }, c, p.f, design.lite);

      const design = plot(rng, p.lite), middle = settle(design);
      const curio = curios?.get(index), outer = !!sites && p.lite && inPoly(p.c, full);
      const given = p.cleared || sites?.blocks.has(p.block);
      // Consume the same seeded choices on replaced parcels so the rest of town stays put.
      if (curio !== undefined || given || outer) writeNoirBuilding(new NoirParts(), rng, design);
      if (curio === null || given) continue;
      if (curio) {
        const site = outer ? { ...curio, lite: false } : curio;
        const put = () => raise(() => writeCurio(np, new Rng(th.seed * 31 + index), site), site.c, site.f, p.lite && !outer);
        if (outer) later.push(put);
        else put();
      } else if (outer) later.push(() => {
        const own = new Rng(th.seed * 43 + index), design = plot(own, false);
        house(own, design, settle(design), plan.view);
      });
      else house(rng, design, middle, plan.zone);
    } else {
      kit.at(_place.makeTranslation(c.x, BASE_Y, c.y).multiply(_turn.makeRotationY(facing(p.f))));
      writeBuilding(kit, rng, spec);
      kit.at(null);
      roofs.push({ c, f: p.f, w, d, y0: BASE_Y, y1: BASE_Y + spec.floors * FLOOR + 1 });
    }
  }
  const settled = np?.facades.length ?? 0;
  for (const build of later) build();
  if (np) for (const f of np.facades.slice(settled)) f.outer = true;

  // Street trees and lamps along the kerbs (lamps only where the camera goes, the furthest ones last).
  const walks = plan.lots.map((l) => l.walk);
  const farLamps: typeof lampSpots = [];
  let k = 0;
  for (const kb of surf.kerbs) {
    k++;
    if (walks.some((w) => dist(w, kb.p) < 5)) continue;
    const isNear = inPoly(kb.p, near);
    // Keep the poles on the kerb side of the 0.98 m walking line.
    const at = sites ? add(kb.p, mul(kb.out, 0.21)) : kb.p;
    if (k % 4 === 0 && (isNear || (inPoly(kb.p, far) && !kb.taken))) {
      if (!inArea(at, land)) (isNear ? lampSpots : farLamps).push({ x: at.x, z: at.y, ry: Math.atan2(-kb.out.y, kb.out.x) });
    } else if (k % 2 === 1 && rng.chance(th.treeDensity * (isNear ? 1 : 0.6))) {
      const size = rng.range(0.7, 1.0), kind = rng.pick(th.trees);
      if (!kb.taken) tree(at, size, kind);
    }
  }
  const nearLamps = lampSpots.length;
  lampSpots.push(...farLamps);

  // Notice boards and advertising columns, with nothing planted between them and the street.
  let stands: Pt[] = [];
  if (np && sites) {
    stands = writeStands(np, plan, kerbs, fixtures, lampSpots);
    const clear = treeSpots.filter(t => !stands.some(s => Math.hypot(s.x - t.x, s.y - t.z) < 3));
    treeSpots.splice(0, treeSpots.length, ...clear);
  }

  // Parks: trees and a fountain.
  for (const b of plan.blocks) {
    if (b.kind === 'park') {
      const lawn = offset([b.poly], -2.4);
      const bb = bbox(b.poly);
      const n = Math.round(b.area / 42);
      for (let i = 0, tries = 0; i < n && tries < n * 8; tries++) {
        const p = { x: rng.range(bb.x0, bb.x1), y: rng.range(bb.y0, bb.y1) };
        if (!lawn.some((l) => inPoly(p, l))) continue;
        tree(p, rng.range(0.8, 1.3));
        i++;
      }
      if (b.area > 500) {
        const c = { x: (bb.x0 + bb.x1) / 2, y: (bb.y0 + bb.y1) / 2 };
        if (inPoly(c, b.poly)) fountain(parts, c, BASE_Y, th);
      }
    } else if (b.kind === 'plaza' && b.area > 60) {
      const bb = bbox(b.poly);
      const c = { x: (bb.x0 + bb.x1) / 2, y: (bb.y0 + bb.y1) / 2 };
      if (inPoly(c, offset([b.poly], -1.5)[0] ?? b.poly)) tree(c, 1.1);
    }
  }
  for (const isl of plan.islands) {
    parts.push(cyl(isl.r, isl.r + 0.1, 0.3, 28, th.stone ?? 0xe8e2d4, xf(isl.c.x, 0.15, isl.c.y)), cyl(isl.r - 0.5, isl.r - 0.5, 0.32, 28, th.park, xf(isl.c.x, 0.17, isl.c.y)));
    if (np) {
      monument(np, isl.c, isl.r);
    } else if (isl.r > 4) fountain(parts, isl.c, 0.3, th);
    else tree(isl.c, 1.2);
  }

  // Boulevard trees on the median.
  if (np) plantMedian(np, plan, new Rng(th.seed + 61), far, tree);
  else for (const e of plan.edges) {
    if (!plan.roads[e.road].boulevard) continue;
    const A = plan.nodes[e.a].p;
    const B = plan.nodes[e.b].p;
    const d = norm(sub(B, A));
    for (let s = 6; s < e.len - 6; s += 7.5) tree(add(A, mul(d, s)), rng.range(0.9, 1.15));
  }

  // Trees along the river walk.
  if (plan.river) {
    const L = lineLength(plan.river.line);
    const approaches = noir ? buildFootpaths(plan).bridges.flatMap(({ line }) => [line[0], line[line.length - 1]]) : [];
    for (const side of [-1, 1]) {
      for (let s = 4; s < L; s += 9) {
        const at = pointAlong(plan.river.line, s);
        const p = add(at.p, mul(right(at.dir), side * (plan.river.width / 2 + 1.4)));
        if (!plan.land.some((l) => inPoly(p, l)) || inArea(p, plan.roadArea)) continue;
        if (!approaches.some(q => dist(q, p) < 2.8)) tree(p, rng.range(0.8, 1.05));
      }
    }
  }

  // Countryside past the edge of town.
  const bb = plan.bounds;
  for (let i = 0; i < 420; i++) {
    const p = { x: rng.range(bb.x0 - 90, bb.x1 + 90), y: rng.range(bb.y0 - 90, bb.y1 + 90) };
    if (plan.land.some((l) => inPoly(p, l)) || plan.sea.some((s) => inPoly(p, s))) continue;
    tree(p, rng.range(0.9, 1.4));
  }

  // The harbour, the beach, the station.
  const quayStart = np?.solid.pos.length ?? 0;
  if (th.water === 'harbor') harbour(parts, plan, surf.quayEdges, rng, th, np, headroom);
  if (sites && np && np.solid.pos.length > quayStart) ranges.push([quayStart, np.solid.pos.length]);
  if (th.water === 'beach') beach(parts, plan, rng, tree);
  // Rustport's own station is one of its landmarks (noir/unionStation.ts).
  if (!sites) station(parts, plan, noir);
  railway(parts, plan, noir);

  if (parts.length) {
    const statics = new THREE.Mesh(merge(parts), solidMat);
    statics.castShadow = statics.receiveShadow = true;
    root.add(statics);
  }
  for (const mesh of kit.meshes()) root.add(mesh);
  let pools: PoolMaps | null = null;
  let setClock: CityView['setClock'];
  if (np) {
    // Sodium lamps; then every light that throws light around is baked into the pools and cones.
    const own = new Rng(th.seed * 47);
    lampSpots.forEach((s, i) => {
      np.at(xf(s.x, BASE_Y, s.z, s.ry));
      writeLamp(np, (i < nearLamps ? rng : own).next());
    });
    np.at(null);
    if (sites) {
      const rounds = [inTown(plan), outskirts(plan)];
      for (const round of rounds) {
        pasteWalls(np, plan, round);
        pasteAlleys(np, plan, round);
        tagLamps(np, lampSpots, q => plan.blocks.find(b => inPoly(q, b.poly))?.district, round);
      }
      const ground = new Ground(plan, np, fixtures, stands);
      const posts = [...lampSpots, ...treeSpots].map(s => ({ x: s.x, y: s.z }));
      posts.push(...plantPoles(np, ground, surf.kerbs, posts, rounds));
      for (const round of rounds) {
        pipeWalls(np, ground, round);
        litterStreets(np, ground, { drains: surf.drains, kerbs, spare: surf.kerbs, posts }, round);
        fillAlleys(np, ground, round);
        dressFronts(np, ground, round);
        stringStreets(np, ground, round);
        stringAlleys(np, ground, round);
      }
    }
    const meshes = np.meshes();
    root.add(...meshes);
    if (np.dials.length) setClock = clockHands(root, np.dials);
    // The buildings are drawn in one batch. Give the picker per-building bounds
    // using views into its position buffer, without extra draw calls or vertex copies.
    const positions = meshes[0].geometry.getAttribute('position').array;
    for (const [start, end, front] of ranges) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions.subarray(start, end), 3));
      const mesh = new THREE.Mesh(geometry, solidMat);
      mesh.userData.front = front;
      landmarkBlockers.push(mesh);
    }
    pools = bakeCityPools(np);
    const cones = buildCones(np.emitters, BASE_Y);
    if (cones) root.add(cones);
  } else addLamps(root, th, lampSpots);
  const crowns = addTrees(root, th, treeSpots, rng);

  // The sea out to the horizon.
  let water: CityView['water'] = null;
  if (plan.sea.length) {
    const coast = bbox(plan.land);
    const sb = bbox(plan.sea);
    if (th.water === 'beach') {
      water = makeWater(root, new THREE.Vector3(coast.x1 + 150, -0.5, (coast.y0 + coast.y1) / 2), 300, 700, 0x2c7fd6, rng);
      openSea(root, Math.max(sb.x0, coast.x0) - 5, 1500, -1500, 1500, 0x2c7fd6);
    } else {
      const sea = th.waterColor ?? 0x2a63c4;
      // Its near edge is out of sight under the town, and dips beneath the river.
      const z0 = sb.y0 - 6, z1 = coast.y1 + 295;
      water = makeWater(root, new THREE.Vector3((coast.x0 + coast.x1) / 2, -0.8, (z0 + z1) / 2), 700, z1 - z0, sea, rng, noir);
      for (let i = 0; i < water.base.length && water.base[i + 2] < (z0 - z1) / 2 + 1; i += 3) water.base[i + 1] -= 0.7;
      openSea(root, -1500, 1500, Math.max(sb.y0, coast.y0) - 5, 1500, sea, noir);
    }
  }
  if (plan.river) {
    const geo = new THREE.ShapeGeometry(plan.river.water.map((w) => new THREE.Shape(w.map((p) => new THREE.Vector2(p.x, -p.y)))));
    geo.rotateX(-Math.PI / 2);
    // It runs out under the sea.
    const mouth = offset(plan.sea, 1), at = geo.getAttribute('position');
    for (let i = 0; i < at.count; i++) if (inArea({ x: at.getX(i), y: at.getZ(i) }, mouth)) at.setY(i, -0.7);
    const river = new THREE.Mesh(geo, noir ? harbourWater(th.waterColor ?? 0x273e48) : new THREE.MeshStandardMaterial({ color: th.waterColor ?? 0x2f6fc9, roughness: 0.3, metalness: 0.1 }));
    river.position.y = -0.7;
    river.receiveShadow = true;
    root.add(river);
  }

  const lots = plan.lots.map((l) => makeLot(l, th));
  for (const lot of lots) root.add(lot.group);

  const traffic = new Traffic(root, plan, rng, noir, fixtures, sites?.cast);
  const fleet = new Fleet(root, plan, def.id, noir);
  return { id: def.id, theme: th, plan, root, lots, landmarks, landmarkBlockers, bills: np?.bills ?? [], roofs, crowns, traffic, fleet, water, pools, setClock };
}

const _place = new THREE.Matrix4();
const _turn = new THREE.Matrix4();

// ------------------------------------------------------------------ props

function fountain(parts: THREE.BufferGeometry[], c: Pt, y: number, th: CityTheme) {
  const stone = th.stone ?? 0xffffff;
  parts.push(cyl(1.7, 1.8, 0.5, 12, stone, xf(c.x, y + 0.25, c.y)), cyl(1.35, 1.35, 0.52, 12, th.waterColor ?? 0x5fd0e6, xf(c.x, y + 0.27, c.y)));
  parts.push(cyl(0.18, 0.25, 1.4, 8, stone, xf(c.x, y + 0.7, c.y)), cyl(0.6, 0.15, 0.25, 8, stone, xf(c.x, y + 1.45, c.y)));
}

/** Bakes the pools of light of every emitter in the noir parts, over the area they cover. */
function bakeCityPools(np: NoirParts): PoolMaps | null {
  const lit = np.emitters.filter((e) => e.pool > 0);
  if (!lit.length) return null;
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const e of lit) {
    x0 = Math.min(x0, e.x - e.pool);
    z0 = Math.min(z0, e.z - e.pool);
    x1 = Math.max(x1, e.x + e.pool);
    z1 = Math.max(z1, e.z + e.pool);
  }
  const res = Math.max(0.5, Math.max(x1 - x0, z1 - z0) / 2048);
  return bakePools(lit, x0 - 2, z0 - 2, x1 + 2, z1 + 2, res);
}

/** Containers on the quays, cranes over the water, a ferry and yachts offshore. */
function harbour(parts: THREE.BufferGeometry[], plan: CityPlan, edges: [Pt, Pt][], rng: Rng, th: CityTheme, np: NoirParts | null, cap: (p: Pt) => number) {
  // Cranes along the longest stretches of quay, reaching out over the water.
  const runs = edges.map(([a, b]) => ({ a, b, l: dist(a, b) })).sort((p, q) => q.l - p.l);
  const craneSites: Pt[] = [];
  let quay: { mid: Pt; dir: Pt; out: Pt } | undefined;
  if (runs[0]?.l >= 20) {
    const { a, b, l } = runs[0];
    const dir = norm(sub(b, a));
    let out = right(dir);
    const mid = mul(add(a, b), 0.5);
    if (!plan.sea.some(s => inPoly(add(mid, mul(out, 3)), s))) out = mul(out, -1);
    quay = { mid, dir, out };
    for (let s = 14; s < l - 10 && craneSites.length < 3; s += 36)
      craneSites.push(add(add(a, mul(dir, s)), mul(out, -5)));
  }
  // Rustport's quay is laid out by hand: the yard, its gates and gear, and the ships lying off it.
  if (np) {
    writeDockyard(np, craneSites, th.crane ?? 0x863e2b, th.containers ?? PASTEL_CONTAINERS, cap);
    return;
  }
  for (const b of plan.blocks) {
    if (b.kind !== 'quay') continue;
    const inner = offset([b.poly], -3);
    const bb = bbox(b.poly);
    const long = longestEdge(b.poly);
    const ry = Math.atan2(-long.y, long.x);
    const n = Math.round(b.area / 70);
    for (let i = 0, tries = 0; i < n && tries < n * 10; tries++) {
      const p = { x: rng.range(bb.x0, bb.x1), y: rng.range(bb.y0, bb.y1) };
      if (!inner.some((q) => inPoly(p, q)) || plan.landmarks.some(l => dist(l.at, p) < 9)) continue;
      const stack = rng.int(1, 3);
      const c = rng.pick(th.containers ?? PASTEL_CONTAINERS);
      for (let s = 0; s < stack; s++) parts.push(box(6, 2.5, 2.4, c, xf(p.x, BASE_Y + 1.25 + s * 2.5, p.y, ry)));
      i++;
    }
  }
  if (!quay || !craneSites.length) return;
  const { mid, dir, out } = quay;
  for (const at of craneSites) crane(parts, at, facingOf(out), th);
  // A ferry and yachts moored off the main quay.
  const base = add(mid, mul(out, 20));
  ferry(parts, base, Math.atan2(-dir.y, dir.x));
  for (let i = -2; i <= 2; i++) {
    const p = add(add(mid, mul(dir, i * 21 + rng.range(-4, 4))), mul(out, 9 + rng.range(-1, 1.5)));
    yacht(parts, p, Math.atan2(-dir.y, dir.x), rng);
  }
}

const facingOf = (f: Pt) => Math.atan2(f.x, f.y);

function longestEdge(poly: Poly): Pt {
  let best = { x: 1, y: 0 };
  let bl = 0;
  for (let i = 0; i < poly.length; i++) {
    const l = dist(poly[i], poly[(i + 1) % poly.length]);
    if (l > bl) {
      bl = l;
      best = norm(sub(poly[(i + 1) % poly.length], poly[i]));
    }
  }
  return best;
}

/** A harbour crane at p, its jib pointing along local +z (rotated by ry). */
function crane(parts: THREE.BufferGeometry[], p: Pt, ry: number, th: CityTheme) {
  const col = th.crane ?? 0xff6f61;
  const m = (x: number, y: number, z: number) => {
    const v = new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    return { x: p.x + v.x, y, z: p.y + v.z };
  };
  for (const [lx, lz] of [
    [-3, -2],
    [3, -2],
    [-3, 2],
    [3, 2],
  ]) {
    const q = m(lx, 8.25, lz);
    parts.push(box(0.7, 16, 0.7, col, xf(q.x, q.y, q.z, ry)));
  }
  const top = m(0, 16.6, 0);
  parts.push(box(7.4, 1.4, 5, col, xf(top.x, top.y, top.z, ry)));
  const jib = m(0, 17.8, 8);
  parts.push(box(2, 1.2, 30, 0xffffff, xf(jib.x, jib.y, jib.z, ry)));
  const cab = m(0, 18.2, -4);
  parts.push(box(2.4, 2, 2.4, 0x2f6fde, xf(cab.x, cab.y, cab.z, ry)));
}

function ferry(parts: THREE.BufferGeometry[], p: Pt, ry: number) {
  const [hull, band, boot, upper, stripe, funnel] = [0xf7f7f7, 0x2f6fde, 0xd64545, 0xffffff, 0x2b4f9e, 0xff6f61];
  const at = (x: number, y: number, z = 0) => {
    const v = new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    return xf(p.x + v.x, y, p.y + v.z, ry);
  };
  parts.push(
    box(40, 4, 9, hull, at(10, 0.6)),
    box(40.2, 0.6, 9.2, band, at(10, 2.0)),
    box(40.2, 0.8, 9.2, boot, at(10, -1.0)),
    box(14, 3, 7, upper, at(-2, 4.1)),
    box(14.1, 0.9, 7.1, stripe, at(-2, 4.3)),
    box(6, 2.4, 5, upper, at(-4, 6.8)),
    cyl(0.9, 1.0, 2.6, 10, funnel, at(6, 6.7)),
  );
}

function yacht(parts: THREE.BufferGeometry[], p: Pt, ry: number, rng: Rng) {
  const at = (x: number, y: number) => {
    const v = new THREE.Vector3(x, y, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    return xf(p.x + v.x, y, p.y + v.z, ry);
  };
  parts.push(box(6, 1.1, 2.2, 0xffffff, at(0, 0)), box(6.05, 0.25, 2.25, rng.pick([0x2f6fde, 0x18a999, 0xff6f91]), at(0, 0.35)));
  parts.push(box(2.6, 0.9, 1.6, 0xf4f4f4, at(-0.4, 1.0)), box(2.62, 0.35, 1.62, 0x2b4f9e, at(-0.4, 1.15)));
  if (rng.chance(0.6)) parts.push(cyl(0.06, 0.06, 7, 4, 0xffffff, at(0.6, 4.0)));
}

/** Sand, umbrellas and palms on beach areas, and a promenade railing. */
function beach(parts: THREE.BufferGeometry[], plan: CityPlan, rng: Rng, tree: (p: Pt, s: number, kind?: TreeKind) => void) {
  for (const b of plan.blocks) {
    if (b.kind !== 'beach') continue;
    const bb = bbox(b.poly);
    const n = Math.round(b.area / 60);
    for (let i = 0, tries = 0; i < n && tries < n * 10; tries++) {
      const p = { x: rng.range(bb.x0, bb.x1), y: rng.range(bb.y0, bb.y1) };
      if (!inPoly(p, b.poly)) continue;
      const c = rng.pick(UMBRELLAS);
      parts.push(cyl(0.06, 0.06, 2.4, 4, 0xeeeeee, xf(p.x, 1.3, p.y)), cone(1.5, 0.7, 8, c, xf(p.x, 2.5, p.y)));
      parts.push(box(1.8, 0.06, 0.9, rng.pick(UMBRELLAS), xf(p.x + 1.2, 0.24, p.y + 0.4, rng.range(0, Math.PI))));
      i++;
    }
    for (let i = 0; i < Math.round(b.area / 260); i++) {
      const p = { x: rng.range(bb.x0, bb.x1), y: rng.range(bb.y0, bb.y1) };
      if (inPoly(p, b.poly)) tree(p, rng.range(1.0, 1.35), 'palm');
    }
  }
}

/** The station: a platform with a canopy beside the tracks and a hall with a clock tower. */
function station(parts: THREE.BufferGeometry[], plan: CityPlan, noir: boolean) {
  const st = plan.rail?.station;
  if (!st) return;
  // Noir: a brick hall with a slate roof, an iron canopy.
  const [platform, post, canopy, hall, trim, roof] = noir ? [0x6a6a6e, 0x2a2e34, 0x2e3238, 0x6e3428, 0x8f8a80, 0x2e3440] : [0xe8e0d0, 0xf4f1ea, 0x2f6fde, 0xf6efe2, 0x2f6fde, 0x2b4f9e];
  const side = Math.sign((plan.start.x - st.at.x) * -st.dir.y + (plan.start.y - st.at.y) * st.dir.x) || 1;
  const n = mul(right(st.dir), side);
  const ry = Math.atan2(-st.dir.y, st.dir.x);
  const at = (along: number, across: number, y: number) => {
    const p = add(add(st.at, mul(st.dir, along)), mul(n, across));
    return xf(p.x, y, p.y, ry);
  };
  parts.push(box(34, 0.9, 3.2, platform, at(0, 4.9, 0.45)));
  for (let s = -15; s <= 15; s += 5) parts.push(box(0.25, 3, 0.25, post, at(s, 5.6, 2.4)));
  parts.push(box(34, 0.25, 3.8, canopy, at(0, 5.3, 3.95)));
  parts.push(box(20, 6, 7, hall, at(0, 11, BASE_Y + 3)), box(20.2, 0.6, 7.2, trim, at(0, 11, BASE_Y + 5.4)));
  parts.push(box(3.4, 11, 3.4, hall, at(-7, 11, BASE_Y + 5.5)), box(3.8, 0.8, 3.8, trim, at(-7, 11, BASE_Y + 11.2)));
  parts.push(cone(2.6, 2.4, 4, roof, at(-7, 11, BASE_Y + 12.8)));
  const clock = add(add(st.at, mul(st.dir, -7)), mul(n, 12.75));
  parts.push(cyl(1.1, 1.1, 0.12, 16, 0xffffff, xf(clock.x, BASE_Y + 9, clock.y, ry + Math.PI / 2, Math.PI / 2)));
}

/** Rails and sleepers along the railway, and steel girders on its bridges. */
function railway(parts: THREE.BufferGeometry[], plan: CityPlan, noir: boolean) {
  const rail = plan.rail;
  if (!rail) return;
  const line = rail.line;
  const water = plan.river?.water ?? [];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    const d = norm(sub(b, a));
    const n = right(d);
    const L = dist(a, b);
    const ry = Math.atan2(-d.y, d.x);
    for (let s = 0.6; s < L; s += 1.25) {
      const p = add(a, mul(d, s));
      if (!plan.land.some((l) => inPoly(p, l)) && !water.some((w) => inPoly(p, w))) continue;
      parts.push(box(0.32, 0.08, 2.4, 0x5b4636, xf(p.x, 0.14, p.y, ry)));
    }
    for (const off of [-0.72, 0.72]) {
      const p0 = add(a, mul(n, off));
      const p1 = add(b, mul(n, off));
      const c = mul(add(p0, p1), 0.5);
      parts.push(box(L, 0.1, 0.1, 0x9aa3ad, xf(c.x, 0.24, c.y, ry)));
    }
  }
  // Girders where the railway crosses the river.
  if (plan.river) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i];
      const b = line[i + 1];
      const d = norm(sub(b, a));
      const n = right(d);
      const L = dist(a, b);
      let s0 = -1;
      for (let s = 0; s <= L; s += 0.5) {
        const over = water.some((w) => inPoly(add(a, mul(d, s)), w));
        if (over && s0 < 0) s0 = s;
        if ((!over || s + 0.5 > L) && s0 >= 0) {
          const s1 = s;
          const c = add(a, mul(d, (s0 + s1) / 2));
          const len = s1 - s0 + 4;
          for (const off of [-2.9, 2.9]) {
            const p = add(c, mul(n, off)), ry = Math.atan2(-d.y, d.x);
            if (!noir) {
              parts.push(box(len, 2.2, 0.3, 0x3d5a80, xf(p.x, 1.4, p.y, ry)));
              continue;
            }
            // Plate girders, stiffened every couple of metres and long past their last coat of paint.
            parts.push(box(len, 1.9, 0.12, 0x4d3a33, xf(p.x, 0.75, p.y, ry)));
            for (const y of [-0.2, 1.7]) parts.push(box(len + 0.1, 0.12, 0.5, 0x3a2f2c, xf(p.x, y, p.y, ry)));
            for (let k = 0, m = Math.round(len / 1.7); k <= m; k++) {
              const q = add(p, mul(d, (k / m - 0.5) * (len - 0.1)));
              parts.push(box(0.1, 1.8, 0.4, 0x3a2f2c, xf(q.x, 0.75, q.y, ry)));
            }
          }
          s0 = -1;
        }
      }
    }
  }
}

// ------------------------------------------------------------------ lots

function makeLot(l: PlanLot, th: CityTheme): LotView {
  const group = new THREE.Group();
  const rot = facing(l.f);
  group.position.set(l.c.x, BASE_Y, l.c.y);
  group.rotation.y = rot;

  let sign: THREE.Group;
  if (th.kit === 'noir') {
    // A cracked pad; to let, a chain-link fence, rubble and a lease board.
    const lot = noirLot(th.seed * 31 + l.index * 7919, th.lotPad ?? 0x3e3d42);
    for (const m of lot.pad) group.add(m);
    sign = lot.sign;
  } else {
    const pad = new THREE.Mesh(box(PARCEL_SIZE, 0.08, PARCEL_SIZE, 0xe2d6ca, xf(0, 0.04, 0)), vcMat);
    pad.receiveShadow = true;
    group.add(pad);
    sign = makeLeaseSign();
    sign.position.set(1.3, 0, 2.2);
  }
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
  hit.userData.lot = l.index;
  group.add(hit);

  const light = new THREE.PointLight(0xff3d7f, 0, 22, 2);
  light.position.set(0, 2.6, PARCEL_SIZE / 2 + 1.6);
  group.add(light);

  const v3 = (p: Pt, y = BASE_Y) => new THREE.Vector3(p.x, y, p.y);
  return {
    index: l.index,
    center: v3(l.c),
    rot,
    door: v3(l.door),
    walk: v3(l.walk),
    along: new THREE.Vector3(l.along.x, 0, l.along.y),
    span: l.span,
    approach: l.approach.map((p) => v3(p, 0.04)),
    group,
    hit,
    ring,
    sign,
    marker,
    tape,
    light,
    model: null,
    modelType: null,
    modelKey: null,
    height: 3.5,
  };
}

// ------------------------------------------------------------------ instanced

interface TreeSpot {
  x: number;
  z: number;
  s: number;
  kind: TreeKind;
}

function addLamps(root: THREE.Group, th: CityTheme, spots: { x: number; z: number; ry: number }[]) {
  if (!spots.length) return;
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

const darken = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

/** A boulevard's median: an avenue of London planes in a single row, their crowns nearly closing
 * over it, with clipped hedges and beds of flowers between the trunks. */
function plantMedian(np: NoirParts, plan: CityPlan, rng: Rng, near: Poly, tree: (p: Pt, s: number, kind: TreeKind) => void) {
  const g = np.solid;
  const EARTH = 0x3a2c20, HEDGE = [0x2c4426, 0x334d2b, 0x263c22];
  for (const run of getMedianRuns(plan)) {
    const spots = medianTrees(run);
    spots.forEach((s, i) => {
      const { p } = pointAlong(run, s);
      tree(p, rng.range(0.8, 0.94), 'plane');
      if (!inPoly(p, near)) return;
      np.at(xf(p.x, 0.2, p.y));
      g.surf(SURF.gravel).prism(0, 0, 0, 0.07, 0.5, 8, EARTH);
      const next = spots[i + 1];
      if (next === undefined) return;
      // The planting between this tree and the next, cut in two where the boulevard bends.
      const bed = rng.next(), color = rng.pick(HEDGE), petals = rng.pick([0x9c3a34, 0xb98a3c, 0xb8a68c, 0x7d4a63]);
      for (const [from, to] of [[s + 0.85, (s + next) / 2], [(s + next) / 2, next - 0.85]]) {
        const a = pointAlong(run, from).p, b = pointAlong(run, to).p;
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, half = dist(a, b) / 2;
        np.at(xf(mid.x, 0.2, mid.y, -Math.atan2(b.y - a.y, b.x - a.x)));
        if (bed < 0.68) {
          g.surf(SURF.grass).box(-half, 0, -0.36, half, 0.56, 0.36, color);
          g.box(-half, 0.56, -0.3, half, 0.62, 0.3, darken(color, 1.16));
        } else if (bed < 0.9) {
          g.surf(SURF.gravel).box(-half, 0, -0.52, half, 0.06, 0.52, EARTH);
          g.surf(SURF.plain);
          for (let x = -half + 0.2; x < half - 0.1; x += 0.36) for (const z of [-0.3, 0, 0.3]) {
            const h = rng.range(0.16, 0.3), k = rng.range(-0.06, 0.06);
            g.cone(x + k, z + k, 0.05, h, 0.15, 5, color);
            g.cone(x + k, z + k, 0.02 + h * 0.7, h * 0.6, 0.085, 5, petals);
          }
        }
      }
    });
  }
  g.surf(SURF.plain);
  np.at(null);
}

/** What you can't see through of a tree of size 1 (a bare one hides nothing): how far out it goes, from where up to where, and how far the trunk leans. */
const CROWNS: Partial<Record<TreeKind, { r: number; y0: number; y1: number; lean?: number }>> = {
  palm: { r: 2.3, y0: 6, y1: 8, lean: 1 },
  plane: { r: 2.2, y0: 3.4, y1: 7 },
  round: { r: 1.3, y0: 1.1, y1: 3.5 },
  cypress: { r: 0.6, y0: 0.5, y1: 5.4 },
};

/** Returns their crowns, as boxes. */
function addTrees(root: THREE.Group, th: CityTheme, spots: TreeSpot[], rng: Rng): Roof[] {
  const col = new THREE.Color(), crowns: Roof[] = [];
  for (const kind of new Set(spots.map((s) => s.kind))) {
    const mine = spots.filter((s) => s.kind === kind);
    const mesh = new THREE.InstancedMesh(treeGeometry(kind, th.foliage), foliageMaterial(), mine.length), crown = CROWNS[kind];
    mine.forEach((s, i) => {
      const turn = rng.range(0, Math.PI * 2);
      mesh.setMatrixAt(i, xf(s.x, BASE_Y, s.z, turn, 0, 0, s.s, s.s, s.s));
      if (crown) {
        const off = (crown.lean ?? 0) * s.s, c = { x: s.x + Math.cos(turn) * off, y: s.z - Math.sin(turn) * off };
        crowns.push({ c, f: { x: 0, y: 1 }, w: crown.r * 2 * s.s, d: crown.r * 2 * s.s, y0: BASE_Y + crown.y0 * s.s, y1: BASE_Y + crown.y1 * s.s });
      }
      const k = rng.range(0.88, 1.08);
      mesh.setColorAt(i, col.setRGB(k, k, k));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return crowns;
}

function makeWater(root: THREE.Group, center: THREE.Vector3, w: number, d: number, color: number, rng: Rng, fog = false) {
  const geo = new THREE.PlaneGeometry(w, d, 70, 30);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, rng.range(-0.25, 0.25));
  // No fog on the sea: it stays a deep blue band right up to the horizon, as in city-pop art.
  // (The noir harbour's water does take the fog: it vanishes into the murk.)
  const mesh = new THREE.Mesh(geo, fog ? harbourWater(color, true) : new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1, flatShading: true, fog }));
  mesh.position.copy(center);
  mesh.receiveShadow = true;
  root.add(mesh);
  return { mesh, base: Float32Array.from(pos.array as ArrayLike<number>) };
}

/** Flat open sea under and beyond the animated water, out to the horizon. */
function openSea(root: THREE.Group, x0: number, x1: number, z0: number, z1: number, color: number, fog = false) {
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(x1 - x0, z1 - z0),
    fog ? harbourWater(color, true) : new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.92), roughness: 0.4, metalness: 0.1, fog }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set((x0 + x1) / 2, fog ? -1.32 : -0.9, (z0 + z1) / 2);
  root.add(sea);
}
