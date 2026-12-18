import { N_ } from '../i18n';
import type { HomeBeat } from './home';
import type { StoryEffect } from './story';

/**
 * Ruby's texts: her own chat on your phone, under your wife's (docs/STORY_RUSTPORT.md, section 1a).
 *
 * Beats work exactly like your wife's (config/home.ts): a beat starts once, the first time its `when`
 * holds while she's free to text — awake, not with a client, not in a cell, and still working for
 * you. Beats without `when` are started by a `text` effect. Beat ids are shared by both chats, so
 * `{ texted }`, `{ answered }` and `{ kind: 'text' }` find the right one by themselves.
 *
 * How she writes: short and dry, no emoji. The true part is in brackets. Signed R. in email, like
 * Velma's V.
 *
 * What she and you both know but never explain: that morning, weeks before Day 1, when you made a
 * client let go of her with one phone call and gave her your coat. Until the player has earned it,
 * it's only ever “that morning” or “last time”.
 */
export const RUBY = {
  // i18n: How Ruby is saved in the phone: a cover name, as if she were the plumber (her real name must not show). R. is her initial.
  contact: N_('R. Plumbing'),
  /** Before you've given her a cover name (her first question). */
  unnamed: 'R.',
  emoji: '🔧',
  hue: 170,
  /** She works nights: she texts from late morning until four (hours past midnight are fine). */
  awakeFrom: 11,
  awakeTo: 4,
  /** Hours she waits for an answer (beats can override). */
  replyHours: 6,
  /** Quiet minutes between conversations. */
  beatGapMinutes: 45,
  /** Messages kept in the thread (the oldest are dropped). */
  keep: 150,
};

const trust = (amount: number): StoryEffect => ({ kind: 'trust', who: 'ruby', amount });

export const RUBY_BEATS: HomeBeat[] = [
  // ============================================== Chapter 1 — Your Name on Steel
  {
    id: 'ruby-hello',
    when: { all: [{ chapter: 'ch1' }, { day: 1, hour: 18 }] },
    texts: ['It’s R.', 'Don’t save me as Ruby.'],
    replies: [
      { label: 'As what?', text: 'What do I save you as?', answer: ['Plumbing.', 'Nobody ever reads a text from the plumber.'], effects: [trust(1)] },
      { label: 'The plumber', text: 'Already done. You’re the plumber.', answer: ['Ha.', '(V said you were quick.)'], effects: [trust(2)] },
      // Velma's letter: “Don't ask her why, she'll lie.”
      { label: 'Why me?', text: 'Velma says you put in a word for me. Why?', answer: ['I liked your shoes.', '(She said you’d ask.)', 'Save me as Plumbing.'] },
    ],
    noReply: { answer: ['Put me down as Plumbing.', 'Nobody ever reads a text from the plumber.'] },
  },
  {
    // Rustport House, one morning: where you met. She won't say so.
    id: 'ruby-mornings',
    when: { all: [{ chapter: 'ch1' }, { texted: 'ruby-hello' }, { day: 2, hour: 15 }] },
    texts: ['One rule.', 'I don’t do Rustport House before noon. Anywhere else, any other time.'],
    replies: [
      { label: 'Noted', text: 'Noted. Not there, not then.', answer: ['Thanks for not asking.'], effects: [trust(3)] },
      { label: 'Why not?', text: 'Why not?', answer: ['Bad breakfast.', '(You were there.)'] },
    ],
    noReply: { answer: ['I’ll take that as a yes.'] },
  },
  {
    // The two hundred a month is the first real clue (section 1a). She changes the subject about V every time.
    id: 'ruby-v',
    when: { all: [{ chapter: 'ch1' }, { flag: 'book-read' }, { day: 2, hour: 20 }] },
    texts: ['So you read it.', '(Everybody reads it.)'],
    replies: [
      { label: 'What was V to you?', text: 'What was Velma to you?', answer: ['My landlady.', 'Go to work, boss.'] },
      { label: 'Which part did you read?', text: 'You said you read some of it. Which part?', answer: ['The boring part. Somebody’s two hundred a month.', 'Go to work, boss.'], effects: [trust(1)] },
    ],
  },
  {
    // Your wife has been asking after it (config/home.ts `coat`).
    id: 'ruby-coat',
    when: { all: [{ texted: 'ruby-hello' }, { day: 3, hour: 21 }, { not: { day: 7 } }] },
    texts: ['Cold tonight.', '(I still have your coat.)'],
    replies: [
      { label: 'Keep it', text: 'Keep it. It’s cold down there.', answer: ['That’s what you said last time.'], effects: [trust(4)] },
      {
        label: 'My wife’s asking',
        text: 'My wife keeps asking where it is.',
        answer: ['Then tell her the truth.', '(Don’t tell her the truth.)'],
        effects: [trust(2)],
        if: { all: [{ texted: 'coat' }, { not: { answered: 'coat', choice: 2 } }] },
      },
      {
        label: 'I told my wife',
        text: 'I told my wife I gave it to someone who was cold.',
        answer: ['That’s the truth.', '(Careful. It’s habit-forming.)'],
        effects: [trust(3)],
        if: { answered: 'coat', choice: 2 },
      },
    ],
    noReply: { answer: ['It’s behind the door in 4B. Whenever you want it.'] },
  },
  {
    // You sent her to have coffee with Calloway in your place (config/story.ts `calloway`).
    id: 'ruby-calloway',
    when: { all: [{ flag: 'sent-ruby-calloway' }, { day: 4, hour: 11 }] },
    texts: ['Had your coffee. She paid.', '(She asked my name three times.)'],
    replies: [
      { label: 'I owe you one', text: 'Thank you. I owe you one.', answer: ['Two. It was nine in the morning.'], effects: [trust(2)] },
      { label: 'What did she want?', text: 'What did she want to know?', answer: ['What you look like.', 'I said tired.'] },
    ],
  },
];
