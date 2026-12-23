import { N_ } from '../i18n';
import type { HomeBeat } from './home';
import { SORREL_SEARCHES } from './plot';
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
 * it's only ever “that morning” or “last time”. She tells it twice: once you've turned down
 * `that-client` for her (`that-morning`), and again, with the names in, once she has given you the
 * torn pages (`danny`, then `danny-silvio`).
 *
 * What she doesn't know: who gave the police Danny's name. In chapter 3 you do, and she asks
 * (`ruby-asks`). Once you've told her the truth she never mentions V again, in any beat.
 */
export const RUBY = {
  // i18n: How Ruby is saved in the phone: a cover name, as if she were the plumber (her real name must not show). R. is her initial.
  contact: N_('R. Plumbing'),
  /** Before you've given her a cover name (her first question). */
  unnamed: 'R.',
  emoji: '🔧',
  hue: 170,
  /** She works nights: she texts from late morning until five (hours past midnight are fine). */
  awakeFrom: 11,
  awakeTo: 5,
  /** Hours she waits for an answer (beats can override). */
  replyHours: 6,
  /** Quiet minutes between conversations. */
  beatGapMinutes: 45,
  /** Messages kept in the thread (the oldest are dropped). */
  keep: 150,
};

const trust = (amount: number): StoryEffect => ({ kind: 'trust', who: 'ruby', amount });

/** The end of the first version of that morning: it was she who gave Velma your name. */
const GAVE_YOUR_NAME = '(You made him disappear and nobody saw you do it. That’s why I gave V your name.)';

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

  // ================================================== Chapter 2 — Torn Nets
  {
    // Velma's postcard (config/story.ts `ch2-velma`). What V was to her: another answer every time.
    id: 'ruby-postcard',
    when: { all: [{ chapter: 'ch2' }, { received: 'ch2-velma' }, { hoursInChapter: 28 }] },
    texts: ['V sent me a postcard too.', '(Same beach. Same chair.)'],
    replies: [
      { label: 'What was V to you?', text: 'You never said what she was to you.', answer: ['My boss.', 'That’s you now. Go to work.'] },
      { label: 'Do you miss her?', text: 'Do you miss her?', answer: ['I miss her coffee.', '(It was terrible coffee.)'], effects: [trust(1)] },
    ],
  },
  {
    // Sorrel's sons have been through 4B looking for the book (config/plot.ts SORREL_SEARCHES). They
    // didn't find it. What they took instead is how Silvio finds your wife (config/home.ts `pickup-man`).
    id: 'ruby-4b',
    when: { all: [SORREL_SEARCHES, { time: [12, 20] }] },
    onArrive: [
      { kind: 'flag', flag: 'card-gone' },
      { kind: 'journal', text: 'Somebody searched Unit 4B for Velma’s book. All they took was the business card in your coat pocket, with your real name on it.' },
      { kind: 'think', key: 'card-gone', delayHours: 0.5 },
    ],
    texts: [
      'Somebody was in 4B last night. The lock’s fine, so they had a key, or they’re good.',
      'Every drawer. Every towel. They were looking for something small and black.',
      '(Your coat’s still on the door. The card in the pocket isn’t.)',
    ],
    replies: [
      { label: 'Which card?', text: 'What card?', answer: ['{company}. Your name on it.', '(Your real one.)'], effects: [trust(1)] },
      { label: 'Did they find it?', text: 'Did they find it?', answer: ['No.', '(Somebody keeps moving it. I wonder who.)'], effects: [trust(1)] },
      { label: 'Are you all right?', text: 'Are you all right?', answer: ['I wasn’t here.', '(That’s why I’m all right.)'], effects: [trust(3)] },
    ],
    noReply: { answer: ['I had the lock changed.'] },
  },
  {
    // You sent her to the Herald's interview (config/story.ts `herald-interview`).
    id: 'ruby-nina',
    texts: ['Did your interview. (She liked my jacket.)', 'She asked me if V really retired. I said she sends postcards.'],
    replies: [
      { label: 'Thank you', text: 'Thank you for going.', answer: ['That’s another morning you owe me.'], effects: [trust(2)] },
      { label: 'Did she believe you?', text: 'Did she believe you?', answer: ['No.', '(I wouldn’t either.)'] },
    ],
  },
  {
    // You sent her to dinner with the Sorrels (`sorrel-dinner`). She has met the youngest before.
    id: 'ruby-sorrel',
    onArrive: [{ kind: 'flag', flag: 'sorrel-dined' }],
    texts: ['Had your dinner. It was fish.', 'They put the youngest one next to me.', '(We’ve met.)'],
    replies: [
      { label: 'Met how?', text: 'Met how?', answer: ['Eat your own fish, boss.'], effects: [trust(-2)] },
      { label: 'I’m sorry', text: 'I’m sorry. I should have gone.', answer: ['Yes.'], effects: [trust(3)] },
    ],
  },
  {
    // A client asks for her by name (config/orders.ts). You can settle it here or in his own thread.
    id: 'that-client',
    texts: ['No.'],
    replies: [
      { label: 'Then it’s no', text: 'Then it’s no. I’ll tell him.', answer: ['Ok.', '(Thanks.)'], effects: [{ kind: 'declineOrder', order: 'that-client' }] },
      { label: 'Who is he?', text: 'Who is he?', answer: ['Nobody you want to meet.', 'It’s still no.'] },
      { label: 'It’s $5,000', text: 'It’s five thousand dollars, Ruby.', answer: ['I can count.'], effects: [trust(-4)] },
    ],
    noReply: { answer: ['It’s still no.'] },
  },
  {
    // You booked her with him anyway.
    id: 'that-client-yes',
    texts: ['Nine o’clock. Fine.', '(I thought you of all people.)'],
    replies: [
      { label: 'I’m sorry', text: 'I’m sorry.', answer: ['No you’re not. You’re paid.'] },
      { label: 'It’s one morning', text: 'It’s one morning.', answer: ['So was the last one.'], effects: [trust(-4)] },
    ],
  },
  {
    // The first version of that morning, in the small hours after you turned him down.
    id: 'that-morning',
    when: { all: [{ flag: 'refused-that-client' }, { time: [2, 5] }] },
    onArrive: [{ kind: 'journal', text: 'Ruby told you about that morning at Rustport House, and why she gave Velma your name.' }],
    texts: [
      'You awake?',
      'That was a lot of money.',
      'That morning I’d had too much to drink. He had hold of my arm, he wasn’t letting go, and that whole lobby was looking at its shoes.',
      'You picked up the house phone.',
    ],
    replies: [
      { label: 'Anyone would have', text: 'Anyone would have.', answer: ['Nobody did.', GAVE_YOUR_NAME], effects: [trust(5)] },
      { label: 'You didn’t know me', text: 'You didn’t even know who I was.', answer: ['There’s a card in your coat pocket.', GAVE_YOUR_NAME], effects: [trust(5)] },
    ],
    replyHours: 3,
    noReply: { answer: ['You’re asleep. Good.', GAVE_YOUR_NAME], effects: [trust(2)] },
  },
  {
    // The torn pages (config/story.ts `ruby-pages`): you asked too soon…
    id: 'ruby-not-yet',
    texts: ['Not yet.', '(Ask me again by not asking.)'],
  },
  {
    // …or you gave her an order…
    id: 'ruby-no',
    texts: ['No.', 'She said whoever deserves the place.', '(That wasn’t it.)'],
  },
  {
    // …and once she trusts you enough, they're yours.
    id: 'ruby-gives',
    when: { all: [{ replied: 'ruby-pages' }, { trust: 'ruby', atLeast: 75 }, { not: { replied: 'ruby-pages', choice: 3 } }, { not: { flag: 'has-pages' } }] },
    onArrive: [{ kind: 'think', key: 'the-pages', delayHours: 2 }],
    texts: ['4B. Behind the towels.', '(You’ve read everything else on that shelf.)'],
    replies: [
      { label: 'Why now?', text: 'Why now?', answer: ['She said whoever deserves the place.', '(I decided.)'] },
      { label: 'Thank you', text: 'Thank you, Ruby.', answer: ['Read them sitting down.'], effects: [trust(3)] },
    ],
    noReply: { answer: ['Read them sitting down.'] },
  },
  {
    // The second version (section 1a): whose arrest that first date is…
    id: 'danny',
    onArrive: [
      { kind: 'flag', flag: 'knows-danny' },
      { kind: 'journal', text: 'Ruby’s brother Danny is serving eight years for a theft at Pier Nine that he had no part in. Page 41 starts on the day he was arrested.' },
    ],
    texts: [
      'So you read them. (So did I. The night she left.)',
      'Look at the first date on page 41.',
      'My brother’s name is Danny. That’s the day they came for him.',
      'He worked nights at Pier Nine. Forty radios went out of the building and somebody put the watchman in the hospital.',
      'It wasn’t Danny. Your detective knew it wasn’t. Then the first envelope came, and she stopped knowing it.',
    ],
    replies: [
      { label: 'How long did he get?', text: 'How long did he get?', answer: ['Eight years.', 'Six of them are gone.'], effects: [trust(3)] },
      { label: 'Why not tell me?', text: 'Why didn’t you tell me before?', answer: ['People help you differently when they know why.', '(I liked how you did it the first time.)'], effects: [trust(3)] },
    ],
    noReply: { answer: ['You don’t have to say anything.'] },
  },
  {
    // …and who had hold of her arm. An hour later: it took her that long.
    id: 'danny-silvio',
    when: { all: [{ answered: 'danny' }, { not: { flag: 'took-that-client' } }] },
    texts: [
      'One more thing and then I’ll go to work.',
      'That morning was six years to the day. That’s why I’d been drinking.',
      'The man who had my arm was Silvio Sorrel. He was telling me about the idiot upriver who’s doing his time for him.',
      '(He had no idea whose sister he was telling.)',
      'And then the front desk told him his father was on the line.',
    ],
    replies: [
      { label: 'I had no idea', text: 'I just wanted him to let go of you.', answer: ['I know.', '(That’s why it was you.)'], effects: [trust(3)] },
      { label: 'What do we do now?', text: 'What do we do now?', answer: ['Work.', '(And keep those pages dry.)'], effects: [trust(2)] },
    ],
    noReply: { answer: ['Anyway. Work.'] },
  },
  {
    // The same, if you booked her with him (config/orders.ts `that-client`): she never told you the first version.
    id: 'danny-silvio-booked',
    when: { all: [{ answered: 'danny' }, { flag: 'took-that-client' }] },
    texts: [
      'One more thing and then I’ll go to work.',
      'The morning you gave me your coat was six years to the day. I’d been drinking.',
      'The man who had hold of my arm was telling me about the idiot upriver who’s doing his time for him. Then you picked up the house phone.',
      'His name is Silvio Sorrel.',
      '(You’ve done business with him since. Room 512.)',
    ],
    replies: [
      { label: 'I’m sorry', text: 'I’m sorry, Ruby. I didn’t know.', answer: ['No. You didn’t ask.', '(Now you know.)'], effects: [trust(2)] },
      { label: 'Why did you go?', text: 'Why did you go?', answer: ['You’d booked it.'] },
    ],
    noReply: { answer: ['Anyway. Work.'] },
  },

  // =================================================== Chapter 3 — Pier Nine
  {
    // You know whose name Velma gave first (config/thoughts.ts `first-name`). She doesn't. Telling
    // her, or deciding for her what she ought to know, is the choice the whole chapter turns on.
    id: 'ruby-asks',
    onArrive: [{ kind: 'think', key: 'ruby-asks', delayHours: 0.1 }],
    texts: ['You talked to your detective.', '(Did she say anything about V?)'],
    replies: [
      {
        label: 'Tell her the truth',
        text: 'It was Velma who gave her Danny’s name. The first name she ever gave.',
        answer: ['…', 'Ok.', 'Don’t book me tonight.'],
        effects: [
          { kind: 'flag', flag: 'told-ruby' },
          trust(-5),
          { kind: 'morale', who: 'ruby', amount: -15 },
          { kind: 'dayOff', who: 'ruby', hours: 18 },
          { kind: 'text', key: 'ruby-back', delayHours: 20 },
          { kind: 'journal', text: 'You told Ruby that it was Velma who gave the police her brother’s name.' },
        ],
      },
      {
        label: 'She asked how you are',
        text: 'She said V always asked how you were.',
        answer: ['She would.', '(I miss her, you know.)'],
        effects: [
          { kind: 'flag', flag: 'lied-to-ruby' },
          trust(8),
          { kind: 'morale', who: 'ruby', amount: 8 },
          { kind: 'journal', text: 'Ruby asked what Calloway had said about Velma. You made something up, something kind.' },
        ],
      },
      {
        label: 'No',
        text: 'No. Nothing about V.',
        answer: ['Ok.', '(You’d tell me.)'],
        effects: [
          { kind: 'flag', flag: 'lied-to-ruby' },
          trust(2),
          { kind: 'journal', text: 'Ruby asked what Calloway had said about Velma. You said nothing about her came up.' },
        ],
      },
    ],
    noReply: { answer: ['Never mind.', '(That’s an answer too.)'], effects: [trust(-4)] },
  },
  {
    // The same question, when it was Velma who told you (config/calls.ts `velma-dime`). She used to sell
    // ferry tickets at Ferry Point; the kiosk still talks to her.
    id: 'ruby-asks-v',
    onArrive: [{ kind: 'think', key: 'ruby-asks', delayHours: 0.1 }],
    texts: ['The man at my old kiosk at Ferry Point says a lady’s been buying dimes.', '(V called you, didn’t she.)', 'Did she say anything about me?'],
    replies: [
      {
        label: 'Tell her the truth',
        text: 'She said it was her who gave the police Danny’s name. The first name she ever gave.',
        answer: ['…', 'Ok.', 'Don’t book me tonight.'],
        effects: [
          { kind: 'flag', flag: 'told-ruby' },
          trust(-5),
          { kind: 'morale', who: 'ruby', amount: -15 },
          { kind: 'dayOff', who: 'ruby', hours: 18 },
          { kind: 'text', key: 'ruby-back', delayHours: 20 },
          { kind: 'journal', text: 'You told Ruby that it was Velma who gave the police her brother’s name.' },
        ],
      },
      {
        label: 'She asked how you are',
        text: 'She asked how you were. She always does.',
        answer: ['She would.', '(I miss her, you know.)'],
        effects: [
          { kind: 'flag', flag: 'lied-to-ruby' },
          trust(8),
          { kind: 'morale', who: 'ruby', amount: 8 },
          { kind: 'journal', text: 'Ruby asked what Velma had said about her. You made something up, something kind.' },
        ],
      },
      {
        label: 'No',
        text: 'No. She only wanted money.',
        answer: ['Ok.', '(You’d tell me.)'],
        effects: [
          { kind: 'flag', flag: 'lied-to-ruby' },
          trust(2),
          { kind: 'journal', text: 'Ruby asked what Velma had said about her. You said Velma only wanted money.' },
        ],
      },
    ],
    noReply: { answer: ['Never mind.', '(That’s an answer too.)'], effects: [trust(-4)] },
  },
  {
    // The day after you told her. She never mentions V again.
    id: 'ruby-back',
    onArrive: [trust(25), { kind: 'morale', who: 'ruby', amount: 15 }],
    texts: ['I’m in. Book me.', 'You could have said no, and I’d have believed you.', '(Thank you for being bad at it.)'],
    replies: [
      { label: 'Are you all right?', text: 'Are you all right?', answer: ['No.', 'What time’s the first one?'], effects: [trust(2)] },
      { label: 'Take the night off', text: 'Take another night.', answer: ['And do what with it?', '(But thanks.)'], effects: [trust(2)] },
    ],
  },
  {
    // She had lunch beside your wife (config/home.ts `bench`), and neither of them knows it.
    id: 'bench-ruby',
    when: { all: [{ texted: 'bench' }, { chapter: 'ch3' }, { time: [16, 24] }] },
    texts: ['Met somebody at the Blue Anchor today.', 'Little boy, toy crane, soup everywhere. We talked about the weather.', '(She says her husband works too much.)'],
    replies: [
      { label: 'What was she like?', text: 'What was she like?', answer: ['Funny. Tired.', '(He’s a lucky man, whoever he is.)'], effects: [trust(2)] },
      { label: 'Don’t talk to strangers', text: 'Be careful who you talk to.', answer: ['That’s rich, coming from you.', '(She gave me her bread.)'] },
    ],
    noReply: { answer: ['Anyway. It rained.'] },
  },
  {
    // You said it to Silvio again, on the telephone (config/calls.ts `sorrel-voice`).
    id: 'ruby-silvio',
    texts: ['Silvio Sorrel’s in the Blue Anchor asking everybody about a house phone.', '(What did you DO?)'],
    replies: [
      { label: 'Gave him a message', text: 'I told his father to tell him his father was on the line.', answer: ['…', 'Ha.', '(Be careful now. I mean it.)'], effects: [trust(8)] },
      { label: 'Lost my temper', text: 'I lost my temper.', answer: ['You have one?', '(Be careful now. I mean it.)'], effects: [trust(5)] },
    ],
    noReply: { answer: ['(Be careful now. I mean it.)'], effects: [trust(3)] },
  },
  {
    // You sent her to Saltmarsh with the money (config/story.ts `velma-boat`): she doesn't know what Velma did…
    id: 'ruby-boat',
    texts: ['Done. Third jetty. She counted it twice.', '(She’s been there the whole time.)', 'She hugged me. She never does that.'],
    replies: [
      { label: 'How is she?', text: 'How is she?', answer: ['Small.', '(When did that happen?)'], effects: [trust(2)] },
      {
        label: 'Did she say anything?',
        text: 'Did she say anything?',
        answer: ['That she was sorry.', 'I asked her what for. She said the coffee.'],
        effects: [trust(2)],
        if: { flag: 'knows-debt' },
      },
    ],
    noReply: { answer: ['She’s off on Friday.', '(Good.)'] },
  },
  {
    // …or you told her where Velma is, and she does. What they said to each other stays between them.
    id: 'ruby-thinner',
    texts: ['I went.', 'She’s thinner.'],
    replies: [
      { label: 'What did she say?', text: 'What did she say?', answer: ['Ask me about the weather.'], effects: [trust(3)] },
      {
        label: 'Does she need the money?',
        text: 'Does she still need the money?',
        answer: ['Yes.', '(Send it.)', 'I’m not doing it for her. I just want her to be far away.'],
        effects: [
          { kind: 'cash', amount: -15000, memo: 'Boat repairs, cash' },
          { kind: 'flag', flag: 'velma-paid' },
          trust(6),
          { kind: 'journal', text: 'Ruby went to see Velma, and came back, and asked you to pay for the boat.' },
        ],
        if: { cash: 15000 },
      },
    ],
    noReply: { answer: ['Anyway. Work.'] },
  },
  {
    // You told Sorrel where she was. Ruby only knows what's in the Herald.
    id: 'ruby-saltmarsh',
    when: { all: [{ received: 'sorrel-saltmarsh' }, { not: { flag: 'told-ruby' } }, { chapter: 'ch3' }, { time: [17, 24] }] },
    texts: ['There’s a boat in the paper. Blue. Nobody on it.', '(V always liked blue.)'],
    replies: [
      { label: 'It’s just a boat', text: 'It’s just a boat.', answer: ['Sure.'], effects: [{ kind: 'flag', flag: 'lied-to-ruby' }, trust(-2)] },
      { label: 'I’m sorry', text: 'I’m sorry, Ruby.', answer: ['For what?', '…', 'For what, boss?'], effects: [trust(-25), { kind: 'morale', who: 'ruby', amount: -20 }] },
    ],
    noReply: { answer: ['(Forget it.)'], effects: [trust(-5)] },
  },

  // ---- Your last day (config/endings.ts CROSSROADS)
  {
    // You're taking the book to Sorrel, and she gave you the pages that could bring Danny home.
    // (Who gets those eight pages on their own is a choice still to write: docs/STORY_RUSTPORT.md, section 8.)
    id: 'ruby-pier',
    when: { all: [{ exit: 'pier' }, { flag: 'has-pages' }, { flag: 'knows-danny' }, { time: [12, 22] }] },
    texts: ['The whole harbour says you’re taking it to the pier.', 'Pages 41 to 48 too?', '(He’ll burn Danny with them.)'],
    replies: [
      {
        label: 'Every page',
        text: 'Every page. He’ll count them.',
        answer: ['I know he will.', '(I would.)'],
        effects: [trust(-8), { kind: 'journal', text: 'You told Ruby that pages 41 to 48 go into Sorrel’s fire with the rest.' }],
      },
      {
        label: 'I’m sorry',
        text: 'I’m sorry, Ruby.',
        answer: ['Don’t be sorry.', 'Be alive on Saturday.'],
        effects: [trust(-4), { kind: 'journal', text: 'Ruby asked whether pages 41 to 48 go into Sorrel’s fire too. You said you were sorry.' }],
      },
    ],
    noReply: { answer: ['(Ok.)'], effects: [trust(-6)] },
  },
  {
    // You're selling up, and the buyer has been round with a tape measure.
    id: 'ruby-sold',
    when: { all: [{ exit: 'sell-up' }, { time: [12, 22] }] },
    texts: ['A man came by 4B with a tape measure.', '(He says he’s the new owner.)', 'Were you going to tell me?'],
    replies: [
      { label: 'Tonight', text: 'Tonight. I was going to tell you tonight.', answer: ['Sure.', '(Tell me anyway.)'], effects: [trust(-3)] },
      { label: 'He’ll keep you on', text: 'He’ll keep you on. I made it part of the price.', answer: ['You sold me with the curtains.', '(Thanks for the curtains.)'], effects: [trust(2)] },
    ],
    noReply: { answer: ['(Ok.)'], effects: [trust(-6)] },
  },
];
