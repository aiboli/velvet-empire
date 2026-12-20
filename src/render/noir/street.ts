import * as THREE from 'three';
import { Geo } from '../kit/geo';
import { glows } from '../glow';
import { noirMaterials, tags } from './light';
import { NoirParts, beam, para } from './parts';
import { SURF } from './surface';

/**
 * Street pieces of the noir kit: the sodium cobra-head lamps (their pools and light cones are
 * baked from the emitters they record), the company's black sedan, the black-and-white police
 * car and the train. Vehicles use the noir solid material, so they pick up the pools of light as
 * they drive under the lamps and past the shops.
 */

const POLE = 0x2f3833;
const POLE_DARK = 0x232a26;
/** Low-pressure sodium: the colour of the light, and of the lens when lit. */
export const SODIUM = 0xffa040;

// ------------------------------------------------------------------------------- lamps

/**
 * A cobra-head street lamp at the origin, its arm reaching out along +x over the road. Written
 * into `p` (under the transform already set with `p.at`); records its emitter.
 */
export function writeLamp(p: NoirParts, seed: number) {
  const g = p.solid;
  const H = 5.3;
  // A cast base, a tapering pole in two sections, a collar.
  g.prism(0, 0, 0, 0.5, 0.17, 8, POLE_DARK);
  g.prism(0, 0, 0.5, 0.6, 0.13, 8, POLE);
  g.prism(0, 0, 0.6, 2.8, 0.085, 8, POLE);
  g.prism(0, 0, 2.8, 2.9, 0.1, 8, POLE_DARK);
  g.prism(0, 0, 2.9, H, 0.065, 8, POLE);
  // The arm: up and over in a gentle curve, then straight out.
  const pts: [number, number][] = [
    [0, H - 0.25],
    [0.12, H + 0.12],
    [0.38, H + 0.32],
    [0.75, H + 0.42],
    [1.45, H + 0.47],
  ];
  for (let i = 0; i < pts.length - 1; i++) beam(g, [pts[i][0], pts[i][1], 0], [pts[i + 1][0], pts[i + 1][1], 0], 0.07, POLE);
  // A brace under the arm.
  beam(g, [0, H - 0.6, 0], [0.55, H + 0.36, 0], 0.035, POLE);
  // The cobra head: a long flattened hood tilted slightly up, the lens under it.
  const hx = 1.42;
  const hy = H + 0.38;
  para(g, [hx, hy, -0.17], [0.72, 0.05, 0], [0, 0.17, 0], [0, 0, 0.34], 0x3c4540);
  para(g, [hx + 0.05, hy + 0.17, -0.12], [0.55, 0.04, 0], [0, 0.06, 0], [0, 0, 0.24], 0x48524c);
  const tag = tags.lamp(seed);
  p.lit(hx + 0.08, hy - 0.06, -0.13, hx + 0.66, hy + 0.01, 0.13, SODIUM, tag);
  p.emit(hx + 0.37, hy - 0.08, 0, { color: SODIUM, tag, pool: 6.8, power: 0.62, cone: true, halo: 2.2 });
  // A little photocell on top, and a sign plate partway up the pole.
  g.prism(hx + 0.45, 0, hy + 0.21, hy + 0.3, 0.04, 6, 0x6a6e70);
}

// ------------------------------------------------------------------------------- vehicles

export const CHROME = 0xb4bac0;
export const GLASS = 0x18202c;
const TYRE = 0x111114;
const WHITEWALL = 0xd8d4c8;

const _m = new THREE.Matrix4();
const _r = new THREE.Matrix4();

/** A wheel at (x, y, z), its axle along z: tyre, whitewall, chrome hubcap. */
export function wheel(g: Geo, x: number, y: number, z: number, side: number) {
  const prev = g.matrix;
  _m.makeTranslation(x, y, 0).multiply(_r.makeRotationX(Math.PI / 2));
  g.at(prev ? _m.premultiply(prev) : _m);
  // After the turn, local y runs along world +z.
  const z0 = side > 0 ? z - 0.2 : z;
  const z1 = side > 0 ? z : z + 0.2;
  g.prism(0, 0, z0, z1, 0.31, 10, TYRE);
  const face = side > 0 ? z1 : z0;
  g.prism(0, 0, face - 0.012, face + 0.012, 0.22, 10, WHITEWALL);
  g.prism(0, 0, face - 0.02, face + 0.02, 0.12, 8, CHROME);
  g.at(prev);
}

/**
 * A 1950s sedan pointing along +x: a long hood and trunk, a rounded greenhouse, chrome bumpers and
 * a toothy grille, skirted rear wheels, little tail fins, whitewalls.
 */
export function sedan(g: Geo, color: number, trim = color) {
  const L = 1.72;
  const W = 0.76;
  // The lower body, and a shoulder line a touch narrower.
  g.box(-L, 0.3, -W, L, 0.72, W, color);
  g.box(-L + 0.06, 0.72, -W + 0.04, L - 0.08, 0.8, W - 0.04, color);
  // The hood slopes gently down to the grille; the trunk too.
  para(g, [0.6, 0.8, -W + 0.06], [L - 0.68, -0.06, 0], [0, 0.04, 0], [0, 0, (W - 0.06) * 2], color);
  // The greenhouse: glass all round, a roof, thin pillars.
  const cab = (x0: number, x1: number, t0: number, t1: number, y0: number, y1: number, w0: number, w1: number) => {
    g.quad([x1, y0, -w0], [x1, y0, w0], [t1, y1, w1], [t1, y1, -w1], GLASS); // windshield
    g.quad([x0, y0, w0], [x0, y0, -w0], [t0, y1, -w1], [t0, y1, w1], GLASS); // rear window
    g.quad([x0, y0, w0], [x1, y0, w0], [t1, y1, w1], [t0, y1, w1], GLASS); // right side
    g.quad([x1, y0, -w0], [x0, y0, -w0], [t0, y1, -w1], [t1, y1, -w1], GLASS); // left side
    g.quad([t0, y1, w1], [t1, y1, w1], [t1, y1, -w1], [t0, y1, -w1], trim); // roof
  };
  cab(-0.95, 0.6, -0.7, 0.22, 0.8, 1.32, W - 0.08, W - 0.16);
  g.box(-0.72, 1.31, -W + 0.15, 0.24, 1.37, W - 0.15, trim);
  for (const z of [-W + 0.1, W - 0.1]) {
    g.box(-0.2, 0.8, z - 0.025, -0.14, 1.32, z + 0.025, trim);
  }
  // Slim A-pillars along the windshield and broad C-pillars hiding the back of the side glass, so
  // the cabin reads as one shell rather than glass under a floating roof.
  for (const s of [-1, 1]) {
    const w0 = (W - 0.08) * s;
    const w1 = (W - 0.16) * s;
    beam(g, [0.6, 0.8, w0 - 0.02 * s], [0.22, 1.32, w1 - 0.02 * s], 0.06, trim);
    para(g, [-0.97, 0.8, w0 + 0.012 * s], [0.27, 0.52, w1 - w0], [0.36, 0, 0], [0, 0, -0.06 * s], trim);
  }
  // Chrome: bumpers, the grille, a side spear, headlamp rings.
  g.box(L - 0.02, 0.28, -W - 0.02, L + 0.1, 0.46, W + 0.02, CHROME);
  g.box(-L - 0.1, 0.28, -W - 0.02, -L + 0.02, 0.46, W + 0.02, CHROME);
  g.box(L - 0.01, 0.48, -0.5, L + 0.03, 0.66, 0.5, CHROME);
  for (let z = -0.42; z <= 0.43; z += 0.12) g.box(L + 0.03, 0.5, z - 0.025, L + 0.06, 0.64, z + 0.025, 0x2a2c30);
  for (const z of [-W, W]) g.box(-1.3, 0.56, z - 0.012, 1.25, 0.6, z + 0.012, CHROME);
  // Tail fins.
  for (const z of [-W + 0.1, W - 0.1]) para(g, [-L, 0.8, z - 0.05], [0.7, 0, 0], [0, 0.0, 0.1], [0, 0.16, 0], color);
  // Wheels; skirts over the rear ones.
  for (const [x, z, s] of [
    [1.08, W - 0.02, 1],
    [1.08, -W + 0.02, -1],
    [-1.08, W - 0.02, 1],
    [-1.08, -W + 0.02, -1],
  ] as const)
    wheel(g, x, 0.31, z, s);
  for (const z of [-W - 0.01, W + 0.01]) g.box(-1.42, 0.36, z - 0.012, -0.74, 0.7, z + 0.012, color);
}

/** A car standing at the kerb for good, pointing along +x: its lamps are off. */
export function writeCar(p: NoirParts, color: number, trim = color) {
  const g = p.solid.surf(SURF.plain);
  sedan(g, color, trim);
  for (const z of [-0.56, 0.56]) g.box(1.7, 0.6, z - 0.11, 1.76, 0.74, z + 0.11, 0xd9d2bc);
  for (const z of [-0.62, 0.62]) g.box(-1.76, 0.82, z - 0.05, -1.68, 0.94, z + 0.05, 0x6e1e1a);
}

let headGeo: THREE.BufferGeometry | null = null;
let tailGeo: THREE.BufferGeometry | null = null;

/** Headlamps (round-ish, set in the fenders) and tail lamps, as glow meshes on a car group. */
function lamps(group: THREE.Group) {
  if (!headGeo) {
    const h = new Geo();
    for (const z of [-0.56, 0.56]) h.box(1.7, 0.6, z - 0.11, 1.76, 0.74, z + 0.11, 0xffffff);
    headGeo = h.build();
    const t = new Geo();
    for (const z of [-0.62, 0.62]) t.box(-1.76, 0.82, z - 0.05, -1.68, 0.94, z + 0.05, 0xffffff);
    tailGeo = t.build();
  }
  group.add(new THREE.Mesh(headGeo!, glows.get(0xffe6b0, 0.15, 2.4)), new THREE.Mesh(tailGeo!, glows.get(0xff2418, 0.35, 1.8)));
}

const carCache = new Map<string, THREE.BufferGeometry>();

function carMesh(key: string, write: (g: Geo) => void) {
  let geo = carCache.get(key);
  if (!geo) {
    const g = new Geo({ color: true });
    write(g);
    geo = g.build();
    carCache.set(key, geo);
  }
  const m = new THREE.Mesh(geo, noirMaterials().solid);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A sedan in `color`, pointing along +x. */
export function makeNoirCar(color: number): THREE.Group {
  const group = new THREE.Group();
  group.add(carMesh(`car:${color}`, (g) => sedan(g, color)));
  lamps(group);
  return group;
}

/** The company car: a black sedan with a small pink lamp on the roof. */
export function makeNoirCompanyCar(): THREE.Group {
  const group = makeNoirCar(0x141218);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.24), glows.get(0xff5c93, 0.6, 2.6));
  roof.position.set(-0.25, 1.43, 0);
  group.add(roof);
  return group;
}

/** The police car without its lamps: a black-and-white sedan with a chrome bar and a spot lamp by the windshield. */
export function policeSedan(g: Geo) {
  sedan(g, 0x121216, 0xe8e6e0);
  // White doors.
  for (const z of [-0.77, 0.77]) g.box(-0.9, 0.34, z - 0.012, 0.6, 0.72, z + 0.012, 0xe8e6e0);
  g.box(-0.4, 1.37, -0.5, -0.1, 1.42, 0.5, CHROME);
  g.prism(0.5, -0.72, 1.0, 1.12, 0.06, 6, CHROME);
}

/**
 * The police car with a red and a blue lamp on its bar. The streets draw theirs with lamps that
 * turn (render/scenes/vehicles.ts); this one is for the showroom (dev/cityKit).
 */
export function makeNoirPoliceCar() {
  const group = new THREE.Group();
  group.add(carMesh('police', policeSedan));
  lamps(group);
  const red = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2030, emissiveIntensity: 0 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x000033, emissive: 0x2060ff, emissiveIntensity: 0 });
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.18, 8), red);
  r.position.set(-0.25, 1.52, 0.3);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.18, 8), blue);
  b.position.set(-0.25, 1.52, -0.3);
  group.add(r, b);
  return { group, red, blue };
}

/** One carriage of the train (8 m, along x): maroon and cream, a dark roof; its windows glow apart. */
export function noirCarriage(): { body: THREE.BufferGeometry; windows: THREE.BufferGeometry } {
  const g = new Geo({ color: true });
  const MAROON = 0x4a1c1c;
  g.box(-4, 0.55, -1.3, 4, 2.75, 1.3, MAROON);
  g.box(-4.01, 1.3, -1.31, 4.01, 1.4, 1.31, 0xc8b890);
  g.box(-3.8, 2.75, -1.15, 3.8, 3.0, 1.15, 0x26262a);
  g.box(-3.3, 0.1, -1.0, 3.3, 0.55, 1.0, 0x1c1c20);
  const w = new Geo();
  for (let x = -3.3; x < 3.3; x += 0.95) w.box(x, 1.55, -1.315, x + 0.7, 2.35, 1.315, 0xffffff);
  return { body: g.build(), windows: w.build() };
}
