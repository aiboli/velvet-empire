export type WaterKind = 'none' | 'harbor' | 'beach';
export type TreeKind = 'round' | 'palm' | 'cypress' | 'plane' | 'bare';
export type CityExtra = 'cranes' | 'neon' | 'umbrellas' | 'park';
/** Building archetypes of the city-pop kit (src/render/kit/buildings.ts). */
export type BuildingStyle = 'slab' | 'streamline' | 'tower' | 'walkup' | 'villa' | 'warehouse';

/** One moment of the sky: zenith, horizon (also the fog) and the clouds. */
export interface SkyTone {
  top: number;
  horizon: number;
  cloud: number;
}

/**
 * Visual theme used by the procedural city builder. The look is 1980s "city pop": white and
 * pastel modernist buildings, blue glass with pink cloud reflections, palms, deep blue skies.
 */
export interface CityTheme {
  seed: number;
  /**
   * Which building kit draws the city: 'pop' (render/kit, the 1980s city-pop look) or 'noir'
   * (render/noir: brick, iron, sodium light and neon at night). Default 'pop'.
   */
  kit?: 'pop' | 'noir';
  ground: number;
  road: number;
  /** Lane markings and crossings. */
  roadLine: number;
  sidewalk: number;
  park: number;
  /** Facade colours (repeat one to make it more common). */
  walls: number[];
  /** Awnings, stripes and sign towers. */
  trims: number[];
  /** Roof tiles for pitched roofs. */
  roofs: number[];
  /** Neon colours. */
  accents: number[];
  /** How often each building archetype appears (relative weights). */
  styles: Partial<Record<BuildingStyle, number>>;
  heights: [number, number];
  tallChance: number;
  tallHeights: [number, number];
  /** Share of villas with a tiled hip roof instead of a flat one. */
  pitched: number;
  trees: TreeKind[];
  treeDensity: number;
  /** Leaf greens: [shade, light]. */
  foliage: [number, number];
  water: WaterKind;
  extras: CityExtra[];
  lamp: number;
  sky: { day: SkyTone; dusk: SkyTone; night: SkyTone };
  /** Stone walls (sea walls, river walls, bridges). Default pale stone. */
  stone?: number;
  /** Quay paving. */
  quay?: number;
  /** Railway ballast. */
  gravel?: number;
  /** Railings along the river and on bridges. */
  railing?: number;
  /** Shipping containers on the quays. */
  containers?: number[];
  /** Harbour cranes. */
  crane?: number;
  /** The sea and the river. */
  waterColor?: number;
  /** The gravel pad of an empty venue lot. */
  lotPad?: number;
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
      // Noir: soot-dark brick, wet asphalt, sodium lamps and neon (render/noir).
      kit: 'noir',
      ground: 0x3a3d36,
      road: 0x2a2c35,
      roadLine: 0xa8a289,
      sidewalk: 0x5c5c66,
      park: 0x34463a,
      walls: [0x7a3b2e, 0x5e3a2c, 0x8a7a5a, 0x5a3d30],
      trims: [0x8f8a80, 0x3a4a44, 0x5a3a30, 0x2e3540],
      roofs: [0x24242c],
      accents: [0xff2a2a, 0xff9a3c, 0x29e6ff, 0x3dff8a, 0x46c3b6],
      styles: { warehouse: 3, walkup: 4, slab: 2, streamline: 1 },
      heights: [3, 11],
      tallChance: 0.04,
      tallHeights: [14, 18],
      pitched: 0,
      trees: ['plane', 'plane', 'bare'],
      treeDensity: 0.3,
      foliage: [0x2c3727, 0x43503a],
      water: 'harbor',
      extras: ['cranes'],
      lamp: 0xffa040,
      sky: {
        day: { top: 0x5f7fa8, horizon: 0xb4bac2, cloud: 0xe2e2e4 },
        dusk: { top: 0x2b2f6a, horizon: 0xd8755a, cloud: 0xd99a8a },
        night: { top: 0x0b0e26, horizon: 0x2a2450, cloud: 0x2e2a48 },
      },
      stone: 0x55524e,
      quay: 0x4a4a50,
      gravel: 0x4a4540,
      railing: 0x1c1c22,
      containers: [0x7a3a2a, 0x2f4a3a, 0x2a3550, 0x5a5e66, 0x8a6a2a, 0x4a2a2a],
      crane: 0x8a3a2a,
      waterColor: 0x1d2b3d,
      lotPad: 0x3e3d42,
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
      ground: 0xcfd2e4,
      road: 0x5f667f,
      roadLine: 0xf4f4f8,
      sidewalk: 0xdcd8e8,
      park: 0x6fbf7a,
      walls: [0xf7f4ef, 0xffffff, 0xe9e6f5, 0xd7e3f7, 0xf3d5e3],
      trims: [0xff4fa3, 0x2f6fde, 0x7a5cff, 0x18a999],
      roofs: [0x4a5a6a],
      accents: [0xff2fd0, 0x29e6ff, 0x8a5cff, 0xffe600],
      styles: { tower: 5, slab: 3, streamline: 1, walkup: 1 },
      heights: [6, 18],
      tallChance: 0.22,
      tallHeights: [24, 38],
      pitched: 0,
      trees: ['palm', 'round'],
      treeDensity: 0.15,
      foliage: [0x2e7a55, 0x46a06a],
      water: 'none',
      extras: ['neon'],
      lamp: 0x9fe8ff,
      sky: {
        day: { top: 0x2a55c8, horizon: 0xb9c6ff, cloud: 0xffffff },
        dusk: { top: 0x3a2f9e, horizon: 0xff7ac0, cloud: 0xffb3e0 },
        night: { top: 0x0a0628, horizon: 0x4a1f6e, cloud: 0x5a2f80 },
      },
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
      ground: 0xf1dfc4,
      road: 0x737b93,
      roadLine: 0xffffff,
      sidewalk: 0xf6dcd6,
      park: 0x86c96f,
      walls: [0xffffff, 0xfdf7f2, 0xffffff, 0xf7c6d0, 0xbfe8d8, 0xffe3b8, 0xbcd8f5, 0xfff1b8],
      trims: [0x2f6fde, 0xff6f91, 0x18a999, 0xffb347],
      roofs: [0xe07a5f, 0xf2a07a],
      accents: [0xff6f91, 0x00c2a8, 0xffc75f],
      styles: { slab: 4, streamline: 3, walkup: 3, villa: 1 },
      heights: [3, 9],
      tallChance: 0.12,
      tallHeights: [12, 18],
      pitched: 0.15,
      trees: ['palm'],
      treeDensity: 0.32,
      foliage: [0x2f7a3e, 0x4c9a4f],
      water: 'beach',
      extras: ['umbrellas'],
      lamp: 0xffe0a0,
      sky: {
        day: { top: 0x2563d9, horizon: 0xaad6ff, cloud: 0xffffff },
        dusk: { top: 0x3f4fc9, horizon: 0xff9fb8, cloud: 0xffd0dc },
        night: { top: 0x0c1240, horizon: 0x3b2a6e, cloud: 0x4a3a7a },
      },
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
      ground: 0x8cbf6a,
      road: 0x727a8c,
      roadLine: 0xf6f2e8,
      sidewalk: 0xf1e8da,
      park: 0x7fc06a,
      walls: [0xffffff, 0xf8f3ea, 0xf3ead8, 0xe8eef2, 0xf6e6d8],
      trims: [0x2f6fde, 0x1b5e4f, 0xc9a24a],
      roofs: [0xc8643f, 0xb5573a, 0x4a5a6a],
      accents: [0xffc94a, 0xffffff],
      styles: { villa: 5, slab: 2, streamline: 2, walkup: 1 },
      heights: [4, 12],
      tallChance: 0.06,
      tallHeights: [15, 20],
      pitched: 0.5,
      trees: ['round', 'cypress', 'palm'],
      treeDensity: 0.42,
      foliage: [0x2f6b35, 0x4f8f45],
      water: 'none',
      extras: ['park'],
      lamp: 0xffd27a,
      sky: {
        day: { top: 0x2f6ee0, horizon: 0xcfe6ff, cloud: 0xffffff },
        dusk: { top: 0x4a63c8, horizon: 0xffc39a, cloud: 0xffe0c8 },
        night: { top: 0x0a0e2a, horizon: 0x2c3460, cloud: 0x384070 },
      },
    },
  },
};

export const CITY_ORDER = ['rustport', 'lumen', 'palmcove', 'goldcrest'];
export const START_CITY = 'rustport';
