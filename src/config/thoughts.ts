import type { Cond } from './plot';
import type { StoryEffect } from './story';

/**
 * Thoughts — the main character talking to himself, shown as subtitles at the bottom of the
 * screen (one line at a time, timed to be read). Use them for the intro, to react to what just
 * happened and to add colour and detail to the story without opening a window.
 *
 * Each thought plays ONCE per save. It starts:
 *   • the first time its `when` condition holds (checked every game minute, so it reacts at once), or
 *   • from a `think` effect — in a story email reply, a payment, a chapter's onStart, a Home chat
 *     reply… (`{ kind: 'think', key: 'some-id', delayHours?: 1 }`). Thoughts without `when` are
 *     only started this way.
 * Conditions and effects are the main story's (Cond in config/plot.ts, StoryEffect in
 * config/story.ts), so thoughts can follow anything the story can: flags, replies, chapters,
 * the wife's chat ({ texted } / { answered }), cash, busts, heat…
 *
 * Writing them:
 *   • One short sentence per line: it has to be read in a few seconds over a moving city.
 *     Two or three lines per thought is plenty.
 *   • Lines are what he thinks, first person, present tense. Wry, never explicit.
 *   • Placeholders: {city} (the city you're looking at), {company} (his cover job, config/home.ts).
 *   • A thought whose moment can pass (e.g. "first client") should say so in `when`, or a save
 *     that is already past it plays it late: `{ all: [{ served: 1 }, { not: { served: 5 } }] }`.
 *     (Saves made before thoughts existed skip everything that already holds.)
 *   • When several are due at once they play in the order they're listed here.
 *
 * The story follows the theme song, “Welcome to Rustport” (see config/plot.ts): thoughts carry its
 * images — the name on the sign, the cranes, the tide, torn nets, the fog, death knocking twice.
 *
 * ⚠ DEMO CONTENT — a few thoughts that exercise the system. Write the real ones here.
 */

export interface Thought {
  id: string;
  /** Plays the first time this holds. Omit for thoughts started by a `think` effect. */
  when?: Cond;
  /** Subtitle lines, shown one after another. */
  lines: string[];
  /** Applied when it starts playing (e.g. a Casebook `journal` line, a flag). */
  onPlay?: StoryEffect[];
}

export const THOUGHTS: Thought[] = [
  // ----------------------------------------------------------- the opening (Day 1, 15:00)
  {
    id: 'intro',
    when: { day: 1, hour: 15 },
    lines: [
      'Down by the docks there’s a name on the sign. It isn’t mine. Starting tonight, it is.',
      'I called Velma for a loan. She gave me this instead.',
      'Fresh paint on old steel. Give it a month of salt air.',
      'Keep it quiet. Keep it clean. Keep it far away from home.',
    ],
  },
  {
    // Velma's letter ends with “Kiss {kid} for me”. You've only ever spoken to her on the phone.
    id: 'velma-knows',
    when: { all: [{ replied: 'prologue' }, { day: 1, hour: 17 }, { not: { day: 3 } }] },
    lines: ['I read her letter again.', 'I never told Velma I had a son.'],
  },
  {
    id: 'first-text',
    when: { all: [{ texted: 'hello' }, { day: 1, hour: 16 }, { not: { day: 2 } }] },
    lines: ['She still thinks I have a desk by the window at {company}.', 'I haven’t been there in three months.'],
  },
  // ---- the family's money (config/family.ts)
  {
    id: 'fake-paycheck',
    when: { texted: 'payday-first' },
    lines: ['Payday. Nobody has paid me on a Friday in three months.', 'Every week I move money from the docks into joint checking and call it a salary.'],
  },
  {
    id: 'former-employee',
    when: { received: 'bill-insurance' },
    lines: ['Nimbus still writes to me. “Dear former employee.”', 'Every month I pay to keep her covered, and she thinks it comes out of my paycheck.'],
  },
  {
    id: 'theo-home',
    when: { family: 'kidHome' },
    lines: ['{kid} is home all day now, and some mornings she can barely stand.', 'Little Anchors costs less than one slow night at the docks. I keep forgetting that.'],
  },
  {
    id: 'house-letter',
    when: { texted: 'house-letter' },
    lines: ['A letter at the house. That’s how it starts: not with a raid, with an envelope.'],
  },
  {
    id: 'stopped-asking',
    when: { all: [{ texted: 'how-afford' }, { var: 'suspicion', atLeast: 50 }] },
    lines: ['She’s stopped asking where the money comes from.', 'That’s worse.'],
  },
  {
    id: 'tired',
    when: { var: 'health', below: 40 },
    lines: ['She sounds tired in every text now. Not sleepy. Tired.', 'Every dollar I keep at the docks is a dollar that isn’t getting home.'],
  },
  {
    id: 'trial',
    when: { texted: 'extra-trial' },
    lines: ['A trial at Lumen General. Fewer bad days, for a price nobody at {company} could pay.', 'I know exactly where to find that kind of money. That’s the problem.'],
  },
  {
    id: 'first-night',
    when: { all: [{ day: 1, hour: 21 }, { not: { day: 2 } }] },
    lines: ['Nine o’clock. {city} wakes up when everyone else goes to bed.', 'The old cranes lean over the waterfront like they know my plan.'],
  },

  // ------------------------------------------------------------------- reactions
  {
    id: 'first-client',
    when: { all: [{ served: 1 }, { not: { served: 4 } }] },
    lines: ['First client, no drama. Ruby made it look as easy as the tide coming in.', 'Velma kept half of everything. Now I see how she paid for that beach.'],
  },
  {
    id: 'first-morning',
    when: { all: [{ day: 2, hour: 6 }, { not: { day: 3 } }] },
    lines: ['First night done. Still standing.', 'Shower, coffee, and the face of a man who spent all night debugging.'],
  },
  {
    id: 'first-bust',
    when: { busts: 1 },
    lines: ['Velma warned me: the ones who want prices spelled out are wearing badges.', 'Lesson learned. The expensive way.'],
  },
  {
    id: 'heat',
    when: { heat: 60 },
    lines: ['Too many patrol cars on my street tonight. The fog’s coming in low.', 'Close the curtains. Wait for it to burn off.'],
  },
  {
    // Death knocks twice in Rustport before he lets himself in: these are the knocks before Busted (config/endings.ts).
    id: 'knock-once',
    when: { all: [{ busts: 2 }, { heat: 70 }] },
    lines: ['Velma used to say death knocks twice in Rustport before he lets himself in.', 'That was the first knock.'],
  },
  {
    id: 'knock-twice',
    when: { all: [{ busts: 3 }, { heat: 80 }] },
    lines: ['That’s the second knock.', 'I can let him wait on the step a while. I can’t let him in.'],
  },
  {
    id: 'double',
    when: { var: 'suspicion', atLeast: 30 },
    lines: ['She says I’m different lately. Like there are two of me.', 'Rustport does that. Lose your way here, and you find yourself double.'],
  },
  {
    id: 'keep-time',
    when: { all: [{ morale: 75 }, { served: 30 }] },
    lines: ['Everyone who works for me arrived broken somehow.', 'Funny how the broken ones keep the best time.'],
  },

  // ------------------------------------------------------------------- the story
  {
    id: 'sorrel-letter',
    when: { received: 'sorrel-debt' },
    lines: ['Sorrel & Sons. Polite letterhead, impolite numbers.', 'Somebody’s casting a net. Let’s see who takes the bait.'],
  },
  {
    // Started by the reply to Velma's letter that asks about Sorrel (config/story.ts, prologue).
    id: 'asked-velma',
    lines: ['Velma never answers a question she doesn’t like.', 'That’s an answer too.'],
  },
  {
    // Velma's book (docs/STORY_RUSTPORT.md): started by your reply to Ruby's email (config/story.ts ruby-book).
    id: 'the-book',
    lines: [
      'Velma’s book. Twenty years of Rustport in her handwriting.',
      'Names, dates, amounts. Half the harbour is in here, and some of the other half.',
      'A few of these names I’ve seen in the Herald. On the front page.',
    ],
    onPlay: [
      { kind: 'flag', flag: 'book-read' },
      { kind: 'journal', text: 'You went through Velma’s little black book: twenty years of Rustport, in her handwriting.' },
    ],
  },
  {
    // You went to have coffee with Calloway yourself (config/story.ts `calloway`): nine o'clock, Ferry Street.
    id: 'seen-calloway',
    when: { all: [{ flag: 'seen-calloway' }, { day: 4, hour: 9 }, { not: { day: 6 } }] },
    lines: [
      'Calloway never touched her coffee. She looked at me like she’d have to draw me later.',
      'Velma told me to keep my face to myself. That lasted four days.',
    ],
    onPlay: [{ kind: 'journal', text: 'You had coffee with Detective Calloway. She seemed relieved, and asked twice whether Velma had left you any papers.' }],
  },
  {
    // The torn pages close chapter 1. If Calloway has asked about Velma's papers, that's what sends you back to the book…
    id: 'torn-pages-calloway',
    when: {
      all: [
        { flag: 'book-read' },
        { any: [{ received: 'calloway-after' }, { received: 'calloway-after-ruby' }, { called: 'calloway-coffee' }] },
        { not: { flag: 'torn-pages' } },
      ],
    },
    lines: [
      'Calloway wants Velma’s “notes”. I went back through the book, slower this time.',
      'Pages 41 to 48 are gone. Torn out neatly, close to the spine.',
      'Velma never tore anything by accident.',
    ],
    onPlay: [
      { kind: 'flag', flag: 'torn-pages' },
      { kind: 'journal', text: 'Pages 41 to 48 of Velma’s book are missing, torn out by someone careful.' },
    ],
  },
  {
    // …otherwise it's Sorrel's letter, a day or two later.
    id: 'torn-pages',
    when: { all: [{ flag: 'book-read' }, { received: 'sorrel-debt' }, { day: 4, hour: 20 }, { not: { flag: 'torn-pages' } }] },
    lines: [
      'Sorrel wrote “Madame Rousseau’s account” like it was a bank. I went back through the book, looking for his name.',
      'Pages 41 to 48 are gone. Torn out neatly, close to the spine.',
      'Velma never tore anything by accident.',
    ],
    onPlay: [
      { kind: 'flag', flag: 'torn-pages' },
      { kind: 'journal', text: 'Pages 41 to 48 of Velma’s book are missing, torn out by someone careful.' },
    ],
  },
  {
    // Played the first time you ask anyone for a favor (config/favors.ts FAVOR_RULES.firstThought).
    id: 'first-favor',
    lines: ['In this town favors are the real currency.', 'Spend them like cash, and never forget who you owe.'],
  },
  {
    id: 'chapter-2',
    when: { chapter: 'ch2' },
    lines: ['{city} has started to notice me.', 'Everybody here casts a net. Every net here is torn somewhere.'],
  },
  {
    id: 'midnight-laugh',
    when: { any: [{ called: 'sorrel-pier', choice: 1 }, { called: 'sorrel-pier', choice: 2 }, { called: 'sorrel-pier', choice: -1 }] },
    lines: ['Midnight at Pier Nine, and I wasn’t on it.', 'Cheated death again. I laughed about it, alone, with every light off.'],
  },
  {
    id: 'lumen',
    when: { unlocked: 'lumen' },
    lines: ['Lumen City. Glass towers, old money, and a woman nobody calls by her real name.', 'The fog comes in low over Lumen every night. By noon, nobody admits it was there.'],
  },
  {
    id: 'heart-shakes',
    when: { received: 'nina-countess' },
    lines: ['Nina or the Countess. My hands won’t keep still.', 'Velma said: if your heart shakes, let it shake. Let it talk. Then decide.'],
  },
  {
    id: 'arrow',
    when: { flag: 'sided-nina' },
    lines: ['The arrow’s flown. Nina’s story is set for the front page.', 'Now we find out who stands in its way.'],
  },
];
