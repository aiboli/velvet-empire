/**
 * The shops on Rustport's ground floors: their sign, colours, what's behind the window, and their
 * hours (which decide when the window and the neon are lit). Street neon uses only the street
 * colours below: the four venue colours (config/venues.ts `neon`) are kept for the player's own
 * venues, so they stand out.
 *
 * Signs are in-world proper names, like brand names, so they are not translated.
 */

/** Street neon colours (never the venue colours). */
export const NEON = { red: 0xff2a2a, orange: 0xff9a3c, cyan: 0x29e6ff, green: 0x3dff8a, teal: 0x46c3b6 } as const;

/** What's behind a shop window (a cell of the shop-interior atlas, render/noir/textures.ts). */
export const INTERIOR = { grocery: 0, diner: 1, bar: 2, laundry: 3, pawn: 4, barber: 5, bright: 6, dim: 7 } as const;

export interface ShopDef {
  id: string;
  /** Painted or back-lit name board over the window. */
  sign: string;
  /** Board colours: background, letters. */
  board: [string, string];
  /** Neon in the window (or on a blade sign), if any. */
  neon: { text: string; color: number } | null;
  interior: number;
  /** Awning colour, or null for none. */
  awning: number | null;
  /** Opening hours (0..24; `close` past midnight is written as the small hour, e.g. 2). */
  open: number;
  close: number;
  /** Where it's more common (district ids → weight multiplier). */
  where?: Record<string, number>;
}

export const SHOPS: ShopDef[] = [
  { id: 'deli', sign: 'DELI · GROCERY', board: ['#1f3d2c', '#efe2c0'], neon: { text: 'COLD BEER', color: NEON.red }, interior: INTERIOR.grocery, awning: 0x2b4a36, open: 7, close: 23, where: { market: 2, eastend: 1.5 } },
  { id: 'diner', sign: 'DINER', board: ['#7a1f22', '#f4e7cf'], neon: { text: 'OPEN 24 HRS', color: NEON.teal }, interior: INTERIOR.diner, awning: 0x6a2224, open: 0, close: 23.99, where: { market: 1.5, docks: 1.5 } },
  { id: 'bar', sign: 'BAR & GRILL', board: ['#1a1a20', '#e8c27a'], neon: { text: 'COCKTAILS', color: NEON.cyan }, interior: INTERIOR.bar, awning: null, open: 16, close: 2, where: { cannery: 2, docks: 2, ferry: 1.5 } },
  { id: 'tavern', sign: 'HARBOR TAVERN', board: ['#2a2018', '#e0b468'], neon: { text: 'BEER', color: NEON.orange }, interior: INTERIOR.bar, awning: 0x3a2a1e, open: 15, close: 2, where: { docks: 2.5, cannery: 1.5, ferry: 2 } },
  { id: 'liquor', sign: 'LIQUORS', board: ['#232838', '#f0d070'], neon: { text: 'LIQUOR', color: NEON.orange }, interior: INTERIOR.bright, awning: null, open: 10, close: 23 },
  { id: 'pawn', sign: 'PAWN · LOANS', board: ['#3a3220', '#f2d27a'], neon: { text: 'LOANS', color: NEON.green }, interior: INTERIOR.pawn, awning: null, open: 9, close: 20, where: { cannery: 2, docks: 1.5 } },
  { id: 'laundry', sign: 'LAUNDROMAT', board: ['#1d3a44', '#e8f0f0'], neon: { text: 'COIN-OP', color: NEON.teal }, interior: INTERIOR.laundry, awning: null, open: 7, close: 22 },
  { id: 'barber', sign: 'BARBER', board: ['#e8e0cc', '#7a1f22'], neon: null, interior: INTERIOR.barber, awning: 0x2a3550, open: 9, close: 19 },
  { id: 'pharmacy', sign: 'PHARMACY', board: ['#1e2c24', '#e8f0e0'], neon: { text: 'DRUGS', color: NEON.green }, interior: INTERIOR.bright, awning: null, open: 8, close: 22, where: { oldtown: 2, northgate: 2 } },
  { id: 'pizza', sign: 'PIZZA', board: ['#2b4a36', '#f4e7cf'], neon: { text: 'PIZZA', color: NEON.red }, interior: INTERIOR.diner, awning: 0x6a2224, open: 11, close: 1 },
  { id: 'chopsuey', sign: 'CHOP SUEY', board: ['#5a1414', '#f2c94a'], neon: { text: 'CHOP SUEY', color: NEON.red }, interior: INTERIOR.diner, awning: null, open: 11, close: 0.5, where: { market: 2 } },
  { id: 'billiards', sign: 'BILLIARDS', board: ['#14241c', '#cfe8d0'], neon: { text: 'POOL', color: NEON.cyan }, interior: INTERIOR.dim, awning: null, open: 14, close: 3, where: { cannery: 1.5, market: 1.2 } },
  { id: 'cigars', sign: 'CIGARS', board: ['#3a2418', '#e8c27a'], neon: null, interior: INTERIOR.pawn, awning: 0x3a2a1e, open: 9, close: 20, where: { oldtown: 1.5 } },
  { id: 'tattoo', sign: 'TATTOO', board: ['#141418', '#e85040'], neon: { text: 'TATTOO', color: NEON.orange }, interior: INTERIOR.dim, awning: null, open: 12, close: 0, where: { docks: 2, cannery: 1.5 } },
  { id: 'checks', sign: 'CHECKS CASHED', board: ['#f0e8d0', '#1f3d2c'], neon: { text: '$ CASH $', color: NEON.green }, interior: INTERIOR.bright, awning: null, open: 9, close: 21, where: { cannery: 1.5, eastend: 1.5 } },
  { id: 'fish', sign: 'FISH MARKET', board: ['#1d3a44', '#f0f0e8'], neon: null, interior: INTERIOR.grocery, awning: 0x2a3a48, open: 4, close: 13, where: { ferry: 4, docks: 2 } },
  { id: 'hardware', sign: 'HARDWARE', board: ['#3a3a40', '#f0c040'], neon: null, interior: INTERIOR.pawn, awning: 0x4a3a20, open: 8, close: 18, where: { mill: 2, eastend: 1.5 } },
  { id: 'cafe', sign: 'COFFEE SHOP', board: ['#2a1e18', '#f0dcb4'], neon: { text: 'COFFEE', color: NEON.orange }, interior: INTERIOR.diner, awning: 0x5a3a2a, open: 6, close: 22, where: { oldtown: 1.5, northgate: 1.5 } },
  { id: 'hotel', sign: 'HOTEL', board: ['#20202a', '#f0e0b0'], neon: { text: 'VACANCY', color: NEON.red }, interior: INTERIOR.dim, awning: 0x3a2a2a, open: 0, close: 23.99, where: { market: 1.5, docks: 1.2 } },
];

/** Hours a shop's neon is lit: from dusk (or opening, if later) to closing. Null if it's shut by dusk. */
export function neonHours(s: ShopDef, seed: number): [number, number] | null {
  const dusk = 18.2 + seed * 0.5;
  const allDay = s.close - s.open >= 23.9;
  const close = allDay ? 6 + seed * 0.4 : s.close;
  // Open at dusk?
  const len = (close - s.open + 24) % 24;
  const t = (dusk - s.open + 24) % 24;
  if (allDay || t < len) return [dusk, close];
  // Opens later in the evening.
  if (s.open > 18 && s.open < 24) return [s.open, close];
  return null;
}

/** Neon blade signs hung off a corner (vertical text). */
export const BLADES = [
  { text: 'HOTEL', color: NEON.red },
  { text: 'ROOMS', color: NEON.teal },
  { text: 'BAR', color: NEON.cyan },
  { text: 'EAT', color: NEON.orange },
  { text: 'POOL', color: NEON.green },
  { text: 'DANCING', color: NEON.red },
];

/** Painted company names on warehouses and lofts (never lit). */
export const PAINTED = ['RUSTPORT CANNING CO.', 'MILLER & SONS', 'COAST LINE FREIGHT', 'BAYSIDE COLD STORAGE', 'O’HARA TEXTILES', 'ANCHOR ROPE WORKS', 'UNION ICE CO.', 'PIER 9 SALVAGE'];
