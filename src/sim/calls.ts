import { CALLS, CALL_BY_ID, type Call } from '../config/calls';
import { CITIES } from '../config/cities';
import { WIFE } from '../config/home';
import { KID } from '../config/family';
import { msg, type Params } from '../i18n';
import { applyEffects, evalCond, tickPlot } from './plot';
import type { Game } from './game';

/**
 * Phone calls (content in config/calls.ts). The simulation decides when one rings and remembers
 * the answer; the UI (ui/calls.ts) plays it: ringing, the caller's lines as subtitles, a timed
 * choice. One call at a time; others wait their turn.
 */

const TRIGGERED = CALLS.filter((c) => c.when);

/** Creates the state on a save from before calls existed: calls whose moment has passed are skipped. */
export function ensureCalls(game: Game) {
  const s = game.state;
  if (s.calls) return;
  s.calls = { done: Object.fromEntries(TRIGGERED.filter((c) => evalCond(game, c.when!)).map((c) => [c.id, -1])), queue: [] };
}

/** Values for the placeholders in call lines. */
export const callVars = (game: Game): Params => ({ city: msg(CITIES[game.state.currentCityId]?.name ?? ''), company: WIFE.company, kid: KID.name });

function ring(game: Game, c: Call) {
  const cs = game.state.calls!;
  cs.active = c.id;
  cs.queue = cs.queue.filter((q) => q.key !== c.id);
  game.emit({ type: 'call', id: c.id });
  game.changed();
}

/** Rings now, or after `delayHours` game hours (what the `call` story effect does). */
export function scheduleCall(game: Game, key: string, delayHours = 0) {
  const cs = game.state.calls;
  const c = CALL_BY_ID.get(key);
  if (!c) {
    if (import.meta.env?.DEV) console.warn(`Calls: no call “${key}” in config/calls.ts`);
    return;
  }
  if (!cs || key in cs.done || cs.active === key || cs.queue.some((q) => q.key === key)) return;
  cs.queue.push({ key, at: game.state.minute + Math.round(delayHours * 60) });
  if (delayHours <= 0) tickCalls(game);
}

/** The options offered for a call right now (their indexes in config). */
export function callOptions(game: Game, id: string): number[] {
  const c = CALL_BY_ID.get(id);
  return c ? c.choices.flatMap((ch, i) => (!ch.if || evalCond(game, ch.if) ? [i] : [])) : [];
}

/**
 * The call is over: `choice` is the option's index, −1 if you said nothing, −2 if you declined
 * or let it ring out. Applies what that does.
 */
export function endCall(game: Game, id: string, choice: number) {
  const cs = game.state.calls;
  const c = CALL_BY_ID.get(id);
  if (!cs || !c || id in cs.done) return;
  cs.done[id] = Math.max(-1, choice);
  if (cs.active === id) cs.active = undefined;
  const fx = choice >= 0 ? c.choices[choice]?.effects : choice === -2 ? (c.missed?.effects ?? c.silence?.effects) : c.silence?.effects;
  if (fx) applyEffects(game, fx);
  // What you said can move the story on at once (like a reply to an email).
  tickPlot(game);
  game.changed();
}

/** Every game minute: a delayed call that's due, else the first call whose `when` now holds. */
export function tickCalls(game: Game) {
  const cs = game.state.calls;
  if (!cs || cs.active || game.state.gameOver || game.state.plot?.ending) return;
  const now = game.state.minute;
  const due = cs.queue.filter((q) => q.at <= now).sort((a, z) => a.at - z.at)[0];
  const c = due ? CALL_BY_ID.get(due.key) : TRIGGERED.find((x) => !(x.id in cs.done) && evalCond(game, x.when!));
  if (c && !(c.id in cs.done)) ring(game, c);
}
