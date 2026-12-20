import { START_CITY } from '../config/cities';
import { ORDERS, ORDER_BY_ID, type StoryOrder } from '../config/orders';
import type { StoryEffect } from '../config/story';
import type { Params } from '../i18n';
import { fmtMoney, fmtTime, hashHue } from '../util/format';
import { dropAsk } from './home';
import { durText, fill, removeInquiry } from './inquiries';
import { applyEffects, evalCond, tickPlot } from './plot';
import { planOut } from './schedule';
import type { Game } from './game';
import type { Inquiry } from './types';

/**
 * Story orders (content in config/orders.ts): requests the story sends to your Messages, for one
 * person by name and for somewhere that isn't yours. They're ordinary inquiries with a `story` id;
 * what you do about one (accept, decline, or nothing) applies the order's effects.
 */

/** Orders share the story emails' list of what has already been sent. */
const doneKey = (id: string) => `order:${id}`;

/** Every game hour: the first order that's due arrives, if she can make it and you're open for business. */
export function tickOrders(game: Game) {
  const s = game.state;
  const done = (s.storyDone ??= []);
  for (const o of ORDERS) {
    if (done.includes(doneKey(o.id)) || !evalCond(game, o.when)) continue;
    const c = s.companions.find((x) => x.storyId === o.wants);
    const city = o.city ?? START_CITY;
    if (!c || c.cityId !== city || s.cities[city].layLow) continue;
    const start = (Math.floor(s.minute / 1440) + 1) * 1440 + o.hour * 60;
    if (!planOut(game, c, start, start + o.durationH * 60).ok) continue;
    done.push(doneKey(o.id));
    send(game, o, city, start);
    return;
  }
}

function send(game: Game, o: StoryOrder, cityId: string, start: number) {
  const s = game.state;
  const vars: Params = { time: fmtTime(start), dur: durText(o.durationH), budget: fmtMoney(o.budget) };
  s.inquiries.push({
    id: game.nextId(),
    cityId,
    platformId: 'organic',
    createdAt: s.minute,
    expiresAt: Math.min(s.minute + o.answerHours * 60, start - 10),
    handle: o.handle,
    accountAgeDays: 0,
    verifiedBadge: false,
    references: 0,
    regular: false,
    message: fill(o.text, vars),
    msgT: o.text,
    msgV: vars,
    requestedStart: start,
    durationH: o.durationH,
    budget: o.budget,
    tier: o.tier,
    trueType: 'real',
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
    hue: hashHue(o.handle),
    story: o.id,
    place: o.place,
  });
  s.stats.inquiries++;
  game.emit({ type: 'inquiry', cityId });
  if (o.onArrive) applyEffects(game, o.onArrive);
  game.changed();
}

/** You answered a story order, or it ran out: what that does. (The inquiry itself is already gone.) */
export function orderAnswered(game: Game, inq: Inquiry, how: 'accept' | 'decline' | 'expire') {
  const o = inq.story ? ORDER_BY_ID.get(inq.story) : undefined;
  if (!o) return;
  if (o.beat) dropAsk(game, o.beat);
  const fx: StoryEffect[] | undefined = how === 'accept' ? o.onAccept : how === 'decline' ? o.onDecline : o.onExpire;
  if (fx) applyEffects(game, fx, undefined, how === 'expire' ? 'event' : 'decision');
  tickPlot(game);
}

/** The `declineOrder` story effect: you turn it down somewhere other than in its own conversation. */
export function declineOrder(game: Game, id: string) {
  const inq = game.state.inquiries.find((i) => i.story === id);
  if (!inq) return;
  removeInquiry(game, inq.id);
  orderAnswered(game, inq, 'decline');
}
