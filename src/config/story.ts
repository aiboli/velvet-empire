import type { MailTab, ModifierKind, NewsCategory, PerkKind, Tier } from '../sim/types';
import type { Cond } from './plot';
import { BILLERS, FAMILY_SENDERS } from './family';

/**
 * Story emails — the beats of the main story (see config/plot.ts for chapters, objectives,
 * characters and endings). Each email arrives once, the first time its `when` condition
 * holds; follow-ups (no `when`) are sent by an `email` effect. Replies are the decisions.
 *
 * Chapters 1 and 2 are the real story (docs/STORY_RUSTPORT.md); chapter 3 and the endings' emails
 * are still the ⚠ DEMO STORY, to be replaced.
 *
 * Body placeholders: {city} (current city), {amount} (payment amount), {dueDay} (payment deadline).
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
  countess: { name: 'The Countess', address: 'invitations@salon-lumiere.vos', hue: 280 },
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

export interface StoryMail {
  key: string;
  from: string;
  subject: string;
  body: string;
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

const S = ['Story'];
const SIDE = ['Story', 'Side plot'];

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

  // ================================================ Chapter 3 — Fog Over Lumen (⚠ demo)
  {
    key: 'ch3-velma',
    from: 'velma',
    subject: 'Bigger fish',
    labels: S,
    when: { chapter: 'ch3' },
    body: `Rustport was the pond. Lumen City is the ocean, and it lives under a fog.

The money there is serious, and so is the woman who controls it. They call her the Countess. Her fog comes in low over the towers every evening and burns off by noon, and nobody in Lumen will admit it was ever there. Expand when you can afford it — she'll find you before you find her. When she does, be charming, be careful, and don't promise her anything.

And if your heart shakes, let it shake. Let it talk. Just don't let it decide for you.

V.`,
  },
  {
    key: 'countess-invite',
    from: 'countess',
    subject: 'An invitation',
    labels: S,
    when: { all: [{ chapter: 'ch3' }, { unlocked: 'lumen' }] },
    replyDays: 2,
    attachments: ['invitation.jpg'],
    body: `Welcome to Lumen City.

I make a point of meeting everyone who does business in my city. Friday, Salon Lumière, nine o'clock. Black tie. Come alone.

— C.`,
    replies: [
      {
        label: 'Attend the gala',
        text: 'I wouldn’t miss it.',
        effects: [
          { kind: 'flag', flag: 'attended-gala' },
          { kind: 'trust', who: 'countess', amount: 20 },
          { kind: 'rep', amount: 5, city: 'lumen' },
          { kind: 'heat', amount: 4, city: 'lumen' },
          { kind: 'journal', text: 'You attended the Countess’s gala. You saw who she talks to — including two senior police officers.' },
        ],
      },
      {
        label: 'Politely decline',
        text: 'Thank you for the kind invitation, but I must decline.',
        effects: [
          { kind: 'flag', flag: 'skipped-gala' },
          { kind: 'trust', who: 'countess', amount: -10 },
          { kind: 'journal', text: 'You declined the Countess’s invitation.' },
        ],
      },
    ],
  },
  {
    key: 'nina-countess',
    from: 'nina',
    subject: 'Off the record: the Countess',
    labels: S,
    when: { all: [{ chapter: 'ch3' }, { any: [{ flag: 'attended-gala' }, { flag: 'skipped-gala' }] }] },
    replyDays: 2,
    body: `I'm working on the biggest story of my career: the Countess has half of Lumen's vice squad on her payroll. I can't prove it yet.

You move in the same circles now. If you know something, this is the moment. If you'd rather not, I understand — but she won't protect you forever.

Nina`,
    replies: [
      {
        label: 'Give Nina what you saw at the gala',
        if: { flag: 'attended-gala' },
        text: 'I saw who she was talking to. Here are the names.',
        effects: [
          { kind: 'flag', flag: 'sided-nina' },
          { kind: 'trust', who: 'nina', amount: 30 },
          { kind: 'trust', who: 'countess', amount: -60 },
          { kind: 'rep', amount: 8 },
          {
            kind: 'article',
            category: 'Police',
            headline: 'Lumen officers on a socialite’s payroll, sources say',
            deck: 'Herald investigation names two senior officers seen at a private gala.',
            body: 'Internal affairs has opened an inquiry. The socialite at the centre of the story, known only as “the Countess”, has left the city “for her health”.',
            city: 'lumen',
          },
          { kind: 'journal', text: 'You gave Nina the story on the Countess.' },
        ],
      },
      {
        label: 'Warn the Countess',
        if: { flag: 'attended-gala' },
        text: '(Forwarded to the Countess) — I thought you should see this.',
        effects: [
          { kind: 'flag', flag: 'sided-countess' },
          { kind: 'trust', who: 'countess', amount: 40 },
          { kind: 'trust', who: 'nina', amount: -40 },
          { kind: 'cash', amount: 10000, memo: 'Gift · The Countess' },
          { kind: 'journal', text: 'You warned the Countess about Nina’s story. She was very grateful.' },
        ],
      },
      {
        label: 'Stay out of it',
        text: 'I’m sorry, Nina. I can’t help you with this one.',
        effects: [
          { kind: 'flag', flag: 'sided-none' },
          { kind: 'trust', who: 'nina', amount: -10 },
          { kind: 'journal', text: 'You stayed out of the fight between Nina and the Countess.' },
        ],
      },
    ],
  },

  // ====================================================================== Endings
  {
    key: 'end-whistleblower',
    from: 'velma',
    subject: 'Front page',
    labels: ['Story', 'Ending'],
    body: `I read the Herald on the beach this morning. The Countess, gone in a week. The arrow flew, darling, and nobody stood in its way. You've made Lumen a free city — and made yourself a very visible person.

Enjoy it. And lock your doors. You came for the weather and stayed for the trouble; I'd have done the same.

V.

(End of the demo story — the business is yours to keep growing.)`,
  },
  {
    key: 'end-favourite',
    from: 'velma',
    subject: 'Flowers',
    labels: ['Story', 'Ending'],
    body: `I hear you're sending flowers to the Countess these days, and she's sending them back. Careful — her gifts all come with invoices, and her fog never quite burns off.

Still: you're in the room now. I never was.

V.

(End of the demo story — the business is yours to keep growing.)`,
  },
  {
    key: 'end-lone-wolf',
    from: 'velma',
    subject: 'Quiet',
    labels: ['Story', 'Ending'],
    body: `You kept out of it. Smart, maybe. The big players will remember you didn't take a side — some will respect that, some won't.

Either way, it's your empire now, and your name on the steel. I'm proud of you. Welcome to Rustport.

V.

(End of the demo story — the business is yours to keep growing.)`,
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
