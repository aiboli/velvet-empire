import { BALANCE, DURATIONS, HOURLY_DEMAND, HOURLY_MEAN, TIERS } from '../config/game';
import { enText, msg, t, type Msg, type Params } from '../i18n';
import { CITIES, CITY_ORDER } from '../config/cities';
import { AD_PLATFORMS, PLATFORMS, type PlatformDef } from '../config/platforms';
import { VENUE_TYPES } from '../config/venues';
import { SCREENING } from '../config/screening';
import * as TXT from '../config/text';
import { fmtMoney, fmtTime, hashHue, round10 } from '../util/format';
import { clientRef } from './bookings';
import { effectiveClass, planBooking } from './schedule';
import { orderAnswered } from './orders';
import { tipOff } from './favors';
import type { Rng } from './rng';
import type { Game } from './game';
import type { ClientType, Inquiry, Tier } from './types';

export interface RateSource {
  platformId: string;
  perDay: number;
}

const TYPES: ClientType[] = ['real', 'troll', 'cop', 'danger'];

/** Every source of inquiries for a city, with its expected volume per day. */
export function inquirySources(game: Game, cityId: string): RateSource[] {
  const s = game.state;
  const cs = s.cities[cityId];
  if (!cs.unlocked || cs.layLow) return [];
  const open = s.venues.filter(
    (v) => v.cityId === cityId && v.closedUntil <= s.minute && s.companions.some((c) => c.venueId === v.id),
  );
  if (open.length === 0) return [];
  const mult = CITIES[cityId].demand * game.demandMult(cityId);
  const out: RateSource[] = [
    { platformId: 'organic', perDay: PLATFORMS.organic.perDay * (0.4 + cs.rep / 60) * mult },
  ];
  const walk = open.reduce((a, v) => a + VENUE_TYPES[v.typeId].walkInsPerDay, 0);
  if (walk > 0) out.push({ platformId: 'walkin', perDay: walk * (0.6 + cs.rep / 150) * mult });
  for (const p of AD_PLATFORMS) {
    if (!cs.ads[p.id] || cs.rep < p.minRep) continue;
    out.push({ platformId: p.id, perDay: p.perDay * (p.repScaling ? 0.5 + cs.rep / 100 : 1) * mult });
  }
  return out;
}

export function tickInquiries(game: Game) {
  const s = game.state;
  const hourWeight = HOURLY_DEMAND[game.hour] / HOURLY_MEAN;
  for (const cityId of CITY_ORDER) {
    if (!s.cities[cityId].unlocked) continue;
    const sources = inquirySources(game, cityId);
    if (sources.length === 0) continue;
    const perDay = sources.reduce((a, x) => a + x.perDay, 0);
    if (!game.rng.chance((perDay / 1440) * hourWeight)) continue;
    if (s.inquiries.filter((i) => i.cityId === cityId).length >= BALANCE.maxOpenInquiriesPerCity) continue;
    spawnInquiry(game, cityId, game.rng.weighted(sources, (x) => x.perDay).platformId);
  }
  for (const inq of s.inquiries.slice()) {
    if (inq.pendingUntil > 0) {
      if (s.minute >= inq.pendingUntil) resolvePending(game, inq);
    } else if (s.minute >= inq.expiresAt) {
      removeInquiry(game, inq.id);
      if (inq.story) orderAnswered(game, inq, 'expire');
      else s.night.missed++;
      game.changed();
    }
  }
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

function rollType(game: Game, cityId: string, plat: PlatformDef): ClientType {
  const def = CITIES[cityId];
  const heat = game.state.cities[cityId].heat;
  const pCop = Math.min(0.45, def.police * plat.copFactor * (1 + heat / 60) * game.modMult(cityId, 'police'));
  const pDanger = def.danger;
  const pTroll = plat.trollRate;
  const pReal = Math.max(0.15, 1 - pCop - pDanger - pTroll);
  const w: Record<ClientType, number> = { real: pReal, troll: pTroll, cop: pCop, danger: pDanger };
  return game.rng.weighted(TYPES, (t) => w[t]);
}

function rollTier(game: Game, cityId: string, plat: PlatformDef): Tier {
  const def = CITIES[cityId];
  const skew = plat.tierSkew + (game.state.cities[cityId].rep - 50) / 500;
  const w = [
    def.tierWeights[0] * Math.max(0.1, 1 - skew),
    def.tierWeights[1],
    def.tierWeights[2] * Math.max(0.1, 1 + skew * 2),
  ];
  return game.rng.weighted([0, 1, 2] as Tier[], (t) => w[t]);
}

function rollAccountAge(rng: Rng, t: ClientType): number {
  switch (t) {
    case 'real':
      return rng.chance(0.7) ? Math.round(rng.logRange(30, 1500)) : rng.int(1, 29);
    case 'troll':
      return rng.chance(0.6) ? rng.int(0, 10) : rng.int(11, 400);
    case 'cop':
      return rng.chance(0.75) ? rng.int(0, 14) : rng.int(30, 300);
    default:
      return rng.chance(0.5) ? rng.int(1, 60) : Math.round(rng.logRange(60, 1500));
  }
}

function rollReferences(rng: Rng, t: ClientType): number {
  switch (t) {
    case 'real':
      return rng.chance(0.45) ? rng.int(1, 5) : 0;
    case 'troll':
      return rng.chance(0.08) ? 1 : 0;
    case 'cop':
      return rng.chance(0.05) ? 1 : 0;
    default:
      return rng.chance(0.25) ? rng.int(1, 2) : 0;
  }
}

function rollBudget(rng: Rng, t: ClientType, tier: Tier, hours: number, priceMult: number): number {
  if (t === 'troll') {
    const r = rng.next();
    if (r < 0.45) return rng.int(2, 8) * 10; // insulting lowball
    if (r < 0.7) return rng.int(10, 60) * 1000; // absurd highball
  }
  const [lo, hi] = TIERS[tier].hourly;
  let rate = rng.range(lo, hi) * priceMult;
  if (t === 'cop') rate *= rng.range(1.0, 1.3); // stings tend to offer a little too much
  if (t === 'danger') rate *= rng.range(0.8, 1.1);
  const total = hours >= 8 ? rate * hours * 0.6 : rate * hours;
  return Math.max(50, round10(total));
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function makeHandle(rng: Rng, t: ClientType, cityName: string): string {
  if (rng.chance(0.25)) {
    // Generic handles any type might use.
    return rng.chance(0.5)
      ? `${cap(rng.pick(TXT.HANDLE_FIRST))}${rng.int(10, 99)}`
      : `${rng.pick(TXT.HANDLE_FIRST)}.${rng.pick(TXT.HANDLE_LAST).charAt(0)}`;
  }
  switch (t) {
    case 'real':
      return rng.pick([
        () => `${rng.pick(TXT.HANDLE_ADJ)}${rng.pick(TXT.HANDLE_NOUN)}${rng.int(2, 99)}`,
        () => `${rng.pick(TXT.HANDLE_FIRST)}.${rng.pick(TXT.HANDLE_LAST).charAt(0)}`,
        () => `${rng.pick(TXT.HANDLE_FIRST)}_${cityName.split(' ')[0].toLowerCase()}`,
        () => `Mr${cap(rng.pick(TXT.HANDLE_LAST))}`,
      ])();
    case 'troll':
      return rng.pick([
        () => `xX_${rng.pick(TXT.HANDLE_NOUN)}_Xx`,
        () => `${rng.pick(TXT.HANDLE_TROLL)}${rng.int(1, 999)}`,
        () => rng.pick(TXT.HANDLE_TROLL),
        () => `anon${rng.int(1000, 9999)}`,
      ])();
    case 'cop':
      return rng.pick([
        () => `${rng.pick(TXT.HANDLE_FIRST)}_${rng.pick(TXT.HANDLE_LAST)}${rng.int(1975, 1995)}`,
        () => `${cap(rng.pick(TXT.HANDLE_FIRST))}${cap(rng.pick(TXT.HANDLE_LAST))}`,
        () => `user${rng.int(100000, 999999)}`,
      ])();
    default:
      return rng.pick([
        () => `${rng.pick(TXT.HANDLE_AGGRO)}${rng.int(1, 99)}`,
        () => `${rng.pick(TXT.HANDLE_AGGRO)}_${cap(rng.pick(TXT.HANDLE_FIRST))}`,
        () => rng.pick(TXT.HANDLE_AGGRO),
      ])();
  }
}

export function durText(h: number): Msg {
  // Long bookings can start during the day, so describe their length literally.
  if (h === 1) return msg('an hour');
  if (h === 2) return msg('two hours');
  if (h === 3) return msg('three hours');
  return msg('{n} hours', { n: h });
}

/** The English text of a template filled with its params (kept for older saves and for logs). */
export const fill = (tpl: string, vars: Params) => enText(msg(tpl, vars));

const OWN_POOL: Record<ClientType, string[]> = {
  real: TXT.MSG_REAL,
  troll: TXT.MSG_TROLL,
  cop: TXT.MSG_COP,
  danger: TXT.MSG_DANGER,
};

function makeMessage(rng: Rng, t: ClientType, plat: PlatformDef): string {
  let pool: string[];
  if (!plat.hasAccounts) {
    pool = rng.chance(0.8) ? TXT.MSG_WALKIN[t] : TXT.MSG_WALKIN_NEUTRAL;
  } else {
    const mix = SCREENING.messageMix[t];
    const r = rng.next();
    pool = r < mix.own ? OWN_POOL[t] : r < mix.own + mix.awkward ? TXT.MSG_AWKWARD : TXT.MSG_NEUTRAL;
  }
  return rng.pick(pool);
}

/**
 * A new inquiry. `ref` makes it a referral (a favor): a genuine client of that tier with a solid,
 * verified account, writing `msgT` (English source; client-message placeholders).
 */
export function spawnInquiry(game: Game, cityId: string, platformId: string, ref?: { tier: Tier; msgT: string }): Inquiry {
  const s = game.state;
  const rng = game.rng;
  const def = CITIES[cityId];
  const cs = s.cities[cityId];
  const plat = PLATFORMS[platformId];
  const m = s.minute;
  const requestedStart = Math.ceil((m + rng.int(BALANCE.leadTime[0], BALANCE.leadTime[1])) / 30) * 30;
  const expiresAt = Math.min(
    m + rng.int(BALANCE.inquiryLifetime[0], BALANCE.inquiryLifetime[1]),
    requestedStart - 10,
  );

  const regular =
    !ref && plat.hasAccounts && cs.regulars.length > 0 && rng.chance(Math.min(0.35, cs.regulars.length * 0.04))
      ? rng.pick(cs.regulars)
      : null;

  let trueType: ClientType;
  let tier: Tier;
  let handle: string;
  let accountAgeDays = -1;
  let verifiedBadge = false;
  let references = 0;
  if (regular) {
    trueType = 'real';
    tier = regular.tier;
    handle = regular.handle;
    accountAgeDays = rng.int(200, 2000);
    verifiedBadge = rng.chance(0.7);
    references = regular.visits;
  } else if (ref) {
    trueType = 'real';
    tier = ref.tier;
    handle = makeHandle(rng, trueType, def.name);
    accountAgeDays = rng.int(400, 2500);
    verifiedBadge = true;
    references = rng.int(3, 8);
  } else {
    trueType = rollType(game, cityId, plat);
    tier = rollTier(game, cityId, plat);
    if (plat.hasAccounts) {
      handle = makeHandle(rng, trueType, def.name);
      accountAgeDays = rollAccountAge(rng, trueType);
      verifiedBadge = rng.chance(plat.verifyRate * SCREENING.verifiedBadgeMult[trueType]);
      references = rollReferences(rng, trueType);
    } else {
      handle = rng.pick(TXT.WALKIN_LOOKS);
    }
  }

  let durationH = rng.weighted(DURATIONS, (d) => d[1])[0];
  if (durationH >= 8 && tier === 0) durationH = 2;
  const budget = rollBudget(rng, trueType, tier, durationH, def.priceMult * game.modMult(cityId, 'price'));
  // Kept as a template + params so the message shows in the player's language (names stay as they are).
  const vars: Params = {
    time: fmtTime(requestedStart),
    dur: durText(durationH),
    budget: fmtMoney(budget),
    platform: msg(plat.name),
    city: msg(def.name),
  };
  const msgT = ref ? ref.msgT : regular ? rng.pick(TXT.MSG_REGULAR) : makeMessage(rng, trueType, plat);
  const message = fill(msgT, vars);

  const inq: Inquiry = {
    id: game.nextId(),
    cityId,
    platformId,
    createdAt: m,
    expiresAt,
    handle,
    accountAgeDays,
    verifiedBadge,
    references,
    regular: !!regular,
    message,
    msgT,
    msgV: vars,
    requestedStart,
    durationH,
    budget,
    tier,
    trueType,
    hint: null,
    hintBy: '',
    hintSkill: 0,
    verify: 'none',
    verifyNote: '',
    deposit: 'none',
    depositNote: '',
    pendingAction: '',
    pendingUntil: 0,
    seen: false,
    hue: hashHue(handle),
  };
  computeHint(game, inq);
  if (cs.autoScreen && inq.hint) {
    inq.pendingAction = 'auto';
    inq.pendingUntil = m + BALANCE.autoScreenMinutes;
  }
  s.inquiries.push(inq);
  s.stats.inquiries++;
  game.emit({ type: 'inquiry', cityId });
  game.changed();
  return inq;
}

// ---------------------------------------------------------------------------
// Screening
// ---------------------------------------------------------------------------

/**
 * The best receptionist in the city gives a read on the client. They can be wrong. A police
 * tip-off (a favor) overrules them for undercover officers — that read is never wrong.
 */
export function computeHint(game: Game, inq: Inquiry) {
  // Story orders are for you to judge (config/orders.ts).
  if (inq.story) return;
  const r = game.bestStaff(inq.cityId, 'receptionist');
  if (!r) {
    inq.hint = null;
    inq.hintBy = '';
    inq.hintSkill = 0;
  } else {
    const accuracy = SCREENING.hintAccuracyBase + r.skill * SCREENING.hintAccuracyPerSkill;
    if (inq.regular || game.rng.chance(accuracy)) inq.hint = inq.trueType;
    else
      inq.hint = game.rng.weighted(
        TYPES.filter((t) => t !== inq.trueType),
        (t) => SCREENING.hintConfusion[t],
      );
    inq.hintBy = r.name;
    inq.hintSkill = r.skill;
  }
  tipOff(game, inq);
}

/** Genuine clients someone sends your way (a favor): they get in touch at once. */
export function spawnReferrals(game: Game, cityId: string, count: number, tier: Tier, msgT: string) {
  if (!game.state.cities[cityId]?.unlocked) return;
  for (let i = 0; i < count; i++) spawnInquiry(game, cityId, 'organic', { tier, msgT });
}

export function refreshHints(game: Game, cityId: string) {
  for (const inq of game.state.inquiries) if (inq.cityId === cityId && !inq.hint) computeHint(game, inq);
}

export function canCheck(game: Game, inq: Inquiry, minutes: number): boolean {
  return !inq.story && inq.pendingUntil === 0 && game.state.minute + minutes <= inq.requestedStart - 10;
}

export function startCheck(game: Game, inq: Inquiry, action: 'verify' | 'deposit'): string | undefined {
  const minutes = action === 'verify' ? BALANCE.verifyMinutes : BALANCE.depositMinutes;
  if (action === 'verify' && inq.verify !== 'none') return t('Already checked.');
  if (action === 'deposit' && inq.deposit !== 'none') return t('Deposit already requested.');
  if (!canCheck(game, inq, minutes)) return t('Not enough time before the booking.');
  inq.pendingAction = action;
  inq.pendingUntil = game.state.minute + minutes;
  (inq.asked ??= []).push({ kind: action, at: game.state.minute });
  game.changed();
  return undefined;
}

function resolvePending(game: Game, inq: Inquiry) {
  const action = inq.pendingAction;
  inq.pendingAction = '';
  inq.pendingUntil = 0;
  if (action === 'auto') {
    autoDecide(game, inq);
    return;
  }
  const rng = game.rng;
  const t = inq.trueType;
  if (action === 'verify') {
    const odds = SCREENING.verify[t];
    const r = rng.next();
    if (r < odds.withdraw) return withdraw(game, inq, rng.pick(TXT.NOTES.verifyWithdraw[t]));
    if (r < odds.withdraw + odds.pass) {
      inq.verify = 'passed';
      inq.verifyNote = rng.pick(TXT.NOTES.verifyPass);
    } else {
      inq.verify = 'failed';
      inq.verifyNote = rng.pick(TXT.NOTES.verifyFail[t]);
    }
  } else if (action === 'deposit') {
    const odds = SCREENING.deposit[t];
    const r = rng.next();
    if (r < odds.withdraw) return withdraw(game, inq, rng.pick(TXT.NOTES.depositWithdraw[t]));
    if (r < odds.withdraw + odds.pay) {
      inq.deposit = 'paid';
      inq.depositNote = rng.pick(TXT.NOTES.depositPaid);
    } else {
      inq.deposit = 'refused';
      inq.depositNote = rng.pick(TXT.NOTES.depositRefused[t]);
    }
  }
  inq.seen = false;
  // Give the player time to act on the result.
  inq.expiresAt = Math.min(Math.max(inq.expiresAt, game.state.minute + BALANCE.replyGraceMinutes), inq.requestedStart - 10);
  if (inq.expiresAt <= game.state.minute) removeInquiry(game, inq.id);
  game.changed();
}

function withdraw(game: Game, inq: Inquiry, note: string) {
  // `note` is a lowercase verb phrase from config/text.ts, translated when shown.
  game.log('info', msg('{client} {note}', { client: clientRef(inq), note: msg(note) }), inq.cityId);
  removeInquiry(game, inq.id);
  game.changed();
}

function autoDecide(game: Game, inq: Inquiry) {
  if (inq.hint === 'real') {
    const cid = autoAssignCompanion(game, inq);
    if (cid !== null) {
      const error = game.acceptInquiry(inq.id, cid, true);
      if (!error) return;
    }
    game.log('info', msg('Receptionist turned away {client} — nobody free at {time}.', { client: clientRef(inq), time: fmtTime(inq.requestedStart) }), inq.cityId);
  } else if (inq.hint) {
    game.log('info', msg('Receptionist declined {client} ({read}).', { client: clientRef(inq), read: msg(TXT.HINT_SHORT[inq.hint]) }), inq.cityId);
  }
  removeInquiry(game, inq.id);
  game.changed();
}

/**
 * Picks the best available companion for an inquiry, or null if nobody can take it. Each
 * candidate is scored at the venue the booking would really use (their own, or a driver's ride).
 * Never for a story order: whether she goes is your decision.
 */
export function autoAssignCompanion(game: Game, inq: Inquiry): number | null {
  if (inq.story) return null;
  const end = inq.requestedStart + inq.durationH * 60;
  let bestId: number | null = null;
  let bestScore = -Infinity;
  for (const c of game.state.companions) {
    if (c.cityId !== inq.cityId) continue;
    const planned = planBooking(game, c, inq.requestedStart, end, inq.tier);
    if (!planned.ok) continue;
    const v = planned.plan.venue;
    const vt = VENUE_TYPES[v.typeId];
    let score = c.charm + c.skill + v.decor * 8 + vt.class * 10 + c.energy * 0.3;
    if (effectiveClass(v) < inq.tier) score -= 25;
    if (c.energy < BALANCE.exhaustedEnergy) score -= 60;
    // A ride costs fuel and ties up a driver: prefer someone who can stay put.
    if (planned.plan.ride) score -= 8;
    if (score > bestScore) {
      bestScore = score;
      bestId = c.id;
    }
  }
  return bestId;
}

export function removeInquiry(game: Game, id: number) {
  game.state.inquiries = game.state.inquiries.filter((i) => i.id !== id);
}
