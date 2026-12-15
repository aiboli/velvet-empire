/**
 * Rustport geometry and traffic regression checks. Runs without WebGL.
 * npx esbuild tools/test-streets.ts --bundle --platform=node --format=esm --outfile=node_modules/.cache/test-streets.mjs
 * node node_modules/.cache/test-streets.mjs
 */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { getPlan } from '../src/plan/build';
import { buildFootpaths, walkBetween } from '../src/plan/footpaths';
import { dist, inPoly } from '../src/plan/geom';
import { getMedianSpans, CROSSWALK_HALF_DEPTH } from '../src/plan/streets';
import { StreetLife } from '../src/render/noir/streetLife';
import { inArea } from '../src/render/planSurfaces';
import { along, RoadRouter } from '../src/render/routes';

const plan = getPlan('rustport');
const graph = buildFootpaths(plan);
const { nodes, doors, crossings, bridges } = graph;
assert.equal(doors.size, plan.lots.length);
const reached = new Set([doors.get(0)!]);
for (const node of reached) for (const link of node.links) reached.add(link.to);
for (const [id, door] of doors) assert(reached.has(door), 'No sidewalk route to lot ' + id);
for (const [from, start] of doors) for (const [to, end] of doors) {
  const route = walkBetween(plan, from, to);
  assert(route && route[0] === start && route[route.length - 1] === end);
  for (let i = 1; i < route.length; i++) assert(route[i - 1].links.some(l => l.to === route[i]));
}
assert.equal(bridges.length, 4, 'Both sidewalks should continue across both bridges');
const painted = new Set(crossings);
for (const node of nodes) {
  for (const link of node.links) {
    assert(dist(node.p, link.to.p) > 0.001);
    assert(link.to.links.some(l => l.to === node && l.crossing === link.crossing), 'One-way sidewalk');
    if (node.block >= 0 && link.to.block >= 0 && node.block !== link.to.block)
      assert(link.crossing && painted.has(link.crossing), 'Block change without a crossing');
  }
}
for (const c of crossings) {
  const edge = plan.edges[c.edge];
  const s = dist(c.center, plan.nodes[edge.a].p);
  for (const [lo, hi] of getMedianSpans(plan, edge))
    assert(hi < s - CROSSWALK_HALF_DEPTH || lo > s + CROSSWALK_HALF_DEPTH, 'Median blocks a crossing');
}
const inZone = crossings.filter(c => inPoly(c.center, plan.zone));
assert(inZone.length > 100);
console.log(inZone.length, 'playable crossings and', doors.size, 'connected entrances');

const router = new RoadRouter(plan);
for (const lot of plan.lots) {
  const trip = router.policeDispatch(lot.index);
  assert(trip);
  const { inbound, outbound } = trip;
  assert(dist(inbound.pts[inbound.pts.length - 1], lot.lane) < 0.01);
  assert(dist(outbound.pts[0], lot.lane) < 0.01);
  assert(dist(outbound.pts[outbound.pts.length - 1], inbound.pts[0]) < 0.01);
  for (const route of [inbound, outbound]) {
    for (let s = 0; s < route.len; s += 0.5) {
      const { p } = along(route, s);
      assert(inArea(p, plan.roadArea), 'Dispatch off road at lot ' + lot.index);
      assert(plan.islands.every(i => dist(i.c, p) > i.r + 0.9), 'Dispatch crosses a traffic island');
    }
  }
}
console.log('Police round trips stayed on the road at every lot');

const root = new THREE.Group();
const life = new StreetLife(root, plan);
const cars = root.children.filter(c => c instanceof THREE.Group);
const people = root.children.find(c => c instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
assert(cars.length && people.count);
const moved = cars.map(() => 0);
const last = cars.map(car => car.position.clone());
let minGap = Infinity;
let crossed = false;
for (let frame = 0; frame < 12000; frame++) {
  life.update(0.1);
  for (let i = 0; i < cars.length; i++) {
    const p = cars[i].position;
    moved[i] += last[i].distanceTo(p);
    last[i].copy(p);
    for (let j = 0; j < i; j++) minGap = Math.min(minGap, p.distanceTo(cars[j].position));
  }
  if (frame % 10 === 0) {
    const poses = people.instanceMatrix.array;
    assert(poses.every(Number.isFinite));
    for (let i = 0; i < people.count; i++) if (poses[16 * i + 13] < 0.1) crossed = true;
  }
  if (frame % 600 === 599) {
    assert(moved.every(d => d > 1), 'A car was stuck for a minute');
    moved.fill(0);
  }
}
assert(crossed, 'Nobody reached a crosswalk');
assert(minGap >= 2.1, 'Overlapping traffic at ' + minGap.toFixed(2) + ' m');
console.log('20 minutes of street traffic,', cars.length, 'cars,', people.count, 'walkers, minimum centre distance', minGap.toFixed(2), 'm');
