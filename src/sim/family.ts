import { WEEKDAYS } from '../config/game';
import { BILLS, EXTRAS, FAMILY, FAMILY_BEATS, FAMILY_MAIL, FIRST_FLARE_CALL, type Bill, type Extra } from '../config/family';
import type { FamilyCheck } from '../config/plot';
import { msg } from '../i18n';
import { clamp, dayOf, fmtMoney } from '../util/format';
import { deliverStory } from './mail';
import { evalCond } from './plot';
import { scheduleCall } from './calls';
import type { Game } from './game';
import type { BillState, FamilyAsk, MailMessage } from './types';

/**
 * The family's money (content and numbers in config/family.ts): her weekly ask, the extras that
 * come up, the household bills by Vmail and their notices, and her health.
 *
 * Runs every game hour after the mail (so missed payments are already marked). Her messages are
 * queued in `say` and started by the Home chat (sim/home.ts) when she's awake and free.
 */

const DAY = 1440;
const BILL_BY_ID = new Map(BILLS.map((b) => [b.id, b]));
const EXTRA_BY_ID = new Map(EXTRAS.map((x) => [x.id, x]));
const BEAT_IDS = new Set(FAMILY_BEATS.map((b) => b.id));

/** Which bill each email belongs to, and what it is. */
const ROLE = new Map<string, { bill: Bill; role: 'statement' | 'notice' | 'restore' }>();
for (const b of BILLS) {
  ROLE.set(b.statement, { bill: b, role: 'statement' });
  for (const n of b.notices) ROLE.set(n.mail, { bill: b, role: 'notice' });
  if (b.cut.restore) ROLE.set(b.cut.restore.mail, { bill: b, role: 'restore' });
}
/** Bill email keys (these can arrive more than once). */
export const FAMILY_MAIL_KEYS = new Set(FAMILY_MAIL.map((m) => m.key));

const fam = (game: Game) => game.state.family!;
const bills = (game: Game, id: string) => fam(game).bills[id];

/** The game minute of the first payday after `minute` (Fridays — Day 1 is a Friday). */
function nextFriday(minute: number): number {
  const day = dayOf(minute);
  const fridayOffset = (7 - ((day - 1) % 7)) % 7;
  let at = (day - 1 + fridayOffset) * DAY + FAMILY.paydayHour * 60;
  if (at <= minute) at += 7 * DAY;
  return at;
}

/** The next statement for a monthly bill after `minute`: `leadDays` before its due day, at billHour. */
function nextStatement(b: Bill, minute: number): number | undefined {
  if (b.dueDay === undefined) return undefined;
  const monthDay = b.dueDay - b.leadDays; // 1-based day of the month
  const day = dayOf(minute);
  for (let d = day; d < day + FAMILY.monthDays + 1; d++) {
    if (((d - 1) % FAMILY.monthDays) + 1 !== monthDay) continue;
    const at = (d - 1) * DAY + FAMILY.billHour * 60;
    if (at > minute) return at;
  }
  return undefined;
}

/** Creates the family on a new game, or on a save from before it existed (it starts from now). */
export function ensureFamily(game: Game) {
  const s = game.state;
  const vars = (s.vars ??= {});
  vars.health ??= FAMILY.health.start;
  if (s.family) return;
  const first = (FAMILY.firstPayday.day - 1) * DAY + FAMILY.firstPayday.hour * 60;
  s.family = {
    asks: [],
    payday: s.minute < first ? first : nextFriday(s.minute),
    paydays: 0,
    extra: 0,
    surplus: 0,
    sent: 0,
    overs: 0,
    shortRun: 0,
    kidHome: false,
    bills: Object.fromEntries(BILLS.map((b) => [b.id, { state: 'ok', step: 0, owed: 0, next: nextStatement(b, s.minute) } as BillState])),
    later: [],
    say: [],
    extras: {},
    flares: 0,
    lastFlare: -1e9,
  };
}

// ---------------------------------------------------------------------------
// What she's waiting for
// ---------------------------------------------------------------------------

/** Money she's still waiting for, oldest first. */
export function openAsks(game: Game): FamilyAsk[] {
  const f = game.state.family;
  if (!f) return [];
  return f.asks.filter((a) => a.paid < a.amount && a.due > game.state.minute);
}

/** What she's still waiting for in all — or for one ask (her chat message is about it). */
export function owedHome(game: Game, askId?: number): number {
  return openAsks(game)
    .filter((a) => askId === undefined || a.id === askId)
    .reduce((sum, a) => sum + a.amount - a.paid, 0);
}

/** Money arrived in the joint account: it fills what she asked for, oldest first; the rest she didn't ask for. */
function received(game: Game, amount: number) {
  const f = fam(game);
  f.sent += amount;
  let left = amount;
  for (const a of openAsks(game)) {
    const take = Math.min(left, a.amount - a.paid);
    a.paid += take;
    left -= take;
    if (left <= 0) break;
  }
  if (left > 0) f.extra += left;
}

/** Sends money from the business to the joint account. The caller checks the balance. */
export function sendHome(game: Game, amount: number, note = '') {
  const amt = Math.round(amount);
  if (amt <= 0 || !game.state.family) return;
  const name = msg('Joint checking');
  game.book('Household', -amt, note ? msg('Transfer to {name} · {note}', { name, note }) : msg('Transfer to {name}', { name }));
  game.log('info', msg('💸 You moved {amount} to the joint account.', { amount: fmtMoney(amt) }));
  received(game, amt);
  game.changed();
}

/** Asks her to bring something up in the chat (sim/home.ts starts it when she's free). */
function say(game: Game, key: string, params?: Record<string, number>, ask?: number) {
  fam(game).say.push({ key, ...(params ? { params } : {}), ...(ask !== undefined ? { ask } : {}) });
}

/**
 * The next family message she has to bring up, if any — called by the Home chat when she's free.
 * A message about money that has already arrived becomes a thank-you; one about money she's
 * stopped waiting for is dropped.
 */
export function nextFamilyBeat(game: Game): { key: string; params?: Record<string, number>; ask?: number } | undefined {
  const f = game.state.family;
  while (f?.say.length) {
    const next = f.say.shift()!;
    if (next.ask === undefined) return next;
    const a = f.asks.find((x) => x.id === next.ask);
    if (!a || a.due <= game.state.minute) continue;
    if (a.paid >= a.amount) {
      if (next.key.startsWith('payday')) return { key: 'paid-early' };
      continue;
    }
    // The amount still missing, so her message matches the account.
    const left = a.amount - a.paid;
    return { ...next, params: { ...next.params, amount: left, half: Math.round(left / 2) } };
  }
  return undefined;
}

function newAsk(game: Game, kind: string, amount: number, days: number): FamilyAsk {
  const a: FamilyAsk = { id: game.nextId(), kind, amount, paid: 0, due: game.state.minute + days * DAY };
  fam(game).asks.push(a);
  return a;
}

const health = (game: Game) => game.state.vars?.health ?? FAMILY.health.start;
const maxHealth = (game: Game) => ((game.state.flags ?? []).includes('family-trial') ? FAMILY.health.maxAfterTrial : FAMILY.health.max);
function addHealth(game: Game, amount: number) {
  const vars = (game.state.vars ??= {});
  vars.health = clamp(health(game) + amount, 0, maxHealth(game));
}

const insured = (game: Game) => bills(game, 'insurance')?.state !== 'cut';

// ---------------------------------------------------------------------------
// The hourly round
// ---------------------------------------------------------------------------

/** Hourly, after the mail: paydays, asks running out, bills, extras, and every morning her health. */
export function tickFamily(game: Game) {
  const f = game.state.family;
  if (!f || game.state.gameOver) return;
  const now = game.state.minute;

  // Payday: she asks for the week's money.
  if (now >= f.payday) {
    const first = f.paydays === 0;
    const a = newAsk(game, 'week', first ? FAMILY.firstPaycheck : FAMILY.paycheck, FAMILY.payDays);
    const key = first ? 'payday-first' : f.kidHome ? 'payday-kid' : game.rng.pick(['payday', 'payday-2', 'payday-3']);
    say(game, key, { amount: a.amount, half: Math.round(a.amount / 2) }, a.id);
    f.paydays++;
    f.payday = nextFriday(now);
  }

  // Money she stopped waiting for: what came in is what counts.
  for (const a of f.asks.filter((x) => x.due <= now)) {
    if (a.kind === 'week') weekDone(game, a);
    else extraDone(game, a);
  }
  f.asks = f.asks.filter((x) => x.due > now);

  // Statements for the month; while something's cut off, the offer to put it right comes again.
  for (const b of BILLS) {
    const st = f.bills[b.id];
    if (!st || st.next === undefined || now < st.next) continue;
    st.next = nextStatement(b, now);
    if (st.state === 'ok' || st.state === 'late') sendStatement(game, b, b.amount);
    else if (st.state === 'cut' && st.mail === undefined && b.cut.restore && !b.cut.restore.final) sendRestore(game, b);
  }
  // Bills that come a few days after (the hospital).
  for (const l of f.later.filter((x) => x.at <= now)) {
    const b = BILL_BY_ID.get(l.bill as Bill['id']);
    if (b) sendStatement(game, b, l.amount, { visitDay: dayOf(l.at - FAMILY.hospital.afterDays * DAY) });
  }
  f.later = f.later.filter((x) => x.at > now);

  // Something comes up.
  const day = WEEKDAYS[(dayOf(now) - 1) % 7];
  if (day === FAMILY.extras.weekday && game.hour === FAMILY.extras.hour) rollExtra(game);

  if (game.hour === 8) morning(game);
}

/** The week's money: short, enough, or more than she asked for. */
function weekDone(game: Game, a: FamilyAsk) {
  const f = fam(game);
  const H = FAMILY.health;
  if (a.paid < a.amount * (1 - FAMILY.tolerance)) {
    f.shortRun++;
    addHealth(game, H.shortWeek);
    if (f.shortRun >= FAMILY.kidHomeAfter && !f.kidHome) {
      f.kidHome = true;
      say(game, 'kid-home');
    } else say(game, 'short', { amount: a.paid });
  } else {
    f.shortRun = 0;
    if (f.kidHome) {
      f.kidHome = false;
      say(game, 'kid-back');
    }
  }
  // More than she asked for (counted from what came in beyond every ask this week).
  if (f.extra > FAMILY.overBy) {
    f.overs++;
    addHealth(game, H.overWeek);
    const total = f.surplus + f.extra;
    const asked = (game.state.home?.started ?? []).includes('how-afford') || f.say.some((x) => x.key === 'how-afford');
    // She asks, asks again now and then, asks straight out once — and after that she stops asking.
    if (!asked && total >= FAMILY.howAfford) say(game, 'how-afford');
    else if (!asked && f.overs === 1) say(game, 'over');
    else if (!asked && f.overs % 2 === 0) say(game, 'over-again');
    else {
      const vars = (game.state.vars ??= {});
      vars.suspicion = (vars.suspicion ?? 0) + FAMILY.quietOver;
    }
  }
  f.surplus += f.extra;
  f.extra = 0;
}

function extraDone(game: Game, a: FamilyAsk) {
  const x = EXTRA_BY_ID.get(a.kind);
  if (!x) return;
  if (a.paid >= a.amount * (1 - FAMILY.tolerance)) {
    addHealth(game, x.health);
    if (x.id === 'trial') {
      const flags = (game.state.flags ??= []);
      if (!flags.includes('family-trial')) flags.push('family-trial');
    }
  } else {
    addHealth(game, -(x.missed ?? x.health));
    if (BEAT_IDS.has(`extra-${x.id}-missed`)) say(game, `extra-${x.id}-missed`);
  }
}

const extraCost = (game: Game, x: Extra) => (typeof x.cost === 'number' ? x.cost : x.cost[insured(game) ? 0 : 1]);

function rollExtra(game: Game) {
  const f = fam(game);
  const now = game.state.minute;
  if (f.asks.some((a) => a.kind !== 'week' && a.due > now) || !game.rng.chance(FAMILY.extras.chance)) return;
  const ok = EXTRAS.filter((x) => {
    const last = f.extras[x.id];
    if (last !== undefined && (x.once || now - last < (x.every ?? 0) * DAY)) return false;
    return !x.if || evalCond(game, x.if);
  });
  if (!ok.length) return;
  const x = game.rng.weighted(ok, (e) => e.weight ?? 1);
  f.extras[x.id] = now;
  const cost = extraCost(game, x);
  const a = newAsk(game, x.id, cost, FAMILY.extras.payDays);
  say(game, `extra-${x.id}`, { amount: cost, half: Math.round(cost / 2) }, a.id);
}

/** Every morning: she mends a little, minus what's missing at home. On a bad enough day, the hospital. */
function morning(game: Game) {
  const f = fam(game);
  const H = FAMILY.health;
  const st = (id: string) => f.bills[id]?.state;
  let d = H.recover;
  if (f.kidHome) d -= H.strain.kidHome;
  if (st('power') === 'cut') d -= H.strain.powerOff;
  if (st('car') === 'cut' || st('car') === 'closed') d -= H.strain.carGone;
  if (st('insurance') === 'cut') d -= H.strain.uninsured;
  if ((game.state.vars?.suspicion ?? 0) >= H.suspicionStrain) d -= H.strain.suspicion;
  addHealth(game, d);

  const now = game.state.minute;
  if (health(game) < H.flareBelow && now - f.lastFlare >= H.flareEveryDays * DAY && game.rng.chance(H.flareChance)) {
    f.flares++;
    f.lastFlare = now;
    addHealth(game, H.flareRelief);
    const cost = insured(game) ? FAMILY.hospital.insured : FAMILY.hospital.uninsured;
    f.later.push({ at: now + FAMILY.hospital.afterDays * DAY, bill: 'hospital', amount: cost });
    // The first time, she calls you from the hospital.
    if (f.flares === 1) scheduleCall(game, FIRST_FLARE_CALL, 0);
    else say(game, 'flare');
  }
}

// ---------------------------------------------------------------------------
// Bills
// ---------------------------------------------------------------------------

function deliverBill(game: Game, key: string, amount: number, days: number, vars: Record<string, string | number> = {}): MailMessage | null {
  return deliverStory(game, key, { payment: { amount, dueDays: days }, vars });
}

function sendStatement(game: Game, b: Bill, amount: number, vars: Record<string, string | number> = {}) {
  deliverBill(game, b.statement, amount, b.leadDays, vars);
}

function sendNotice(game: Game, b: Bill, step: number) {
  const st = bills(game, b.id);
  const n = b.notices[step];
  st.state = 'late';
  st.step = step;
  st.owed += n.fee;
  st.mail = deliverBill(game, n.mail, st.owed, n.days, { fee: fmtMoney(n.fee) })?.id;
  if (n.say) say(game, n.say);
}

function sendRestore(game: Game, b: Bill) {
  const r = b.cut.restore!;
  const st = bills(game, b.id);
  st.mail = deliverBill(game, r.mail, st.owed + r.fee, r.days)?.id;
}

/** The last notice went unpaid. */
function cutOff(game: Game, b: Bill) {
  const st = bills(game, b.id);
  st.step = 0;
  st.mail = undefined;
  if (b.cut.say) say(game, b.cut.say);
  if (b.cut.final) st.state = 'closed';
  else if (b.cut.restore) {
    st.state = 'cut';
    sendRestore(game, b);
  } else {
    // Written off (sent to collections): nothing more to pay here.
    st.state = 'ok';
    st.owed = 0;
  }
  game.changed();
}

/** A bill's email was paid in full, or its deadline passed (called by sim/mail.ts). */
export function billSettled(game: Game, m: MailMessage, outcome: 'paid' | 'missed') {
  const role = ROLE.get(m.key);
  const p = m.payment;
  if (!role || !p || !game.state.family) return;
  const b = role.bill;
  const st = bills(game, b.id);
  if (!st) return;
  if (role.role === 'statement') {
    if (outcome === 'paid') return;
    const unpaid = p.amount - p.paid;
    if (st.state === 'ok') {
      st.owed = unpaid;
      sendNotice(game, b, 0);
    } else st.owed += unpaid;
    return;
  }
  // Notices and offers: only the one the bill is waiting on counts.
  if (m.id !== st.mail) return;
  st.mail = undefined;
  if (role.role === 'notice') {
    if (outcome === 'paid') {
      st.owed = Math.max(0, st.owed - p.amount);
      // A statement missed meanwhile is still owed: it gets notices of its own.
      if (st.owed > 0) sendNotice(game, b, 0);
      else Object.assign(st, { state: 'ok', step: 0, owed: 0 });
    } else {
      st.owed = Math.max(0, st.owed - p.paid);
      if (st.step + 1 < b.notices.length) sendNotice(game, b, st.step + 1);
      else cutOff(game, b);
    }
    return;
  }
  const r = b.cut.restore!;
  if (outcome === 'paid') {
    Object.assign(st, { state: 'ok', step: 0, owed: 0 });
    if (r.say) say(game, r.say);
  } else if (r.final) {
    Object.assign(st, { state: 'closed', owed: 0 });
    if (r.sayFinal) say(game, r.sayFinal);
  } else st.owed = Math.max(0, st.owed - p.paid);
  game.changed();
}

/** The `family` story condition (config/plot.ts). */
export function familyCond(game: Game, c: FamilyCheck): boolean {
  const f = game.state.family;
  if (!f) return false;
  const st = (id: string) => f.bills[id]?.state;
  switch (c) {
    case 'behind':
      return Object.values(f.bills).some((b) => b.state === 'late' || b.state === 'cut') || st('mortgage') === 'closed';
    case 'uninsured':
      return st('insurance') === 'cut';
    case 'kidHome':
      return f.kidHome;
    case 'carGone':
      return st('car') === 'cut' || st('car') === 'closed';
    case 'powerOff':
      return st('power') === 'cut';
    case 'foreclosed':
      return st('mortgage') === 'closed';
  }
}

/** Biller payee ids (they're listed under Household, and paying them is a household cost). */
export const BILLER_IDS = new Set(BILLS.map((b) => b.biller));
