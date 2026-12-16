import * as THREE from 'three';
import { inPoly } from '../../plan/geom';
import type { CityPlan, PlanLandmark } from '../../plan/types';
import { BASE_Y } from '../layout';
import { blueAnchor } from './blueAnchor';
import { cityHall } from './cityHall';
import { CivicSigns } from './civicSigns';
import { landmarkSigns, type LandmarkSign } from './landmarkSigns';
import { tags } from './light';
import { beam, Face, NoirParts } from './parts';
import { writeQuayHouse } from './quayHouse';
import { rustportHouse } from './rustportHouse';
import { Stage, type Extra } from './stage';
import { SURF } from './surface';
import { unionStation } from './unionStation';
import { DOOR, doorUV, factoryUV, officeUV } from './textures';

const STONE = 0xc6b89d, IRON = 0x252e35, BLUE = 0x203753, BRASS = 0xb59155;

export interface LandmarkView {
  landmark: PlanLandmark;
  labelY: number;
  meshes: THREE.Mesh[];
  highlight: THREE.Mesh;
}

/** Set back each window in a metal surround. Some rooms stay lit for the night shift. */
function office(p: NoirParts, f: Face, x: number, y: number, index: number, w = 1.1) {
  f.box(p.solid, x - w / 2 - 0.09, x + w / 2 + 0.09, y - 0.09, y + 2.06, 0, 0.08, IRON);
  f.box(p.solid, x - w / 2 - 0.16, x + w / 2 + 0.16, y - 0.18, y, 0, 0.21, STONE);
  p.pane(f.side, x - w / 2, x + w / 2, y, y + 1.96, f.plane + f.sign * 0.09,
    officeUV(index % 4), index % 5 === 0 ? tags.lamp(0.4) : tags.window((index * 0.38197) % 1, 0.85));
}

/** Ninth precinct. Blue entrance lanterns, limestone pilasters and a stepped shield tower. */
function precinct(p: NoirParts, sign: LandmarkSign) {
  const g = p.solid;
  const light = tags.lamp(0.23);
  g.surf(SURF.stone).box(-6.98, 0, -4, 6.98, 0.91, 2.66, 0x686563);
  g.box(-6.82, 0.91, -3.9, 6.82, 10.94, 2.51, 0xa9a393);
  g.surf(SURF.plain);
  for (const y of [4.55, 10.68]) {
    g.box(-7, y, -4.07, 7, y + 0.32, 2.72, BLUE);
    g.box(-7.07, y + 0.32, -4.14, 7.07, y + 0.45, 2.76, STONE);
  }
  g.surf(SURF.tar).box(-6.77, 11.1, -3.84, 6.77, 11.16, 2.47, IRON);
  g.surf(SURF.plain);
  let i = 0;
  for (const s of [-1, 1]) {
    const side = new Face(s > 0 ? '+x' : '-x', 6.82);
    const f = new Face('+z', 2.51);
    for (const y of [1.62, 5.35, 8.15]) {
      for (const x of [4.05, 5.82]) office(p, f, s * x, y, i++);
      for (const z of [-2.7, -0.73, 1.22]) if (y !== 5.35) office(p, side, z, y, i++);
      for (const x of [1, 2.9, 4.9]) office(p, new Face('-z', -3.9), s * x, y, i++);
    }
    for (const x of [3.1, 5, 6.66]) f.box(g, s * x - 0.15, s * x + 0.15, 0.92, 10.7, 0, 0.26, STONE);
    sign('precinct', side.side, -3.54, 2.18, 5.74, 7.04, s * 6.86);
    for (const x of [1.75, 2.81]) {
      g.prism(s * x, 3.07, 0.91, 4.74, 0.24, 8, STONE);
      for (const y of [0.9, 4.41]) g.box(s * x - 0.33, y, 2.75, s * x + 0.33, y + 0.3, 3.42, BRASS);
    }
    const x = s * 3.46;
    g.prism(x, 3.7, 0, 2.4, 0.09, 8, IRON);
    g.prism(x, 3.7, 0, 0.86, 0.32, 8, STONE);
    p.glow.light(light).prism(x, 3.7, 2.35, 3.17, 0.33, 8, 0x498aff);
    g.cone(x, 3.7, 3.17, 0.32, 0.43, 8, IRON);
    p.emit(x, 2.7, 3.7, { color: 0x3980ff, tag: light, pool: 4.2, power: 1.05, halo: 1.5 });
  }
  for (let step = 0; step < 6; step++)
    g.surf(SURF.stone).box(-3.16, 0, 2.5, 3.16, (step + 1) * 0.155, 4.33 - step * 0.26, STONE);
  p.pane('+z', -1.31, 1.31, 0.93, 4.24, 2.55, doorUV(DOOR.double), light);
  g.box(-3.45, 4.68, 2.5, 3.45, 6.33, 3.61, BLUE, true);
  sign('police', '+z', -3.35, 3.35, 4.8, 6.22, 3.63);
  g.box(-3, 6.32, -2.4, 3, 12.45, 2.98, STONE);
  for (let k = -2; k <= 2; k++) office(p, new Face('+z', 2.98), k * 1.06, 6.98, i++, 0.66);
  g.surf(SURF.plain).box(-2.2, 9.63, -1.9, 2.2, 13.83, 3.1, BLUE);
  g.box(-2.31, 13.81, -2, 2.31, 14.06, 3.2, BRASS);
  sign('shield', '+z', -1.95, 1.95, 9.76, 13.68, 3.14);
  sign('police', '-z', -2.78, 2.78, 11.25, 12.39, -2.44);
  for (const s of [-1, 1]) {
    sign('shield', s > 0 ? '+x' : '-x', -1, 2.05, 10.63, 13.64, s * 2.24);
    g.box(s * 2.65 - 0.17, 6.32, 2.96, s * 2.65 + 0.17, 12.85, 3.12, BRASS);
  }
  p.lit(-2.28, 13.67, 3.12, 2.28, 13.79, 3.19, 0x5aa8ff, light);
  // Radio aerial, visible from above the neighbouring tenements.
  g.prism(-4.8, -1.9, 11.1, 17.85, 0.085, 6, IRON);
  for (const y of [15.6, 16.4, 17.2]) g.box(-5.73, y, -1.96, -3.87, y + 0.07, -1.86, STONE);
  p.lit(-4.94, 17.84, -2.04, -4.66, 18.13, -1.76, 0xff3217, tags.beacon(0.4, 2.7));
}

/** The Herald occupies a whole small block. The lower press hall wraps round the newsroom. */
function herald(p: NoirParts, sign: LandmarkSign) {
  const g = p.solid;
  const brick = 0x943e30, trim = 0xd7c09c, copper = 0x385d53;
  const light = tags.lamp(0.16);
  g.surf(SURF.brick).box(-6.21, 0, -7.2, 6.21, 6.25, 5.93, brick);
  g.surf(SURF.stone).box(-6.34, 0, -7.32, 6.34, 0.82, 6.02, 0x73655a);
  g.box(-6.42, 5.97, -7.4, 6.42, 6.4, 6.14, trim);
  g.surf(SURF.tar).box(-6.18, 6.4, -7.18, 6.18, 6.46, 5.9, IRON);
  g.surf(SURF.brick).box(-5.63, 6.43, -2.87, 5.63, 15.97, 5.58, brick);
  let i = 0;
  for (const f of [new Face('+z', 5.58), new Face('-z', -2.87), new Face('+x', 5.63), new Face('-x', -5.63)]) {
    const side = f.side.endsWith('x');
    const n = side ? 5 : 7;
    const row = (k: number) => (k - (n - 1) / 2) * 1.52 + (side ? 1.35 : 0);
    for (let k = 0; k < n; k++) {
      const x = row(k);
      for (const y of [7.1, 10.18, 13.26]) office(p, f, x, y, i++, 0.99);
      f.box(g.surf(SURF.stone), x - 0.86, x - 0.66, 6.46, 16.43, 0, 0.17, trim);
    }
    f.box(g, row(0) - 1.13, row(n - 1) + 1.13, 15.9, 16.22, 0, 0.32, trim);
    f.box(g.surf(SURF.plain), row(0) - 1.13, row(n - 1) + 1.13, 16.22, 16.51, 0, 0.37, copper);
  }
  // The print floor has tall industrial sashes and a loading bay for paper rolls.
  for (const s of [-1, 1]) {
    const side = s > 0 ? '+x' : '-x';
    for (const z of [-5.45, -2.29, 0.87, 4.03]) {
      p.pane(side, z - 1.25, z + 1.25, 1.32, 4.98, s * 6.24, factoryUV(1), light);
      g.box(s * 6.19, 1.12, z - 1.32, s * 6.38, 1.32, z + 1.32, trim);
    }
    sign('masthead', side, -6.54, 4.77, 5.19, 6.1, s * 6.46);
    p.pane('-z', s * 2.8 - 2, s * 2.8 + 2, 0.05, 4.55, -7.24, doorUV(DOOR.loading), tags.none);
    p.pane('+z', s * 3.93 - 1.43, s * 3.93 + 1.43, 1.06, 3.9, 5.99, factoryUV(0), light);
    // A vertical, two-sided blade at each street corner.
    g.box(s * 5.74, 6.6, 4.55, s * 6.41, 11.54, 5.07, IRON);
    sign('news', side, 3.84, 5.92, 6.64, 11.5, s * 6.44);
    for (const y of [6.56, 11.51]) g.box(s * 5.6, y, 3.78, s * 6.45, y + 0.12, 5.94, BRASS);
    for (const z of [-5.45, -3.69]) {
      g.prism(s * 3.55, z, 6.46, 7.95, 0.53, 10, IRON);
      g.prism(s * 3.55, z, 7.95, 8.19, 0.72, 10, copper);
    }
  }
  p.pane('+z', -1.55, 1.55, 0.03, 3.97, 5.99, doorUV(DOOR.double), light);
  g.box(-5.98, 4.05, 5.91, 5.98, 5.92, 6.17, 0x422221);
  sign('masthead', '+z', -5.9, 5.9, 4.11, 5.87, 6.21);
  g.box(-2.6, 3.68, 5.93, 2.6, 4.04, 7.42, copper, true);
  p.lit(-2.6, 3.76, 7.42, 2.6, 3.92, 7.49, 0xff7845, light);
  p.emit(0, 3.78, 7.5, { color: 0xff8755, tag: light, pool: 5.5, power: 0.84, halo: 1.45 });

  // Rooftop lettering on an open steel trestle, legible from either side of the block.
  g.surf(SURF.tar).box(-5.66, 15.96, -2.9, 5.66, 16.21, 5.6, 0x454447);
  g.surf(SURF.plain);
  for (const x of [-5, -2.5, 0, 2.5, 5]) {
    g.box(x - 0.06, 16.2, 3.26, x + 0.06, 19.92, 3.38, IRON);
    beam(g, [x, 16.2, 0.96], [x, 19.8, 3.3], 0.11, IRON);
  }
  for (const y of [17.1, 19.56]) g.box(-5.86, y, 3.22, 5.86, y + 0.1, 3.4, IRON);
  sign('herald', '+z', -6.18, 6.18, 16.96, 19.87, 3.43);
  sign('herald', '-z', -6.18, 6.18, 16.96, 19.87, 3.19);
}

/** The buildings with ground of their own in the plan, and how high their notes float. */
const CIVIC: Record<string, { build: (st: Stage) => void; labelY: number }> = {
  station: { build: unionStation, labelY: 17 },
  cityhall: { build: cityHall, labelY: 23 },
  hotel: { build: rustportHouse, labelY: 31 },
  blueanchor: { build: blueAnchor, labelY: 9 },
};

/** Per-site batches make the rendered silhouettes the selectable meshes. Only the local tint
 * is toggled on hover. Shared city materials, shadow maps and light counts stay unchanged. */
export function buildLandmarks(plan: CityPlan, root: THREE.Group, city: NoirParts) {
  const landmarks: LandmarkView[] = [];
  const signs = new CivicSigns(), cast: Extra[] = [];
  const blocks = new Set<number>();
  const lettering = landmarkSigns();
  const tint = new THREE.MeshBasicMaterial({
    color: 0xff4889, transparent: true, opacity: 0.13, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const show = (landmark: PlanLandmark, meshes: THREE.Mesh[], labelY: number) => {
    const highlight = new THREE.Mesh(meshes[0].geometry, tint);
    highlight.visible = false;
    highlight.renderOrder = 4;
    const group = new THREE.Group();
    group.name = landmark.name;
    group.add(...meshes, highlight);
    root.add(group);
    landmarks.push({ landmark, meshes, highlight, labelY });
  };
  for (const landmark of plan.landmarks) {
    const { id, at, site } = landmark, civic = CIVIC[id];
    if (site && civic) {
      const matrix = new THREE.Matrix4().makeRotationY((-site.angle * Math.PI) / 180).setPosition(site.origin.x, BASE_Y, site.origin.y);
      const stage = new Stage(matrix, city, signs, cast);
      civic.build(stage);
      stage.close();
      show(landmark, stage.p.meshes(), civic.labelY);
      continue;
    }
    if (id !== 'herald' && id !== 'precinct' && id !== 'quay') continue;
    const block = plan.blocks.find(b => inPoly(at, b.poly));
    if (!block) continue;
    if (block.kind === 'city') blocks.add(block.id);
    const matrix = new THREE.Matrix4().makeTranslation(at.x, BASE_Y, at.y);
    const parts = new NoirParts().at(matrix);
    const { sign, mesh } = lettering(matrix);
    if (id === 'precinct') precinct(parts, sign);
    else if (id === 'herald') {
      herald(parts, sign);
      // Tonight's placards either side of the door, in with the rest of the town's bills.
      city.at(matrix);
      for (const s of [-1, 1]) city.bill(s < 0 ? 'fog' : 'denies', '+z', s * 2.04, 1.75, 0.8, 5.96, 0, tags.underLamp(0.16));
      city.at(null);
    }
    else writeQuayHouse(parts, sign);
    city.emitters.push(...parts.emitters);
    const meshes = [...parts.meshes(), mesh()];
    show(landmark, meshes, id === 'precinct' ? 15.5 : id === 'herald' ? 21 : 10);
  }
  root.add(signs.mesh());
  return { landmarks, blocks, cast };
}
