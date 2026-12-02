export type WaterKind = 'none' | 'harbor' | 'beach';
export type TreeKind = 'round' | 'pine' | 'palm';
export type CityExtra = 'cranes' | 'neon' | 'umbrellas' | 'park';

/** Visual theme used by the procedural low-poly city builder. */
export interface CityTheme {
  seed: number;
  ground: number;
  road: number;
  sidewalk: number;
  park: number;
  buildings: number[];
  roofs: number[];
  accents: number[];
  heights: [number, number];
  tallChance: number;
  tallHeights: [number, number];
  roofStyle: 'flat' | 'mixed' | 'pitched';
  trees: TreeKind;
  treeDensity: number;
  foliage: number[];
  water: WaterKind;
  extras: CityExtra[];
  lamp: number;
  windowLit: string[];
  windowChance: number;
  sky: { day: number; dusk: number; night: number };
}

export interface CityDef {
  id: string;
  name: string;
  tagline: string;
  blurb: string;
  /** Cash needed to expand into this city. 0 = starting city. */
  unlockCost: number;
  /** Multiplies rent, venue setup, wages and ad costs. */
  rentMult: number;
  /** Multiplies what clients pay. */
  priceMult: number;
  /** Multiplies inquiry volume. */
  demand: number;
  /** Demand multiplier on Friday and Saturday. */
  weekendBoost: number;
  /** Base share of inquiries that are undercover police (before platform & heat). */
  police: number;
  /** Share of inquiries from aggressive/dangerous clients. */
  danger: number;
  fineBase: number;
  /** Weights for Budget / Mid-range / High-roller clients. */
  tierWeights: [number, number, number];
  /** Bonus to candidate stats in the hiring pool. */
  talentBonus: number;
  theme: CityTheme;
}

export const CITIES: Record<string, CityDef> = {
  rustport: {
    id: 'rustport',
    name: 'Rustport',
    tagline: 'Gritty harbor town',
    blurb: 'Cheap rent and cheap clients. The cops here are overworked — mostly.',
    unlockCost: 0,
    rentMult: 0.7,
    priceMult: 0.85,
    demand: 1.0,
    weekendBoost: 1.2,
    police: 0.05,
    danger: 0.05,
    fineBase: 2000,
    tierWeights: [0.62, 0.32, 0.06],
    talentBonus: 0,
    theme: {
      seed: 1101,
      ground: 0x34322f,
      road: 0x26262a,
      sidewalk: 0x6f6a62,
      park: 0x4d6b3a,
      buildings: [0x8c4a3a, 0x6e5a4e, 0x9a7b5f, 0x5d6a6b, 0x7d3f35, 0x8f8a7a, 0x4f5d63],
      roofs: [0x3d3a36, 0x5a3a30],
      accents: [0xff9a3c, 0x46c3b6],
      heights: [3, 11],
      tallChance: 0.04,
      tallHeights: [14, 18],
      roofStyle: 'flat',
      trees: 'pine',
      treeDensity: 0.25,
      foliage: [0x2f5a3a, 0x3b6b3f, 0x2a4d33],
      water: 'harbor',
      extras: ['cranes'],
      lamp: 0xffa040,
      windowLit: ['#ffcf7a', '#ffb45c', '#ffe3a3'],
      windowChance: 0.35,
      sky: { day: 0x9db6c9, dusk: 0xe0805a, night: 0x0d0b18 },
    },
  },
  lumen: {
    id: 'lumen',
    name: 'Lumen City',
    tagline: 'Neon downtown',
    blurb: 'Huge crowds and big money — and a vice squad that never sleeps either.',
    unlockCost: 15000,
    rentMult: 1.0,
    priceMult: 1.0,
    demand: 1.35,
    weekendBoost: 1.25,
    police: 0.085,
    danger: 0.045,
    fineBase: 6000,
    tierWeights: [0.35, 0.5, 0.15],
    talentBonus: 5,
    theme: {
      seed: 2202,
      ground: 0x1f1d27,
      road: 0x18171d,
      sidewalk: 0x46434f,
      park: 0x2f4a3a,
      buildings: [0x2d3354, 0x3b2f5c, 0x22424f, 0x4a4a63, 0x2b2b3a, 0x5a3d6b, 0x34495e],
      roofs: [0x202028],
      accents: [0xff2fd0, 0x29e6ff, 0x8a5cff, 0xffe600],
      heights: [6, 18],
      tallChance: 0.22,
      tallHeights: [24, 38],
      roofStyle: 'flat',
      trees: 'round',
      treeDensity: 0.12,
      foliage: [0x2e6b4f, 0x3a7a5a],
      water: 'none',
      extras: ['neon'],
      lamp: 0x9fe8ff,
      windowLit: ['#9fe8ff', '#ffffff', '#ffd27a', '#ff9bf0'],
      windowChance: 0.32,
      sky: { day: 0x8fb0d8, dusk: 0xc0609a, night: 0x120a24 },
    },
  },
  palmcove: {
    id: 'palmcove',
    name: 'Palm Cove',
    tagline: 'Beach resort',
    blurb: 'Tourists, conventions and packed weekends. Wallets open wide on vacation.',
    unlockCost: 40000,
    rentMult: 1.25,
    priceMult: 1.15,
    demand: 1.5,
    weekendBoost: 1.5,
    police: 0.07,
    danger: 0.03,
    fineBase: 8000,
    tierWeights: [0.25, 0.5, 0.25],
    talentBonus: 8,
    theme: {
      seed: 3303,
      ground: 0xd8c79e,
      road: 0x56565c,
      sidewalk: 0xeadfc6,
      park: 0x7fb069,
      buildings: [0xf4a6b8, 0xa8e6cf, 0xffd3b6, 0x9fd3f2, 0xfff1c1, 0xe0bbe4, 0xffffff],
      roofs: [0xe07a5f, 0xf2cc8f],
      accents: [0xff6f91, 0x00c2a8, 0xffc75f],
      heights: [3, 9],
      tallChance: 0.12,
      tallHeights: [12, 18],
      roofStyle: 'mixed',
      trees: 'palm',
      treeDensity: 0.5,
      foliage: [0x3f9b4f, 0x58b368],
      water: 'beach',
      extras: ['umbrellas'],
      lamp: 0xffe0a0,
      windowLit: ['#ffe6a8', '#fff4d6', '#ffd08a'],
      windowChance: 0.3,
      sky: { day: 0x7ec8f0, dusk: 0xff8c69, night: 0x0b1030 },
    },
  },
  goldcrest: {
    id: 'goldcrest',
    name: 'Goldcrest',
    tagline: 'Old money',
    blurb: 'The deepest pockets in the country — and a mayor running on zero tolerance.',
    unlockCost: 100000,
    rentMult: 1.8,
    priceMult: 1.5,
    demand: 1.0,
    weekendBoost: 1.2,
    police: 0.13,
    danger: 0.02,
    fineBase: 15000,
    tierWeights: [0.1, 0.4, 0.5],
    talentBonus: 12,
    theme: {
      seed: 4404,
      ground: 0x55703f,
      road: 0x3a3a3f,
      sidewalk: 0xcfc8b8,
      park: 0x6a8f4e,
      buildings: [0xe8dcc2, 0xd9c7a1, 0xf2ece0, 0xc9b48f, 0xb8a88a, 0xdcd3c0],
      roofs: [0x5b6770, 0x7a4b3a, 0x4a5a4a],
      accents: [0xffc94a, 0xffffff],
      heights: [4, 12],
      tallChance: 0.06,
      tallHeights: [15, 20],
      roofStyle: 'pitched',
      trees: 'round',
      treeDensity: 0.55,
      foliage: [0x3f6b35, 0x4f7f3f, 0x2f5a2f],
      water: 'none',
      extras: ['park'],
      lamp: 0xffd27a,
      windowLit: ['#ffd98a', '#ffe9c2'],
      windowChance: 0.3,
      sky: { day: 0xa3c4e0, dusk: 0xe8946a, night: 0x0a0c1c },
    },
  },
};

export const CITY_ORDER = ['rustport', 'lumen', 'palmcove', 'goldcrest'];
export const START_CITY = 'rustport';
