import { N_ } from '../i18n';
import type { Cond } from './plot';
import type { StoryEffect } from './story';

/**
 * Home — the sub-plot on your phone.
 *
 * "Wife" is pinned at the top of Messages, always. She texts while she's awake about home and her
 * day, and she believes you still work at a tech company ({company}). Two kinds of messages:
 *
 *  • BEATS — the sub-plot. A beat starts once, the first time its `when` condition holds while she's
 *    awake. Beats without `when` are follow-ups, started by a `text` effect (from a reply here, a
 *    story email, a chapter's onStart…). A beat can ask something: your possible answers appear as
 *    keyboard suggestions, and if you don't answer within `replyHours` the `noReply` branch happens.
 *  • CHATTER — small talk picked at random to keep the thread alive between beats.
 *
 * Conditions and effects are the main story's (Cond in config/plot.ts, StoryEffect in
 * config/story.ts), so either plot can react to the other. Useful ones here:
 *   conditions  { texted: id } · { answered: id, choice? } (−1 = no answer) · { var, atLeast?, below? }
 *               · { busts } · { hired: role } · { day, hour } · { flag } · { cash } …
 *   effects     { kind: 'text', key, delayHours } · { kind: 'var', name, amount } · { kind: 'flag' } …
 * The demo keeps a `suspicion` variable (how much she suspects your cover story) for the real plot
 * to build on; nothing shows it on screen yet.
 *
 * Text placeholders: {company} (the job she thinks you have), {city} (the city you live in), {kid} (your
 * son, config/family.ts). Money, bills and how she's doing are in config/family.ts.
 * Write texts like real texts: short, one thought per bubble.
 *
 * ⚠ DEMO CONTENT — placeholder beats that exercise the system. Write the real sub-plot here.
 */

export const WIFE = {
  // i18n: How the player saved their wife's contact in the phone. A label, not her name.
  contact: N_('Wife'),
  /** Shown after the contact label. */
  emoji: '❤️',
  hue: 340,
  /** Your cover story: the tech company she thinks you still work for (a name — never translated). */
  company: 'Nimbus Labs',
  /** She texts between these hours. Messages she's already typing still arrive after bedtime. */
  awakeFrom: 7,
  awakeTo: 23,
  /** Chance per waking hour of small talk when nothing else is going on. */
  chatterPerHour: 0.09,
  /** Quiet minutes after a conversation before small talk. */
  quietMinutes: 180,
  /** Quiet minutes after a conversation before the next story beat. */
  beatGapMinutes: 45,
  /** Hours to answer a question before she stops waiting (beats can override). */
  replyHours: 3,
  /** Messages kept in the thread (the oldest are dropped). */
  keep: 150,
};

export interface HomeReply {
  /** The keyboard suggestion: two or three words. */
  label: string;
  /** The message you send. */
  text: string;
  /** Her answer, one bubble per entry. */
  answer?: string[];
  effects?: StoryEffect[];
  /** Only offered when this holds at the moment she asks. */
  if?: Cond;
}

export interface HomeBeat {
  id: string;
  /** Starts the first time this holds while she's awake. Omit for follow-ups started by a `text` effect. */
  when?: Cond;
  /** Her messages, one bubble each, typed one after another. */
  texts: string[];
  /** Your possible answers. Omit when she's just telling you something. */
  replies?: HomeReply[];
  /** What happens if you don't answer in time. */
  noReply?: { answer?: string[]; effects?: StoryEffect[] };
  /** Hours to answer (default WIFE.replyHours). */
  replyHours?: number;
  /** Applied when she starts typing. */
  onArrive?: StoryEffect[];
}

const suspicion = (amount: number): StoryEffect => ({ kind: 'var', name: 'suspicion', amount });

/** Sorrel wants an answer about the book, and you haven't given him the one he likes (config/story.ts). */
const SORREL_ASKS_AROUND: Cond = {
  all: [
    { chapter: 'ch2' },
    { any: [{ flag: 'denied-book' }, { flag: 'stalled-sorrel' }, { flag: 'sorrel-war' }] },
    { hoursInChapter: 40 },
    { time: [16, 21], weekday: true },
    { not: { any: [{ flag: 'sorrel-partner' }, { flag: 'sorrel-arrested' }] } },
  ],
};
/** What you can say about the man who asked for your photo. */
const PHOTO_REPLIES: HomeReply[] = [
  { label: 'What did you say?', text: 'What did you tell him?', answer: ['That you hate having your picture taken.', 'You do.'], effects: [suspicion(3)] },
  { label: 'Someone from work', text: 'Probably someone from the old team. I’ll call him.', answer: ['Great. What’s his name?'], effects: [suspicion(6)] },
  { label: 'Don’t talk to him', text: 'If he comes back, don’t talk to him. Just take {kid} and go.', answer: ['Ok, now you’re scaring me.', 'Who IS he?'], effects: [suspicion(9)] },
];
const PHOTO_NO_REPLY: HomeBeat['noReply'] = { answer: ['I said no, by the way.'], effects: [suspicion(6)] };

export const BEATS: HomeBeat[] = [
  {
    // The game starts at 15:00 on day 1.
    id: 'hello',
    when: { day: 1, hour: 16 },
    texts: ['Hey you 😘', 'How’s your day going at {company}?'],
    replies: [
      { label: 'Sprint planning 🙃', text: 'Sprint planning all afternoon. Pray for me 🙃', answer: ['Lol. Bring snacks.'] },
      { label: 'Just meetings', text: 'Just meetings. The usual.', answer: ['Riveting 😂'] },
    ],
    noReply: { answer: ['Ok, busy bee 🐝'], effects: [suspicion(2)] },
  },
  {
    id: 'dinner',
    when: { day: 1, hour: 17 },
    texts: ['I’m making pasta tonight 🍝', 'Dinner at 7:30? Actual dinner. At the table. Together.'],
    replies: [
      {
        label: 'Wouldn’t miss it ❤️',
        text: 'Wouldn’t miss it ❤️',
        answer: ['Yay! 7:30. Don’t be late.'],
        effects: [{ kind: 'flag', flag: 'home-dinner-promised' }, { kind: 'text', key: 'dinner-late', delayHours: 2.5 }],
      },
      { label: 'Working late, sorry', text: 'Working late tonight, sorry 😞', answer: ['Again? 😕', 'Ok. I’ll save you a plate.'], effects: [suspicion(3)] },
    ],
    noReply: { answer: ['I’ll take that as a maybe 🙃'], effects: [suspicion(2)] },
  },
  {
    // Follow-up: only if you promised to be home for dinner.
    id: 'dinner-late',
    texts: ['The pasta is cold.', 'Where are you??'],
    replies: [
      { label: 'Prod is on fire 🔥', text: 'Production is literally on fire 🔥 So sorry!!', answer: ['Of course it is.'], effects: [suspicion(5)] },
      { label: 'Stuck in traffic', text: 'Stuck in traffic, 20 minutes!', answer: ['Ok. Drive safe ❤️'], effects: [suspicion(3)] },
    ],
    noReply: { answer: ['Never mind. Going to bed.'], effects: [suspicion(8)] },
    replyHours: 2,
  },
  {
    id: 'morning',
    when: { day: 2, hour: 8 },
    texts: ['Morning! You were on your laptop until 3 again 😴', 'Is everything ok at work?'],
    replies: [
      { label: 'Big launch coming', text: 'All good! Big launch coming up 🚀', answer: ['My hardworking nerd ❤️'] },
      { label: 'Couldn’t sleep', text: 'Just couldn’t sleep.', answer: ['Chamomile tea tonight. Doctor’s orders 🍵'] },
    ],
    noReply: { effects: [suspicion(2)] },
  },
  {
    // Ruby has it (config/ruby.ts `ruby-coat`). The truth is the one answer that costs nothing.
    id: 'coat',
    when: { all: [{ day: 3, hour: 8 }, { not: { day: 7 } }] },
    texts: ['Where’s your grey coat? It’s freezing out there 🥶', 'I haven’t seen it in weeks.'],
    replies: [
      { label: 'At the office', text: 'It’s at the office. I keep forgetting it.', answer: ['Bring it home before it evolves 🧫'], effects: [suspicion(2)] },
      { label: 'Dry cleaner’s', text: 'It’s at the dry cleaner’s.', answer: ['We have a dry cleaner? 🤨'], effects: [suspicion(4)] },
      { label: 'Gave it away', text: 'I gave it to someone who was cold.', answer: ['That’s the man I married ❤️', 'It was your only good one, though 😂'] },
    ],
    noReply: { answer: ['Wear a scarf at least.'], effects: [suspicion(2)] },
  },
  {
    // Sorrel's youngest (docs/STORY_RUSTPORT.md, section 4): he doesn't know what you look like, so he asks her.
    id: 'pickup-man',
    when: { all: [SORREL_ASKS_AROUND, { not: { family: 'kidHome' } }, { not: { texted: 'playground-man' } }] },
    onArrive: [{ kind: 'think', key: 'harbor-hill', delayHours: 0.7 }],
    texts: [
      'A man asked for you at pickup today.',
      'Said he’s an old friend from {company}. Nice suit. Weird smile.',
      'He asked if I had a photo of you 🤨',
    ],
    replies: PHOTO_REPLIES,
    noReply: PHOTO_NO_REPLY,
  },
  {
    // The same man, when {kid} isn't at daycare.
    id: 'playground-man',
    when: { all: [SORREL_ASKS_AROUND, { family: 'kidHome' }, { not: { texted: 'pickup-man' } }] },
    onArrive: [{ kind: 'think', key: 'harbor-hill', delayHours: 0.7 }],
    texts: [
      'A man asked for you at the playground today.',
      'Said he’s an old friend from {company}. Nice suit. Weird smile.',
      'He asked if I had a photo of you 🤨',
    ],
    replies: PHOTO_REPLIES,
    noReply: PHOTO_NO_REPLY,
  },
  {
    // You sat down with Nina yourself, and somebody took your picture (config/thoughts.ts `interview`).
    id: 'herald-photo',
    texts: ['There’s a man in the Herald who looks EXACTLY like you 😂', 'Same chin. Same “please don’t take my picture” face.'],
    replies: [
      { label: 'Poor guy 😂', text: 'Poor guy 😂', answer: ['He runs a nightclub. You fall asleep at nine.'], effects: [suspicion(4)] },
      { label: 'I get that a lot', text: 'I’ve got one of those faces.', answer: ['You really don’t.'], effects: [suspicion(7)] },
    ],
    noReply: { answer: ['I cut it out. It’s on the fridge.'], effects: [suspicion(6)] },
  },
  {
    id: 'raid-news',
    when: { busts: 1 },
    texts: ['Did you see the news?? The police raided some place here in {city} 😳', 'So glad you work somewhere boring lol'],
  },
  {
    id: 'black-car',
    when: { hired: 'driver' },
    texts: ['Who was the guy in the black car this morning? 👀', 'Since when does {company} send cars?'],
    replies: [
      { label: 'New company perk', text: 'New perk for senior people. Fancy, right?', answer: ['Very. Ask if spouses get one 😏'], effects: [suspicion(3)] },
      { label: 'Just an Uber', text: 'Just an Uber, my car’s acting up', answer: ['Your car is literally in the driveway.', '🤨'], effects: [suspicion(8)] },
    ],
    noReply: { effects: [suspicion(4)] },
  },
  {
    id: 'new-watch',
    when: { cash: 50000 },
    texts: ['Babe. Why is there a brand new watch on the dresser?', 'Did you get a bonus and not tell me?? 😳'],
    replies: [
      { label: 'Surprise! 🎉', text: 'Surprise! Big quarter at work 🎉', answer: ['Then dinner’s on you this weekend 💅'], effects: [suspicion(2)] },
      { label: 'It’s a fake', text: 'It’s a fake, $20 online lol', answer: ['It has a serial number.', 'And a receipt.'], effects: [suspicion(6)] },
    ],
    noReply: { effects: [suspicion(3)] },
  },
  {
    id: 'we-need-to-talk',
    when: { var: 'suspicion', atLeast: 20 },
    texts: ['Can we talk tonight?', 'You’ve been… different lately.'],
    replies: [
      { label: 'Of course ❤️', text: 'Of course. I love you ❤️', answer: ['I love you too.', 'Just… talk to me, ok?'], effects: [suspicion(-5)] },
      { label: 'Different how?', text: 'Different how?', answer: ['You know how.'], effects: [suspicion(4)] },
    ],
    noReply: { answer: ['…'], effects: [suspicion(5)] },
  },
];

/** Small talk, one or more bubbles each. */
export const CHATTER: string[][] = [
  ['The neighbor’s dog got out again. I caught him. I’m basically a hero now 🐕'],
  ['Can you grab oat milk on your way home?'],
  ['Mom called. She asked if you’re still at {company}. I said yes, obviously 🙄'],
  ['The dishwasher is making The Noise again.'],
  ['My sister got engaged!!! 💍', 'We’ll have to give a speech. You’re writing it.'],
  ['Netflix tonight? We’re one episode from the end and I refuse to finish it without you.'],
  ['I fixed the wobbly table. You’re welcome 🛠️'],
  ['It’s raining. I stole your hoodie. It’s mine now.'],
  ['Physio done 💪', 'I deserve pizza.'],
  ['{kid} learned the word “no”. He uses it for everything. Including yes.'],
  ['Little Anchors sent home a painting. It’s either you or a giraffe.'],
  ['The car is making a clicking sound. I’m choosing to ignore it.'],
  ['Do we need a bigger fridge or am I just hungry'],
  ['Reminder: my parents, Sunday, 1pm. Wear the blue shirt.'],
  ['Love you. That’s it. That’s the text ❤️'],
  ['Your laptop was buzzing all night. Do they ever let you sleep at {company}?'],
];
