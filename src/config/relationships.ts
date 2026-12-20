import { WIFE } from './home';
import { KID } from './family';
import type { Cond } from './plot';

/**
 * Relationships — the people in your story and how they're connected, drawn as a map in the
 * Relationships app: you in the middle, everyone you've met around you.
 *
 *  • CONTACTS are the people on the map: story characters (config/plot.ts CHARACTERS — name,
 *    role, colour, blurb and trust come from there) and people who aren't (your wife). Companions,
 *    staff and clients never appear — except Ruby, who is also a story character. Someone appears
 *    once you've MET them:
 *      – their first story email arrives (sender id = contact id), or
 *      – for your wife, her first text lands, or
 *      – a `meet` effect names them ({ kind: 'meet', who: 'nina' } — a gala, a phone call…), or
 *      – their `met` condition holds.
 *    Conditions can ask { met: 'sorrel' } in turn.
 *  • BONDS label your line to someone: what they are to you right now. The first whose `when`
 *    holds wins; the line's colour is their trust in you. Without a bond the line shows the trust.
 *  • TIES are lines between two other people, read "from → label → to". A tie shows once you
 *    know both people and its `when` holds (omit `when`: as soon as you know both).
 *
 * Map positions: `angle` in degrees, 0 = straight up, clockwise. Keep people who are tied to each
 * other close together so their lines stay short. Without an angle, contacts are spread evenly.
 *
 * Text is English source, collected for translation by tools/i18n-data.ts. Roles and blurbs of
 * people who aren't story characters can use {company}.
 */

export interface Bond {
  /** What they are to you, a few words: “Creditor”, “Business partner”. */
  label: string;
  when?: Cond;
}

export interface Contact {
  /** A story character's id, or an id of its own (then give name or label, role, hue and blurb). */
  id: string;
  /** A real name (never translated). */
  name?: string;
  /** Instead of a name: how you know them, translated (e.g. “Wife”). */
  label?: string;
  /** Shown after the name or label. */
  emoji?: string;
  role?: string;
  hue?: number;
  blurb?: string;
  /** You count as having met them when this holds (besides their first email or text). */
  met?: Cond;
  bonds?: Bond[];
  /** Position around you, degrees clockwise from the top. */
  angle?: number;
}

export interface Tie {
  id: string;
  from: string;
  to: string;
  /** Short label on the arrow, read “from → label → to”: a few words. */
  label: string;
  /** Shown once this holds (and you know both). */
  when?: Cond;
  /** Line colour: how they get on. */
  tone?: 'friendly' | 'hostile' | 'neutral';
}

export const CONTACTS: Contact[] = [
  {
    id: 'velma',
    angle: 0,
    bonds: [
      // What you did about the blue boat in Saltmarsh (config/story.ts `velma-boat`).
      { label: 'You sold her to Sorrel', when: { flag: 'velma-sold' } },
      { label: 'You gave her to Calloway', when: { flag: 'velma-witness' } },
      { label: 'You paid for her boat', when: { flag: 'velma-paid' } },
      { label: 'Hiding in Saltmarsh', when: { received: 'velma-boat' } },
      { label: 'Left you the keys' },
    ],
  },
  {
    // Also your first companion (config/plot.ts): you meet her properly when she writes to you.
    id: 'ruby',
    angle: 36,
    bonds: [{ label: 'Gone', when: { not: { works: 'ruby' } } }, { label: 'Works for you' }],
  },
  {
    id: 'sorrel',
    angle: 74,
    bonds: [
      { label: 'Calls you “son”', when: { all: [{ flag: 'to-sorrel' }, { ended: true }] } },
      { label: 'At war', when: { flag: 'sorrel-war' } },
      { label: 'You turned him in', when: { flag: 'sorrel-arrested' } },
      { label: 'Expects you on Friday', when: { all: [{ chapter: 'ch3' }, { flag: 'sorrel-friday' }, { not: { deadline: 0 } }] } },
      { label: 'Business partner', when: { flag: 'sorrel-partner' } },
      { label: 'Wants Velma’s book', when: { any: [{ received: 'sorrel-principal' }, { received: 'sorrel-final' }] } },
      { label: 'Debt paid', when: { flag: 'sorrel-paid' } },
      { label: 'Creditor' },
    ],
  },
  {
    id: 'calloway',
    angle: 126,
    bonds: [
      { label: 'Knows you’ve read the pages', when: { flag: 'calloway-cornered' } },
      { label: 'You have her word', when: { flag: 'calloway-deal' } },
      { label: 'On Sorrel’s payroll', when: { flag: 'has-pages' } },
      { label: 'Your contact on the force', when: { flag: 'informant' } },
      { label: 'An understanding', when: { flag: 'met-calloway' } },
      { label: 'Sent to your lawyers', when: { flag: 'lawyered-calloway' } },
      { label: 'Ignored her', when: { flag: 'snubbed-calloway' } },
    ],
  },
  {
    id: 'wife',
    label: WIFE.contact,
    emoji: WIFE.emoji,
    role: 'Thinks you still work at {company}',
    hue: WIFE.hue,
    blurb: 'Pinned at the top of your Messages. She texts about home and her day, and she has no idea what you really do for a living.',
    angle: 180,
    bonds: [{ label: 'Married' }],
  },
  {
    // Your son (config/family.ts). You "meet" him the first time she mentions him.
    id: 'kid',
    name: KID.name,
    emoji: '🧸',
    role: 'Your son, two years old',
    hue: 36,
    blurb: 'Goes to Little Anchors Daycare on weekdays, when the money’s there. Waves at every crane from his car seat.',
    met: { texted: 'payday-first' },
    angle: 214,
    bonds: [{ label: 'Home from daycare', when: { family: 'kidHome' } }, { label: 'Son' }],
  },
  {
    id: 'purdy',
    angle: 248,
    bonds: [
      { label: 'You exposed him', when: { flag: 'exposed-purdy' } },
      { label: 'Owes you a vote', when: { flag: 'purdy-vote' } },
      { label: 'Afraid of you', when: { flag: 'kept-purdy-page' } },
      { label: 'Bought his page back', when: { flag: 'sold-purdy-page' } },
    ],
  },
  {
    id: 'nina',
    angle: 286,
    bonds: [
      { label: 'You gave her the book', when: { flag: 'to-nina' } },
      { label: 'You’re her source', when: { flag: 'exposed-purdy' } },
      { label: 'Gave her an interview', when: { flag: 'gave-interview' } },
    ],
  },
];

export const TIES: Tie[] = [
  { id: 'wife-kid', from: 'wife', to: 'kid', label: 'Mother of', tone: 'friendly' },
  { id: 'velma-ruby', from: 'velma', to: 'ruby', label: 'Trusted', tone: 'friendly', when: { not: { flag: 'told-ruby' } } },
  { id: 'ruby-velma', from: 'ruby', to: 'velma', label: 'Never mentions', tone: 'neutral', when: { flag: 'told-ruby' } },
  { id: 'velma-sorrel', from: 'velma', to: 'sorrel', label: 'Owed money to', tone: 'neutral' },
  { id: 'velma-calloway', from: 'velma', to: 'calloway', label: 'Had an understanding with', tone: 'friendly' },
  {
    id: 'calloway-sorrel',
    from: 'calloway',
    to: 'sorrel',
    label: 'Building a case against',
    tone: 'hostile',
    // …until pages 41 to 48 tell you otherwise.
    when: { all: [{ any: [{ received: 'calloway-ask' }, { flag: 'sorrel-arrested' }] }, { not: { flag: 'has-pages' } }] },
  },
  { id: 'sorrel-calloway', from: 'sorrel', to: 'calloway', label: 'Pays every month', tone: 'friendly', when: { flag: 'has-pages' } },
  { id: 'sorrel-ruby', from: 'sorrel', to: 'ruby', label: 'Let her brother take the blame', tone: 'hostile', when: { flag: 'knows-danny' } },
  { id: 'calloway-ruby', from: 'calloway', to: 'ruby', label: 'Arrested her brother', tone: 'hostile', when: { flag: 'knows-danny' } },
  { id: 'nina-velma', from: 'nina', to: 'velma', label: 'Looking for', tone: 'neutral', when: { received: 'nina-velma' } },
  { id: 'nina-purdy', from: 'nina', to: 'purdy', label: 'Exposed', tone: 'hostile', when: { flag: 'exposed-purdy' } },
];
