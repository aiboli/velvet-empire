import type { Game } from '../sim/game';
import type { ChatId, MailTab, NewsCategory } from '../sim/types';
import type { Look } from '../render/look';
import type { SubPrefs } from './subtitles';

/** Windowed "apps" on the VelvetOS desktop. */
export type AppId =
  | 'phone'
  | 'mail'
  | 'casebook'
  | 'relations'
  | 'news'
  | 'calendar'
  | 'properties'
  | 'people'
  | 'hirewire'
  | 'adpilot'
  | 'bank'
  | 'cells'
  | 'events'
  | 'music'
  | 'settings';

/** Shell pop-ups that close when you click elsewhere. */
export type FlyoutId = 'start' | 'widgets' | 'quick' | 'notifications' | 'taskview';

export interface PhoneBanner {
  id: number;
  handle: string;
  text: string;
  /** A text from your wife or Ruby (opens that chat). */
  chat?: ChatId;
}

/** UI-only state (never saved with the game). */
export interface UIState {
  /** Key of a destructive button that has been clicked once and awaits confirmation. */
  confirm: string | null;
  focusLot: number | null;
  flyout: FlyoutId | null;
  powerOpen: boolean;
  startQuery: string;
  desktopSel: string | null;
  /** Notifications older than this game minute are hidden in the notification center. */
  notifClearedAt: number;

  // Messages (phone)
  phoneFilter: 'all' | 'city';
  inquiryId: number | null;
  assigning: boolean;
  /** The pinned chat that's open: your wife's, or Ruby's. */
  chatOpen: ChatId | null;
  phoneBanner: PhoneBanner | null;

  // Calendar
  calView: 'day' | 'schedule';
  /** Day shown in the calendar; null follows today. */
  calDay: number | null;
  calHidden: number[];
  calSel: number | null;

  // Keyring (venues)
  propTab: 'mine' | 'lease';

  // Synergy HCM (people)
  hrPage: 'directory' | 'staff' | 'compliance';
  hrPerson: number | null;

  // Hirewire (recruiting)
  hwTab: 'companions' | 'staff';
  /** Venue picked in the hire dropdown, per candidate id. */
  hireVenue: Record<number, number>;

  // Cells (ledger)
  cellSheet: 'pl' | 'summary';
  cellSel: string;

  // Event Viewer
  evLog: string;
  evSel: string | null;

  // The Nightly Herald
  newsSel: number | null;
  newsSection: NewsCategory | 'all';
  newsCity: 'all' | 'city';

  // Vmail
  /** 'inbox' | 'waiting' | 'starred' | 'sent' | 'all' | 'label:<name>' */
  mailFolder: string;
  mailTab: MailTab;
  mailSel: number | null;
  /** What's typed in the search box; null when not searching. */
  mailQ: string | null;
  /** The folders are out (a phone keeps them in a drawer). */
  mailDrawer: boolean;
  /** Emails ticked in the list. */
  mailPick: number[];
  /** The note at the bottom after archiving, with what its Undo takes back. */
  mailSnack: { text: string; ids: number[]; archived: boolean } | null;

  // Liberty Crest Bank
  bankTab: 'accounts' | 'transfer' | 'security';
  bankFilter: 'all' | 'in' | 'out';
  bankPayee: string;
  bankAmt: string;
  bankMemo: string;
  bankStep: 'form' | 'review' | 'done';
  bankReceipt: { conf: string; amount: number; to: string; memo: string; balance: number } | null;

  // Casebook (story notebook)
  nbPage: 'story' | 'people' | 'decisions' | 'chapters' | 'endings';

  // Encore (music)
  /** Tracks unlocked this session that haven't been played yet ("New" tag). */
  musicNew: string[];
  /** Where the seek bar is being dragged to (seconds); null when it isn't. */
  musicSeek: number | null;

  // Help pane (one app at a time)
  help: AppId | null;
  helpTopic: string | null;
  helpQ: string;
  /** "What's this?" mode: the next click in the app explains it instead of doing it. */
  helpPick: boolean;
  /** Topic whose "Show me" found nothing on screen, or '*' when "What's this?" hit nothing. */
  helpMiss: string | null;
  /** The phone's help sheet steps aside for a moment while "Show me" highlights something. */
  helpPeek: boolean;

  // Relationships
  /** The person whose profile is open (null: the overview). */
  relSel: string | null;
  /** Changes after this game minute count as new (taken when the app comes on screen). */
  relSince: number;

  // Settings
  setPage: 'language' | 'look' | 'sound' | 'captions' | 'about';
  /** Subtitle preferences (a device setting; the Subtitles player owns and saves them). */
  subs: SubPrefs;
  /** The filter over the city (a device setting, see render/look.ts). */
  look: Look;

  /** The paper City plan is showing instead of the streets. */
  mapOn: boolean;
  /** The Crossroads screen is up (ui/crossroads.ts). */
  xrOpen: boolean;
}

export interface Ctx {
  game: Game;
  ui: UIState;
}
