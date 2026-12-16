import type { CityPlanDef } from '../../plan/types';

/**
 * Rustport: a harbour town. The Rust River comes down the east side into the harbour, the
 * railway cuts across the north, and Harbour Boulevard runs diagonally from the hills through
 * Founders Circle to the docks. Downtown — where you play — is where Old Town, the Mill District,
 * the Market Quarter, Cannery Row and the Docks meet, with Ferry Point across the river.
 *
 * Neighbouring districts share their corner points exactly (the dev plan viewer flags it when
 * they don't): /tools/city-plan.html.
 */

// Shared corners.
const B0 = [-200, -190] as const; // Harbour Boulevard leaves town (north-west)
const G = [-113, -106] as const; // ... crosses the railway
const S1 = [-85, -79] as const; // ... Old Town / Saltmarsh / Cannery Row
const C = [-50, -45] as const; // Founders Circle
const X1 = [-6.6, 12] as const; // the boulevard meets Exchange Street
const P = [30, 60] as const; // Anchor Circle, on Dockside Row
const W4 = [-100, 0] as const;
const W5 = [-98, 60] as const;
const L1 = [14, -42] as const; // Anchor Lane meets Lantern Street

// Railway.
const R0 = [-215, -120] as const;
const R2 = [-30, -95] as const;
const R3 = [15, -93] as const;
const R4 = [86, -100] as const; // rail bridge over the river
const R5 = [140, -110] as const;
const R6 = [215, -122] as const;

// River (north to south).
const V0 = [118, -215] as const;
const V1 = [100, -150] as const;
const V3 = [76, -45] as const;
const V4 = [74, -20] as const;
const V5 = [72, 10] as const;
const V6 = [70, 50] as const;
const V7 = [68.7, 80] as const; // river mouth

// Coast (west to east) and the city's other edges.
const K0 = [-215, 40] as const;
const K1 = [-170, 30] as const;
const K2 = [-140, 52] as const;
const K3 = [-118, 74] as const;
const K4 = [-100, 80] as const;
const K6 = [120, 80] as const;
const K7 = [150, 72] as const;
const K8 = [185, 58] as const;
const K9 = [215, 62] as const;
const N0 = [-215, -175] as const;
const N2 = [-150, -212] as const;
const N3 = [-60, -205] as const;
const N4 = [20, -215] as const;
const N5 = [95, -210] as const;
const N6 = [160, -205] as const;
const N7 = [215, -190] as const;
const E1 = [222, -80] as const;
const E2 = [215, -30] as const;
const E3 = [225, 20] as const;

export const RUSTPORT_PLAN: CityPlanDef = {
  sea: [[-280, 45], K0, K1, K2, K3, K4, V7, K6, K7, K8, K9, [280, 66], [280, 360], [-280, 360]],
  river: { name: 'Rust River', width: 13, line: [[122, -260], V0, V1, R4, V3, V4, V5, V6, V7, [67, 130]] },
  rail: { name: 'Coast Line', line: [[-290, -128], R0, G, R2, R3, R4, R5, R6, [290, -132]], station: { name: 'Union Station', at: [-8, -94] } },
  roads: [
    {
      name: 'Harbour Boulevard',
      line: [[-236, -225], B0, G, C, P],
      width: 15,
      boulevard: true,
      // Northgate's crossroads, the railway, the Old Town corner and Exchange Street. The two
      // circles let everyone else turn round, so the trees run on past the other side streets.
      breaks: [[-171, -162], [-122, -114], S1, X1],
      circles: [
        { at: C, r: 12, name: 'Founders Circle' },
        { at: P, r: 9, name: 'Anchor Circle' },
      ],
    },
    { name: 'Lantern Street', line: [C, L1, V3, [150, -52], [240, -58]], width: 10 },
    { name: 'Dockside Row', line: [W5, P, [132, 60]], width: 9 },
  ],
  courts: [
    { kind: 'market', at: [7, -25], angle: 0 },
    { kind: 'freight', at: [-78.2, 22.7], angle: 12 },
  ],
  areas: [
    { kind: 'quay', name: 'Harbour Quay', poly: [[-99, 64], [60, 64], [60, 86], [-99, 86]] },
    { kind: 'park', name: 'Founders Park', poly: [[-96, -174], [-44, -179], [-40, -140], [-92, -134]] },
  ],
  districts: [
    {
      id: 'oldtown',
      name: 'Old Town',
      blurb: 'Brick walk-ups and the council chamber',
      poly: [G, R2, R3, L1, C, S1],
      grid: {
        angle: 0, pitch: [24, 22], origin: [2, -64],
        gaps: [
          { along: 'x', line: 0, from: -2, to: -1 },
          { along: 'y', line: 0, to: 0 },
        ],
      },
      styles: { walkup: 5, slab: 2, streamline: 2 },
      heights: [6, 13],
      label: { at: [-38, -58] },
    },
    {
      id: 'mill',
      name: 'Mill District',
      blurb: 'Lofts in the old textile mills',
      poly: [R3, R4, V3, L1],
      grid: { angle: -8, pitch: [30, 24], origin: [44, -70] },
      parcel: { w: [7, 11], d: [6.2, 8] },
      styles: { warehouse: 4, walkup: 2, slab: 1 },
      heights: [5, 11],
      label: { at: [46, -86], size: 0.9 },
    },
    {
      id: 'market',
      name: 'Market Quarter',
      blurb: 'Stalls by day, neon by night',
      poly: [C, L1, V3, V4, V5, X1],
      grid: {
        angle: 0, pitch: [23, 21], origin: [30, -16],
        gaps: [
          { along: 'y', line: -2 },
          { along: 'y', line: -1, to: 0 },
          { along: 'y', line: 1, from: 0 },
        ],
      },
      styles: { walkup: 3, slab: 3, streamline: 2, tower: 1 },
      heights: [8, 16],
      tall: 0.12,
      label: { at: [34, -6] },
    },
    {
      id: 'cannery',
      name: 'Cannery Row',
      blurb: 'Cheap rent, late nights, the smell of fish',
      poly: [S1, C, X1, P, W5, W4],
      grid: {
        angle: 12, pitch: [26, 22], origin: [-50, 15],
        gaps: [
          { along: 'x', line: -2, from: 0 },
          { along: 'x', line: -1, from: 1 },
          { along: 'y', line: -1, from: -2, to: -1 },
          { along: 'y', line: -1, from: 0, to: 1 },
          { along: 'y', line: 0, from: 1 },
          { along: 'y', line: 2 },
        ],
      },
      styles: { warehouse: 2, walkup: 4, slab: 1 },
      heights: [3, 9],
      label: { at: [-66, 8], angle: 12 },
    },
    {
      id: 'docks',
      name: 'The Docks',
      blurb: 'Cranes, containers and Sorrel’s men',
      poly: [X1, V5, V6, V7, K4, W5, P],
      grid: { angle: 0, pitch: [32, 24], origin: [40, 30] },
      parcel: { w: [8, 13], d: [6.2, 9] },
      styles: { warehouse: 5, slab: 1, walkup: 1 },
      heights: [3, 8],
      label: { at: [46, 26] },
    },
    {
      id: 'ferry',
      name: 'Ferry Point',
      blurb: 'The ferry, the fish market and the lighthouse',
      poly: [V4, E2, E3, K9, K8, K7, K6, V7, V6, V5],
      grid: {
        angle: -14, pitch: [26, 24], origin: [104, 30],
        gaps: [
          { along: 'x', line: 1, to: 1 },
        ],
      },
      styles: { walkup: 3, streamline: 2, villa: 1 },
      heights: [3, 9],
      label: { at: [140, 22], angle: -14 },
    },
    {
      id: 'eastend',
      name: 'East End',
      blurb: 'Row houses and corner shops',
      poly: [R4, R5, R6, E1, E2, V4, V3],
      grid: {
        angle: 6, pitch: [26, 26], origin: [130, -70],
        gaps: [
          { along: 'y', line: -1, from: 1 },
        ],
      },
      styles: { walkup: 4, slab: 1 },
      heights: [4, 10],
      label: { at: [150, -76], angle: 6 },
    },
    {
      id: 'saltmarsh',
      name: 'Saltmarsh',
      blurb: 'Fishing shacks on stilts',
      poly: [R0, [-222, -60], [-210, 0], K0, K1, K2, K3, K4, W5, W4, S1, G],
      grid: { angle: 28, pitch: [22, 22], origin: [-150, -30] },
      parcel: { w: [5, 7], d: [5, 6.5], gap: 1.2 },
      styles: { walkup: 2, villa: 3 },
      heights: [3, 6],
      label: { at: [-160, -40], angle: 28 },
    },
    {
      id: 'hillside',
      name: 'Hillside',
      blurb: 'Villas, hedges and long memories',
      poly: [R0, G, B0, N0],
      grid: { angle: 35, pitch: [20, 20], origin: [-180, -150] },
      parcel: { w: [6, 7.5], d: [6, 7], gap: 2.5 },
      styles: { villa: 6, walkup: 1 },
      heights: [3, 7],
      pitched: 0.5,
      label: { at: [-178, -146], size: 0.9, angle: 35 },
    },
    {
      id: 'northgate',
      name: 'Northgate',
      blurb: 'Clerks, schools and Sunday lunches',
      poly: [G, R2, R3, N4, N3, N2, B0],
      grid: { angle: -6, pitch: [28, 26], origin: [-40, -150] },
      styles: { slab: 2, walkup: 3, streamline: 2 },
      heights: [5, 12],
      label: { at: [-36, -128], angle: -6 },
    },
    {
      id: 'railyards',
      name: 'Rail Yards',
      blurb: 'Freight sheds and night shifts',
      poly: [R3, R4, V1, V0, N5, N4],
      grid: { angle: 2, pitch: [46, 20], origin: [55, -160] },
      parcel: { w: [12, 18], d: [7, 9], gap: 1.5 },
      styles: { warehouse: 6 },
      heights: [3, 6],
      label: { at: [56, -150], angle: 2 },
    },
    {
      id: 'ropewalk',
      name: 'Ropewalk',
      blurb: 'Long sheds where rope was spun',
      poly: [V0, V1, R4, R5, R6, N7, N6],
      grid: { angle: -18, pitch: [50, 18], origin: [160, -160] },
      parcel: { w: [14, 22], d: [6, 7], gap: 1.5 },
      styles: { warehouse: 5, walkup: 1 },
      heights: [3, 6],
      label: { at: [160, -160], angle: -18 },
    },
  ],
  zone: [[-96, -86], [15, -90], [70, -92], [106, -56], [126, 0], [126, 56], [96, 70], [-96, 70]],
  // On over the tracks past the hotel to the first streets of Northgate and the Rail Yards, into
  // the East End, round Ferry Point to the water and the far side of Saltmarsh, and out on the quay.
  view: [[-120, -112], [-96, -130], [84, -134], [120, -114], [148, -72], [156, 0], [154, 62], [122, 86], [70, 88], [-100, 88], [-118, 74], [-130, 52], [-130, -40]],
  start: [14, 0],
  lots: [
    [46, 52],
    [44, -58],
    [8, -58],
    [-48, 22],
    [98, 30],
  ],
  names: [
    { name: 'Anchor Lane', at: [14.5, -70] },
    { name: 'Exchange Street', at: [30, 11] },
    { name: 'Mill Street', at: [44, -54] },
    { name: 'Cannery Road', at: [-40, 24] },
    { name: 'Ferry Street', at: [101, 18] },
  ],
  landmarks: [
    {
      id: 'station', name: 'Union Station', at: [-8.5, -83], kind: 'station',
      // On the south side of the line, square to it, with the block in front as its forecourt.
      site: {
        origin: [-8, -94.02], angle: 2.545,
        walls: [[[-15.4, 7], [-6.7, 7], [-6.7, 6.8], [6.7, 6.8], [6.7, 7], [16, 7], [16, 13.4], [6.7, 13.4], [6.7, 14.4], [-6.7, 14.4], [-6.7, 13.4], [-15.4, 13.4]], [[-19.4, 8.4], [-15.4, 8.4], [-15.4, 12.6], [-19.4, 12.6]]],
        land: [[[-28.9, -91], [11, -89.3], [10.7, -73.8], [-28.9, -75.7]], [[-18.5, -75.3], [10.7, -74], [10.5, -67.5], [-18.5, -67.5]]],
      },
    },
    {
      id: 'cityhall', name: 'Rustport City Hall', at: [-35.5, -66], kind: 'hall', person: 'purdy',
      // The end of the block, looking down its steps at Founders Circle.
      site: {
        origin: [-34, -62], angle: 0,
        walls: [[[-6.2, -9.5], [6.2, -9.5], [6.2, 4.6], [4.6, 4.6], [4.6, 7.4], [-4.6, 7.4], [-4.6, 4.6], [-6.2, 4.6]], [[-6.2, -18.4], [3.2, -18.4], [3.2, -9.5], [-6.2, -9.5]]],
        land: [[[-42.5, -82.5], [-25.5, -82.5], [-25.5, -48.8], [-42.5, -48.8]]],
      },
    },
    { id: 'herald', name: 'The Nightly Herald', at: [41.5, -28.8], kind: 'press', person: 'nina' },
    { id: 'precinct', name: 'Precinct 9', at: [52.4, 20.6], kind: 'police', person: 'calloway' },
    { id: 'quay', name: 'Harbour Quay', at: [-8, 72.4], kind: 'quay' },
    { id: 'sorrel', name: 'Sorrel & Sons', at: [-30, 74], kind: 'office', person: 'sorrel' },
    {
      id: 'hotel', name: 'Rustport House', at: [-21.6, -113], kind: 'hotel',
      // Over the tracks from the station, its carriage drive along the railings.
      site: {
        origin: [-21.6, -110.4], angle: -6,
        walls: [[[-8.6, -9.6], [8.4, -9.6], [8.4, 1.5], [-8.6, 1.5]]],
        land: [[[-33.5, -121.1], [-12.5, -123.3], [-9.8, -97.4], [-31.1, -98.2]]],
      },
    },
    {
      id: 'blueanchor', name: 'Blue Anchor Coffee', at: [103.4, 74.6], kind: 'cafe',
      // The corner of Dockside Row and the water.
      site: {
        origin: [103.2, 74.7], angle: 0,
        walls: [[[-6.4, -2.9], [2.6, -2.9], [5, -2], [6.8, 0], [5, 2], [2.6, 2.9], [-6.4, 2.9]]],
        land: [[[96.2, 71], [110.6, 71], [112.9, 80], [96.2, 80]], [[100.2, 64.5], [109, 64.5], [110.6, 71], [100.2, 71]]],
      },
    },
  ],
};
