import { CITY_ORDER } from '../config/cities';
import { N_, enText, msg, type Text } from '../i18n';
import { dayOf } from '../util/format';
import type { Game } from './game';
import type { DayReport } from './types';

/** Report line labels per ledger category (English source; the report translates them). */
export const LEDGER_LABEL: Record<string, string> = {
  Bookings: N_('Client bookings'),
  'Deposits kept': N_('Deposits kept'),
  Story: N_('Story'),
  Favors: N_('Favors'),
  Rent: N_('Rent'),
  Wages: N_('Payroll'),
  Advertising: N_('Advertising'),
  Legal: N_('Legal retainer'),
  Fines: N_('Fines'),
  Hiring: N_('Hiring'),
  Bonuses: N_('Bonuses'),
  Venues: N_('Venues'),
  Expansion: N_('Expansion'),
  Transfers: N_('Transfers'),
  Household: N_('Household'),
  Rides: N_('Rides & taxis'),
};

/** English source label for a ledger category (show it with t()). */
export const ledgerLabel = (k: string) => LEDGER_LABEL[k] ?? k;

/** Starts a new business day: remembers reputation/heat so the next report can show changes. */
export function markDay(game: Game) {
  const s = game.state;
  s.dayMark = {
    minute: s.minute + 1,
    rep: Object.fromEntries(CITY_ORDER.map((id) => [id, s.cities[id].rep])),
    heat: Object.fromEntries(CITY_ORDER.map((id) => [id, s.cities[id].heat])),
  };
  s.dayGoals = [];
}

/**
 * The closing report for the business day that ends now (06:00). Call before the morning
 * routine resets the per-shift counters.
 */
export function buildReport(game: Game): DayReport {
  const s = game.state;
  const mark = s.dayMark ?? { minute: s.minute - 1440, rep: {}, heat: {} };
  const byCat = new Map<string, number>();
  let income = 0;
  let expenses = 0;
  for (const t of s.transactions ?? []) {
    if (t.minute < mark.minute || t.minute > s.minute) continue;
    byCat.set(t.category, (byCat.get(t.category) ?? 0) + t.amount);
    if (t.amount > 0) income += t.amount;
    else expenses += t.amount;
  }
  const lines = [...byCat]
    .filter(([, v]) => Math.round(v) !== 0)
    .map(([k, v]) => ({ label: ledgerLabel(k), amount: v }))
    .sort((a, b) => b.amount - a.amount);

  let star: DayReport['star'] = null;
  for (const c of s.companions) {
    if (c.bookingsShift > 0 && (!star || c.bookingsShift > star.bookings)) star = { name: c.name, bookings: c.bookingsShift };
  }

  // Story milestones of the day: chapters reached and objectives completed (not failed ones).
  const story: Text[] = [];
  for (const j of s.plot?.journal ?? []) {
    if (j.minute < mark.minute || (j.kind !== 'objective' && j.kind !== 'chapter')) continue;
    if (j.kind === 'objective' && enText(j.text).startsWith('Objective failed')) continue;
    if (typeof j.text === 'string') story.push(j.text.replace(/^Objective complete: /, ''));
    else story.push((j.text.p?.objective as Text | undefined) ?? j.text);
  }
  const achievements: Text[] = [...(s.dayGoals ?? []).map((g) => msg(g)), ...story];

  const cities = CITY_ORDER.filter((id) => s.cities[id].unlocked).map((id) => {
    const cs = s.cities[id];
    return { id, rep: cs.rep, repDelta: cs.rep - (mark.rep[id] ?? cs.rep), heat: cs.heat, heatDelta: cs.heat - (mark.heat[id] ?? cs.heat) };
  });

  const net = income + expenses;
  const n = s.night;
  const record = n.served > 0 && net > 0 && net > (s.bestNet ?? 0);
  s.bestNet = Math.max(s.bestNet ?? 0, net);

  return {
    day: dayOf(mark.minute),
    from: mark.minute,
    to: s.minute,
    income,
    expenses,
    net,
    lines,
    served: n.served,
    noShows: n.noShows,
    busts: n.busts,
    incidents: n.incidents,
    missed: n.missed,
    regulars: n.regulars ?? 0,
    rides: n.rides ?? 0,
    star,
    achievements,
    cities,
    cash: s.cash,
    record,
  };
}
