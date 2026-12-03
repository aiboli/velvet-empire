import type { CityPlanDef } from '../../plan/types';

/**
 * Palm Cove: a beach resort on the east coast. Seabreeze Drive runs behind the sand, Palm
 * Promenade comes down to it from the hills, and Lagoon Creek winds into the marina bay. Hotels
 * line the front; villas climb Palm Hills, where Velma has "retired".
 */

// Coast, north to south.
const C0 = [125, -185] as const;
const C1 = [108, -120] as const;
const C2 = [98, -60] as const;
const C3 = [102, 0] as const;
const C4 = [96, 48] as const;
const C5 = [70, 58] as const; // the marina bay
const C6 = [56, 80] as const; // Lagoon Creek's mouth
const C7 = [66, 102] as const;
const C8 = [96, 108] as const;
const C9 = [108, 170] as const;
// Seabreeze Drive.
const S0 = [100, -186] as const;
const S1 = [84, -120] as const;
const M = [79.5, -90] as const;
const S2 = [75, -60] as const;
const S3 = [78, 0] as const;
const S4 = [74, 40] as const;
// The grid of borders.
const A1 = [-190, -165] as const;
const A2 = [-110, -172] as const;
const A3 = [-22, -176] as const;
const B1 = [-195, -90] as const;
const B2 = [-110, -90] as const;
const B3 = [-22, -90] as const;
const PW = [-190, -8] as const; // Palm Promenade, west end
const PC2 = [-110, -5.6] as const;
const PC3 = [-22, -3] as const;
// Lagoon Creek.
const D1 = [-190, 92] as const;
const D15 = [-130, 82] as const;
const D2 = [-110, 84.3] as const;
const D25 = [-60, 90] as const;
const D3 = [-22, 86.7] as const;
const D35 = [10, 84] as const;
// South edge.
const E1 = [-185, 160] as const;
const E2 = [-60, 166] as const;
const E3 = [-22, 164] as const;

export const PALMCOVE_PLAN: CityPlanDef = {
  sea: [[130, -300], C0, C1, C2, C3, C4, C5, C6, C7, C8, C9, [118, 300], [900, 300], [900, -300]],
  river: { name: 'Lagoon Creek', width: 12, line: [[-232, 96], D1, D15, D25, D35, C6, [86, 79]] },
  roads: [
    { name: 'Seabreeze Drive', line: [[106, -222], S0, S1, M, S2, S3, S4], width: 14, boulevard: true },
    { name: 'Palm Promenade', line: [[-222, -9], PW, PC2, PC3, S3], width: 12, boulevard: true, circles: [{ at: PC3, r: 10, name: 'Fountain Circle' }] },
    { name: 'Lagoon Road', line: [PC3, D3, E3, [-22, 196]], width: 9 },
  ],
  areas: [
    { kind: 'beach', name: 'Palm Cove Beach', poly: [[96, -205], [80, -120], [71, -60], [74, 0], [70, 37], [100, 48], [108, 0], [104, -60], [114, -120], [132, -205]] },
    { kind: 'park', name: 'Coral Park', poly: [[-172, -72], [-130, -72], [-130, -32], [-172, -32]] },
    { kind: 'quay', name: 'Cove Marina', poly: [[20, 60], [62, 52], [72, 58], [60, 78], [20, 76]] },
  ],
  districts: [
    {
      id: 'hotelrow',
      name: 'Hotel Row',
      blurb: 'Pink stucco, sea views and room service at 3 a.m.',
      poly: [B3, M, S2, S3, PC3],
      grid: { angle: -4, pitch: [24, 22], origin: [30, -46] },
      styles: { slab: 3, tower: 2, streamline: 2 },
      heights: [10, 20],
      tall: 0.2,
      label: { at: [30, -64], angle: -4 },
    },
    {
      id: 'convention',
      name: 'Convention Quarter',
      blurb: 'Name badges, expense accounts, lonely salesmen',
      poly: [B2, B3, PC3, PC2],
      grid: { angle: 0, pitch: [28, 24], origin: [-66, -48] },
      styles: { slab: 3, streamline: 2, walkup: 1 },
      heights: [6, 14],
      label: { at: [-66, -60], size: 0.9 },
    },
    {
      id: 'mango',
      name: 'Mango Row',
      blurb: 'Fruit stands, cantinas and card games in back rooms',
      poly: [PC2, PC3, D3, D25, D2],
      grid: { angle: 0, pitch: [22, 20], origin: [-66, 40] },
      styles: { walkup: 4, streamline: 1 },
      heights: [4, 10],
      label: { at: [-66, 44] },
    },
    {
      id: 'marina',
      name: 'The Marina',
      blurb: 'Yachts, yacht brokers and yacht brokers’ wives',
      poly: [PC3, S3, S4, C4, C5, C6, D35, D3],
      grid: { angle: 20, pitch: [24, 22], origin: [20, 30] },
      styles: { streamline: 2, walkup: 3 },
      heights: [4, 10],
      label: { at: [16, 24], angle: 20 },
    },
    {
      id: 'sunset',
      name: 'Sunset Strip',
      blurb: 'Where the tourists go after the tourists go to bed',
      poly: [A2, A3, B3, B2],
      grid: { angle: 0, pitch: [22, 20], origin: [-66, -130] },
      styles: { streamline: 3, slab: 2, walkup: 2 },
      heights: [6, 12],
      label: { at: [-66, -140] },
    },
    {
      id: 'northshore',
      name: 'North Shore',
      blurb: 'Big hotels with bigger swimming pools',
      poly: [A3, S0, S1, M, B3],
      grid: { angle: -10, pitch: [26, 22], origin: [30, -140] },
      styles: { slab: 3, streamline: 3, tower: 1 },
      heights: [8, 16],
      tall: 0.15,
      label: { at: [30, -146], angle: -10 },
    },
    {
      id: 'beach',
      name: 'Palm Cove Beach',
      blurb: 'Umbrellas, lifeguards and sunburn',
      poly: [S0, C0, C1, C2, C3, C4, S4, S3, S2, M, S1],
      grid: { angle: -10, pitch: [60, 60] },
      label: { at: [92, -96], angle: -78, size: 0.8 },
    },
    {
      id: 'palmhills',
      name: 'Palm Hills',
      blurb: 'Villas behind hedges, and the people who own them',
      poly: [A1, A2, B2, B1],
      grid: { angle: 32, pitch: [20, 20], origin: [-150, -130] },
      parcel: { w: [6, 7.5], d: [6, 7], gap: 2.6 },
      styles: { villa: 6, walkup: 1 },
      heights: [3, 7],
      pitched: 0.4,
      label: { at: [-150, -136], angle: 32 },
    },
    {
      id: 'coral',
      name: 'Coral Gardens',
      blurb: 'Bungalows, lawn sprinklers, neighbours who notice',
      poly: [B1, B2, PC2, PW],
      grid: { angle: 18, pitch: [22, 22], origin: [-150, -50] },
      styles: { walkup: 3, villa: 2 },
      heights: [3, 8],
      label: { at: [-150, -16], angle: 18 },
    },
    {
      id: 'lagoon',
      name: 'Lagoon',
      blurb: 'Boathouses and mosquitoes',
      poly: [PW, PC2, D2, D15, D1],
      grid: { angle: 12, pitch: [24, 22], origin: [-150, 40] },
      styles: { walkup: 3, villa: 2 },
      heights: [3, 8],
      label: { at: [-150, 40], angle: 12 },
    },
    {
      id: 'palmetto',
      name: 'Palmetto',
      blurb: 'Quiet streets the tourists never find',
      poly: [D1, D15, D2, D25, E2, E1],
      grid: { angle: -15, pitch: [22, 22], origin: [-120, 124] },
      styles: { villa: 3, walkup: 3 },
      heights: [3, 7],
      label: { at: [-124, 128], angle: -15 },
    },
    {
      id: 'oldcove',
      name: 'Old Cove',
      blurb: 'The fishing village Palm Cove used to be',
      poly: [D25, D3, D35, C6, C7, C8, C9, E3, E2],
      grid: { angle: 8, pitch: [20, 20], origin: [20, 126] },
      styles: { walkup: 4, villa: 1 },
      heights: [3, 7],
      label: { at: [30, 132], angle: 8 },
    },
  ],
  zone: [[-96, -106], [40, -112], [88, -100], [94, 0], [88, 46], [60, 92], [-96, 92]],
  start: [18, -12],
  lots: [
    [64, -40],
    [-60, -40],
    [24, -16],
    [-30, 60],
    [-50, -98],
  ],
  names: [
    { name: 'Coral Walk', at: [-60, -34] },
    { name: 'Sunset Strip', at: [-50, -91] },
  ],
  landmarks: [
    { id: 'villa', name: 'Villa Rousseau', at: [-150, -126], kind: 'hotel', person: 'velma' },
    { id: 'grandpalms', name: 'Grand Palms Hotel', at: [52, -78], kind: 'hotel' },
    { id: 'convention', name: 'Convention Center', at: [-68, -66], kind: 'hall' },
    { id: 'marina', name: 'Cove Marina', at: [36, 66], kind: 'market' },
    { id: 'police', name: 'Palm Cove Police', at: [-46, 30], kind: 'police' },
  ],
};
