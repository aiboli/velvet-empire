import type { Cond } from './plot';
import type { HomeBeat, HomeReply } from './home';
import type { Sender, StoryEffect, StoryMail } from './story';

/**
 * The family's money — why the business can't only pay for itself.
 *
 * You lost the job at {company} three months before Day 1, and she doesn't know. Every week you
 * move money from the docks into the joint account and call it a paycheck. Money sent home keeps
 * the family going, and it can also give you away: send too little and home falls apart; send
 * too much and she asks where it's coming from.
 *
 *  • THE WEEK — every Friday she asks for the household money (`paycheck`) in the joint account:
 *    groceries, daycare, her prescriptions. You answer in the chat, or send it from Liberty Crest
 *    (Pay & Transfer › Household › Joint checking). What's there when she stops waiting counts:
 *    short weeks hurt (twice in a row and your son comes home from daycare); much more than she
 *    asked makes her wonder.
 *  • EXTRAS — now and then something comes up: a refill, a pediatrician, a water heater, a
 *    specialist. She asks in the chat; paid in time it helps her, unpaid it costs her.
 *  • BILLS — the mortgage, the health insurance, the car loan and the power, each due on its own
 *    day of a 28-day month. Their statements arrive by Vmail (label “Bills”) and you pay them like
 *    any payment request. A missed payment brings notices with fees; ignore those too and the
 *    household loses something (the insurance lapses, the car is taken, the power goes off) until
 *    you pay to put it right. The mortgage has no way back: three missed letters and the bank
 *    takes the house — an ending (config/endings.ts “The House on Harbor Hill”).
 *  • HEALTH — she's often ill (never named). The story variable `health` (0–100, hidden) mends a
 *    little every day and suffers from what's missing at home. Below `flareBelow` the bad days
 *    come: a call from the hospital, then a hospital bill. It shows only in her texts (some small
 *    talk depends on it, HEALTH_CHATTER) and your thoughts.
 *
 * Her messages are beats (FAMILY_BEATS, same format as config/home.ts) that the family system
 * starts itself; they can happen more than once. Placeholders: {amount}, {half} (half of it),
 * {kid} (your son's name), {company}, {city}.
 * Conditions: { family: 'behind' | 'uninsured' | 'kidHome' | 'carGone' | 'powerOff' | 'foreclosed' }.
 *
 * ⚠ DRAFT CONTENT — names (your son, the bank, the hospital) and amounts are placeholders.
 */

/** Your son. His name is a name: never translated. */
export const KID = { name: 'Theo' };

/** The first bad day that ends at the hospital: she phones you (config/calls.ts). Later ones are the `flare` beat. */
export const FIRST_FLARE_CALL = 'wife-er';

export const FAMILY = {
  /** What she expects in the joint account every week. */
  paycheck: 1100,
  /** The first week she needs less: her mother paid for the groceries. */
  firstPaycheck: 550,
  /** Payday: Fridays at this hour (Day 1 is a Friday). */
  paydayHour: 10,
  /** The first payday comes the evening the game starts. */
  firstPayday: { day: 1, hour: 20 },
  /** Days she waits for the money before the week counts as short. */
  payDays: 3,
  /** This much below (or above) what she asked still counts as what she asked. */
  tolerance: 0.15,
  /** More than this beyond what she asked in a week, and she wonders where it came from. */
  overBy: 600,
  /** All game: this much beyond what she asked, and she asks straight out. */
  howAfford: 8000,
  /** Suspicion from a week with too much that she doesn't text about (every other week, and every week once she's asked straight out). */
  quietOver: 2,
  /** Short weeks in a row before your son comes home from daycare. */
  kidHomeAfter: 2,
  /** The bills run on a 28-day month; Day 1 is the first day of the first month. */
  monthDays: 28,
  /** Monthly statements arrive at this hour. */
  billHour: 9,
  health: {
    start: 62,
    max: 80,
    /** After the trial at Lumen General. */
    maxAfterTrial: 92,
    /** Mends this much every morning… */
    recover: 1.5,
    /** …minus what's missing at home (per day). */
    strain: { kidHome: 2, powerOff: 2, carGone: 1, uninsured: 2, suspicion: 1 },
    /** `suspicion` at or above this weighs on her too. */
    suspicionStrain: 50,
    /** A short week / a week with more than enough. */
    shortWeek: -3,
    overWeek: 3,
    /** Below this, a bad day can end at the hospital (checked each morning). */
    flareBelow: 45,
    flareChance: 0.5,
    flareEveryDays: 5,
    /** The hospital helps. */
    flareRelief: 6,
  },
  /** Something extra comes up some Wednesdays at noon. */
  extras: { weekday: 'Wed', hour: 12, chance: 0.6, payDays: 4 },
  /** The hospital bill after a bad day, insured / uninsured, and when it arrives. */
  hospital: { insured: 1800, uninsured: 6500, afterDays: 2, payDays: 10 },
  /** The joint account you share with her (a payee in the bank). */
  joint: { bank: 'Bayside Credit Union', acct: '••••0417' },
  /** What the weekly money is for (the bank's payment requests). */
  weekLabel: 'Household money for the week',
};

// ---------------------------------------------------------------------------
// Bills
// ---------------------------------------------------------------------------

export type BillId = 'mortgage' | 'insurance' | 'car' | 'power' | 'hospital';

export interface Bill {
  id: BillId;
  /** Who sends it and gets paid (FAMILY_SENDERS / BILLERS). */
  biller: string;
  amount: number;
  /** Monthly bills: due at the end of this day of the month. Omit for one-off bills. */
  dueDay?: number;
  /** The statement arrives this many days before it's due (one-off bills: days to pay). */
  leadDays: number;
  /** The statement email (FAMILY_MAIL). */
  statement: string;
  /** After a missed payment, one notice after another, each adding `fee` to what's owed. `say`: her beat when it's sent. */
  notices: { mail: string; fee: number; days: number; say?: string }[];
  /** The last notice was missed. */
  cut: {
    /** Her beat when it happens. */
    say?: string;
    /** Gone for good (no way back). */
    final?: boolean;
    /** An offer to put it right: sent at once, and again each month while it lasts (unless `final`). */
    restore?: { mail: string; fee: number; days: number; say?: string; final?: boolean; sayFinal?: string };
  };
}

export const BILLS: Bill[] = [
  {
    id: 'mortgage',
    biller: 'harborhill',
    amount: 2100,
    dueDay: 12,
    leadDays: 3,
    statement: 'bill-mortgage',
    notices: [
      { mail: 'notice-mortgage-1', fee: 95, days: 7 },
      { mail: 'notice-mortgage-2', fee: 0, days: 7, say: 'house-letter' },
    ],
    cut: { final: true },
  },
  {
    id: 'insurance',
    biller: 'nimbus',
    amount: 1150,
    dueDay: 18,
    leadDays: 3,
    statement: 'bill-insurance',
    notices: [{ mail: 'notice-insurance-1', fee: 0, days: 7 }],
    cut: { say: 'pharmacy', restore: { mail: 'restore-insurance', fee: 1150, days: 7, say: 'pharmacy-ok' } },
  },
  {
    id: 'car',
    biller: 'rustauto',
    amount: 450,
    dueDay: 23,
    leadDays: 3,
    statement: 'bill-car',
    notices: [
      { mail: 'notice-car-1', fee: 45, days: 7 },
      { mail: 'notice-car-2', fee: 0, days: 5 },
    ],
    cut: { say: 'car-gone', restore: { mail: 'restore-car', fee: 350, days: 10, say: 'car-back', final: true, sayFinal: 'car-sold' } },
  },
  {
    id: 'power',
    biller: 'rpl',
    amount: 350,
    dueDay: 27,
    leadDays: 3,
    statement: 'bill-power',
    notices: [
      { mail: 'notice-power-1', fee: 25, days: 7 },
      { mail: 'notice-power-2', fee: 0, days: 5 },
    ],
    cut: { say: 'power-out', restore: { mail: 'restore-power', fee: 120, days: 7, say: 'power-back' } },
  },
  {
    // After a bad day at the hospital (the amount depends on the insurance).
    id: 'hospital',
    biller: 'stbrigid',
    amount: 0,
    leadDays: FAMILY.hospital.payDays,
    statement: 'bill-hospital',
    notices: [{ mail: 'notice-hospital', fee: 0, days: 7 }],
    // Sent to collections: a debt collector calls the house.
    cut: { say: 'collections' },
  },
];

/** Who sends the bills (merged into SENDERS). */
export const FAMILY_SENDERS: Record<string, Sender> = {
  harborhill: { name: 'Harbor Hill Savings & Loan', address: 'loans@harborhill-sl.vos', hue: 200 },
  nimbus: { name: 'Nimbus Labs Benefits', address: 'benefits-continuation@nimbuslabs.vos', hue: 190 },
  rustauto: { name: 'Rustport Auto Credit', address: 'accounts@rustportauto.vos', hue: 15 },
  rpl: { name: 'Rustport Power & Light', address: 'billing@rpl.vos', hue: 48 },
  stbrigid: { name: 'St. Brigid’s Hospital', address: 'patient.billing@stbrigids.vos', hue: 160 },
};

/** Who you pay the bills to (merged into STORY_PAYEES; the bank lists them under Household). */
export const BILLERS: Record<string, { name: string; bank: string; acct: string }> = {
  harborhill: { name: 'Harbor Hill Savings & Loan', bank: 'Loan', acct: '••••3307' },
  nimbus: { name: 'Nimbus Labs Benefits', bank: 'Continuation plan', acct: '••••5512' },
  rustauto: { name: 'Rustport Auto Credit', bank: 'Auto loan', acct: '••••0886' },
  rpl: { name: 'Rustport Power & Light', bank: 'Account', acct: '••••7140' },
  stbrigid: { name: 'St. Brigid’s Hospital', bank: 'Patient account', acct: '••••2261' },
};

const BILLS_LABEL = ['Bills'];
const bill = (key: string, from: string, subject: string, body: string): StoryMail => ({
  key,
  from,
  subject,
  body,
  labels: BILLS_LABEL,
  // The amount and deadline are set when it's sent.
  payment: { payee: from, amount: 0, dueDays: 0 },
});

/**
 * The bills' emails. Placeholders: {amount} (to pay now), {dueDay}, {fee} (added by this notice),
 * {kid}, {city}.
 */
export const FAMILY_MAIL: StoryMail[] = [
  // ---- mortgage
  bill(
    'bill-mortgage',
    'harborhill',
    'Your mortgage statement is ready',
    `Property: 14 Gull Lane, Harbor Hill
Loan ending 3307

Monthly payment: {amount}
Due by the end of Day {dueDay}

Pay from any Liberty Crest account with the payment link below. Payments received after the due date are charged a late fee.

Harbor Hill Savings & Loan — at home on the hill since 1924.`,
  ),
  bill(
    'notice-mortgage-1',
    'harborhill',
    'Past due: your mortgage payment',
    `We haven't received this month's payment for 14 Gull Lane.

Amount now due: {amount} (including a late fee of {fee})
Please pay by the end of Day {dueDay} to bring your loan up to date.

If you're having trouble making payments, don't wait. Our homeowner support line is open every day: 1-800-555-0142.`,
  ),
  bill(
    'notice-mortgage-2',
    'harborhill',
    'NOTICE OF DEFAULT — 14 Gull Lane',
    `This notice has also been sent by post to the property address.

Your loan is in default. To cure the default, pay {amount} by the end of Day {dueDay}.

If the default is not cured by then, Harbor Hill Savings & Loan will begin foreclosure on 14 Gull Lane without further notice.`,
  ),
  // ---- health insurance: still from the job she thinks you have
  bill(
    'bill-insurance',
    'nimbus',
    'Your continuation coverage premium',
    `Dear former employee,

Your health coverage continues under the Nimbus Labs continuation plan, for you and your two covered dependents.

Monthly premium: {amount}
Due by the end of Day {dueDay}

Continuation coverage is billed to you directly, at the full cost of the plan. If the premium isn't received, coverage ends after a short grace period.

This notice is sent to your personal email address only.

Nimbus Labs People Team`,
  ),
  bill(
    'notice-insurance-1',
    'nimbus',
    'Grace period: your coverage is about to end',
    `We haven't received your continuation premium.

Your coverage is in its grace period. Pay {amount} by the end of Day {dueDay}, or coverage ends for you and your dependents. Pharmacies and doctors will be told that your coverage has ended.

Nimbus Labs People Team`,
  ),
  bill(
    'restore-insurance',
    'nimbus',
    'Your coverage has ended — reinstatement offer',
    `Your continuation coverage ended for non-payment.

You can still reinstate it: pay the past-due premium and a reinstatement charge — {amount} in all — by the end of Day {dueDay}, and coverage resumes as if it had never stopped.

Nimbus Labs People Team`,
  ),
  // ---- car
  bill(
    'bill-car',
    'rustauto',
    'Auto loan payment due',
    `Vehicle: 2016 Calder Wagon, silver
Monthly payment: {amount}
Due by the end of Day {dueDay}

Thank you for financing with Rustport Auto Credit. Drive safe out there — the docks road is murder in the fog.`,
  ),
  bill(
    'notice-car-1',
    'rustauto',
    'Your auto loan is past due',
    `We haven't received this month's payment for your 2016 Calder Wagon.

Amount now due: {amount} (including a late fee of {fee})
Please pay by the end of Day {dueDay}.`,
  ),
  bill(
    'notice-car-2',
    'rustauto',
    'Final notice before repossession',
    `Your account is seriously past due.

If we don't receive {amount} by the end of Day {dueDay}, the vehicle will be recovered from the address on file without further notice.`,
  ),
  bill(
    'restore-car',
    'rustauto',
    'Your vehicle has been recovered',
    `Your 2016 Calder Wagon was recovered from 14 Gull Lane this morning.

You can redeem it by paying {amount} (the past-due balance, plus recovery and storage) by the end of Day {dueDay}. After that, the vehicle will be sold at auction and the account closed.`,
  ),
  // ---- power
  bill(
    'bill-power',
    'rpl',
    'Your Rustport Power & Light bill',
    `Service address: 14 Gull Lane

Amount due: {amount}
Due by the end of Day {dueDay}

Your evening usage was 18% higher than similar homes. A night light in a toddler's room? We see you.`,
  ),
  bill(
    'notice-power-1',
    'rpl',
    'Past due notice',
    `Your account is past due.

Amount now due: {amount} (including a late fee of {fee})
Please pay by the end of Day {dueDay}.`,
  ),
  bill(
    'notice-power-2',
    'rpl',
    'Disconnection notice',
    `Your account is still past due.

Unless {amount} is paid by the end of Day {dueDay}, service to 14 Gull Lane will be disconnected. A copy of this notice will be left at the property.`,
  ),
  bill(
    'restore-power',
    'rpl',
    'Your service has been disconnected',
    `Service to 14 Gull Lane was disconnected for non-payment.

To reconnect, pay {amount} (the past-due balance and a reconnection fee) by the end of Day {dueDay}. Service comes back within the hour.`,
  ),
  // ---- the hospital
  bill(
    'bill-hospital',
    'stbrigid',
    'Statement for your recent emergency visit',
    `Patient: your spouse
Emergency department, Day {visitDay}

Balance due from you: {amount}
Due by the end of Day {dueDay}

We're glad we could help. If you have questions about this statement, our patient accounts team is here weekdays, 8 to 4.`,
  ),
  bill(
    'notice-hospital',
    'stbrigid',
    'Final notice before collections',
    `Your balance of {amount} is past due.

If it isn't paid by the end of Day {dueDay}, the account will be referred to an outside collection agency.`,
  ),
];

// ---------------------------------------------------------------------------
// Extras: things that come up
// ---------------------------------------------------------------------------

export interface Extra {
  id: string;
  /** What it's for, in a few words (the bank's payment requests). Placeholder: {kid}. */
  label: string;
  /** What it costs; medical costs are [insured, uninsured]. */
  cost: number | [number, number];
  /** Her health gains this if it's paid in time… */
  health: number;
  /** …and loses this if it isn't (default: the same). */
  missed?: number;
  /** Can only come up while this holds. */
  if?: Cond;
  /** Once per game. */
  once?: boolean;
  /** Days before it can come up again. */
  every?: number;
  /** Relative chance among the extras that can come up (default 1). */
  weight?: number;
}

/** Each starts her beat `extra-<id>`; if it isn't paid in time, `extra-<id>-missed` (when there is one). */
export const EXTRAS: Extra[] = [
  { id: 'refill', label: 'Her prescription refill', cost: [90, 640], health: 4, every: 14, weight: 2 },
  { id: 'pediatrician', label: '{kid}’s ear infection', cost: [60, 280], health: 2, every: 21 },
  { id: 'shoes', label: 'New shoes for {kid}', cost: 85, health: 1, every: 35 },
  { id: 'water-heater', label: 'A new water heater', cost: 1150, health: 3, once: true, if: { day: 10 } },
  { id: 'wedding-gift', label: 'Her sister’s wedding gift', cost: 300, health: 1, once: true, if: { day: 12 } },
  { id: 'specialist', label: 'Her specialist', cost: [220, 1900], health: 6, every: 21, if: { var: 'health', below: 60 }, weight: 2 },
  // A new treatment, a trial at Lumen General — the big one.
  { id: 'trial', label: 'The trial at Lumen General', cost: [12000, 26000], health: 15, missed: 2, once: true, if: { chapter: 'ch3' }, weight: 6 },
];

// ---------------------------------------------------------------------------
// Her messages
// ---------------------------------------------------------------------------

const sus = (amount: number): StoryEffect => ({ kind: 'var', name: 'suspicion', amount });
const health = (amount: number): StoryEffect => ({ kind: 'var', name: 'health', amount });
const SEND: StoryEffect = { kind: 'sendHome' };
const HALF: StoryEffect = { kind: 'sendHome', share: 0.5 };

/** Her weekly ask: send it, send half, or stall. */
const payday = (id: string, texts: string[], thanks: string[]): HomeBeat => ({
  id,
  texts,
  replies: [
    { label: 'Send {amount}', text: 'Sending it now ❤️', answer: thanks, effects: [SEND] },
    { label: 'Half ({half})', text: 'Half now, the rest by Monday?', answer: ['Ok. Monday. Little Anchors charges a late fee, remember 🙄'], effects: [HALF] },
    { label: 'Payroll’s late', text: 'Payroll’s late this week. Monday?', answer: ['Again? Ok. Monday.'], effects: [sus(2)] },
  ],
  noReply: { answer: ['I’ll check joint later.'] },
});

/** An extra: send it, or ask her to wait. */
const extra = (id: string, texts: string[], thanks: string[], wait: HomeReply): HomeBeat => ({
  id: `extra-${id}`,
  texts,
  replies: [{ label: 'Send {amount}', text: 'Sending it now.', answer: thanks, effects: [SEND] }, wait],
  noReply: { answer: ['Ok. Let me know.'] },
});

export const FAMILY_BEATS: HomeBeat[] = [
  // ---- the week
  {
    id: 'payday-first',
    texts: ['Payday! 🎉', 'Mom paid for groceries this week, so we only need {amount} in joint.', '{kid} has daycare Monday. Can you move it over?'],
    replies: [
      { label: 'Send {amount}', text: 'Sending it now ❤️', answer: ['My hero.', '{kid} says thank you. Well, he said “ba”. Close enough.'], effects: [SEND] },
      { label: 'Half ({half})', text: 'Half now, the rest by Monday?', answer: ['Ok. Don’t forget, Little Anchors charges a late fee 🙄'], effects: [HALF] },
      { label: 'Payroll’s late', text: 'Payroll’s late this week. Monday?', answer: ['Ugh. Ok. I’ll ask daycare to wait.'], effects: [sus(1)] },
    ],
    noReply: { answer: ['I’ll check joint later.'] },
  },
  payday('payday', ['Happy Friday 🥳', 'Can you move {amount} to joint? Daycare and groceries.'], ['Thank you ❤️']),
  payday('payday-2', ['Payday, babe. The usual {amount} when you get a sec?', '{kid} needs diapers. Like, today 😅'], ['You’re the best.', 'Diapers acquired. Crisis averted.']),
  payday('payday-3', ['Friday! 💸', 'Joint needs {amount} this week.', 'I’m in the pharmacy line again. Of course I am.'], ['Got it. Thank you ❤️']),
  payday(
    'payday-kid',
    ['Friday.', 'If {amount} lands in joint by Monday, {kid} can go back to Little Anchors.', 'He keeps asking for his teacher.'],
    ['Thank you. Really.', 'I’ll tell him on Monday. He’s going to run in there.'],
  ),
  // The money was already there when she went to ask.
  { id: 'paid-early', texts: ['Saw the money in joint already 🥹', 'Thank you, babe.'] },
  {
    id: 'short',
    texts: ['Hey. Joint came up short this week.', 'Only {amount} came in.', 'Is everything ok at {company}?'],
    replies: [
      { label: 'Payroll mix-up', text: 'Payroll mix-up. I’m sorting it.', answer: ['Ok. I put the groceries on the credit card.'], effects: [sus(1)] },
      { label: 'Money’s tight', text: 'Money’s a bit tight right now. Sorry.', answer: ['Tight? You got a raise in the spring.', 'Talk to me if something’s wrong, ok?'], effects: [sus(3)] },
    ],
    noReply: { answer: ['I’ll figure it out. Like always.'], effects: [sus(2)] },
  },
  {
    id: 'kid-home',
    texts: ['I took {kid} out of Little Anchors.', 'We can’t cover daycare right now.', 'He’s home with me. I’ll manage. I always do.'],
    replies: [
      { label: 'I’ll fix this', text: 'I’ll fix this. I promise.', answer: ['Please do.', 'I can’t keep up with him and my appointments.'] },
      { label: 'Just for a while', text: 'It’s just for a little while.', answer: ['A little while.', 'Do you know how long a day is with a two-year-old when you can barely stand?'], effects: [sus(2)] },
    ],
    noReply: { effects: [sus(2)] },
  },
  { id: 'kid-back', texts: ['{kid} is back at Little Anchors 🎒', 'He hugged his teacher and didn’t look back once. Traitor ❤️'] },
  {
    id: 'over',
    texts: ['Babe?? Joint has way more than usual.', 'Did {company} give you a raise and not tell me? 😳'],
    replies: [
      { label: 'Quarterly bonus', text: 'Quarterly bonus! Treat yourself ❤️', answer: ['I’m booking the specialist I keep putting off 🥹'], effects: [sus(2)] },
      { label: 'Side project', text: 'A freelance side project. Nights.', answer: ['So that’s where you go at night.', 'Ok. Just don’t burn out on me.'], effects: [sus(4)] },
    ],
    noReply: { effects: [sus(3)] },
  },
  {
    id: 'over-again',
    texts: ['Extra money in joint. Again.', '{company} has never paid like this. What’s going on?'],
    replies: [
      { label: 'I got promoted', text: 'I got promoted. I didn’t want to jinx it.', answer: ['Promoted. And you didn’t tell me.', 'Ok.'], effects: [sus(5)] },
      { label: 'Just enjoy it', text: 'Can we just enjoy it?', answer: ['That’s exactly what people say when I should ask.'], effects: [sus(8)] },
    ],
    noReply: { effects: [sus(5)] },
  },
  {
    id: 'how-afford',
    texts: ['I looked at the account. All of it, back to spring.', 'This isn’t a salary.', 'Where is this money coming from?'],
    replies: [
      { label: 'Trust me', text: 'Trust me. Please.', answer: ['I want to.', 'That’s the problem.'], effects: [sus(10)] },
      { label: 'Got lucky', text: 'I got lucky with some investments.', answer: ['You think a stock is a kind of soup.'], effects: [sus(12)] },
    ],
    noReply: { answer: ['Ok. Don’t answer. That’s an answer too.'], effects: [sus(12)] },
  },
  // ---- the bills
  {
    id: 'house-letter',
    texts: ['There’s a letter from Harbor Hill Savings & Loan.', '“Notice of default”??', 'What is this?'],
    replies: [
      { label: 'A bank error', text: 'A bank error. I’m on it.', answer: ['Then fix it. Today. Please.'], effects: [sus(6)] },
      { label: 'I missed one', text: 'I missed a payment. I’ll pay it today, I promise.', answer: ['You missed it?', 'Ok. Today.'], effects: [sus(3)] },
    ],
    noReply: { answer: ['I’m calling the bank myself tomorrow.'], effects: [sus(8)] },
  },
  {
    id: 'pharmacy',
    texts: ['The pharmacy wouldn’t fill my prescription.', 'They said our insurance was cancelled. CANCELLED.', 'Why would {company} cancel your insurance??'],
    replies: [
      { label: 'An HR mistake', text: 'Must be an HR mistake. I’ll call them.', answer: ['Call them today.', 'I need those pills.'], effects: [sus(8), health(-2)] },
      { label: 'New plan', text: 'I switched us to a new plan. The paperwork’s slow.', answer: ['Without telling me?', 'Ok. Just… make it work.'], effects: [sus(6), health(-2)] },
    ],
    noReply: { answer: ['I’ll go without for now.', 'Don’t worry about it.'], effects: [sus(10), health(-4)] },
  },
  { id: 'pharmacy-ok', texts: ['The pharmacy filled my prescription 🙏', 'Whatever you said to HR, thank you.'] },
  {
    id: 'car-gone',
    texts: ['Where is the car??', 'It was in the driveway this morning. Now it isn’t.', 'Did someone STEAL our car?'],
    replies: [
      { label: 'It’s in the shop', text: 'It’s in the shop. Brakes. I forgot to say.', answer: ['A tow truck. At six in the morning. For brakes.'], effects: [sus(6)] },
      { label: 'They took it', text: 'They took it. I fell behind on the loan.', answer: ['Behind? How??', 'I have to take {kid} to the doctor on two buses now.'], effects: [sus(4)] },
    ],
    noReply: { answer: ['I called the police. They said it was repossessed.', 'Call me.'], effects: [sus(10)] },
  },
  { id: 'car-back', texts: ['The car’s back 🚗', 'Don’t ever let that happen again. I mean it.'] },
  { id: 'car-sold', texts: ['A letter from Rustport Auto Credit. They sold the car.', 'At auction.', 'We don’t have a car anymore.'], onArrive: [sus(4)] },
  {
    id: 'power-out',
    texts: ['The power is off.', 'The whole house. {kid} is scared of the dark.', 'There’s a notice on the door from Rustport Power & Light.'],
    replies: [
      { label: 'Paying it now', text: 'I’m paying it right now. I’m so sorry.', answer: ['Sorry doesn’t charge my phone. Hurry.'], effects: [sus(4)] },
      { label: 'Their mistake', text: 'Must be their mistake. I paid it.', answer: ['Then why is there a notice on the door?'], effects: [sus(7)] },
    ],
    noReply: { answer: ['We’re going to Mom’s tonight.'], effects: [sus(6)] },
  },
  { id: 'power-back', texts: ['Lights are back 💡', '{kid} cheered. So did I.'] },
  {
    id: 'collections',
    texts: ['A debt collector called the house.', 'About a hospital bill. MY hospital bill.', 'You said you paid it.'],
    replies: [
      { label: 'I’ll handle it', text: 'I’ll handle it.', answer: ['You said that last time.'], effects: [sus(5)] },
      { label: 'It’s a scam', text: 'It’s a scam. Hang up on them.', answer: ['They knew my birthday.'], effects: [sus(8)] },
    ],
    noReply: { effects: [sus(6)] },
  },
  // ---- bad days (the first one is a phone call: config/calls.ts wife-er)
  {
    id: 'flare',
    texts: ['Bad day. Really bad day.', 'I’m at St. Brigid’s. They’re keeping me a few hours.', '{kid} is with Mom.'],
    replies: [
      { label: 'On my way', text: 'On my way. Hold on.', answer: ['No, stay. They said it’s under control.', 'Just call me later ❤️'], effects: [sus(-2)] },
      { label: 'Can’t get away', text: 'I can’t get away right now. I’m so sorry.', answer: ['Ok.'], effects: [sus(2)] },
    ],
    noReply: { answer: ['Never mind. I’m ok. I think.'], effects: [sus(3)] },
  },
  // ---- extras
  extra(
    'refill',
    ['My refill is ready at the pharmacy.', 'It’s {amount} this month. Can you send it to joint?'],
    ['Thank you. I hate asking.'],
    { label: 'Next week?', text: 'Can it wait a few days?', answer: ['I have four pills left. So… a few days.'] },
  ),
  extra(
    'pediatrician',
    ['{kid} has an ear infection 😢', 'The pediatrician wants him on antibiotics. {amount} with the visit.'],
    ['Thank you. He’s asleep on me now. Tiny furnace.'],
    { label: 'Tight this week', text: 'It’s tight this week. Can it wait?', answer: ['It’s an ear infection. It can’t really wait.'], effects: [sus(1)] },
  ),
  extra(
    'shoes',
    ['{kid}’s toes are touching the end of his shoes.', 'New ones are {amount}. He wants the ones with lights 🙄'],
    ['The lights ones. Obviously. He’s thrilled.'],
    { label: 'Next week', text: 'Next week, ok?', answer: ['Ok. He can curl his toes till then.'] },
  ),
  extra(
    'water-heater',
    ['The water heater died. Cold shower. Very cold shower 🥶', 'The plumber says {amount} for a new one.'],
    ['Hot water! I could cry.'],
    { label: 'Give me a week', text: 'Give me a week.', answer: ['A week of cold showers. Great.'] },
  ),
  extra(
    'wedding-gift',
    ['My sister’s wedding is next weekend 💍', 'We said {amount} for the gift. Can you move it to joint?'],
    ['Thank you. She’s going to cry. She cries at everything.'],
    { label: 'Can we do less?', text: 'Can we do a bit less?', answer: ['It’s my sister.', 'Fine. I’ll figure it out.'], effects: [sus(1)] },
  ),
  extra(
    'specialist',
    ['The specialist can see me next week.', 'It’s {amount}.', 'I know. I can wait if we need to.'],
    ['Thank you. I’m scared. But thank you.'],
    { label: 'Can it wait?', text: 'Can it wait a little?', answer: ['It can.', 'I can.'] },
  ),
  extra(
    'trial',
    ['Dr. Abara called. There’s a new treatment — a trial at Lumen General.', 'It could mean fewer bad days. Maybe a lot fewer.', 'It’s {amount}. I know that’s impossible. I just wanted you to know.'],
    ['You… what?', 'Where did you find that kind of money?', 'No. Don’t tell me. Not today. Thank you ❤️'],
    { label: 'I’ll find a way', text: 'I’ll find a way. I promise.', answer: ['You always say that.', 'I love you for it.'] },
  ),
  { id: 'extra-refill-missed', texts: ['I skipped the refill this month.', 'It’s fine. I’ll stretch the last ones.'], onArrive: [sus(1)] },
  { id: 'extra-pediatrician-missed', texts: ['Mom paid for {kid}’s antibiotics.', 'She asked if we’re ok. I said yes.'], onArrive: [sus(2)] },
  { id: 'extra-specialist-missed', texts: ['I cancelled the specialist.', 'Maybe next month.'] },
  { id: 'extra-trial-missed', texts: ['The trial at Lumen is full now.', 'It’s ok. It was a long shot anyway.'] },
];

/** Small talk that depends on how she's doing, mixed in with CHATTER (config/home.ts). */
export const HEALTH_CHATTER: { if: Cond; texts: string[] }[] = [
  { if: { var: 'health', below: 45 }, texts: ['Couldn’t get out of bed till noon.', '{kid} watched cartoons lying on my chest. Best nurse ever.'] },
  { if: { var: 'health', below: 45 }, texts: ['Bad night. I’m ok. Don’t worry.'] },
  { if: { var: 'health', below: 45 }, texts: ['I dropped a whole jar of pasta sauce. My hands just… let go.', 'Floor’s clean now. Ish.'] },
  { if: { var: 'health', below: 55 }, texts: ['Napped while {kid} napped. Two adults in this house, apparently.'] },
  { if: { var: 'health', atLeast: 70 }, texts: ['Good day today 🌤️', 'Took {kid} to the park AND did laundry. Who am I.'] },
  { if: { var: 'health', atLeast: 70 }, texts: ['Walked all the way down to the harbour with {kid}. He waved at every crane.'] },
  { if: { family: 'kidHome' }, texts: ['{kid} painted the hallway. With yogurt.', 'I need a nap. Or a vacation. Or a nap.'] },
  { if: { family: 'carGone' }, texts: ['Two buses to the pharmacy and two back.', '{kid} thinks the bus is a ride. At least someone’s having fun.'] },
];
