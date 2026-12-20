import type { Tier } from '../sim/types';
import type { Cond } from './plot';
import type { StoryEffect } from './story';

/**
 * Story orders — booking requests the story sends to your Messages (sim/orders.ts runs them).
 *
 * They look like any other client's, and you answer them the same way: accept and book, decline, or
 * let them run out. What's different:
 *   • they ask for one person by name (`wants`: a companion who's in the story — Ruby), and nobody
 *     else can take them;
 *   • they're for somewhere that isn't yours (`place`: the client's hotel), so no room is needed;
 *   • the front desk leaves them to you, and the client can't be asked for ID or a deposit;
 *   • each comes once, and every answer has `effects`.
 * An order waits until she's free at that hour and you aren't laying low.
 *
 * `text` is the client's message, with the client-message placeholders ({time}, {dur}, {budget}).
 */
export interface StoryOrder {
  id: string;
  /** Arrives the first time this holds (checked every game hour). */
  when: Cond;
  /** The companion they ask for: her story character's id. */
  wants: string;
  /** How the client signs. A name: never translated. */
  handle: string;
  text: string;
  /** Where it is. A name: never translated. */
  place: string;
  /** Default: Rustport. */
  city?: string;
  /** They want the next day, at this hour. */
  hour: number;
  durationH: number;
  budget: number;
  tier: Tier;
  /** Game hours before they give up on you. */
  answerHours: number;
  /** Her chat beat about it (config/ruby.ts): once you've decided, she stops waiting for an answer. */
  beat?: string;
  onArrive?: StoryEffect[];
  onAccept?: StoryEffect[];
  onDecline?: StoryEffect[];
  /** You never answered. */
  onExpire?: StoryEffect[];
}

export const ORDERS: StoryOrder[] = [
  {
    // The man from that morning at Rustport House (docs/STORY_RUSTPORT.md, sections 1a and 4). You have to
    // choose her over a lot of money before she tells you she did the same for you.
    id: 'that-client',
    when: { all: [{ chapterDone: 'ch1' }, { works: 'ruby' }, { day: 8 }, { time: [18, 22] }, { not: { received: 'ruby-pages' } }] },
    wants: 'ruby',
    handle: 'S.',
    text: 'Ruby. Nobody else. Rustport House, room 512, tomorrow at {time}, for {dur}. {budget}, and no questions about my name.',
    place: 'Rustport House',
    hour: 9,
    durationH: 3,
    budget: 5000,
    tier: 2,
    answerHours: 7,
    beat: 'that-client',
    onArrive: [
      { kind: 'flag', flag: 'that-client-wrote' },
      { kind: 'think', key: 'that-client' },
      { kind: 'text', key: 'that-client', delayHours: 0.1 },
    ],
    onAccept: [
      { kind: 'flag', flag: 'took-that-client' },
      { kind: 'trust', who: 'ruby', amount: -25 },
      { kind: 'morale', who: 'ruby', amount: -15 },
      { kind: 'text', key: 'that-client-yes', delayHours: 0.3 },
      { kind: 'journal', text: 'You booked Ruby with the client she’d said no to.' },
    ],
    onDecline: [
      { kind: 'flag', flag: 'refused-that-client' },
      { kind: 'trust', who: 'ruby', amount: 15 },
      { kind: 'journal', text: 'You turned down $5,000 because Ruby said no.' },
    ],
    onExpire: [
      { kind: 'flag', flag: 'refused-that-client' },
      { kind: 'trust', who: 'ruby', amount: 7 },
      { kind: 'journal', text: 'You never answered the client who asked for Ruby. He took his $5,000 somewhere else.' },
    ],
  },
];

export const ORDER_BY_ID = new Map(ORDERS.map((o) => [o.id, o]));
