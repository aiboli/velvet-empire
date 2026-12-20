import { CITIES, START_CITY } from '../config/cities';
import { BEATS, CHATTER, WIFE, type HomeBeat } from '../config/home';
import { FAMILY_BEATS, HEALTH_CHATTER, KID } from '../config/family';
import { RUBY, RUBY_BEATS } from '../config/ruby';
import { msg, t, type Params } from '../i18n';
import { clamp, fmtMoney } from '../util/format';
import { CHAT_IDS, chatOfBeat, chatState } from './chats';
import { applyEffects, evalCond } from './plot';
import { WIFE_CONTACT, meet } from './relations';
import { nextFamilyBeat, owedHome, sendHome } from './family';
import type { Game } from './game';
import type { ChatId, HomeAsk, HomeState, HomeText } from './types';

/**
 * The chats on your phone with people who text as themselves: your wife (the Home sub-plot, content in
 * config/home.ts) and Ruby (config/ruby.ts). Your wife's also carries small talk and the family's
 * money; otherwise the two work alike.
 *
 * She types her messages one after another — each lands a few game minutes after the previous
 * one. A question waits for your answer until its deadline; then the beat's `noReply` branch
 * happens. One conversation at a time: nothing new starts while she's typing or waiting.
 */

/** Story beats, and the family's (config/family.ts — started by sim/family.ts, and they can repeat). */
const BEAT_BY_ID = new Map([...BEATS, ...FAMILY_BEATS, ...RUBY_BEATS].map((b) => [b.id, b]));

/** The hours each of them texts, how long they wait, how much of the thread is kept. */
const SETTINGS = { wife: WIFE, ruby: RUBY };

const emptyChat = (): HomeState => ({ thread: [], started: [], queue: [], outbox: [], answers: {}, seen: 0, lastTalk: -1e9, recent: [] });

/** Creates the chats on a new game, or on a save from before they existed. */
export function ensureHome(game: Game) {
  const s = game.state;
  s.home ??= emptyChat();
  (s.chats ??= {}).ruby ??= emptyChat();
}

/** Values for the placeholders in her texts and your replies. */
const vars = (): Params => ({ company: WIFE.company, city: msg(CITIES[START_CITY].name), kid: KID.name });

export function isAwake(game: Game, who: ChatId = 'wife') {
  const { awakeFrom: from, awakeTo: to } = SETTINGS[who];
  return from < to ? game.hour >= from && game.hour < to : game.hour >= from || game.hour < to;
}

/** Ruby, as one of your companions — as long as she works for you. */
const ruby = (game: Game) => game.state.companions.find((c) => c.storyId === 'ruby');

/** Free to start a conversation: awake, and in Ruby's case not with a client or in a cell. */
function canText(game: Game, who: ChatId) {
  if (!isAwake(game, who)) return false;
  if (who === 'wife') return true;
  const c = ruby(game);
  return !!c && c.unavailableReason !== 'detained' && !game.state.bookings.some((b) => b.status === 'active' && b.companionId === c.id);
}

/** She's typing, or waiting for your answer. */
const busy = (h: HomeState) => h.outbox.length > 0 || !!h.ask;

/** Game minutes she takes to type a message (by its length in the source text). */
const typingTime = (src: string) => clamp(Math.round(1 + src.length / 30), 1, 4);

function trim(h: HomeState, who: ChatId) {
  const { keep } = SETTINGS[who];
  if (h.thread.length > keep) h.thread.splice(0, h.thread.length - keep);
}

/** Queues her messages after whatever she's still typing. The last one carries `ask`. */
function say(game: Game, who: ChatId, texts: string[], ask?: HomeAsk, pause = 0, p: Params = vars()) {
  const h = chatState(game.state, who)!;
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
function startBeat(game: Game, who: ChatId, b: HomeBeat, opt: { params?: Record<string, number>; fam?: number } = {}) {
  const h = chatState(game.state, who)!;
  if (!h.started.includes(b.id)) h.started.push(b.id);
  h.lastTalk = game.state.minute;
  // Replies with an `if` are only offered when their condition holds right now.
  const p: Params = { ...vars(), ...Object.fromEntries(Object.entries(opt.params ?? {}).map(([k, v]) => [k, fmtMoney(v)])) };
  const replies = (b.replies ?? [])
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => !r.if || evalCond(game, r.if))
    .map(({ r, i }) => ({ label: msg(r.label, p), text: msg(r.text, p), t: i }));
  const ask = replies.length ? { beat: b.id, replies, hours: b.replyHours ?? SETTINGS[who].replyHours, ...(opt.fam !== undefined ? { fam: opt.fam } : {}) } : undefined;
  say(game, who, b.texts, ask, 0, p);
  if (b.onArrive) applyEffects(game, b.onArrive);
}

/** Every game minute: her messages land, an unanswered question runs out, due follow-ups start. */
export function tickHome(game: Game) {
  for (const who of CHAT_IDS) tickChat(game, who);
}

function tickChat(game: Game, who: ChatId) {
  const h = chatState(game.state, who);
  if (!h) return;
  if (who === 'ruby' && !ruby(game)) {
    // She's gone: what she was typing never arrives, and nothing waits for an answer.
    if (busy(h) || h.queue.length) {
      h.outbox = [];
      h.queue = [];
      h.ask = undefined;
      game.changed();
    }
    return;
  }
  const now = game.state.minute;
  while (h.outbox.length && h.outbox[0].at <= now) {
    const o = h.outbox.shift()!;
    const m: HomeText = { id: game.nextId(), minute: now, from: 'her', text: o.text };
    h.thread.push(m);
    meet(game, who === 'wife' ? WIFE_CONTACT : who);
    if (o.ask) h.ask = { ...o.ask, until: now + o.ask.hours * 60 };
    trim(h, who);
    game.emit({ type: 'text', who, id: m.id });
    game.changed();
  }
  if (h.ask?.until !== undefined && h.ask.until <= now) noAnswer(game, who);
  if (h.queue.length && !busy(h) && canText(game, who)) {
    const due = h.queue.filter((q) => q.at <= now).sort((a, z) => a.at - z.at)[0];
    if (due) {
      h.queue = h.queue.filter((q) => q !== due);
      const b = BEAT_BY_ID.get(due.key);
      if (b) startBeat(game, who, b);
      else if (import.meta.env?.DEV) console.warn(`Chats: no beat “${due.key}” in config/home.ts or config/ruby.ts`);
    }
  }
}

/** Hourly: each of them starts the first story beat whose condition holds. */
export function hourlyHome(game: Game) {
  nextBeat(game, 'ruby', RUBY_BEATS);
  if (!nextBeat(game, 'wife', BEATS)) hourlyWife(game);
}

/** Starts the first beat that's due. True when she has something to say, or can't talk right now. */
function nextBeat(game: Game, who: ChatId, beats: readonly HomeBeat[]): boolean {
  const h = chatState(game.state, who);
  if (!h || busy(h) || !canText(game, who)) return true;
  if (game.state.minute - h.lastTalk < SETTINGS[who].beatGapMinutes) return true;
  const b = beats.find((x) => x.when && !h.started.includes(x.id) && !h.queue.some((q) => q.key === x.id) && evalCond(game, x.when));
  if (b) startBeat(game, who, b);
  return !!b;
}

/** Nothing new in your wife's story: the family's money — otherwise, now and then, small talk. */
function hourlyWife(game: Game) {
  const h = game.state.home!;
  const now = game.state.minute;
  // Whatever's going on with the family's money (sim/family.ts).
  const fam = nextFamilyBeat(game);
  const fb = fam && BEAT_BY_ID.get(fam.key);
  if (fam && fb) {
    startBeat(game, 'wife', fb, { params: fam.params, fam: fam.ask });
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
  say(game, 'wife', i < CHATTER.length ? CHATTER[i] : HEALTH_CHATTER[i - CHATTER.length].texts);
}

/** You answer her question with one of the offered replies. Returns a (translated) error, or undefined. */
export function answerHome(game: Game, index: number, who: ChatId = 'wife'): string | undefined {
  const h = chatState(game.state, who);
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
  trim(h, who);
  if (amount > 0) sendHome(game, amount);
  // She reads it, then types her answer.
  if (def?.answer?.length) say(game, who, def.answer, undefined, 1);
  if (def?.effects) applyEffects(game, def.effects.filter((e) => e.kind !== 'sendHome'));
  game.changed();
  return undefined;
}

/** The deadline passed without an answer. */
function noAnswer(game: Game, who: ChatId) {
  const h = chatState(game.state, who)!;
  const ask = h.ask!;
  h.ask = undefined;
  h.answers[ask.beat] = -1;
  const no = BEAT_BY_ID.get(ask.beat)?.noReply;
  if (no?.answer?.length) say(game, who, no.answer);
  if (no?.effects) applyEffects(game, no.effects);
  game.changed();
}

/** The question was settled some other way (a story order you answered yourself): she stops waiting, or never asks. */
export function dropAsk(game: Game, beat: string) {
  const h = chatState(game.state, chatOfBeat(beat));
  if (!h) return;
  h.queue = h.queue.filter((q) => q.key !== beat);
  if (h.ask?.beat === beat) h.ask = undefined;
  for (const o of h.outbox) if (o.ask?.beat === beat) o.ask = undefined;
}

/** Her messages you haven't seen yet. */
export function homeUnread(game: Game, who: ChatId = 'wife'): number {
  const h = chatState(game.state, who);
  return h ? h.thread.filter((m) => m.from === 'her' && m.id > h.seen).length : 0;
}

/** She's typing right now. */
export const homeTyping = (game: Game, who: ChatId = 'wife') => !!chatState(game.state, who)?.outbox.length;

/** Messages you haven't seen yet, in all the chats. */
export const chatsUnread = (game: Game) => CHAT_IDS.reduce((sum, who) => sum + homeUnread(game, who), 0);

/** The chat is on screen: everything in it has been seen. */
export function markHomeSeen(game: Game, who: ChatId = 'wife') {
  const h = chatState(game.state, who);
  const last = h?.thread.at(-1);
  if (h && last && last.id > h.seen) h.seen = last.id;
}
