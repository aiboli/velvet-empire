import { CITIES } from '../../config/cities';
import { N_, t } from '../../i18n';
import type { AppId, Ctx } from '../state';
import type { Desk, Rect, WinSpec } from '../wm';
import { renderAdPilot } from './adpilot';
import { renderBank } from './bank';
import { renderCalendar } from './calendar';
import { renderCasebook } from './casebook';
import { renderCells } from './cells';
import { renderEvents } from './events';
import { renderHirewire } from './hirewire';
import { renderMail } from './mail';
import { renderMusic } from './music';
import { renderNews } from './news';
import { renderPeople } from './people';
import { renderPhone } from './phone';
import { renderProperties } from './properties';
import { renderRelations } from './relations';
import { renderSettings } from './settings';

export interface AppDef {
  id: AppId;
  /**
   * Name on the taskbar tooltip and in Start. English source: show it with t(). Brand names
   * (Vmail, Hirewire…) aren't marked for translation; generic names (Phone, Calendar) are.
   */
  name: string;
  /** Label under the desktop icon. */
  label: string;
  desc: string;
  title: (ctx: Ctx) => string;
  render: (ctx: Ctx) => string;
  spec: Omit<WinSpec, 'id' | 'title' | 'icon'>;
}

/** New windows cascade from the top-left, clear of the desktop icons. */
function cascade(d: Desk, w: number, h: number, k: number): Rect {
  const ww = Math.min(w, d.w - 24);
  const hh = Math.min(h, d.h - 24);
  return {
    x: Math.max(8, Math.min(d.w - ww - 8, 104 + k * 32)),
    y: Math.max(8, Math.min(d.h - hh - 8, 16 + k * 28)),
    w: ww,
    h: hh,
  };
}

/** The current city's name in the player's language. */
const city = (ctx: Ctx) => t(CITIES[ctx.game.state.currentCityId].name);

export const APPS: Record<AppId, AppDef> = {
  phone: {
    id: 'phone',
    name: N_('Phone'),
    label: N_('Phone'),
    desc: N_('Messages from clients'),
    title: () => t('Phone'),
    render: renderPhone,
    spec: {
      chromeless: true,
      resizable: false,
      minW: 360,
      minH: 520,
      initial: (d) => {
        const h = Math.min(780, d.h - 16);
        return { x: d.w - 360 - 20, y: Math.max(8, Math.round((d.h - h) / 2)), w: 360, h };
      },
    },
  },
  mail: {
    id: 'mail',
    name: 'Vmail',
    label: 'Vmail',
    desc: N_('Email — the story arrives here, and you decide by replying'),
    title: () => t('Inbox – {app}', { app: 'Vmail' }),
    render: renderMail,
    spec: { minW: 620, minH: 420, initial: (d, k) => cascade(d, 1080, 680, k) },
  },
  casebook: {
    id: 'casebook',
    name: 'Casebook',
    label: 'Casebook',
    desc: N_('Your story notebook — chapters, objectives, people and decisions'),
    title: () => 'Casebook',
    render: renderCasebook,
    spec: { minW: 600, minH: 420, initial: (d, k) => cascade(d, 960, 680, k) },
  },
  relations: {
    id: 'relations',
    name: N_('Relationships'),
    label: N_('Relationships'),
    desc: N_('Everyone in your story, and how they’re connected'),
    title: () => t('Relationships'),
    render: renderRelations,
    spec: { minW: 680, minH: 460, initial: (d, k) => cascade(d, 1120, 680, k) },
  },
  bank: {
    id: 'bank',
    name: 'Liberty Crest Bank',
    label: 'Liberty Crest',
    desc: N_('Your business account: balance, activity and transfers'),
    title: () => t('{bank} – Online Banking', { bank: 'Liberty Crest Bank' }),
    render: renderBank,
    spec: { minW: 640, minH: 440, initial: (d, k) => cascade(d, 1080, 680, k) },
  },
  news: {
    id: 'news',
    name: 'The Nightly Herald',
    label: 'Herald',
    desc: N_('Local news — some of it matters to business'),
    title: () => 'The Nightly Herald',
    render: renderNews,
    spec: { minW: 560, minH: 400, initial: (d, k) => cascade(d, 980, 700, k) },
  },
  calendar: {
    id: 'calendar',
    name: N_('Calendar'),
    label: N_('Calendar'),
    desc: N_('Every booking, per companion'),
    title: (c) => t('Calendar – {city}', { city: city(c) }),
    render: renderCalendar,
    spec: { minW: 560, minH: 380, initial: (d, k) => cascade(d, 1000, 640, k) },
  },
  properties: {
    id: 'properties',
    name: 'Keyring',
    label: 'Keyring',
    desc: N_('Venues and leases'),
    title: (c) => `Keyring – ${city(c)}`,
    render: renderProperties,
    spec: { minW: 560, minH: 380, initial: (d, k) => cascade(d, 920, 660, k) },
  },
  people: {
    id: 'people',
    name: 'Synergy HCM',
    label: 'Synergy HCM',
    desc: N_('Companions, staff and compliance'),
    title: (c) => `Synergy HCM – ${city(c)}`,
    render: renderPeople,
    spec: { minW: 680, minH: 420, initial: (d, k) => cascade(d, 1040, 680, k) },
  },
  hirewire: {
    id: 'hirewire',
    name: 'Hirewire',
    label: 'Hirewire',
    desc: N_('Recruit companions and staff'),
    title: (c) => `Hirewire – ${city(c)}`,
    render: renderHirewire,
    spec: { minW: 620, minH: 420, initial: (d, k) => cascade(d, 1100, 700, k) },
  },
  adpilot: {
    id: 'adpilot',
    name: 'AdPilot',
    label: 'AdPilot',
    desc: N_('Advertising campaigns'),
    title: (c) => t('{app} Ads Manager – {city}', { app: 'AdPilot', city: city(c) }),
    render: renderAdPilot,
    spec: { minW: 640, minH: 380, initial: (d, k) => cascade(d, 1060, 600, k) },
  },
  cells: {
    id: 'cells',
    name: 'Cells',
    label: 'Ledger.xlsx',
    desc: N_('Your books in a spreadsheet'),
    title: () => 'Ledger.xlsx – Cells',
    render: renderCells,
    spec: { minW: 520, minH: 340, initial: (d, k) => cascade(d, 940, 580, k) },
  },
  events: {
    id: 'events',
    name: N_('Event Viewer'),
    label: N_('Event Viewer'),
    desc: N_('Everything that happened'),
    title: () => t('Event Viewer'),
    render: renderEvents,
    spec: { minW: 640, minH: 380, initial: (d, k) => cascade(d, 1000, 600, k) },
  },
  music: {
    id: 'music',
    name: 'Encore',
    label: 'Encore',
    desc: N_('Music — the soundtrack grows as your story moves on'),
    title: () => 'Encore',
    render: renderMusic,
    spec: { minW: 420, minH: 400, initial: (d, k) => cascade(d, 960, 700, k) },
  },
  settings: {
    id: 'settings',
    name: N_('Settings'),
    label: N_('Settings'),
    desc: N_('Display language and more'),
    title: () => t('Settings'),
    render: renderSettings,
    spec: { minW: 560, minH: 420, initial: (d, k) => cascade(d, 900, 620, k) },
  },
};

/** Apps pinned to the desktop, taskbar and Start (Settings opens from Start and only shows on the taskbar while open). */
export const APP_ORDER: AppId[] = ['phone', 'mail', 'casebook', 'relations', 'news', 'calendar', 'properties', 'people', 'hirewire', 'adpilot', 'bank', 'cells', 'events', 'music'];

/** Every app with a window. */
export const ALL_APPS: AppId[] = [...APP_ORDER, 'settings'];
