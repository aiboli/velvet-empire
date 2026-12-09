import { CITIES } from '../config/cities';
import { WIFE } from '../config/home';
import { KID } from '../config/family';
import { THOUGHTS } from '../config/thoughts';
import { msg, type Params, type Text } from '../i18n';
import { applyEffects, evalCond } from './plot';
import type { Game } from './game';

/**
 * Your thoughts (content in config/thoughts.ts): the simulation decides when one plays and
 * remembers it in the save, so each plays once; the UI shows the lines as subtitles
 * (ui/subtitles.ts) in real time, whatever the game speed.
 *
 * Ways in:
 *   • a thought's `when` condition — checked every game minute;
 *   • the `think` story effect — from emails, replies, payments, chapters, the Home chat…;
 *   • think(game, id) / say(game, lines) from code, for moments the story can't describe.
 */

const BY_ID = new Map(THOUGHTS.map((x) => [x.id, x]));
/** Thoughts that start on their own, in config order (which is also play order). */
const TRIGGERED = THOUGHTS.filter((x) => x.when);

/** Creates the state on a save from before thoughts existed: every moment already past is skipped. */
export function ensureThoughts(game: Game) {
  const s = game.state;
  if (s.thoughts) return;
  s.thoughts = { played: TRIGGERED.filter((x) => evalCond(game, x.when!)).map((x) => x.id), queue: [] };
}

/** Values for the placeholders in thought lines. */
const vars = (game: Game): Params => ({ city: msg(CITIES[game.state.currentCityId]?.name ?? ''), company: WIFE.company, kid: KID.name });

/** Plays a thought now, unless it already has. Returns whether it played. */
export function playThought(game: Game, key: string): boolean {
  const ts = game.state.thoughts;
  const th = BY_ID.get(key);
  if (!th) {
    if (import.meta.env?.DEV) console.warn(`Thoughts: no thought “${key}” in config/thoughts.ts`);
    return false;
  }
  if (!ts || ts.played.includes(key)) return false;
  ts.played.push(key);
  ts.queue = ts.queue.filter((q) => q.key !== key);
  const p = vars(game);
  game.emit({ type: 'thought', id: key, lines: th.lines.map((line) => msg(line, p)) });
  if (th.onPlay) applyEffects(game, th.onPlay);
  game.changed();
  return true;
}

/** Plays a thought now, or after `delayHours` game hours (what the `think` story effect does). */
export function think(game: Game, key: string, delayHours = 0) {
  const ts = game.state.thoughts;
  if (!ts || ts.played.includes(key) || ts.queue.some((q) => q.key === key)) return;
  if (delayHours > 0) ts.queue.push({ key, at: game.state.minute + Math.round(delayHours * 60) });
  else playThought(game, key);
}

/**
 * Shows lines that aren't in config/thoughts.ts — for systems with something to say about a
 * moment (pass `msg(...)` so they translate). Not remembered: call it only when it should show.
 */
export function say(game: Game, lines: Text[]) {
  if (lines.length) game.emit({ type: 'thought', lines });
}

/** Every game minute: delayed thoughts that are due, then thoughts whose `when` now holds. */
export function tickThoughts(game: Game) {
  const ts = game.state.thoughts;
  if (!ts) return;
  const now = game.state.minute;
  if (ts.queue.some((q) => q.at <= now)) {
    const due = ts.queue.filter((q) => q.at <= now).sort((a, z) => a.at - z.at);
    ts.queue = ts.queue.filter((q) => q.at > now);
    for (const q of due) playThought(game, q.key);
  }
  for (const th of TRIGGERED) {
    if (!ts.played.includes(th.id) && evalCond(game, th.when!)) playThought(game, th.id);
  }
}
