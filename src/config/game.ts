/**
 * Global tuning knobs. Almost every gameplay number lives either here or in the
 * other files in /src/config, so rules can be changed without touching systems code.
 */

export const GAME_TITLE = 'Velvet Empire';
export const SAVE_KEY = 'velvet-empire.save';
export const SAVE_VERSION = 1;

export const BALANCE = {
  // ---- time ----
  /** Game minutes that pass per real second at 1x speed (a day = 432s at 1x). */
  minutesPerSecond: 10 / 3,
  speeds: [0, 1, 2, 4, 8],
  /** New games start on Day 1 at 15:00. */
  startMinute: 15 * 60,

  // ---- economy ----
  startCash: 8000,
  /** Consecutive midnights with negative cash before the game is lost. */
  bankruptcyDays: 3,
  lawyerPerDay: 250,
  bonusCost: 500,
  bonusMorale: 15,
  poolRefreshCost: 200,
  poolRefreshDays: 3,
  cleanCostPerRoom: 120,
  /** Decor upgrade cost for level 1/2/3, as a fraction of the venue's setup cost. */
  decorCostFactors: [0.3, 0.5, 0.8],
  maxDecor: 3,

  // ---- inquiries ----
  maxOpenInquiriesPerCity: 10,
  /** Game minutes an unanswered inquiry stays open (3–6h ≈ 54–108 real seconds at 1×). */
  inquiryLifetime: [180, 360],
  /** Minutes between an inquiry arriving and the requested start time. */
  leadTime: [150, 480],
  /** After an ID check or deposit reply, the client waits at least this long for your decision. */
  replyGraceMinutes: 45,
  verifyMinutes: 30,
  depositMinutes: 20,
  depositShare: 0.25,
  /** How long the receptionist takes to decide when auto-screening is on. */
  autoScreenMinutes: 10,

  // ---- heat & reputation ----
  heatDecayPerDay: 4,
  layLowHeatDecayPerDay: 12,
  /** Above this heat, the police may raid a venue at 21:00 even without a sting. */
  raidHeatThreshold: 70,
  bustHeat: 18,
  bustRep: 5,
  bustCloseDays: 3,
  bustDetainDays: 2,
  lawyerFineMult: 0.5,
  lawyerDaysOff: 2,

  // ---- companions ----
  energyCostPerHour: 12,
  energyRegenPerHour: 6,
  exhaustedEnergy: 25,
  cutStep: 0.05,
  minCut: 0.3,
  maxCut: 0.8,
  /** Below this morale, companions may quit each morning. */
  quitMorale: 25,

  // ---- venues ----
  conditionLossPerBooking: 2.5,
} as const;

/** Relative inquiry volume per hour of the day (normalised to an average of 1 at runtime). */
export const HOURLY_DEMAND = [
  1.6, 1.3, 0.9, 0.5, 0.25, 0.15, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.7, 0.8, 0.9, 1.0, 1.2, 1.4, 1.7,
  1.9, 2.0, 2.0, 1.9,
];
export const HOURLY_MEAN = HOURLY_DEMAND.reduce((a, b) => a + b, 0) / HOURLY_DEMAND.length;

/** Day 1 is a Friday so the first weekend comes quickly. */
export const WEEKDAYS = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];
export const WEEKEND = new Set(['Fri', 'Sat']);

/** Client wealth tiers. Hourly rates are multiplied by the city's price multiplier. */
export const TIERS = [
  { name: 'Budget', hourly: [180, 280] },
  { name: 'Mid-range', hourly: [350, 550] },
  { name: 'High-roller', hourly: [700, 1300] },
] as const;

/** Requested booking lengths in hours, with weights. 8h = overnight (discounted). */
export const DURATIONS: ReadonlyArray<readonly [number, number]> = [
  [1, 0.55],
  [2, 0.3],
  [3, 0.1],
  [8, 0.05],
];
