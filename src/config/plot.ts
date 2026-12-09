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
 * ⚠ DEMO STORY — "The Rousseau Inheritance": three chapters written to exercise the whole system.
 * Replace with the real main story.
 *
 * The story follows the theme song, "Welcome to Rustport" (src/music/): each chapter is a part of
 * the song, opened by one of its lines (`epigraph`), and its images run through the writing —
 *   Verse 1        your name painted on dockside steel; the cranes that know your plan; the tide
 *                  that takes your hand                              → Chapter 1, Your Name on Steel
 *   Verse 2        torn nets and who takes the bait; the arrow that's flown; cheating death with a
 *                  midnight laugh                                    → Chapter 2, Torn Nets
 *   Pre-chorus 2   fog that comes low and burns off; a heart that shakes and talks → Chapter 3
 *   Bridge         every broken thing here learns to keep time        → the Crossroads
 *   Pre-chorus 3   death knocks twice and we let him wait; another borrowed night → the fates and
 *                  the last night of every ending (config/endings.ts)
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
  /** The clock has reached this day (and hour). */
  | { day: number; hour?: number }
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
  /** Your companions' morale, on average, is at least this (0–100; false with no companions). */
  | { morale: number }
  /** A phone call (config/calls.ts) happened — optionally with a specific answer (its option's index; −1 = you said nothing). */
  | { called: string; choice?: number }
  /**
   * How things stand at home (config/family.ts): behind on a bill · the health insurance has lapsed ·
   * your son is home from daycare · the car was taken · the power is off · the bank took the house.
   */
  | { family: FamilyCheck };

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

export const CHARACTERS: Character[] = [
  { id: 'velma', name: 'Velma Rousseau', role: 'Your predecessor', hue: 300, trust: 50, blurb: 'Ran the business for twenty years, then “retired” to a beach. Still knows everyone.' },
  { id: 'sorrel', name: 'Aurelio Sorrel', role: 'Loan shark · Sorrel & Sons', hue: 20, trust: 0, blurb: 'Polite, patient, and never, ever forgets a debt.' },
  { id: 'calloway', name: 'Det. Rhea Calloway', role: 'Rustport PD, Vice', hue: 215, trust: 0, blurb: 'Wants a quiet city and a clean desk. Pragmatic — up to a point.' },
  { id: 'nina', name: 'Nina Sol', role: 'Reporter, The Nightly Herald', hue: 350, trust: 10, blurb: 'Chasing the biggest story of her career, and not fussy about whose career it ends.' },
  { id: 'purdy', name: 'Dale Purdy', role: 'Rustport City Council', hue: 45, trust: 0, blurb: 'Believes in public service, especially when the public pays.' },
  { id: 'countess', name: 'The Countess', role: 'Lumen City high society', hue: 280, trust: 0, blurb: 'Nobody knows her real name. Everybody knows her parties.' },
];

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
   * The first rule whose `if` holds decides what comes next: another chapter, an ending, or the
   * Crossroads (you choose your way out from the ones you've earned — config/endings.ts).
   */
  next: { if?: Cond; chapter?: string; ending?: string; crossroads?: true }[];
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'ch1',
    title: 'Your Name on Steel',
    epigraph: 'Down by the docks, I saw your name, painted on steel, half-rusted frame',
    blurb: 'Velma Rousseau has retired and left you her business down by the docks, your name already painted on the sign: one apartment, one companion — and a few debts she forgot to mention.',
    objectives: [
      { id: 'c1-velma', text: 'Answer Velma’s letter (Vmail)', done: { replied: 'prologue' } },
      { id: 'c1-client', text: 'Serve your first client', done: { goal: 'first-client' } },
      { id: 'c1-sorrel', text: 'Deal with Sorrel’s demand — pay by the deadline, or don’t', done: { any: [{ paid: 'sorrel-debt' }, { missed: 'sorrel-debt' }] } },
      {
        id: 'c1-calloway',
        text: 'Meet Detective Calloway',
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
    blurb: 'Rustport is starting to notice you. Everyone who makes money from Rustport is casting a net — a loan shark, a detective, a newspaper. Every net here is torn somewhere. Mind which one you swim into.',
    objectives: [
      { id: 'c2-venue', text: 'Run two venues', done: { venues: 2 } },
      { id: 'c2-rep', text: 'Reach 40 reputation in Rustport', done: { rep: 40, city: 'rustport' } },
      { id: 'c2-sorrel', text: 'Settle things with Sorrel for good', done: { flag: 'sorrel-resolved' } },
      { id: 'c2-herald', text: 'Answer the Herald’s interview request', optional: true, done: { replied: 'herald-interview' } },
    ],
    next: [{ chapter: 'ch3' }],
  },
  {
    id: 'ch3',
    title: 'Fog Over Lumen',
    epigraph: 'Fog comes low, then it burns right off',
    blurb: 'Lumen City is bigger, brighter and richer — and it belongs to a woman everyone calls the Countess. Her fog comes in low over the towers every night. Sooner or later, it burns off.',
    objectives: [
      { id: 'c3-lumen', text: 'Expand into Lumen City', done: { unlocked: 'lumen' } },
      { id: 'c3-gala', text: 'Attend the Countess’s gala', optional: true, done: { flag: 'attended-gala' }, fail: { flag: 'skipped-gala' } },
      { id: 'c3-side', text: 'Decide who to trust: Nina or the Countess', done: { any: [{ flag: 'sided-nina' }, { flag: 'sided-countess' }, { flag: 'sided-none' }] } },
    ],
    // Who you sided with opens some ways out; how you played opens the others.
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
