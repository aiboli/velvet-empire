import { CITIES, START_CITY } from '../config/cities';
import { BEATS, CHATTER, WIFE, type HomeBeat } from '../config/home';
import { FAMILY_BEATS, HEALTH_CHATTER, KID } from '../config/family';
import { msg, t, type Params } from '../i18n';
import { clamp, fmtMoney } from '../util/format';
import { applyEffects, evalCond } from './plot';
import { WIFE_CONTACT, meet } from './relations';
import { nextFamilyBeat, owedHome, sendHome } from './family';
import type { Game } from './game';
import type { HomeAsk, HomeState, HomeText } from './types';

/**
 * The Home sub-plot: the chat with your wife, pinned in Messages (content in config/home.ts).
 *
 * She types her messages one after another — each lands a few game minutes after the previous
 * one. A question waits for your answer until its deadline; then the beat's `noReply` branch
 * happens. One conversation at a time: nothing new starts while she's typing or waiting.
 */

/** Story beats, and the family's (config/family.ts — started by sim/family.ts, and they can repeat). */
const BEAT_BY_ID = new Map([...BEATS, ...FAMILY_BEATS].map((b) => [b.id, b]));

/** Creates the chat on a new game, or on a save from before it existed. */
export function ensureHome(game: Game) {
  game.state.home ??= { thread: [], started: [], queue: [], outbox: [], answers: {}, seen: 0, lastTalk: -1e9, recent: [] };
}

/** Values for the placeholders in her texts and your replies. */
const vars = (): Params => ({ company: WIFE.company, city: msg(CITIES[START_CITY].name), kid: KID.name });

export const isAwake = (game: Game) => game.hour >= WIFE.awakeFrom && game.hour < WIFE.awakeTo;

/** She's typing, or waiting for your answer. */
const busy = (h: HomeState) => h.outbox.length > 0 || !!h.ask;

/** Game minutes she takes to type a message (by its length in the source text). */
const typingTime = (src: string) => clamp(Math.round(1 + src.length / 30), 1, 4);

function trim(h: HomeState) {
  if (h.thread.length > WIFE.keep) h.thread.splice(0, h.thread.length - WIFE.keep);
}

/** Queues her messages after whatever she's still typing. The last one carries `ask`. */
function say(game: Game, texts: string[], ask?: HomeAsk, pause = 0, p: Params = vars()) {
  const h = game.state.home!;
  let at = Math.max(game.state.minute, h.outbox.at(-1)?.at ?? 0) + pause;
  texts.forEach((src, i) => {
    at += typingTime(src);
    h.outbox.push({ at, text: msg(src, p), ...(ask && i === texts.length - 1 ? { ask } : {}) });
  });
  // A question with no lead-in text is asked at once.
  if (ask && !texts.length) h.ask = { ...ask, until: game.state.minute + ask.hours * 60 };
  game.changed();
}

/**
 * She starts a beat. Family beats bring amounts (`params`, in dollars) and the money they're
 * about (`fam`, a FamilyAsk id) — what “Send” in her chat pays.
 */
function startBeat(game: Game, b: HomeBeat, opt: { params?: Record<string, number>; fam?: number } = {}) {
  const h = game.state.home!;
  if (!h.started.includes(b.id)) h.started.push(b.id);
  h.lastTalk = game.state.minute;
  // Replies with an `if` are only offered when their condition holds right now.
  const p: Params = { ...vars(), ...Object.fromEntries(Object.entries(opt.params ?? {}).map(([k, v]) => [k, fmtMoney(v)])) };
  const replies = (b.replies ?? [])
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => !r.if || evalCond(game, r.if))
    .map(({ r, i }) => ({ label: msg(r.label, p), text: msg(r.text, p), t: i }));
  const ask = replies.length ? { beat: b.id, replies, hours: b.replyHours ?? WIFE.replyHours, ...(opt.fam !== undefined ? { fam: opt.fam } : {}) } : undefined;
  say(game, b.texts, ask, 0, p);
  if (b.onArrive) applyEffects(game, b.onArrive);
}

/** Every game minute: her messages land, an unanswered question runs out, due follow-ups start. */
export function tickHome(game: Game) {
  const h = game.state.home;
  if (!h) return;
  const now = game.state.minute;
  while (h.outbox.length && h.outbox[0].at <= now) {
    const o = h.outbox.shift()!;
    const m: HomeText = { id: game.nextId(), minute: now, from: 'her', text: o.text };
    h.thread.push(m);
    meet(game, WIFE_CONTACT);
    if (o.ask) h.ask = { ...o.ask, until: now + o.ask.hours * 60 };
    trim(h);
    game.emit({ type: 'text', id: m.id });
    game.changed();
  }
  if (h.ask?.until !== undefined && h.ask.until <= now) noAnswer(game);
  if (h.queue.length && !busy(h) && isAwake(game)) {
    const due = h.queue.filter((q) => q.at <= now).sort((a, z) => a.at - z.at)[0];
    if (due) {
      h.queue = h.queue.filter((q) => q !== due);
      const b = BEAT_BY_ID.get(due.key);
      if (b) startBeat(game, b);
      else if (import.meta.env?.DEV) console.warn(`Home chat: no beat “${due.key}” in config/home.ts`);
    }
  }
}

/** Hourly: start the first story beat whose condition holds — otherwise, now and then, small talk. */
export function hourlyHome(game: Game) {
  const h = game.state.home;
  if (!h || busy(h) || !isAwake(game)) return;
  const now = game.state.minute;
  if (now - h.lastTalk < WIFE.beatGapMinutes) return;
  for (const b of BEATS) {
    if (!b.when || h.started.includes(b.id) || h.queue.some((q) => q.key === b.id)) continue;
    if (evalCond(game, b.when)) {
      startBeat(game, b);
      return;
    }
  }
  // Then whatever's going on with the family's money (sim/family.ts).
  const fam = nextFamilyBeat(game);
  const fb = fam && BEAT_BY_ID.get(fam.key);
  if (fam && fb) {
    startBeat(game, fb, { params: fam.params, fam: fam.ask });
    return;
  }
  if (fam && import.meta.env?.DEV) console.warn(`Home chat: no beat “${fam.key}” in config/family.ts`);
  if (!CHATTER.length || now - h.lastTalk < WIFE.quietMinutes || !game.rng.chance(WIFE.chatterPerHour)) return;
  // Small talk: CHATTER, plus the lines for how she's doing right now (indexes after CHATTER's).
  const all = [...CHATTER.map((_, i) => i), ...HEALTH_CHATTER.flatMap((c, i) => (evalCond(game, c.if) ? [CHATTER.length + i] : []))];
  const fresh = all.filter((i) => !h.recent.includes(i));
  const i = game.rng.pick(fresh.length ? fresh : all);
  const keep = Math.min(8, CHATTER.length - 1);
  h.recent = keep > 0 ? [...h.recent, i].slice(-keep) : [];
  h.lastTalk = now;
  say(game, i < CHATTER.length ? CHATTER[i] : HEALTH_CHATTER[i - CHATTER.length].texts);
}

/** You answer her question with one of the offered replies. Returns a (translated) error, or undefined. */
export function answerHome(game: Game, index: number): string | undefined {
  const h = game.state.home;
  const ask = h?.ask;
  if (!h || !ask || ask.until === undefined) return t('She isn’t waiting for an answer.');
  const r = ask.replies[index];
  if (!r) return t('Unknown reply.');
  const def = BEAT_BY_ID.get(ask.beat)?.replies?.[r.t];
  // Money to the joint account: the business account has to cover it.
  const send = def?.effects?.find((e) => e.kind === 'sendHome');
  const amount = send?.kind === 'sendHome' ? Math.round(owedHome(game, ask.fam) * (send.share ?? 1)) : 0;
  if (amount > game.state.cash) return t('The business account can’t cover that: you have {amount}.', { amount: fmtMoney(Math.max(0, game.state.cash)) });
  const now = game.state.minute;
  h.ask = undefined;
  const m: HomeText = { id: game.nextId(), minute: now, from: 'me', text: r.text };
  h.thread.push(m);
  h.seen = Math.max(h.seen, m.id);
  h.answers[ask.beat] = r.t;
  h.lastTalk = now;
  trim(h);
  if (amount > 0) sendHome(game, amount);
  // She reads it, then types her answer.
  if (def?.answer?.length) say(game, def.answer, undefined, 1);
  if (def?.effects) applyEffects(game, def.effects.filter((e) => e.kind !== 'sendHome'));
  game.changed();
  return undefined;
}

/** The deadline passed without an answer. */
function noAnswer(game: Game) {
  const h = game.state.home!;
  const ask = h.ask!;
  h.ask = undefined;
  h.answers[ask.beat] = -1;
  const no = BEAT_BY_ID.get(ask.beat)?.noReply;
  if (no?.answer?.length) say(game, no.answer);
  if (no?.effects) applyEffects(game, no.effects);
  game.changed();
}

/** Her messages you haven't seen yet. */
export function homeUnread(game: Game): number {
  const h = game.state.home;
  return h ? h.thread.filter((m) => m.from === 'her' && m.id > h.seen).length : 0;
}

/** She's typing right now. */
export const homeTyping = (game: Game) => !!game.state.home?.outbox.length;

/** The chat is on screen: everything in it has been seen. */
export function markHomeSeen(game: Game) {
  const h = game.state.home;
  const last = h?.thread.at(-1);
  if (h && last && last.id > h.seen) h.seen = last.id;
}
