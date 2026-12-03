import type { CityPlanDef } from '../../plan/types';

/**
 * Lumen City: a neon downtown. Neon Boulevard runs north–south through the middle and Prism
 * Avenue cuts across the grid on a diagonal; they meet at Halo Plaza. The Metro Line runs along
 * the south, with Southgate and the rail sidings beyond it. The towers are in the Exchange and
 * Midtown; the Countess holds her salons uptown.
 */

const N0 = [0, -190] as const; // Neon Boulevard, north end
const H = [0, -15] as const; // Halo Plaza
const N2 = [0, 94] as const; // Neon Boulevard crosses the Metro
const N3 = [0, 152] as const;
// Prism Avenue (through Halo Plaza).
const P0 = [-210, -186.3] as const;
const Q1 = [-90, -88.4] as const;
const Q3 = [-60, -64] as const;
const Q2 = [100, 66.6] as const;
const R1 = [133.6, 94] as const; // Prism Avenue crosses the Metro
// Borders.
const U0 = [-90, -190] as const;
const M0 = [0, -100] as const;
const M1 = [95, -100] as const;
const V = [96.2, -60] as const;
const W1 = [-60, 10] as const;
const W2 = [-60, 94] as const;
// Edges.
const NW = [-210, -190] as const;
const NE1 = [95, -192] as const;
const NE = [210, -188] as const;
const E1 = [214, -60] as const;
const E2 = [210, 94] as const;
const SE = [208, 150] as const;
const SW = [-206, 148] as const;
const W0 = [-214, 10] as const;
const WR = [-210, 94] as const;

export const LUMEN_PLAN: CityPlanDef = {
  rail: { name: 'Metro Line', line: [[-290, 94], WR, W2, N2, R1, E2, [290, 94]], station: { name: 'Central Station', at: [-22, 94] } },
  roads: [
    { name: 'Neon Boulevard', line: [[0, -230], N0, M0, H, N2, N3, [0, 190]], width: 15, boulevard: true, circles: [{ at: H, r: 14, name: 'Halo Plaza' }] },
    { name: 'Prism Avenue', line: [[-236, -207.5], P0, Q1, Q3, H, Q2, R1, [176, 128.8]], width: 11 },
  ],
  areas: [{ kind: 'park', name: 'Halo Park', poly: [[28, -96], [86, -96], [86, -60], [28, -60]] }],
  districts: [
    {
      id: 'exchange',
      name: 'The Exchange',
      blurb: 'Glass towers that never switch the lights off',
      poly: [H, Q2, R1, N2],
      grid: { angle: 0, pitch: [22, 22], origin: [40, 50] },
      styles: { tower: 6, slab: 2 },
      heights: [14, 26],
      tall: 0.4,
      label: { at: [44, 62] },
    },
    {
      id: 'midtown',
      name: 'Midtown',
      blurb: 'Hotels, theatres and the best-dressed doormen',
      poly: [M0, M1, V, Q2, H],
      grid: { angle: 0, pitch: [22, 20], origin: [40, -30] },
      styles: { tower: 4, slab: 3, streamline: 1 },
      heights: [10, 22],
      tall: 0.3,
      label: { at: [62, -24] },
    },
    {
      id: 'strip',
      name: 'Neon Strip',
      blurb: 'Clubs, arcades and signs bright enough to read by',
      poly: [H, N2, W2, W1, Q3],
      grid: { angle: 0, pitch: [20, 20], origin: [-30, 40] },
      styles: { walkup: 2, streamline: 2, slab: 2, tower: 1 },
      heights: [8, 16],
      tall: 0.15,
      label: { at: [-32, 28], angle: -90, size: 0.9 },
    },
    {
      id: 'uptown',
      name: 'Uptown',
      blurb: 'Old money in new penthouses',
      poly: [U0, N0, M0, H, Q3, Q1],
      grid: { angle: 0, pitch: [24, 20], origin: [-40, -120] },
      styles: { streamline: 2, slab: 3, walkup: 2 },
      heights: [8, 15],
      label: { at: [-44, -138] },
    },
    {
      id: 'westend',
      name: 'West End',
      blurb: 'Walk-ups, laundromats and night buses',
      poly: [Q1, Q3, W1, W0, P0],
      grid: { angle: 8, pitch: [24, 22], origin: [-130, -40] },
      styles: { walkup: 4, slab: 2 },
      heights: [6, 12],
      label: { at: [-150, -50], angle: 8 },
    },
    {
      id: 'theatre',
      name: 'Theatre Row',
      blurb: 'Marquees, stage doors and late suppers',
      poly: [W1, W2, WR, W0],
      grid: { angle: 0, pitch: [26, 20], origin: [-120, 50] },
      styles: { streamline: 3, slab: 2, tower: 1 },
      heights: [8, 14],
      label: { at: [-130, 52] },
    },
    {
      id: 'arc',
      name: 'Arc Gardens',
      blurb: 'Leafy terraces for people who made it',
      poly: [NW, U0, Q1, P0],
      grid: { angle: -10, pitch: [24, 22], origin: [-130, -150] },
      parcel: { w: [6, 8], d: [6, 7.5], gap: 1.6 },
      styles: { walkup: 3, streamline: 2, villa: 1 },
      heights: [5, 10],
      label: { at: [-140, -164], angle: -10, size: 0.9 },
    },
    {
      id: 'highline',
      name: 'Highline',
      blurb: 'Offices by day, empty canyons by night',
      poly: [N0, NE1, M1, M0],
      grid: { angle: 0, pitch: [24, 22], origin: [48, -150] },
      styles: { slab: 3, tower: 2, streamline: 1 },
      heights: [8, 16],
      label: { at: [48, -150] },
    },
    {
      id: 'circuit',
      name: 'Circuit Row',
      blurb: 'Radio shops, repair benches and pirate tapes',
      poly: [NE1, NE, E1, V, M1],
      grid: { angle: 4, pitch: [30, 20], origin: [150, -120] },
      styles: { slab: 3, warehouse: 2, walkup: 1 },
      heights: [6, 12],
      label: { at: [152, -126], angle: 4 },
    },
    {
      id: 'foundry',
      name: 'The Foundry',
      blurb: 'Old ironworks turned into lofts and galleries',
      poly: [V, E1, E2, R1, Q2],
      grid: { angle: -6, pitch: [32, 24], origin: [150, 10] },
      parcel: { w: [8, 12], d: [6.2, 8.5] },
      styles: { warehouse: 4, walkup: 2, slab: 1 },
      heights: [5, 10],
      label: { at: [156, 2], angle: -6 },
    },
    {
      id: 'southgate',
      name: 'Southgate',
      blurb: 'Tenements on the wrong side of the tracks',
      poly: [WR, W2, N2, N3, SW],
      grid: { angle: 0, pitch: [28, 22], origin: [-100, 124] },
      styles: { walkup: 3, slab: 2 },
      heights: [5, 10],
      label: { at: [-100, 126] },
    },
    {
      id: 'sidings',
      name: 'The Sidings',
      blurb: 'Freight yards and all-night diners',
      poly: [N2, R1, E2, SE, N3],
      grid: { angle: -8, pitch: [34, 22], origin: [100, 124] },
      parcel: { w: [10, 15], d: [6.5, 8.5], gap: 1.2 },
      styles: { warehouse: 4, walkup: 1 },
      heights: [4, 8],
      label: { at: [104, 128], angle: -8 },
    },
  ],
  zone: [[-92, -96], [60, -106], [118, -62], [126, 40], [112, 88], [-92, 88]],
  start: [12, 0],
  lots: [
    [-12, 40],
    [-48, -74],
    [56, 24],
    [108, 12],
    [16, -32],
  ],
  names: [
    { name: 'Arc Street', at: [-48, -79] },
    { name: 'Circuit Way', at: [112, 12] },
  ],
  landmarks: [
    { id: 'station', name: 'Central Station', at: [-22, 94], kind: 'station' },
    { id: 'salon', name: 'Salon Lumière', at: [-40, -128], kind: 'club', person: 'countess' },
    { id: 'tower', name: 'Lumen Tower', at: [44, -36], kind: 'hotel' },
    { id: 'majestic', name: 'The Majestic', at: [-120, 60], kind: 'club' },
    { id: 'precinct', name: '14th Precinct', at: [64, 72], kind: 'police' },
  ],
};
