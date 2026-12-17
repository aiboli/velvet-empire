import * as THREE from 'three';
import { buildFootpaths } from '../../plan/footpaths';
import { dist, inPoly } from '../../plan/geom';
import type { CityPlan, Pt, XY } from '../../plan/types';
import type { Solid } from './solid';

/** Somewhere to start from: where you stand, and what you're looking at. */
export interface Place {
  name: string;
  at: XY;
  toward: XY;
  /** Stand right there, not on the nearest pavement. */
  exact?: boolean;
  /** How far up you're looking (degrees). */
  up?: number;
  /** Up there, if there's more than one floor: the one below this height (m). */
  under?: number;
}

/** Chosen by eye, for Rustport. */
const RUSTPORT: Place[] = [
  { name: '联合车站 · 广场', at: [-8, -60], toward: [-8, -83], up: 8 },
  { name: '联合车站 · 站台', at: [-3, -90.2], toward: [-30, -92.2], exact: true },
  { name: '铁路上的过街天桥', at: [-26.5, -94.8], toward: [2, -87], exact: true, up: -7, under: 7 },
  { name: 'Rustport House 大饭店', at: [-13, -101.5], toward: [-21.6, -114], exact: true, up: 18 },
  { name: '市政厅', at: [-35, -40], toward: [-35.5, -66], up: 14 },
  { name: '晚报夜市', at: [7, -13], toward: [7, -25], up: 4 },
  { name: '储蓄银行街口', at: [30, -20], toward: [30, -10], up: 6 },
  { name: 'The Nightly Herald 报社', at: [41, -14], toward: [41.5, -28.8], up: 12 },
  { name: '第九警分局', at: [52, 35], toward: [52.4, 20.6], up: 8 },
  { name: 'Harbour Boulevard 大道', at: [-22, -12], toward: [10, 22] },
  { name: '罐头厂货场', at: [-78, 34], toward: [-78.2, 22.7] },
  { name: '9 号码头', at: [34, 77], toward: [-10, 74], exact: true, up: 4 },
  { name: 'Blue Anchor 咖啡店', at: [108.5, 66], toward: [102, 74], exact: true, up: 7 },
  { name: '河上的桥', at: [76, -42], toward: [60, -45] },
  { name: '东区的后巷', at: [117.3, -86], toward: [119.9, -95.6], exact: true },
];

const FAN = [-32, -20, -9, 0, 9, 20, 32].map(a => (a * Math.PI) / 180), eye = new THREE.Vector3(), way = new THREE.Vector3();

/** How much of the view is open from a spot, facing a way: how far looks to the left, ahead and to the right get (0–1 of `far`). */
function open(solid: Solid, at: Pt, heading: number, far: number) {
  eye.set(at.x, 1.85, at.y);
  return FAN.reduce((sum, a) => sum + solid.ray(eye, way.set(Math.sin(heading + a), 0, Math.cos(heading + a)), far), 0) / (FAN.length * far);
}

/** Where a walk can start. Rustport's places are chosen by eye; elsewhere it's the pavement with the best view of each landmark. */
export function placesIn(plan: CityPlan, solid: Solid, name: (id: string) => string): Place[] {
  if (plan.id === 'rustport') return RUSTPORT;
  const spots: Pt[] = [];
  for (const { p, links } of buildFootpaths(plan).nodes) for (const { to, crossing } of links) {
    if (crossing) continue;
    for (let d = 0, l = dist(p, to.p); d < l; d += 2.5) {
      const at = { x: p.x + ((to.p.x - p.x) * d) / l, y: p.y + ((to.p.y - p.y) * d) / l }, q = { x: at.x, z: at.y };
      if (inPoly(at, plan.view) && solid.clear(q, 0.4, 0.7, 1.95) && q.x === at.x && q.z === at.y) spots.push(at);
    }
  }
  const best = (score: (at: Pt) => number, near: Pt) => {
    let found = near, top = -Infinity;
    for (const at of spots) {
      const s = score(at);
      if (s > top) [found, top] = [at, s];
    }
    return found;
  };
  // In the middle of town, facing down the longest street.
  let heading = 0, long = 0;
  const start = best(at => {
    if (dist(at, plan.start) > 26) return -Infinity;
    let most = 0;
    for (let k = 0; k < 16; k++) {
      const h = (k / 16) * Math.PI * 2, o = open(solid, at, h, 60);
      most = Math.max(most, o);
      if (o > long) [heading, long] = [h, o];
    }
    return most;
  }, plan.start);
  return [
    { name: '从这里出发', at: [start.x, start.y], toward: [start.x + Math.sin(heading) * 20, start.y + Math.cos(heading) * 20], up: 3 },
    ...plan.landmarks.map(({ name: n, at: mark }): Place => {
      const at = best(p => {
        const d = dist(p, mark);
        return d < 14 || d > 34 ? -Infinity : open(solid, p, Math.atan2(mark.x - p.x, mark.y - p.y), d) - Math.abs(d - 23) * 0.012;
      }, { x: mark.x, y: mark.y + 16 });
      return { name: name(n), at: [at.x, at.y], toward: [mark.x, mark.y], up: 9 };
    }),
  ];
}
