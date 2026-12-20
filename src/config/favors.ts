import type { PerkKind } from '../sim/types';
import type { Cond } from './plot';
import type { StoryEffect, StoryMail } from './story';

/**
 * Favors — what the people on your Relationships map will do for you. Trust stops being just a
 * score: it's something you spend. Each favor sits in its person's profile in the Relationships
 * app (sim/favors.ts runs them).
 *
 *  • A favor is offered while its `when` holds; you can ask once they trust you at least `minTrust`
 *    (story characters only — see config/plot.ts CHARACTERS).
 *  • Asking costs something:
 *      – `trust`: trust you spend with them;
 *      – `cash`: money (a “donation”, a fee);
 *      – a debt: `owe` — they call it in later with an email (FAVOR_MAILS). Answer it and you're
 *        square; refuse or ignore it and it costs you. A `reply.payment` is a debt too (a loan): you
 *        owe them until it's paid or missed.
 *    While you owe someone, you can't ask them for anything else.
 *  • Rivals notice: everyone joined to them by a hostile arrow you know about (config/relationships.ts
 *    TIES, tone 'hostile', either direction) loses FAVOR_RULES.rivalTrust trust. Helping Calloway
 *    against Sorrel cools Sorrel.
 *  • Their answer (`reply`) lands in Vmail the moment you ask, and `effects` apply at once (any
 *    StoryEffect — see config/story.ts; favors mostly use perk, reopen, endMods and clients).
 *  • Then they need `cooldownDays` before you can ask again.
 *
 * Text placeholders: {city} = the city you're in (descriptions and emails), {hot} = your city with the
 * most police heat (emails), {amount} / {dueDay} = an email's payment. Text is English source, collected
 * for translation by tools/i18n-data.ts.
 */

export const FAVOR_RULES = {
  /** Trust lost by everyone with a hostile arrow to or from the person you ask. */
  rivalTrust: 5,
  /** What a fast-tracked lease costs, as a share of the usual price. */
  permitDiscount: 0.5,
  /** Thought played the first time you ask anyone for a favor (config/thoughts.ts). */
  firstThought: 'first-favor',
  /** Email a police tip-off sends when a raid is planned (FAVOR_MAILS): the raid comes a day later. */
  raidWarning: 'tipoff-raid',
};

/** Lasting help a favor gives (a `perk` effect), shown in the Relationships app. */
export const PERKS: Record<PerkKind, { name: string; text: string }> = {
  tipoff: { name: 'Police tip-off', text: 'Undercover officers who contact you are pointed out, and raids are announced a day ahead.' },
  guard: { name: 'Guards at your doors', text: 'Violent clients are thrown out before anyone gets hurt.' },
  permit: { name: 'Fast-tracked lease', text: 'Your next venue lease here costs half.' },
};

export interface FavorReply {
  subject: string;
  /** Their answer. A list: the first whose `when` holds is sent (Velma reads your situation). */
  body: string | { when?: Cond; text: string }[];
  /** They lend you money: you owe them until it's paid back (or the deadline passes). */
  payment?: StoryMail['payment'];
}

export interface Favor {
  id: string;
  /** Who you ask: a story character's id. */
  from: string;
  /** What you ask for, a few words (the button's card). */
  title: string;
  /** What it does, in plain words. Placeholder: {city}. */
  desc: string;
  /** Offered only while this holds. */
  when?: Cond;
  /** Trust they need to have in you. */
  minTrust?: number;
  /** Trust it costs. */
  trust?: number;
  /** It costs less trust once this holds (you struck a bargain). */
  cheaper?: { if: Cond; trust: number };
  /** Money it costs, and the bank memo. */
  cash?: number;
  memo?: string;
  /** Stays between the two of you: nobody else holds it against you. */
  secret?: true;
  /** You owe them: they call it in with this email (FAVOR_MAILS) this many hours later. */
  owe?: { email: string; afterHours: number };
  /** Days before you can ask again. */
  cooldownDays: number;
  effects?: StoryEffect[];
  reply: FavorReply;
}

const SORREL_FREE: Cond = { not: { any: [{ flag: 'sorrel-war' }, { flag: 'sorrel-arrested' }] } };
/** Velma's debt is still open, and you aren't already on your way to Pier Nine with the book. */
const PRINCIPAL_DUE: Cond = {
  all: [{ any: [{ received: 'sorrel-principal' }, { received: 'sorrel-final' }] }, { not: { any: [{ flag: 'principal-paid' }, { flag: 'to-sorrel' }] } }, SORREL_FREE],
};

export const FAVORS: Favor[] = [
  // ------------------------------------------------------------------ Velma
  {
    id: 'velma-advice',
    from: 'velma',
    title: 'Ask for advice',
    desc: 'She looks at how you’re doing and tells you what she’d do next. Free — she’s your mentor — once a day.',
    when: { not: { any: [{ flag: 'velma-sold' }, { flag: 'velma-witness' }] } },
    minTrust: 20,
    cooldownDays: 1,
    reply: {
      subject: 'Re: Advice',
      body: [
        {
          when: { not: { cash: 0 } },
          text: `Darling,

You're in the red. Three midnights in a row like that and the bank takes the lot: the keys, the book, everything. Switch off the expensive ads, put off the redecorating and fill the diary. Cash first, pride later.

V.`,
        },
        {
          // The one way the pier ends badly (config/endings.ts `pier`).
          when: {
            all: [
              { chapter: 'ch3' },
              { flag: 'sorrel-friday' },
              { not: { deadline: 0 } },
              { any: [{ flag: 'denied-book' }, { flag: 'informant' }, { flag: 'sorrel-war' }, { flag: 'sorrel-arrested' }, { flag: 'silvio-knows' }] },
            ],
          },
          text: `Darling,

Pier Nine, at midnight. There'll be a little fire, and he'll be charming.

Did you ever lie to him? About me, about the book, about who you have coffee with? Then don't go. He never brings it up until you're standing at the end of the pier.

V.`,
        },
        {
          when: { heat: 60 },
          text: `Darling,

{hot} is getting warm. When the police start counting your lights, turn them off: lay low for a few days, pull the loud ads, and screen every client like your freedom depends on it. It does.

V.`,
        },
        {
          when: { all: [{ received: 'sorrel-debt' }, { not: { paid: 'sorrel-debt' } }, { not: { missed: 'sorrel-debt' } }] },
          text: `Darling,

Pay Sorrel. Not because it's fair, but because he never forgets, and you'll want to sleep at night. If you really can't, at least don't be rude about it.

V.`,
        },
        {
          when: { all: [{ received: 'calloway' }, { not: { replied: 'calloway' } }] },
          text: `Darling,

Rhea Calloway wrote to you, didn't she? Answer her. She's the most reasonable cop in Rustport, and reasonable people are rare and precious. Coffee costs nothing.

V.`,
        },
        {
          when: { all: [{ served: 5 }, { not: { hired: 'receptionist' } }] },
          text: `Darling,

You're screening every client yourself, aren't you? Hire a receptionist. A good one reads a stranger in ten seconds, and you'll stop booking policemen by accident.

V.`,
        },
        {
          when: { all: [{ chapter: 'ch2' }, { not: { venues: 2 } }] },
          text: `Darling,

One apartment is a hobby. Two is a business. Lease a second place while the money's good.

V.`,
        },
        {
          when: { all: [{ chapter: 'ch2' }, { not: { rep: 40 } }] },
          text: `Darling,

Rustport needs to hear your name more often. Happy clients talk, regulars come back, and the right ads help. Just not the loud ones.

V.`,
        },
        {
          when: { all: [{ any: [{ received: 'sorrel-principal' }, { received: 'sorrel-final' }] }, { chapter: 'ch2' }, { not: { flag: 'principal-paid' } }] },
          text: `Darling,

So he told you about the forty thousand. I did mean to mention it.

Pay him or don't, but never give him what he's really asking for. A man like that doesn't take one thing. He takes the first thing.

V.`,
        },
        {
          when: { chapter: 'ch3' },
          text: `Darling,

Everybody wants it now, don't they? I kept that book for twenty years, and I learned one thing from it. Don't ask what they'll do with the book. Ask what they'll do with you, once they have it.

V.`,
        },
        {
          text: `Darling,

You're doing fine. Keep your people happy, keep your curtains closed, and keep a little money aside for the day something goes wrong. Something always does.

V.`,
        },
      ],
    },
  },

  // --------------------------------------------------------------- Calloway
  {
    // For when you didn't say it on the telephone (config/calls.ts `calloway-deal`).
    id: 'calloway-pages',
    from: 'calloway',
    title: 'Tell her what you’ve read',
    desc: 'Pages 41 to 48, with her initials on them. She’ll have to keep her word after that, and she won’t thank you for it.',
    when: { all: [{ chapter: 'ch3' }, { flag: 'has-pages' }, { any: [{ called: 'calloway-deal' }, { received: 'calloway-offer' }] }, { not: { flag: 'calloway-cornered' } }] },
    trust: 5,
    secret: true,
    cooldownDays: 1,
    effects: [
      { kind: 'flag', flag: 'calloway-cornered' },
      { kind: 'email', key: 'calloway-price', delayHours: 3 },
      { kind: 'journal', text: 'You told Calloway you’d read the torn pages. She has to keep her word now.' },
    ],
    reply: {
      subject: 'Re: Pages 41 to 48',
      body: `So that's where they went.

Don't write to me about this. I'll write to you.

R.C.`,
    },
  },
  {
    id: 'calloway-tipoff',
    from: 'calloway',
    title: 'Ask for a heads-up',
    desc: 'For 3 days she points out undercover officers who contact you in Rustport, and warns you a day before any raid there. Lay low in time and the raid is called off.',
    minTrust: 20,
    trust: 10,
    // You asked her what the book was worth to her (config/story.ts calloway-ask).
    cheaper: { if: { flag: 'calloway-bargain' }, trust: 4 },
    cooldownDays: 4,
    effects: [{ kind: 'perk', perk: 'tipoff', days: 3, city: 'rustport' }],
    reply: {
      subject: 'Re: A heads-up',
      body: `Three days. If Vice plans anything at your places, you'll hear it from me first, and I'll tell you which of my colleagues come knocking under a fake name.

When I tell you to go quiet, you go quiet. This doesn't make us friends.

R.C.`,
    },
  },

  // ------------------------------------------------------------------- Nina
  {
    id: 'nina-bury',
    from: 'nina',
    title: 'Ask her to kill a story',
    desc: 'She talks her editor out of the vice coverage in {city}: any police crackdown the papers started there ends, and heat drops by 12. She’ll want something back.',
    minTrust: 20,
    owe: { email: 'nina-callin', afterHours: 30 },
    cooldownDays: 3,
    effects: [
      { kind: 'endMods', mod: 'police', city: 'here' },
      { kind: 'heat', amount: -12, city: 'here' },
    ],
    reply: {
      subject: 'Re: That story',
      body: `Fine. The vice piece about {city} just became a hundred words on page fourteen, and my editor thinks it was his idea.

Don't thank me. I'll tell you how you can thank me.

Nina`,
    },
  },
  {
    id: 'nina-puff',
    from: 'nina',
    title: 'Ask for a good write-up',
    desc: 'A glowing piece about your place in {city} in the Herald’s nightlife pages: reputation +6, and 25% more clients there for 3 days.',
    minTrust: 25,
    trust: 10,
    cooldownDays: 4,
    effects: [
      {
        kind: 'article',
        category: 'Nightlife',
        city: 'here',
        headline: 'The best-kept secret in {city}',
        deck: 'Discreet, elegant and booked solid: our nightlife desk visits the city’s most talked-about lounge.',
        body: 'Our critic arrived unannounced and left reluctantly. Velvet curtains, quiet staff and a guest list that would make a gossip columnist weep. Reservations are hard to get and worth the trouble.',
      },
      { kind: 'rep', amount: 6, city: 'here' },
      { kind: 'modifier', mod: 'demand', mult: 1.25, days: 3, label: '📰 The Herald’s write-up', city: 'here' },
    ],
    reply: {
      subject: 'Re: A favour',
      body: `Our nightlife critic is very impressionable, and I may have impressed her. It's in today's edition. I'm fast.

That was the last free one.

Nina`,
    },
  },

  // ------------------------------------------------------------------ Purdy
  {
    id: 'purdy-reopen',
    from: 'purdy',
    title: 'Get a closed venue reopened',
    desc: 'The council finds a paperwork error in the police closure order: your venues in Rustport that the police shut down open again today.',
    minTrust: 10,
    cash: 2000,
    memo: 'Donation · Purdy Campaign Fund',
    cooldownDays: 3,
    effects: [{ kind: 'reopen', city: 'rustport' }],
    reply: {
      subject: 'Re: Closure order',
      body: `A regrettable clerical error. The closure order was missing a signature, and the clerk responsible has been reminded how important signatures are.

Your doors are open. Your generous donation has been received.

D.P.`,
    },
  },
  {
    id: 'purdy-permit',
    from: 'purdy',
    title: 'Fast-track a lease',
    desc: 'Your next venue lease in Rustport costs half if you sign within 3 days. He’ll ask for a donation afterwards.',
    minTrust: 15,
    owe: { email: 'purdy-callin', afterHours: 36 },
    cooldownDays: 5,
    effects: [{ kind: 'perk', perk: 'permit', days: 3, city: 'rustport' }],
    reply: {
      subject: 'Re: Permits',
      body: `Consider your paperwork expedited. The zoning office will be delighted to approve whatever you sign this week, at a very reasonable rate.

I'll be in touch about the campaign.

D.P.`,
    },
  },

  // ----------------------------------------------------------------- Sorrel
  {
    // The principal (config/story.ts sorrel-principal): the money was never the point.
    id: 'sorrel-payoff',
    from: 'sorrel',
    title: 'Pay off Velma’s debt',
    desc: 'The whole principal, $40,000, paid today. The business is nobody’s security after that: he can’t take it from you.',
    when: { all: [PRINCIPAL_DUE, { not: { flag: 'velma-sold' } }] },
    cash: 40000,
    memo: 'Principal, paid in full · Sorrel & Sons',
    cooldownDays: 1,
    effects: [
      { kind: 'flag', flag: 'principal-paid' },
      { kind: 'trust', who: 'sorrel', amount: 30 },
      { kind: 'journal', text: 'You paid Sorrel the $40,000 Velma owed him. He took it, and he still wants the book.' },
    ],
    reply: {
      subject: 'Paid in full',
      body: `Received. I have drawn a line under Madame Rousseau's account, in ink. I did not expect it of you, and I am not often wrong about people.

You will be under the impression that this settles things between us. The debt was hers. The book is mine.

A. Sorrel`,
    },
  },
  {
    // You told him where she was (config/story.ts `sorrel-saltmarsh`): half of it went with her.
    id: 'sorrel-payoff-half',
    from: 'sorrel',
    title: 'Pay off what’s left of Velma’s debt',
    desc: 'The $20,000 still on her account, paid today. The business is nobody’s security after that: he can’t take it from you.',
    when: { all: [PRINCIPAL_DUE, { flag: 'velma-sold' }] },
    cash: 20000,
    memo: 'Principal, paid in full · Sorrel & Sons',
    cooldownDays: 1,
    effects: [
      { kind: 'flag', flag: 'principal-paid' },
      { kind: 'trust', who: 'sorrel', amount: 15 },
      { kind: 'journal', text: 'You paid Sorrel what was left of Velma’s debt. He still wants the book.' },
    ],
    reply: {
      subject: 'Paid in full',
      body: `Received. Madame Rousseau's account is closed, in every sense.

The book, however, is mine.

A. Sorrel`,
    },
  },
  {
    id: 'sorrel-loan',
    from: 'sorrel',
    title: 'Borrow $10,000',
    desc: '$10,000 in your account today. You pay back $12,500 within 5 days, and Sorrel doesn’t take late payments well.',
    when: SORREL_FREE,
    minTrust: 10,
    cooldownDays: 2,
    effects: [{ kind: 'cash', amount: 10000, memo: 'Loan · Sorrel & Sons' }],
    reply: {
      subject: 'Loan agreement',
      body: `As discussed, the funds are in your account. Repayment of {amount} is due by the end of Day {dueDay}, by wire to Sorrel & Sons.

I have every confidence in you. I find confidence is usually rewarded.

A. Sorrel
Sorrel & Sons`,
      payment: {
        payee: 'sorrel',
        amount: 12500,
        dueDays: 5,
        onPaid: [
          { kind: 'trust', who: 'sorrel', amount: 5 },
          { kind: 'journal', text: 'You paid back Sorrel’s loan on time.' },
        ],
        onMissed: [
          { kind: 'trust', who: 'sorrel', amount: -30 },
          { kind: 'vandalism', condition: 40, why: 'You missed a payment on Sorrel’s loan.' },
          { kind: 'heat', amount: 6 },
          { kind: 'journal', text: 'You missed a payment on Sorrel’s loan. Your windows paid for it.' },
        ],
      },
    },
  },
  {
    id: 'sorrel-muscle',
    from: 'sorrel',
    title: 'Borrow some muscle',
    desc: 'For 3 days his men watch your venues in Rustport and throw out violent clients before anyone gets hurt. Men in long coats draw attention: heat +4.',
    when: SORREL_FREE,
    minTrust: 20,
    cash: 1500,
    memo: 'Security services · Sorrel & Sons',
    cooldownDays: 4,
    effects: [
      { kind: 'perk', perk: 'guard', days: 3, city: 'rustport' },
      { kind: 'heat', amount: 4, city: 'rustport' },
    ],
    reply: {
      subject: 'Re: Security',
      body: `Two of my nephews will watch your doors for three days. They are polite, punctual and very large.

A. Sorrel`,
    },
  },
];

/**
 * Emails that come with favors: debts being called in (`owe`) and the tip-off's raid warning. Like
 * story emails (config/story.ts), but they can arrive more than once. Placeholders: {city},
 * {amount}, {dueDay}; the raid warning also has {venue}.
 */
export const FAVOR_MAILS: StoryMail[] = [
  {
    key: 'tipoff-raid',
    from: 'calloway',
    subject: 'Tomorrow night',
    labels: ['Favor'],
    body: `Vice is hitting {venue} tomorrow night at nine. Lay low in {city} before then (no new clients, no ads) and I can make it go away.

If you're still open for business when they arrive, there's nothing I can do.

R.C.`,
  },
  {
    key: 'nina-callin',
    from: 'nina',
    subject: 'Your turn',
    labels: ['Favor'],
    replyDays: 2,
    body: `Remember the story I killed for you? I'm working on something bigger: who in this city takes money to look the other way. I need someone on the inside. Off the record, no names in print.

Coffee tomorrow?

Nina`,
    replies: [
      {
        label: 'Talk to her',
        text: 'Tomorrow. Off the record — I mean it.',
        effects: [
          { kind: 'trust', who: 'nina', amount: 10 },
          { kind: 'heat', amount: 4 },
          { kind: 'journal', text: 'You talked to Nina, off the record. You’re even now.' },
        ],
      },
      {
        label: 'Not this time',
        text: 'I can’t, Nina. Not this one.',
        effects: [
          { kind: 'trust', who: 'nina', amount: -20 },
          { kind: 'journal', text: 'You turned Nina down when she called in her favour.' },
        ],
      },
    ],
  },
  {
    key: 'purdy-callin',
    from: 'purdy',
    subject: 'The campaign thanks you in advance',
    labels: ['Favor'],
    body: `Dear friend,

The campaign has reached a crucial stage. A contribution of {amount} by the end of Day {dueDay} would be remembered. So would its absence.

Warm regards,
Councilman Dale Purdy`,
    payment: {
      payee: 'purdy',
      amount: 3000,
      dueDays: 2,
      onPaid: [
        { kind: 'trust', who: 'purdy', amount: 10 },
        { kind: 'journal', text: 'You paid Purdy back for the fast-tracked lease.' },
      ],
      onMissed: [
        { kind: 'trust', who: 'purdy', amount: -25 },
        { kind: 'modifier', mod: 'police', mult: 1.3, days: 3, label: '🏛️ City Hall grudge' },
        { kind: 'journal', text: 'You never paid Purdy back. City Hall remembers.' },
      ],
    },
  },
];

/** Mail key of a favor's answer. */
export const favorMailKey = (id: string) => `favor:${id}`;

/**
 * Every email template that comes with favors: their answers (keyed by favorMailKey; a list body is
 * picked when it's sent) and FAVOR_MAILS. These can arrive more than once.
 */
export const FAVOR_TEMPLATES: StoryMail[] = [
  ...FAVORS.map(
    (f): StoryMail => ({
      key: favorMailKey(f.id),
      from: f.from,
      subject: f.reply.subject,
      body: typeof f.reply.body === 'string' ? f.reply.body : (f.reply.body[f.reply.body.length - 1]?.text ?? ''),
      labels: ['Favor'],
      payment: f.reply.payment,
    }),
  ),
  ...FAVOR_MAILS,
];

export const FAVOR_BY_ID = new Map(FAVORS.map((f) => [f.id, f]));
