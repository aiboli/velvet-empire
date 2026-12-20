import type { MailTab, ModifierKind, NewsCategory, PerkKind, Tier } from '../sim/types';
import type { Cond } from './plot';
import { BILLERS, FAMILY_SENDERS } from './family';

/**
 * Story emails — the beats of the main story (see config/plot.ts for chapters, objectives,
 * characters and endings). Each email arrives once, the first time its `when` condition
 * holds; follow-ups (no `when`) are sent by an `email` effect. Replies are the decisions.
 *
 * Chapter 1 is the real story (docs/STORY_RUSTPORT.md); chapters 2 and 3 and the endings' emails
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
  /** Add a line to the Casebook's "story so far". */
  | { kind: 'journal'; text: string }
  /** Schedule another story email. */
  | { kind: 'email'; key: string; delayHours: number }
  /** Damage a random venue's condition. `why`: what you did to deserve it, for the card on the broken glass in the street. */
  | { kind: 'vandalism'; condition: number; city?: string; why?: string }
  /** Publish a story in The Nightly Herald. */
  | { kind: 'article'; category: NewsCategory; headline: string; deck: string; body: string; city?: string }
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

  // ============================================= Chapter 2 — Sharks in the Harbor
  {
    key: 'ch2-velma',
    from: 'velma',
    subject: 'Word travels',
    labels: S,
    when: { chapter: 'ch2' },
    body: `Even out here I hear things, and what I hear is that you're doing well. Good.

Now everyone will cast their nets: Sorrel, the police, the papers. Every net in that harbour is torn somewhere, darling. The trick is knowing where, and never being the bait.

Grow — a second place, a better name — but settle things with Sorrel one way or another before he settles them for you.

V.`,
  },
  {
    key: 'sorrel-offer',
    from: 'sorrel',
    subject: 'A proposition',
    labels: S,
    when: { all: [{ chapter: 'ch2' }, { flag: 'sorrel-paid' }, { hoursInChapter: 8 }] },
    replyDays: 2,
    body: `You pay your debts. That makes you rare, and rare things interest me.

I have money that needs a clean place to sleep. I will lend you $5,000, interest-free, today. In return, my associates receive priority at your venues, and your books stay... flexible.

Think of it as the beginning of a friendship.

A. Sorrel`,
    replies: [
      {
        label: 'Take the deal',
        text: 'You have yourself a partner.',
        effects: [
          { kind: 'cash', amount: 5000, memo: 'Interest-free loan · Sorrel & Sons' },
          { kind: 'flag', flag: 'sorrel-partner' },
          { kind: 'flag', flag: 'sorrel-resolved' },
          { kind: 'trust', who: 'sorrel', amount: 25 },
          { kind: 'trust', who: 'calloway', amount: -15 },
          { kind: 'heat', amount: 8 },
          { kind: 'journal', text: 'You went into business with Sorrel. The money was real; so were the strings.' },
        ],
      },
      {
        label: 'Thanks, but no',
        text: 'I appreciate the offer, but I keep my books simple.',
        effects: [
          { kind: 'flag', flag: 'sorrel-declined' },
          { kind: 'flag', flag: 'sorrel-resolved' },
          { kind: 'trust', who: 'sorrel', amount: -10 },
          { kind: 'journal', text: 'You turned down Sorrel’s partnership. He took it graciously. Too graciously.' },
        ],
      },
    ],
  },
  {
    key: 'sorrel-final',
    from: 'sorrel',
    subject: 'Final notice',
    labels: S,
    when: { all: [{ chapter: 'ch2' }, { flag: 'sorrel-unpaid' }, { hoursInChapter: 4 }] },
    body: `The windows were a courtesy. This is not.

The debt is now {amount}, including interest for your attitude. Transfer it before the end of Day {dueDay}, and we will forget this unpleasantness.

A. Sorrel`,
    payment: {
      payee: 'sorrel',
      amount: 2500,
      dueDays: 3,
      onPaid: [
        { kind: 'flag', flag: 'sorrel-resolved' },
        { kind: 'trust', who: 'sorrel', amount: 10 },
        { kind: 'journal', text: 'You paid Sorrel — with interest. The matter is closed.' },
      ],
      onMissed: [
        { kind: 'flag', flag: 'sorrel-war' },
        { kind: 'flag', flag: 'sorrel-resolved' },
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
        label: 'Ask Detective Calloway for help',
        if: { trust: 'calloway', atLeast: 15 },
        text: 'Rhea — Sorrel is threatening my business. I’ll tell you everything.',
        effects: [
          { kind: 'cancelPayment' },
          { kind: 'flag', flag: 'sorrel-arrested' },
          { kind: 'flag', flag: 'sorrel-resolved' },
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
    key: 'calloway-ask',
    from: 'calloway',
    subject: 'A favour',
    labels: S,
    when: { all: [{ chapter: 'ch2' }, { flag: 'met-calloway' }, { hoursInChapter: 30 }] },
    replyDays: 2,
    body: `I'm building a case against Aurelio Sorrel. Loans, threats, a few things that fell out of windows.

You've dealt with him. Anything you know would help — and I don't forget the people who help me.

R.C.`,
    replies: [
      {
        label: 'Tell her what you know',
        text: 'Here’s everything I have on Sorrel.',
        effects: [
          { kind: 'flag', flag: 'informant' },
          { kind: 'trust', who: 'calloway', amount: 20 },
          { kind: 'trust', who: 'sorrel', amount: -40 },
          { kind: 'journal', text: 'You gave Calloway what you had on Sorrel.' },
        ],
      },
      {
        label: 'I don’t know anything',
        text: 'Sorry, Detective. I don’t know anything useful.',
        effects: [
          { kind: 'trust', who: 'calloway', amount: -5 },
          { kind: 'journal', text: 'You kept quiet when Calloway asked about Sorrel.' },
        ],
      },
    ],
  },
  {
    key: 'sorrel-betrayal',
    from: 'sorrel',
    subject: 'A little bird',
    labels: S,
    when: { all: [{ flag: 'informant' }, { flag: 'sorrel-partner' }] },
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
        { kind: 'vandalism', condition: 50, why: 'You didn’t pay back Sorrel’s loan.' },
        { kind: 'heat', amount: 8 },
        { kind: 'journal', text: 'You didn’t repay Sorrel. War.' },
        { kind: 'email', key: 'sorrel-war', delayHours: 1 },
      ],
    },
  },
  {
    key: 'herald-interview',
    from: 'nina',
    subject: 'Interview request: Rustport’s new nightlife scene',
    labels: SIDE,
    when: { venues: 2 },
    replyDays: 2,
    body: `Hi there,

I'm writing a feature on the people behind Rustport's nightlife and your name keeps coming up, in a good way mostly. Would you sit down with me for an off-the-record chat? I promise to be fair.

Nina Sol
Nightlife desk, The Nightly Herald`,
    replies: [
      {
        label: 'Give the interview',
        text: 'Happy to talk — off the record, as promised.',
        effects: [
          { kind: 'rep', amount: 6 },
          { kind: 'heat', amount: 6 },
          { kind: 'trust', who: 'nina', amount: 15 },
          {
            kind: 'article',
            category: 'Nightlife',
            headline: 'Meet the discreet new name in Rustport nightlife',
            deck: 'A rare interview with the person the whole harbor district is whispering about.',
            body: 'Over coffee that went cold, Rustport’s newest nightlife operator talked about hospitality, safety and “treating people like adults”. Business, they say, is good — and getting better.',
          },
          { kind: 'journal', text: 'You gave Nina Sol an interview. The Herald ran a flattering profile.' },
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
    key: 'purdy-offer',
    from: 'purdy',
    subject: 'A mutually beneficial arrangement',
    labels: SIDE,
    when: { cash: 20000 },
    body: `Dear business owner,

Rustport is a city of opportunity, and my campaign believes in supporting local enterprise. A contribution of {amount} to the Purdy Campaign Fund by Day {dueDay} would go a long way.

Friends of the campaign tend to find City Hall very understanding. Vice patrols included.

Warm regards,
Councilman Dale Purdy`,
    payment: {
      payee: 'purdy',
      amount: 3000,
      dueDays: 2,
      onPaid: [
        { kind: 'flag', flag: 'paid-purdy' },
        { kind: 'trust', who: 'purdy', amount: 25 },
        { kind: 'modifier', mod: 'police', mult: 0.6, days: 7, label: '🏛️ Friends at City Hall' },
        { kind: 'journal', text: 'You made a “campaign contribution” to Councilman Purdy.' },
        { kind: 'email', key: 'purdy-thanks', delayHours: 1 },
      ],
    },
    replies: [
      { label: 'I’ll consider it', text: 'I’ll consider it.', effects: [] },
      {
        label: 'Leak it to the Herald',
        text: 'Nina — thought you might find this email from the Councilman interesting.',
        effects: [
          { kind: 'cancelPayment' },
          { kind: 'flag', flag: 'exposed-purdy' },
          { kind: 'trust', who: 'purdy', amount: -50 },
          { kind: 'trust', who: 'nina', amount: 15 },
          { kind: 'rep', amount: 4 },
          { kind: 'modifier', mod: 'police', mult: 1.3, days: 3, label: '🏛️ City Hall grudge' },
          {
            kind: 'article',
            category: 'Politics',
            headline: 'Councilman accused of shaking down local businesses',
            deck: 'Leaked email shows Dale Purdy asking for “contributions” in exchange for understanding.',
            body: 'Councilman Purdy called the email “a forgery, and also taken out of context”. Vice patrols in Rustport have mysteriously increased since the story broke.',
          },
          { kind: 'journal', text: 'You leaked Councilman Purdy’s shakedown to the Herald.' },
        ],
      },
    ],
  },
  {
    key: 'purdy-thanks',
    from: 'purdy',
    subject: 'Re: A mutually beneficial arrangement',
    labels: SIDE,
    body: `Your generosity has been noted. Enjoy a quiet week.

D.P.`,
  },

  // ================================================== Chapter 3 — Lumen Calling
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
