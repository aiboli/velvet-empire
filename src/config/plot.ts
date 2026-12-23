import { N_ } from '../i18n';
import type { StaffRole } from '../sim/types';
import type { StoryEffect } from './story';

/**
 * The plot system.
 *
 * The main story is a sequence of CHAPTERS. Each chapter has OBJECTIVES (shown in the
 * Casebook app); when every required objective is resolved, the chapter's `next` rules pick
 * the following chapter — or an ENDING. Story emails (config/story.ts) are the beats inside
 * chapters: they arrive when their `when` condition holds and their replies set flags, change
 * trust with CHARACTERS, move money and so on. Everything branches on the same conditions.
 *
 * The story is written from docs/STORY_RUSTPORT.md: Velma's little black book, and everyone in
 * Rustport who wants it, in three chapters and a Crossroads where you decide who gets it.
 *
 * The story follows the theme song, "Welcome to Rustport" (src/music/): each chapter is a part of
 * the song, opened by one of its lines (`epigraph`), and its images run through the writing —
 *   Verse 1        your name painted on dockside steel; the cranes that know your plan; the tide
 *                  that takes your hand                              → Chapter 1, Your Name on Steel
 *   Verse 2        torn nets and who takes the bait; the arrow that's flown; cheating death with a
 *                  midnight laugh                                    → Chapter 2, Torn Nets
 *   Pre-chorus 2   fog that comes low and burns off; a heart that shakes and talks → the heat, and
 *                  what you tell her at the kitchen table
 *   Bridge         every broken thing here learns to keep time        → the Crossroads
 *   Pre-chorus 3   death knocks twice and we let him wait              → Chapter 3, Pier Nine
 *                  another borrowed night → the last night of every ending (config/endings.ts)
 *   Chorus         stay for the weather, stay for the trouble; lose your way here and you'll find
 *                  me double — the double life at the heart of it all.
 * Velma is the song's voice: she brought you here and signs off with it.
 */

export const STORY_TITLE = 'The Rousseau Inheritance';

/** A condition on the game and story. Combine with all / any / not. */
export type Cond =
  | { all: Cond[] }
  | { any: Cond[] }
  | { not: Cond }
  | { flag: string }
  | { goal: string }
  /** The current chapter is this one. */
  | { chapter: string }
  | { chapterDone: string }
  /** At least this many game hours since the current chapter began. */
  | { hoursInChapter: number }
  /**
   * This many hours or fewer are left to the current chapter's deadline (Chapter.deadline); 0: it has
   * passed; a negative number: it passed at least that many hours ago (−48: two days ago).
   */
  | { deadline: number }
  /** The clock has reached this day (and hour). */
  | { day: number; hour?: number }
  /** The hour is from the first up to (not including) the second, e.g. [17, 21] or [23, 4] — on a weekday only, if you like. */
  | { time: [number, number]; weekday?: true }
  | { cash: number }
  | { served: number }
  | { venues: number }
  | { unlocked: string }
  | { rep: number; city?: string }
  /** Police heat has reached this much in the city — or, without `city`, in any city. */
  | { heat: number; city?: string }
  | { trust: string; atLeast?: number; below?: number }
  /** A story email's payment request was paid / missed. */
  | { paid: string }
  | { missed: string }
  /** A story email was answered (optionally with a specific reply, by its index in config). */
  | { replied: string; choice?: number }
  | { received: string }
  | { objective: string }
  /** Police busts and raids so far, in all cities. */
  | { busts: number }
  /** You employ at least one support staff member in this role. */
  | { hired: StaffRole }
  /** A story variable (changed by `var` effects, e.g. the wife's `suspicion`) is in this range. */
  | { var: string; atLeast?: number; below?: number }
  /** You have met this person: they're on your Relationships map (config/relationships.ts). */
  | { met: string }
  /** A Home chat beat (config/home.ts) has started. */
  | { texted: string }
  /** You answered a Home chat beat — optionally with a specific reply (its index in config; −1 = you never answered). */
  | { answered: string; choice?: number }
  /** The story has reached an ending (any of them). */
  | { ended: true }
  /** You chose this way out at the Crossroads (config/endings.ts CROSSROADS) and it hasn't played out yet: your last day. */
  | { exit: string }
  /** Your companions' morale, on average, is at least this (0–100; false with no companions). */
  | { morale: number }
  /** A phone call (config/calls.ts) happened — optionally with a specific answer (its option's index; −1 = you said nothing). */
  | { called: string; choice?: number }
  /**
   * How things stand at home (config/family.ts): behind on a bill · the health insurance has lapsed ·
   * your son is home from daycare · the car was taken · the power is off · the bank took the house.
   */
  | { family: FamilyCheck }
  /** This story character still works for you (a companion who's in the story — Ruby). */
  | { works: string };

export type FamilyCheck = 'behind' | 'uninsured' | 'kidHome' | 'carGone' | 'powerOff' | 'foreclosed';

export interface Character {
  id: string;
  name: string;
  role: string;
  hue: number;
  /** Starting trust, −100 (enemy) to 100 (ally). */
  trust: number;
  blurb: string;
}

/**
 * The story's people. Ruby is also one of your companions (the one you start with, `storyId` on
 * her companion): her trust follows how you treat her (COMPANION_TRUST), and `{ works: 'ruby' }`
 * says whether she's still with you.
 */
export const CHARACTERS: Character[] = [
  { id: 'velma', name: 'Velma Rousseau', role: 'Your predecessor', hue: 300, trust: 50, blurb: 'Ran the business for twenty years, then “retired” to a beach. You’ve only ever heard her voice. Still knows everyone.' },
  { id: 'ruby', name: 'Ruby', role: 'Companion at Unit 4B', hue: 170, trust: 25, blurb: 'Velma’s best, by Velma’s own account. Put in a word for you, and changes the subject when you ask why. Knows the regulars, the back stairs and more than she lets on.' },
  { id: 'sorrel', name: 'Aurelio Sorrel', role: 'Loan shark · Sorrel & Sons', hue: 20, trust: 0, blurb: 'Polite, patient, and never, ever forgets a debt.' },
  { id: 'calloway', name: 'Det. Rhea Calloway', role: 'Rustport PD, Vice', hue: 215, trust: 0, blurb: 'Wants a quiet city and a clean desk. Pragmatic — up to a point.' },
  { id: 'nina', name: 'Nina Sol', role: 'Reporter, The Nightly Herald', hue: 350, trust: 10, blurb: 'Chasing the biggest story of her career, and not fussy about whose career it ends.' },
  { id: 'purdy', name: 'Dale Purdy', role: 'Rustport City Council', hue: 45, trust: 0, blurb: 'Believes in public service, especially when the public pays.' },
];

/**
 * How a companion who is also a story character (Ruby) comes to trust you — by how you treat her.
 * Each morning at 06:00 her morale moves it; the actions add or take away at once.
 */
export const COMPANION_TRUST = {
  /** Morning: morale at least this → trust +up. */
  high: 70,
  up: 2,
  /** Morning: morale at most this → trust −down. */
  low: 35,
  down: 3,
  bonus: 5,
  raise: 2,
  lowerCut: -8,
  /** Picked up by the police in a sting or a raid. */
  detained: -5,
};

export interface Objective {
  id: string;
  text: string;
  /** Completes when this holds. */
  done: Cond;
  /** Fails when this holds (checked after `done`). */
  fail?: Cond;
  /** Optional objectives never hold up the chapter. */
  optional?: boolean;
}

export interface Chapter {
  id: string;
  title: string;
  /** Shown on the chapter title card and in the Casebook. */
  blurb: string;
  /** A line from the theme song, “Welcome to Rustport”, over the title card. */
  epigraph?: string;
  objectives: Objective[];
  onStart?: StoryEffect[];
  /**
   * A midnight the chapter runs up to: the end of the first Friday at least `after` hours after the
   * chapter began. Conditions count down to it with `{ deadline }`; emails name its day with {friday}.
   */
  deadline?: { weekday: 'Fri'; after: number };
  /**
   * The first rule whose `if` holds decides what comes next: another chapter, an ending, or the
   * Crossroads (you choose your way out from the ones you've earned — config/endings.ts).
   */
  next: { if?: Cond; chapter?: string; ending?: string; crossroads?: true }[];
}

/** Sorrel's people know your face: it has been at his table, or in the Herald (docs/STORY_RUSTPORT.md, section 1b). */
export const SORREL_SAW_YOU: Cond = { any: [{ flag: 'seen-sorrel' }, { flag: 'seen-nina' }] };

/**
 * His sons look for Velma's book in Unit 4B once you've lied to him about it, stalled or gone to war
 * (config/ruby.ts `ruby-4b`). They don't find it. They take the business card from the pocket of your
 * coat instead (flag `card-gone`), and that's how Silvio finds your wife (config/home.ts `pickup-man`).
 */
export const SORREL_SEARCHES: Cond = {
  all: [
    { chapter: 'ch2' },
    { any: [{ flag: 'denied-book' }, { flag: 'stalled-sorrel' }, { flag: 'sorrel-war' }] },
    { hoursInChapter: 24 },
    { not: { any: [{ flag: 'sorrel-partner' }, { flag: 'sorrel-arrested' }] } },
  ],
};

/**
 * Sorrel's sons know where you live: they've seen your face, or Silvio has been to your son's daycare
 * (or the playground) with your card. Otherwise all they have is Ruby.
 */
export const SORREL_KNOWS_HOME: Cond = { any: [SORREL_SAW_YOU, { texted: 'pickup-man' }, { texted: 'playground-man' }] };

export const CHAPTERS: Chapter[] = [
  {
    id: 'ch1',
    title: 'Your Name on Steel',
    epigraph: 'Down by the docks, I saw your name, painted on steel, half-rusted frame',
    blurb: 'You called Velma Rousseau for a loan. She gave you her business instead: one apartment down by the docks, one companion, a name for you already painted on the sign. Then she left for a beach, and left you everything else.',
    objectives: [
      { id: 'c1-velma', text: 'Answer Velma’s letter (Vmail)', done: { replied: 'prologue' } },
      { id: 'c1-client', text: 'Serve your first client', done: { goal: 'first-client' } },
      {
        // Ruby brings it after your first night (config/story.ts ruby-book), or leaves it behind if
        // she's gone by then (config/thoughts.ts book-left); you find the torn pages a day or two
        // later (torn-pages).
        id: 'c1-book',
        text: 'Go through the book Velma left you',
        done: { flag: 'torn-pages' },
      },
      { id: 'c1-sorrel', text: 'Deal with Sorrel’s demand — pay by the deadline, or don’t', done: { any: [{ paid: 'sorrel-debt' }, { missed: 'sorrel-debt' }] } },
      {
        id: 'c1-calloway',
        text: 'Come to terms with Detective Calloway',
        optional: true,
        done: { flag: 'met-calloway' },
        fail: { any: [{ flag: 'snubbed-calloway' }, { flag: 'lawyered-calloway' }] },
      },
    ],
    next: [{ chapter: 'ch2' }],
  },
  {
    id: 'ch2',
    title: 'Torn Nets',
    epigraph: 'Casting torn nets, who’ll take the bait?',
    blurb: 'Rustport is starting to notice you, and what Velma left you. A loan shark, a detective, a newspaper, a councilman: everyone’s casting a net for the same little black book. Every net here is torn somewhere. Mind which one you swim into.',
    objectives: [
      { id: 'c2-venue', text: 'Run two venues', done: { venues: 2 } },
      { id: 'c2-rep', text: 'Reach 40 reputation in Rustport', done: { rep: 40, city: 'rustport' } },
      {
        id: 'c2-sorrel',
        text: 'Find out what Velma owed Sorrel',
        done: { any: [{ replied: 'sorrel-principal' }, { replied: 'sorrel-final' }, { paid: 'sorrel-final' }, { missed: 'sorrel-final' }] },
      },
      // The last to fall: the Herald's front page, once the others are done and it's Day 16 (config/story.ts nina-front).
      { id: 'c2-velma', text: 'Find out what Rustport is saying about Velma', done: { received: 'nina-front' } },
      {
        // Ruby has them (config/story.ts ruby-pages).
        id: 'c2-pages',
        text: 'Get back the pages torn from Velma’s book',
        optional: true,
        done: { flag: 'has-pages' },
        fail: { all: [{ not: { works: 'ruby' } }, { not: { texted: 'ruby-gives' } }] },
      },
      { id: 'c2-herald', text: 'Answer the Herald’s interview request', optional: true, done: { replied: 'herald-interview' } },
    ],
    next: [{ chapter: 'ch3' }],
  },
  {
    id: 'ch3',
    title: 'Pier Nine',
    epigraph: 'Death knocks twice, but we let him wait',
    blurb: 'The whole harbour knows there’s a book now, and who must have it. Sorrel has named a day: Friday, midnight, Pier Nine. Until then, everyone in Rustport is going to be very reasonable.',
    // Friday, midnight: what Sorrel wants, when he wants it. Never less than four days away.
    deadline: { weekday: 'Fri', after: 96 },
    objectives: [
      { id: 'c3-sorrel', text: 'Hear what Sorrel wants for the book', done: { any: [{ replied: 'sorrel-ultimatum' }, { all: [{ received: 'sorrel-ultimatum' }, { deadline: 30 }] }] } },
      { id: 'c3-calloway', text: 'Hear what Calloway is offering', done: { any: [{ called: 'calloway-deal' }, { deadline: 30 }] } },
      // The last to fall, on the Thursday evening: then the Crossroads, with a day left to choose in.
      { id: 'c3-offers', text: 'Hear everyone out before Friday', done: { deadline: 30 } },
      {
        id: 'c3-velma',
        text: 'Find out where Velma really is',
        optional: true,
        done: { received: 'velma-boat' },
        fail: { any: [{ called: 'velma-payphone', choice: 2 }, { called: 'velma-dime', choice: 2 }] },
      },
      { id: 'c3-nina', text: 'Hear what Nina would do with the book', optional: true, done: { replied: 'nina-offer' } },
    ],
    // Who gets the book (config/endings.ts CROSSROADS).
    next: [{ crossroads: true }],
  },
];

// Endings live in config/endings.ts (they're long); re-exported here for the story code.
export { ENDINGS, ROUTES, type Ending, type Route } from './endings';

export function trustLabel(t: number): [string, string] {
  // Labels are English source text: show them with t().
  if (t >= 60) return [N_('Ally'), 'ally'];
  if (t >= 25) return [N_('Friendly'), 'friendly'];
  if (t > -25) return [N_('Neutral'), 'neutral'];
  if (t > -60) return [N_('Hostile'), 'hostile'];
  return [N_('Enemy'), 'enemy'];
}
