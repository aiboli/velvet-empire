import type { MailTab, ModifierKind, NewsCategory, PerkKind, Tier } from '../sim/types';
import { SORREL_KNOWS_HOME, type Cond } from './plot';
import { BILLERS, FAMILY_SENDERS } from './family';

/**
 * Story emails — the beats of the main story (see config/plot.ts for chapters, objectives,
 * characters and endings). Each email arrives once, the first time its `when` condition
 * holds; follow-ups (no `when`) are sent by an `email` effect. Replies are the decisions.
 *
 * The story is docs/STORY_RUSTPORT.md. The one who isn't in it yet, the Countess of Lumen City, is a
 * single initial in Velma's book; her demo chapter is in git (0e45930).
 *
 * Body placeholders: {city} (current city), {amount} (payment amount), {dueDay} (payment deadline),
 * {friday} (the day of the chapter's deadline, config/plot.ts).
 */

export const MAIL = {
  /** Messages kept in the mailbox. */
  keep: 120,
  /** Days before an unanswered staff request (e.g. a raise) answers itself with its last option. */
  decisionDays: 2,
  /** Chance per hour (07:00–23:00) of a junk/promo email. */
  promoPerHour: 0.012,
};

export interface Sender {
  name: string;
  address: string;
  hue: number;
}

/** Senders. Story characters use the same ids as config/plot.ts CHARACTERS. */
export const SENDERS: Record<string, Sender> = {
  velma: { name: 'Velma Rousseau', address: 'velma.rousseau@vmail.vos', hue: 300 },
  ruby: { name: 'Ruby', address: 'ruby.4b@vmail.vos', hue: 170 },
  sorrel: { name: 'A. Sorrel', address: 'office@sorrelandsons.vos', hue: 20 },
  calloway: { name: 'Det. Rhea Calloway', address: 'r.calloway@rustport-pd.vos', hue: 215 },
  nina: { name: 'Nina Sol', address: 'nina.sol@herald.vos', hue: 350 },
  purdy: { name: 'Councilman Dale Purdy', address: 'd.purdy@rustport.gov.vos', hue: 45 },
  bank: { name: 'Liberty Crest Bank', address: 'alerts@libertycrest.vos', hue: 220 },
  hirewire: { name: 'Hirewire', address: 'jobs-noreply@hirewire.vos', hue: 210 },  // The household bills (config/family.ts).
  ...FAMILY_SENDERS,
};

/** Story contacts you can wire money to from the bank app. */
export const STORY_PAYEES: Record<string, { name: string; bank: string; acct: string }> = {
  sorrel: { name: 'Sorrel & Sons', bank: 'Harbor Mutual', acct: '••••7731' },
  purdy: { name: 'Purdy Campaign Fund', bank: 'Civic Federal', acct: '••••2090' },  // The household bills (config/family.ts): listed under Household in the bank.
  ...BILLERS,
};

/**
 * What a story beat (or a favor — config/favors.ts) does. `city` is a city id, 'here' for the
 * city you're in (the one the map shows), or left out for Rustport.
 */
export type StoryEffect =
  | { kind: 'cash'; amount: number; memo: string }
  | { kind: 'rep' | 'heat'; amount: number; city?: string }
  | { kind: 'modifier'; mod: ModifierKind; mult: number; days: number; label: string; city?: string }
  | { kind: 'flag'; flag: string }
  /** Change a character's trust (−100…100). */
  | { kind: 'trust'; who: string; amount: number }
  /** Change the morale of a story character who works for you (Ruby). Nothing once she's gone. */
  | { kind: 'morale'; who: string; amount: number }
  /** A story character who works for you (Ruby) takes no new bookings for this many hours. */
  | { kind: 'dayOff'; who: string; hours: number }
  /** You turn down a story order that's still waiting for your answer (config/orders.ts). */
  | { kind: 'declineOrder'; order: string }
  /** Add a line to the Casebook's "story so far". */
  | { kind: 'journal'; text: string }
  /** Schedule another story email. */
  | { kind: 'email'; key: string; delayHours: number }
  /** Damage a random venue's condition. `why`: what you did to deserve it, for the card on the broken glass in the street. */
  | { kind: 'vandalism'; condition: number; city?: string; why?: string }
  /**
   * Publish a story in The Nightly Herald. `front`: it leads the front page for a day, whatever else is in the news.
   * `by`: whose byline, one of config/news.ts `AUTHORS` (otherwise that desk's first). `art`: which of the Herald's
   * pictures (ui/apps/news.ts `ART`; otherwise the desk's usual one).
   */
  | { kind: 'article'; category: NewsCategory; headline: string; deck: string; body: string; city?: string; front?: true; by?: string; art?: string }
  /** Withdraw this email's payment request. */
  | { kind: 'cancelPayment' }
  /** Change a story variable (e.g. the wife's `suspicion`); conditions read it with { var }. */
  | { kind: 'var'; name: string; amount: number }
  /** Start a Home chat beat (config/home.ts) after a delay — it waits until she's awake. */
  | { kind: 'text'; key: string; delayHours: number }
  /** Play one of your thoughts (config/thoughts.ts) as subtitles — now, or after a delay. */
  | { kind: 'think'; key: string; delayHours?: number }
  /** Someone phones you (config/calls.ts) — now, or after a delay. */
  | { kind: 'call'; key: string; delayHours?: number }
  /** Something happens in the streets (config/scenes.ts BEATS) — now, or after a delay. */
  | { kind: 'scene'; key: string; delayHours?: number }
  /** You meet someone: they appear on your Relationships map (config/relationships.ts). */
  | { kind: 'meet'; who: string }
  /** Lasting help for a few days (config/favors.ts PERKS), from `by` (a contact id; a favor fills it in). */
  | { kind: 'perk'; perk: PerkKind; days: number; city?: string; by?: string }
  /** Venues the police closed in the city open again. */
  | { kind: 'reopen'; city?: string }
  /** Ends temporary effects of this kind that work against you in the city (e.g. a police crackdown). */
  | { kind: 'endMods'; mod: ModifierKind; city?: string }
  /** Genuine clients of this tier contact you at once. `text` is their message (client-message placeholders). */
  | { kind: 'clients'; count: number; tier: Tier; city?: string; text: string }
  /**
   * Money to the joint account (config/family.ts): this share (default all) of what your wife is
   * waiting for. In her chat, the money she's asking about in that message.
   */
  | { kind: 'sendHome'; share?: number };

export interface StoryReply {
  /** Button label (Gmail-style smart reply). */
  label: string;
  /** The reply you send. Empty = you chose not to reply. */
  text: string;
  effects: StoryEffect[];
  /** Only offered when this holds at the moment the email arrives. */
  if?: Cond;
}

/** A paragraph of an email: always in it, or only when its `if` holds as the email is sent. */
export type MailPart = string | { if: Cond; text: string };

export interface StoryMail {
  key: string;
  from: string;
  subject: string;
  /** The whole text, or a list of paragraphs, some of which depend on how you've played. */
  body: string | MailPart[];
  tab?: MailTab;
  labels?: string[];
  /** Arrives the first time this holds. Omit for follow-ups sent by an `email` effect. */
  when?: Cond;
  /** Applied the moment the email arrives. */
  onArrive?: StoryEffect[];
  replies?: StoryReply[];
  /** Days to answer before the last reply is chosen for you. Omit for no deadline. */
  replyDays?: number;
  payment?: { payee: string; amount: number; dueDays: number; onPaid?: StoryEffect[]; onMissed?: StoryEffect[] };
  attachments?: string[];
}

/** A body's paragraphs, each with the condition it's in on (none: always). */
export const mailParts = (body: StoryMail['body']): { if?: Cond; text: string }[] =>
  (typeof body === 'string' ? [body] : body).map((x) => (typeof x === 'string' ? { text: x } : x));

const S = ['Story'];
const SIDE = ['Story', 'Side plot'];

/** Nothing in Sorrel's account of lies: he has no reason to mind you (config/endings.ts `pier`). */
const SORREL_CONTENT: Cond = { not: { any: [{ flag: 'denied-book' }, { flag: 'informant' }, { flag: 'sorrel-war' }, { flag: 'sorrel-arrested' }] } };

export const STORY: StoryMail[] = [
  // ============================================== Chapter 1 — Your Name on Steel
  {
    key: 'prologue',
    from: 'velma',
    subject: 'The keys are yours',
    labels: S,
    when: { day: 1, hour: 15 },
    attachments: ['keys.jpg', 'Unit-4B-lease.pdf'],
    body: `Darling,

You called me for a loan. I don't lend, sweetheart. Lending is a business for sharks, and you'll meet one soon enough. I give.

So: by the time you read this I'll be on a beach with a very large drink, and the business is yours. The lease on Unit 4B, 14 Dockside Row, and Ruby. Be good to her, she's the best I ever had. She put in a word for you. Don't ask her why, she'll lie. Make it through your first night and she'll hand you something of mine. Keep it somewhere dry.

I had your name painted on the sign before you'd even said yes. Well, a name. The real one is nobody's business down here. Don't fuss, it's only paint. The salt will have it rusting by spring; in Rustport everything does.

A few things I learned the hard way:
• Screen every client. The ones who push you to spell out prices are usually wearing a badge.
• Watch the heat. When the fog comes in low — vice sweeps in the Herald, patrol cars on the corner — close the curtains until it burns off.
• Pay people what they're worth. Everybody here arrived broken somehow, and the ones you treat well learn to keep time. Unhappy people walk, and they take your secrets with them.

One more thing. A man called Sorrel may write to you about some money of mine. Be polite to him.

I've never seen your face, darling. Keep it that way. It's the most valuable thing you own.

Kiss {kid} for me, and don't give your wife my love. She'd only ask why I was writing.

Welcome to Rustport. Stay for the weather.

Kisses,
V.`,
    replies: [
      {
        label: 'Thank you, Velma',
        text: 'Thank you for trusting me with this. I won’t let you down.',
        effects: [
          { kind: 'trust', who: 'velma', amount: 10 },
          { kind: 'journal', text: 'You promised Velma you wouldn’t let her down.' },
        ],
      },
      {
        label: 'Who is Sorrel?',
        text: 'Velma — who exactly is Sorrel, and how much did you borrow?',
        effects: [
          { kind: 'email', key: 'velma-sorrel', delayHours: 3 },
          { kind: 'journal', text: 'You asked Velma about Sorrel. She was vague.' },
          { kind: 'think', key: 'asked-velma' },
        ],
      },
    ],
  },
  {
    key: 'velma-sorrel',
    from: 'velma',
    subject: 'Re: The keys are yours',
    labels: S,
    body: `Oh, sweetheart. Sorrel is a businessman, the way sharks are fish. He casts a very wide net, and he mends the torn ones himself.

It was only a little loan. Pay him on time and he'll be the best friend you ever had. Don't, and... well. Just pay him.

Stay for the weather, darling. Not for the trouble.

V.`,
  },
  {
    // Ruby hands over Velma's book after your first night (docs/STORY_RUSTPORT.md, chapter 1).
    key: 'ruby-book',
    from: 'ruby',
    subject: 'Something from V.',
    labels: S,
    when: { all: [{ chapter: 'ch1' }, { served: 1 }, { day: 2, hour: 8 }, { works: 'ruby' }] },
    replyDays: 1,
    attachments: ['velma-book.jpg'],
    body: `Hi boss,

Velma told me to give you this once you'd made it through a night. You did, so here.

It's her book. Twenty years of it. She said you'd know what to do with it, and if you didn't, you'd learn.

It's on the shelf in 4B, behind the towels. I didn't read it. (I read some of it.)

R.`,
    replies: [
      {
        label: 'Did she say anything else?',
        text: 'Thanks, Ruby. Did she say anything else before she left?',
        effects: [
          { kind: 'trust', who: 'ruby', amount: 5 },
          { kind: 'email', key: 'ruby-velma-said', delayHours: 2 },
          { kind: 'journal', text: 'Ruby gave you Velma’s little black book. You asked her what else Velma said.' },
          { kind: 'think', key: 'the-book', delayHours: 3 },
        ],
      },
      {
        label: 'Thanks, Ruby',
        text: 'Thanks, Ruby. I’ll take good care of it.',
        effects: [
          { kind: 'trust', who: 'ruby', amount: 2 },
          { kind: 'journal', text: 'Ruby gave you Velma’s little black book.' },
          { kind: 'think', key: 'the-book', delayHours: 3 },
        ],
      },
    ],
  },
  {
    key: 'ruby-velma-said',
    from: 'ruby',
    subject: 'Re: Something from V.',
    labels: S,
    body: `Two things. Don't read it in bed, and be nice to you.

I'm still deciding about the second one.

R.`,
  },
  {
    key: 'bank-welcome',
    from: 'bank',
    subject: 'Welcome to Business Advantage Checking',
    tab: 'updates',
    labels: ['Bank'],
    when: { day: 1, hour: 15 },
    body: `Your business checking account ending in 4821 is ready to use.

• Accounts shows every deposit and payment as it happens.
• Pay & Transfer sends money to your team and your contacts.
• We'll put a red dot on the Liberty Crest app whenever there's new activity.

Thank you for banking with Liberty Crest.`,
  },
  {
    key: 'sorrel-debt',
    from: 'sorrel',
    subject: 'A small matter',
    labels: S,
    when: { day: 2, hour: 11 },
    attachments: ['wire-instructions.pdf'],
    body: `Good morning,

My condolences on your new responsibilities. Madame Rousseau kept an account with my firm for many years. As her successor, the account is now yours.

This month's interest comes to {amount}. Please transfer it to Sorrel & Sons before the end of Day {dueDay}. You will find my details in your bank's payee list.

The principal we can discuss another time. I am confident we will enjoy a long and pleasant relationship.

Regards,
A. Sorrel
Sorrel & Sons — Private Lending`,
    payment: {
      payee: 'sorrel',
      amount: 1500,
      dueDays: 3,
      onPaid: [
        { kind: 'flag', flag: 'sorrel-paid' },
        { kind: 'trust', who: 'sorrel', amount: 20 },
        { kind: 'journal', text: 'You paid Sorrel $1,500: this month’s interest on Velma’s account.' },
        { kind: 'email', key: 'sorrel-thanks', delayHours: 2 },
      ],
      onMissed: [
        { kind: 'flag', flag: 'sorrel-unpaid' },
        { kind: 'trust', who: 'sorrel', amount: -30 },
        { kind: 'vandalism', condition: 45, why: 'You didn’t pay Velma’s debt.' },
        { kind: 'heat', amount: 5 },
        { kind: 'journal', text: 'You let Sorrel’s deadline pass. Someone smashed your windows that night.' },
        { kind: 'email', key: 'sorrel-warning', delayHours: 1 },
      ],
    },
    replies: [
      { label: 'I’ll pay', text: 'Understood. You’ll have the money before the deadline.', effects: [{ kind: 'trust', who: 'sorrel', amount: 5 }] },
      {
        label: 'Velma’s debts aren’t mine',
        text: 'With respect, Velma’s debts are Velma’s problem.',
        effects: [
          { kind: 'flag', flag: 'defied-sorrel' },
          { kind: 'trust', who: 'sorrel', amount: -15 },
          { kind: 'journal', text: 'You told Sorrel that Velma’s debts weren’t yours.' },
          { kind: 'email', key: 'sorrel-threat', delayHours: 4 },
        ],
      },
    ],
  },
  {
    key: 'sorrel-thanks',
    from: 'sorrel',
    subject: 'Re: A small matter',
    labels: S,
    onArrive: [{ kind: 'modifier', mod: 'demand', mult: 1.15, days: 3, label: '🦈 Sorrel’s favour' }],
    body: `Received, with thanks. Prompt payers are rare these days.

As a token of goodwill: a competitor of yours on Mill Street has had some trouble with their sprinklers. I expect their customers will be looking for somewhere dry this week.

A. Sorrel`,
  },
  {
    key: 'sorrel-threat',
    from: 'sorrel',
    subject: 'Re: A small matter',
    labels: S,
    body: `How disappointing. The deadline stands.

I would hate for anything to happen to Unit 4B's lovely windows.

A. Sorrel`,
  },
  {
    key: 'sorrel-warning',
    from: 'sorrel',
    subject: 'Windows',
    labels: S,
    body: `I did warn you. Consider the broken glass a reminder.

We will speak again soon.

A. Sorrel`,
  },
  {
    // Three ways to come to terms with her, and who has seen your face afterwards (docs/STORY_RUSTPORT.md,
    // section 1b): go yourself (`seen-calloway`, for good), send Ruby (she remembers Ruby instead), or
    // only by phone (config/calls.ts `calloway-coffee`). It's never spelled out as a choice about that.
    key: 'calloway',
    from: 'calloway',
    subject: 'Coffee?',
    labels: S,
    when: { day: 3, hour: 10 },
    replyDays: 1,
    body: `Hello,

I'm the detective who keeps an eye on Rustport's nightlife. Velma and I had an understanding: she kept things quiet, and I had bigger fish to fry.

I'd like to know whether you're going to be as sensible as she was. There's a café on Ferry Street. Tomorrow, 9 a.m.?

Det. Rhea Calloway
Rustport PD, Vice`,
    replies: [
      {
        label: 'Meet her',
        text: 'I’ll be there at nine.',
        effects: [
          { kind: 'flag', flag: 'met-calloway' },
          { kind: 'flag', flag: 'seen-calloway' },
          { kind: 'trust', who: 'calloway', amount: 20 },
          { kind: 'heat', amount: -6 },
          { kind: 'journal', text: 'You agreed to have coffee with Detective Calloway, in person.' },
        ],
      },
      {
        label: 'Send Ruby',
        text: 'I can’t make it. My colleague Ruby will be there at nine.',
        if: { works: 'ruby' },
        effects: [
          { kind: 'flag', flag: 'met-calloway' },
          { kind: 'flag', flag: 'sent-ruby-calloway' },
          { kind: 'trust', who: 'calloway', amount: 10 },
          { kind: 'trust', who: 'ruby', amount: -6 },
          { kind: 'heat', amount: -4 },
          { kind: 'journal', text: 'You sent Ruby to have coffee with Detective Calloway in your place.' },
        ],
      },
      {
        label: 'Only by phone',
        text: 'I don’t do breakfast. Call me at nine instead.',
        effects: [
          { kind: 'flag', flag: 'met-calloway' },
          { kind: 'flag', flag: 'phoned-calloway' },
          { kind: 'trust', who: 'calloway', amount: 4 },
          { kind: 'heat', amount: -2 },
          { kind: 'journal', text: 'You told Detective Calloway you’d talk, but only on the phone.' },
        ],
      },
      {
        label: 'Send her to my lawyers',
        text: 'Please direct any questions to my attorneys at Whitfield & Associates.',
        effects: [
          { kind: 'flag', flag: 'lawyered-calloway' },
          { kind: 'trust', who: 'calloway', amount: -10 },
          { kind: 'heat', amount: 2 },
          { kind: 'journal', text: 'You sent Detective Calloway to your lawyers.' },
        ],
      },
      {
        label: 'Don’t reply',
        text: '',
        effects: [
          { kind: 'flag', flag: 'snubbed-calloway' },
          { kind: 'trust', who: 'calloway', amount: -25 },
          { kind: 'heat', amount: 6 },
          { kind: 'journal', text: 'You ignored Detective Calloway. She noticed.' },
        ],
      },
    ],
  },
  {
    key: 'calloway-after',
    from: 'calloway',
    subject: 'Re: Coffee?',
    labels: S,
    when: { all: [{ flag: 'seen-calloway' }, { day: 4, hour: 11 }] },
    onArrive: [{ kind: 'modifier', mod: 'police', mult: 0.75, days: 4, label: '☕ Calloway looks away' }],
    body: `Good talk.

Keep it discreet, keep it adult, and keep it off my desk, and my colleagues will find other neighbourhoods to patrol for a while.

One more thing. Velma kept notes; she was that kind of woman. If any of her papers turn up, they're evidence. Bring them to me, and don't read them.

R.C.`,
  },
  {
    // You sent Ruby instead.
    key: 'calloway-after-ruby',
    from: 'calloway',
    subject: 'Re: Coffee?',
    labels: S,
    when: { all: [{ flag: 'sent-ruby-calloway' }, { day: 4, hour: 11 }] },
    onArrive: [{ kind: 'modifier', mod: 'police', mult: 0.82, days: 4, label: '☕ Calloway looks away' }],
    body: `I had coffee with your colleague. She told me nothing, very politely, and took two sugars for the road.

Same terms Velma had. Keep it discreet, keep it adult, and keep it off my desk, and my colleagues will find other neighbourhoods to patrol for a while. I'd know her anywhere now. I still wouldn't know you.

One more thing. Velma kept notes; she was that kind of woman. If any of her papers turn up, they're evidence. Bring them to me, and don't read them.

R.C.`,
  },

  // ================================================== Chapter 2 — Torn Nets
  {
    // She won't talk about the book, and the postcard isn't from where she says (config/thoughts.ts `postcard`).
    key: 'ch2-velma',
    from: 'velma',
    subject: 'Word travels',
    labels: S,
    when: { chapter: 'ch2' },
    onArrive: [{ kind: 'think', key: 'postcard', delayHours: 2 }],
    attachments: ['postcard.jpg'],
    body: `Darling,

Even out here I hear things, and what I hear is that you're doing well. Good.

So now you have my book. Half of it is old news and the other half is old friends. If the book frightens you, burn it. If it doesn't, read it again.

Everyone will cast their nets now: Sorrel, the police, the papers. Every net in that harbour is torn somewhere, darling. The trick is knowing where, and never being the bait.

Grow. A second place, a better name. One apartment is a rumour. Two is a business.

I've put a postcard in with this. That's my chair, on the left.

Stay for the weather,
V.`,
    replies: [
      {
        label: 'Pages 41 to 48?',
        text: 'Pages 41 to 48 are missing from your book. Where are they?',
        if: { flag: 'torn-pages' },
        effects: [
          { kind: 'email', key: 'velma-pages', delayHours: 5 },
          { kind: 'journal', text: 'You asked Velma about the missing pages.' },
        ],
      },
      {
        label: 'Nice chair',
        text: 'Nice chair. Don’t get burned.',
        effects: [{ kind: 'trust', who: 'velma', amount: 4 }],
      },
    ],
  },
  {
    key: 'velma-pages',
    from: 'velma',
    subject: 'Re: Word travels',
    labels: S,
    body: `Old books shed, sweetheart.

Ask me something else. Ask me about the weather.

V.`,
  },

  // ---- Sorrel: the principal, and what he'd take instead
  {
    // You paid the interest in chapter 1. (If you didn't: `sorrel-final`.) The $40,000 can be paid
    // off any day, as a favor of his: config/favors.ts `sorrel-payoff`.
    key: 'sorrel-principal',
    from: 'sorrel',
    subject: 'The principal',
    labels: S,
    when: { all: [{ chapter: 'ch2' }, { flag: 'sorrel-paid' }, { hoursInChapter: 8 }] },
    replyDays: 2,
    onArrive: [{ kind: 'think', key: 'forty-thousand', delayHours: 1 }],
    body: `Good day,

You pay your debts. That makes you rare, and rare things interest me. So let us talk about the principal.

Madame Rousseau borrowed $40,000 from my firm and signed the business over as security. Then she retired. I do not chase ladies across beaches. The note is yours now, like everything else of hers.

I could call it in. I would rather not; I have no use for curtains. There is one thing she left you that I would take instead, and you would never owe me a cent. A book. Small, black, of no value to anyone but an old friend.

If you have no such book, there are other ways to be friends. I have money that needs a clean place to sleep: $5,000 to you today, interest-free. My associates receive priority at your venues, your ledgers stay... flexible, and the principal sleeps for as long as we are partners.

And if you would simply rather pay, in full, you need only ask me, on any day you like. I do not expect you to.

A. Sorrel
Sorrel & Sons — Private Lending`,
    replies: [
      {
        label: 'Let’s be partners',
        text: 'No book. But I could use a partner.',
        if: { not: { flag: 'sorrel-partner' } },
        effects: [
          { kind: 'cash', amount: 5000, memo: 'Interest-free loan · Sorrel & Sons' },
          { kind: 'flag', flag: 'sorrel-partner' },
          { kind: 'trust', who: 'sorrel', amount: 25 },
          { kind: 'trust', who: 'calloway', amount: -15 },
          { kind: 'heat', amount: 8 },
          { kind: 'email', key: 'sorrel-dinner', delayHours: 20 },
          { kind: 'journal', text: 'You went into business with Sorrel. The money was real; so were the strings.' },
        ],
      },
      {
        label: 'There is no book',
        text: 'Velma left me an apartment, some towels and a lot of bills. No book.',
        effects: [
          { kind: 'flag', flag: 'denied-book' },
          { kind: 'trust', who: 'sorrel', amount: -12 },
          { kind: 'email', key: 'sorrel-nobook', delayHours: 4 },
          { kind: 'journal', text: 'You told Sorrel there was no book. He’s going to look into that.' },
        ],
      },
      {
        label: 'Let me think',
        text: 'Let me think about it.',
        effects: [
          { kind: 'flag', flag: 'stalled-sorrel' },
          { kind: 'trust', who: 'sorrel', amount: -3 },
          { kind: 'email', key: 'sorrel-time', delayHours: 4 },
          { kind: 'journal', text: 'You asked Sorrel for time to think. He gave you some, and wrote down how much.' },
        ],
      },
    ],
  },
  {
    key: 'sorrel-nobook',
    from: 'sorrel',
    subject: 'Re: The principal',
    labels: S,
    body: `Then I have been misinformed. It happens to me so rarely that I always find out how.

My son will ask around.

A. Sorrel`,
  },
  {
    key: 'sorrel-time',
    from: 'sorrel',
    subject: 'Re: The principal',
    labels: S,
    body: `Of course. Take all the time you need.

I keep an account of time as well. You will be told when it runs out.

A. Sorrel`,
  },
  {
    // The unpaid interest, the principal and the book, all at once. Still not paid: war.
    key: 'sorrel-final',
    from: 'sorrel',
    subject: 'Final notice',
    labels: S,
    when: { all: [{ chapter: 'ch2' }, { flag: 'sorrel-unpaid' }, { hoursInChapter: 4 }] },
    onArrive: [{ kind: 'think', key: 'forty-thousand', delayHours: 1 }],
    body: `The windows were a courtesy. This is not.

You owe my firm two things. The first is the interest, now {amount}, with a little extra for your attitude. I will have it before the end of Day {dueDay}.

The second is the principal. Madame Rousseau borrowed $40,000 and signed the business over as security. I could take it all tomorrow. I would rather not; I have no use for curtains.

There is one thing she left you that I would take instead of the $40,000. A book. Small, black, of no value to anyone but an old friend. Bring me that, and you will never hear the word “principal” again.

A. Sorrel`,
    payment: {
      payee: 'sorrel',
      amount: 2500,
      dueDays: 3,
      onPaid: [
        { kind: 'flag', flag: 'stalled-sorrel' },
        { kind: 'trust', who: 'sorrel', amount: 10 },
        { kind: 'journal', text: 'You paid Sorrel the interest, and the extra for your attitude. He still wants the $40,000, or the book.' },
      ],
      onMissed: [
        { kind: 'flag', flag: 'sorrel-war' },
        { kind: 'trust', who: 'sorrel', amount: -40 },
        { kind: 'vandalism', condition: 60, why: 'You let Sorrel’s final notice run out.' },
        { kind: 'heat', amount: 10 },
        { kind: 'journal', text: 'War with Sorrel: his men wrecked one of your venues.' },
        { kind: 'email', key: 'sorrel-war', delayHours: 1 },
      ],
    },
    replies: [
      { label: 'You’ll get your money', text: 'Fine. You’ll get your money.', effects: [{ kind: 'trust', who: 'sorrel', amount: 5 }] },
      {
        label: 'There is no book',
        text: 'Velma left me an apartment, some towels and a lot of bills. No book.',
        effects: [
          { kind: 'flag', flag: 'denied-book' },
          { kind: 'trust', who: 'sorrel', amount: -12 },
          { kind: 'journal', text: 'You told Sorrel there was no book. He’s going to look into that.' },
        ],
      },
      {
        label: 'Ask Detective Calloway for help',
        if: { trust: 'calloway', atLeast: 15 },
        text: 'Rhea — Sorrel is threatening my business. I’ll tell you everything.',
        effects: [
          { kind: 'cancelPayment' },
          { kind: 'flag', flag: 'sorrel-arrested' },
          { kind: 'trust', who: 'calloway', amount: 10 },
          { kind: 'trust', who: 'sorrel', amount: -60 },
          {
            kind: 'article',
            category: 'Police',
            headline: 'Loan shark’s collectors arrested in harbor sting',
            deck: 'Detectives say an anonymous tip led them to a “very polite” extortion ring.',
            body: 'Three men linked to Sorrel & Sons were arrested on Ferry Street. Mr. Sorrel himself was unavailable for comment, which his lawyers say is “his right, and also his preference”.',
          },
          { kind: 'journal', text: 'You went to Calloway. Her team arrested Sorrel’s collectors.' },
        ],
      },
    ],
  },
  {
    // However it came to war, he phones next (config/calls.ts `sorrel-pier`).
    key: 'sorrel-war',
    from: 'sorrel',
    subject: 'You chose this',
    labels: S,
    onArrive: [{ kind: 'modifier', mod: 'demand', mult: 0.8, days: 4, label: '🦈 Sorrel’s men outside' }],
    body: `My associates will be standing outside your venues for a few days. They are very large and very bad for business.

When you are ready to apologise, you know where to find me.

A. Sorrel`,
  },
  {
    // His partners eat with the family: go yourself (`seen-sorrel`), send Ruby, or stay a voice
    // (docs/STORY_RUSTPORT.md, section 1b).
    key: 'sorrel-dinner',
    from: 'sorrel',
    subject: 'Dinner',
    labels: S,
    replyDays: 1,
    body: `Partner,

I like to see whose hand I am holding. Dinner tomorrow, eight o'clock, at my table. My sons will be there. There will be fish.

A. Sorrel`,
    replies: [
      {
        label: 'I’ll be there',
        text: 'Eight o’clock. I’ll bring the wine.',
        effects: [
          { kind: 'flag', flag: 'seen-sorrel' },
          { kind: 'trust', who: 'sorrel', amount: 12 },
          { kind: 'think', key: 'sorrel-dinner', delayHours: 24 },
          { kind: 'journal', text: 'You accepted Sorrel’s invitation to dinner, in person.' },
        ],
      },
      {
        label: 'Send Ruby',
        text: 'I can’t make it. My colleague Ruby will come in my place.',
        if: { works: 'ruby' },
        effects: [
          { kind: 'flag', flag: 'sent-ruby-sorrel' },
          { kind: 'trust', who: 'sorrel', amount: 5 },
          { kind: 'trust', who: 'ruby', amount: -12 },
          { kind: 'text', key: 'ruby-sorrel', delayHours: 28 },
          { kind: 'journal', text: 'You sent Ruby to have dinner with the Sorrels in your place.' },
        ],
      },
      {
        label: 'I don’t do dinners',
        text: 'I’m better on the telephone.',
        effects: [
          { kind: 'trust', who: 'sorrel', amount: -8 },
          { kind: 'journal', text: 'You turned down dinner with the Sorrels.' },
        ],
      },
    ],
  },
  {
    // Not before you've had dinner at his table, or said no to it.
    key: 'sorrel-betrayal',
    from: 'sorrel',
    subject: 'A little bird',
    labels: S,
    when: {
      all: [{ flag: 'informant' }, { flag: 'sorrel-partner' }, { any: [{ flag: 'sorrel-dined' }, { replied: 'sorrel-dinner', choice: 2 }, { hoursInChapter: 130 }, { chapterDone: 'ch2' }] }],
    },
    onArrive: [
      { kind: 'vandalism', condition: 40, why: 'You told the police about Sorrel, and he found out.' },
      { kind: 'trust', who: 'sorrel', amount: -30 },
      { kind: 'journal', text: 'Sorrel found out you talked to the police.' },
    ],
    body: `A little bird tells me you have been talking to the police about our friendship.

Our partnership is over, and my loan is due: {amount} before the end of Day {dueDay}. I trust you understand what happens to people who disappoint me twice.

A. Sorrel`,
    payment: {
      payee: 'sorrel',
      amount: 5000,
      dueDays: 2,
      onPaid: [{ kind: 'journal', text: 'You repaid Sorrel’s loan and walked away. For now.' }],
      onMissed: [
        { kind: 'flag', flag: 'sorrel-war' },
        { kind: 'trust', who: 'sorrel', amount: -40 },
        { kind: 'vandalism', condition: 50, why: 'You didn’t pay back Sorrel’s loan.' },
        { kind: 'heat', amount: 8 },
        { kind: 'journal', text: 'You didn’t repay Sorrel. War.' },
        { kind: 'email', key: 'sorrel-war', delayHours: 1 },
      ],
    },
  },

  // ---- Calloway: the book is her case
  {
    key: 'calloway-ask',
    from: 'calloway',
    subject: 'The book',
    labels: S,
    when: { all: [{ chapter: 'ch2' }, { flag: 'met-calloway' }, { hoursInChapter: 30 }] },
    replyDays: 2,
    body: `I'll be plain with you. Velma Rousseau was going to testify against Aurelio Sorrel. Twenty years of dates and amounts in her own handwriting, and a chair waiting for her in front of a judge. Then one night she “retired”.

I don't have a witness any more. What I have is a book that somebody must be keeping somewhere. The book is my case. If it has turned up, all of it or any part of it, I want it on my desk.

I don't forget the people who help me.

R.C.`,
    replies: [
      {
        label: 'Give her a few pages',
        text: 'These turned up: four pages, all Sorrel. If I find the rest, you’ll hear from me.',
        if: { flag: 'book-read' },
        effects: [
          { kind: 'flag', flag: 'informant' },
          { kind: 'trust', who: 'calloway', amount: 20 },
          { kind: 'trust', who: 'sorrel', amount: -40 },
          { kind: 'journal', text: 'You copied four pages about Sorrel out of Velma’s book and gave them to Calloway.' },
        ],
      },
      {
        label: 'What do I get?',
        text: 'Suppose something did turn up. What would I get for it?',
        effects: [
          { kind: 'flag', flag: 'calloway-bargain' },
          { kind: 'trust', who: 'calloway', amount: 2 },
          { kind: 'email', key: 'calloway-bargain', delayHours: 3 },
          { kind: 'journal', text: 'You asked Calloway what the book was worth to her. Her warnings got cheaper.' },
        ],
      },
      {
        label: 'Nothing turned up',
        text: 'Sorry, Detective. She left me towels.',
        effects: [
          { kind: 'trust', who: 'calloway', amount: -6 },
          { kind: 'journal', text: 'You told Calloway nothing had turned up. She didn’t believe you.' },
        ],
      },
    ],
  },
  {
    key: 'calloway-bargain',
    from: 'calloway',
    subject: 'Re: The book',
    labels: S,
    body: `You'd hear about the door before it came in. That's what Velma got, and she lasted twenty years.

Ask me for a heads-up when you need one. It'll cost you less than it used to. And keep looking.

R.C.`,
  },

  // ---- Nina: what happened to Velma?
  {
    // Four answers, like Calloway's coffee: in person (`seen-nina`, and your picture in the paper),
    // Ruby, a voice on the telephone, or nothing. The article, and Nina's one real question, come
    // with the thoughts `interview`, `interview-ruby` and `interview-phone` (config/thoughts.ts).
    key: 'herald-interview',
    from: 'nina',
    subject: 'Interview request: Rustport’s new nightlife scene',
    labels: SIDE,
    when: { all: [{ chapter: 'ch2' }, { venues: 2 }] },
    replyDays: 2,
    body: `Hi there,

I'm writing a feature on the people behind Rustport's nightlife and your name keeps coming up, in a good way mostly. The name, anyway. Nobody can tell me what goes with it.

Would you sit down with me? Half an hour, coffee's on the Herald. I promise to be fair.

Nina Sol
Nightlife desk, The Nightly Herald`,
    replies: [
      {
        label: 'Meet her',
        text: 'Half an hour. I take it black.',
        effects: [
          { kind: 'flag', flag: 'gave-interview' },
          { kind: 'flag', flag: 'seen-nina' },
          { kind: 'trust', who: 'nina', amount: 15 },
          { kind: 'think', key: 'interview', delayHours: 20 },
          { kind: 'email', key: 'nina-velma', delayHours: 72 },
          { kind: 'journal', text: 'You agreed to an interview with Nina Sol, in person.' },
        ],
      },
      {
        label: 'Send Ruby',
        text: 'I’m a dull subject. My colleague Ruby knows the place better than I do.',
        if: { works: 'ruby' },
        effects: [
          { kind: 'flag', flag: 'gave-interview' },
          { kind: 'flag', flag: 'sent-ruby-nina' },
          { kind: 'trust', who: 'nina', amount: 9 },
          { kind: 'trust', who: 'ruby', amount: -6 },
          { kind: 'think', key: 'interview-ruby', delayHours: 20 },
          { kind: 'email', key: 'nina-velma', delayHours: 72 },
          { kind: 'journal', text: 'You sent Ruby to talk to the Herald in your place.' },
        ],
      },
      {
        label: 'Only by phone',
        text: 'Ten minutes, on the phone. I’ll call you.',
        effects: [
          { kind: 'flag', flag: 'gave-interview' },
          { kind: 'trust', who: 'nina', amount: 7 },
          { kind: 'think', key: 'interview-phone', delayHours: 20 },
          { kind: 'email', key: 'nina-velma', delayHours: 72 },
          { kind: 'journal', text: 'You told Nina Sol she could have ten minutes, on the phone.' },
        ],
      },
      {
        label: 'No comment',
        text: 'Thanks, but I prefer to stay out of the papers.',
        effects: [{ kind: 'trust', who: 'nina', amount: -5 }],
      },
    ],
  },
  {
    // Three days after the interview, or on Day 12 without one.
    key: 'nina-velma',
    from: 'nina',
    subject: 'Velma Rousseau',
    labels: S,
    when: { all: [{ chapter: 'ch2' }, { day: 12, hour: 10 }] },
    replyDays: 2,
    body: `I went looking for the woman who had your business before you. I thought she'd make a nice last paragraph.

Velma Rousseau never boarded anything. No flight, no ship, no train. No beach I can find has ever heard of her. She ran half of that harbour for twenty years, and one night she simply stopped.

People say she left something behind. Something with their names in it. They all say it very quietly, and they all ask me who has it now.

So let's trade. You tell me something I don't know, and I'll do the same for you.

Nina Sol
The Nightly Herald`,
    replies: [
      {
        label: 'Trade: the postcard',
        text: 'She sent me a postcard from her beach. It was stamped at Ferry Point.',
        effects: [
          { kind: 'trust', who: 'nina', amount: 12 },
          { kind: 'trust', who: 'velma', amount: -8 },
          { kind: 'email', key: 'nina-clipping', delayHours: 5 },
          { kind: 'journal', text: 'You told Nina where Velma’s postcard was stamped.' },
        ],
      },
      {
        label: 'Leave her alone',
        text: 'She’s retired, Nina. Let her be.',
        effects: [
          { kind: 'trust', who: 'nina', amount: -6 },
          { kind: 'trust', who: 'velma', amount: 4 },
          { kind: 'journal', text: 'You asked Nina to leave Velma alone. She wrote that down too.' },
        ],
      },
      {
        label: 'Nothing to trade',
        text: 'I wish I had something for you.',
        effects: [
          { kind: 'trust', who: 'nina', amount: -3 },
          { kind: 'journal', text: 'You told Nina you had nothing to trade.' },
        ],
      },
    ],
  },
  {
    // The forty radios (docs/STORY_RUSTPORT.md, section 1a). D. Tierney is Ruby's brother; nobody says so here.
    key: 'nina-clipping',
    from: 'nina',
    subject: 'Re: Velma Rousseau',
    labels: S,
    attachments: ['pier-nine-clipping.jpg'],
    body: `Ferry Point. Now that's interesting.

Fair's fair. I went through our old files on your Detective Calloway. This was her first big arrest, six years ago:

PIER NINE MAN GETS EIGHT YEARS. Forty radios gone and a watchman in the hospital. D. Tierney, of the night shift, told the court he never saw a radio in his life.

Open and shut in four days. I asked a man who was there why it went so fast, and he asked me to stop calling.

Nina`,
  },

  // ---- Councilman Purdy: he's in the book, so he's the one who's afraid
  {
    // Sell it to his face (`seen-purdy`) or through a locker, leak it, or keep it and let him worry.
    key: 'purdy-nervous',
    from: 'purdy',
    subject: 'Certain papers',
    labels: SIDE,
    when: { all: [{ chapter: 'ch2' }, { flag: 'book-read' }, { day: 9, hour: 15 }, { hoursInChapter: 50 }] },
    replyDays: 3,
    onArrive: [{ kind: 'think', key: 'purdy-page', delayHours: 1 }],
    body: `Dear business owner,

I understand you've inherited certain papers. Madame Rousseau had many admirable qualities and one regrettable one: she wrote things down.

There may be a page that mentions me. It is a forgery, naturally, and I would like to buy the original. I can offer $8,000, in cash, at my office, after hours. One doesn't send such things by mail.

I'm sure we both want what's best for Rustport.

Warm regards,
Councilman Dale Purdy`,
    replies: [
      {
        label: 'Sell it, in person',
        text: 'Your office, after hours. Have the money counted.',
        effects: [
          { kind: 'cash', amount: 8000, memo: 'Antique paper, one sheet' },
          { kind: 'flag', flag: 'sold-purdy-page' },
          { kind: 'flag', flag: 'seen-purdy' },
          { kind: 'trust', who: 'purdy', amount: 25 },
          { kind: 'modifier', mod: 'police', mult: 0.6, days: 7, label: '🏛️ Friends at City Hall' },
          { kind: 'journal', text: 'You sold Councilman Purdy his page of Velma’s book, across his own desk.' },
        ],
      },
      {
        label: 'Sell it through a locker',
        text: 'Locker 41, Union Station. Leave the money, take the page.',
        effects: [
          { kind: 'cash', amount: 8000, memo: 'Antique paper, one sheet' },
          { kind: 'flag', flag: 'sold-purdy-page' },
          { kind: 'trust', who: 'purdy', amount: 12 },
          { kind: 'modifier', mod: 'police', mult: 0.8, days: 4, label: '🏛️ Friends at City Hall' },
          { kind: 'journal', text: 'You sold Councilman Purdy his page of Velma’s book, through a locker at Union Station.' },
        ],
      },
      {
        label: 'Leak it to the Herald',
        text: 'Nina — something from an old notebook. I thought you’d like the handwriting.',
        effects: [
          { kind: 'flag', flag: 'exposed-purdy' },
          { kind: 'trust', who: 'purdy', amount: -50 },
          { kind: 'trust', who: 'nina', amount: 15 },
          { kind: 'rep', amount: 4 },
          { kind: 'modifier', mod: 'police', mult: 1.3, days: 3, label: '🏛️ City Hall grudge' },
          {
            kind: 'article',
            category: 'Politics',
            by: 'Nina Sol, Culture',
            headline: 'One page, nine years: the Councilman’s Tuesdays',
            deck: 'A sheet from a private notebook puts Dale Purdy somewhere he says he has never been. Every week.',
            body: 'Councilman Purdy called the page “a forgery, and also taken out of context”. He would not say how he knew which page it was. Vice patrols in Rustport have mysteriously increased since the story broke.',
          },
          { kind: 'journal', text: 'You leaked Councilman Purdy’s page of Velma’s book to the Herald.' },
        ],
      },
      {
        label: 'Keep it, say nothing',
        text: '',
        effects: [
          { kind: 'flag', flag: 'kept-purdy-page' },
          { kind: 'trust', who: 'purdy', amount: -10 },
          { kind: 'modifier', mod: 'police', mult: 0.7, days: 7, label: '🏛️ City Hall is being polite' },
          { kind: 'journal', text: 'You kept Councilman Purdy’s page and never answered him. City Hall has been very polite since.' },
        ],
      },
    ],
  },

  // ---- Ruby: how Velma left, and the torn pages (her texts are in config/ruby.ts)
  {
    key: 'ruby-ferry',
    from: 'ruby',
    subject: 'V.',
    labels: S,
    when: {
      all: [
        { chapterDone: 'ch1' },
        { works: 'ruby' },
        { trust: 'ruby', atLeast: 40 },
        { any: [{ answered: 'that-morning' }, { all: [{ received: 'nina-velma' }, { day: 11 }] }] },
        { time: [11, 23] },
      ],
    },
    replyDays: 2,
    onArrive: [{ kind: 'think', key: 'ferry-point', delayHours: 18 }],
    body: `Hi boss,

She didn't go to any beach. I drove her to Ferry Point at three in the morning. One bag. She had me turn the headlights off.

Other people have asked me. You didn't. (That's why I'm telling you.)

R.`,
    replies: [
      {
        label: 'Why did she ask you?',
        text: 'Why did she ask you to drive?',
        effects: [
          { kind: 'trust', who: 'ruby', amount: 2 },
          { kind: 'email', key: 'ruby-ferry-why', delayHours: 1 },
          { kind: 'journal', text: 'Ruby told you she drove Velma to Ferry Point at three in the morning, with one bag.' },
        ],
      },
      {
        label: 'Thank you for telling me',
        text: 'Thank you for telling me. It stays with me.',
        effects: [
          { kind: 'trust', who: 'ruby', amount: 5 },
          { kind: 'journal', text: 'Ruby told you she drove Velma to Ferry Point at three in the morning, with one bag.' },
        ],
      },
    ],
  },
  {
    key: 'ruby-ferry-why',
    from: 'ruby',
    subject: 'Re: V.',
    labels: S,
    body: `She was my mother.

(Kidding.) I was awake and I can drive. She never said anything else about it and neither did I.

R.`,
  },
  {
    // Pages 41 to 48. She has read them, and knows who they could get out of prison; she doesn't say so.
    key: 'ruby-pages',
    from: 'ruby',
    subject: 'The other thing from V.',
    labels: S,
    // What's in them comes after the first version of that morning (config/ruby.ts `that-morning`),
    // so they wait for the client who asks for her to be settled (config/orders.ts).
    when: {
      all: [
        { chapterDone: 'ch1' },
        { works: 'ruby' },
        { trust: 'ruby', atLeast: 60 },
        { flag: 'ferry-point' },
        { any: [{ answered: 'that-morning' }, { flag: 'took-that-client' }, { all: [{ day: 13 }, { not: { flag: 'that-client-wrote' } }] }] },
        { time: [11, 23] },
      ],
    },
    replyDays: 3,
    body: `Hi boss,

You've been too polite to ask, so. Pages 41 to 48. V tore them out the night she went, and she left them with me.

She said give them to whoever deserves the place. I'm still deciding if that's you.

(I'm most of the way there.)

R.`,
    replies: [
      {
        label: 'May I have them?',
        text: 'I’d like to deserve it. May I have them?',
        if: { trust: 'ruby', atLeast: 70 },
        effects: [
          { kind: 'trust', who: 'ruby', amount: 3 },
          { kind: 'text', key: 'ruby-gives', delayHours: 3 },
          { kind: 'journal', text: 'You asked Ruby for the torn pages. She said yes.' },
        ],
      },
      {
        // Not yet: she hands them over once she trusts you enough (config/ruby.ts `ruby-gives`).
        label: 'May I have them?',
        text: 'I’d like to deserve it. May I have them?',
        if: { trust: 'ruby', below: 70 },
        effects: [
          { kind: 'trust', who: 'ruby', amount: 2 },
          { kind: 'text', key: 'ruby-not-yet', delayHours: 1 },
          { kind: 'journal', text: 'You asked Ruby for the torn pages. Not yet, she said.' },
        ],
      },
      {
        label: 'Hand them over',
        text: 'Those pages belong to the business. Hand them over.',
        effects: [
          { kind: 'trust', who: 'ruby', amount: -35 },
          { kind: 'morale', who: 'ruby', amount: -30 },
          { kind: 'text', key: 'ruby-no', delayHours: 1 },
          { kind: 'journal', text: 'You ordered Ruby to hand over the torn pages. She didn’t.' },
        ],
      },
      {
        label: 'Keep them for now',
        text: 'Keep them. You’ll know when.',
        effects: [
          { kind: 'trust', who: 'ruby', amount: 8 },
          { kind: 'text', key: 'ruby-gives', delayHours: 60 },
          { kind: 'journal', text: 'You told Ruby to keep the torn pages until she was sure.' },
        ],
      },
    ],
  },

  // ---- The front page that ends the chapter (config/plot.ts `c2-velma`)
  {
    key: 'nina-front',
    from: 'nina',
    subject: 'Page one',
    labels: S,
    when: {
      all: [
        { chapter: 'ch2' },
        { objective: 'c2-venue' },
        { objective: 'c2-rep' },
        { objective: 'c2-sorrel' },
        { day: 16 },
        { hoursInChapter: 120 },
        { time: [7, 11] },
      ],
    },
    onArrive: [
      { kind: 'heat', amount: 6 },
      {
        kind: 'article',
        category: 'Nightlife',
        front: true,
        by: 'Nina Sol, Culture',
        art: 'odd',
        headline: 'WHERE IS VELMA ROUSSEAU?',
        deck: 'She ran half the harbor for twenty years. No flight, no ship, no train: nobody saw her go. They say she left a book.',
        body: 'It is small and black, according to four people who would all like to be left out of it: names, dates and amounts, twenty years of Rustport in one woman’s handwriting. Her business on Dockside Row has a new name on the sign, and whoever took it over took over everything in it. Three of the four asked this reporter who has the book now. The fourth only asked whether he was in it.',
      },
      { kind: 'think', key: 'front-page', delayHours: 0.5 },
      { kind: 'journal', text: 'The Herald’s front page asked where Velma Rousseau is. Now the whole city knows there’s a book, and who must have it.' },
    ],
    body: `It runs this morning. I wanted you to hear it from me, and not from the man who sells you your coffee.

I don't say you have it. I say there is a book, and that whoever took over her business took over everything in it. This city can count.

If you know where she is, tell me before somebody else asks you less politely.

Nina`,
  },

  // =================================================== Chapter 3 — Pier Nine
  {
    // Death's first knock. What he threatens depends on what his sons have seen (config/plot.ts
    // SORREL_KNOWS_HOME); the third paragraph is the only warning about what he does at the pier to
    // people who lied to him or talked to Calloway (config/endings.ts `pier`).
    key: 'sorrel-ultimatum',
    from: 'sorrel',
    subject: 'Friday',
    labels: S,
    when: { all: [{ chapter: 'ch3' }, { hoursInChapter: 3 }, { time: [9, 22] }] },
    onArrive: [
      { kind: 'flag', flag: 'sorrel-friday' },
      { kind: 'journal', text: 'Sorrel wants Velma’s book on Pier Nine, Friday, at midnight.' },
    ],
    body: [
      'Good day,',
      'The whole city has now read in the newspaper that Madame Rousseau kept a book. I would have preferred to read it myself.',
      { if: { flag: 'denied-book' }, text: 'You told me there was no book. I have decided to be hurt, rather than surprised. I keep an account of lies as well as of money, and that one I only ever settle in person.' },
      { if: { flag: 'informant' }, text: 'I also hear that four pages of it have been seen on a desk at the police department. I am told they were very legible. We will talk about that too.' },
      { if: { any: [{ flag: 'sorrel-war' }, { flag: 'sorrel-arrested' }] }, text: 'You and I have had our differences, and they have been expensive. I do not discuss differences by mail.' },
      {
        if: { all: [SORREL_CONTENT, { any: [{ flag: 'defied-sorrel' }, { flag: 'sorrel-unpaid' }] }] },
        text: 'You were rude to me once, and then you paid. I prefer it the other way round, but I do not hold it against you.',
      },
      {
        if: { all: [SORREL_CONTENT, { not: { any: [{ flag: 'defied-sorrel' }, { flag: 'sorrel-unpaid' }] } }] },
        text: 'You have always been correct with me, so I will be correct with you.',
      },
      'Let us name a day. You will bring me the book, every page of it, to Pier Nine. Friday, the end of Day {friday}, midnight. There will be a small fire and a handshake.',
      { if: { not: { flag: 'principal-paid' } }, text: 'Madame Rousseau’s forty thousand dollars will go into the same fire.' },
      { if: { flag: 'principal-paid' }, text: 'You have already paid the lady’s debt, which was foolish, and which I respect. This is not about money any more.' },
      { if: SORREL_KNOWS_HOME, text: 'Or we can discuss Gull Lane.' },
      { if: { not: SORREL_KNOWS_HOME }, text: 'Or we can discuss Miss Tierney.' },
      'A. Sorrel\nSorrel & Sons — Private Lending',
    ],
    replies: [
      {
        label: 'I’ll think about it',
        text: 'You’ll hear from me before Friday.',
        effects: [
          { kind: 'trust', who: 'sorrel', amount: 3 },
          { kind: 'journal', text: 'You told Sorrel he’d hear from you before Friday.' },
        ],
      },
      {
        label: 'Leave my family out of it',
        text: 'Gull Lane has nothing to do with this.',
        if: SORREL_KNOWS_HOME,
        effects: [
          { kind: 'trust', who: 'sorrel', amount: -3 },
          { kind: 'email', key: 'sorrel-noted', delayHours: 3 },
          { kind: 'journal', text: 'You told Sorrel to leave your family out of it. Now he knows it matters.' },
        ],
      },
      {
        label: 'Leave her out of it',
        text: 'Miss Tierney has nothing to do with this.',
        if: { not: SORREL_KNOWS_HOME },
        effects: [
          { kind: 'trust', who: 'sorrel', amount: -3 },
          { kind: 'email', key: 'sorrel-noted', delayHours: 3 },
          { kind: 'journal', text: 'You told Sorrel to leave Ruby out of it. Now he knows it matters.' },
        ],
      },
    ],
  },
  {
    key: 'sorrel-noted',
    from: 'sorrel',
    subject: 'Re: Friday',
    labels: S,
    body: `Thank you. I was not certain, and now I am.

Friday.

A. Sorrel`,
  },
  {
    // The second knock: Friday's midnight has gone by and the book isn't his. He phones once more
    // after this (config/calls.ts `sorrel-pier`).
    key: 'sorrel-knock',
    from: 'sorrel',
    subject: 'Midnight',
    labels: S,
    // (He waited an hour.)
    when: { all: [{ chapter: 'ch3' }, { flag: 'sorrel-friday' }, { deadline: 0 }, { time: [1, 24] }, { not: { flag: 'to-sorrel' } }] },
    onArrive: [
      { kind: 'flag', flag: 'sorrel-war' },
      { kind: 'trust', who: 'sorrel', amount: -40 },
      { kind: 'vandalism', condition: 60, why: 'Sorrel waited for you on Pier Nine until one in the morning.' },
      { kind: 'heat', amount: 12 },
      { kind: 'journal', text: 'Friday’s midnight came, and Sorrel stood on Pier Nine without his book. By one, his men were at your door.' },
      { kind: 'think', key: 'let-him-wait', delayHours: 1 },
    ],
    body: `I stood on that pier for an hour. The fog was very beautiful. At my age one does not care for beautiful things; they make one think of what one is owed.

My sons have gone to look at your windows.

I have written to you, and I have been patient. The next time, I will telephone.

A. Sorrel`,
  },
  {
    // Your last day, when you've decided to keep the book (config/endings.ts CROSSROADS `keep-book`).
    key: 'sorrel-keeps',
    from: 'sorrel',
    subject: 'Madame',
    labels: S,
    when: { all: [{ exit: 'keep-book' }, { time: [9, 20] }] },
    body: `Good day,

I am told the book is staying where it is, and that you intend to be Madame Rousseau now.

She sat in that chair for twenty years. In every one of them she knew which of us would like to see her in the water, and every one of us knew she knew. That was the whole arrangement. I hope you find it restful.

I shall send flowers tomorrow evening. Do tell me what kind.

A. Sorrel`,
  },

  // ---- Calloway: her word (the call itself is in config/calls.ts `calloway-deal`)
  {
    // You didn't pick up, or had nothing to say.
    key: 'calloway-offer',
    from: 'calloway',
    subject: 'What I’d have said on the telephone',
    labels: S,
    replyDays: 2,
    body: `I never put this in writing, so you can guess how little time I think you have.

Bring me the book. All of it. Your name never comes up, Sorrel never gets near you, and I finally have a case. You have my word.

R.C.`,
    replies: [
      {
        label: 'Deal',
        text: 'Deal. Tell me how.',
        effects: [
          { kind: 'flag', flag: 'calloway-deal' },
          { kind: 'trust', who: 'calloway', amount: 5 },
          { kind: 'email', key: 'calloway-terms', delayHours: 20 },
          { kind: 'journal', text: 'You told Calloway she could have the book. She gave you her word.' },
        ],
      },
      {
        label: 'I’ve read pages 41 to 48',
        text: 'I’ve read pages 41 to 48, Rhea.',
        if: { flag: 'has-pages' },
        effects: [
          { kind: 'flag', flag: 'calloway-cornered' },
          { kind: 'trust', who: 'calloway', amount: -5 },
          { kind: 'email', key: 'calloway-price', delayHours: 3 },
          { kind: 'journal', text: 'You told Calloway you’d read the torn pages. She has to keep her word now.' },
        ],
      },
      {
        label: 'I don’t inform',
        text: 'I don’t inform, Detective. Not on anyone.',
        effects: [
          { kind: 'trust', who: 'calloway', amount: -5 },
          { kind: 'journal', text: 'You told Calloway you don’t inform.' },
        ],
      },
    ],
  },
  {
    // She says what it takes for her word to be worth something (config/endings.ts `to-calloway`):
    // her trust, Velma in the chair, or pages 41 to 48. And whose face she has, if not yours.
    key: 'calloway-terms',
    from: 'calloway',
    subject: 'How this works',
    labels: S,
    body: [
      'When you’re ready, you tell me, and I send a car. The book comes with you, every page it was born with. If any are missing, I’d like to know where they went.',
      { if: { trust: 'calloway', below: 50 }, text: 'I’ll be honest with you: I’ve known you a few weeks, and I’ve been lied to by better people. A case like this needs somebody to stand up in court, and I’d feel happier if it were a witness I trusted. We have until Friday.' },
      { if: { trust: 'calloway', atLeast: 50 }, text: 'You’ve been straight with me, and I notice that. Stay that way until Friday.' },
      { if: { flag: 'seen-calloway' }, text: 'I remember your face. I’ll see to it that nobody else has to.' },
      {
        if: { not: { flag: 'seen-calloway' } },
        text: 'One more thing. A jury likes to look at somebody, and I’ve never laid eyes on you. The only face I have from Dockside Row is Ruby’s. I hope it doesn’t come to that.',
      },
      'R.C.',
    ],
  },
  {
    // You've read the envelopes, and she knows it. If she didn't tell you on the telephone who
    // gave her Danny's name, she tells you now (config/thoughts.ts `first-name`).
    key: 'calloway-price',
    from: 'calloway',
    subject: '(no subject)',
    labels: S,
    body: [
      'You’re a careful man, so I won’t ask where they are.',
      'Nobody takes the first envelope because they’re greedy. You take it because it’s a Tuesday and you’re tired. Then it comes every month, and one day you find you’re a person who takes it.',
      {
        if: { not: { called: 'calloway-deal', choice: 2 } },
        text: 'And if this is about the Tierney boy: I didn’t pick him. Velma gave me his name. It was the first one she ever gave me.',
      },
      'So. Bring me the book and everything I promised you holds, and this time I can’t afford not to mean it. Now tell me what else eight pages cost.',
      'R.C.',
    ],
    replies: [
      {
        label: 'Danny Tierney comes home',
        text: 'Danny Tierney’s case goes back on a desk. A clean one.',
        if: { flag: 'knows-danny' },
        effects: [
          { kind: 'flag', flag: 'danny-deal' },
          { kind: 'trust', who: 'calloway', amount: -5 },
          { kind: 'journal', text: 'Your price for the torn pages: Calloway reopens Danny Tierney’s case.' },
        ],
      },
      {
        label: 'Keep your people away',
        text: 'Your people forget where Dockside Row is.',
        effects: [
          { kind: 'modifier', mod: 'police', mult: 0.5, days: 10, label: '🤐 Calloway can’t find Dockside Row' },
          { kind: 'journal', text: 'Your price for the torn pages: the police leave your venues alone.' },
        ],
      },
      {
        label: 'Nothing. Yet.',
        text: 'Nothing yet. I only wanted you to know.',
        effects: [
          { kind: 'trust', who: 'calloway', amount: -5 },
          { kind: 'journal', text: 'You asked Calloway for nothing. She liked that least of all.' },
        ],
      },
    ],
  },

  // ---- Nina: all of it
  {
    // Your own page decides what your wife reads over breakfast (config/endings.ts `whistleblower`).
    key: 'nina-offer',
    from: 'nina',
    subject: 'All of it',
    labels: S,
    when: { all: [{ chapter: 'ch3' }, { hoursInChapter: 30 }, { any: [{ received: 'nina-velma' }, { hoursInChapter: 48 }] }, { time: [9, 20] }] },
    onArrive: [{ kind: 'think', key: 'page-211', delayHours: 1 }],
    body: `Page one has had more letters than the Dockers losing the cup. So here’s my offer, before somebody makes you a worse one.

Give me the book and I'll run all of it. Every page, five days, front page every day: THE RUSTPORT LEDGER. Not only Sorrel's part, and not only the Councilman's. If we leave anybody out it's just somebody's grudge.

You should know what you'd be giving me. Two people who've seen it say the last page is new. There's a man on it, and beside him, in her handwriting, the word “successor”. I don't know who he is yet. With that page in front of me, I would.

Nina`,
    replies: [
      {
        label: 'One page will be missing',
        text: 'If I bring it to you, one page will be missing. You’ll understand which.',
        effects: [
          { kind: 'flag', flag: 'tore-own-page' },
          { kind: 'trust', who: 'nina', amount: -4 },
          { kind: 'think', key: 'own-page', delayHours: 0.5 },
          { kind: 'journal', text: 'You tore your own page out of Velma’s book.' },
        ],
      },
      {
        label: 'All of it means all of it',
        text: 'All of it means all of it. Mine too.',
        effects: [
          { kind: 'trust', who: 'nina', amount: 12 },
          { kind: 'journal', text: 'You told Nina that if she gets the book, your own page stays in it.' },
        ],
      },
      {
        label: 'I haven’t decided',
        text: 'I haven’t decided who gets it.',
        effects: [{ kind: 'journal', text: 'You told Nina you hadn’t decided who gets the book.' }],
      },
    ],
  },

  // ---- Councilman Purdy: one vote short
  {
    // He votes for whoever has his page, or for a friend with a generous hand.
    key: 'purdy-bill',
    from: 'purdy',
    subject: 'A matter of conscience',
    labels: SIDE,
    when: {
      all: [
        { chapter: 'ch3' },
        { hoursInChapter: 50 },
        { time: [9, 18], weekday: true },
        { any: [{ flag: 'kept-purdy-page' }, { all: [{ flag: 'sold-purdy-page' }, { trust: 'purdy', atLeast: 10 }] }] },
      ],
    },
    body: [
      'Dear friend,',
      'You may have heard of the Companionship and Hospitality Act. Licences, inspections, contracts, a modest tax. It would make businesses such as yours perfectly legal, and it goes to the vote one short.',
      'I have been asking myself whose vote that might be. It is mine.',
      {
        if: { flag: 'kept-purdy-page' },
        text: 'I believe a certain sheet of paper is still in your possession. You have never said a word about it, and I have not slept since. If it came home, I feel sure I would find my conscience.',
      },
      {
        if: { not: { flag: 'kept-purdy-page' } },
        text: 'You were discreet with me once. I do not forget discretion, but my campaign has a shocking memory for debts: $10,000 of them.',
      },
      'Warm regards,\nCouncilman Dale Purdy',
    ],
    replies: [
      {
        label: 'A page for a vote',
        text: 'You vote for it, and the page is yours.',
        if: { flag: 'kept-purdy-page' },
        effects: [
          { kind: 'flag', flag: 'purdy-vote' },
          { kind: 'trust', who: 'purdy', amount: 15 },
          { kind: 'journal', text: 'You offered Councilman Purdy his page for his vote. He has found his conscience.' },
        ],
      },
      {
        label: 'Pay for the campaign',
        text: 'Democracy is expensive. The money’s on its way.',
        if: { all: [{ not: { flag: 'kept-purdy-page' } }, { cash: 10000 }] },
        effects: [
          { kind: 'cash', amount: -10000, memo: 'Donation · Purdy Campaign Fund' },
          { kind: 'flag', flag: 'purdy-vote' },
          { kind: 'trust', who: 'purdy', amount: 15 },
          { kind: 'journal', text: 'You paid Councilman Purdy’s campaign debts. He has found his conscience.' },
        ],
      },
      {
        label: 'I like it illegal',
        text: 'I’ve seen what your inspections cost, Councilman. I’ll stay as I am.',
        effects: [
          { kind: 'trust', who: 'purdy', amount: -8 },
          { kind: 'journal', text: 'You told Councilman Purdy to vote how he likes.' },
        ],
      },
    ],
  },

  // ---- Velma: she never left (she calls first: config/calls.ts `velma-payphone`)
  {
    // Where she is, and everyone you could tell. What becomes of her in every ending is decided here.
    key: 'velma-boat',
    from: 'velma',
    subject: 'The weather in Saltmarsh',
    labels: S,
    replyDays: 1,
    onArrive: [{ kind: 'journal', text: 'Velma never left Rustport. She’s on a boat in Saltmarsh, and she needs $15,000 to be gone by Friday.' }],
    body: [
      'Darling,',
      'The third jetty in Saltmarsh. A blue boat called Patience, which I find very funny.',
      'Fifteen thousand, in cash. The man who owns her won’t take anything with my name on it, and he wants to be gone by Friday. So do I.',
      // What she said on the telephone, in case you missed it (config/calls.ts `velma-dime`).
      { if: { called: 'velma-dime' }, text: 'What I said with the second dime is true. I’m writing it down so you can’t decide you misheard: the first name I ever gave Rhea Calloway was Danny Tierney’s. Ruby doesn’t know. She’ll ask you before she ever asks me. She always did.' },
      { if: { flag: 'told-ruby' }, text: 'You told her, didn’t you? Somebody had to, in the end. So she knows what I am. Whether she knows where is up to you.' },
      'I’m sorry about the beach. It was a nice chair.',
      'V.',
    ],
    replies: [
      {
        label: 'Bring it yourself',
        text: 'Tomorrow night, third jetty. I’ll bring it myself.',
        if: { cash: 15000 },
        effects: [
          { kind: 'cash', amount: -15000, memo: 'Boat repairs, cash' },
          { kind: 'flag', flag: 'velma-paid' },
          { kind: 'flag', flag: 'seen-velma' },
          { kind: 'trust', who: 'velma', amount: 25 },
          { kind: 'think', key: 'patience', delayHours: 20 },
          { kind: 'journal', text: 'You took Velma the $15,000 yourself.' },
        ],
      },
      {
        label: 'Send Ruby with it',
        text: 'Ruby will bring it. Tomorrow night, third jetty.',
        if: { all: [{ cash: 15000 }, { works: 'ruby' }, { not: { flag: 'told-ruby' } }] },
        effects: [
          { kind: 'cash', amount: -15000, memo: 'Boat repairs, cash' },
          { kind: 'flag', flag: 'velma-paid' },
          { kind: 'trust', who: 'velma', amount: 15 },
          { kind: 'text', key: 'ruby-boat', delayHours: 20 },
          { kind: 'journal', text: 'You sent Ruby to Saltmarsh with the $15,000.' },
        ],
      },
      {
        // She knows who gave them Danny's name: she decides for herself.
        label: 'Tell Ruby where she is',
        text: 'I’m not coming, Velma. I’ve told Ruby where you are. The rest is between you two.',
        if: { all: [{ works: 'ruby' }, { flag: 'told-ruby' }] },
        effects: [
          { kind: 'flag', flag: 'ruby-saw-velma' },
          { kind: 'trust', who: 'ruby', amount: 5 },
          { kind: 'text', key: 'ruby-thinner', delayHours: 16 },
          { kind: 'journal', text: 'You told Ruby where Velma is. She went alone.' },
        ],
      },
      {
        label: 'Tell Sorrel where she is',
        text: 'Mr. Sorrel — the lady you don’t chase across beaches is in Saltmarsh. Third jetty, blue boat.',
        effects: [
          { kind: 'flag', flag: 'velma-sold' },
          { kind: 'trust', who: 'sorrel', amount: 35 },
          { kind: 'trust', who: 'velma', amount: -100 },
          { kind: 'email', key: 'sorrel-saltmarsh', delayHours: 14 },
          { kind: 'journal', text: 'You told Sorrel where Velma was hiding.' },
        ],
      },
      {
        label: 'Tell Calloway where she is',
        text: 'Detective — your witness never retired. Saltmarsh, third jetty, blue boat.',
        effects: [
          { kind: 'flag', flag: 'velma-witness' },
          { kind: 'trust', who: 'calloway', amount: 25 },
          { kind: 'trust', who: 'velma', amount: -60 },
          { kind: 'email', key: 'calloway-witness', delayHours: 14 },
          { kind: 'journal', text: 'You told Calloway where Velma was hiding. She has her witness back.' },
        ],
      },
      {
        label: 'Don’t answer',
        text: '',
        effects: [
          { kind: 'flag', flag: 'velma-ignored' },
          { kind: 'trust', who: 'velma', amount: -20 },
          { kind: 'journal', text: 'You never answered Velma.' },
        ],
      },
    ],
  },
  {
    // Nobody says what happened. He takes half the debt off (config/favors.ts `sorrel-payoff-half`).
    key: 'sorrel-saltmarsh',
    from: 'sorrel',
    subject: 'The sea air',
    labels: S,
    onArrive: [
      {
        kind: 'article',
        category: 'Odd News',
        headline: 'Empty boat adrift off Saltmarsh',
        deck: 'Harbour police appeal to the owner of the Patience.',
        body: 'The small blue vessel was found at first light. Nobody was aboard. The kettle, an officer noted, was still warm.',
      },
      { kind: 'think', key: 'sold-velma', delayHours: 3 },
    ],
    body: [
      'Thank you. My sons went out to Saltmarsh this morning, for the air.',
      'Madame Rousseau sends you her regards, in a manner of speaking.',
      { if: { not: { flag: 'principal-paid' } }, text: 'I have taken twenty thousand dollars off her account. It seems only right that she should pay some of it.' },
      'Friday still stands.',
      'A. Sorrel',
    ],
  },
  {
    key: 'calloway-witness',
    from: 'calloway',
    subject: 'Third jetty',
    labels: S,
    body: `She was exactly where you said, with her coat already on. She asked whether it was you who told me. I said I don't discuss my sources, and she laughed for quite a while.

She's in a hotel with no windows and she says the coffee is an insult. But she'll sit in that chair, which leaves a great deal less for you to say in it.

I still need the book. I won't forget this.

R.C.`,
  },

  // ====================================================================== After the end
  {
    key: 'end-whistleblower',
    from: 'nina',
    subject: 'Five days',
    labels: ['Story', 'Ending'],
    body: [
      'They’ve given me a desk by the window and a man who answers my telephone. I keep looking for the catch.',
      'Five days, twenty years of Rustport, and not one correction. Everybody asks who gave it to me. I say a friend of the harbour, and then they look at the harbour.',
      { if: { not: { flag: 'tore-own-page' } }, text: 'I left your page in. All of it meant all of it. I hope somebody read it to you gently.' },
      { if: { flag: 'tore-own-page' }, text: 'There’s a page missing at the back, torn close to the spine. I noticed. I didn’t print that, so now we’re even.' },
      'I still owe you a drink.',
      'Nina',
    ],
  },
  {
    key: 'end-sons',
    from: 'sorrel',
    subject: 'Sunday',
    labels: ['Story', 'Ending'],
    body: `Son,

You will get used to it. The others did.

We eat at two on Sundays. There will be fish. Bring the accounts, and an appetite, and do not bring up the weather. The boys find it dull.

It was a very pretty fire.

A. Sorrel
Sorrel & Sons`,
  },
  {
    key: 'end-lone-wolf',
    from: 'nina',
    subject: 'Ashes',
    labels: ['Story', 'Ending'],
    body: `You burned it. Fine. I've had four calls this morning from four people who'd all like to be sure, and I told them what I'm telling you: I don't believe you either.

Nobody is ever going to stop asking. That isn't a threat. It's only what happens to a secret once everyone has heard of it.

If there's a copy, you know where I sit.

Nina`,
  },
  {
    // You paid for the boat: this time it's a real beach.
    key: 'velma-beach',
    from: 'velma',
    subject: 'Postmark',
    labels: ['Story', 'Ending'],
    when: { all: [{ flag: 'velma-paid' }, { ended: true }, { time: [10, 18], weekday: true }] },
    attachments: ['postcard-with-sand.jpg'],
    body: [
      'Darling,',
      'This one has sand in it. Check the postmark; I know you check the postmark.',
      'It’s very quiet here. I keep waiting for somebody to knock, and it’s only ever a boy with melons.',
      { if: { flag: 'told-ruby' }, text: 'I wrote to her. She hasn’t answered, and I’d think less of her if she had. You did what I never could. I’ve decided not to hold it against you.' },
      { if: { flag: 'lied-to-ruby' }, text: 'You never told her, did you? No. I can always tell. It gets heavier, sweetheart. I thought somebody ought to say so.' },
      { if: { flag: 'seen-velma' }, text: 'I’m glad I saw your face. I’ve already forgotten it, the way I promised.' },
      'Stay for the weather,\nV.',
    ],
  },
];

/** Junk mail for the Promotions tab: [sender, address, subject, body]. */
export const PROMOS: [string, string, string, string][] = [
  ['Velvet Curtains Co.', 'deals@velvetcurtains.vos', '50% off blackout curtains — privacy that pays for itself', 'Thick, plush and completely opaque. Your neighbours will never know what colour your walls are.'],
  ['Harbor Cruise Lines', 'winner@harborcruise.vos', 'You’ve been selected for a FREE cruise!*', 'Claim your luxury cabin today. *Port fees, taxes and a mandatory $2,999 “fun surcharge” apply.'],
  ['Neon Signs Direct', 'hello@neonsigns.vos', 'Your sign says “OP N”. We can help.', 'Custom neon in 48 hours. Vowels included at no extra charge.'],
  ['Hirewire Premium', 'premium@hirewire.vos', 'See who viewed your profile (12 people!)', 'Upgrade to Premium to see who they are. Spoiler: three of them are recruiters and one is a detective.'],
  ['LuxeLinens', 'offers@luxelinens.vos', 'Thread counts so high they’re illegal in two cities', 'Hotel-grade sheets for the discerning hospitality professional. Bulk discounts available.'],
  ['Rustport Dockers', 'tickets@dockers.vos', 'Season tickets are on sale now', 'Watch the Dockers lose in person! Family packs include one free hot dog of questionable origin.'],
  ['Glow Gym', 'join@glowgym.vos', 'New year, new you (it is not the new year)', 'Join today and get a free towel. Towel must be returned.'],
  ['Totally Real Lottery', 'claims@realprize.vos', 'Congratulations! You have won $1,000,000', 'To release your winnings, simply reply with your bank password and a photo of your favourite pet.'],
];
