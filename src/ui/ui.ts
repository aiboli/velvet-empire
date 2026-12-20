import morphdom from 'morphdom';
import { BALANCE, GAME_TITLE } from '../config/game';
import type { Bus, SoundId } from '../config/sounds';
import { sound } from '../audio/engine';
import { CityAmbience } from '../audio/ambience';
import { TRACK_BY_ID } from '../config/music';
import { VENUE_TYPES } from '../config/venues';
import type { Game, GameEvent } from '../sim/game';
import type { ChatId, DayReport, LogKind } from '../sim/types';
import { deleteSave, loadGame } from '../sim/save';
import type { ScreenPos, World } from '../render/world';
import { dayOf, fmtMoney, fmtTime, hashHue } from '../util/format';
import { ALL_APPS, APPS } from './apps';
import { enText, getLocale, onLocaleChange, t, tx, type LocaleCode, type Text } from '../i18n';
import { setLocale } from '../i18n/loader';
import { HOUR_PX, bizDay, bizStart } from './apps/calendar';
import { stripEmoji } from './apps/events';
import { cityName, clientName, inquiryText } from './apps/common';
import { hireVenueFor } from './apps/hirewire';
import { bankHasNews } from './apps/bank';
import { personName, relHasNews } from './apps/relations';
import { person } from '../sim/relations';
import { TIES } from '../config/relationships';
import { CALL_BY_ID } from '../config/calls';
import { WIFE } from '../config/home';
import { clampAmount, nudgeAmount, payeeList, suggestedAmount } from '../sim/bank';
import { chatState } from '../sim/chats';
import { homeTyping, markHomeSeen } from '../sim/home';
import { chatName } from './apps/phone';
import { renderWidgets } from './apps/widgets';
import { unlockedTracks } from './apps/music';
import { music } from './music';
import { loadLook, saveLook, type Look } from '../render/look';
import { Subtitles, type SubSize } from './subtitles';
import { CallPlayer } from './calls';
import { animateReport, chapterCardHtml, reportHtml } from './cards';
import { EndingSequence } from './ending';
import { crossroadsHtml } from './crossroads';
import { recordEnding } from './endingLog';
import { findTopic, helpPane, topicById, topicTitle } from './help/pane';
import { appName } from './shell';
import { act, esc } from './html';
import { I, appIcon } from './icons';
import { desktopIcons, notificationCenter, quickSettings, sourceOf, startMenu, taskView, taskbarCenter, taskbarLeft, taskbarTray } from './shell';
import type { AppId, Ctx, FlyoutId, PhoneBanner, UIState } from './state';
import { WindowManager } from './wm';
import { CityMap } from './cityMap';
import { BillCard } from './billCard';
import { StreetLabels } from './streetLabels';
import { SceneTags, cityOf } from './sceneTags';
import { SCENES } from '../config/scenes';
import { sceneByKey, sceneText } from '../sim/scenes';
import { whereIs } from '../plan/places';
import { getPlan } from '../plan/build';
import type { Pt } from '../plan/types';
import { bindMailTouch, slideMailAway } from './mailTouch';
import { isMobile } from './mobile';

interface DialogButton {
  label: string;
  act: string;
  data?: Record<string, string | number>;
  primary?: boolean;
}

interface DialogSpec {
  /** Identifies a dialog so it is never queued twice. */
  key?: string;
  title: string;
  body: string;
  tone?: 'good' | 'bad' | 'info';
  variant?: 'default' | 'security' | 'welcome';
  /** Builds the whole dialog from its rendered buttons (report and story cards). */
  html?: (buttons: string) => string;
  /** Runs once the dialog is on screen. */
  onOpen?: (root: HTMLElement) => void;
  buttons?: DialogButton[];
  onClose?: () => void;
  /** Its sound as it appears (default: a security alarm or the system dialog sound; null: none). */
  sound?: SoundId | null;
}

interface ToastSpec {
  app: string;
  name: string;
  title: string;
  body?: string;
  tone?: LogKind;
  act?: string;
  data?: Record<string, string | number>;
  /** What it's about can be seen in the street: the scene's key and city, for a button that goes there. */
  scene?: { key: string; city: string };
  achievement?: boolean;
  /** Its sound (default: the notification sound for its tone; null: none). */
  sound?: SoundId | null;
}

/** App actions that switch a tab, page or view (they share one sound). */
const TAB_ACTS = new Set([
  'power', 'prop-tab', 'hr-page', 'hr-back', 'hw-tab', 'phone-filter', 'back', 'cal-today', 'cal-nav', 'cal-goto', 'cal-view',
  'sheet', 'ev-log', 'news-back', 'news-section', 'news-city', 'mail-folder', 'mail-tab', 'mail-back', 'mail-drawer', 'mail-pick-off', 'mail-search-off', 'mail-search-clear', 'mail-to-reply', 'bank-tab', 'bank-filter',
  'bank-edit', 'bank-new', 'nb-page', 'set-page', 'set-look', 'subs-size', 'help-topic',
]);
/** App actions that pick an item (they share one sound). */
const SELECT_ACTS = new Set(['focus-lot', 'hr-person', 'cal-toggle', 'cal-sel', 'cell', 'ev-sel', 'rel-sel', 'mail-open', 'mail-pick', 'open-inq', 'assign', 'unassign']);
/** What a volume slider in Settings plays while you drag it, to hear the level. */
const VOLUME_PREVIEW: Partial<Record<Bus | 'master', SoundId>> = { master: 'notify.info', ui: 'ui.click', alerts: 'notify.info', world: 'city.payout' };

/**
 * Patches `el`'s children to match `html`, keeping focus, scroll and hover state. What a finger is
 * dragging (`data-held`, see mailTouch.ts) stays as it is until it's let go.
 */
function patch(el: HTMLElement, html: string) {
  const next = el.cloneNode(false) as HTMLElement;
  next.innerHTML = html;
  morphdom(el, next, { childrenOnly: true, onBeforeElUpdated: (from, to) => from.dataset?.held === undefined && !from.isEqualNode(to) });
}

interface Clip {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** `r` grown by `pad` and clipped to `clip`, or null when almost nothing is left. */
function clipRect(r: DOMRect, clip: Clip, pad: number) {
  const x0 = Math.max(clip.left, r.left - pad);
  const y0 = Math.max(clip.top, r.top - pad);
  const x1 = Math.min(clip.right, r.right + pad);
  const y1 = Math.min(clip.bottom, r.bottom + pad);
  return x1 - x0 < 4 || y1 - y0 < 4 ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Scrolls the nearest scrolling container between `el` and `stop` so `el` is in view. (Unlike
 * scrollIntoView, it never nudges the overflow-hidden containers that hold a window together.)
 */
function reveal(el: Element, stop: Element) {
  for (let p = el.parentElement; p && p !== stop; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy !== 'auto' && oy !== 'scroll') || p.scrollHeight <= p.clientHeight) continue;
    const pr = p.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    if (er.top < pr.top + 8) p.scrollTop -= pr.top + 8 - er.top;
    else if (er.bottom > pr.bottom - 8) p.scrollTop += Math.min(er.top - pr.top - 8, er.bottom - pr.bottom + 8);
    return;
  }
}

/** App menus that turn into a sideways-scrolling strip of tabs on a phone. */
const TAB_STRIPS = '.hcm-nav, .nb-side, .st-side, .nh-nav, .ev-tree';

/**
 * The VelvetOS shell: desktop, taskbar, windows, flyouts, toasts and dialogs.
 * Apps are pure functions of game + UI state that return HTML; the shell patches
 * them into their windows a few times a second.
 */
export class UI {
  readonly st: UIState = {
    confirm: null,
    focusLot: null,
    flyout: null,
    powerOpen: false,
    startQuery: '',
    desktopSel: null,
    notifClearedAt: 0,
    phoneFilter: 'all',
    inquiryId: null,
    assigning: false,
    chatOpen: null,
    phoneBanner: null,
    calView: 'day',
    calDay: null,
    calHidden: [],
    calSel: null,
    propTab: 'mine',
    hrPage: 'directory',
    hrPerson: null,
    hwTab: 'companions',
    hireVenue: {},
    cellSheet: 'pl',
    cellSel: 'A1',
    evLog: 'all',
    evSel: null,
    newsSel: null,
    newsSection: 'all',
    newsCity: 'all',
    mailFolder: 'inbox',
    mailTab: 'primary',
    mailSel: null,
    mailQ: null,
    mailDrawer: false,
    mailPick: [],
    mailSnack: null,
    bankTab: 'accounts',
    bankFilter: 'all',
    bankPayee: '',
    bankAmt: '',
    bankMemo: '',
    bankStep: 'form',
    bankReceipt: null,
    nbPage: 'story',
    musicNew: [],
    musicSeek: null,
    help: null,
    helpTopic: null,
    helpQ: '',
    helpPick: false,
    helpMiss: null,
    helpPeek: false,
    relSel: null,
    relSince: 0,
    setPage: 'language',
    subs: { on: true, size: 'medium' },
    look: loadLook(),
    mapOn: false,
    xrOpen: false,
  };

  private wm: WindowManager;
  private subs!: Subtitles;
  /** Phone calls on screen. */
  private calls!: CallPlayer;
  /** The closing sequence when the story reaches an ending. */
  private ending!: EndingSequence;
  /** An ending reached during a phone call: it starts once the call has played out. */
  private endingNext: string | null = null;
  /** The paper City plan (shown when you zoom right out). */
  private map!: CityMap;
  private mapTimer = 0;
  /** District, street and landmark names over the 3D streets. */
  private streetLabels!: StreetLabels;
  /** A street poster, close up. */
  private billCard!: BillCard;
  /** What's going on in the streets because of you, and the caption for what you've gone to look at. */
  private tags!: SceneTags;
  /** Down in the street for a look: what to put back afterwards. */
  private visit: { city: string; windows: AppId[]; map: boolean } | null = null;
  /** The Relationships app was on screen at the last render (its "new" marks reset when it comes back). */
  private relShown = false;
  private el!: {
    labels: HTMLElement;
    desktop: HTMLElement;
    windows: HTMLElement;
    flyouts: HTMLElement;
    tbLeft: HTMLElement;
    tbCenter: HTMLElement;
    tbRight: HTMLElement;
    toasts: HTMLElement;
    dialog: HTMLElement;
    bsod: HTMLElement;
    helpLayer: HTMLElement;
    xr: HTMLElement;
  };
  private dirty = true;
  private lotsDirty = true;
  private lastRender = 0;
  private dialogs: DialogSpec[] = [];
  private dialog: DialogSpec | null = null;
  private bsodOpen = false;
  private labelEls: HTMLElement[] = [];
  private labelHtml: string[] = [];
  private screen: ScreenPos = { x: 0, y: 0, visible: false };
  private confirmTimer = 0;
  private scrollToLot: number | null = null;
  private unreadNotes = 0;
  private msgToast: { el: HTMLElement; count: number } | null = null;
  private bannerTimer = 0;
  private threadKeys = new WeakMap<Element, string>();
  private calKeys = new WeakMap<Element, string>();
  private snackTimer = 0;
  /** The mailbox view last drawn: a new one starts at its top. */
  private mailView = '';
  private lastThread: { id: number; handle: string } | null = null;
  /** The toast showing her latest text, while it is up. */
  private chatToast: Partial<Record<ChatId, HTMLElement>> = {};
  private saveInfo = '';
  private focusStart = false;
  private newsToTop = false;
  private helpScrollTo: string | null = null;
  private hlTimer = 0;
  private peekTimer = 0;
  private hoverEl: Element | null = null;
  private hoverBox: HTMLElement | null = null;
  /** The city's background sound. */
  private amb = new CityAmbience();
  /** True while a player action runs: the toasts it raises stay quiet, its own sound covers them. */
  private acting = false;
  private previewAt = 0;

  constructor(
    private root: HTMLElement,
    private game: Game,
    private world: World,
  ) {
    this.build();
    this.wm = new WindowManager(
      this.el.windows,
      ALL_APPS.map((id) => ({ id, title: APPS[id].title(this.ctx), icon: appIcon(id, 16, game.day), ...APPS[id].spec })),
    );
    this.wm.onChange = () => {
      // Opening a window is the end of looking at the street.
      if (this.visit && this.wm.activeId()) this.leaveScene(false);
      this.dirty = true;
    };
    this.bind();
    game.on((e) => this.onGame(e));
    // A new language re-renders everything; window captions and city labels refresh too.
    onLocaleChange(() => {
      this.labelHtml = [];
      this.streetLabels.rebuild(getPlan(this.game.state.currentCityId));
      this.billCard.relabel();
      this.tags.relabel();
      this.lotsDirty = true;
      this.wm.relabel();
      this.subs.relabel();
      this.dirty = true;
    });
    world.onLotClick = (lot) => this.onLotClick(lot);
    world.onZoomOutPast = () => this.setMap(true);
    // Encore plays the tracks this save has unlocked; a song counts as heard once it's in the player.
    music.playlist = () => unlockedTracks(this.game);
    music.onChange = () => {
      const cur = music.current;
      if (cur && this.st.musicNew.includes(cur)) this.st.musicNew = this.st.musicNew.filter((id) => id !== cur);
      this.dirty = true;
    };
    sound.onPrefs(() => {
      this.dirty = true;
    });
    this.rebuildLabels();
    if (!this.wm.hadLayout) this.wm.open('phone');
    if (!game.state.seenIntro || !this.wm.hadLayout) this.showWelcome();
    this.showStoryCard();
    // A call that was ringing when the game was saved rings again; the Crossroads waits for its choice.
    if (game.state.calls?.active) this.calls.ring(game.state.calls.active);
    this.st.xrOpen = this.atCrossroads();
  }

  private get ctx(): Ctx {
    return { game: this.game, ui: this.st };
  }

  // ------------------------------------------------------------------ setup

  private build() {
    // World labels come first so everything else paints above them.
    this.root.innerHTML = `
      <div class="labels" id="labels"></div>
      <div class="desktop" id="desktop"></div>
      <div class="windows" id="windows"></div>
      <div class="help-layer" id="helplayer"></div>
      <div class="flyouts" id="flyouts"></div>
      <footer class="taskbar" id="taskbar">
        <div class="tb-left" id="tb-left"></div>
        <div class="tb-center" id="tb-center"></div>
        <div class="tb-right" id="tb-right"></div>
      </footer>
      <div class="xr-root" id="xr"></div>
      <div class="toasts" id="toasts"></div>
      <div class="dialog-root" id="dialog"></div>
      <div class="bsod" id="bsod" hidden></div>`;
    const $ = (id: string) => this.root.querySelector<HTMLElement>(`#${id}`)!;
    this.el = {
      labels: $('labels'),
      desktop: $('desktop'),
      windows: $('windows'),
      flyouts: $('flyouts'),
      tbLeft: $('tb-left'),
      tbCenter: $('tb-center'),
      tbRight: $('tb-right'),
      toasts: $('toasts'),
      dialog: $('dialog'),
      bsod: $('bsod'),
      helpLayer: $('helplayer'),
      xr: $('xr'),
    };
    this.subs = new Subtitles(this.root);
    this.st.subs = this.subs.settings;
    this.calls = new CallPlayer(this.root, this.game, (id, choice, missed) => this.onCallEnd(id, choice, missed));
    this.calls.setSize(this.subs.settings.size);
    this.ending = new EndingSequence(this.root, this.game, this.world, {
      onFinish: () => {
        this.syncHold();
        this.dirty = true;
      },
      onSignOut: () => this.act('sign-out', {}),
      onNewGame: () => this.act('new-game', {}),
    });
    this.map = new CityMap(this.root, this.game, {
      openLot: (lot) => {
        this.focusLot(lot, true);
        this.dirty = true;
      },
      openPerson: (id) => {
        this.wm.open('relations');
        this.st.relSel = id;
        this.dirty = true;
      },
      openScene: (key) => this.run('scene', { key }),
      patrolRound: () => this.world.stage.round(this.game),
      exit: (at) => this.setMap(false, at),
    });
    const sl = document.createElement('div');
    sl.className = 'labels sl-layer';
    this.el.labels.before(sl);
    this.streetLabels = new StreetLabels(sl, this.world);
    this.billCard = new BillCard(sl, this.world);
    this.streetLabels.setCity(getPlan(this.game.state.currentCityId));
    const st = document.createElement('div');
    st.className = 'labels sc-layer';
    this.el.labels.after(st);
    this.tags = new SceneTags(st, this.world, this.game, () => ({ left: this.el.desktop.offsetWidth, foot: window.innerHeight - this.wm.desk.h + this.subs.height }));
  }

  private bind() {
    this.root.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const closeToast = t.closest<HTMLElement>('[data-toast-close]');
      if (closeToast) {
        sound.play('ui.click');
        this.dismissToast(closeToast.closest<HTMLElement>('.toast')!);
        return;
      }
      const dicon = t.closest<HTMLElement>('[data-dicon]');
      // A tap opens a desktop icon on a phone: double-tapping is for zooming there.
      if (dicon && isMobile()) {
        this.openDesktopItem(dicon.dataset.dicon!);
        return;
      }
      if (dicon) {
        if (this.st.desktopSel !== dicon.dataset.dicon) sound.play('ui.select');
        this.st.desktopSel = dicon.dataset.dicon!;
        this.dirty = true;
        return;
      }
      const el = t.closest<HTMLElement>('[data-act]');
      if (!el || (el as HTMLButtonElement).disabled) return;
      const key = el.dataset.confirm;
      if (key && this.st.confirm !== key) {
        this.st.confirm = key;
        this.confirmTimer = 3;
        sound.play('ui.confirm');
        this.dirty = true;
        return;
      }
      this.st.confirm = null;
      // Actions play their own sounds; any that doesn't gets the plain click.
      const plays = sound.plays;
      const toast = el.closest<HTMLElement>('.toast');
      if (toast) this.dismissToast(toast);
      if (el.closest('#dialog')) this.closeDialog();
      this.run(el.dataset.act!, el.dataset, plays);
      // On a phone many apps' menus are a strip of tabs that scrolls sideways: bring the tapped one fully into view.
      const strip = isMobile() && el.closest<HTMLElement>(TAB_STRIPS);
      if (strip && strip.scrollWidth > strip.clientWidth) {
        const a = el.getBoundingClientRect();
        const b = strip.getBoundingClientRect();
        strip.scrollBy({ left: a.left + a.width / 2 - b.left - b.width / 2, behavior: 'smooth' });
      }
    });
    // Vmail's swipes end in the same actions as its buttons.
    bindMailTouch(this.el.windows, (name, data) => this.run(name, data));
    // Tapping the search box on a phone opens the search page (the tap itself brings the keyboard up).
    this.root.addEventListener('focusin', (e) => {
      if ((e.target as HTMLElement).dataset?.input !== 'mail-q' || !isMobile() || this.st.mailQ !== null) return;
      Object.assign(this.st, { mailQ: '', mailPick: [] });
      this.dirty = true;
    });

    // "What's this?": while picking, a click in the app explains what was clicked instead of doing it.
    this.root.addEventListener(
      'click',
      (e) => {
        const hit = this.pickTarget(e.target);
        if (!hit) return;
        e.preventDefault();
        e.stopPropagation();
        this.pickAt(hit.app, hit.body, e.target as Element);
      },
      true,
    );
    this.root.addEventListener(
      'pointerdown',
      (e) => {
        // No focus changes, text selection or dropdowns while picking.
        if (this.pickTarget(e.target)) e.preventDefault();
      },
      true,
    );
    this.root.addEventListener('pointermove', (e) => {
      if (this.st.helpPick) this.hoverAt(e.target);
    });

    this.root.addEventListener('dblclick', (e) => {
      const d = (e.target as HTMLElement).closest<HTMLElement>('[data-dicon]');
      if (d) this.openDesktopItem(d.dataset.dicon!);
    });

    this.root.addEventListener('change', (e) => {
      const el = e.target as HTMLSelectElement;
      if (el.dataset.change === 'move' || el.dataset.change === 'hire-venue' || el.dataset.change === 'bank-payee') sound.play('ui.select');
      if (el.dataset.change === 'move') this.result(this.game.moveCompanion(Number(el.dataset.id), Number(el.value)));
      else if (el.dataset.change === 'hire-venue') this.st.hireVenue[Number(el.dataset.id)] = Number(el.value);
      else if (el.dataset.change === 'bank-payee') {
        // A new payee brings their suggested amount, unless you've typed one of your own.
        const was = this.st.bankAmt.trim();
        const prev = this.st.bankPayee ? this.suggestAmount(this.st.bankPayee) : '';
        this.st.bankPayee = el.value;
        if (!was || was === prev) this.st.bankAmt = el.value ? this.suggestAmount(el.value) : '';
      }
      else if (el.dataset.change === 'music-seek') {
        // Dragging only moves the handle; letting go jumps there.
        music.seek(Number(el.value));
        this.st.musicSeek = null;
      }
      this.dirty = true;
    });

    this.root.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      const typed = ['start-q', 'mail-q', 'bank-amt', 'bank-memo', 'help-q'].includes(el.dataset.input ?? '');
      if (typed) sound.play('ui.type');
      if (el.dataset.input === 'start-q') this.st.startQuery = el.value;
      else if (el.dataset.input === 'mail-q') Object.assign(this.st, { mailQ: el.value || (isMobile() ? '' : null), mailSel: null });
      else if (el.dataset.input === 'speed') this.setSpeed(Number(el.value));
      else if (el.dataset.input === 'bank-amt') this.st.bankAmt = el.value;
      else if (el.dataset.input === 'bank-memo') this.st.bankMemo = el.value;
      else if (el.dataset.input === 'music-seek') this.st.musicSeek = Number(el.value);
      else if (el.dataset.input === 'music-vol') music.setVolume(Number(el.value));
      else if (el.dataset.input === 'snd-vol') this.setVolume(el.dataset.bus as Bus | 'master' | 'music', Number(el.value));
      else if (el.dataset.input === 'help-q') {
        this.st.helpQ = el.value;
        this.st.helpMiss = null;
      } else return;
      this.dirty = true;
    });

    // Clicking anywhere outside a flyout closes it, like the real thing.
    document.addEventListener(
      'pointerdown',
      (e) => {
        const t = e.target as HTMLElement;
        if (this.st.flyout && !t.closest('.fly, [data-flyout-toggle]')) {
          sound.play(this.st.flyout === 'start' ? 'os.start.close' : 'os.flyout.close');
          this.st.flyout = null;
          this.st.powerOpen = false;
          this.dirty = true;
        }
        if (this.st.desktopSel && !t.closest('[data-dicon]')) {
          this.st.desktopSel = null;
          this.dirty = true;
        }
      },
      true,
    );

    window.addEventListener('keydown', (e) => {
      // While an ending plays, its keys are the only ones.
      if (this.ending.key(e)) {
        e.preventDefault();
        return;
      }
      // F1 opens the help of the app in front, like Windows. Esc closes help before anything else.
      if (e.key === 'F1') {
        e.preventDefault();
        if (!this.dialog && !this.bsodOpen) {
          const was = this.st.help;
          this.helpForActive();
          if (this.st.help !== was) sound.play(this.st.help ? 'os.flyout.open' : 'os.flyout.close');
        }
        this.dirty = true;
        return;
      }
      if (e.key === 'Escape' && this.st.help && !this.dialog && !this.st.flyout) {
        if (this.st.helpPick) {
          this.st.helpPick = false;
          sound.play('ui.toggle.off');
        } else {
          this.closeHelp();
          sound.play('os.flyout.close');
        }
        this.hideHover();
        this.dirty = true;
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
        const box = e.target as HTMLInputElement;
        if (box.dataset.input === 'mail-q' && !e.isComposing && (e.key === 'Enter' || e.key === 'Escape')) {
          // Enter puts the phone's keyboard away; Esc leaves the search.
          if (e.key === 'Escape') this.st.mailQ = null;
          box.blur();
          this.dirty = true;
          return;
        }
        if (e.key === 'Escape' && this.st.flyout) {
          sound.play(this.st.flyout === 'start' ? 'os.start.close' : 'os.flyout.close');
          this.st.flyout = null;
          this.dirty = true;
        }
        return;
      }
      if (this.bsodOpen) return;
      if (!this.dialog && this.calls.key(e)) {
        e.preventDefault();
        this.dirty = true;
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!this.dialog) this.setSpeed(-1);
      } else if (e.key >= '1' && e.key <= '4') {
        this.setSpeed(Number(e.key));
      } else if (e.key === 'i' || e.key === 'I') {
        this.wm.taskbarClick('phone');
      } else if ((e.key === 'm' || e.key === 'M') && !this.dialog) {
        this.setMap(!this.st.mapOn);
      } else if (e.key === 'Enter' && this.dialog) {
        // Enter presses the dialog's main button ("Next day ›", "Begin"…).
        e.preventDefault();
        this.el.dialog.querySelector<HTMLElement>('button.primary')?.click();
      } else if (e.key === 'Enter' && this.st.desktopSel) {
        this.openDesktopItem(this.st.desktopSel);
      } else if (e.key === 'Escape') {
        if (this.dialog) return;
        if (this.st.xrOpen) {
          this.st.xrOpen = false;
        } else if (this.st.flyout) {
          sound.play(this.st.flyout === 'start' ? 'os.start.close' : 'os.flyout.close');
          this.st.flyout = null;
        } else if (this.visit) {
          this.leaveScene(true);
        } else {
          if (this.st.assigning) this.st.assigning = false;
          else if (this.st.chatOpen) this.st.chatOpen = null;
          else if (this.st.inquiryId !== null) this.st.inquiryId = null;
          else if (this.st.calSel !== null) this.st.calSel = null;
          else return;
          sound.play('ui.tab');
        }
      } else return;
      this.dirty = true;
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !this.game.state.gameOver) this.game.save();
    });
    window.addEventListener('resize', () => {
      this.dirty = true;
    });
  }

  // ---------------------------------------------------------------- actions

  /** Runs a player's action, with its own sound or the plain click. */
  private run(name: string, data: DOMStringMap, plays = sound.plays) {
    this.acting = true;
    try {
      this.act(name, data);
    } finally {
      this.acting = false;
    }
    if (sound.plays === plays) sound.play('ui.click');
    this.syncHold();
    this.dirty = true;
  }

  /** Back to the list; on a phone the email slides away first. */
  /** The transfer form's prefilled amount for a payee ('' when nobody's asking), kept within the balance. */
  private suggestAmount(payeeId: string): string {
    const n = suggestedAmount(this.game, payeeId);
    return n > 0 ? String(clampAmount(this.game, n)) : '';
  }

  private closeMail() {
    const done = () => {
      this.st.mailSel = null;
      this.dirty = true;
    };
    if (!isMobile() || !slideMailAway(this.wm.body('mail'), done)) done();
  }

  /** The emails an action is for: the one it names, or those ticked. */
  private mailsFor(id: number) {
    const ids = Number.isFinite(id) ? [id] : this.st.mailPick;
    return (this.game.state.mail ?? []).filter((m) => ids.includes(m.id));
  }

  private result(error: string | undefined, onOk?: () => void) {
    if (error) this.toast({ app: 'system', name: 'VelvetOS', title: t('That didn’t work'), body: error, tone: 'warn', sound: 'ui.error' });
    else onOk?.();
  }

  /** Changes the game speed (index into BALANCE.speeds; −1 pauses or resumes) with its sound. */
  private setSpeed(i: number) {
    const g = this.game;
    const was = g.speedIndex;
    if (i < 0) g.togglePause();
    else g.setSpeed(i);
    const now = g.speedIndex;
    if (now === was) return;
    sound.play(now === 0 ? 'os.pause' : was === 0 ? 'os.resume' : 'os.speed', { rate: now === 0 ? 1 : 0.85 + now * 0.1 });
  }

  /** A volume slider in Settings or Quick settings, with a sample of that channel while you drag. */
  private setVolume(which: Bus | 'master' | 'music', v: number) {
    if (which === 'music') music.setVolume(v);
    else sound.setLevel(which, v);
    const cue = which === 'music' ? undefined : VOLUME_PREVIEW[which];
    const now = performance.now();
    if (cue && now - this.previewAt > 180) {
      this.previewAt = now;
      sound.play(cue);
    }
  }

  private act(name: string, d: DOMStringMap) {
    const g = this.game;
    const s = g.state;
    const st = this.st;
    const city = s.currentCityId;
    const n = (k: string) => Number(d[k]);
    switch (name) {
      // ---- shell
      case 'flyout': {
        const f = d.f as FlyoutId;
        const was = st.flyout;
        st.flyout = st.flyout === f ? null : f;
        st.powerOpen = false;
        if (st.flyout) sound.play(st.flyout === 'start' ? 'os.start.open' : 'os.flyout.open');
        else sound.play(was === 'start' ? 'os.start.close' : 'os.flyout.close');
        if (st.flyout === 'notifications') this.unreadNotes = 0;
        if (st.flyout === 'start') {
          st.startQuery = '';
          this.saveInfo = this.describeSave();
          this.focusStart = true;
        }
        break;
      }
      case 'flyout-close':
        sound.play(st.flyout === 'start' ? 'os.start.close' : 'os.flyout.close');
        st.flyout = null;
        break;
      case 'power':
        st.powerOpen = !st.powerOpen;
        break;
      case 'tb-app':
        this.wm.taskbarClick(d.app as AppId);
        break;
      case 'open-app':
        this.leaveScene(true);
        this.openApp(d.app as AppId, d.tab);
        break;
      case 'scene':
        this.seeScene(d.key!, d.city);
        break;
      case 'scene-step': {
        const x = this.tags.step(n('by'));
        if (x) this.seeScene(x.key, x.city);
        break;
      }
      case 'scene-back':
        this.leaveScene(true);
        break;
      case 'speed':
        this.setSpeed(n('i'));
        break;
      case 'sleep':
        this.setSpeed(0);
        st.flyout = null;
        break;
      case 'city':
        if (d.city !== s.currentCityId) sound.play('os.desktop');
        this.selectCity(d.city!);
        st.flyout = null;
        break;
      case 'map':
        this.setMap(!st.mapOn);
        break;
      case 'unlock':
        this.result(g.unlockCity(d.city!), () => {
          sound.play('biz.expand');
          this.selectCity(d.city!);
          st.flyout = null;
        });
        break;
      case 'notes-clear':
        st.notifClearedAt = s.minute + 1;
        break;

      // ---- Keyring
      case 'prop-tab':
        st.propTab = d.t as UIState['propTab'];
        break;
      case 'lease':
        this.result(g.leaseVenue(city, n('lot'), d.type!), () => {
          sound.play('biz.lease');
          st.propTab = 'mine';
          this.scrollToLot = n('lot');
        });
        break;
      case 'giveup':
        this.result(g.giveUpVenue(n('id')), () => sound.play('biz.giveup'));
        break;
      case 'decor':
        this.result(g.upgradeDecor(n('id')), () => sound.play('biz.decor'));
        break;
      case 'clean':
        this.result(g.deepClean(n('id')), () => sound.play('biz.clean'));
        break;
      case 'focus-lot':
        this.focusLot(n('lot'), false);
        break;
      case 'lot':
        this.focusLot(n('lot'), true);
        break;

      // ---- Synergy HCM
      case 'hr-page':
        st.hrPage = d.p as UIState['hrPage'];
        st.hrPerson = null;
        break;
      case 'hr-person':
        st.hrPage = 'directory';
        st.hrPerson = n('id');
        break;
      case 'hr-back':
        st.hrPerson = null;
        break;
      case 'fire':
        this.result(g.fireCompanion(n('id')), () => sound.play('biz.fire'));
        break;
      case 'fire-staff':
        this.result(g.fireStaff(n('id')), () => sound.play('biz.fire'));
        break;
      case 'cut':
        this.result(g.adjustCut(n('id'), n('dir') > 0 ? 1 : -1));
        break;
      case 'bonus':
        this.result(g.giveBonus(n('id')), () => sound.play('biz.bonus'));
        break;
      case 'dayoff':
        this.result(g.giveDayOff(n('id')));
        break;
      case 'laylow': {
        const c = d.city ?? city;
        this.result(g.toggleLayLow(c), () => sound.play(s.cities[c].layLow ? 'biz.laylow' : 'ui.toggle.off'));
        break;
      }
      case 'autoscreen':
        this.result(g.toggleAutoScreen(city), () => sound.play(s.cities[city].autoScreen ? 'ui.toggle.on' : 'ui.toggle.off'));
        break;
      case 'lawyer':
        this.result(g.toggleLawyer(), () => sound.play(s.lawyer ? 'biz.lawyer' : 'ui.toggle.off'));
        break;

      // ---- Hirewire
      case 'hw-tab':
        st.hwTab = d.t as UIState['hwTab'];
        break;
      case 'hire': {
        const v = hireVenueFor(g, st, n('id'), 'companion');
        this.result(v === null ? t('No venue here has a free slot.') : g.hireCompanion(city, n('id'), v), () => sound.play('biz.hire'));
        break;
      }
      case 'hire-staff': {
        // Drivers work for the whole city: no venue to pick.
        if (s.cities[city].staffCandidates.find((x) => x.id === n('id'))?.role === 'driver') {
          this.result(g.hireStaff(city, n('id'), 0), () => sound.play('biz.hire'));
          break;
        }
        const v = hireVenueFor(g, st, n('id'), 'staff');
        this.result(v === null ? t('No venue here has room for more staff.') : g.hireStaff(city, n('id'), v), () => sound.play('biz.hire'));
        break;
      }
      case 'refresh-pool':
        this.result(g.refreshPool(city), () => sound.play('biz.refresh'));
        break;

      // ---- AdPilot
      case 'ad':
        this.result(g.toggleAd(city, d.platform!), () => sound.play(s.cities[city].ads[d.platform!] ? 'biz.ad' : 'ui.toggle.off'));
        break;

      // ---- Phone
      case 'phone-filter':
        st.phoneFilter = d.f as UIState['phoneFilter'];
        break;
      case 'open-inq': {
        const inq = s.inquiries.find((i) => i.id === n('id'));
        this.wm.open('phone');
        st.phoneBanner = null;
        if (!inq) break;
        inq.seen = true;
        st.inquiryId = inq.id;
        st.assigning = false;
        st.chatOpen = null;
        break;
      }
      case 'open-chat':
        this.wm.open('phone');
        st.phoneBanner = null;
        st.inquiryId = null;
        st.assigning = false;
        st.chatOpen = d.who as ChatId;
        break;
      case 'chat-reply':
        this.result(g.answerChat(d.who as ChatId, n('i')), () => sound.play('phone.send'));
        break;
      case 'back':
        st.inquiryId = null;
        st.assigning = false;
        st.chatOpen = null;
        break;
      case 'verify':
        this.result(g.verifyInquiry(n('id')), () => sound.play('phone.send'));
        break;
      case 'deposit':
        this.result(g.requestDeposit(n('id')), () => sound.play('phone.send'));
        break;
      case 'decline':
        this.lastThread = null;
        this.result(g.declineInquiry(n('id')), () => sound.play('phone.decline'));
        st.inquiryId = null;
        st.assigning = false;
        break;
      case 'assign':
        st.assigning = true;
        break;
      case 'unassign':
        st.assigning = false;
        break;
      case 'accept': {
        const inq = s.inquiries.find((i) => i.id === n('id'));
        const c = g.companion(n('c'));
        this.result(g.acceptInquiry(n('id'), n('c')), () => {
          this.lastThread = null;
          st.inquiryId = null;
          st.assigning = false;
          sound.play('phone.accept');
          if (inq && c) {
            this.toast({
              sound: null,
              app: 'calendar',
              name: t('Calendar'),
              title: t('Booking confirmed'),
              body: t('{client} with {name} · {time}', { client: inq.handle, name: c.name, time: fmtTime(inq.requestedStart) }),
              tone: 'good',
              act: 'open-app',
              data: { app: 'calendar' },
            });
          }
        });
        break;
      }

      // ---- Calendar
      case 'cal-today':
        st.calDay = null;
        break;
      case 'cal-nav': {
        const today = bizDay(g.minute);
        st.calDay = Math.max(1, (st.calDay ?? today) + n('d'));
        if (st.calDay === today) st.calDay = null;
        break;
      }
      case 'cal-goto':
        st.calDay = n('d') === bizDay(g.minute) ? null : n('d');
        break;
      case 'cal-view':
        st.calView = d.v as UIState['calView'];
        break;
      case 'cal-toggle': {
        const id = n('id');
        st.calHidden = st.calHidden.includes(id) ? st.calHidden.filter((x) => x !== id) : [...st.calHidden, id];
        break;
      }
      case 'cal-sel':
        st.calSel = n('id') || null;
        break;

      // ---- Cells & Event Viewer
      case 'cell':
        st.cellSel = d.ref!;
        break;
      case 'sheet':
        st.cellSheet = d.s as UIState['cellSheet'];
        st.cellSel = 'A1';
        break;
      case 'ev-log':
        st.evLog = d.log!;
        st.evSel = null;
        break;
      case 'ev-sel':
        st.evSel = d.k!;
        break;

      // ---- The Nightly Herald
      case 'news-open': {
        const a = s.news?.find((x) => x.id === n('id'));
        this.wm.open('news');
        sound.play('news.page');
        if (a) {
          a.read = true;
          st.newsSel = a.id;
          this.newsToTop = true;
        }
        break;
      }
      case 'news-back':
        st.newsSel = null;
        this.newsToTop = true;
        break;
      case 'news-section':
        st.newsSection = d.s as UIState['newsSection'];
        st.newsSel = null;
        this.newsToTop = true;
        break;
      case 'news-city':
        st.newsCity = st.newsCity === 'all' ? 'city' : 'all';
        st.newsSel = null;
        break;
      // ---- Vmail
      case 'mail-folder':
        Object.assign(st, { mailFolder: d.f!, mailSel: null, mailQ: null, mailDrawer: false, mailPick: [] });
        break;
      case 'mail-tab':
        Object.assign(st, { mailTab: d.t, mailFolder: 'inbox', mailSel: null, mailQ: null, mailDrawer: false, mailPick: [] });
        break;
      case 'mail-drawer':
        st.mailDrawer = d.on === '1';
        break;
      case 'mail-search-off':
        st.mailQ = null;
        (document.activeElement as HTMLElement | null)?.blur?.();
        break;
      case 'mail-search-clear':
        st.mailQ = '';
        this.wm.body('mail')?.querySelector<HTMLElement>('[data-input="mail-q"]')?.focus();
        break;
      case 'mail-pick':
        st.mailPick = st.mailPick.includes(n('id')) ? st.mailPick.filter((x) => x !== n('id')) : [...st.mailPick, n('id')];
        break;
      case 'mail-pick-off':
        st.mailPick = [];
        break;
      case 'mail-archive': {
        const to = d.to !== '0';
        const list = this.mailsFor(n('id')).filter((m) => !!m.archived !== to);
        for (const m of list) m.archived = to;
        if (list.length) {
          const text = to ? t('{n} archived', { n: list.length }) : t('{n} moved to Inbox', { n: list.length });
          st.mailSnack = { text, ids: list.map((m) => m.id), archived: to };
          clearTimeout(this.snackTimer);
          this.snackTimer = window.setTimeout(() => {
            st.mailSnack = null;
            this.dirty = true;
          }, 5000);
        }
        st.mailPick = [];
        if (st.mailSel !== null && st.mailSel === n('id')) this.closeMail();
        break;
      }
      case 'mail-undo':
        for (const m of s.mail ?? []) if (st.mailSnack?.ids.includes(m.id)) m.archived = !st.mailSnack.archived;
        st.mailSnack = null;
        break;
      case 'mail-read': {
        for (const m of this.mailsFor(n('id'))) m.read = d.to === '1';
        st.mailPick = [];
        // Marking the open email unread puts it back in the list, as mail apps do.
        if (d.to === '0' && st.mailSel !== null && st.mailSel === n('id')) this.closeMail();
        break;
      }
      case 'mail-star-picked': {
        const list = this.mailsFor(NaN);
        const on = list.some((m) => !m.starred);
        for (const m of list) m.starred = on;
        st.mailPick = [];
        sound.play(on ? 'ui.toggle.on' : 'ui.toggle.off');
        break;
      }
      case 'mail-to-reply': {
        const body = this.wm.body('mail');
        const at = body?.querySelector<HTMLElement>('.gm-smart');
        body?.querySelector('.gm-thread')?.scrollTo({ top: at ? at.offsetTop - 12 : 0, behavior: 'smooth' });
        break;
      }
      case 'mail-open': {
        const m = s.mail?.find((x) => x.id === n('id'));
        this.wm.open('mail');
        if (m) {
          m.read = true;
          Object.assign(st, { mailSel: m.id, mailDrawer: false, mailPick: [] });
          (document.activeElement as HTMLElement | null)?.blur?.();
        }
        break;
      }
      case 'mail-back':
        // A swipe has already slid it away.
        if (d.now) st.mailSel = null;
        else this.closeMail();
        break;
      case 'mail-star': {
        const m = s.mail?.find((x) => x.id === n('id'));
        if (m) m.starred = !m.starred;
        sound.play(m?.starred ? 'ui.toggle.on' : 'ui.toggle.off');
        break;
      }
      case 'mail-reply': {
        const m = s.mail?.find((x) => x.id === n('id'));
        const label = m?.replies?.[n('i')]?.label ?? '';
        this.result(g.replyMail(n('id'), n('i')), () => {
          sound.play('mail.send');
          if (m) this.toast({ app: 'mail', name: 'Vmail', title: t('Reply sent'), body: t('To {name}: “{reply}”', { name: m.from, reply: label }), sound: null });
        });
        break;
      }

      // ---- Liberty Crest Bank
      case 'bank-tab':
        st.bankTab = d.t as UIState['bankTab'];
        if (st.bankStep === 'done') Object.assign(st, { bankStep: 'form', bankReceipt: null });
        break;
      case 'bank-filter':
        st.bankFilter = d.f as UIState['bankFilter'];
        break;
      case 'bank-pay':
        this.wm.open('bank');
        Object.assign(st, {
          bankTab: 'transfer',
          bankStep: 'form',
          bankReceipt: null,
          bankPayee: d.payee ?? '',
          bankAmt: d.amount ? String(clampAmount(g, Number(d.amount))) : d.payee ? this.suggestAmount(d.payee) : '',
          bankMemo: d.memo ?? '',
        });
        break;
      case 'bank-amt-set':
        st.bankAmt = d.amount ?? '';
        break;
      case 'bank-amt-step':
        st.bankAmt = String(nudgeAmount(g, st.bankPayee, Number(st.bankAmt) || 0, Number(d.dir)));
        break;
      case 'bank-review':
        st.bankStep = 'review';
        break;
      case 'bank-edit':
        st.bankStep = 'form';
        break;
      case 'bank-send': {
        const to = payeeList(g).find((p) => p.id === st.bankPayee);
        const amount = Math.round(Number(st.bankAmt));
        const memo = st.bankMemo.trim();
        this.result(g.transfer(st.bankPayee, amount, memo), () => {
          sound.play('bank.sent');
          const conf = `LC-${dayOf(s.minute)}${String(s.minute % 1440).padStart(4, '0')}-${String(s.nextId % 10000).padStart(4, '0')}`;
          Object.assign(st, { bankStep: 'done', bankReceipt: { conf, amount, to: to?.name ?? '', memo, balance: s.cash }, bankAmt: '', bankMemo: '' });
        });
        break;
      }
      case 'bank-new':
        Object.assign(st, { bankStep: 'form', bankReceipt: null, bankPayee: '', bankAmt: '', bankMemo: '' });
        break;

      case 'news-read-all':
        for (const a of s.news ?? []) a.read = true;
        break;

      // ---- Casebook
      case 'nb-page':
        st.nbPage = d.p as UIState['nbPage'];
        break;
      case 'ending-replay':
        if (s.plot?.ending) this.ending.play(s.plot.ending, true);
        break;
      case 'xr-open':
        st.xrOpen = true;
        sound.play('os.dialog');
        break;
      case 'xr-later':
        st.xrOpen = false;
        break;
      case 'xr-choose':
        this.result(g.chooseExit(d.id!), () => {
          st.xrOpen = false;
          sound.play('story.choice');
          const midnight = s.plot!.exit!.due % 1440 === 0;
          this.subs.push([midnight ? t('Friday at midnight, it’s over. One way or another.') : t('Tomorrow at dusk, it’s over. One way or another.')]);
        });
        break;

      // ---- Encore
      case 'music-play':
        // A track's row plays it, or pauses it while it's playing; the unlock toast also opens Encore.
        if (d.open) this.wm.open('music');
        if (music.current === d.id && music.playing && !d.open) music.pause();
        else music.play(d.id!);
        break;
      case 'music-toggle':
        music.toggle();
        break;
      case 'music-prev':
        music.prev();
        break;
      case 'music-next':
        music.next();
        break;
      case 'music-repeat':
        music.cycleRepeat();
        break;
      case 'music-mute':
        music.toggleMute();
        break;
      case 'music-ver':
        music.setVersion(d.id!, d.v ?? '');
        sound.play('ui.tab');
        break;
      case 'music-auto':
        music.setAutoplay(!music.autoplay);
        sound.play(music.autoplay ? 'ui.toggle.on' : 'ui.toggle.off');
        break;

      // ---- Settings
      case 'set-page':
        st.setPage = d.p as UIState['setPage'];
        break;
      case 'rel-sel':
        st.relSel = d.id || null;
        break;
      case 'rel-open':
        this.leaveScene(true);
        this.wm.open('relations');
        st.relSel = d.id || null;
        break;
      case 'favor-ask':
        this.result(g.askFavor(d.id!));
        break;
      case 'subs-on':
        this.subs.set({ on: d.on === '1' });
        st.subs = this.subs.settings;
        sound.play(d.on === '1' ? 'ui.toggle.on' : 'ui.toggle.off');
        break;
      case 'snd-mute':
        sound.toggleMute();
        sound.play(sound.prefs.muted ? 'ui.toggle.off' : 'ui.toggle.on');
        break;
      case 'snd-pref': {
        const k = d.k as 'bgMute' | 'tones' | 'monitor';
        sound.setPref(k, !sound.prefs[k]);
        sound.play(sound.prefs[k] ? 'ui.toggle.on' : 'ui.toggle.off');
        break;
      }
      case 'subs-size':
        this.subs.set({ size: d.size as SubSize });
        st.subs = this.subs.settings;
        this.calls.setSize(this.subs.settings.size);
        break;
      case 'set-look':
        st.look = d.look as Look;
        this.world.look = st.look;
        saveLook(st.look);
        break;
      case 'set-locale':
        if (d.code && d.code !== getLocale()) void setLocale(d.code as LocaleCode);
        break;

      // ---- Help pane
      case 'help':
        this.openHelp(d.app as AppId);
        sound.play(st.help ? 'os.flyout.open' : 'os.flyout.close');
        break;
      case 'help-close':
        this.closeHelp();
        sound.play('os.flyout.close');
        break;
      case 'help-topic':
        st.helpTopic = st.helpTopic === d.t ? null : (d.t ?? null);
        st.helpMiss = null;
        break;
      case 'help-pick':
        st.helpPick = !st.helpPick;
        st.helpMiss = null;
        this.hideHover();
        sound.play(st.helpPick ? 'ui.toggle.on' : 'ui.toggle.off');
        break;
      case 'help-show':
        this.showMe(d.t ?? '');
        sound.play(st.helpMiss === (d.t ?? '') ? 'ui.error' : 'os.highlight');
        break;

      // ---- dialogs & system
      case 'choice':
        sound.play('story.choice');
        g.resolveChoice(n('id'), n('opt'));
        break;
      case 'save': {
        const ok = g.save();
        this.toast({
          sound: ok ? 'os.save' : 'ui.error',
          app: 'system',
          name: 'VelvetOS',
          title: ok ? t('Game saved') : t('Couldn’t save'),
          body: ok ? t('Saved at {time}, Day {day}.', { time: fmtTime(s.minute), day: g.day }) : t('Browser storage is unavailable.'),
          tone: ok ? 'good' : 'bad',
        });
        st.flyout = null;
        break;
      }
      case 'load': {
        st.flyout = null;
        const saved = loadGame();
        if (saved) {
          sound.play('os.load');
          g.load(saved);
        } else this.toast({ app: 'system', name: 'VelvetOS', title: t('No save found'), tone: 'warn', sound: 'ui.error' });
        break;
      }
      case 'new-game-ask':
        st.flyout = null;
        this.showDialog({
          title: t('Restart and start a new game?'),
          body: `<p>${t('Your current empire and its save will be lost.')}</p>`,
          tone: 'bad',
          buttons: [
            { label: t('Restart'), act: 'new-game', primary: true },
            { label: t('Cancel'), act: 'dialog-close' },
          ],
        });
        break;
      case 'new-game':
        sound.play('os.load');
        deleteSave();
        g.newGame();
        break;
      case 'walk-away-ask':
        st.flyout = null;
        st.powerOpen = false;
        this.showDialog({
          title: t('Walk away?'),
          body: `<p>${t('Wipe everything, leave the keys on the desk and take the last train out with {cash}. Your story ends here, and this game with it.', { cash: fmtMoney(Math.max(0, s.cash)) })}</p>`,
          tone: 'bad',
          buttons: [
            { label: t('Walk away'), act: 'walk-away', primary: true },
            { label: t('Stay'), act: 'dialog-close' },
          ],
        });
        break;
      case 'walk-away':
        g.walkAway();
        break;
      case 'sign-out': {
        // Back to the title screen, which is where the page starts (once the sign-out sound has played).
        if (!s.gameOver) g.save();
        const len = sound.play('os.signout');
        sound.fadeOut(Math.min(1.6, len));
        setTimeout(() => location.reload(), Math.min(1600, len * 1000));
        break;
      }
      case 'howto':
        st.flyout = null;
        this.showWelcome();
        break;
      default:
        break;
    }
    if (TAB_ACTS.has(name)) sound.play('ui.tab');
    else if (SELECT_ACTS.has(name)) sound.play('ui.select');
  }

  private openApp(id: AppId, tab?: string) {
    if (id === 'hirewire' && (tab === 'companions' || tab === 'staff')) this.st.hwTab = tab;
    this.wm.open(id);
    this.st.flyout = null;
  }

  private openDesktopItem(id: string) {
    this.st.desktopSel = null;
    if (id === 'shredder') {
      this.showDialog({
        title: t('Shredder'),
        body: `<p>${t('The shredder is empty.')}</p><p class="muted">${t('Declined inquiries are destroyed immediately — no paper trail, nothing to restore.')}</p>`,
      });
    } else if (id in APPS) this.openApp(id as AppId);
    this.dirty = true;
  }

  private describeSave(): string {
    const sv = loadGame();
    return sv ? t('Autosave · Day {day}, {time}', { day: dayOf(sv.minute), time: fmtTime(sv.minute) }) : t('No save yet');
  }

  private selectCity(id: string) {
    this.leaveScene(false);
    this.game.setCity(id);
    this.world.setCity(id);
    this.world.syncLots(this.game);
    this.rebuildLabels();
    this.streetLabels.setCity(getPlan(id));
    if (this.st.mapOn) {
      this.map.setCity(id);
      this.map.open(getPlan(id).start);
    }
    Object.assign(this.st, { focusLot: null, hrPerson: null, calSel: null, calDay: null, calHidden: [] });
    this.dirty = true;
  }

  /** Swaps between the streets and the paper City plan, with a crossfade and a camera flight. */
  private setMap(on: boolean, at?: Pt) {
    if (on === this.st.mapOn) return;
    if (on) this.leaveScene(false);
    this.st.mapOn = on;
    clearTimeout(this.mapTimer);
    sound.play(on ? 'map.open' : 'map.close');
    sound.mix('map', on);
    if (on) {
      const t = this.world.controls.target;
      this.map.setCity(this.game.state.currentCityId);
      this.map.open({ x: t.x, y: t.z });
      this.world.liftOff();
      // Stop drawing the streets once the paper covers them.
      this.mapTimer = window.setTimeout(() => {
        if (this.st.mapOn) this.world.paused = true;
      }, 700);
    } else {
      const c = at ?? this.map.center;
      this.world.paused = false;
      this.world.landAt(c.x, c.y);
      this.map.close();
    }
    this.dirty = true;
  }

  /** Goes down into the street for a look at what's going on there (`key`: sim/scenes.ts). Windows step aside. */
  private seeScene(key: string, city = cityOf(this.game, key)) {
    const x = city ? sceneByKey(this.game, city, key) : undefined;
    if (!city || !x) {
      this.toast({ app: 'street', name: t('On the street'), title: t('You missed it'), body: t('It’s over. The street goes back to minding its own business.') });
      return;
    }
    const visit = this.visit ?? { city: this.world.view.id, windows: [], map: this.st.mapOn };
    this.visit = null;
    this.st.flyout = null;
    visit.windows.push(...this.wm.stepAside());
    if (city !== this.world.view.id) this.selectCity(city);
    if (this.st.mapOn) this.setMap(false, whereIs(getPlan(city), x) ?? undefined);
    else sound.play('map.close');
    this.visit = visit;
    this.tags.show(x);
    this.world.watch(key, this.game, this.tags.cover);
    this.dirty = true;
  }

  /** Done looking. `back`: the camera, the windows and the map go back to how they were. */
  private leaveScene(back: boolean) {
    const visit = this.visit;
    if (!visit) return;
    this.visit = null;
    this.tags.close();
    this.world.unwatch(back);
    if (back) {
      if (visit.city !== this.world.view.id) this.selectCity(visit.city);
      if (visit.map) this.setMap(true);
      this.wm.comeBack(visit.windows);
    }
    this.dirty = true;
  }

  private focusLot(lot: number, openApp: boolean) {
    this.st.focusLot = lot;
    this.world.focusLot(lot);
    if (openApp) {
      this.st.propTab = this.game.venueAt(this.game.state.currentCityId, lot) ? 'mine' : 'lease';
      this.wm.open('properties');
      this.scrollToLot = lot;
    }
    this.dirty = true;
  }

  private onLotClick(lot: number | null) {
    if (lot === null) this.st.focusLot = null;
    else {
      sound.play('ui.select');
      this.focusLot(lot, true);
    }
    this.dirty = true;
  }

  // ----------------------------------------------------------------- events

  private onGame(e: GameEvent) {
    const here = (cityId: string) => cityId === this.world.view.id;
    switch (e.type) {
      case 'changed':
        this.dirty = true;
        this.lotsDirty = true;
        this.tags.stale = true;
        break;
      case 'reset':
        this.onReset();
        break;
      case 'toast':
        this.gameToast(e.kind, e.text, e.scene);
        break;
      case 'scene':
        this.onScene(e.city, e.key);
        break;
      case 'money':
        if (here(e.cityId)) {
          if (this.st.mapOn) {
            this.map.money(e.lot, e.amount);
            sound.play('map.money');
          } else {
            this.world.payout(e.lot, e.amount);
            this.moneyPop(e.lot, e.amount);
          }
        }
        break;
      case 'arrive':
        if (here(e.cityId) && !this.st.mapOn) this.world.spawnClient(e.lot, e.kind);
        break;
      case 'police':
        // The cars turn up by themselves, in the streets (render/scenes) and on the map (sceneMarks.ts).
        if (here(e.cityId) && this.st.mapOn) sound.play('map.police');
        break;
      case 'modal':
        this.showDialog({
          title: tx(e.title),
          body: tx(e.body),
          tone: e.tone,
          variant: /sting|raid|violent/i.test(enText(e.title)) ? 'security' : 'default',
          buttons: e.scene
            ? [
                { label: t('OK'), act: 'dialog-close' },
                { label: t('See the street'), act: 'scene', data: { key: e.scene }, primary: true },
              ]
            : undefined,
        });
        break;
      case 'inquiry':
        this.onInquiry(e.cityId);
        break;
      case 'news':
        this.onNews(e.id);
        break;
      case 'mail':
        this.onMail(e.id);
        break;
      case 'text':
        this.onText(e.who, e.id);
        break;
      case 'tx':
        this.dirty = true;
        break;
      case 'dayEnd':
        this.showReport(e.report);
        break;
      case 'chapter':
        this.showChapterCard(e.id);
        break;
      case 'ending':
        this.showEnding(e.id);
        break;
      case 'track':
        this.onTrack(e.id);
        break;
      case 'thought':
        this.subs.push(e.lines);
        sound.play('story.thought');
        break;
      case 'met':
        this.onMet(e.id);
        break;
      case 'tie':
        this.onTie(e.id);
        break;
      case 'call':
        this.calls.ring(e.id);
        this.syncHold();
        break;
      case 'crossroads':
        this.st.xrOpen = true;
        sound.play('story.chapter');
        this.syncHold();
        this.dirty = true;
        break;
      case 'objective':
        this.dirty = true;
        this.toast({
          app: 'casebook',
          name: 'Casebook',
          title: e.status === 'done' ? t('Objective complete') : t('Objective failed'),
          body: t(e.text),
          tone: e.status === 'done' ? 'good' : 'warn',
          sound: e.status === 'done' ? 'story.done' : 'story.failed',
          act: 'open-app',
          data: { app: 'casebook' },
        });
        break;
      case 'gameover':
        this.showBsod(e.reason);
        break;
      default:
        break;
    }
  }

  private onInquiry(cityId: string) {
    const s = this.game.state;
    const inq = [...s.inquiries].reverse().find((i) => i.cityId === cityId);
    if (!inq || inq.pendingAction === 'auto') return;
    this.dirty = true;
    const full = inquiryText(inq);
    const text = full.length > 90 ? `${full.slice(0, 88)}…` : full;
    if (this.wm.isVisible('phone')) {
      if (this.st.inquiryId !== null || this.st.chatOpen) this.phoneBanner({ id: inq.id, handle: clientName(inq), text });
      sound.play('phone.banner');
      return;
    }
    const mt = this.msgToast;
    if (mt && mt.el.isConnected && !mt.el.classList.contains('out')) {
      sound.play('phone.message');
      mt.count++;
      mt.el.querySelector('.t-b b')!.textContent = t('{n, plural, one {# new message} other {# new messages}}', { n: mt.count });
      mt.el.querySelector('.t-b p')!.textContent = `${clientName(inq)}: ${text}`;
      mt.el.dataset.act = 'open-app';
      mt.el.dataset.app = 'phone';
      delete mt.el.dataset.id;
      this.armToast(mt.el, 6000);
    } else {
      const el = this.toast({ app: 'phone', name: t('Messages'), title: clientName(inq), body: text, act: 'open-inq', data: { id: inq.id }, sound: 'phone.message' });
      this.msgToast = { el, count: 1 };
    }
  }

  /** A text from your wife or Ruby: a banner on the phone (unless that chat is open), or a toast when the phone is hidden. */
  private onText(chat: ChatId, id: number) {
    this.dirty = true;
    const m = chatState(this.game.state, chat)?.thread.find((x) => x.id === id);
    if (!m) return;
    const full = tx(m.text);
    const text = full.length > 90 ? `${full.slice(0, 88)}…` : full;
    const who = chatName(this.game, chat);
    sound.play(chat === 'wife' ? 'phone.wife' : 'phone.message');
    if (this.wm.isVisible('phone')) {
      if (this.st.chatOpen !== chat) this.phoneBanner({ id: 0, handle: who, text, chat });
      return;
    }
    // She often sends a few messages in a row: one toast that shows the newest.
    const ct = this.chatToast[chat];
    if (ct && ct.isConnected && !ct.classList.contains('out')) {
      ct.querySelector('.t-b p')!.textContent = text;
      this.armToast(ct, 6000);
    } else {
      this.chatToast[chat] = this.toast({ app: 'phone', name: t('Messages'), title: who, body: text, act: 'open-chat', data: { who: chat }, sound: null });
    }
  }

  /** The story is waiting at the Crossroads for you to choose a way out. */
  private atCrossroads(): boolean {
    const p = this.game.state.plot;
    return !!p && p.crossroads !== undefined && !p.exit && !p.ending && !this.game.state.gameOver;
  }

  /** A call ended: the game applies the answer; a call that rang out leaves a “missed call”. */
  private onCallEnd(id: string, choice: number, missed: boolean) {
    this.game.endCall(id, choice);
    this.syncHold();
    this.dirty = true;
    const from = CALL_BY_ID.get(id)?.from;
    const p = from ? person(from) : undefined;
    if (missed && p) this.toast({ app: 'phone', name: t('Phone'), title: t('Missed call'), body: personName(p), tone: 'warn' });
  }

  /** You met someone: a toast that opens their profile on the Relationships map. */
  private onMet(id: string) {
    const p = person(id);
    this.dirty = true;
    if (!p) return;
    const role = p.role ? t(p.role, { company: WIFE.company }) : '';
    this.toast({
      app: 'relations',
      name: t('Relationships'),
      title: t('New contact: {name}', { name: personName(p) }),
      body: role,
      act: 'rel-open',
      data: { id },
      sound: 'story.contact',
    });
  }

  /** You learned how two people are connected. */
  private onTie(id: string) {
    const x = TIES.find((y) => y.id === id);
    const a = x && person(x.from);
    const b = x && person(x.to);
    this.dirty = true;
    if (!x || !a || !b) return;
    this.toast({
      app: 'relations',
      name: t('Relationships'),
      title: t('New connection'),
      body: t('{from} → {label} → {to}', { from: personName(a), label: t(x.label), to: personName(b) }),
      act: 'rel-open',
      data: { id: x.from },
      sound: 'story.tie',
    });
  }

  /** A soundtrack track unlocked: tag it "New" in Encore and offer to play it. */
  private onTrack(id: string) {
    const tr = TRACK_BY_ID.get(id);
    if (!tr) return;
    if (!this.st.musicNew.includes(id)) this.st.musicNew.push(id);
    this.dirty = true;
    this.toast({
      app: 'music',
      name: 'Encore',
      title: t('New song unlocked'),
      body: t('“{title}” is in your library now. Click to play it.', { title: tr.title }),
      tone: 'good',
      act: 'music-play',
      data: { id, open: 1 },
      sound: 'music.unlock',
    });
  }

  /** Stories that affect the game get a breaking-news toast; fluff just lands on the front page. */
  private onNews(id: number) {
    const a = this.game.state.news?.find((x) => x.id === id);
    this.dirty = true;
    if (!a || !a.impact.length) return;
    this.toast({
      app: 'news',
      name: 'The Nightly Herald',
      title: a.tone === 'bad' ? t('Breaking · {section}', { section: t(a.category) }) : t(a.category),
      body: tx(a.headline),
      tone: a.tone === 'bad' ? 'bad' : a.tone === 'mixed' ? 'warn' : 'good',
      act: 'news-open',
      data: { id: a.id },
      sound: a.tone === 'bad' ? 'news.breaking' : 'news.new',
    });
  }

  /** Something of the story is happening out there. */
  private onScene(city: string, key: string) {
    const x = sceneByKey(this.game, city, key);
    if (!x) return;
    const { title, text } = sceneText(x), tone = SCENES[x.kind].tone, scene = { key, city };
    this.toast({ app: 'street', name: t('On the street'), title: tx(title), body: tx(text), tone: tone === 'info' ? undefined : tone, act: 'scene', data: scene, scene });
  }

  /** New mail toasts like a desktop mail client — but only for Primary mail and bank alerts. */
  private onMail(id: number) {
    const m = this.game.state.mail?.find((x) => x.id === id);
    this.dirty = true;
    if (!m || (m.tab !== 'primary' && !/^Alert/.test(enText(m.subject)))) return;
    this.toast({
      app: 'mail',
      name: 'Vmail',
      title: m.from,
      body: tx(m.subject),
      tone: m.replies?.length || m.payment ? 'warn' : undefined,
      act: 'mail-open',
      data: { id: m.id },
      sound: 'mail.new',
    });
  }

  private phoneBanner(b: PhoneBanner) {
    this.st.phoneBanner = b;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => {
      this.st.phoneBanner = null;
      this.dirty = true;
    }, 4200);
    this.dirty = true;
  }

  private onReset() {
    this.dialogs = [];
    this.dialog = null;
    this.el.dialog.classList.remove('open');
    this.el.dialog.innerHTML = '';
    this.bsodOpen = false;
    this.el.bsod.hidden = true;
    this.el.bsod.innerHTML = '';
    sound.mix('dialog', false);
    sound.mix('bsod', false);
    if (this.st.help) this.dropPane(this.st.help);
    Object.assign(this.st, {
      inquiryId: null,
      assigning: false,
      chatOpen: null,
      focusLot: null,
      confirm: null,
      flyout: null,
      hrPerson: null,
      calSel: null,
      calDay: null,
      calHidden: [],
      phoneBanner: null,
      notifClearedAt: 0,
      hireVenue: {},
      evSel: null,
      newsSel: null,
      help: null,
      helpTopic: null,
      helpQ: '',
      helpPick: false,
      helpMiss: null,
      helpPeek: false,
      musicNew: [],
      musicSeek: null,
      relSel: null,
      relSince: 0,
    });
    // A different save may not have unlocked the song that's playing.
    music.sync();
    this.hideHover();
    this.subs.clear();
    this.calls.clear();
    this.ending.clear();
    this.endingNext = null;
    this.st.xrOpen = this.atCrossroads();
    if (this.game.state.calls?.active) this.calls.ring(this.game.state.calls.active);
    this.lastThread = null;
    this.unreadNotes = 0;
    this.leaveScene(false);
    // A new or loaded game starts down on the streets.
    if (this.st.mapOn) this.setMap(false);
    this.world.setCity(this.game.state.currentCityId);
    this.world.syncLots(this.game);
    this.rebuildLabels();
    this.streetLabels.setCity(getPlan(this.game.state.currentCityId));
    this.syncHold();
    this.dirty = true;
    if (!this.game.state.seenIntro) this.showWelcome();
    this.showStoryCard();
  }

  // ------------------------------------------------------------------ frame

  /** The player has a client's conversation open on screen. */
  private get reading(): boolean {
    if (!this.wm.isVisible('phone')) return false;
    if (this.st.chatOpen) return !homeTyping(this.game, this.st.chatOpen);
    const id = this.st.inquiryId;
    if (id === null) return false;
    const inq = this.game.state.inquiries.find((i) => i.id === id);
    // While an ID check, deposit or front-desk screening is under way the clock runs, so the answer can arrive.
    return !!inq && !inq.pendingAction;
  }

  /** You're looking at a street scene (and haven't moved on by taking the camera). */
  private get watching(): boolean {
    return !!this.visit && this.world.attending;
  }

  /** Time stands still for dialogs, the blue screen, phone calls, and while you read a client's messages or look at a street scene. */
  private syncHold() {
    const held = !!this.dialog || this.bsodOpen || this.reading || this.watching || this.calls.active || this.ending.active || this.st.xrOpen;
    if (this.game.held !== held) {
      this.game.held = held;
      this.dirty = true;
    }
  }

  frame(dt: number) {
    this.syncHold();
    sound.update(dt);
    this.ambience();
    // Thoughts wait while a dialog or the blue screen covers the city, a call is on, or a scene's caption has their place.
    this.subs.update(dt, !!this.dialog || this.bsodOpen || this.calls.active || !!this.visit);
    this.calls.update(dt, !!this.dialog || this.bsodOpen);
    if (this.endingNext && !this.calls.active) {
      const id = this.endingNext;
      this.endingNext = null;
      this.showEnding(id);
    }
    this.ending.update(dt);
    if (this.lotsDirty) {
      this.world.syncLots(this.game);
      this.lotsDirty = false;
    }
    if (this.st.mapOn) this.map.update();
    else {
      this.updateLabels();
      this.streetLabels.update();
    }
    // Nobody drives up behind a dialog.
    this.world.stage.covered = !!this.dialog || this.bsodOpen || this.ending.active || this.st.xrOpen;
    this.tags.update(dt, this.world.stage.covered);
    this.billCard.update();
    if (this.confirmTimer > 0) {
      this.confirmTimer -= dt;
      if (this.confirmTimer <= 0) {
        this.st.confirm = null;
        this.dirty = true;
      }
    }
    const now = performance.now();
    // The clock and the music's seek bar both move on their own.
    const running = (this.game.speed > 0 && !this.game.held) || music.playing;
    if (this.dirty || (running && now - this.lastRender > 250)) {
      this.render();
      this.lastRender = now;
      this.dirty = false;
    }
  }

  /** Feeds the city's background sound what the player sees and how tense things are. */
  private ambience() {
    const cs = this.game.state.cities[this.world.view.id];
    const thr = BALANCE.raidHeatThreshold;
    const tension = cs?.unlocked && !cs.layLow ? Math.min(1, Math.max(0, (cs.heat - thr * 0.6) / (thr * 0.4))) : 0;
    this.amb.update({ night: this.world.nightness, high: this.world.zoom, map: this.st.mapOn, water: this.world.view.theme.water, tension });
  }

  private render() {
    const s = this.game.state;
    const st = this.st;
    const ctx = this.ctx;

    // The open conversation disappeared (expired, withdrew, auto-screened…): tell the player.
    if (st.inquiryId !== null && !s.inquiries.some((i) => i.id === st.inquiryId)) {
      const lt = this.lastThread;
      if (lt && lt.id === st.inquiryId) {
        // The log line that removed the conversation starts with the client's handle (in English).
        const entry = [...s.log].reverse().find((e) => enText(e.text).startsWith(lt.handle) && s.minute - e.minute < 90);
        const note = entry && typeof entry.text === 'object' ? entry.text.p?.note : undefined;
        const said = note !== undefined ? tx(note as Text) : entry ? enText(entry.text).slice(lt.handle.length).trim() : t('didn’t hear back in time and moved on.');
        this.phoneBanner({ id: 0, handle: lt.handle, text: said.charAt(0).toUpperCase() + said.slice(1) });
        sound.play('phone.banner');
      }
      st.inquiryId = null;
      st.assigning = false;
    }
    if (st.inquiryId !== null) {
      const open = s.inquiries.find((i) => i.id === st.inquiryId)!;
      if (this.wm.isVisible('phone')) open.seen = true;
      this.lastThread = { id: open.id, handle: open.handle };
    } else this.lastThread = null;
    if (st.chatOpen && this.wm.isVisible('phone')) markHomeSeen(this.game, st.chatOpen);

    // Help belongs to its window: closing the window closes the help.
    if (st.help && !this.wm.isOpen(st.help)) this.closeHelp();
    for (const id of ALL_APPS) {
      const body = this.wm.body(id);
      if (!body) continue;
      this.wm.setTitle(id, APPS[id].title(ctx));
      // The phone draws its help as a sheet inside the screen; other apps dock the pane on the right
      // (or lay it over the app when the window is narrow).
      const pane = st.help === id && id !== 'phone';
      patch(body, APPS[id].render(ctx) + (pane ? helpPane(ctx, id, appName(id)) : ''));
      const narrow = body.clientWidth < 860;
      body.classList.toggle('has-help', pane && !narrow);
      body.classList.toggle('help-over', pane && narrow);
      body.classList.toggle('help-pick', st.help === id && st.helpPick);
    }
    this.afterPatch();

    // The Relationships map: what changed since you last looked is marked new; its dot clears while it's on screen.
    const relShown = this.wm.isVisible('relations');
    if (s.relations) {
      if (relShown && !this.relShown) st.relSince = s.relations.seen;
      if (relShown) s.relations.seen = s.minute;
    }
    this.relShown = relShown;
    // The bank's activity dot clears while the bank is on screen.
    if (this.wm.isVisible('bank')) {
      const tx = s.transactions;
      if (tx?.length) s.bankSeenTx = tx[tx.length - 1].id;
    }
    patch(this.el.tbLeft, taskbarLeft(ctx));
    patch(this.el.tbCenter, taskbarCenter(ctx, this.wm));
    patch(this.el.tbRight, taskbarTray(ctx, this.unreadNotes, this.game.speed === 0 ? null : this.watching ? 'watching' : this.reading ? 'reading' : null));
    patch(this.el.flyouts, this.flyoutHtml(ctx));
    patch(this.el.xr, crossroadsHtml(ctx));
    const dots = new Set<string>();
    if (bankHasNews(this.game)) dots.add('bank');
    if (st.musicNew.length) dots.add('music');
    if (relHasNews(this.game)) dots.add('relations');
    patch(this.el.desktop, desktopIcons(st.desktopSel, this.game.day, dots));
    // Toasts sit bottom-right, but step left of the phone when it is docked on that side.
    const pr = this.wm.visibleRect('phone');
    const vw = window.innerWidth;
    const right = pr && pr.x + pr.w > vw - 380 ? Math.min(vw - pr.x + 12, vw - 376) : 12;
    const px = `${Math.max(12, right)}px`;
    if (this.el.toasts.style.right !== px) this.el.toasts.style.right = px;
    if (this.focusStart) {
      this.el.flyouts.querySelector<HTMLInputElement>('[data-input="start-q"]')?.focus();
      this.focusStart = false;
    }
    if (this.scrollToLot !== null) {
      this.wm.body('properties')?.querySelector(`#lot-${this.scrollToLot}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      this.scrollToLot = null;
    }
  }

  /** Keeps chat threads pinned to the newest message and the calendar on "now". */
  private afterPatch() {
    const th = this.wm.body('phone')?.querySelector<HTMLElement>('.th-scroll');
    if (th) {
      const key = `${th.dataset.tid}:${th.dataset.n}`;
      if (this.threadKeys.get(th) !== key) {
        th.scrollTop = th.scrollHeight;
        this.threadKeys.set(th, key);
      }
    }
    if (this.newsToTop) {
      const ns = this.wm.body('news')?.querySelector<HTMLElement>('.nh-scroll');
      if (ns) ns.scrollTop = 0;
      this.newsToTop = false;
    }
    const rows = this.wm.body('mail')?.querySelector<HTMLElement>('.gm.m .gm-rows');
    if (rows && rows.dataset.view !== this.mailView) {
      this.mailView = rows.dataset.view ?? '';
      rows.scrollTop = 0;
      rows.closest('.win-body')?.classList.remove('gm-down');
    }
    if (this.helpScrollTo && this.st.help) {
      const host = this.wm.body(this.st.help);
      const t = host?.querySelector(`.hp #hpt-${this.helpScrollTo}`);
      if (host && t) reveal(t, host);
      this.helpScrollTo = null;
    }
    const cal = this.wm.body('calendar')?.querySelector<HTMLElement>('[data-cal-scroll]');
    if (cal) {
      const key = cal.dataset.calScroll ?? '';
      if (this.calKeys.get(cal) !== key) {
        const day = Number(key);
        const now = this.game.minute;
        // Today: scroll to "now"; other days: scroll to the evening rush.
        const target = day === bizDay(now) ? ((now - bizStart(day)) / 60) * HOUR_PX - 140 : 10 * HOUR_PX;
        cal.scrollTop = Math.max(0, target);
        this.calKeys.set(cal, key);
      }
    }
  }

  private flyoutHtml(ctx: Ctx): string {
    switch (this.st.flyout) {
      case 'start':
        return startMenu(ctx, this.saveInfo);
      case 'widgets':
        return renderWidgets(ctx);
      case 'quick':
        return quickSettings(ctx);
      case 'notifications':
        return notificationCenter(ctx);
      case 'taskview':
        return taskView(ctx);
      default:
        return '';
    }
  }

  // ------------------------------------------------------------------- help

  private openHelp(app: AppId) {
    if (this.st.help === app) {
      this.closeHelp();
      return;
    }
    if (this.st.help) this.dropPane(this.st.help);
    Object.assign(this.st, { help: app, helpTopic: null, helpQ: '', helpPick: false, helpMiss: null, helpPeek: false });
    this.hideHover();
    this.wm.open(app);
    this.dirty = true;
  }

  private closeHelp() {
    if (this.st.help) this.dropPane(this.st.help);
    Object.assign(this.st, { help: null, helpTopic: null, helpQ: '', helpPick: false, helpMiss: null, helpPeek: false });
    this.hideHover();
    this.dirty = true;
  }

  /** Takes the pane out at once — a hidden window isn't re-rendered until it shows again. */
  private dropPane(app: AppId) {
    this.clearFlash();
    const body = this.wm.rawBody(app);
    if (!body) return;
    for (const el of body.querySelectorAll('.hp')) el.remove();
    body.classList.remove('has-help', 'help-over', 'help-pick');
  }

  /** F1: help for the window in front (or the phone), else the welcome tour. */
  private helpForActive() {
    const id = this.wm.activeId() ?? (this.wm.isVisible('phone') ? 'phone' : null);
    if (id) this.openHelp(id);
    else this.showWelcome();
  }

  /** While picking ("What's this?"), the app window a pointer event landed in — outside the pane. */
  private pickTarget(target: EventTarget | null): { app: AppId; body: HTMLElement } | null {
    const app = this.st.help;
    if (!app || !this.st.helpPick || !(target instanceof Element)) return null;
    const body = this.wm.body(app);
    if (!body || !body.contains(target) || target.closest('.hp')) return null;
    return { app, body };
  }

  private pickAt(app: AppId, body: HTMLElement, target: Element) {
    const hit = findTopic(app, body, target);
    Object.assign(this.st, { helpPick: false, helpQ: '', helpTopic: hit?.topic.id ?? this.st.helpTopic, helpMiss: hit ? null : '*' });
    this.hideHover();
    if (hit) {
      this.helpScrollTo = hit.topic.id;
      if (app === 'phone') this.peekPhone();
      this.flashHelp([hit.el], body);
    }
    this.dirty = true;
  }

  /** The phone's help sheet covers the screen: tuck it away while a highlight shows. */
  private peekPhone() {
    this.st.helpPeek = true;
    clearTimeout(this.peekTimer);
    this.peekTimer = window.setTimeout(() => {
      this.st.helpPeek = false;
      this.dirty = true;
    }, 2600);
  }

  private clearFlash() {
    clearTimeout(this.hlTimer);
    for (const old of this.el.helpLayer.querySelectorAll('.help-hl')) old.remove();
  }

  /** "Show me": outline every element a topic is about. */
  private showMe(id: string) {
    const st = this.st;
    const app = st.help;
    const body = app ? this.wm.body(app) : null;
    const t = app ? topicById(app, id) : undefined;
    if (!app || !body || !t?.sel) return;
    const els = [...body.querySelectorAll(t.sel)].filter((el) => !el.closest('.hp') && el.getClientRects().length > 0);
    if (!els.length) {
      st.helpMiss = id;
      return;
    }
    st.helpMiss = null;
    if (app === 'phone') this.peekPhone();
    reveal(els[0], body);
    requestAnimationFrame(() => this.flashHelp(els, body));
  }

  /** The part of an app's window not covered by its help pane. */
  private appRect(body: HTMLElement): Clip {
    const r = body.getBoundingClientRect();
    const pane = body.querySelector(':scope > .hp');
    return { left: r.left, top: r.top, right: pane ? Math.min(r.right, pane.getBoundingClientRect().left) : r.right, bottom: r.bottom };
  }

  /** Pulsing outlines over `els` for a couple of seconds. */
  private flashHelp(els: Element[], body: HTMLElement) {
    const layer = this.el.helpLayer;
    for (const old of layer.querySelectorAll('.help-hl')) old.remove();
    const clip = this.appRect(body);
    for (const el of els.slice(0, 8)) {
      const box = clipRect(el.getBoundingClientRect(), clip, 3);
      if (!box) continue;
      const d = document.createElement('div');
      d.className = 'help-hl';
      d.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px`;
      layer.appendChild(d);
    }
    clearTimeout(this.hlTimer);
    this.hlTimer = window.setTimeout(() => {
      for (const old of layer.querySelectorAll('.help-hl')) old.remove();
    }, 2600);
  }

  /** While picking: outline what's under the pointer and name it. */
  private hoverAt(target: EventTarget | null) {
    const hit = this.pickTarget(target);
    const found = hit ? findTopic(hit.app, hit.body, target as Element) : null;
    if (!hit || !found) {
      this.hideHover();
      return;
    }
    if (found.el === this.hoverEl) return;
    const box = clipRect(found.el.getBoundingClientRect(), this.appRect(hit.body), 2);
    if (!box) {
      this.hideHover();
      return;
    }
    this.hoverEl = found.el;
    if (!this.hoverBox) {
      this.hoverBox = document.createElement('div');
      this.hoverBox.className = 'help-hover';
      this.hoverBox.innerHTML = '<span></span>';
      this.el.helpLayer.appendChild(this.hoverBox);
    }
    const d = this.hoverBox;
    d.hidden = false;
    d.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px`;
    d.classList.toggle('below', box.y < 34);
    d.firstElementChild!.textContent = topicTitle(found.topic);
  }

  private hideHover() {
    this.hoverEl = null;
    if (this.hoverBox) this.hoverBox.hidden = true;
  }

  // ----------------------------------------------------------------- labels

  private rebuildLabels() {
    this.el.labels.innerHTML = '';
    this.labelHtml = [];
    this.labelEls = this.world.view.lots.map((_, i) => {
      const d = document.createElement('div');
      d.className = 'lot-label';
      d.dataset.act = 'lot';
      d.dataset.lot = String(i);
      this.el.labels.appendChild(d);
      return d;
    });
  }

  private updateLabels() {
    const g = this.game;
    const cityId = this.world.view.id;
    this.labelEls.forEach((el, i) => {
      this.world.lotScreen(i, this.screen);
      if (!this.screen.visible) {
        el.style.display = 'none';
        return;
      }
      el.style.display = '';
      el.style.transform = `translate(${this.screen.x.toFixed(1)}px, ${this.screen.y.toFixed(1)}px) translate(-50%, -100%)`;
      const v = g.venueAt(cityId, i);
      let html: string;
      let cls: string;
      if (!v) {
        html = `<b>${esc(t('For lease'))}</b><span>${esc(t('Lot {n}', { n: i + 1 }))}</span>`;
        cls = 'empty';
      } else {
        const closed = !g.isOpen(v);
        html = `<b>${esc(v.name)}</b><span>${esc(closed ? t('Closed by police') : t('{busy}/{rooms} rooms busy', { busy: g.busyRooms(v), rooms: VENUE_TYPES[v.typeId].rooms }))}</span>`;
        cls = closed ? 'closed' : 'venue';
      }
      if (this.labelHtml[i] !== html) {
        el.innerHTML = html;
        this.labelHtml[i] = html;
      }
      const full = `lot-label ${cls}${this.world.selectedLot === i || this.world.hoverLot === i ? ' sel' : ''}`;
      if (el.className !== full) el.className = full;
    });
  }

  private moneyPop(lot: number, amount: number) {
    this.world.lotScreen(lot, this.screen);
    if (!this.screen.visible) return;
    const d = document.createElement('div');
    d.className = `money-pop${amount >= 1000 ? ' big' : ''}`;
    d.textContent = `+${fmtMoney(amount)}`;
    d.style.left = `${this.screen.x}px`;
    d.style.top = `${this.screen.y - 62}px`;
    this.el.labels.appendChild(d);
    setTimeout(() => d.remove(), 2100);
  }

  // ----------------------------------------------------------------- toasts

  private gameToast(kind: LogKind, text: Text, key?: string) {
    const src = sourceOf(text, kind);
    const city = key && cityOf(this.game, key);
    this.unreadNotes++;
    this.toast({
      app: src.app,
      name: src.name,
      title: src.title,
      body: src.body,
      tone: kind,
      achievement: src.app === 'trophy',
      act: src.open ? 'open-app' : undefined,
      data: src.open ? { app: src.open } : undefined,
      scene: key && city ? { key, city } : undefined,
      // Toasts raised by the player's own action stay quiet: the action made its sound.
      sound: this.acting ? null : undefined,
    });
  }

  toast(o: ToastSpec): HTMLElement {
    const cue = o.sound === undefined ? (o.achievement ? 'notify.achievement' : (`notify.${o.tone ?? 'info'}` as const)) : o.sound;
    if (cue) sound.play(cue);
    const d = document.createElement('div');
    d.className = `toast ${o.tone ?? ''}${o.achievement ? ' ach' : ''}`;
    if (o.act) {
      d.dataset.act = o.act;
      for (const [k, v] of Object.entries(o.data ?? {})) d.dataset[k] = String(v);
    }
    d.innerHTML = o.achievement
      ? `<div class="t-ach"><span class="t-trophy">${I.trophy}</span><div><small>${esc(t('Achievement unlocked'))}</small><b>${esc(o.body ?? o.title)}</b></div><em>+10</em></div>`
      : `<div class="t-h">${appIcon(o.app, 16)}<span>${esc(o.name)}</span><button class="t-x" data-toast-close title="${esc(t('Dismiss'))}">${I.capClose}</button></div>
        <div class="t-b"><b>${esc(o.title)}</b>${o.body ? `<p>${esc(o.body)}</p>` : ''}</div>${
          o.scene ? `<button class="t-go"${act('scene', o.scene)}>${esc(t('See the street'))}${I.chevR}</button>` : ''
        }`;
    d.addEventListener('mouseenter', () => clearTimeout(Number(d.dataset.timer)));
    d.addEventListener('mouseleave', () => this.armToast(d, 2500));
    this.el.toasts.appendChild(d);
    while (this.el.toasts.children.length > (isMobile() ? 2 : 4)) this.el.toasts.firstElementChild?.remove();
    if (isMobile()) this.flickable(d);
    // Time to make up your mind about going to have a look.
    this.armToast(d, o.scene ? 8000 : o.achievement ? 6000 : 5200);
    return d;
  }

  /** On a phone a notification is flicked away: it follows the finger upwards. */
  private flickable(d: HTMLElement) {
    let y: number | null = null;
    let up = 0;
    d.addEventListener('pointerdown', (e) => {
      y = e.clientY;
      up = 0;
      clearTimeout(Number(d.dataset.timer));
    });
    d.addEventListener('pointermove', (e) => {
      if (y === null) return;
      up = Math.min(0, e.clientY - y);
      // Only once it moves: a captured tap would never reach the close button.
      if (up < -6 && !d.hasPointerCapture(e.pointerId)) d.setPointerCapture(e.pointerId);
      d.style.transition = 'none';
      d.style.transform = `translateY(${up}px)`;
    });
    const end = () => {
      if (y === null) return;
      y = null;
      d.removeAttribute('style');
      if (up < -18) this.dismissToast(d);
      else this.armToast(d, 2500);
    };
    d.addEventListener('pointerup', end);
    d.addEventListener('pointercancel', end);
    // The click after a flick isn't a tap on it.
    d.addEventListener(
      'click',
      (e) => {
        if (up < -6) e.stopPropagation();
      },
      true,
    );
  }

  private armToast(d: HTMLElement, ms: number) {
    clearTimeout(Number(d.dataset.timer));
    d.dataset.timer = String(window.setTimeout(() => this.dismissToast(d), ms));
  }

  private dismissToast(d: HTMLElement) {
    if (this.msgToast?.el === d) this.msgToast = null;
    if (!d.isConnected || d.classList.contains('out')) return;
    clearTimeout(Number(d.dataset.timer));
    d.classList.add('out');
    setTimeout(() => d.remove(), 280);
  }

  // ---------------------------------------------------------------- dialogs

  showDialog(spec: DialogSpec) {
    if (spec.key && (this.dialog?.key === spec.key || this.dialogs.some((d) => d.key === spec.key))) return;
    this.dialogs.push(spec);
    if (!this.dialog) this.nextDialog();
  }

  private nextDialog() {
    const spec = this.dialogs.shift() ?? null;
    this.dialog = spec;
    this.syncHold();
    sound.mix('dialog', !!spec);
    const root = this.el.dialog;
    if (!spec) {
      root.classList.remove('open');
      root.innerHTML = '';
      return;
    }
    const cue = spec.sound === undefined ? (spec.variant === 'security' ? 'alert.security' : 'os.dialog') : spec.sound;
    if (cue) sound.play(cue);
    const buttons = (spec.buttons ?? [{ label: t('OK'), act: 'dialog-close', primary: true }])
      .map((b) => `<button class="dlg-btn${b.primary ? ' primary' : ''}"${act(b.act, b.data ?? {})}>${esc(b.label)}</button>`)
      .join('');
    const tone = spec.tone ?? 'info';
    let inner: string;
    if (spec.html) inner = spec.html(buttons);
    else if (spec.variant === 'welcome') inner = this.welcomeHtml(buttons);
    else if (spec.variant === 'security') {
      inner = `<div class="dlg sec ${tone}">
        <div class="dlg-sec-h">${I.shield}<span>${esc(t('VelvetOS Security · Threat report'))}</span></div>
        <div class="dlg-c"><h2>${I.warn}${esc(stripEmoji(spec.title))}</h2><div class="dlg-body">${spec.body}</div></div>
        <div class="dlg-f">${buttons}</div>
      </div>`;
    } else {
      const icon = tone === 'bad' ? I.warn : tone === 'good' ? I.checkCircle : I.info;
      inner = `<div class="dlg ${tone}">
        <div class="dlg-c"><h2>${icon}${esc(stripEmoji(spec.title))}</h2><div class="dlg-body">${spec.body}</div></div>
        <div class="dlg-f">${buttons}</div>
      </div>`;
    }
    root.innerHTML = `<div class="dlg-smoke"></div>${inner}`;
    root.classList.add('open');
    spec.onOpen?.(root);
  }

  private closeDialog() {
    const spec = this.dialog;
    this.dialog = null;
    spec?.onClose?.();
    this.nextDialog();
  }

  private showWelcome() {
    this.showDialog({
      title: t('Welcome'),
      body: '',
      variant: 'welcome',
      buttons: [{ label: t('Get started'), act: 'dialog-close', primary: true }],
      // It greets you right after the startup sound.
      sound: null,
      onClose: () => {
        this.game.state.seenIntro = true;
      },
    });
  }

  /** The closing report: pops up at 06:00 and holds the clock until "Next day". */
  private showReport(r: DayReport) {
    this.showDialog({
      title: t('Day {day} closing report', { day: r.day }),
      body: '',
      html: (buttons) => reportHtml(this.game, r, buttons),
      onOpen: (root) => animateReport(root, r),
      sound: 'report.open',
      buttons: [
        { label: t('Open ledger'), act: 'open-app', data: { app: 'cells' } },
        { label: t('Next day ›'), act: 'dialog-close', primary: true },
      ],
    });
  }

  /** Shows the current chapter's title card if the player hasn't seen it yet. */
  private showStoryCard() {
    const p = this.game.state.plot;
    if (p && !p.ending) this.showChapterCard(p.chapter);
  }

  private showChapterCard(id: string) {
    const p = this.game.state.plot;
    if (!p || p.cards.includes(id)) return;
    this.showDialog({
      key: `chapter:${id}`,
      title: t('Chapter'),
      body: '',
      html: (buttons) => chapterCardHtml(id, buttons),
      sound: 'story.chapter',
      buttons: [
        { label: t('Open Casebook'), act: 'open-app', data: { app: 'casebook' } },
        { label: t('Begin'), act: 'dialog-close', primary: true },
      ],
      // Only count the card as seen once it has been dismissed (it comes back after a reload otherwise).
      onClose: () => {
        if (!p.cards.includes(id)) p.cards.push(id);
      },
    });
  }

  /** The story reached an ending: its closing sequence (ui/ending.ts). */
  private showEnding(id: string) {
    if (this.calls.active) {
      this.endingNext = id;
      return;
    }
    this.ending.play(id);
    this.syncHold();
  }


  private welcomeHtml(buttons: string): string {
    const day = this.game.day;
    const item = (icon: string, title: string, text: string) => `<div class="wel-it">${icon}<div><b>${title}</b><p>${text}</p></div></div>`;
    return `<div class="dlg welcome">
      <div class="wel-hero"><span class="wel-logo">${I.logo}</span><div><h1>${t('Welcome to VelvetOS')}</h1><p>${t('{game} runs on this desktop. You manage a discreet companionship business — start small in {city} and build an empire across four cities.', { game: GAME_TITLE, city: cityName('rustport') })}</p></div></div>
      <div class="wel-grid">
        ${item(appIcon('phone', 36), t('Phone · Messages'), t('Clients text you. Most are genuine — some are time-wasters, aggressive, or undercover cops. Read the profile, ask for ID or a deposit, then accept or decline. The clock stops while you read a conversation.'))}
        ${item(appIcon('mail', 36), 'Vmail', t('The story arrives by email. Some messages ask you to decide — reply to choose. Staff requests land here too.'))}
        ${item(appIcon('casebook', 36), 'Casebook', t('Your story notebook: the current chapter and its objectives, the people in your story and how far they trust you, and every decision you’ve made.'))}
        ${item(appIcon('relations', 36), t('Relationships'), t('A map of everyone in your story: who trusts you, who you owe, and how they’re connected to each other. People appear once you’ve dealt with them.'))}
        ${item(appIcon('bank', 36), 'Liberty Crest Bank', t('Your balance and every transaction. Send money to your team and to people in the story. A red dot means new activity.'))}
        ${item(appIcon('news', 36), 'The Nightly Herald', t('Local news drops through the day. Police operations are announced ahead, celebrities turn up, storms keep clients home — plan around it.'))}
        ${item(appIcon('calendar', 36, day), t('Calendar'), t('Every booking in a column per companion. See who is busy, who is off, and what is coming up.'))}
        ${item(appIcon('properties', 36), 'Keyring', t('Lease venues on vacant lots — or click a lot in the city. More rooms means more clients at once.'))}
        ${item(appIcon('hirewire', 36), 'Hirewire', t('Recruit companions and support staff: receptionists read clients, security protects, cleaners maintain.'))}
        ${item(appIcon('people', 36), 'Synergy HCM', t('Pay, morale, time off, staff and legal. Keep people rested, paid and safe or they quit.'))}
        ${item(appIcon('adpilot', 36), 'AdPilot', t('Advertise. Cheap boards bring volume — and trouble.'))}
        ${item(appIcon('cells', 36), 'Ledger.xlsx', t('Your books. End three midnights in a row in the red and you’re bankrupt.'))}
        ${item(`<span class="wel-ico">${I.taskview}</span>`, t('Task view'), t('Each city is its own desktop. Expand to bigger cities with bigger risks.'))}
      </div>
      <p class="wel-keys">${I.flame} ${t('Watch the heat in the system tray — when it climbs, <b>lay low</b> from Quick settings. Every morning at 06:00 your <b>closing report</b> pops up; the next day starts when you’re ready.')}<br>
        ${
          isMobile()
            ? t('Tap an app on the taskbar to open it, and again to go back to the city · drag the city with one finger to pan, two fingers to pinch-zoom and turn · pinch out all the way for the City plan')
            : t('<kbd>F1</kbd> help for the app in front · <kbd>Space</kbd> pause · <kbd>1</kbd>–<kbd>4</kbd> speed · <kbd>I</kbd> phone · drag windows by the title bar · double-click desktop icons · drag the city to pan, right-drag to rotate, scroll to zoom')
        }</p>
      <div class="dlg-f">${buttons}</div>
    </div>`;
  }

  private showBsod(reason: Text) {
    const s = this.game.state;
    this.bsodOpen = true;
    this.syncHold();
    sound.play('os.bsod');
    sound.mix('bsod', true, true);
    // Going bankrupt is one of the endings in the gallery.
    recordEnding('bankrupt', this.game.day);
    const code = /bankrupt/i.test(enText(reason)) ? 'EMPIRE_INSOLVENCY' : 'CRITICAL_BUSINESS_FAILURE';
    let h = hashHue(enText(reason)) + 7;
    let qr = '';
    for (let y = 0; y < 21; y++) {
      for (let x = 0; x < 21; x++) {
        h = (h * 1103515245 + 12345) & 0x7fffffff;
        const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
        const on = finder ? (x % 6 === 0 || y % 6 === 0 || (x % 7 >= 2 && x % 7 <= 4 && y % 7 >= 2 && y % 7 <= 4)) : h % 3 === 0;
        if (on) qr += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
      }
    }
    this.el.bsod.innerHTML = `<div class="bs">
      <div class="bs-face">:(</div>
      <p class="bs-l">${t('Your empire ran into a problem and needs to restart. We’re just collecting some error info, and then you can start over.')}</p>
      <p class="bs-l">${t('100% complete')}</p>
      <div class="bs-info">
        <svg class="bs-qr" viewBox="-1 -1 23 23" aria-hidden="true">${qr}</svg>
        <div>
          <p>${esc(tx(reason))}</p>
          <p>${esc(t('Days in business: {days} · Clients served: {served} · House income: {income} · Police busts: {busts}', { days: this.game.day, served: s.stats.served, income: fmtMoney(s.stats.earnedTotal), busts: s.stats.busts }))}</p>
          <p class="bs-code">${esc(t('Stop code: {code}', { code }))}</p>
        </div>
      </div>
      <button class="bs-btn"${act('new-game')}>${t('Restart')}</button>
    </div>`;
    this.el.bsod.hidden = false;
  }
}
