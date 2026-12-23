import { SORREL_KNOWS_HOME, SORREL_SAW_YOU, SORREL_SEARCHES, type Cond } from './plot';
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

/** Ruby has told you who had hold of her arm (config/ruby.ts). */
const TOLD_SILVIO: Cond = { any: [{ answered: 'danny-silvio' }, { answered: 'danny-silvio-booked' }] };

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
    // Ruby left before she could hand it over: she left it behind. The story needs the book.
    id: 'book-left',
    when: { all: [{ not: { works: 'ruby' } }, { not: { received: 'ruby-book' } }, { not: { flag: 'book-read' } }, { day: 2, hour: 10 }] },
    lines: [
      'Ruby left something behind the towels in 4B, with a note on it: “From V.”',
      'A little black book. Twenty years of Rustport in Velma’s handwriting.',
      'Names, dates, amounts. Half the harbour is in here, and some of the other half.',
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
    // Velma's postcard (config/story.ts `ch2-velma`): she never left.
    id: 'postcard',
    lines: ['The postcard’s stamped Ferry Point sorting office.', 'That’s a long way from any beach.'],
  },
  {
    // Sorrel's letter about the principal (`sorrel-principal`, or `sorrel-final`).
    id: 'forty-thousand',
    lines: ['Forty thousand dollars. Velma never mentioned it.', 'And he’d swap all of it for one little black book. So that’s what it’s worth, at least.'],
    onPlay: [{ kind: 'journal', text: 'Velma borrowed $40,000 from Sorrel, with the business as security. He’d take her book instead.' }],
  },
  {
    // You went to dinner yourself (`sorrel-dinner`). The youngest has only ever heard your voice.
    id: 'sorrel-dinner',
    lines: [
      'Sorrel carves the fish himself, and asks if I have a family. I said no.',
      'His youngest never looked at my face. He listened to me, like a man trying to place a song.',
    ],
    onPlay: [{ kind: 'flag', flag: 'sorrel-dined' }],
  },
  {
    // The order that asks for Ruby by name (config/orders.ts `that-client`).
    id: 'that-client',
    lines: ['He wants Ruby by name, at the one place she won’t go before noon.', 'I sent it on to her. She answered before I’d put the phone down.'],
  },
  {
    id: 'd-upriver',
    when: { all: [{ chapter: 'ch2' }, { flag: 'book-read' }, { hoursInChapter: 56 }] },
    lines: ['There’s a line in the book I can’t place. “D., upriver.” Two hundred a month, every month, for six years.', 'Velma didn’t do charity.'],
  },
  {
    // Ruby's surname, and her brother's (docs/STORY_RUSTPORT.md, section 1a). Nothing more than that yet.
    id: 'tierney-letter',
    when: { all: [{ chapter: 'ch2' }, { works: 'ruby' }, { day: 9, hour: 12 }, { not: { flag: 'knows-danny' } }] },
    lines: ['There was a letter at 4B for a “Miss R. Tierney”, postmarked upriver. The state prison is upriver.', 'I left it on Ruby’s chair and didn’t ask.'],
  },
  {
    // The Herald's interview (`herald-interview`), with the article it leads to: you went yourself…
    id: 'interview',
    lines: [
      'Nina Sol asked about the curtains, the music, the neighbours. Then she put her pen away.',
      '“Off the record. Did Velma really retire?”',
      'I said she sends postcards. Then somebody took my picture.',
    ],
    onPlay: [
      { kind: 'rep', amount: 6 },
      { kind: 'heat', amount: 6 },
      {
        kind: 'article',
        category: 'Nightlife',
        headline: 'Meet the discreet new name in Rustport nightlife',
        deck: 'A rare interview with the person the whole harbor district is whispering about.',
        body: 'Over coffee that went cold, Rustport’s newest nightlife operator talked about hospitality, safety and “treating people like adults”. Business, he says, is good. He is pictured above, against his better judgement.',
      },
      { kind: 'text', key: 'herald-photo', delayHours: 2 },
      { kind: 'journal', text: 'Nina Sol’s profile ran in the Herald, with your photograph.' },
    ],
  },
  {
    // …you sent Ruby…
    id: 'interview-ruby',
    lines: ['Ruby talked to the Herald for me. I read it in the paper, like everybody else.'],
    onPlay: [
      { kind: 'rep', amount: 5 },
      { kind: 'heat', amount: 4 },
      {
        kind: 'article',
        category: 'Nightlife',
        headline: 'The woman who answers the door',
        deck: 'Rustport’s newest night spot sends its best to speak for it.',
        body: 'She gave her name as R., took two sugars, and answered every question but three. Her employer, she says, is “tired, polite, and not here”. Asked whether anybody has ever seen him, she looked at the clock.',
      },
      { kind: 'text', key: 'ruby-nina', delayHours: 2 },
      { kind: 'journal', text: 'Nina Sol’s profile ran in the Herald. Ruby did the talking.' },
    ],
  },
  {
    // …or you were a voice on the telephone, which made the city curious.
    id: 'interview-phone',
    lines: [
      'Ten minutes on the phone with Nina Sol. At nine, I heard her stop typing.',
      '“Off the record. Did Velma really retire?”',
      'I said she sends postcards. It was quiet on the line for a while.',
    ],
    onPlay: [
      { kind: 'rep', amount: 4 },
      { kind: 'heat', amount: 3 },
      { kind: 'modifier', mod: 'demand', mult: 1.1, days: 4, label: '📰 A voice on the telephone' },
      {
        kind: 'article',
        category: 'Nightlife',
        headline: 'A voice on the telephone',
        deck: 'Who runs Rustport’s newest night spot? The Herald asked. He rang back from a number that doesn’t exist.',
        body: 'He talked for ten minutes about hospitality, safety and “treating people like adults”, and for none about himself. Nobody the Herald spoke to has ever seen him. The florist says he’s tall. The barber says he’s two people.',
      },
      { kind: 'journal', text: 'Nina Sol’s profile ran in the Herald. To the city, you’re a voice on the telephone.' },
    ],
  },
  {
    // Ruby's text about 4B (config/ruby.ts `ruby-4b`).
    id: 'card-gone',
    lines: ['My real name, on a business card, in a coat I gave away.', 'Velma painted a different one on the sign so nobody would ever need it.'],
  },
  {
    // The same night, when Ruby isn't there to tell you.
    id: 'card-gone-alone',
    when: { all: [SORREL_SEARCHES, { not: { works: 'ruby' } }, { time: [9, 22] }] },
    lines: [
      'Somebody’s been through 4B. Every drawer, every towel. Nothing’s gone.',
      'Except the {company} card from the pocket of my grey coat, on the hook behind the door.',
      'Velma painted a different name on the sign so nobody would ever need that one.',
    ],
    onPlay: [
      { kind: 'flag', flag: 'card-gone' },
      { kind: 'journal', text: 'Somebody searched Unit 4B for Velma’s book. All they took was the business card in your coat pocket, with your real name on it.' },
    ],
  },
  {
    // The man with the nice suit (config/home.ts `pickup-man`).
    id: 'harbor-hill',
    lines: ['Sorrel doesn’t break windows on Harbor Hill.', 'He doesn’t need to.'],
    onPlay: [{ kind: 'journal', text: 'A man in a nice suit asked your wife for a photo of you.' }],
  },
  {
    // Councilman Purdy's letter (`purdy-nervous`).
    id: 'purdy-page',
    lines: ['I looked him up. Page 112: “D.P.”, every Tuesday for nine years, in through the laundry.', 'And in the margin, in Velma’s hand: “Tips badly. Talks about housing.”'],
  },
  {
    // Ruby told you how Velma left (`ruby-ferry`). The flag is what lets her offer the pages next.
    id: 'ferry-point',
    lines: ['Ferry Point, three in the morning, headlights off. One bag.', 'The postcard was stamped there too.', 'People don’t retire like that. They hide like that.'],
    onPlay: [{ kind: 'flag', flag: 'ferry-point' }],
  },
  {
    // Pages 41 to 48 (config/ruby.ts `ruby-gives`): what Calloway really wants.
    id: 'the-pages',
    lines: [
      'Pages 41 to 48. “R.C.”, every month for six years. Sorrel’s envelopes.',
      'Calloway doesn’t want the book.',
      'She wants these eight pages gone.',
    ],
    onPlay: [
      { kind: 'flag', flag: 'has-pages' },
      { kind: 'text', key: 'danny', delayHours: 20 },
      { kind: 'journal', text: 'Ruby gave you pages 41 to 48: what Sorrel has paid Detective Calloway, every month for six years.' },
    ],
  },
  {
    // Ruby has told you who Silvio is: you have heard of him before.
    id: 'silvio',
    when: { all: [TOLD_SILVIO, { any: [{ texted: 'pickup-man' }, { texted: 'playground-man' }] }] },
    lines: ['Nice suit. Weird smile. An old friend from {company} who’d like a photograph.', 'Now I know whose son was talking to my wife.'],
  },
  {
    // And the next morning at nine, the other thing you know about him.
    id: 'silvio-s',
    when: { all: [TOLD_SILVIO, { flag: 'that-client-wrote' }, { time: [9, 10] }] },
    lines: ['S., room 512, nine in the morning. No questions about his name.', 'I don’t have any left.'],
  },
  {
    // She quit, or you let her go, with the torn pages…
    id: 'ruby-gone-pages',
    when: { all: [{ not: { works: 'ruby' } }, { all: [{ received: 'ruby-pages' }, { not: { texted: 'ruby-gives' } }] }] },
    lines: [
      'Ruby’s gone. So are pages 41 to 48.',
      'There’s a grey coat on the hook in 4B. My old {company} card is still in the pocket.',
      'She always knew exactly who I was.',
    ],
    onPlay: [{ kind: 'journal', text: 'Ruby left, and the torn pages went with her. There was a coat on the hook in 4B, and it was yours.' }],
  },
  {
    // …or with whatever she never got round to telling you.
    id: 'ruby-gone',
    when: { all: [{ not: { works: 'ruby' } }, { day: 2 }, { not: { all: [{ received: 'ruby-pages' }, { not: { texted: 'ruby-gives' } }] } }] },
    lines: [
      'Ruby’s gone. One bag, no note.',
      'There’s a grey coat on the hook in 4B. My old {company} card is still in the pocket.',
      'She always knew exactly who I was.',
    ],
    onPlay: [{ kind: 'journal', text: 'Ruby left. There was a coat on the hook in 4B, and it was yours.' }],
  },
  {
    // The Herald's front page (config/story.ts `nina-front`): the end of chapter 2.
    id: 'front-page',
    lines: ['“Where is Velma Rousseau?” Page one, above the fold.', 'So now everyone knows there’s a book. And everyone can guess who has it.', 'Every net in Rustport just turned round.'],
  },
  {
    id: 'midnight-laugh',
    when: { any: [{ called: 'sorrel-pier', choice: 1 }, { called: 'sorrel-pier', choice: 2 }, { called: 'sorrel-pier', choice: -1 }] },
    lines: ['Midnight at Pier Nine, and I wasn’t on it.', 'Cheated death again. I laughed about it, alone, with every light off.'],
  },
  {
    // The Countess, whose story isn't this one: all there is of her is an initial.
    id: 'lumen',
    when: { unlocked: 'lumen' },
    lines: ['Lumen City. Glass towers, old money, and nobody who knows my name yet.', 'There’s one line about it in Velma’s book. “C.”, and no amount. She underlined it twice.'],
  },

  // =================================================== Chapter 3 — Pier Nine
  {
    id: 'chapter-3',
    when: { all: [{ chapter: 'ch3' }, { hoursInChapter: 1 }] },
    lines: ['Velma kept this town quiet for twenty years with that book.', 'I’ve had it two weeks, and it’s on page one.'],
  },
  {
    // Sorrel's letter (config/story.ts `sorrel-ultimatum`): what he knows about you…
    id: 'gull-lane',
    when: { all: [{ chapter: 'ch3' }, { flag: 'sorrel-friday' }, { hoursInChapter: 4 }, SORREL_SAW_YOU] },
    lines: ['Gull Lane. He didn’t write the number. He wanted me to notice that he didn’t.', 'Velma told me to keep my face to myself. It was the only thing she ever told me twice.'],
  },
  {
    // …he found it without ever seeing you: the card from your coat (config/plot.ts SORREL_SEARCHES).
    id: 'gull-lane-card',
    when: { all: [{ chapter: 'ch3' }, { flag: 'sorrel-friday' }, { hoursInChapter: 4 }, SORREL_KNOWS_HOME, { not: SORREL_SAW_YOU }] },
    lines: ['Gull Lane. He didn’t write the number. He wanted me to notice that he didn’t.', 'Nobody had to see my face. A business card in a coat pocket was enough.'],
  },
  {
    // …or who he knows instead.
    id: 'miss-tierney',
    when: { all: [{ chapter: 'ch3' }, { flag: 'sorrel-friday' }, { hoursInChapter: 4 }, { not: SORREL_KNOWS_HOME }] },
    lines: ['Miss Tierney. That’s the name on Ruby’s letters from upriver.', 'Nobody in this city knows my face, so he’s picked the one everybody knows.'],
  },
  {
    // Whose name it was (docs/STORY_RUSTPORT.md, section 1a): Calloway told you on the telephone, or
    // in her letter. Ruby asks a few hours later (config/ruby.ts `ruby-asks`).
    id: 'first-name',
    // (Not if Velma told you first.)
    when: { all: [{ not: { called: 'velma-dime' } }, { any: [{ called: 'calloway-deal', choice: 2 }, { all: [{ received: 'calloway-price' }, { flag: 'knows-danny' }] }] }] },
    lines: [
      'Velma gave them Danny. The first name she ever gave.',
      'Then she found his sister a job, and sent two hundred a month upriver for six years.',
      '“D., upriver.” It was never charity. It was interest.',
    ],
    onPlay: [
      { kind: 'flag', flag: 'knows-debt' },
      { kind: 'text', key: 'ruby-asks', delayHours: 5 },
      { kind: 'journal', text: 'It was Velma who gave the police Danny’s name. Ruby doesn’t know.' },
    ],
  },
  {
    // …or Velma told you herself, with her second dime (config/calls.ts `velma-dime`): straight after the
    // call, or once her letter has come if you never heard it. Ruby asks the next day.
    id: 'last-dime',
    when: {
      any: [
        { called: 'velma-dime', choice: 0 },
        { called: 'velma-dime', choice: 1 },
        { called: 'velma-dime', choice: 2 },
        { all: [{ called: 'velma-dime' }, { received: 'velma-boat' }] },
      ],
    },
    lines: [
      'Two dimes. She spent the second one on Danny Tierney.',
      'Then she found his sister a job, and sent two hundred a month upriver for six years.',
      '“D., upriver.” It was never charity. It was interest.',
    ],
    onPlay: [
      { kind: 'flag', flag: 'knows-debt' },
      { kind: 'flag', flag: 'knows-danny' },
      { kind: 'text', key: 'ruby-asks-v', delayHours: 14 },
      { kind: 'journal', text: 'Velma told you herself: six years ago she gave Calloway Danny Tierney’s name. Ruby doesn’t know.' },
    ],
  },
  {
    // She's asking you what Velma never told her.
    id: 'ruby-asks',
    lines: ['She’s asking me the one thing Velma never told her.', 'At home I decide every day what somebody else gets to know. I’ve become very good at it.'],
  },
  {
    // Nina's offer sends you to the last page with writing on it. It explains `velma-knows`.
    id: 'page-211',
    lines: [
      'Page 211, the last one with ink on it. No name, only “my successor”.',
      '“Never met. Kind voice. Married, one boy, Harbor Hill. He’ll do.”',
      'It’s dated three weeks before I ever rang her.',
    ],
  },
  {
    // You tore it out before anyone else could read it.
    id: 'own-page',
    lines: ['I tore it out neatly, close to the spine.', 'So that’s how that feels.'],
  },
  {
    // The day she and Ruby had lunch side by side (config/home.ts `bench`, config/ruby.ts `bench-ruby`).
    id: 'bench',
    when: { answered: 'bench-ruby' },
    lines: ['The two women who know my face had lunch together today.', 'They talked about the weather, and they liked each other.', 'I’ve never been so frightened in my life.'],
  },
  {
    // You took Velma the money yourself (`velma-boat`): the first time she sees you, and the last.
    id: 'patience',
    lines: [
      'A blue boat, a kettle, a coat two sizes too big for her.',
      'She held the lamp up to me for a long time. “So that’s what you look like.”',
      '“I did tell you not to show anybody,” she said. And then she put the lamp out.',
    ],
  },
  {
    // You told Sorrel where she was (`sorrel-saltmarsh`).
    id: 'sold-velma',
    lines: ['The Herald gave it five lines. An empty boat off Saltmarsh.', 'The kettle was still warm.', 'I keep telling myself it was only an address.'],
  },
  {
    // Thursday evening, as the Crossroads opens (config/plot.ts `c3-offers`).
    id: 'thursday',
    when: { all: [{ chapter: 'ch3' }, { deadline: 31 }, { not: { deadline: 0 } }] },
    lines: ['Tomorrow’s Friday.', 'Everyone in Rustport has told me what they’d do with the book. Nobody’s asked what it’s doing to me.'],
  },
  {
    // Friday's midnight went by without you (`sorrel-knock`).
    id: 'let-him-wait',
    lines: ['Friday, midnight, Pier Nine. I let him wait.', 'He did warn me how it goes. First he writes. Then he telephones.'],
  },
  {
    // He has written and telephoned since Friday's midnight went by, and that's all the warning there is:
    // the end of Sunday is the third time (config/endings.ts FATE_RULES).
    id: 'third-knock',
    when: { all: [{ received: 'sorrel-knock' }, { any: [{ called: 'sorrel-pier' }, { deadline: -23 }] }, { not: { ended: true } }] },
    lines: [
      'He wrote. He telephoned. There is no third thing.',
      'Velma said death knocks twice. She never said what he does after that.',
      'Sunday night. Whatever happens to the book has to happen before Sunday is over.',
    ],
    onPlay: [{ kind: 'journal', text: 'Sorrel has written and telephoned. There is no third thing: whatever happens to Velma’s book has to happen before Sunday is over.' }],
  },
  {
    // You're giving Calloway the book, and Sorrel has just told you who his little bird is (config/calls.ts `sorrel-bird`).
    id: 'little-bird',
    when: { called: 'sorrel-bird' },
    lines: [
      'A little bird. Once a month, on a Tuesday.',
      'Calloway didn’t only take his envelopes. She told him things. She told him about me.',
      'And I’m about to get into her car.',
    ],
    onPlay: [{ kind: 'journal', text: 'Sorrel called about Calloway’s car. His little bird was Calloway: she has been telling him things for six years.' }],
  },
];
