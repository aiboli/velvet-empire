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
      '{city}. Salt air, cheap rent, and a business I never planned to own.',
      'One apartment, one companion, and an inbox full of Velma’s loose ends.',
      'Keep it quiet. Keep it clean. Keep it far away from home.',
    ],
  },
  {
    id: 'first-text',
    when: { all: [{ texted: 'hello' }, { day: 1, hour: 16 }, { not: { day: 2 } }] },
    lines: ['She still thinks I have a desk by the window at {company}.', 'I haven’t been there in three months.'],
  },
  {
    id: 'first-night',
    when: { all: [{ day: 1, hour: 21 }, { not: { day: 2 } }] },
    lines: ['Nine o’clock. {city} wakes up when everyone else goes to bed.'],
  },

  // ------------------------------------------------------------------- reactions
  {
    id: 'first-client',
    when: { all: [{ served: 1 }, { not: { served: 4 } }] },
    lines: ['First client, no drama. Ruby made it look easy.', 'Velma kept half of everything. Now I see how she paid for that beach.'],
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
    lines: ['Too many patrol cars on my street tonight.', 'Maybe it’s time to close the curtains for a few days.'],
  },

  // ------------------------------------------------------------------- the story
  {
    id: 'sorrel-letter',
    when: { received: 'sorrel-debt' },
    lines: ['Sorrel & Sons. Polite letterhead, impolite numbers.', 'Velma, what exactly did you leave me?'],
  },
  {
    // Started by the reply to Velma's letter that asks about Sorrel (config/story.ts, prologue).
    id: 'asked-velma',
    lines: ['Velma never answers a question she doesn’t like.', 'That’s an answer too.'],
  },
  {
    // Played the first time you ask anyone for a favor (config/favors.ts FAVOR_RULES.firstThought).
    id: 'first-favor',
    lines: ['In this town favors are the real currency.', 'Spend them like cash, and never forget who you owe.'],
  },
  {
    id: 'chapter-2',
    when: { chapter: 'ch2' },
    lines: ['{city} has started to notice me.', 'Good for business. Bad for everything else.'],
  },
  {
    id: 'lumen',
    when: { unlocked: 'lumen' },
    lines: ['Lumen City. Glass towers, old money, and a woman nobody calls by her real name.'],
  },
];
