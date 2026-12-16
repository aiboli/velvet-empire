import * as THREE from 'three';
import { landmarkLand } from '../../plan/build';
import { add, dist, inPoly, mul } from '../../plan/geom';
import { buildFootpaths } from '../../plan/footpaths';
import type { CityPlan, Poly, Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import { BASE_Y } from '../layout';
import { Geo, type UV4 } from '../kit/geo';
import { inArea, type Surfaces } from '../planSurfaces';
import type { NoirParts } from './parts';
import { inTown, outskirts } from './rounds';
import { courtFixtures, fixtureSize, streetFixtures, type Fixture } from './frontages';
import { writeCourt } from './courts';
import { writeStreetProp } from './streetProps';

const IRON = 0x2b3635;
const BRASS = 0xb2945d;

/** Street blades use the actual names in the plan. All lettering shares one small atlas. */
function streetAtlas(plan: CityPlan) {
  const names = [...new Set(plan.roads.flatMap(r => r.name ? [r.name] : []))];
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  const lower = 144 + Math.ceil(names.length / 2) * 56;
  canvas.height = lower + 96;
  const g = canvas.getContext('2d')!;
  const cell = (x: number, y: number, w: number, h: number): UV4 =>
    [x / canvas.width, 1 - (y + h) / canvas.height, (x + w) / canvas.width, 1 - y / canvas.height];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#983725';
  g.strokeStyle = '#efdfc4';
  g.lineWidth = 5;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * Math.PI / 4;
    g.lineTo(68 + Math.cos(a) * 64, 68 + Math.sin(a) * 64);
  }
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#fff1d7';
  g.font = 'bold 39px Arial';
  g.fillText('STOP', 68, 69, 106);
  g.fillStyle = '#e5d8b5';
  g.fillRect(150, 4, 224, 128);
  g.fillStyle = '#35291f';
  g.font = 'bold 28px Georgia';
  g.fillText('The Nightly Herald', 262, 26, 213);
  g.fillRect(156, 42, 212, 3);
  g.fillRect(163, 55, 91, 66);
  g.font = 'bold 26px Georgia';
  g.fillText('5¢', 310, 70);
  for (let i = 0; i < 5; i++) g.fillRect(264, 89 + i * 7, 96, 3);
  g.fillStyle = '#132e2d';
  g.fillRect(380, 3, 130, 41);
  g.fillStyle = '#712c20';
  g.fillRect(380, 52, 130, 35);
  g.fillStyle = '#f8e2a8';
  g.font = 'bold 32px Georgia';
  g.fillText('PHONE', 445, 25, 120);
  g.font = 'bold 24px Georgia';
  g.fillText('HERALD  5¢', 445, 71, 122);
  const shade = g.createRadialGradient(444, 115, 4, 444, 115, 22);
  shade.addColorStop(0, '#0c0910');
  shade.addColorStop(0.5, '#0c0910bb');
  shade.addColorStop(1, '#0c091000');
  g.fillStyle = shade;
  g.fillRect(422, 93, 44, 44);
  // Stencilled canning company enamel. Scratches expose the undercoat.
  g.fillStyle = '#1b3434';
  g.fillRect(0, lower, 512, 96);
  g.strokeStyle = '#c29656';
  g.lineWidth = 4;
  g.strokeRect(7, lower + 7, 498, 82);
  g.fillStyle = '#f9d595';
  g.font = 'bold 51px Georgia';
  g.fillText('RUSTPORT CANNING CO.', 256, lower + 51, 476);
  const wear = new Rng(83);
  g.fillStyle = '#48251599';
  for (let i = 0; i < 380; i++) g.fillRect(wear.range(7, 505), lower + wear.range(6, 90), wear.range(1, 6), 1.7);
  const blades = new Map<string, UV4>();
  names.forEach((name, i) => {
    const x = i % 2 * 256, y = 144 + Math.floor(i / 2) * 56;
    g.fillStyle = '#173d38';
    g.fillRect(x, y, 256, 54);
    g.strokeStyle = '#b6b798';
    g.lineWidth = 2;
    g.strokeRect(x + 4, y + 4, 248, 46);
    g.fillStyle = '#f4e6bc';
    g.font = 'bold 29px Georgia';
    g.fillText(name.toUpperCase(), x + 128, y + 28, 232);
    blades.set(name, cell(x + 1, y + 1, 254, 52));
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return {
    map, blades, stop: cell(0, 0, 136, 136), news: cell(151, 5, 222, 126),
    phone: cell(381, 4, 128, 39), stand: cell(381, 53, 128, 33),
    cannery: cell(1, lower + 1, 510, 94),
    shadow: cell(421, 92, 46, 46),
  };
}

/** Furniture occupies the curb ribbon. Reserve crossings, driveways and street corners first,
 * then return only the remaining space to the street-tree and lamp planner. `near` is around where
 * you play, `far` around where the camera goes: out there what's in the way is only marked as taken,
 * so that every lamp and tree nearer by stays where it was. */
export function dressStreets(root: THREE.Group, parts: NoirParts, plan: CityPlan, kerbs: Surfaces['kerbs'], near: Poly, far: Poly, sites?: Set<number>) {
  const rng = new Rng(91823);
  const labels = new Geo({ uv: true });
  const fixtures: Fixture[] = [];
  const g = parts.solid;
  const atlas = streetAtlas(plan);
  const place = (at: Pt, front: Pt) => {
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(front.x, front.y));
    m.setPosition(at.x, BASE_Y, at.y);
    parts.at(m);
    labels.at(m);
  };
  const crossings = buildFootpaths(plan).crossings.filter(x => inPoly(x.center, far));
  const reserved = crossings.flatMap(c => [c.left.p, c.right.p]);
  const clear = (p: Pt) => !reserved.some(q => dist(p, q) < 1.55) && !plan.lots.some(l => dist(p, l.walk) < 3.2);
  for (const c of crossings) {
    // Incoming traffic has its right curb on the left as seen from the junction.
    const pos = add(add(c.left.p, mul(c.outward, 1.94)), mul(c.across, 0.22));
    if (!clear(pos) || !inPoly(pos, plan.blocks[c.left.block].poly)) continue;
    const road = plan.roads[plan.edges[c.edge].road];
    const cross = plan.nodes[c.node].edges.map(i => plan.roads[plan.edges[i].road]).find(r => r.name && r !== road);
    const stop = road.kind !== 'avenue';
    if (!stop && !cross) continue;
    reserved.push(pos);
    place(pos, c.outward);
    g.prism(0, 0, 0, cross ? 2.97 : 2.46, 0.046, 6, IRON);
    if (stop) {
      labels.face('+z', -0.41, 0.41, 1.68, 2.5, 0.06, 0xffffff, atlas.stop);
      // A weathered metal back, so the letters never read backwards.
      const rim = (i: number): [number, number, number] => {
        const a = (i + 0.5) * Math.PI / 4;
        return [0.39 * Math.cos(a), 2.09 + 0.39 * Math.sin(a), 0.045];
      };
      for (let i = 0; i < 8; i++) g.tri([0, 2.09, 0.045], rim(i + 1), rim(i), 0x5a5a51);
    }
    if (cross?.name) {
      const uv = atlas.blades.get(cross.name)!;
      for (const side of ['+z', '-z'] as const) labels.face(side, -0.87, 0.87, 2.6, 2.96, side === '+z' ? 0.055 : -0.055, 0xffffff, uv);
    }
  }

  // One batch of soft contact shadows, including after the sun goes down.
  const shadows = new Geo({ uv: true });
  const shade = (x: number, z: number, w: number, d: number) => {
    const a = w * 0.71, b = d * 0.76, y = 0.048;
    shadows.at(g.matrix).quad([x - a, y, z + b], [x + a, y, z + b],
      [x + a, y, z - b], [x - a, y, z - b], 0xffffff, atlas.shadow);
  };
  const furnish = ({ at, front, kind }: Fixture) => {
    place(at, front);
    shade(0, 0, ...fixtureSize[kind]);
    writeStreetProp(parts, kind);
    if (kind === 'callbox') labels.face('+z', -0.49, 0.49, 2.1, 2.32, 0.558, 0xffffff, atlas.phone);
    if (kind === 'stand') labels.face('+z', -1.26, 1.26, 2.5, 2.93, -0.606, 0xffffff, atlas.stand);
    reserved.push(add(at, mul(front, 1.6)));
  };
  const all = [...kerbs];
  if (sites) {
    for (const { p, block } of kerbs) {
      if (sites.has(block) && plan.landmarks.some(l => Math.abs(p.x - l.at.x) < 3.6 && p.y > l.at.y && p.y - l.at.y < 10)) reserved.push(p);
    }
    // Keep street trees and lamp columns clear of the open shopfronts.
    for (const court of plan.courts) {
      place(court.c, court.front);
      writeCourt(parts, court.kind);
      if (court.kind === 'freight') {
        labels.face('+z', -6.07, -0.83, 3.64, 4.63, 1.21, 0xffffff, atlas.cannery);
        shade(3.2, -0.84, 5.9, 2.65);
      }
      for (const { p, block } of kerbs) {
        if (block === court.block && dist(p, court.c) < 8.8) reserved.push(p);
      }
    }
    fixtures.push(...streetFixtures(plan, kerbs, reserved, sites, inTown(plan)), ...plan.courts.flatMap(courtFixtures));
    fixtures.forEach(furnish);
  }

  const land = landmarkLand(plan);
  const available = kerbs.filter(({ p, out }) => {
    if (!inPoly(p, near)) return true;
    if (!clear(p)) return false;
    if (!rng.chance(0.16)) return true;
    const at = add(p, mul(out, 0.22));
    place(at, out);
    reserved.push(at);
    const kind = rng.next();
    if (land.some(q => inPoly(p, q)) && !inArea(add(p, mul(out, 1.2)), plan.roadArea)) {
      // The big buildings have furniture of their own on their forecourts. The same draws as ever, though.
      if (kind >= 0.39 && kind < 0.67) rng.next();
    } else if (kind < 0.39) {
      // Cast iron hydrant, brass side caps.
      const red = 0x9c3626;
      g.prism(0, 0, 0, 0.1, 0.22, 8, IRON);
      g.prism(0, 0, 0.1, 0.76, 0.15, 8, red);
      g.prism(0, 0, 0.7, 0.78, 0.2, 8, red);
      g.cone(0, 0, 0.78, 0.14, 0.18, 8, red);
      g.box(-0.25, 0.41, -0.095, 0.25, 0.59, 0.095, BRASS);
      g.prism(0, 0, 0.9, 0.96, 0.055, 6, BRASS);
    } else if (kind < 0.67) {
      // Enamel newspaper vending box facing the sidewalk.
      const color = rng.pick([0x2c4a48, 0x933830, 0x38556a]);
      g.box(-0.21, 0, -0.16, 0.21, 0.46, 0.16, IRON);
      g.box(-0.32, 0.4, -0.24, 0.32, 1.08, 0.24, color);
      g.box(-0.345, 1.08, -0.28, 0.345, 1.14, 0.26, color);
      g.box(-0.24, 0.93, -0.27, 0.04, 0.98, -0.24, BRASS);
      labels.face('-z', -0.27, 0.27, 0.54, 0.88, -0.25, 0xffffff, atlas.news);
    } else {
      // Lidded bin with rolled rims and lifting handles.
      g.prism(0, 0, 0.03, 0.8, 0.245, 10, 0x515955);
      for (const y of [0.1, 0.68, 0.81]) g.prism(0, 0, y, y + 0.05, 0.268, 10, IRON);
      g.box(-0.095, 0.86, -0.03, 0.095, 0.92, 0.03, IRON);
    }
    return false;
  });
  kerbs.splice(0, kerbs.length, ...available);
  if (sites) {
    // Every fourth of these gets a lamp (cityBuilder.ts), which stays. Trees make way.
    const lamps = kerbs.filter((_, i) => i % 4 === 3).map(k => k.p);
    const more = streetFixtures(plan, all, [...reserved, ...lamps], sites, outskirts(plan), fixtures);
    more.forEach(furnish);
    fixtures.push(...more);
    for (const k of kerbs) if (!clear(k.p)) k.taken = true;
  }
  if (!shadows.empty) root.add(new THREE.Mesh(shadows.build(), new THREE.MeshBasicMaterial({
    map: atlas.map, transparent: true, depthWrite: false, opacity: 0.67,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  })));
  parts.at(null);
  const printed = new THREE.Mesh(labels.build(), new THREE.MeshStandardMaterial({
    map: atlas.map, alphaTest: 0.36, roughness: 0.78, emissiveMap: atlas.map, emissive: 0x65605a,
  }));
  printed.name = 'Rustport • enamel street signs & newsstands';
  root.add(printed);
  return fixtures;
}
