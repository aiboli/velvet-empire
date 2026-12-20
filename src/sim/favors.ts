import { BALANCE } from '../config/game';
import { CITIES, CITY_ORDER, START_CITY } from '../config/cities';
import { CHARACTERS } from '../config/plot';
import { FAVORS, FAVOR_BY_ID, FAVOR_RULES, favorMailKey, type Favor } from '../config/favors';
import type { Tie } from '../config/relationships';
import type { StoryEffect } from '../config/story';
import { msg, t, type Text } from '../i18n';
import { fmtMoney } from '../util/format';
import { deliverStory } from './mail';
import { addTrust, applyEffects, evalCond, journal } from './plot';
import { think } from './thoughts';
import { isMet, knownTies } from './relations';
import { endScenesAt } from './scenes';
import type { ActionResult, Game } from './game';
import type { FavorState, Inquiry, ModifierKind, PerkKind, Venue } from './types';

/**
 * Favors (content in config/favors.ts): asking the people on your Relationships map for help,
 * what it costs, the help that lasts a few days (perks), and what you owe until it's called in.
 */

type Debt = FavorState['debts'][number];

/** Whether you can ask for a favor right now, and if not, why. */
export type FavorStatus =
  | { state: 'ready' }
  /** They don't trust you enough yet. */
  | { state: 'locked'; need: number; trust: number }
  /** You owe them already. */
  | { state: 'owe' }
  /** Asked recently: again from `until`. */
  | { state: 'wait'; until: number }
  /** It wouldn't do anything right now, or you can't pay (translated). */
  | { state: 'blocked'; reason: string };

const CHARACTER_BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]));

/** A character's name (never translated). */
export const nameOf = (id: string) => CHARACTER_BY_ID.get(id)?.name ?? id;

const fs = (game: Game) => game.state.favors;

/** Creates the favor state on a save from before favors existed. */
export function ensureFavors(game: Game) {
  game.state.favors ??= { asked: {}, perks: [], debts: [], raids: [] };
}

/** An effect's city: 'here' is the city you're in (if you operate there), nothing is Rustport. */
export function effectCity(game: Game, city?: string): string {
  if (city === 'here') {
    const here = game.state.currentCityId;
    return game.state.cities[here]?.unlocked ? here : START_CITY;
  }
  return city ?? START_CITY;
}

// ------------------------------------------------------------------ queries

/** Favors someone offers right now (you've met them and the favor's `when` holds), in config order. */
export function favorsOf(game: Game, who: string): Favor[] {
  if (!isMet(game, who)) return [];
  return FAVORS.filter((f) => f.from === who && (!f.when || evalCond(game, f.when)));
}

/** True while the debt's email hasn't arrived yet, or is still waiting for your answer or payment. */
function debtOpen(game: Game, d: Debt): boolean {
  if (d.mailId === undefined) return true;
  const m = game.state.mail?.find((x) => x.id === d.mailId);
  if (!m) return false;
  if (m.payment) return m.payment.status === 'open';
  return !!m.replies && m.replied === undefined && !m.settled;
}

/** What you owe someone, or null. */
export function debtTo(game: Game, who: string): Debt | null {
  return fs(game)?.debts.find((d) => d.who === who && debtOpen(game, d)) ?? null;
}

/** Everything you owe, oldest first. */
export const openDebts = (game: Game): Debt[] => (fs(game)?.debts ?? []).filter((d) => debtOpen(game, d));

/** Perks in effect, soonest to end first. */
export function activePerks(game: Game) {
  const now = game.state.minute;
  return (fs(game)?.perks ?? []).filter((p) => p.until > now).sort((a, b) => a.until - b.until);
}

export function perkActive(game: Game, perk: PerkKind, city: string) {
  const now = game.state.minute;
  return fs(game)?.perks.find((p) => p.perk === perk && p.city === city && p.until > now);
}

/** Raids a tip-off warned you about that haven't happened yet. */
export const warnedRaids = (game: Game) => fs(game)?.raids ?? [];

/**
 * Who'll hold it against you: story characters you've met who are joined to `who` by a hostile
 * arrow you know about (either direction), with the arrow.
 */
export function rivalsOf(game: Game, who: string): { id: string; tie: Tie }[] {
  const out: { id: string; tie: Tie }[] = [];
  for (const x of knownTies(game)) {
    if (x.tone !== 'hostile' || (x.from !== who && x.to !== who)) continue;
    const other = x.from === who ? x.to : x.from;
    if (CHARACTER_BY_ID.has(other) && isMet(game, other) && !out.some((o) => o.id === other)) out.push({ id: other, tie: x });
  }
  return out;
}

/** Why a favor wouldn't work right now (translated), or null. */
function blocker(game: Game, f: Favor): string | null {
  const s = game.state;
  if (f.cash && s.cash < f.cash) return t('You need {amount}.', { amount: fmtMoney(f.cash) });
  for (const e of f.effects ?? []) {
    if (e.kind === 'reopen') {
      const city = effectCity(game, e.city);
      if (!game.venuesIn(city).some((v) => v.closedUntil > s.minute)) return t('None of your venues in {city} is closed.', { city: t(CITIES[city].name) });
    } else if (e.kind === 'clients') {
      const city = effectCity(game, e.city);
      if (!openVenue(game, city)) return t('You need an open venue with companions in {city}.', { city: t(CITIES[city].name) });
    }
  }
  return null;
}

const openVenue = (game: Game, city: string): Venue | undefined =>
  game.state.cities[city]?.unlocked ? game.venuesIn(city).find((v) => game.isOpen(v) && game.companionsAt(v.id).length > 0) : undefined;

/** The trust asking costs you right now. */
export const favorTrust = (game: Game, f: Favor): number => (f.cheaper && evalCond(game, f.cheaper.if) ? f.cheaper.trust : (f.trust ?? 0));

export function favorStatus(game: Game, f: Favor): FavorStatus {
  const trust = Math.round(game.state.plot?.trust[f.from] ?? CHARACTER_BY_ID.get(f.from)?.trust ?? 0);
  if (f.minTrust !== undefined && trust < f.minTrust) return { state: 'locked', need: f.minTrust, trust };
  if (debtTo(game, f.from)) return { state: 'owe' };
  const last = fs(game)?.asked[f.id];
  if (last !== undefined) {
    const until = last + f.cooldownDays * 1440;
    if (until > game.state.minute) return { state: 'wait', until };
  }
  const why = blocker(game, f);
  return why ? { state: 'blocked', reason: why } : { state: 'ready' };
}

/** How many favors you could ask for right now (of one person, or anyone). */
export function favorsReady(game: Game, who?: string): number {
  const list = who ? favorsOf(game, who) : FAVORS.filter((f) => isMet(game, f.from) && (!f.when || evalCond(game, f.when)));
  return list.filter((f) => favorStatus(game, f).state === 'ready').length;
}

// ------------------------------------------------------------------ asking

/** Ask for a favor: pay for it, hear back by email, and the help starts. */
export function askFavor(game: Game, id: string): ActionResult {
  const s = game.state;
  const f = FAVOR_BY_ID.get(id);
  const st = fs(game);
  if (!f || !st || !isMet(game, f.from) || (f.when && !evalCond(game, f.when))) return t('That favor isn’t on offer.');
  const status = favorStatus(game, f);
  const name = nameOf(f.from);
  if (status.state === 'locked') return t('{name} doesn’t trust you enough for that yet.', { name });
  if (status.state === 'owe') return t('You still owe {name} a favor.', { name });
  if (status.state === 'wait') return t('You asked {name} recently. Give it some time.', { name });
  if (status.state === 'blocked') return status.reason;

  // What it costs.
  const trust = favorTrust(game, f);
  if (trust) addTrust(game, f.from, -trust);
  if (f.cash) game.book('Favors', -f.cash, f.memo ? msg(f.memo) : msg('Favor · {name}', { name }));
  st.asked[f.id] = s.minute;
  journal(game, 'decision', msg('You asked {name} for a favor: {favor}.', { name, favor: msg(f.title) }));

  // Their answer, then the help itself.
  const m = deliverStory(game, favorMailKey(f.id), { body: replyBody(game, f), vars: { hot: hottestCity(game) } });
  if (m?.payment) st.debts.push({ who: f.from, favor: f.id, at: s.minute, mailId: m.id });
  const effects = (f.effects ?? []).map((e): StoryEffect => (e.kind === 'perk' && !e.by ? { ...e, by: f.from } : e));
  applyEffects(game, effects, m ?? undefined);
  if (f.owe) st.debts.push({ who: f.from, favor: f.id, email: f.owe.email, at: s.minute + Math.round(f.owe.afterHours * 60) });

  // Their enemies hear about it, unless it's nobody's business but theirs.
  for (const r of f.secret ? [] : rivalsOf(game, f.from)) {
    addTrust(game, r.id, -FAVOR_RULES.rivalTrust);
    game.log('warn', msg('{rival} heard you went to {name} for help. Trust −{n}.', { rival: nameOf(r.id), name, n: FAVOR_RULES.rivalTrust }), null, true);
  }

  think(game, FAVOR_RULES.firstThought);
  game.log('good', msg('🤝 {name} did you a favor: {favor}.', { name, favor: msg(f.title) }));
  game.changed();
  return undefined;
}

/** The answer's body (English source): a list picks the first entry that fits the moment. */
function replyBody(game: Game, f: Favor): string | undefined {
  const b = f.reply.body;
  if (typeof b === 'string') return undefined;
  return (b.find((x) => !x.when || evalCond(game, x.when)) ?? b[b.length - 1])?.text;
}

/** The unlocked city with the most police heat (for “{hot}”). */
function hottestCity(game: Game): Text {
  let best = START_CITY;
  for (const id of CITY_ORDER) {
    const cs = game.state.cities[id];
    if (cs?.unlocked && cs.heat > game.state.cities[best].heat) best = id;
  }
  return msg(CITIES[best].name);
}

// ------------------------------------------------------------------ effects (applied by plot.ts)

/** Help that lasts a few days. Asking again while it runs extends it. */
export function grantPerk(game: Game, perk: PerkKind, city: string, days: number, by: string) {
  const st = fs(game);
  if (!st) return;
  const until = game.state.minute + Math.round(days * 1440);
  const cur = st.perks.find((p) => p.perk === perk && p.city === city && p.until > game.state.minute);
  if (cur) {
    cur.until = Math.max(cur.until, until);
    cur.by = by;
  } else st.perks.push({ perk, city, until, by });
  if (perk === 'tipoff') for (const inq of game.state.inquiries) if (inq.cityId === city) tipOff(game, inq);
}

/** A police tip-off points out undercover officers: their inquiries are marked, with who told you. */
export function tipOff(game: Game, inq: Inquiry) {
  const tip = perkActive(game, 'tipoff', inq.cityId);
  if (!tip || inq.trueType !== 'cop') return;
  inq.hint = 'cop';
  inq.hintBy = nameOf(tip.by);
  inq.hintSkill = 100;
  inq.tip = true;
}

/** Venues the police closed in the city open again. */
export function reopenVenues(game: Game, city: string) {
  const now = game.state.minute;
  for (const v of game.venuesIn(city)) {
    if (v.closedUntil <= now) continue;
    v.closedUntil = now;
    endScenesAt(game, v, 'sting', 'raid');
    game.log('good', msg('🔓 {venue} is open again.', { venue: v.name }), city, true);
  }
}

/** Ends temporary effects of a kind that work against you (more police; fewer clients; lower prices). */
export function endModifiers(game: Game, kind: ModifierKind, city: string) {
  const hurts = (mult: number) => (kind === 'police' ? mult > 1 : mult < 1);
  game.state.modifiers = game.state.modifiers.filter((m) => !(m.cityId === city && m.kind === kind && hurts(m.mult)));
}

/** A fast-tracked lease is used up when you sign. Returns who gave it, if one was in effect. */
export function usePermit(game: Game, city: string): string | null {
  const st = fs(game);
  const p = perkActive(game, 'permit', city);
  if (!st || !p) return null;
  st.perks = st.perks.filter((x) => x !== p);
  return p.by;
}

// ------------------------------------------------------------------ raids (called by bookings.ts at 21:00)

/**
 * The police picked a venue to raid. With a tip-off in the city, you get a day's warning instead:
 * returns true when the raid was turned into a warning.
 */
export function warnRaid(game: Game, v: Venue): boolean {
  const st = fs(game);
  const tip = perkActive(game, 'tipoff', v.cityId);
  if (!st || !tip) return false;
  st.raids.push({ city: v.cityId, venueId: v.id, at: game.state.minute + 1440, by: tip.by });
  deliverStory(game, FAVOR_RULES.raidWarning, { vars: { venue: v.name, city: msg(CITIES[v.cityId].name) } });
  game.log('warn', msg('🚔 {name} warned you: Vice will raid {venue} tomorrow at 21:00 unless you lay low in {city}.', { name: nameOf(tip.by), venue: v.name, city: msg(CITIES[v.cityId].name) }), v.cityId, true);
  return true;
}

/** Whether a warned raid is still to come in the city. */
export const raidPending = (game: Game, city: string) => warnedRaids(game).some((r) => r.city === city);

/**
 * Warned raids that are due: each one is called off if you went quiet (laying low, or heat under the
 * raid threshold); otherwise the venue is returned to be raided.
 */
export function dueRaids(game: Game): Venue[] {
  const st = fs(game);
  if (!st) return [];
  const now = game.state.minute;
  const due = st.raids.filter((r) => r.at <= now);
  st.raids = st.raids.filter((r) => r.at > now);
  const hit: Venue[] = [];
  for (const r of due) {
    const v = game.venue(r.venueId);
    if (!v || !game.isOpen(v)) continue;
    const cs = game.state.cities[r.city];
    if (cs.layLow || cs.heat < BALANCE.raidHeatThreshold) {
      game.log('good', msg('🚔 The raid on {venue} was called off: {name}’s tip-off paid off.', { venue: v.name, name: nameOf(r.by) }), r.city, true);
      journal(game, 'event', msg('You went quiet in time, and the raid on {venue} was called off.', { venue: v.name }));
    } else hit.push(v);
  }
  return hit;
}

// ------------------------------------------------------------------ hourly

/** Hourly: debts are called in when due; spent perks and settled debts are cleared away. */
export function tickFavors(game: Game) {
  const st = fs(game);
  if (!st) return;
  const now = game.state.minute;
  for (const d of st.debts) {
    if (d.mailId !== undefined || !d.email || d.at > now) continue;
    const m = deliverStory(game, d.email);
    if (m) d.mailId = m.id;
    else d.mailId = -1;
  }
  st.debts = st.debts.filter((d) => debtOpen(game, d));
  st.perks = st.perks.filter((p) => p.until > now);
}
