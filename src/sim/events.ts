import { BALANCE } from '../config/game';
import { CITIES, CITY_ORDER } from '../config/cities';
import { msg } from '../i18n';
import { clamp, fmtMoney, pct } from '../util/format';
import type { Game } from './game';
import type { GameState } from './types';

// ---------------------------------------------------------------------------
// Random daily events (rolled at 09:00)
// ---------------------------------------------------------------------------

interface EventDef {
  id: string;
  weight: number;
  /** Returns false when the event can't apply right now. */
  run(game: Game): boolean;
}

export const DAILY_EVENT_CHANCE = 0.25;

/** Random daily events. Exported for the story map (dev tool). */
export const EVENTS: EventDef[] = [
  // Police crackdowns, conventions and rival price wars are now news stories (see config/news.ts).
  {
    id: 'raise',
    weight: 2,
    run(game) {
      const pool = game.state.companions.filter(
        (c) => c.morale < 60 && c.cut < BALANCE.maxCut && c.unavailableReason === '',
      );
      if (!pool.length) return false;
      const c = game.rng.pick(pool);
      const newCut = Math.min(BALANCE.maxCut, Math.round((c.cut + 0.05) * 100) / 100);
      game.addChoice({
        title: msg('{name} wants a bigger cut', { name: c.name }),
        body: msg('{name} feels underpaid and asks to keep <b>{asked}</b> of each booking instead of {now}.', { name: c.name, asked: pct(newCut), now: pct(c.cut) }),
        options: [
          { label: msg('Agree ({cut})', { cut: pct(newCut) }), action: 'raise-yes' },
          { label: msg('Refuse'), action: 'raise-no' },
        ],
        data: { companionId: c.id },
      });
      return true;
    },
  },
  {
    id: 'inspection',
    weight: 2,
    run(game) {
      const venues = game.state.venues.filter((v) => game.isOpen(v));
      if (!venues.length) return false;
      const v = game.rng.pick(venues);
      if (v.condition < 45) {
        const fine = Math.round(800 * CITIES[v.cityId].rentMult);
        game.book('Fines', -fine, msg('Fine · health inspection, {venue}', { venue: v.name }));
        game.addRep(v.cityId, -2);
        game.log('bad', msg('🧾 Health inspectors fined {venue} {amount} — the place was a mess.', { venue: v.name, amount: fmtMoney(fine) }), v.cityId, true);
      } else {
        game.addRep(v.cityId, 1);
        game.log('good', msg('🧾 {venue} passed a surprise health inspection.', { venue: v.name }), v.cityId, true);
      }
      return true;
    },
  },
];

export function rollDailyEvent(game: Game) {
  if (!game.rng.chance(DAILY_EVENT_CHANCE)) return;
  for (let tries = 0; tries < 3; tries++) {
    if (game.rng.weighted(EVENTS, (e) => e.weight).run(game)) return;
  }
}

export function applyChoice(game: Game, choiceId: number, optionIndex: number) {
  const s = game.state;
  const choice = s.choices.find((c) => c.id === choiceId);
  if (!choice) return;
  s.choices = s.choices.filter((c) => c.id !== choiceId);
  const option = choice.options[optionIndex];
  if (!option) return;
  const c = game.companion(choice.data.companionId);
  switch (option.action) {
    case 'raise-yes':
      if (c) {
        c.cut = Math.min(BALANCE.maxCut, Math.round((c.cut + 0.05) * 100) / 100);
        c.morale = clamp(c.morale + 15, 0, 100);
        game.log('good', msg('{name} is happy with the new deal.', { name: c.name }), c.cityId);
      }
      break;
    case 'raise-no':
      if (c) {
        c.morale = clamp(c.morale - 12, 0, 100);
        game.log('warn', msg('{name} is upset you refused.', { name: c.name }), c.cityId);
      }
      break;
  }
  game.changed();
}

// ---------------------------------------------------------------------------
// Goals — a light progression checklist (placeholder until the real rules are set)
// ---------------------------------------------------------------------------

export interface Goal {
  id: string;
  /** English source text (translated where shown; collected by tools/i18n-data.ts). */
  text: string;
  check(s: GameState): boolean;
}

export const GOALS: Goal[] = [
  { id: 'first-client', text: 'Serve your first client', check: (s) => s.stats.served >= 1 },
  { id: 'team-3', text: 'Have 3 companions on your team', check: (s) => s.companions.length >= 3 },
  {
    id: 'receptionist',
    text: 'Hire a receptionist to help screen inquiries',
    check: (s) => s.staff.some((x) => x.role === 'receptionist'),
  },
  { id: 'venue-2', text: 'Run 2 venues at once', check: (s) => s.venues.length >= 2 },
  { id: 'served-30', text: 'Serve 30 clients', check: (s) => s.stats.served >= 30 },
  {
    id: 'city-2',
    text: 'Expand into a second city',
    check: (s) => Object.values(s.cities).filter((c) => c.unlocked).length >= 2,
  },
  { id: 'rep-60', text: 'Reach 60 reputation in any city', check: (s) => Object.values(s.cities).some((c) => c.rep >= 60) },
  { id: 'cash-100k', text: 'Have $100,000 cash on hand', check: (s) => s.cash >= 100_000 },
  {
    id: 'city-4',
    text: 'Run venues in all four cities',
    check: (s) => CITY_ORDER.every((id) => s.venues.some((v) => v.cityId === id)),
  },
  { id: 'empire', text: 'Earn $1,000,000 in total house income', check: (s) => s.stats.earnedTotal >= 1_000_000 },
];

export function checkGoals(game: Game) {
  const s = game.state;
  for (const g of GOALS) {
    if (s.goalsDone.includes(g.id) || !g.check(s)) continue;
    s.goalsDone.push(g.id);
    (s.dayGoals ??= []).push(g.text);
    // The goal travels as `detail` so notifications can show just the goal.
    game.log('good', msg('🏆 Goal complete: {detail}', { detail: msg(g.text) }), null, true);
    if (g.id === 'empire') {
      game.emit({
        type: 'modal',
        tone: 'good',
        title: msg('👑 Empire built'),
        body: msg('<p>You have earned over <b>$1,000,000</b> in house income. The city nights belong to you.</p><p class="muted">You can keep playing.</p>'),
      });
    }
  }
}
