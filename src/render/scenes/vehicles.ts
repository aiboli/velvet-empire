import * as THREE from 'three';
import { Geo } from '../kit/geo';
import { noirMaterials } from '../noir/light';
import { beam, para } from '../noir/parts';
import { CHROME, GLASS, policeSedan, sedan, wheel } from '../noir/street';
import { carBody, glows, policeBody, vcMat } from '../props';

/**
 * Everything on wheels in the street scenes, pointing along +x. Rustport's are from the fifties;
 * the other cities' are their own boxy kind. The vans and the fire engine are drawn once for both.
 *
 * Police cars and the like have no lamps of their own for the beacons: `beacons` says where they
 * sit, and the stage draws them turning (one batch for every car there is).
 */

export type Ride = 'police' | 'unmarked' | 'black' | 'limo' | 'press' | 'wagon' | 'ambulance' | 'engine' | 'van' | 'florist';

interface Beacon {
  at: readonly [x: number, y: number, z: number];
  color: number;
}

export interface Vehicle {
  ride: Ride;
  group: THREE.Group;
  /** Head and tail lamps, for switching them off. */
  lamps: THREE.Object3D;
  beacons: readonly Beacon[];
  /** Half its length: where the nose and the headlamps are. */
  half: number;
}

const RED = 0xff2030, BLUE = 0x2a64ff, AMBER = 0xffa030;

/**
 * A van, an ambulance, a police wagon: a short hood, a cab and a tall box behind it. The box's
 * back doors are at −x.
 */
function van(g: Geo, o: { len: number; body: number; box: number; trim: number; roof: number; stripe?: number; barred?: boolean; windows?: boolean }) {
  const L = o.len / 2, W = 0.86, hood = L - 1.05, cab = hood - 0.95, top = 1.98;
  g.box(-L, 0.3, -W, L, 0.74, W, o.body);
  // The hood, rounded off towards the grille.
  g.box(hood - 0.05, 0.74, -W + 0.12, L - 0.16, 0.94, W - 0.12, o.body);
  para(g, [hood - 0.05, 0.94, -W + 0.2], [1.0, -0.06, 0], [0, 0.1, 0], [0, 0, (W - 0.2) * 2], o.body);
  for (const s of [-1, 1]) g.box(L - 0.95, 0.5, s * W, L - 0.08, 0.86, s * (W + 0.07), o.body);
  // The cab: glass on three sides, under the same roof as the box.
  g.quad([hood, 0.94, -W + 0.1], [hood, 0.94, W - 0.1], [hood - 0.34, 1.72, W - 0.14], [hood - 0.34, 1.72, -W + 0.14], GLASS);
  for (const s of [-1, 1]) {
    const z = s * (W - 0.06);
    g.box(cab, 0.74, z - 0.02, hood - 0.02, 1.06, z + 0.04 * s, o.body);
    g.box(cab + 0.1, 1.06, z - 0.02, hood - 0.16, 1.62, z + 0.02, GLASS);
    beam(g, [hood - 0.02, 1.0, z], [hood - 0.34, 1.74, z], 0.08, o.body);
  }
  g.box(cab, 1.7, -W + 0.08, hood - 0.28, 1.8, W - 0.08, o.roof);
  // The box.
  g.box(-L + 0.04, 0.72, -W - 0.04, cab + 0.1, top, W + 0.04, o.box);
  g.box(-L + 0.02, top, -W, cab + 0.12, top + 0.09, W, o.roof);
  for (const s of [-1, 1]) {
    const z = s * (W + 0.045);
    if (o.stripe !== undefined) g.box(-L + 0.05, 1.06, z - 0.01, cab + 0.09, 1.24, z + 0.01, o.stripe);
    if (o.windows) for (const x of [-L + 0.9, -L + 1.9]) g.box(x, 1.34, z - 0.012, x + 0.66, 1.7, z + 0.012, GLASS);
    if (o.barred) for (const x of [-L + 0.8, -L + 1.75]) {
      g.box(x, 1.4, z - 0.012, x + 0.7, 1.72, z + 0.012, 0x0c0e12);
      for (let i = 0; i < 5; i++) g.box(x + 0.08 + i * 0.13, 1.38, z - 0.03, x + 0.11 + i * 0.13, 1.74, z + 0.03, CHROME);
    }
    g.box(-1.4, 0.46, s * W, hood - 1.1, 0.52, s * (W + 0.03), o.trim);
  }
  // The back doors, their windows and handles.
  g.box(-L + 0.02, 0.76, -0.012, -L + 0.05, top - 0.04, 0.012, 0x16181c);
  for (const s of [-1, 1]) {
    g.box(-L + 0.01, 1.3, s * 0.18, -L + 0.05, 1.7, s * 0.66, GLASS);
    g.box(-L - 0.02, 1.1, s * 0.06, -L + 0.04, 1.14, s * 0.2, CHROME);
  }
  // Chrome: bumpers, the grille.
  g.box(L - 0.02, 0.28, -W - 0.04, L + 0.1, 0.44, W + 0.04, CHROME);
  g.box(-L - 0.12, 0.28, -W - 0.04, -L + 0.02, 0.44, W + 0.04, CHROME);
  g.box(L - 0.1, 0.5, -0.46, L + 0.02, 0.84, 0.46, CHROME);
  for (let y = 0.54; y < 0.82; y += 0.08) g.box(L + 0.01, y, -0.42, L + 0.04, y + 0.03, 0.42, 0x2a2c30);
  for (const s of [-1, 1]) for (const x of [L - 0.78, -L + 0.86]) wheel(g, x, 0.32, s * (W + 0.02), s);
}

/** The fire engine: an open ladder on the back, brass, a bell, hose on the running boards. */
function engine(g: Geo) {
  const L = 2.9, W = 0.95, C = 0xb3221c, GOLD = 0xc9a050;
  g.box(-L, 0.36, -W, L, 0.9, W, C);
  g.box(L - 1.0, 0.9, -W + 0.16, L - 0.12, 1.16, W - 0.16, C);
  g.box(L - 2.0, 0.9, -W + 0.06, L - 1.0, 1.2, W - 0.06, C);
  g.quad([L - 1.0, 1.2, -W + 0.1], [L - 1.0, 1.2, W - 0.1], [L - 1.24, 1.82, W - 0.14], [L - 1.24, 1.82, -W + 0.14], GLASS);
  for (const s of [-1, 1]) {
    g.box(L - 1.92, 1.2, s * (W - 0.1) - 0.02, L - 1.2, 1.74, s * (W - 0.1) + 0.02, GLASS);
    // The running board, with the hose coiled along it.
    g.box(-L + 0.3, 0.42, s * W, L - 2.1, 0.5, s * (W + 0.22), CHROME);
    for (let i = 0; i < 4; i++) g.prism(-0.6 - i * 0.48, s * (W + 0.12), 0.5, 0.68, 0.16, 8, i % 2 ? 0xcfc3a0 : 0xd9ceb0);
    g.box(-L + 0.05, 0.98, s * W - 0.02, L - 2.05, 1.04, s * W + 0.02, GOLD);
    // Axes and a lantern.
    g.box(-1.9, 1.1, s * (W + 0.01), -1.2, 1.16, s * (W + 0.05), 0x7a5a34);
    g.box(-1.26, 1.02, s * (W + 0.01), -1.16, 1.24, s * (W + 0.06), CHROME);
  }
  g.box(L - 2.02, 1.74, -W + 0.06, L - 1.18, 1.86, W - 0.06, C);
  // The body, and the ladder on its rests.
  g.box(-L + 0.02, 0.9, -W + 0.04, L - 2.06, 1.42, W - 0.04, C);
  for (const x of [-L + 0.4, 0.3]) g.box(x, 1.42, -0.5, x + 0.1, 1.82, 0.5, CHROME);
  for (const z of [-0.36, 0.36]) g.box(-L - 0.5, 1.82, z - 0.04, L - 0.9, 1.92, z + 0.04, 0xd8cfb4, true);
  for (let x = -L - 0.4; x < L - 1; x += 0.34) g.box(x, 1.84, -0.36, x + 0.05, 1.89, 0.36, 0xd8cfb4, true);
  g.prism(L - 0.4, 0, 1.16, 1.42, 0.12, 8, GOLD);
  g.box(L - 0.02, 0.32, -W - 0.04, L + 0.12, 0.5, W + 0.04, CHROME);
  g.box(L - 0.02, 0.56, -0.46, L + 0.03, 0.98, 0.46, GOLD);
  for (const s of [-1, 1]) for (const x of [L - 0.82, -L + 0.8, -L + 1.5]) wheel(g, x, 0.34, s * (W + 0.02), s);
}

/** A long black car for long evenings. */
function limousine(g: Geo, color: number) {
  const L = 2.5, W = 0.8;
  g.box(-L, 0.3, -W, L, 0.74, W, color);
  para(g, [1.1, 0.74, -W + 0.08], [L - 1.24, -0.02, 0], [0, 0.12, 0], [0, 0, (W - 0.08) * 2], color);
  g.box(-L + 0.1, 0.74, -W + 0.05, -1.7, 0.82, W - 0.05, color);
  for (const s of [-1, 1]) {
    const z = s * (W - 0.08);
    g.box(-1.72, 0.74, z - 0.02, 1.1, 1.32, z + 0.02, GLASS);
    for (const x of [-1.72, -0.75, 0.2]) g.box(x - 0.04, 0.74, z - 0.03, x + 0.06, 1.34, z + 0.03, color);
    beam(g, [1.12, 0.78, z], [0.82, 1.36, z - 0.06 * s], 0.07, color);
    g.box(-L + 0.2, 0.56, s * W - 0.012, L - 0.3, 0.6, s * W + 0.012, CHROME);
    for (const x of [L - 0.72, -L + 0.72]) wheel(g, x, 0.31, s * (W - 0.02), s);
  }
  g.quad([1.1, 0.8, -W + 0.1], [1.1, 0.8, W - 0.1], [0.8, 1.34, W - 0.16], [0.8, 1.34, -W + 0.16], GLASS);
  g.quad([-1.72, 0.8, W - 0.1], [-1.72, 0.8, -W + 0.1], [-1.6, 1.34, -W + 0.16], [-1.6, 1.34, W - 0.16], GLASS);
  g.box(-1.66, 1.32, -W + 0.08, 0.84, 1.4, W - 0.08, color);
  g.box(L - 0.02, 0.28, -W - 0.02, L + 0.1, 0.46, W + 0.02, CHROME);
  g.box(-L - 0.1, 0.28, -W - 0.02, -L + 0.02, 0.46, W + 0.02, CHROME);
  g.box(L - 0.01, 0.48, -0.36, L + 0.04, 0.8, 0.36, CHROME);
}

/** Half length, height and half width of the lamps at either end, the beacons, and how to draw it. */
const SPECS: Record<Ride, { half: number; noir: (g: Geo) => void; pop?: () => THREE.BufferGeometry; beacons?: readonly Beacon[]; popBeacons?: readonly Beacon[]; head?: readonly [y: number, z: number] }> = {
  police: {
    half: 1.82,
    noir: policeSedan,
    pop: policeBody,
    beacons: [{ at: [-0.25, 1.52, 0.3], color: RED }, { at: [-0.25, 1.52, -0.3], color: BLUE }],
    popBeacons: [{ at: [-0.2, 1.72, 0.32], color: RED }, { at: [-0.2, 1.72, -0.32], color: BLUE }],
  },
  // The kind of colour nobody would choose for themselves.
  unmarked: { half: 1.82, noir: (g) => sedan(g, 0x6f7a6c), pop: () => carBody(0x66705f) },
  black: { half: 1.82, noir: (g) => sedan(g, 0x0f0f13), pop: () => carBody(0x16161b) },
  press: { half: 1.82, noir: (g) => sedan(g, 0x8f8468, 0xd8cfae), pop: () => carBody(0xe8d27a) },
  limo: { half: 2.6, noir: (g) => limousine(g, 0x101015) },
  wagon: {
    half: 2.6,
    noir: (g) => van(g, { len: 5, body: 0x14151a, box: 0x14151a, trim: CHROME, roof: 0xe8e6e0, stripe: 0xe8e6e0, barred: true }),
    beacons: [{ at: [0.75, 1.98, 0.36], color: RED }, { at: [0.75, 1.98, -0.36], color: BLUE }],
  },
  ambulance: {
    half: 2.5,
    noir: (g) => van(g, { len: 4.8, body: 0xe9e4d6, box: 0xe9e4d6, trim: CHROME, roof: 0xe9e4d6, stripe: 0xb3221c, windows: true }),
    beacons: [{ at: [0.7, 1.98, 0], color: RED }],
  },
  engine: {
    half: 3,
    noir: engine,
    beacons: [{ at: [1.3, 1.98, 0.5], color: RED }, { at: [1.3, 1.98, -0.5], color: AMBER }],
    head: [0.78, 0.66],
  },
  van: { half: 2.5, noir: (g) => van(g, { len: 4.8, body: 0x6a4b34, box: 0x8a6a48, trim: CHROME, roof: 0x5a3f2c }) },
  florist: { half: 2.35, noir: (g) => van(g, { len: 4.5, body: 0xe6dfcb, box: 0xe6dfcb, trim: 0x6d9a6a, roof: 0x6d9a6a, stripe: 0xd98aa4 }) },
};

const bodies = new Map<string, THREE.BufferGeometry>();
const lampPairs = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>();

/** A pair of head lamps and a pair of tail lamps for a car this long. */
function lampGeo(half: number, [y, z]: readonly [number, number]) {
  const key = `${half}:${y}`;
  let pair = lampPairs.get(key);
  if (!pair) {
    const h = new Geo(), t = new Geo(), nose = half - 0.1;
    for (const s of [-1, 1]) {
      h.box(nose, y - 0.07, s * z - 0.11, nose + 0.06, y + 0.07, s * z + 0.11, 0xffffff);
      t.box(-nose - 0.06, y + 0.12, s * (z + 0.06) - 0.05, -nose + 0.02, y + 0.24, s * (z + 0.06) + 0.05, 0xffffff);
    }
    pair = [h.build(), t.build()];
    lampPairs.set(key, pair);
  }
  return pair;
}

export function makeVehicle(ride: Ride, noir: boolean): Vehicle {
  const spec = SPECS[ride], pop = !noir && !!spec.pop, key = `${ride}:${pop}`;
  let body = bodies.get(key);
  if (!body) {
    if (pop) body = spec.pop!();
    else {
      const g = new Geo({ color: true });
      spec.noir(g);
      body = g.build();
    }
    bodies.set(key, body);
  }
  const group = new THREE.Group(), mesh = new THREE.Mesh(body, noir ? noirMaterials().solid : vcMat);
  mesh.castShadow = mesh.receiveShadow = true;
  const half = pop ? 1.64 : spec.half, lamps = new THREE.Group();
  const [head, tail] = lampGeo(half, spec.head ?? (pop ? [0.68, 0.48] : [0.67, 0.56]));
  lamps.add(new THREE.Mesh(head, glows.get(0xffe6b0, 0.15, 2.4)), new THREE.Mesh(tail, glows.get(0xff2418, 0.35, 1.8)));
  group.add(mesh, lamps);
  return { ride, group, lamps, half, beacons: (pop && spec.popBeacons) || spec.beacons || [] };
}
