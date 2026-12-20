import { BALANCE } from '../../config/game';
import { NEWS } from '../../config/news';
import { MAIL } from '../../config/story';
import { PLATFORMS } from '../../config/platforms';
import { SCREENING } from '../../config/screening';
import { DRIVING, STAFF_ROLES } from '../../config/staff';
import { WIFE } from '../../config/home';
import { RUBY } from '../../config/ruby';
import { FAMILY } from '../../config/family';
import { VENUE_TYPES } from '../../config/venues';
import { fmtMoney, pct } from '../../util/format';
import { msg, type Params } from '../../i18n';
import type { AppId } from '../state';

/**
 * Help for every app: what each part of the screen does and the game rules behind it.
 * Numbers come from src/config, so the text stays right when the rules are tuned.
 *
 * `sel` is a CSS selector for the elements a topic explains, inside that app's window. It powers
 * "What's this?" (click something to read about it) and "Show me" (highlight it). Topics without
 * a selector are general explanations.
 */

export interface HelpTopic {
  id: string;
  title: string;
  /** Trusted HTML written here (<b>, <i> and lists). */
  text: string;
  sel?: string;
  /** Where to find the element when it isn't on screen ("Open a conversation…"). */
  where?: string;
}

export interface HelpSection {
  title: string;
  topics: HelpTopic[];
}

export interface AppHelp {
  intro: string;
  sections: HelpSection[];
  /** Apps worth opening next. */
  related?: AppId[];
}

const B = BALANCE;
const hrs = (m: number) => m / 60;
const lawyerDays = (d: number) => Math.max(1, d - B.lawyerDaysOff);
const NP = PLATFORMS.nightpages;
const FL = PLATFORMS.flirtr;
const VR = PLATFORMS.velvet;
const V = SCREENING.verify;
const D = SCREENING.deposit;
const recBest = SCREENING.hintAccuracyBase + 100 * SCREENING.hintAccuracyPerSkill;
const spot50 = SCREENING.spotBase + 50 * SCREENING.spotPerSkill;
const handle50 = SCREENING.handleBase + 50 * SCREENING.handlePerSkill;
const VT = VENUE_TYPES;

/**
 * The numbers and names help text refers to, read from config. Help text uses {placeholders}
 * instead of baking numbers in, so tuning a rule never changes the English source (and never
 * invalidates a translation). Pass these whenever help text is shown: t(topic.text, HELP_PARAMS).
 */
export const HELP_PARAMS: Params = {
  waitMin: hrs(B.inquiryLifetime[0]),
  waitMax: hrs(B.inquiryLifetime[1]),
  maxOpen: B.maxOpenInquiriesPerCity,
  readBase: pct(SCREENING.hintAccuracyBase),
  readPerSkill: `${(SCREENING.hintAccuracyPerSkill * 100).toFixed(1)}%`,
  readBest: pct(recBest),
  verifyMinutes: B.verifyMinutes,
  copPass: pct(V.cop.pass),
  realWithdraw: pct(V.real.withdraw),
  depositShare: pct(B.depositShare),
  depositMinutes: B.depositMinutes,
  trollVanish: pct(D.troll.withdraw),
  copPay: pct(D.cop.pay),
  dangerPay: pct(D.danger.pay),
  graceMinutes: B.replyGraceMinutes,
  closeDays: B.bustCloseDays,
  detainDays: B.bustDetainDays,
  bustHeat: B.bustHeat,
  bustRep: B.bustRep,
  exhausted: B.exhaustedEnergy,
  decisionDays: MAIL.decisionDays,
  storiesPerDay: Math.round(NEWS.perHour * 15 * 10) / 10,
  celebDays: NEWS.celebDays,
  celebRep: NEWS.celebHireRep,
  celebHeat: NEWS.celebHireHeat,
  celebDemand: pct(NEWS.celebHireDemand - 1),
  celebDemandDays: NEWS.celebHireDays,
  closeDaysLawyer: lawyerDays(B.bustCloseDays),
  wear: B.conditionLossPerBooking,
  maxDecor: B.maxDecor,
  decorCosts: B.decorCostFactors.map((f) => pct(f)).join(' / '),
  cleanCost: fmtMoney(B.cleanCostPerRoom),
  apartment: msg(VT.apartment.name),
  aptRooms: VT.apartment.rooms,
  aptSlots: VT.apartment.companionSlots,
  parlor: msg(VT.parlor.name),
  parlorRooms: VT.parlor.rooms,
  parlorWalkIns: VT.parlor.walkInsPerDay,
  parlorSlots: VT.parlor.companionSlots,
  lounge: msg(VT.lounge.name),
  loungeRooms: VT.lounge.rooms,
  loungeWalkIns: VT.lounge.walkInsPerDay,
  loungeSlots: VT.lounge.companionSlots,
  villa: msg(VT.villa.name),
  villaRooms: VT.villa.rooms,
  villaSlots: VT.villa.companionSlots,
  quitMorale: B.quitMorale,
  energyCost: B.energyCostPerHour,
  energyRegen: B.energyRegenPerHour,
  cutStep: pct(B.cutStep),
  minCut: pct(B.minCut),
  maxCut: pct(B.maxCut),
  bonusCost: fmtMoney(B.bonusCost),
  bonusMorale: B.bonusMorale,
  receptionist: msg(STAFF_ROLES.receptionist.name),
  security: msg(STAFF_ROLES.security.name),
  cleaner: msg(STAFF_ROLES.cleaner.name),
  spot50: pct(spot50),
  spotCap: pct(SCREENING.spotCap),
  handle50: pct(handle50),
  lawyerCost: fmtMoney(B.lawyerPerDay),
  lawyerDaysOff: B.lawyerDaysOff,
  autoMinutes: B.autoScreenMinutes,
  layLowCool: B.layLowHeatDecayPerDay,
  normalCool: B.heatDecayPerDay,
  raidHeat: B.raidHeatThreshold,
  poolDays: B.poolRefreshDays,
  poolCost: fmtMoney(B.poolRefreshCost),
  np: NP.name,
  npPerDay: NP.perDay,
  npSpam: pct(NP.trollRate),
  npCops: NP.copFactor,
  npHeat: NP.heatPerDay,
  fl: FL.name,
  flRep: FL.minRep,
  flSpam: pct(FL.trollRate),
  flHeat: FL.heatPerDay,
  vr: VR.name,
  vrRep: VR.minRep,
  vrSpam: pct(VR.trollRate),
  vrHeat: VR.heatPerDay,
  bankruptcyDays: B.bankruptcyDays,
  driver: msg(STAFF_ROLES.driver.name),
  maxDrivers: DRIVING.maxPerCity,
  fuel: fmtMoney(DRIVING.fuelCost),
  taxiMult: DRIVING.taxiMult,
  driveMin: DRIVING.minMinutes,
  driveMax: DRIVING.maxMinutes,
  latePenalty: DRIVING.latePenalty,
  late50: pct(Math.min(DRIVING.lateMax, Math.max(DRIVING.lateMin, DRIVING.lateBase - 50 * DRIVING.latePerSkill))),
  taxiLate: pct(DRIVING.taxiLate),
  rubyFrom: String(RUBY.awakeFrom).padStart(2, '0'),
  rubyTo: String(RUBY.awakeTo).padStart(2, '0'),
  wifeFrom: String(WIFE.awakeFrom).padStart(2, '0'),
  wifeTo: WIFE.awakeTo,
  wifeReply: WIFE.replyHours,
  paycheck: fmtMoney(FAMILY.paycheck),
  coverCompany: WIFE.company,
};

export const HELP: Record<AppId, AppHelp> = {
  // ===================================================================== Phone
  phone: {
    intro: `Clients text you here. Every conversation is a booking request — and a judgment call: most clients are genuine, but some are time-wasters, some turn aggressive, and some are undercover police. <b>Time stands still while a conversation is open.</b>`,
    related: ['adpilot', 'people', 'calendar'],
    sections: [
      {
        title: 'Calls',
        topics: [
          {
            id: 'calls',
            title: 'Phone calls',
            text: `Now and then someone in your story calls. <b>Answer</b> (or Enter) to hear them out — their lines play as subtitles under their name — then pick what to say before the timer runs out: click an option or press <b>1</b>–<b>3</b>. Saying nothing is an answer too. Some calls you can <b>decline</b> (or Esc); a call that rings out counts as missed. Time stands still while a call is on.`,
          },
        ],
      },
      {
        title: 'Your inbox',
        topics: [
          {
            id: 'row',
            title: 'A conversation',
            sel: '.ml-row',
            where: 'Your inbox, when clients have written.',
            text: `One client, one request. A blue dot and bold name mean unread. The first line previews their latest message; the grey line shows when they want to come, for how long and what they offer in total. Tap it to read and answer.`,
          },
          {
            id: 'timer',
            title: 'Reply timer',
            sel: '.ml-exp, .th-exp',
            text: `How long until the client gives up. Clients wait {waitMin}–{waitMax} game hours, but never past 10 minutes before the time they asked for. Orange means under 45 minutes, red under 20. When it runs out they move on, and it counts as a missed message in your daily report. The timer freezes (⏸) while you read their conversation.`,
          },
          {
            id: 'platform',
            title: 'Where they found you',
            sel: '.ml-plat, .th-req-f, .th-sys',
            text: `The platform the client came from. It matters: cheap classifieds bring more time-wasters and more undercover police, the members-only directory brings wealthy, vetted clients. Word of mouth grows with your reputation; walk-ins come from parlors and lounges. Change your mix in AdPilot.`,
          },
          {
            id: 'tags',
            title: 'ID and deposit tags',
            sel: '.ml-tag',
            text: `Results of checks you already ran: <b>ID ✓</b> passed, <b>ID ✗</b> failed, <b>Deposit ✓</b> paid, <b>No deposit</b> refused.`,
          },
          {
            id: 'wife',
            title: 'Wife',
            sel: '.pin.wife, .wf-thread, .wf-compose',
            where: 'Pinned first at the top of Messages, always.',
            text: `Your wife's chat is always pinned first. She texts while she's awake ({wifeFrom}:00–{wifeTo}:00) about home and her day — and she thinks you still work at {coverCompany}. When she asks you something, possible answers appear above the keyboard; tap one to send it. What you say, and whether you answer at all, shapes her side of the story: wait too long (usually {wifeReply} hours) and she notices. As with clients, the clock stops while you read her messages, unless she's typing.`,
          },
          {
            id: 'ruby',
            title: 'Ruby',
            sel: '.pin.ruby',
            where: 'Pinned next to your wife, once she has written.',
            text: `Ruby texts from a number of her own, under a cover name. She works nights, so expect her from {rubyFrom}:00 until {rubyTo}:00, never while she's with a client. Tap one of the answers above the keyboard to reply: how you treat her moves her trust in you. If she leaves, the chat stays but nobody writes back.`,
          },
          {
            id: 'wife-money',
            title: 'Money for home',
            sel: '.wf-compose',
            where: 'In her chat, on Fridays and whenever something comes up.',
            text: `Every Friday she asks for the week's household money ({paycheck}) in the joint account — daycare, groceries, her prescriptions — and now and then for something extra. Answer <b>Send</b> and it moves from the business account at once, or send it later from Liberty Crest (Pay & Transfer › Household › Joint checking). What's there when she stops waiting is what counts. Too little and home suffers — twice in a row and your son comes home from daycare. Much more than she asked, and she starts to wonder where it's coming from. She's often unwell: what's missing at home makes it worse, and you'll only hear about it from her.`,
          },
          {
            id: 'regulars',
            title: 'Regular clients (pinned)',
            sel: '.pin:not(.wife):not(.ruby)',
            where: 'Pinned at the top of the inbox when a regular writes.',
            text: `Clients who loved a visit can become regulars and are pinned at the top. Regulars are always who they say they are and your front desk is never wrong about them — book with confidence. A city keeps up to 25.`,
          },
          {
            id: 'filter',
            title: 'All Cities / this city',
            sel: '.ios-seg',
            where: 'Under the search box in the inbox.',
            text: `Show messages from every city you operate in, or only the city on screen.`,
          },
          {
            id: 'compose',
            title: 'Compose',
            sel: '.ios-ico',
            where: 'Top right of the inbox.',
            text: `You can't message first. Clients come to you through ads (AdPilot), word of mouth (reputation) and walk-ins.`,
          },
          {
            id: 'empty',
            title: 'No messages?',
            sel: '.ml-empty',
            text: `Inquiries only arrive in a city where an open venue has at least one companion, and not while you lay low. More come in the evening and on Fridays and Saturdays. Each city holds at most {maxOpen} open conversations.`,
          },
        ],
      },
      {
        title: 'Reading a conversation',
        topics: [
          {
            id: 'card',
            title: 'Profile card',
            sel: '.th-card',
            where: 'At the top of a conversation.',
            text: `What you can see about an unknown sender:<ul><li><b>Account age</b> — brand-new accounts are a classic sign of stings and time-wasters (under 14 days is highlighted).</li><li><b>Verified badge</b> — genuine clients have one far more often.</li><li><b>Provider references</b> — other businesses vouching for them. Undercover officers almost never have any.</li></ul>Walk-ins have no online profile at all, so you're judging by the message alone.`,
          },
          {
            id: 'back',
            title: 'Back',
            sel: '.ios-back',
            where: 'Top left of a conversation.',
            text: `Back to your inbox (Esc). The number is how many other unread conversations are waiting.`,
          },
          {
            id: 'junk',
            title: 'Report Junk',
            sel: '.th-junk',
            where: 'On the profile card of an unknown sender.',
            text: `Declines the inquiry straight away — the same as Decline.`,
          },
          {
            id: 'message',
            title: 'Their message',
            sel: '.bub.in:not(.typing):not(.att):not(.pay)',
            where: 'Inside a conversation.',
            text: `Read it carefully. Undercover officers push you to spell out prices and services, time-wasters are vague or absurd, aggressive clients are demanding and dismissive of rules. Genuine clients sound like normal, slightly awkward people.`,
          },
          {
            id: 'request',
            title: 'Booking request',
            sel: '.th-req',
            where: 'Inside a conversation, under the message.',
            text: `When they want to come, for how long and their total offer (overnight is 8 hours at a discount). Insultingly low or absurdly high offers usually mean a time-waster; stings tend to offer a little too much.`,
          },
          {
            id: 'frontdesk',
            title: 'Front desk read',
            sel: '.th-note',
            where: 'Inside a conversation, once you have a receptionist in that city.',
            text: `Your best receptionist in the city gives a gut call on every client: genuine, time-waster, aggressive or police. They're right {readBase} of the time plus {readPerSkill}% per skill point ({readBest} at the top) and always right about regulars. “Confident” means skill 70+, “Fairly sure” 40+, otherwise it's “just a hunch”.`,
          },
        ],
      },
      {
        title: 'Screening and deciding',
        topics: [
          {
            id: 'verify',
            title: 'ID check',
            sel: '[data-act="verify"]',
            where: 'At the bottom of a conversation.',
            text: `Ask for photo ID and a reference; the answer takes {verifyMinutes} minutes. Passing is a strong sign of a genuine client — undercover officers pass only {copPass} of the time and time-wasters never do (most of them just vanish). About {realWithdraw} of genuine clients find it intrusive and leave.`,
          },
          {
            id: 'deposit',
            title: 'Deposit',
            sel: '[data-act="deposit"]',
            where: 'At the bottom of a conversation.',
            text: `Ask for {depositShare} up front; the answer takes {depositMinutes} minutes. Time-wasters disappear {trollVanish} of the time, and if a client pays and then doesn't show, you keep the deposit. Paying isn't proof of honesty: {copPay} of officers and {dangerPay} of aggressive clients pay too.`,
          },
          {
            id: 'results',
            title: 'Check results',
            sel: '.th-res, .bub.in.att, .bub.in.pay',
            where: 'In the conversation, after a check comes back.',
            text: `Their answer to your check. A failed ID is a big red flag; a refused deposit is a yellow one. After answering, a client waits at least {graceMinutes} more minutes for your decision.`,
          },
          {
            id: 'outgoing',
            title: 'Your messages',
            sel: '.bub.out',
            where: 'In a conversation, after you ask for ID or a deposit.',
            text: `The checks you asked for. You don't type freely — the buttons at the bottom send these for you.`,
          },
          {
            id: 'typing',
            title: 'Waiting for their reply',
            sel: '.bub.typing, .th-dl',
            where: 'In the conversation while a check is under way.',
            text: `The client is answering your check. The clock keeps running while you wait (it only pauses while you're reading), so the answer can arrive.`,
          },
          {
            id: 'decline',
            title: 'Decline',
            sel: '.cmp.decline',
            where: 'At the bottom of a conversation.',
            text: `Turn the client away. There's no penalty — when in doubt, decline.`,
          },
          {
            id: 'accept',
            title: 'Accept & book',
            sel: '.cmp.accept',
            where: 'At the bottom of a conversation.',
            text: `Choose who sees the client. Accepting is final: what really happens is revealed when the booking starts.`,
          },
          {
            id: 'outcomes',
            title: 'What can happen at a booking',
            text: `<ul><li><b>Genuine client</b> — pays. The companion keeps their cut, the house keeps the rest. A happy client builds reputation and may become a regular; a delighted one tips the companion.</li><li><b>Time-waster</b> — never shows up. You keep any deposit; without one, the companion waited for nothing and they may post a fake bad review.</li><li><b>Aggressive client</b> — security may throw him out; otherwise the companion is hurt (out 2 days), reputation drops and heat rises.</li><li><b>Undercover police</b> — the venue is raided: a fine, the venue closed {closeDays} days, the companion detained {detainDays} days, heat +{bustHeat}, reputation −{bustRep}. A lawyer softens this; security may spot the sting team first.</li></ul>`,
          },
        ],
      },
      {
        title: 'Who sees them?',
        topics: [
          {
            id: 'assign',
            title: 'Pick a companion',
            sel: '.as-row:not(.off)',
            where: 'Tap “Accept & book” in a conversation.',
            text: `Each row shows the companion, their venue, energy ⚡ and morale ♥, and what the house keeps (+$) after their cut. “Suggested” is the best fit: skilled, rested and in a venue with enough class for this client.`,
          },
          {
            id: 'assign-warn',
            title: 'Warnings and greyed-out rows',
            sel: '.as-warn, .as-why, .as-row.off',
            where: 'Tap “Accept & book” in a conversation.',
            text: `Exhausted companions (energy under {exhausted}) disappoint clients. Wealthy clients expect a classy venue — a basic room makes them unhappy (renovating raises a venue's class). Greyed-out companions can't take this booking: busy, off, or their room is taken (or venue closed) and no driver can get them to a free room elsewhere in time. The grey line says which.`,
          },
          {
            id: 'assign-ride',
            title: 'Driven to another venue',
            sel: '.as-ride',
            where: 'Tap “Accept & book” when a companion’s own room is taken, with a {driver} on staff.',
            text: `If the companion's own room is taken at that time (or their venue is closed), a {driver} drives them to a free room at another venue in the city and the booking still happens. The row says who drives and how long the trip is. The companion is busy for the drive there and back, and fuel (from {fuel} a ride, more in pricier cities) comes out of the house's share. A wealthy client may also be driven to a classier venue than the companion's own.`,
          },
        ],
      },
      {
        title: 'The phone',
        topics: [
          {
            id: 'hide',
            title: 'Hide the phone',
            sel: '[data-wact="min"]',
            text: `Puts the phone away. Press <b>I</b> or click its taskbar icon to bring it back.`,
          },
          {
            id: 'banner',
            title: 'Notification banner',
            sel: '.ios-banner',
            where: 'Appears at the top of the phone when someone writes while you’re in a conversation.',
            text: `Someone new wrote while you were busy. Tap it to switch to their conversation.`,
          },
        ],
      },
    ],
  },

  // ===================================================================== Vmail
  mail: {
    intro: `The main story arrives by email. Some emails ask you to decide — you answer by choosing one of the suggested replies, and your choices change the story. Staff requests (like a raise) land here too.`,
    related: ['casebook', 'bank'],
    sections: [
      {
        title: 'Mailbox',
        topics: [
          {
            id: 'folders',
            title: 'Folders',
            sel: '.gm-f',
            text: `<b>Inbox</b> holds everything you haven't archived; <b>Awaiting reply</b> lists every email that still needs a decision; <b>Starred</b> and <b>Sent</b> (your replies) are what they sound like; <b>All mail</b> has the archived ones too. <b>Labels</b> filter by kind: Story, Staff, Bank, Hirewire. On a phone, the ☰ button opens them.`,
          },
          {
            id: 'tabs',
            title: 'Primary, Promotions, Updates',
            sel: '.gm-tab',
            where: 'Above the email list in the Inbox.',
            text: `<b>Primary</b> is the story and your staff — only Primary mail (and bank alerts) pops up a notification. <b>Updates</b> has bank alerts and Hirewire digests. <b>Promotions</b> is junk; ignore it freely.`,
          },
          {
            id: 'row',
            title: 'An email',
            sel: '.gm-row',
            text: `Bold means unread. Coloured chips are labels: Story and Side plot are the plot, Bills are the household's, Staff are requests from your people.`,
          },
          {
            id: 'flags',
            title: 'Reply needed / payment due',
            sel: '.gm-flag',
            where: 'On emails that need something from you.',
            text: `<b>Reply needed</b> — a decision is waiting. <b>$ due Day N</b> — someone wants money by that day; pay it from Liberty Crest Bank.`,
          },
          {
            id: 'star',
            title: 'Star',
            sel: '.gm-star',
            text: `Mark an email to find it later under Starred.`,
          },
          {
            id: 'archive',
            title: 'Archive',
            text: `Takes an email out of the Inbox without deleting it: it stays in <b>All mail</b>, and <b>Undo</b> brings it straight back. An archived email that needs an answer still counts under Awaiting reply, and its deadline still runs.`,
          },
          {
            id: 'search',
            title: 'Search',
            sel: '.gm-search, .gmm-pill',
            text: `Looks through every email's sender, subject and text, archived ones included. Press <b>Esc</b> or the ✕ to go back to the list.`,
          },
          {
            id: 'touch',
            title: 'Vmail on a phone',
            where: 'When you play on a touch screen.',
            text: `<ul><li><b>Swipe an email right</b> to archive it, <b>left</b> to mark it read or unread.</li><li><b>Hold an email</b>, or tap its round picture, to select several at once.</li><li><b>Swipe right inside an email</b> to go back to the list.</li><li><b>Swipe in from the left edge</b> to open the folders.</li><li>The <b>Reply</b> button opens the oldest email waiting for your answer.</li></ul>`,
          },
          {
            id: 'compose',
            title: 'Compose',
            sel: '.gm-compose',
            text: `Disabled on purpose: in this story you answer emails, you don't start them.`,
          },
        ],
      },
      {
        title: 'Reading and deciding',
        topics: [
          {
            id: 'choose',
            title: 'Choose your reply',
            sel: '.gm-smart',
            where: 'At the bottom of an email that asks you to decide.',
            text: `Each button is a decision with consequences — money, reputation, heat, story flags, and how much the people in your story trust you. Some replies only appear if someone trusts you enough. If the email has a deadline and you don't answer, the <b>last</b> option is chosen for you.`,
          },
          {
            id: 'chip',
            title: 'A reply button',
            sel: '.gm-chip',
            where: 'At the bottom of an email that asks you to decide.',
            text: `Click once to arm it (“Send …?”), click again to send. Replies are final.`,
          },
          {
            id: 'payment',
            title: 'Payment request',
            sel: '.gm-pay',
            where: 'Inside an email that asks for money.',
            text: `Someone wants money by a deadline. <b>Pay with Liberty Crest</b> opens the bank with the transfer filled in. Paying in full answers the email (its reply buttons go away); missing the deadline has consequences.`,
          },
          {
            id: 'answer',
            title: 'Your reply',
            sel: '.gm-msg.me, .gm-noreply',
            where: 'Under an email you already answered.',
            text: `What you answered — or a note that the deadline passed, or that your payment settled it.`,
          },
          {
            id: 'files',
            title: 'Attachments',
            sel: '.gm-files',
            text: `Files that came with the email. They're for flavour — there's nothing to open.`,
          },
        ],
      },
      {
        title: 'The story',
        topics: [
          {
            id: 'casebook',
            title: 'Where do I see my progress?',
            text: `Open <b>Casebook</b> for the current chapter and its objectives, the people in your story and how much they trust you, and every decision you've made.`,
          },
          {
            id: 'staff-requests',
            title: 'Staff requests',
            text: `When a companion asks for something (a bigger cut, for example), it arrives as a Staff email. Answer by replying; if you ignore it for {decisionDays} days, the last option (usually “Refuse”) is chosen for you.`,
          },
        ],
      },
    ],
  },

  // ================================================================== Casebook
  casebook: {
    intro: `Your story notebook. It follows the main story: the chapter you're in and what it asks of you, the people you've met and how much they trust you, and every decision you've made.`,
    related: ['mail'],
    sections: [
      {
        title: 'Pages',
        topics: [
          {
            id: 'nav',
            title: 'Story, People, Decisions, Chapters, Endings',
            sel: '.nb-nav',
            text: `<b>Story</b> — the current chapter, objectives and the story so far. <b>People</b> — characters and their trust in you. <b>Decisions</b> — every reply you sent. <b>Chapters</b> — the map of chapters. <b>Endings</b> — every ending, the ones you've reached and hints for the rest.`,
          },
          {
            id: 'props',
            title: 'Status, chapter, today',
            sel: '.nb-props',
            where: 'Story page.',
            text: `Whether the story is still running, which chapter you're in, and today's date.`,
          },
          {
            id: 'callout',
            title: 'Chapter summary',
            sel: '.nb-callout',
            where: 'Story page.',
            text: `What this chapter is about. At the Crossroads it offers your ways out; on your last day it says when it plays out; when the story ends, your ending is described here.`,
          },
        ],
      },
      {
        title: 'How the story ends',
        topics: [
          {
            id: 'crossroads',
            title: 'The Crossroads',
            where: 'When the last chapter is done.',
            text: `When the last chapter is done, the story stops at the <b>Crossroads</b> and shows every way out of this life you've earned: giving Velma's book to somebody, keeping it, burning it, selling up, telling your wife everything… Ways out you haven't earned stay closed. Choose one (it takes two clicks) and it plays out at dusk the next day, unless it names an hour of its own. How exactly it ends depends on how you played: selling up while your wife suspects nothing is not the same as selling up while she does. <b>Decide later</b> closes it; the Story page opens it again.`,
          },
          {
            id: 'fates',
            title: 'Endings that come for you',
            text: `Some endings don't wait for the Crossroads. Too many raids with the city at boiling point, a midnight meeting at the pier, a deal with the wrong detective — they can end the story in any chapter, even on your last day. Some of them end the game for good: then only a new game is left. You can also walk away at any time from Start › Power.`,
          },
          {
            id: 'endings',
            title: 'Endings gallery',
            sel: '.nb-chapters',
            where: 'Endings page.',
            text: `Every ending, grouped by the kind of life it closes: double life, empire, informant, legacy and noir fate. The ones you've reached on this computer stay here across saves, even after a new game; the rest show a hint. <b>Watch again</b> replays your ending.`,
          },
        ],
      },
      {
        title: 'Objectives',
        topics: [
          {
            id: 'todo',
            title: 'Objectives checklist',
            sel: '.nb-todo li',
            where: 'Story page.',
            text: `What the chapter asks of you. When every required objective is done or failed, the next chapter starts. <b>Optional</b> objectives never hold the story up, but they change how things play out. Ticked = done, red cross = failed. Completing one pops up a notification.`,
          },
          {
            id: 'progress',
            title: 'Progress bar',
            sel: '.nb-prog',
            where: 'Story page.',
            text: `How many required objectives of this chapter are resolved.`,
          },
          {
            id: 'journal',
            title: 'Story so far',
            sel: '.nb-journal',
            where: 'Story page.',
            text: `Every chapter, decision and objective in order — blue lines are decisions, green ones objectives.`,
          },
        ],
      },
      {
        title: 'People and choices',
        topics: [
          {
            id: 'trust',
            title: 'Trust',
            sel: '.nb-person, .nb-trust',
            where: 'People page.',
            text: `Trust runs from −100 (enemy) to +100 (ally): <b>Ally</b> 60+, <b>Friendly</b> 25+, <b>Neutral</b>, <b>Hostile</b> −25 or below, <b>Enemy</b> −60 or below. Your replies and payments change it, and some replies are only offered to people who trust you. Characters appear here once they've written to you.`,
          },
          {
            id: 'decisions',
            title: 'Decisions',
            sel: '.nb-timeline',
            where: 'Decisions page.',
            text: `Every choice you made by email, newest first — including the ones made for you when a deadline passed.`,
          },
          {
            id: 'chapters',
            title: 'Chapters and endings',
            sel: '.nb-chapters',
            where: 'Chapters page.',
            text: `Done, current and locked chapters, and the endings you can reach. Your choices decide which ending you get. After an ending, your business keeps running as a sandbox.`,
          },
        ],
      },
    ],
  },

  // ==================================================================== Herald
  news: {
    intro: `Local news, about {storiesPerDay} stories a day between 07:00 and 22:00. Many stories change the game for a few days — police operations, celebrities, conventions, storms. Read the box at the end of a story to see exactly how.`,
    related: ['hirewire', 'people'],
    sections: [
      {
        title: 'Reading the news',
        topics: [
          {
            id: 'stories',
            title: 'Stories',
            sel: '.nh-lead, .nh-card, .nh-row',
            where: 'The front page.',
            text: `Click a story to read it. Bold headlines are unread; the red badge on the taskbar counts them.`,
          },
          {
            id: 'flag',
            title: 'Good / Bad for business',
            sel: '.nh-flag',
            text: `This story changes the game. Green helps you, red hurts, amber is mixed. Untagged stories are just local colour.`,
          },
          {
            id: 'impact',
            title: 'What this means for your business',
            sel: '.nh-impact',
            where: 'At the end of an article.',
            text: `The exact effect: how much, where, from when and for how long. Active effects show as chips on the city panel (Widgets, bottom-left of the taskbar).`,
          },
          {
            id: 'breaking',
            title: 'Breaking banner',
            sel: '.nh-breaking',
            where: 'Under the menu for a few hours after an important story.',
            text: `A recent story that affects business. Click to read it.`,
          },
          {
            id: 'sections',
            title: 'Sections',
            sel: '.nh-nav > button:not(.nh-city)',
            text: `Filter by kind of story: police, celebrities, business, city life and more.`,
          },
          {
            id: 'city',
            title: 'My city only',
            sel: '.nh-city',
            text: `Show only stories from the city on screen. Stories about cities you don't operate in can't affect you.`,
          },
          {
            id: 'read-all',
            title: 'Mark all as read',
            sel: '.nh-util .nh-link',
            where: 'Top bar, when there are unread stories.',
            text: `Clears the unread count.`,
          },
        ],
      },
      {
        title: 'News that matters',
        topics: [
          {
            id: 'police',
            title: 'Police operations and politics',
            text: `Operations are announced <b>days ahead</b>: while one runs, far more of your clients are undercover officers. Plan to lay low (Quick settings or Synergy HCM) or screen extra carefully. Elections tighten policing; budget cuts and police scandals relax it. When a rival is shut down, their clients come to you — and so does a little more police attention.`,
          },
          {
            id: 'celebs',
            title: 'Celebrities',
            text: `A celebrity in town brings more clients for a while. Sometimes one is <b>looking for work</b>: they appear in Hirewire for {celebDays} days, and hiring them brings reputation +{celebRep}, heat +{celebHeat} and {celebDemand} more clients for {celebDemandDays} days.`,
          },
          {
            id: 'demand',
            title: 'Crowds, weather and prices',
            text: `Conventions, festivals, big games and going viral bring more clients; superyachts in port, bonus season and big games make them pay more. Storms, heatwaves, a rival’s price war or a rival’s celebrity guest mean fewer clients, and a market slump means lower prices.`,
          },
        ],
      },
    ],
  },

  // ================================================================== Calendar
  calendar: {
    intro: `Every booking, in a column per companion. A calendar day runs 08:00 → 08:00, so a whole night fits on one screen. Bookings are made by accepting clients on the phone.`,
    related: ['phone', 'people'],
    sections: [
      {
        title: 'Getting around',
        topics: [
          {
            id: 'today',
            title: 'Today and the arrows',
            sel: '.gc-btn, .gc-arrows',
            text: `Jump back to today, or step a day back or forward.`,
          },
          {
            id: 'views',
            title: 'Day / Schedule',
            sel: '.gc-views',
            text: `<b>Day</b> shows a column per companion; <b>Schedule</b> lists every booking from today on.`,
          },
          {
            id: 'mini',
            title: 'Mini calendar',
            sel: '.gc-mini',
            text: `Click a date to jump to it.`,
          },
          {
            id: 'cals',
            title: 'My calendars',
            sel: '.gc-cals',
            text: `One calendar per companion in this city. Untick someone to hide their column.`,
          },
          {
            id: 'create',
            title: 'Create',
            sel: '.gc-create',
            text: `Disabled on purpose: bookings come from accepting clients in Messages.`,
          },
        ],
      },
      {
        title: 'Reading the day',
        topics: [
          {
            id: 'column',
            title: 'A companion’s column',
            sel: '.gc-hc',
            where: 'Day view.',
            text: `The companion and the venue they work at. Their bookings run down the column.`,
          },
          {
            id: 'event',
            title: 'A booking',
            sel: '.gc-ev, .gs-it',
            where: 'Accept a client on the phone and it appears here.',
            text: `Click for details. Colours follow the status: <b>Booked</b>, <b>In session</b>, <b>Completed</b>, <b>No-show</b> (a time-waster), <b>Police sting</b>, <b>Incident</b> (an aggressive client), <b>Called off</b> (security spotted a sting team) and <b>Cancelled</b> (venue closed or companion unavailable).`,
          },
          {
            id: 'ooo',
            title: 'Shaded time',
            sel: '.gc-ooo',
            where: 'Day view, when someone is unavailable.',
            text: `Time a companion can't work: a day off, injured, detained by police, or their venue closed by police. Bookings can't be placed there.`,
          },
          {
            id: 'ride',
            title: 'Rides',
            sel: '.gc-ride, .gc-ev.ride',
            where: 'Day view, when a driver takes a companion to another venue.',
            text: `A booking with a yellow edge and a car icon happens at another venue: a driver takes the companion there and back. The striped blocks before and after it are the drive — the companion can't see anyone else then, but the room itself is free. Click the booking to see the driver, the route and whether they arrived late (a late arrival costs {latePenalty} satisfaction).`,
          },
          {
            id: 'now',
            title: 'Now line',
            sel: '.gc-now',
            where: 'Day view, today.',
            text: `The current time.`,
          },
          {
            id: 'midnight',
            title: 'Midnight line',
            sel: '.gc-midnight',
            where: 'Day view.',
            text: `Where one date turns into the next. Daily costs are charged here.`,
          },
          {
            id: 'detail',
            title: 'Booking details',
            sel: '.gc-detail',
            where: 'Click a booking.',
            text: `Status, the companion and their cut, the venue, the price (with any deposit and the house's share), where the client came from and how it went.`,
          },
        ],
      },
    ],
  },

  // =================================================================== Keyring
  properties: {
    intro: `Your venues. Each city has 5 lots: lease one, choose a floor plan, then staff it. Clients only write to you in a city where an open venue has at least one companion. You can also click a lot in the 3D city.`,
    related: ['hirewire', 'people'],
    sections: [
      {
        title: 'My properties',
        topics: [
          {
            id: 'tabs',
            title: 'My properties / Find a lease',
            sel: '.kr-tabs',
            text: `Your venues in this city, or the vacant lots you can lease.`,
          },
          {
            id: 'summary',
            title: 'Totals',
            sel: '.kr-sum',
            where: 'My properties, once you have a venue.',
            text: `How many venues you run here, their total rent per day, how many rooms are in use right now, and how many are closed by police.`,
          },
          {
            id: 'badge',
            title: 'Open / Closed by police',
            sel: '.kr-badge',
            where: 'On each venue’s photo.',
            text: `After a sting or a raid, a venue is closed for {closeDays} days ({closeDaysLawyer} with a lawyer) and bookings there are cancelled.`,
          },
          {
            id: 'rent',
            title: 'Rent',
            sel: '.kr-price',
            text: `Charged every midnight, whether or not the venue makes money.`,
          },
          {
            id: 'specs',
            title: 'Rooms, companions, staff',
            sel: '.kr-specs, .kr-occ',
            text: `<b>Rooms</b> is how many clients the venue can host at once. Each venue type also has a limit on how many companions and support staff can work there.`,
          },
          {
            id: 'clean',
            title: 'Cleanliness',
            sel: '.kr-metrics > div:first-child',
            text: `Drops {wear} points per booking. Grubby rooms make clients less happy, and surprise health inspectors fine venues under 45%. A cleaner on staff restores some every morning.`,
          },
          {
            id: 'interior',
            title: 'Interior',
            sel: '.kr-metrics > div:nth-child(2)',
            text: `Each level makes clients happier, and every two levels raise the venue's class by one — wealthy clients expect class. Better interiors also lift your companions' morale.`,
          },
          {
            id: 'renovate',
            title: 'Renovate',
            sel: '[data-act="decor"], .kr-maxed',
            text: `Upgrade the interior one level (up to {maxDecor}). It costs {decorCosts} of the venue's setup cost for levels 1 / 2 / 3.`,
          },
          {
            id: 'clean-btn',
            title: 'Clean',
            sel: '[data-act="clean"]',
            text: `A deep clean back to 100% right now, for {cleanCost} per room.`,
          },
          {
            id: 'map',
            title: 'Map',
            sel: '.kr-btn.ghost',
            text: `Fly the 3D city camera to this lot.`,
          },
          {
            id: 'end',
            title: 'End lease',
            sel: '[data-act="giveup"]',
            text: `Give the venue up (click twice to confirm). Only possible once nobody works there and no bookings remain. There's no refund of the setup cost.`,
          },
        ],
      },
      {
        title: 'Find a lease',
        topics: [
          {
            id: 'lot',
            title: 'A vacant lot',
            sel: '.kr-lot',
            where: 'Find a lease tab.',
            text: `An empty lot in this city. Each one offers every floor plan.`,
          },
          {
            id: 'plans',
            title: 'Floor plans',
            sel: '.kr-plan',
            where: 'Find a lease tab.',
            text: `<ul><li><b>{apartment}</b> — {aptRooms, plural, one {# room} other {# rooms}}, basic class, up to {aptSlots} companions.</li><li><b>{parlor}</b> — {parlorRooms, plural, one {# room} other {# rooms}}, mid-range class, about {parlorWalkIns} walk-ins a day, up to {parlorSlots} companions.</li><li><b>{lounge}</b> — {loungeRooms, plural, one {# room} other {# rooms}}, mid-range class, about {loungeWalkIns} walk-ins a day, up to {loungeSlots} companions.</li><li><b>{villa}</b> — {villaRooms, plural, one {# room} other {# rooms}}, luxury class, up to {villaSlots} companions.</li></ul>`,
          },
          {
            id: 'chips',
            title: 'Class, street profile, walk-ins',
            sel: '.kr-chips',
            where: 'Find a lease tab.',
            text: `<b>Class</b> — wealthy clients are only happy in a classy venue. <b>Street profile</b> — how noticeable the place is: busier venues add more heat per booking. <b>Walk-ins</b> — parlors and lounges get extra clients off the street (no online profile to check, though).`,
          },
          {
            id: 'sign',
            title: 'Sign lease',
            sel: '[data-act="lease"]',
            where: 'Find a lease tab.',
            text: `Pay the setup cost now; rent is charged every midnight from then on. Then hire companions in Hirewire.`,
          },
        ],
      },
      {
        title: 'The city map',
        topics: [
          {
            id: 'citymap',
            title: 'Streets and city map',
            sel: '.tb-map',
            text: `Scroll all the way out over the city (or press <b>M</b>, or the map button beside the city on the taskbar) and the streets give way to the <b>City plan</b>: the Nightly Herald’s map of the whole town. Scroll in past it, over the part of town you work in, and you’re back down on that street.`,
          },
          {
            id: 'districts',
            title: 'Districts',
            sel: '.cmap-svg',
            where: 'On the city map.',
            text: `Every city is a patchwork of districts, each with its own streets. Point at one for its card: what’s yours there, the lots for lease, and the people you know. The deeper colour is where you do business; the rest of town is just for looking.`,
          },
          {
            id: 'redpen',
            title: 'Marked in red',
            sel: '.cmap-live',
            where: 'On the city map.',
            text: `Your venues are printed in red with how busy they are. Police closures are stamped, a raid you’ve been warned about is circled, and money coming in is written beside the venue. Click a venue to open it here; click someone you know (their initials on a landmark) to open their profile.`,
          },
        ],
      },
    ],
  },

  // ============================================================== Synergy HCM
  people: {
    intro: `Your people, in very formal HR speak. Translations: <b>Engagement Index</b> = morale, <b>Operational Capacity</b> = energy, <b>Commission</b> = the companion's cut of each booking, <b>Offboarding</b> = letting someone go.`,
    related: ['hirewire', 'calendar'],
    sections: [
      {
        title: 'Workforce Directory',
        topics: [
          {
            id: 'kpis',
            title: 'Headcount and risk',
            sel: '.hcm-kpis',
            text: `Totals for this city. On the directory, <b>Attrition risk</b> counts companions whose morale is getting dangerously low; on Operations Staff, <b>Daily payroll</b> is what your staff cost every midnight.`,
          },
          {
            id: 'row',
            title: 'A companion',
            sel: 'tr[id^="hr-"]',
            where: 'Workforce Directory.',
            text: `Click a row to open their profile: stats, pay, time off and more.`,
          },
          {
            id: 'status',
            title: 'Status',
            sel: 'tr[id^="hr-"] .hcm-pill, .hcm-tags .hcm-pill',
            text: `Available, with a client, on a day off, injured or detained by police.`,
          },
          {
            id: 'morale',
            title: 'Engagement Index (morale)',
            sel: '[data-help="morale"]',
            text: `Recalculated every morning. It rises with a bigger cut, a nicer interior, security on site and a steady workload (1–4 bookings a night); it falls when they're exhausted, idle or overworked. Below {quitMorale} they may quit without notice, and below 30 clients notice their mood.`,
          },
          {
            id: 'energy',
            title: 'Operational Capacity (energy)',
            sel: '[data-help="energy"]',
            text: `Drops {energyCost} an hour with a client and recovers {energyRegen} an hour otherwise (twice as fast on a day off). Under {exhausted} they're exhausted, and clients are much less happy.`,
          },
        ],
      },
      {
        title: 'A companion’s profile',
        topics: [
          {
            id: 'charm',
            title: 'Client Rapport (charm) and Service Excellence (skill)',
            sel: '[data-help="charm"], [data-help="skill"]',
            where: 'Open a companion’s profile.',
            text: `Both make clients happier — which builds reputation, tips and regulars. Skill also grows a little with every booking.`,
          },
          {
            id: 'discretion',
            title: 'Confidentiality Compliance (discretion)',
            sel: '[data-help="discretion"]',
            where: 'Open a companion’s profile.',
            text: `Discreet companions draw less police attention: each of their bookings adds less heat.`,
          },
          {
            id: 'risk',
            title: 'Attrition risk',
            sel: '.hcm-risk',
            where: 'Open a companion’s profile.',
            text: `How likely they are to quit soon, based on morale.`,
          },
          {
            id: 'cut',
            title: 'Commission rate',
            sel: '.hcm-comp',
            where: 'Open a companion’s profile.',
            text: `Their share of each booking; the house keeps the rest. Raising it by {cutStep} lifts morale by 4, cutting it drops morale by 6. Range {minCut}–{maxCut}.`,
          },
          {
            id: 'bonus',
            title: 'Spot bonus',
            sel: '[data-act="bonus"]',
            where: 'Open a companion’s profile.',
            text: `{bonusCost} for morale +{bonusMorale}. A bank transfer to a companion works the same way.`,
          },
          {
            id: 'move',
            title: 'Assigned location',
            sel: '[data-change="move"]',
            where: 'Open a companion’s profile.',
            text: `Move them to another venue in this city. Not possible while they have bookings coming up.`,
          },
          {
            id: 'dayoff',
            title: 'Paid time off',
            sel: '[data-act="dayoff"]',
            where: 'Open a companion’s profile.',
            text: `24 hours off: morale +6 and energy recovers twice as fast. Not possible if they have a booking in the next 24 hours.`,
          },
          {
            id: 'fire',
            title: 'Offboarding',
            sel: '[data-act="fire"]',
            where: 'Open a companion’s profile.',
            text: `Let them go (click twice to confirm). Their bookings are cancelled and colleagues at the same venue lose a little morale.`,
          },
        ],
      },
      {
        title: 'Operations Staff',
        topics: [
          {
            id: 'staff-row',
            title: 'Support staff',
            sel: 'tr[id^="st-"]',
            where: 'Operations Staff page.',
            text: `Each works at one venue (drivers cover the whole city) and is paid a daily wage at midnight. Competency is their skill.`,
          },
          {
            id: 'driver',
            title: `{driver} (Mobility Logistics Coordinator)`,
            sel: 'tr.drv',
            where: 'Operations Staff page, after hiring a driver in Hirewire.',
            text: `Works for every venue in the city, not just one. When a companion's own room is taken or their venue is closed, a driver takes them to a free room at another venue so the booking still happens — automatically when you accept a client, and also when a police closure would otherwise cancel bookings. Up to {maxDrivers} per city. Better drivers are quicker ({driveMin}–{driveMax} min each way) and are late less often ({late50} at skill 50). A late arrival costs {latePenalty} satisfaction.`,
          },
          {
            id: 'dispatch',
            title: 'Fleet & dispatch',
            sel: '.hcm-dispatch, .hcm-fleet',
            where: 'Operations Staff page.',
            text: `Every ride in this city that hasn't finished: when it departs, who goes where, the driver and its status. Each ride costs fuel ({fuel}, scaled by the city's prices), charged when the booking starts. If a booking ends early (a no-show, or police closing the venue), the companion is driven straight back — or takes a taxi when the driver is already out on another drive. After a sting there's no ride back: the companion is detained. If you let a driver go, a drive they're on they finish; the rest pass to a free colleague, otherwise they become taxis — {taxiMult}× the cost and late {taxiLate} of the time.`,
          },
          {
            id: 'receptionist',
            title: `{receptionist} (Front Desk Coordinator)`,
            text: `Reads every inquiry in the city and gives you a gut call — the best receptionist in the city does the reading. Unlocks automated screening.`,
          },
          {
            id: 'security',
            title: `{security} (Asset Protection)`,
            text: `Protects their venue. Each guard may spot an undercover sting team before it goes down ({spot50} at skill 50; up to {spotCap} with several) and may throw out an aggressive client before anyone gets hurt ({handle50} at skill 50). Companions feel safer with security on site.`,
          },
          {
            id: 'cleaner',
            title: `{cleaner} (Environmental Services)`,
            text: `Restores 12 + skill ÷ 8 points of cleanliness at their venue every morning.`,
          },
          {
            id: 'coverage',
            title: 'Staffing coverage',
            sel: '.hcm-cov',
            where: 'Operations Staff page.',
            text: `Which roles each venue has (green) and which it's missing.`,
          },
          {
            id: 'terminate',
            title: 'Terminate',
            sel: '[data-act="fire-staff"]',
            where: 'Operations Staff page.',
            text: `Let a staff member go (click twice to confirm).`,
          },
        ],
      },
      {
        title: 'Compliance & Risk',
        topics: [
          {
            id: 'lawyer',
            title: 'Outside Counsel Retainer (lawyer)',
            sel: '[data-help="lawyer"]',
            where: 'Compliance & Risk page.',
            text: `{lawyerCost} a day. Halves police fines, and after a bust or raid your venue reopens and your people are released {lawyerDaysOff} days sooner.`,
          },
          {
            id: 'autoscreen',
            title: 'Automated Client Screening',
            sel: '[data-help="autoscreen"]',
            where: 'Compliance & Risk page.',
            text: `With a receptionist in this city, they handle new inquiries for you within {autoMinutes} minutes: clients they read as genuine are booked with the best available companion, the rest are declined. It's exactly as accurate as their read, so mistakes happen.`,
          },
          {
            id: 'laylow',
            title: 'Reduced Operations Mode (lay low)',
            sel: '[data-help="laylow"]',
            where: 'Compliance & Risk page (also in Quick settings).',
            text: `No new clients and ads paused in this city; heat falls {layLowCool} a day instead of {normalCool}. Bookings already made still happen. Rent and wages are still due.`,
          },
          {
            id: 'heat',
            title: 'Regulatory Exposure Index (heat)',
            sel: '[data-help="heat"]',
            where: 'Compliance & Risk page.',
            text: `How much attention the police pay you in each city. Bookings, ads and incidents raise it; it cools a little every night. More heat means more of your clients are undercover officers, and at {raidHeat}+ the police may raid a venue at 21:00 without warning.`,
          },
        ],
      },
    ],
  },

  // ================================================================== Hirewire
  hirewire: {
    intro: `Recruit companions and support staff. Each city has its own pool of candidates; it refreshes every {poolDays} days (Hirewire emails you), or right away with a job post.`,
    related: ['people', 'properties'],
    sections: [
      {
        title: 'Candidates',
        topics: [
          {
            id: 'tabs',
            title: 'Companions / Support staff',
            sel: '.hw-tabs-b',
            text: `Switch between companions (who see clients) and support staff (receptionists, security, cleaners, drivers).`,
          },
          {
            id: 'card',
            title: 'A candidate',
            sel: '.hw-cand',
            text: `Their skills, terms and a Hire button. Candidates come and go when the pool refreshes.`,
          },
          {
            id: 'skills',
            title: 'Charm, Skill, Discretion',
            sel: '.hw-skills',
            text: `<b>Charm</b> and <b>Skill</b> make clients happier (more reputation, tips and regulars). <b>Discretion</b> means less heat per booking. For staff, the number is their skill at the job. Endorsements in bold are 65+.`,
          },
          {
            id: 'terms',
            title: 'Commission, salary and signing fee',
            sel: '.hw-terms',
            text: `Companions ask for a <b>commission</b> — their share of every booking (better people ask for more). Staff ask for a <b>daily salary</b>, paid at midnight. Everyone has a one-off <b>signing fee</b> paid when you hire.`,
          },
          {
            id: 'venue',
            title: 'Work location',
            sel: '.hw-sel, .hw-full',
            text: `The venue they'll work at. Each venue type has a limit on companions and staff.`,
          },
          {
            id: 'hire',
            title: 'Hire',
            sel: '[data-act="hire"], [data-act="hire-staff"]',
            text: `Pay the signing fee and they start right away. New companions start with full energy and morale 60.`,
          },
          {
            id: 'celeb',
            title: 'Celebrity candidates',
            sel: '.hw-cand.celeb',
            where: 'Appears when the Herald reports a celebrity looking for work.',
            text: `Only on the market for {celebDays} days. Hiring one brings reputation +{celebRep}, heat +{celebHeat} and {celebDemand} more clients for {celebDemandDays} days.`,
          },
          {
            id: 'driver',
            title: 'Driver candidates',
            sel: '.hw-cand.drv',
            where: 'Support staff tab.',
            text: `Drivers don't pick a venue: they cover the whole city (“City-wide · all venues”). The card shows how long a typical drive takes and how often they're on time. A city's garage holds {maxDrivers} drivers. They matter most once you run two or more venues in a city.`,
          },
        ],
      },
      {
        title: 'Your page',
        topics: [
          {
            id: 'post',
            title: 'Post a job',
            sel: '.hw-post',
            text: `{poolCost} for a fresh set of candidates now instead of waiting for the next refresh. Celebrity candidates stay until their deadline.`,
          },
          {
            id: 'me',
            title: 'Your profile',
            sel: '.hw-me',
            text: `Your reputation and team size in this city. Reputation is the same number as in the system tray.`,
          },
          {
            id: 'news',
            title: 'Hirewire News',
            sel: '.hw-news',
            text: `The latest Herald headlines. Click one to read it.`,
          },
        ],
      },
    ],
  },

  // =================================================================== AdPilot
  adpilot: {
    intro: `Advertising brings clients. Each platform attracts a different crowd: cheap reach brings more time-wasters and more attention from the vice squad; premium directories bring fewer, wealthier and better-vetted clients. Campaigns are set per city — AdPilot shows the city on screen.`,
    related: ['phone', 'people'],
    sections: [
      {
        title: 'Campaigns',
        topics: [
          {
            id: 'kpis',
            title: 'Spend, budget, inquiries, status',
            sel: '.ap-kpis',
            text: `What you spent today, the daily budget of everything switched on (billed at midnight), the expected inquiries per day from every source, and whether ads can run: <b>Paused</b> while laying low, <b>Limited</b> with no open, staffed venue.`,
          },
          {
            id: 'toggle',
            title: 'Switch a campaign on or off',
            sel: '[data-act="ad"]',
            text: `Starting a campaign charges the rest of today straight away; after that its daily budget bills at midnight. Some platforms need reputation in this city first. Switch off any time.`,
          },
          {
            id: 'row',
            title: 'The platforms',
            sel: '.ap-table tbody tr',
            text: `<ul><li><b>{np}</b> — cheap and busy ({npPerDay} a day), but {npSpam} time-wasters and {npCops}× the usual undercover police. +{npHeat} heat a day.</li><li><b>{fl}</b> — needs reputation {flRep}; grows with your reputation. {flSpam} time-wasters. +{flHeat} heat a day.</li><li><b>{vr}</b> — needs reputation {vrRep}. Few clients, but wealthy and mostly verified, with {vrSpam} time-wasters and less than half the police risk. +{vrHeat} heat a day.</li><li><b>Word of mouth</b> and <b>Walk-ins</b> are free and always on: word of mouth grows with reputation, walk-ins come from parlors and lounges.</li></ul>`,
          },
          {
            id: 'columns',
            title: 'Results, cost per result, audience',
            sel: '.ap-table thead',
            text: `<b>Results</b> — expected inquiries per day. <b>Cost per result</b> — budget ÷ results. <b>Audience</b> — how wealthy the clients tend to be.`,
          },
          {
            id: 'risk',
            title: 'Spam rate and sting risk',
            sel: '.ap-lv',
            text: `<b>Spam rate</b> is the share of time-wasters. <b>Sting risk</b> is how often undercover police use the platform — screen these clients extra carefully.`,
          },
          {
            id: 'mix',
            title: 'Inquiry sources',
            sel: '.ap-mix',
            where: 'Below the table when clients can reach you.',
            text: `Where today's clients are expected to come from.`,
          },
          {
            id: 'notice',
            title: 'Delivery warnings',
            sel: '.ap-notice',
            where: 'Above the numbers when ads can’t run.',
            text: `Why ads aren't delivering — laying low, or no open venue with a companion in this city.`,
          },
        ],
      },
    ],
  },

  // ======================================================== Liberty Crest Bank
  bank: {
    intro: `Your business account. Every dollar in or out is a transaction here, and the red dot on the bank's icon means activity you haven't seen. You also pay people from here — your team and people in the story.`,
    related: ['cells', 'mail'],
    sections: [
      {
        title: 'Accounts',
        topics: [
          {
            id: 'balance',
            title: 'Available balance',
            sel: '.bk-bal',
            text: `Your cash. If it's negative at midnight {bankruptcyDays} times in a row, you go bankrupt and the game is over.`,
          },
          {
            id: 'pending',
            title: 'Pending tonight and runway',
            sel: '.bk-acct-f',
            text: `<b>Pending tonight</b> — rent, wages, ads and the lawyer, charged at midnight. <b>Runway</b> — how many days your cash lasts with no income.`,
          },
          {
            id: 'activity',
            title: 'Activity',
            sel: '.bk-table-wrap',
            where: 'Accounts tab.',
            text: `Every transaction with the balance after it. Grey rows at the top are tonight's scheduled charges.`,
          },
          {
            id: 'filters',
            title: 'All / Deposits / Withdrawals',
            sel: '.bk-filters',
            where: 'Accounts tab.',
            text: `Show only money in or money out.`,
          },
          {
            id: 'requests',
            title: 'Payment requests',
            sel: '.bk-req',
            where: 'Accounts tab, when someone in the story asks for money.',
            text: `Money you've been asked for, with deadlines: what your wife is waiting for in the joint account (she asks in Messages), and the bills and requests that came by email. <b>Pay</b> or <b>Send</b> fills in the transfer.`,
          },
          {
            id: 'alerts',
            title: 'Alerts',
            sel: '.bk-alert',
            where: 'Accounts tab.',
            text: `Warnings about your account: overdrawn (with how many strikes are used) or running low, plus a reminder of when nightly charges post.`,
          },
          {
            id: 'rewards',
            title: 'Liberty Rewards',
            sel: '.bk-rewards',
            where: 'Accounts tab.',
            text: `Points for every $100 deposited. Purely for show — like most rewards programs.`,
          },
        ],
      },
      {
        title: 'Pay & Transfer',
        topics: [
          {
            id: 'transfer',
            title: 'Send money',
            sel: '.bk-xfer',
            where: 'Pay & Transfer tab.',
            text: `Pick a payee, enter an amount, review, send. You can't send more than your balance.`,
          },
          {
            id: 'payees',
            title: 'Payees',
            sel: '.bk-payees',
            where: 'Pay & Transfer tab.',
            text: `<b>Household</b> is the joint account you share with your wife, and the household's billers (added when their first bill arrives). <b>Contacts</b> are people from the story (added when they email you payment details). <b>Your team</b> is everyone on your payroll.`,
          },
          {
            id: 'effects',
            title: 'What a transfer does',
            text: `<ul><li><b>To a companion</b> — counts as a bonus and lifts their morale (up to +25).</li><li><b>To staff</b> — a tip. Nice, but it changes nothing.</li><li><b>To a story contact</b> — settles their payment requests, oldest first. Paying a request in full answers its email.</li><li><b>To joint checking</b> — money for home: it fills what your wife is waiting for, oldest first. Anything beyond that, she notices.</li><li><b>To a household biller</b> — pays their bill. Miss one and notices follow, with fees; ignore those and the household loses something (the insurance, the car, the power) until you pay to put it right. The mortgage has no way back.</li></ul>`,
          },
          {
            id: 'security',
            title: 'Security Center',
            sel: '.bk-sec',
            where: 'Security Center tab.',
            text: `Flavour. Your money is safe here — it's the police you should worry about.`,
          },
        ],
      },
    ],
  },

  // ===================================================================== Cells
  cells: {
    intro: `Your books: profit and loss for the last 7 days, and a summary sheet. Click any cell to see its formula in the formula bar.`,
    related: ['bank'],
    sections: [
      {
        title: 'The sheets',
        topics: [
          {
            id: 'pl',
            title: 'P&L',
            sel: '.xl-grid',
            text: `A row per kind of money and a column per day, with totals. <b>Net income</b> is the day's profit. Below it: <b>Cash on hand</b>, <b>tonight's bill</b> (charged at 00:00) and how many <b>midnights in the red</b> you've had in a row — at {bankruptcyDays} you're bankrupt.`,
          },
          {
            id: 'sheets',
            title: 'Sheet tabs',
            sel: '.xl-sheets',
            text: `<b>P&amp;L</b> is the daily ledger; <b>Summary</b> shows runway (how long cash lasts with no income), all-time house income, clients served, busts, incidents and goals.`,
          },
          {
            id: 'fbar',
            title: 'Formula bar',
            sel: '.xl-fbar',
            text: `The selected cell and how it's calculated.`,
          },
          {
            id: 'cats',
            title: 'Categories',
            text: `<b>Client bookings</b> — the house's share after companions' cuts. <b>Deposits kept</b> — from no-shows. <b>Story</b> — money from story events. <b>Rent</b>, <b>Payroll</b> (staff), <b>Advertising</b>, <b>Legal retainer</b> (lawyer) — daily costs. <b>Fines</b> — police and health inspectors. <b>Hiring</b> — signing fees and job posts. <b>Rides & taxis</b> — drivers' fuel and taxi fares. <b>Bonuses</b>, <b>Venues</b> (leases, renovations, cleaning), <b>Expansion</b> (new cities) and <b>Transfers</b>.`,
          },
          {
            id: 'ribbon',
            title: 'Ribbon',
            sel: '.xl-ribbon, .xl-tabs-top',
            text: `Decoration — the books keep themselves.`,
          },
        ],
      },
    ],
  },

  // ==================================================================== Encore
  music: {
    intro: `Encore plays the game's soundtrack. You start with three versions of Welcome to Rustport; the rest unlock as your story moves on.`,
    related: ['casebook'],
    sections: [
      {
        title: 'Your library',
        topics: [
          {
            id: 'tracks',
            title: 'Songs',
            sel: '.mu-list',
            text: `Click a song to play it, or click the one that's playing to pause it. Songs you've just unlocked are tagged <b>New</b> until you play them.`,
          },
          {
            id: 'locked',
            title: 'Locked songs',
            sel: '.mu-row.locked, .mu-tip',
            where: 'Only while some songs are still locked.',
            text: `Each locked song says what unlocks it: a chapter, or reaching an ending. Reach it and the song is yours for good in this save; a notification lets you play it straight away. The <b>Casebook</b> shows your current chapter and what's left to do in it.`,
          },
          {
            id: 'background',
            title: 'Background music',
            text: `When the game starts, the three Welcome to Rustport songs play by themselves, quietly and on a loop (the player bar says <b>Background music</b>). Pick any song to listen to it at full volume instead. To start in silence, turn off <b>Music when the game starts</b> in Settings › Sound.`,
          },
          {
            id: 'versions',
            title: 'Versions',
            sel: '.mu-vers',
            where: 'Songs with more than one recording, while they play.',
            text: `Some songs come in more than one recording. While one plays, choose the recording under its title in the player bar; it carries on from the same point, and Encore remembers your choice.`,
          },
          {
            id: 'decor',
            title: 'Sidebar',
            sel: '.mu-side',
            text: `Decoration, apart from the album: there's only the one.`,
          },
        ],
      },
      {
        title: 'Player',
        topics: [
          {
            id: 'controls',
            title: 'Play, previous and next',
            sel: '.mu-btns, .mu-big',
            text: `Play/pause, skip to the next song, or go back. <b>Previous</b> restarts the song if it has been playing for a few seconds. Locked songs are skipped. Your keyboard's media keys work too.`,
          },
          {
            id: 'repeat',
            title: 'Repeat',
            sel: '.mu-rep',
            text: `Click to switch between <b>all songs</b> (the album starts over after the last song), <b>this song</b> (it plays again and again) and <b>off</b> (the music stops after the last song).`,
          },
          {
            id: 'seek',
            title: 'Progress bar',
            sel: '.mu-seek',
            text: `How far into the song you are. Drag it to jump to another point.`,
          },
          {
            id: 'volume',
            title: 'Volume',
            sel: '.mu-vol',
            text: `Click the speaker to mute. Volume and repeat are remembered on this computer — they aren't part of your save.`,
          },
          {
            id: 'background',
            title: 'Music in the background',
            text: `The music keeps playing when you minimise or close Encore, and while the game is paused. To control it without opening Encore, use the media card at the top of <b>Quick settings</b> (the heat and reputation button in the taskbar).`,
          },
        ],
      },
    ],
  },

  // ============================================================ Relationships
  relations: {
    intro: `A map of everyone in your story: you in the middle, the people you've met around you, and how they're all connected. Companions, staff and clients aren't on it — only the people the story is about.`,
    related: ['casebook', 'mail'],
    sections: [
      {
        title: 'The map',
        topics: [
          {
            id: 'people',
            title: 'People',
            sel: '.rel-node:not(.rel-you)',
            text: `Someone joins the map the first time you deal with them: their first email, a text, a meeting in the story. Under each name: who they are, and what they are to you right now. A <b>New</b> tag marks people you haven't looked at yet.`,
          },
          {
            id: 'lines',
            title: 'Your lines',
            sel: '.rel-spoke',
            text: `The solid line from you to each person is coloured by how much they trust you — green for an ally, blue for friendly, grey for neutral, orange for hostile, red for an enemy — and thicker the stronger the feeling. Your replies, payments and choices move it. Family is pink.`,
          },
          {
            id: 'arrows',
            title: 'Arrows between people',
            sel: '.rel-chip',
            text: `Dashed arrows show how two other people are connected — who owes whom, who's investigating whom. Read them from the start of the arrow to its point. They appear as you find out, usually from the story's emails.`,
          },
          {
            id: 'select',
            title: 'Looking at one person',
            sel: '.rel-node:not(.rel-you)',
            text: `Click someone to bring their connections forward and open their profile on the right. Click the empty map, or yourself in the middle, to see everyone again.`,
          },
        ],
      },
      {
        title: 'Profile',
        topics: [
          {
            id: 'trust',
            title: 'Trust in you',
            sel: '.rel-trust',
            where: 'Profile, after clicking someone.',
            text: `From −100 (enemy) to +100 (ally). Story characters remember how you treat them, and some story choices are only offered to people who trust you enough.`,
          },
          {
            id: 'history',
            title: 'History',
            sel: '.rel-hist',
            where: 'Profile, after clicking someone.',
            text: `Every email they've sent you, with what you answered or paid. Click one to open it in Vmail. For your wife, it opens your chat with her.`,
          },
          {
            id: 'feed',
            title: 'Latest',
            sel: '.rel-feed',
            where: 'Overview (nobody selected).',
            text: `Who you met and what you found out, newest first. The app's icon gets a dot when there's something new here.`,
          },
        ],
      },
      {
        title: 'Favors',
        topics: [
          {
            id: 'favors',
            title: 'Asking for a favor',
            sel: '.rel-fav',
            where: 'Profile, after clicking someone.',
            text: `Trust is something you can spend. People who trust you enough will help: a police tip-off, a story killed, a loan, a lease pushed through, wealthy guests. Each card says what it does and what it costs; click <b>Ask</b> twice to send the request. Their answer arrives in Vmail and the help starts at once. A gold star on the map marks someone who'd do you a favor right now, and the dots on the trust bar show where each favor opens up.`,
          },
          {
            id: 'favor-costs',
            title: 'What it costs',
            sel: '.rel-cost',
            where: 'Profile, on each favor.',
            text: `<b>Trust</b> — you spend some of their trust in you. <b>Money</b> — a fee or a “donation”. <b>IOU</b> — nothing now, but you owe them: later they write to ask for something back (or, for a loan, the repayment is due). Do it and they trust you more; refuse or ignore it and they trust you a lot less. While you owe someone, they won't do anything else for you.`,
          },
          {
            id: 'rivals',
            title: 'Rivals notice',
            sel: '.rel-rivals',
            where: 'Profile, on each favor.',
            text: `If two people are at odds (a red arrow between them), asking one for help costs you trust with the other. The card warns you first.`,
          },
          {
            id: 'iou',
            title: 'IOU and help in effect',
            sel: '.rel-badge.iou',
            text: `An orange <b>IOU</b> tag on the map means you owe that person. The Favors list in the overview shows everything at once: what you owe and when, help that's still running, and any raid you've been warned about, with a button to lay low in time.`,
          },
        ],
      },
    ],
  },

  // ================================================================== Settings
  settings: {
    intro: `VelvetOS settings: the display language, the city’s look, sound, and the captions that show your thoughts.`,
    sections: [
      {
        title: 'Language',
        topics: [
          {
            id: 'languages',
            title: 'Display language',
            sel: '.st-langs',
            where: 'Time & language page.',
            text: `Choose the language for the apps, the story and the news. It changes straight away and is remembered on this computer — it isn't part of your save. Each language is listed in its own name.`,
          },
          {
            id: 'progress',
            title: 'Translation progress',
            sel: '.st-lang-t small',
            where: 'Time & language page.',
            text: `How much of the game has been translated into that language. Anything not translated yet shows in English.`,
          },
          {
            id: 'names',
            title: 'Names',
            text: `People's names and client handles stay exactly as they are in every language.`,
          },
        ],
      },
      {
        title: 'Personalization',
        topics: [
          {
            id: 'look',
            title: 'City look',
            sel: '.st-looks',
            where: 'Personalization page.',
            text: `Choose the filter over the city: <b>Inked film</b> (the usual one), <b>Dime-store comic</b>, <b>Harbor film</b> or <b>Faded postcard</b>. The streets change straight away. It’s only how the city looks — nothing in the game plays differently. Like the language, it’s remembered on this computer, not in your save.`,
          },
        ],
      },
      {
        title: 'Sound',
        topics: [
          {
            id: 'volume',
            title: 'Volume',
            sel: '.st-master',
            where: 'Sound page (also in Quick settings).',
            text: `The volume of everything VelvetOS plays, music included. The speaker button mutes it. The same slider is in <b>Quick settings</b>, and the speaker icon in the taskbar shows when the sound is off.`,
          },
          {
            id: 'mixer',
            title: 'Mixer',
            sel: '.st-vol:not(.st-master)',
            where: 'Sound page.',
            text: `One slider for each kind of sound: <b>Interface</b> (clicks, windows and your actions), <b>Notifications</b> (messages, mail, news and the story’s big moments), <b>City</b> (what happens in the streets), <b>Ambience</b> (the city’s background) and <b>Music</b> (Encore’s own volume). Most play a sample while you drag them.`,
          },
          {
            id: 'city-sound',
            title: 'Sounds in the city',
            text: `Things in the streets are heard from where they happen: louder when you zoom in, quieter far away or off screen, and on the left or right as you see them. High above the city, and on the paper map, you hear the wind instead.`,
          },
          {
            id: 'background',
            title: 'Mute in the background',
            where: 'Sound page.',
            text: `Silences the game while you’re in another tab or window. It’s off at first, so Encore can keep playing while you do something else. Like the language, sound settings are remembered on this computer, not in your save.`,
          },
        ],
      },
      {
        title: 'Captions',
        topics: [
          {
            id: 'captions',
            title: 'Thought captions',
            sel: '.st-toggle',
            where: 'Accessibility page.',
            text: `Now and then you think out loud: a line or two at the bottom of the screen, above the taskbar — at the start of the game, when something happens, as the story moves on. They play in real time at any game speed and wait while a dialog is open. Turn them off here if you'd rather not see them.`,
          },
          {
            id: 'caption-size',
            title: 'Caption size',
            sel: '.st-seg',
            where: 'Accessibility page.',
            text: `Small, medium or large text. The preview above shows how it looks. Like the language, it's remembered on this computer, not in your save.`,
          },
        ],
      },
    ],
  },

  // ============================================================== Event Viewer
  events: {
    intro: `Everything that happened, as a system log: bookings, police, people, money, news.`,
    related: ['cells'],
    sections: [
      {
        title: 'Logs',
        topics: [
          {
            id: 'logs',
            title: 'Log list',
            sel: '.ev-leaf',
            text: `Filter events by area. “All Events” shows everything.`,
          },
          {
            id: 'levels',
            title: 'Levels',
            sel: '.ev-lv',
            text: `<b>Information</b> — routine. <b>Audit Success</b> — something good. <b>Warning</b> — a problem to watch. <b>Error</b> — something bad happened.`,
          },
          {
            id: 'row',
            title: 'An event',
            sel: '.ev-table tbody tr',
            text: `Click a row to read the full message below.`,
          },
          {
            id: 'detail',
            title: 'Event details',
            sel: '.ev-detail',
            text: `The full message, when it happened, which app logged it and where.`,
          },
          {
            id: 'actions',
            title: 'Actions pane',
            sel: '.ev-actions, .ev-tool, .ev-menu',
            text: `Decoration — nothing here needs administering.`,
          },
        ],
      },
    ],
  },
};
