/**
 * Where inquiries come from. Purchasable platforms are the in-game ad networks;
 * "organic" and "walkin" are free sources driven by reputation and venues.
 */
export interface PlatformDef {
  id: string;
  name: string;
  kind: string;
  desc: string;
  color: string;
  purchasable: boolean;
  /** Daily cost (× city rent multiplier). */
  costPerDay: number;
  /** Inquiries per day at 1x city demand. */
  perDay: number;
  /** Share of inquiries that are trolls/time-wasters. */
  trollRate: number;
  /** Multiplies the city's undercover-police share. */
  copFactor: number;
  /** Chance a genuine client shows a "verified" badge. */
  verifyRate: number;
  /** Shifts clients towards richer (+) or poorer (-) tiers. */
  tierSkew: number;
  heatPerDay: number;
  /** Platform refuses your listing below this reputation. */
  minRep: number;
  /** Volume scales with your reputation in the city. */
  repScaling: boolean;
  /** Inquiries come with an online account (age, badge, references). */
  hasAccounts: boolean;
}

export const PLATFORMS: Record<string, PlatformDef> = {
  organic: {
    id: 'organic',
    name: 'Word of mouth',
    kind: 'Referrals',
    desc: 'Free. Grows with your reputation in the city.',
    color: '#c9b6ff',
    purchasable: false,
    costPerDay: 0,
    perDay: 4,
    trollRate: 0.06,
    copFactor: 0.7,
    verifyRate: 0.25,
    tierSkew: 0.05,
    heatPerDay: 0,
    minRep: 0,
    repScaling: false,
    hasAccounts: true,
  },
  walkin: {
    id: 'walkin',
    name: 'Walk-in',
    kind: 'At the door',
    desc: 'People who walk in off the street. Comes from venues with street presence.',
    color: '#9aa0a6',
    purchasable: false,
    costPerDay: 0,
    perDay: 0,
    trollRate: 0.12,
    copFactor: 1.2,
    verifyRate: 0,
    tierSkew: 0,
    heatPerDay: 0,
    minRep: 0,
    repScaling: false,
    hasAccounts: false,
  },
  nightpages: {
    id: 'nightpages',
    name: 'NightPages',
    kind: 'Classifieds board',
    desc: 'Cheap and busy. Full of time-wasters — and the vice squad reads it too.',
    color: '#ffd84d',
    purchasable: true,
    costPerDay: 60,
    perDay: 8,
    trollRate: 0.3,
    copFactor: 1.6,
    verifyRate: 0.05,
    tierSkew: -0.15,
    heatPerDay: 1.5,
    minRep: 0,
    repScaling: false,
    hasAccounts: true,
  },
  flirtr: {
    id: 'flirtr',
    name: 'Flirtr',
    kind: 'Social app',
    desc: 'Huge audience, lots of noise. Works better the more people talk about you.',
    color: '#ff5fa2',
    purchasable: true,
    costPerDay: 140,
    perDay: 7,
    trollRate: 0.38,
    copFactor: 1.0,
    verifyRate: 0.35,
    tierSkew: 0,
    heatPerDay: 1.0,
    minRep: 15,
    repScaling: true,
    hasAccounts: true,
  },
  velvet: {
    id: 'velvet',
    name: 'Velvet Rope',
    kind: 'Verified members directory',
    desc: 'Invite-only. Few inquiries, but wealthy and mostly vetted.',
    color: '#c79bff',
    purchasable: true,
    costPerDay: 420,
    perDay: 4,
    trollRate: 0.03,
    copFactor: 0.45,
    verifyRate: 0.9,
    tierSkew: 0.3,
    heatPerDay: 0.3,
    minRep: 40,
    repScaling: false,
    hasAccounts: true,
  },
};

export const AD_PLATFORMS = Object.values(PLATFORMS).filter((p) => p.purchasable);
