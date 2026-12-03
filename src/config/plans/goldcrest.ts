import type { CityPlanDef } from '../../plan/types';

/**
 * Goldcrest: old money. Regent Avenue and Sovereign Row meet at Crown Circus beside Regent Park;
 * the Royal Canal winds down from the north through the embassies and the cathedral close; the
 * Crown Line ends at the Goldcrest Terminus. Lawns everywhere, and a mayor who notices.
 */

// Regent Avenue (north–south) and Sovereign Row (east–west), meeting at Crown Circus.
const RN = [0, -200] as const;
const RA = [0, -127.9] as const; // crosses the Crown Line
const R1 = [0, -60] as const;
const CC = [0, -2] as const; // Crown Circus
const R2 = [0, 80] as const;
const RS = [0, 160] as const;
const SR0 = [-205, 10.3] as const;
const SR1 = [-100, 4] as const;
const SR2 = [210, -14.6] as const;
// The Crown Line.
const L0 = [-210, -121.4] as const;
const L1 = [-80, -125] as const;
const L2 = [60, -130] as const;
const K2 = [141.4, -125.1] as const; // rail bridge over the canal
const LE = [210, -121] as const;
// The Royal Canal, north to south.
const KN = [151, -200] as const;
const KA = [150, -140] as const;
const KB = [110, -70] as const;
const K4 = [104, -60] as const;
const KC = [80, -20] as const;
const K1 = [77.8, -6.7] as const; // the canal under Sovereign Row
const KD = [70, 40] as const;
const KE = [40, 100] as const;
const K5 = [14.3, 160] as const;
// Edges.
const NW = [-205, -182] as const;
const N1 = [-120, -196] as const;
const NE = [212, -190] as const;
const SE = [206, 92] as const;
const SE2 = [160, 158] as const;
const SW1 = [-200, 84] as const;
const SW2 = [-190, 156] as const;

export const GOLDCREST_PLAN: CityPlanDef = {
  river: { name: 'Royal Canal', width: 10, line: [[152, -240], KN, KA, K2, KB, K4, KC, K1, KD, KE, K5, [6, 200]] },
  rail: { name: 'Crown Line', line: [[-290, -119], L0, L1, RA, L2, K2, LE, [290, -114]], station: { name: 'Goldcrest Terminus', at: [-34, -126.5] } },
  roads: [
    { name: 'Regent Avenue', line: [[0, -236], RN, RA, R1, CC, R2, RS, [0, 196]], width: 15, boulevard: true, circles: [{ at: CC, r: 14, name: 'Crown Circus' }] },
    { name: 'Sovereign Row', line: [[-240, 12.4], SR0, SR1, CC, K1, SR2, [246, -16.8]], width: 13, boulevard: true },
  ],
  areas: [
    { kind: 'park', name: 'Regent Park', poly: [[-72, -112], [-24, -114], [-24, -22], [-82, -16]] },
    { kind: 'park', name: 'The Links', poly: [[22, -188], [128, -192], [130, -148], [24, -142]] },
    { kind: 'plaza', name: 'Cathedral Square', poly: [[18, 44], [44, 44], [44, 66], [18, 66]] },
  ],
  districts: [
    {
      id: 'parkside',
      name: 'Parkside',
      blurb: 'Townhouses that look at the park and nothing else',
      poly: [L1, RA, R1, CC, SR1],
      grid: { angle: 0, pitch: [26, 24], origin: [-50, -72] },
      styles: { walkup: 2, streamline: 3, villa: 2 },
      heights: [6, 12],
      pitched: 0.3,
      label: { at: [-50, -66], size: 0.9 },
    },
    {
      id: 'crown',
      name: 'Crown Terrace',
      blurb: 'White terraces with brass door knockers',
      poly: [R1, K4, KC, K1, CC],
      grid: { angle: 0, pitch: [26, 22], origin: [40, -30] },
      styles: { streamline: 3, slab: 2, walkup: 2 },
      heights: [6, 13],
      label: { at: [40, -40] },
    },
    {
      id: 'minthill',
      name: 'Mint Hill',
      blurb: 'Where the old coin was struck and the new money lives',
      poly: [RA, L2, K2, KB, K4, R1],
      grid: { angle: -6, pitch: [28, 24], origin: [60, -96] },
      styles: { slab: 3, streamline: 2, tower: 1 },
      heights: [8, 15],
      tall: 0.1,
      label: { at: [60, -98], angle: -6 },
    },
    {
      id: 'embassy',
      name: 'Embassy Row',
      blurb: 'Flags, limousines and diplomatic plates',
      poly: [K2, LE, SR2, K1, KC, K4, KB],
      grid: { angle: 8, pitch: [30, 26], origin: [160, -60] },
      parcel: { w: [8, 11], d: [7, 9], gap: 2 },
      styles: { villa: 3, streamline: 2, slab: 1 },
      heights: [6, 12],
      label: { at: [160, -66], angle: 8 },
    },
    {
      id: 'cathedral',
      name: 'Cathedral Close',
      blurb: 'Bells on Sunday, whispers the rest of the week',
      poly: [CC, K1, KD, KE, K5, RS, R2],
      grid: { angle: 0, pitch: [24, 22], origin: [24, 30] },
      styles: { walkup: 3, villa: 2 },
      heights: [5, 10],
      label: { at: [30, 92], angle: -60, size: 0.85 },
    },
    {
      id: 'ivy',
      name: 'Ivy Court',
      blurb: 'Garden flats behind iron railings',
      poly: [K1, SR2, SE, SE2, K5, KE, KD],
      grid: { angle: -12, pitch: [24, 22], origin: [120, 60] },
      styles: { walkup: 3, villa: 2, streamline: 1 },
      heights: [4, 10],
      label: { at: [124, 60], angle: -12 },
    },
    {
      id: 'laurel',
      name: 'Laurel Gardens',
      blurb: 'Hedges trimmed to the inch',
      poly: [L0, L1, SR1, SR0],
      grid: { angle: 14, pitch: [24, 22], origin: [-150, -60] },
      parcel: { w: [6.5, 8], d: [6, 7.5], gap: 2.2 },
      styles: { villa: 5, walkup: 1 },
      heights: [3, 8],
      pitched: 0.6,
      label: { at: [-150, -60], angle: 14 },
    },
    {
      id: 'mews',
      name: 'The Mews',
      blurb: 'Old stables made into very discreet homes',
      poly: [SR0, SR1, CC, R2, SW1],
      grid: { angle: -4, pitch: [22, 20], origin: [-100, 44] },
      styles: { walkup: 4, villa: 1 },
      heights: [4, 9],
      label: { at: [-104, 46], angle: -4 },
    },
    {
      id: 'oldmint',
      name: 'Old Mint',
      blurb: 'Counting houses, now galleries and wine bars',
      poly: [SW1, R2, RS, SW2],
      grid: { angle: 6, pitch: [26, 22], origin: [-100, 120] },
      styles: { walkup: 3, warehouse: 1, streamline: 1 },
      heights: [4, 9],
      label: { at: [-100, 124], angle: 6 },
    },
    {
      id: 'kingsgate',
      name: 'Kingsgate',
      blurb: 'Estates you can’t see from the road',
      poly: [NW, N1, RN, RA, L1, L0],
      grid: { angle: 24, pitch: [30, 26], origin: [-110, -160] },
      parcel: { w: [8, 10], d: [7, 9], gap: 3.5 },
      styles: { villa: 6 },
      heights: [3, 7],
      pitched: 0.7,
      label: { at: [-110, -164], angle: 24 },
    },
    {
      id: 'links',
      name: 'The Links',
      blurb: 'Eighteen holes and a clubhouse bar',
      poly: [RN, KN, KA, K2, L2, RA],
      grid: { angle: 0, pitch: [34, 30], origin: [70, -160] },
      parcel: { w: [8, 10], d: [7, 9], gap: 3 },
      styles: { villa: 3, streamline: 1 },
      heights: [3, 8],
      label: { at: [76, -206] },
    },
    {
      id: 'northcrest',
      name: 'Northcrest',
      blurb: 'Bankers’ mansions on the ridge',
      poly: [KN, NE, LE, K2, KA],
      grid: { angle: -20, pitch: [26, 24], origin: [180, -160] },
      parcel: { w: [7, 9], d: [6.5, 8], gap: 2.6 },
      styles: { villa: 4, streamline: 2 },
      heights: [4, 9],
      pitched: 0.4,
      label: { at: [182, -164], angle: -20 },
    },
  ],
  zone: [[-108, -104], [60, -116], [118, -72], [124, 40], [82, 100], [-108, 92]],
  start: [12, -6],
  lots: [
    [-14, -50],
    [42, -26],
    [-96, -40],
    [-50, -8],
    [100, 28],
  ],
  names: [{ name: 'Ivy Court', at: [104, 30] }],
  landmarks: [
    { id: 'station', name: 'Goldcrest Terminus', at: [-34, -126.5], kind: 'station' },
    { id: 'hall', name: 'Town Hall', at: [-44, 50], kind: 'hall' },
    { id: 'cathedral', name: 'Crest Cathedral', at: [31, 55], kind: 'church' },
    { id: 'police', name: 'Goldcrest Police HQ', at: [62, -84], kind: 'police' },
    { id: 'club', name: 'The Regent Club', at: [-56, -100], kind: 'club' },
    { id: 'hotel', name: 'Hotel Sovereign', at: [130, -36], kind: 'hotel' },
  ],
};
