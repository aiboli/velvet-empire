import type { Cond } from './plot';
import type { StoryEffect } from './story';

/**
 * Phone calls. Someone rings; you answer (or let it ring out); what they say plays as subtitles
 * under their name, and then you have a few seconds to choose what to say back — two or three
 * options, and saying nothing is an answer too. The clock stands still while a call is on.
 *
 * A call starts (once per save):
 *   • the first time its `when` condition holds (checked every game minute), or
 *   • from a `call` story effect (`{ kind: 'call', key: 'some-id', delayHours?: 2 }`) — in an
 *     email reply, a chapter's onStart, another call's answer… Calls without `when` only start
 *     this way.
 * Conditions read the answer with `{ called: 'id', choice?: n }` (choice is the option's index;
 * −1 means you said nothing: you let it ring, declined, or the time ran out).
 *
 * Writing them:
 *   • Short lines, one sentence each, like subtitles: two to four before you answer.
 *   • Option labels are two to five words; `say` is the full line you speak.
 *   • Placeholders: {city} (the city you're looking at), {company} (your cover job, config/home.ts).
 *
 * Like the rest of the story they carry the theme song's images (config/plot.ts): Sorrel's nets,
 * Calloway's arrow and fog, and Sorrel writing once and phoning once — death knocks twice in Rustport.
 */

export interface CallChoice {
  /** The button: two to five words. */
  label: string;
  /** What you say. */
  say: string;
  /** What they say back. */
  reply?: string[];
  effects?: StoryEffect[];
  /** Only offered when this holds as the call comes in. */
  if?: Cond;
}

export interface Call {
  id: string;
  /** Who's calling: a story character or contact (config/relationships.ts), or `wife`. */
  from: string;
  /** Starts the first time this holds. Omit for calls started by a `call` effect. */
  when?: Cond;
  /** What they say once you pick up. */
  lines: string[];
  choices: CallChoice[];
  /** Seconds you have to answer, in real time (default CALL_RULES.answerSeconds). */
  seconds?: number;
  /** You said nothing (the time ran out): their last word, and what it does. */
  silence?: { reply?: string[]; effects?: StoryEffect[] };
  /** You declined or let it ring out. Default: as if you'd said nothing (`silence` effects, no reply). */
  missed?: { effects?: StoryEffect[] };
  /** It can't be declined (it still rings, but there's only “Answer”). */
  mustAnswer?: boolean;
}

export const CALL_RULES = {
  /** Seconds (real time) to pick what to say. */
  answerSeconds: 10,
  /** Seconds (real time) a call rings before it counts as missed. */
  ringSeconds: 14,
};

const suspicion = (amount: number): StoryEffect => ({ kind: 'var', name: 'suspicion', amount });

export const CALLS: Call[] = [
  {
    // Her first bad day that ends at the hospital (started by sim/family.ts — config/family.ts FIRST_FLARE_CALL).
    id: 'wife-er',
    from: 'wife',
    mustAnswer: true,
    lines: ['Hey. Don’t panic.', 'I’m at St. Brigid’s. It was a bad one. They’re running tests.', 'Mom has {kid}. Can you come?'],
    choices: [
      { label: 'On my way', say: 'I’m on my way. Hold on.', reply: ['Ok. Drive safe.', 'I love you.'], effects: [suspicion(-3), { kind: 'var', name: 'health', amount: 2 }] },
      { label: 'Can’t get away', say: 'I can’t get away right now. I’m so sorry.', reply: ['…Right. Work.', 'It’s fine. I’m fine.'], effects: [suspicion(4)] },
    ],
    silence: { reply: ['Hello? The signal in here is awful.', 'Just come if you can.'], effects: [suspicion(2)] },
  },
  {
    id: 'wife-dinner',
    from: 'wife',
    when: { all: [{ day: 3, hour: 19 }, { not: { day: 4 } }] },
    lines: ['Hey, you. I made the lasagne. The one with the burnt corners you like.', 'Are you coming home, or is {company} keeping you again?'],
    choices: [
      { label: 'On my way', say: 'Leaving now. Save me a corner.', reply: ['You always say that. Drive safe.'], effects: [suspicion(-4)] },
      { label: 'Working late', say: 'Big release at {company}. Don’t wait up.', reply: ['…Okay. That’s three times this week, you know.'], effects: [suspicion(6)] },
    ],
    silence: { reply: ['Hello? You there? …I’ll keep a plate warm.'], effects: [suspicion(3)] },
    missed: { effects: [suspicion(4)] },
  },
  {
    // You said you'd only talk on the phone (config/story.ts `calloway`).
    id: 'calloway-coffee',
    from: 'calloway',
    when: { all: [{ flag: 'phoned-calloway' }, { day: 4, hour: 9 }] },
    lines: [
      'Calloway. I’m at the café, talking to an empty chair.',
      'Same terms Velma had. Keep it discreet, keep it adult, and keep it off my desk.',
      'She kept notes, your Velma. If any of her papers turn up, they come to me. Unread.',
    ],
    choices: [
      {
        label: 'Same terms',
        say: 'Same terms. You won’t know I’m here.',
        reply: ['That’s the part I don’t like.', 'Enjoy your breakfast, whoever you are.'],
        effects: [{ kind: 'trust', who: 'calloway', amount: 4 }, { kind: 'modifier', mod: 'police', mult: 0.9, days: 3, label: '☕ Calloway looks away' }],
      },
      {
        label: 'What papers?',
        say: 'What papers would those be?',
        reply: ['The kind I’m asking about only once.'],
        effects: [{ kind: 'trust', who: 'calloway', amount: -3 }, { kind: 'modifier', mod: 'police', mult: 0.9, days: 3, label: '☕ Calloway looks away' }],
      },
    ],
    silence: { reply: ['A shy one. Velma never was.'], effects: [{ kind: 'trust', who: 'calloway', amount: -4 }] },
  },
  {
    // He has written about the principal and the book (config/story.ts), and you haven't become partners.
    id: 'sorrel-understanding',
    from: 'sorrel',
    when: {
      all: [
        { chapter: 'ch2' },
        { hoursInChapter: 24 },
        { any: [{ replied: 'sorrel-principal' }, { received: 'sorrel-final' }] },
        { not: { any: [{ flag: 'sorrel-partner' }, { flag: 'sorrel-war' }, { flag: 'sorrel-arrested' }, { flag: 'principal-paid' }] } },
      ],
    },
    mustAnswer: true,
    lines: [
      'Aurelio Sorrel. No, don’t hang up. That would be rude, and I’m never rude.',
      'I cast a wide net, and I mend the torn ones myself.',
      'Velma and I had an understanding. I’d like to know whether you and I have one too.',
    ],
    choices: [
      {
        label: 'We understand each other',
        say: 'We do. You’ll get what’s yours.',
        reply: ['Splendid. My youngest will stop by. He’s very punctual.'],
        effects: [{ kind: 'trust', who: 'sorrel', amount: 10 }, { kind: 'journal', text: 'Sorrel called. You told him he’d get what’s his.' }],
      },
      {
        label: 'Find someone else to scare',
        say: 'Velma’s gone. So is the arrangement.',
        reply: ['Brave. I collect brave people. They’re the ones with the most to lose.'],
        effects: [{ kind: 'trust', who: 'sorrel', amount: -15 }, { kind: 'journal', text: 'Sorrel called. You told him the arrangement died with Velma’s retirement.' }],
      },
    ],
    silence: { reply: ['Silence. Velma used to do that too. I’ll take it as a maybe.'], effects: [{ kind: 'trust', who: 'sorrel', amount: -5 }] },
  },
  {
    id: 'calloway-courtesy',
    from: 'calloway',
    when: { all: [{ met: 'calloway' }, { heat: 60 }] },
    lines: [
      'Calloway. Relax, this isn’t a raid. Raids don’t call ahead.',
      'Your name keeps coming up in my squad room. The arrow’s already flown; I’m deciding who stands in its way.',
    ],
    choices: [
      {
        label: 'I’ll keep it quiet',
        say: 'Message received. It’ll be a quiet week.',
        reply: ['Make it a quiet month.'],
        effects: [{ kind: 'trust', who: 'calloway', amount: 8 }],
      },
      {
        label: 'Is that a threat?',
        say: 'Is that a threat, Detective?',
        reply: ['It’s a courtesy. The next one won’t be.'],
        effects: [
          { kind: 'trust', who: 'calloway', amount: -8 },
          { kind: 'heat', amount: 5 },
        ],
      },
      {
        label: 'We could help each other',
        say: 'Maybe we could help each other.',
        reply: ['Careful. I’ll pretend I didn’t hear that. Mostly.'],
        effects: [{ kind: 'trust', who: 'calloway', amount: 4 }, { kind: 'flag', flag: 'offered-calloway' }],
        if: { trust: 'calloway', atLeast: 25 },
      },
    ],
    silence: { reply: ['Still there? Fine. Consider yourself warned.'], effects: [{ kind: 'trust', who: 'calloway', amount: -3 }] },
  },
  {
    // War, whichever way it started: the unpaid notice, a partner who talked to the police, or a
    // Friday you never turned up for. The letter comes first (config/story.ts `sorrel-war`,
    // `sorrel-knock`), then this, the same evening.
    id: 'sorrel-pier',
    from: 'sorrel',
    when: { all: [{ flag: 'sorrel-war' }, { any: [{ received: 'sorrel-war' }, { received: 'sorrel-knock' }] }, { time: [20, 23] }] },
    mustAnswer: true,
    lines: [
      'You’ve cost me a great deal of money. And, worse, a great deal of face.',
      'First I write. Then I telephone. There is no third thing.',
      'Pier Nine. Midnight. Come alone, and we’ll laugh about all of it.',
    ],
    choices: [
      { label: 'I’ll be there', say: 'Midnight. I’ll be there.', reply: ['Wonderful. Wear something warm. It gets cold on the water.'] },
      {
        label: 'I’ll bring Calloway',
        say: 'I’ll bring Detective Calloway. She loves a sea breeze.',
        reply: ['…Then I suppose we’ll talk another time.'],
        effects: [
          { kind: 'trust', who: 'calloway', amount: 5 },
          { kind: 'journal', text: 'Sorrel invited you to the pier at midnight. You said you’d bring Calloway. He hung up.' },
        ],
        if: { trust: 'calloway', atLeast: 25 },
      },
      {
        label: 'Not a chance',
        say: 'Not a chance, Aurelio.',
        reply: ['Pity. Then we’ll do it the impolite way.'],
        effects: [
          { kind: 'vandalism', condition: 40, why: 'You turned down Sorrel’s invitation to the pier.' },
          { kind: 'heat', amount: 8 },
          { kind: 'journal', text: 'You turned down Sorrel’s “meeting” at the pier. Your windows paid for it.' },
        ],
      },
    ],
    silence: { reply: ['Silence is an answer too. Not a clever one.'], effects: [{ kind: 'vandalism', condition: 40, why: 'You had nothing to say to Sorrel’s invitation.' }] },
  },
  // =================================================== Chapter 3 — Pier Nine
  {
    // Her word, and what it's worth. If you've read pages 41 to 48 you can say so; if you know whose
    // arrest they begin with, she hits back with the one thing you didn't know (docs, section 1a).
    id: 'calloway-deal',
    from: 'calloway',
    when: { all: [{ chapter: 'ch3' }, { hoursInChapter: 12 }, { met: 'calloway' }, { time: [10, 22] }] },
    lines: [
      'Calloway. I read the paper this morning. So did everyone.',
      'That’s my witness they’re asking about, and it’s my case you’re holding.',
      'Bring me the book, and your name never comes up. You have my word.',
    ],
    choices: [
      {
        label: 'Deal',
        say: 'Deal. Tell me how.',
        reply: ['Not at the station, and not with anybody watching. I’ll write.', 'All of it, mind. Every page.'],
        effects: [
          { kind: 'flag', flag: 'calloway-deal' },
          { kind: 'trust', who: 'calloway', amount: 5 },
          { kind: 'email', key: 'calloway-terms', delayHours: 20 },
          { kind: 'journal', text: 'You told Calloway she could have the book. She gave you her word.' },
        ],
      },
      {
        label: 'I don’t inform',
        say: 'I don’t inform, Detective. Not on anyone.',
        reply: ['Everybody informs. Velma did it for twenty years.', 'You have until Friday to be more sensible than she was.'],
        effects: [
          { kind: 'trust', who: 'calloway', amount: -5 },
          { kind: 'journal', text: 'You told Calloway you don’t inform.' },
        ],
      },
      {
        // The thought `first-name` follows: it's what makes Ruby ask.
        label: 'I’ve read 41 to 48',
        say: 'I’ve read pages 41 to 48, Rhea.',
        reply: [
          '…',
          'So that’s where they went.',
          'Don’t you dare be proud of yourself. You think I picked that boy?',
          'Velma gave me his name. First one she ever gave me.',
          '…I’ll write to you. You’ll have what you want.',
        ],
        if: { all: [{ flag: 'has-pages' }, { flag: 'knows-danny' }] },
        effects: [
          { kind: 'flag', flag: 'calloway-cornered' },
          { kind: 'trust', who: 'calloway', amount: -5 },
          { kind: 'email', key: 'calloway-price', delayHours: 3 },
          { kind: 'journal', text: 'You told Calloway you’d read the torn pages. She has to keep her word now.' },
        ],
      },
      {
        label: 'I’ve read 41 to 48',
        say: 'I’ve read pages 41 to 48, Rhea.',
        reply: ['…', 'So that’s where they went.', '…I’ll write to you. Don’t talk about this on a telephone again.'],
        if: { all: [{ flag: 'has-pages' }, { not: { flag: 'knows-danny' } }] },
        effects: [
          { kind: 'flag', flag: 'calloway-cornered' },
          { kind: 'trust', who: 'calloway', amount: -5 },
          { kind: 'email', key: 'calloway-price', delayHours: 3 },
          { kind: 'journal', text: 'You told Calloway you’d read the torn pages. She has to keep her word now.' },
        ],
      },
    ],
    silence: { reply: ['Nothing? Fine. I’ll write it down, and I never write things down.'], effects: [{ kind: 'email', key: 'calloway-offer', delayHours: 3 }] },
  },
  {
    // She never left (Ferry Point, like the postcard said). What she needs, and where she is, come by
    // mail an hour later (config/story.ts `velma-boat`) unless you hang up on her.
    id: 'velma-payphone',
    from: 'velma',
    // You already know whose name she gave first. If you don't, she tells you (`velma-dime`, below).
    when: { all: [{ chapter: 'ch3' }, { day: 19 }, { hoursInChapter: 60 }, { time: [20, 24] }, { flag: 'knows-debt' }, { not: { called: 'velma-dime' } }] },
    lines: [
      'It’s me, sweetheart. I’m in the telephone box at Ferry Point, and I have two dimes.',
      'I never left. I got as far as the end of the pier and I couldn’t afford the rest.',
      'There’s a man with a boat and a real beach at the other end of it. He wants fifteen thousand dollars by Friday.',
    ],
    choices: [
      {
        label: 'Where are you?',
        say: 'Where are you, Velma?',
        reply: ['Close enough to see your sign. It’s rusting beautifully.', 'I’ll send you the rest. I don’t like this telephone.'],
        effects: [
          { kind: 'trust', who: 'velma', amount: 6 },
          { kind: 'email', key: 'velma-boat', delayHours: 1 },
        ],
      },
      {
        label: 'Did you ever tell Ruby?',
        say: 'Danny Tierney. Did you ever tell Ruby?',
        reply: ['…', 'Did she read them?', 'No. Don’t answer that. That was my last dime.'],
        if: { flag: 'knows-debt' },
        effects: [
          { kind: 'email', key: 'velma-boat', delayHours: 1 },
          { kind: 'journal', text: 'You asked Velma whether she ever told Ruby who gave the police Danny’s name. She asked whether Ruby had read the pages.' },
        ],
      },
      {
        label: 'Hang up',
        say: 'You left me holding all of this. Goodbye, Velma.',
        reply: ['…Well. I did say you were quick.'],
        effects: [
          { kind: 'flag', flag: 'velma-ignored' },
          { kind: 'trust', who: 'velma', amount: -25 },
          { kind: 'journal', text: 'Velma called from a payphone at Ferry Point. You hung up on her.' },
        ],
      },
    ],
    silence: { reply: ['I can hear you breathing, darling. I’ll write it down for you.'], effects: [{ kind: 'email', key: 'velma-boat', delayHours: 1 }] },
  },
  {
    // The same call when nobody has told you whose name Velma gave first (you never had pages 41 to 48
    // to put to Calloway): Velma spends her second dime on it herself. Ruby asks you about it the next
    // day (config/ruby.ts `ruby-asks-v`), so nobody reaches the Crossroads without that choice.
    id: 'velma-dime',
    from: 'velma',
    when: { all: [{ chapter: 'ch3' }, { day: 19 }, { hoursInChapter: 60 }, { time: [20, 24] }, { not: { flag: 'knows-debt' } }, { not: { called: 'velma-payphone' } }] },
    lines: [
      'It’s me, sweetheart. I’m in the telephone box at Ferry Point, and I have two dimes.',
      'I never left. I got as far as the end of the pier and I couldn’t afford the rest.',
      'There’s a man with a boat and a real beach at the other end of it. He wants fifteen thousand dollars by Friday.',
      'That was the first dime. The second is for something I owe Ruby, and I can’t say it to her.',
      'Six years ago Rhea Calloway needed a name for forty radios at Pier Nine. I gave her Danny Tierney’s. Ruby’s brother.',
      'Then Sorrel sent Rhea an envelope, and it stopped being a mistake.',
    ],
    choices: [
      {
        label: 'Why tell me?',
        say: 'Why are you telling me?',
        reply: ['Because she’ll ask you. She’s been working up to it for six years.', 'I’ll send you the rest. That was my last dime.'],
        effects: [
          { kind: 'trust', who: 'velma', amount: 4 },
          { kind: 'email', key: 'velma-boat', delayHours: 1 },
        ],
      },
      {
        label: 'Tell her yourself',
        say: 'Tell her yourself, Velma.',
        reply: ['I never could. Why do you think I left her with you?', 'I’ll send you the rest.'],
        effects: [{ kind: 'email', key: 'velma-boat', delayHours: 1 }],
      },
      {
        label: 'Hang up',
        say: 'You left me holding all of this. Goodbye, Velma.',
        reply: ['…Well. I did say you were quick.'],
        effects: [
          { kind: 'flag', flag: 'velma-ignored' },
          { kind: 'trust', who: 'velma', amount: -25 },
          { kind: 'journal', text: 'Velma called from a payphone at Ferry Point. You hung up on her.' },
        ],
      },
    ],
    silence: { reply: ['I can hear you breathing, darling. I’ll write the rest down for you.'], effects: [{ kind: 'email', key: 'velma-boat', delayHours: 1 }] },
  },
  {
    // Two days to go. Silvio has heard you somewhere before: on a house phone, one morning.
    id: 'sorrel-voice',
    from: 'sorrel',
    when: { all: [{ chapter: 'ch3' }, { flag: 'sorrel-friday' }, { deadline: 56 }, { not: { deadline: 32 } }, { time: [17, 20] }, { not: { any: [{ flag: 'sorrel-war' }, { flag: 'sorrel-arrested' }] } }] },
    lines: [
      'Aurelio Sorrel. I telephone to confirm our appointment. It’s only polite.',
      'My youngest is here with me. He says he knows your voice, and he can’t say from where. It’s ruining his sleep.',
      'Friday, midnight. You’ll bring what’s mine?',
    ],
    choices: [
      {
        label: 'I’ll be there',
        say: 'Friday, midnight. I’ll be there.',
        reply: ['Wonderful. Wear something warm. It gets cold on the water.'],
        effects: [{ kind: 'trust', who: 'sorrel', amount: 6 }],
      },
      {
        label: 'I haven’t decided',
        say: 'I haven’t decided yet.',
        reply: ['Of course you have. You just haven’t told yourself.'],
        effects: [{ kind: 'trust', who: 'sorrel', amount: -3 }],
      },
      {
        // The same words that made him let go of Ruby's arm. It's the best line you'll ever have, and it costs the pier.
        label: 'His father’s on the line',
        say: 'Tell him his father’s on the line.',
        reply: ['…', 'He has gone quite white. How very interesting.', 'Do come on Friday. We’ll have so much more to talk about.'],
        if: { answered: 'danny-silvio' },
        effects: [
          { kind: 'flag', flag: 'silvio-knows' },
          { kind: 'trust', who: 'sorrel', amount: -20 },
          { kind: 'text', key: 'ruby-silvio', delayHours: 5 },
          { kind: 'journal', text: 'Silvio Sorrel knows now whose voice it was on the house phone that morning.' },
        ],
      },
    ],
    silence: { reply: ['Silence again. My son will be up all night.'], effects: [{ kind: 'trust', who: 'sorrel', amount: -3 }] },
  },

  // ---- Your last day (config/endings.ts CROSSROADS): somebody hears what you chose.
  {
    // You're giving Calloway the book. Sorrel knows within the day: she's been on his payroll for six
    // years, and it was she who told him you'd been talking to the police (config/story.ts `sorrel-betrayal`).
    id: 'sorrel-bird',
    from: 'sorrel',
    when: { all: [{ exit: 'to-calloway' }, { time: [9, 18] }] },
    lines: [
      'Aurelio Sorrel. A little bird tells me you have ordered a car.',
      'It is the same little bird as always. It sings to me once a month, on a Tuesday, for an envelope.',
      'She will take your book, and sooner or later she will sell me your name. I will only be buying back what is mine.',
    ],
    choices: [
      { label: 'She gave me her word', say: 'She gave me her word.', reply: ['She gave me hers too. Six years ago, on a Tuesday.', 'Enjoy the car.'] },
      { label: 'Why tell me?', say: 'Why are you telling me this?', reply: ['So that when she does, you will know whom to thank.'] },
    ],
    silence: { reply: ['A careful man. Rhea likes careful men. They sign things.'] },
  },
  {
    // You're giving Nina the book, and the Herald has rung the station for a comment.
    id: 'calloway-herald',
    from: 'calloway',
    when: { all: [{ exit: 'to-nina' }, { met: 'calloway' }, { time: [10, 18] }] },
    lines: [
      'Calloway. The Herald rang the station for a comment. On everybody.',
      'Twenty years of Rustport, starting tomorrow, and some of it is mine.',
      'When it runs, nobody in my department will lift a finger for you. I want you to understand that I mean nobody.',
    ],
    choices: [
      {
        label: 'I understand',
        say: 'I understand, Detective.',
        reply: ['No. But you will.'],
        effects: [{ kind: 'heat', amount: 6 }, { kind: 'journal', text: 'Calloway called about the Herald. When the book runs, nobody in her department will help you.' }],
      },
      {
        label: 'You had six years',
        say: 'You had six years to be somebody else.',
        reply: ['…', 'So did Velma.'],
        effects: [
          { kind: 'trust', who: 'calloway', amount: -5 },
          { kind: 'heat', amount: 8 },
          { kind: 'journal', text: 'Calloway called about the Herald. When the book runs, nobody in her department will help you.' },
        ],
      },
    ],
    silence: {
      reply: ['Good. Say nothing. It’s a habit worth starting.'],
      effects: [{ kind: 'heat', amount: 6 }, { kind: 'journal', text: 'Calloway called about the Herald. When the book runs, nobody in her department will help you.' }],
    },
  },
];

export const CALL_BY_ID = new Map(CALLS.map((c) => [c.id, c]));
