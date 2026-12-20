import type { Params, Text } from '../i18n';
/**
 * The entire game state is plain JSON-serialisable data (no class instances, no
 * object references — only ids), so saving is just JSON.stringify.
 */

export type ClientType = 'real' | 'troll' | 'cop' | 'danger';
export type Tier = 0 | 1 | 2;
export type StaffRole = 'security' | 'receptionist' | 'cleaner' | 'driver';
export type LogKind = 'info' | 'good' | 'bad' | 'warn';
export type CheckState = 'none' | 'passed' | 'failed';
export type DepositState = 'none' | 'paid' | 'refused';
export type BookingStatus =
  | 'scheduled'
  | 'active'
  | 'completed'
  | 'noshow'
  | 'busted'
  | 'incident'
  | 'aborted'
  | 'cancelled';
export type Unavailable = '' | 'detained' | 'injured' | 'dayoff';

export interface Looks {
  skin: number;
  hair: number;
  outfit: number;
}

export interface Regular {
  handle: string;
  tier: Tier;
  visits: number;
}

export interface CompanionCandidate {
  id: number;
  name: string;
  age: number;
  charm: number;
  skill: number;
  discretion: number;
  cut: number;
  fee: number;
  looks: Looks;
  /** A celebrity who made the news — hiring them brings fame and attention. */
  celeb?: boolean;
  /** Game minute when a time-limited candidate leaves the pool. */
  until?: number;
}

export interface StaffCandidate {
  id: number;
  name: string;
  role: StaffRole;
  skill: number;
  wage: number;
  fee: number;
}

export interface CityState {
  id: string;
  unlocked: boolean;
  heat: number;
  rep: number;
  ads: Record<string, boolean>;
  autoScreen: boolean;
  layLow: boolean;
  candidates: CompanionCandidate[];
  staffCandidates: StaffCandidate[];
  poolRefreshedDay: number;
  regulars: Regular[];
}

export interface Venue {
  id: number;
  cityId: string;
  lot: number;
  typeId: string;
  name: string;
  decor: number;
  condition: number;
  /** Absolute game minute until which the venue is closed by police (0 = open). */
  closedUntil: number;
  openedDay: number;
}

export interface Companion {
  id: number;
  name: string;
  age: number;
  cityId: string;
  venueId: number;
  charm: number;
  skill: number;
  discretion: number;
  energy: number;
  morale: number;
  /** Share of each booking the companion keeps (0..1). */
  cut: number;
  unavailableUntil: number;
  unavailableReason: Unavailable;
  /** Bookings since the last 06:00 morning tick. */
  bookingsShift: number;
  bookingsTotal: number;
  earned: number;
  hiredDay: number;
  looks: Looks;
  celeb?: boolean;
  /** Also a story character (config/plot.ts CHARACTERS id — Ruby): her trust follows how you treat her. */
  storyId?: string;
}

export interface Staff {
  id: number;
  name: string;
  role: StaffRole;
  skill: number;
  wage: number;
  cityId: string;
  /** The venue they work at. Drivers work for every venue in their city: 0. */
  venueId: number;
  hiredDay: number;
}

/**
 * A companion driven from their own venue to another one for a single booking, and back after.
 * The companion is busy from start − minutes to end + minutes; the driver only for the two drives.
 */
export interface Ride {
  /** Drives the companion there — and back, unless `backDriverId` or `back` says otherwise. */
  driverId: number;
  /** The companion's own venue, where the ride starts and ends. */
  from: number;
  /** Driving time each way. */
  minutes: number;
  /** The driver left before the ride, so a taxi takes the companion instead (both ways). */
  taxi?: boolean;
  /** Set when the booking starts: traffic or a checkpoint made them late. */
  late?: boolean;
  /** Another driver took over the drive back (the first one left mid-ride). */
  backDriverId?: number;
  /** The drive back didn't use a driver: a taxi (the driver was busy or gone), or none (detained by police). */
  back?: 'taxi' | 'none';
}

export interface Inquiry {
  id: number;
  cityId: string;
  platformId: string;
  createdAt: number;
  expiresAt: number;
  handle: string;
  /** -1 when the source has no online account (walk-ins). */
  accountAgeDays: number;
  verifiedBadge: boolean;
  references: number;
  regular: boolean;
  /** English text, kept for older saves; the UI shows msgT translated with msgV. */
  message: string;
  /** The message template (English source text) and its parameters, translated when shown. */
  msgT?: string;
  msgV?: Params;
  requestedStart: number;
  durationH: number;
  budget: number;
  tier: Tier;
  /** Hidden truth — never shown to the player directly. */
  trueType: ClientType;
  /** The receptionist's guess (may be wrong). */
  hint: ClientType | null;
  hintBy: string;
  hintSkill: number;
  verify: CheckState;
  verifyNote: string;
  deposit: DepositState;
  depositNote: string;
  pendingAction: '' | 'verify' | 'deposit' | 'auto';
  pendingUntil: number;
  seen: boolean;
  hue: number;
  /** Screening requests in the order the player sent them (drives the chat view). Absent in old saves. */
  asked?: { kind: 'verify' | 'deposit'; at: number }[];
  /** The read (`hint`) comes from a police tip-off, not the front desk (a favor — sim/favors.ts). */
  tip?: boolean;
  /** A story order (config/orders.ts id): only the companion they ask for can take it, and nobody screens it but you. */
  story?: string;
  /** Somewhere that isn't one of your venues: the client's hotel (a name). */
  place?: string;
}

export interface Booking {
  id: number;
  cityId: string;
  venueId: number;
  companionId: number;
  platformId: string;
  handle: string;
  trueType: ClientType;
  tier: Tier;
  regular: boolean;
  budget: number;
  /** Deposit already paid by the client (kept if they no-show). */
  deposit: number;
  start: number;
  end: number;
  status: BookingStatus;
  exhausted: boolean;
  satisfaction: number;
  note: Text;
  /** Set when a driver takes the companion to this venue (which isn't their own). */
  ride?: Ride;
  /** It isn't at `venueId` (their own venue, where they come back to) but somewhere of the client's: a hotel's name. Takes up no room. */
  place?: string;
  /** Minute the booking stopped early: a no-show or sting at the start, or police closing the venue mid-way. */
  endedAt?: number;
  /** How the client was screened when you took the booking: their ID check, or the front desk's word. Absent in old saves. */
  screened?: CheckState | 'desk';
}

export interface LedgerDay {
  day: number;
  lines: Record<string, number>;
}

/** One movement of money through the business checking account (shown in the bank app). */
export interface Transaction {
  id: number;
  minute: number;
  category: string;
  memo: Text;
  amount: number;
  /** Account balance right after this transaction. */
  balance: number;
}

/** Someone outside the business you can send money to (story contacts). Team members are payees too, derived on the fly. */
export interface Payee {
  id: string;
  name: string;
  bank: string;
  acct: string;
}

export type MailTab = 'primary' | 'updates' | 'promotions';

export interface MailPayment {
  /** Payee id the money must go to. */
  payee: string;
  amount: number;
  paid: number;
  /** Game minute the payment is due. */
  due: number;
  status: 'open' | 'paid' | 'missed' | 'cancelled';
}

export interface MailMessage {
  id: number;
  /** Story template key, or a system key such as "choice" / "promo". */
  key: string;
  minute: number;
  from: string;
  fromAddr: string;
  hue: number;
  subject: Text;
  /** Plain text; blank lines separate paragraphs. */
  body: Text;
  tab: MailTab;
  labels: string[];
  read: boolean;
  starred: boolean;
  /** Put away by the player: out of the Inbox, still in All mail (and in Awaiting reply, if it is). */
  archived?: boolean;
  /** Decision options — answering is how story choices are made. */
  /** `t` = index of the reply in the story template (conditional replies may be filtered out). */
  replies?: { label: Text; text: Text; t?: number }[];
  replied?: number;
  repliedAt?: number;
  /** Unanswered decisions resolve themselves with the last option at this minute. */
  expires?: number;
  autoReplied?: boolean;
  /** Links to a PendingChoice (e.g. a companion asking for a raise). */
  choiceId?: number;
  payment?: MailPayment;
  /** Paying the request settled the conversation — no reply needed any more. */
  settled?: boolean;
  attachments?: string[];
}

export interface LogEntry {
  minute: number;
  cityId: string | null;
  kind: LogKind;
  text: Text;
}

export type ModifierKind = 'demand' | 'police' | 'price';

export interface Modifier {
  id: number;
  cityId: string;
  kind: ModifierKind;
  mult: number;
  /** Game minute the effect starts (planned events are announced early). Absent = immediately. */
  from?: number;
  until: number;
  label: Text;
}

export type NewsCategory = 'Police' | 'Celebrity' | 'Business' | 'Nightlife' | 'Weather' | 'Politics' | 'Odd News';

export interface NewsArticle {
  id: number;
  /** Game minute it was published. */
  minute: number;
  cityId: string | null;
  category: NewsCategory;
  headline: Text;
  deck: Text;
  body: Text;
  author: string;
  /** Plain-language effects on the game ("Undercover police ×2 in Lumen City, Day 6–9"). Empty for fluff. */
  impact: Text[];
  /** Sentiment of the impact for the business, for colour coding. */
  tone: 'good' | 'bad' | 'mixed' | 'none';
  art: string;
  read: boolean;
  /** A story front page (config/story.ts): leads the Herald for a day, with a breaking-news bar. */
  front?: true;
}

export interface ChoiceOption {
  label: Text;
  action: string;
}

export interface PendingChoice {
  id: number;
  title: Text;
  body: Text;
  options: ChoiceOption[];
  data: Record<string, number>;
}

export interface NightStats {
  served: number;
  income: number;
  noShows: number;
  busts: number;
  incidents: number;
  missed: number;
  /** Clients who became regulars this business day. */
  regulars?: number;
  /** Rides your drivers (or taxis) made. */
  rides?: number;
}

/** The end-of-day summary shown every morning at 06:00. */
export interface DayReport {
  /** The business day that just ended. */
  day: number;
  from: number;
  to: number;
  income: number;
  expenses: number;
  net: number;
  lines: { label: string; amount: number }[];
  served: number;
  noShows: number;
  busts: number;
  incidents: number;
  missed: number;
  regulars: number;
  /** Rides your drivers (or taxis) made. */
  rides: number;
  star: { name: string; bookings: number } | null;
  /** Goals and story objectives completed during the day. */
  achievements: Text[];
  cities: { id: string; rep: number; repDelta: number; heat: number; heatDelta: number }[];
  cash: number;
  record: boolean;
}

/** Whose chat on the phone: your wife's, or Ruby's. */
export type ChatId = 'wife' | 'ruby';

/** One message in a chat (your wife's, or Ruby's). */
export interface HomeText {
  id: number;
  minute: number;
  from: 'her' | 'me';
  text: Text;
}

/** A question she's waiting on: the replies on offer (`t` = index in config) and the deadline. */
export interface HomeAsk {
  beat: string;
  replies: { label: Text; text: Text; t: number }[];
  /** Hours she waits, counted from when her question lands. */
  hours: number;
  /** Set when the question lands. */
  until?: number;
  /** The money she's asking about (a FamilyAsk id), when it's a family beat. */
  fam?: number;
}

export interface HomeState {
  /** The thread, oldest first (trimmed to WIFE.keep). */
  thread: HomeText[];
  /** Beats that have started (each happens once; never trimmed — conditions read it). */
  started: string[];
  /** Follow-up beats waiting to start. */
  queue: { key: string; at: number }[];
  /** Messages she's typing, each landing at `at`; the last one of a question carries it. */
  outbox: { at: number; text: Text; ask?: HomeAsk }[];
  /** The question waiting for your answer, once it has landed. */
  ask?: HomeAsk;
  /** Your answer to each beat that asked something: the reply's index in config, −1 = no answer. */
  answers: Record<string, number>;
  /** Newest message you've seen (by id). */
  seen: number;
  /** When her last conversation started — spaces out beats and small talk. */
  lastTalk: number;
  /** Recently used small talk (indexes), so lines don't repeat too soon. */
  recent: number[];
}

/** Money your wife is waiting for in the joint account (config/family.ts). */
export interface FamilyAsk {
  id: number;
  /** `week` — the household money every Friday — or an extra's id (EXTRAS). */
  kind: string;
  amount: number;
  paid: number;
  /** Game minute she stops waiting: what came in by then is what counts. */
  due: number;
}

/** Where a household bill stands (config/family.ts BILLS). */
export interface BillState {
  /** ok · late (notices going out) · cut (insurance lapsed, car taken, power off) · closed (gone for good). */
  state: 'ok' | 'late' | 'cut' | 'closed';
  /** Notices sent since the payment was missed. */
  step: number;
  /** Behind by this much: missed payments and fees. */
  owed: number;
  /** The open notice or offer this bill is waiting on (a mail id). */
  mail?: number;
  /** Next monthly statement (game minute); absent for one-off bills. */
  next?: number;
}

/** The family's money: what she asks for, the household bills, and how she's doing. */
export interface FamilyState {
  asks: FamilyAsk[];
  /** Next payday (game minute). */
  payday: number;
  /** Paydays so far. */
  paydays: number;
  /** Sent home since the last weekly check beyond what she asked for. */
  extra: number;
  /** Sent home beyond what she asked for, all game. */
  surplus: number;
  /** Everything sent to the joint account. */
  sent: number;
  /** Weeks she got noticeably more than she asked for. */
  overs: number;
  /** Short weeks in a row. */
  shortRun: number;
  /** Your son is home from daycare because the money isn't there. */
  kidHome: boolean;
  bills: Record<string, BillState>;
  /** Bills to send later (a hospital bill comes a few days after the visit). */
  later: { at: number; bill: string; amount: number }[];
  /** Family beats waiting for her to bring them up, oldest first. */
  say: { key: string; params?: Record<string, number>; ask?: number }[];
  /** When each extra last came up (game minute). */
  extras: Record<string, number>;
  /** Bad days that ended at the hospital, and the last one (game minute). */
  flares: number;
  lastFlare: number;
}

/** Who you've met and what you've learned about them (config/relationships.ts). Minutes are game minutes. */
export interface RelationsState {
  /** Contact id → when you met them. */
  met: Record<string, number>;
  /** Tie id → when it came to light. */
  ties: Record<string, number>;
  /** Newest change the player has seen in the Relationships app (drives the icon's dot). */
  seen: number;
}

/** Lasting help from a favor (config/favors.ts PERKS). */
export type PerkKind = 'tipoff' | 'guard' | 'permit';

/** Favors you've asked of the people on your map (config/favors.ts). Minutes are game minutes. */
export interface FavorState {
  /** Favor id → when you last asked for it. */
  asked: Record<string, number>;
  /** Help in effect: what, where, until when, and who gave it (a contact id). */
  perks: { perk: PerkKind; city: string; until: number; by: string }[];
  /**
   * What you owe. A favor asked on credit is called in by an email at `at` (`email` = its key in
   * config/favors.ts); a loan's debt is the payment in their answer. `mailId` is the email that
   * settles it — the debt is paid once that email is answered or its payment is paid or missed.
   */
  debts: { who: string; favor: string; email?: string; at: number; mailId?: number }[];
  /** Raids a tip-off warned you about: they hit the venue at `at` unless you lay low in the city by then. */
  raids: { city: string; venueId: number; at: number; by: string }[];
}

/** What can be going on in the streets because of you (config/scenes.ts). */
export type SceneKind =
  | 'sting'
  | 'raid'
  | 'posted'
  | 'spotted'
  | 'assault'
  | 'ejected'
  | 'stakeout'
  | 'patrol'
  | 'checkpoint'
  | 'glass'
  | 'muscle'
  | 'guards'
  | 'press'
  | 'scandal'
  | 'coffee'
  | 'sprinklers'
  | 'arrest'
  | 'pier'
  | 'gala'
  | 'salon'
  | 'flowers';

/** Something that can be seen in the street for a while, because of a decision of yours. */
export interface SceneEntry {
  id: number;
  kind: SceneKind;
  city: string;
  /** Where: one of your venues' lots, or else `place`, a landmark id or `street:` and a street's name. */
  lot?: number;
  place?: string;
  /** Game minutes it starts and ends. */
  at: number;
  until: number;
  /** A version of it (who came to the café). */
  look?: string;
  /** Values for the placeholders in its texts. */
  p?: Params;
  /** What you did that led to it, when that depends on how it came about. */
  why?: Text;
}

/** What's going on in the streets (sim/scenes.ts). */
export interface SceneState {
  list: SceneEntry[];
  /** Story scenes that have played (or were already past when an old save caught up). Each plays once. */
  played: string[];
  /** Story scenes started by a `scene` effect, due at `at` (game minute). */
  queue: { key: string; at: number }[];
}

export interface ThoughtState {
  /** Thoughts already played (or skipped by an old save's catch-up). Each plays once. */
  played: string[];
  /** Thoughts started by a `think` effect with a delay, due at `at` (game minute). */
  queue: { key: string; at: number }[];
}

export interface CallState {
  /** Calls that have happened: id → the option you chose (−1: you said nothing, declined or missed it). */
  done: Record<string, number>;
  /** Calls started by a `call` effect with a delay, due at `at` (game minute). */
  queue: { key: string; at: number }[];
  /** The call ringing or on now (it rings again after a reload). */
  active?: string;
}

export interface JournalEntry {
  minute: number;
  kind: 'chapter' | 'decision' | 'objective' | 'event';
  text: Text;
}

/** Progress through the main story (see config/plot.ts). */
export interface PlotState {
  chapter: string;
  chapterStart: number;
  /** Chapters already completed, in order. */
  done: string[];
  /** Objective id → result. Absent = still open. */
  objectives: Record<string, 'done' | 'failed'>;
  /** Character id → trust, −100 (enemy) to 100 (ally). */
  trust: Record<string, number>;
  journal: JournalEntry[];
  /** Chapter title cards already shown. */
  cards: string[];
  ending?: string;
  /** Which version of the ending it was (config/endings.ts `variants`), if it has any. */
  endingVariant?: string;
  /** The game minute the story reached the Crossroads (config/endings.ts); a way out is still to be chosen. */
  crossroads?: number;
  /** The way out you chose, and when it plays out (dusk the next day, or the chapter's deadline). */
  exit?: { id: string; due: number };
}

export interface GameStats {
  served: number;
  busts: number;
  incidents: number;
  earnedTotal: number;
  inquiries: number;
}

export interface GameState {
  version: number;
  minute: number;
  cash: number;
  rngState: number;
  nextId: number;
  currentCityId: string;
  cities: Record<string, CityState>;
  venues: Venue[];
  companions: Companion[];
  staff: Staff[];
  inquiries: Inquiry[];
  bookings: Booking[];
  lawyer: boolean;
  ledger: LedgerDay[];
  log: LogEntry[];
  modifiers: Modifier[];
  /** Articles on The Nightly Herald, newest last. Absent in old saves. */
  news?: NewsArticle[];
  /** Day the news counter below refers to, and how many stories ran that day. */
  newsDay?: number;
  newsToday?: number;
  /** Bank account activity, newest last (capped). Absent in old saves. */
  transactions?: Transaction[];
  /** Highest transaction id the player has seen in the bank app (drives the icon dot). */
  bankSeenTx?: number;
  /** Vmail inbox, newest last (capped). */
  mail?: MailMessage[];
  /** Story emails scheduled for later delivery. */
  mailQueue?: { key: string; at: number }[];
  /** Story template keys already delivered or scheduled (each story email arrives once). */
  storyDone?: string[];
  /** Story flags set by decisions and payments. */
  flags?: string[];
  /** Story contacts you can send money to. */
  payees?: Payee[];
  /** Main story progress. Absent in old saves. */
  plot?: PlotState;
  /** Story variables changed by `var` effects (e.g. `suspicion`). */
  vars?: Record<string, number>;
  /** The Home sub-plot: the pinned chat with your wife. Absent in old saves. */
  home?: HomeState;
  /** The other chats on your phone, which work just like your wife's. */
  chats?: Partial<Record<Exclude<ChatId, 'wife'>, HomeState>>;
  /** The family's money: her weekly asks, the household bills (config/family.ts). Absent in old saves. */
  family?: FamilyState;
  /** Soundtrack tracks unlocked so far, in unlock order (config/music.ts). Absent in old saves. */
  tracks?: string[];
  /** Your thoughts (subtitles, config/thoughts.ts): which have played and which are due later. Absent in old saves. */
  thoughts?: ThoughtState;
  /** Phone calls (config/calls.ts). Absent in old saves. */
  calls?: CallState;
  /** Your Relationships map: who you've met and how they're connected. Absent in old saves. */
  relations?: RelationsState;
  /** Favors you've asked, help in effect and what you owe (config/favors.ts). Absent in old saves. */
  favors?: FavorState;
  /** What's going on in the streets because of you (config/scenes.ts). Absent in old saves. */
  scenes?: SceneState;
  /** Snapshot taken at the start of each business day, for the closing report. */
  dayMark?: { minute: number; rep: Record<string, number>; heat: Record<string, number> };
  /** Goals completed since the last closing report. */
  dayGoals?: string[];
  /** Best net result of any business day so far. */
  bestNet?: number;
  choices: PendingChoice[];
  goalsDone: string[];
  stats: GameStats;
  night: NightStats;
  negativeDays: number;
  gameOver: boolean;
  seenIntro: boolean;
}
