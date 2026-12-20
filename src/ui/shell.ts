import { BALANCE } from '../config/game';
import { chatsUnread } from '../sim/home';
import { CITIES, CITY_ORDER } from '../config/cities';
import { TRACK_BY_ID } from '../config/music';
import { enText, t, tx, type Text } from '../i18n';
import { GOALS } from '../sim/events';
import type { LogKind } from '../sim/types';
import { clamp, dayOf, fmtMoney, fmtMoneyShort, fmtTime, hashHue, heatLabel, hex } from '../util/format';
import { APPS, APP_ORDER, ALL_APPS } from './apps';
import { cityName, dayInitial, dayLong, dayShort, repLabel, weekdayOf } from './apps/common';
import { stripEmoji } from './apps/events';
import { unreadNews } from './apps/news';
import { unreadMail } from './apps/mail';
import { bankHasNews } from './apps/bank';
import { relHasNews } from './apps/relations';
import { trackArt, transport } from './apps/music';
import { music } from './music';
import { sound } from '../audio/engine';
import { act, btn, confirmBtn, esc } from './html';
import { I, appIcon } from './icons';
import type { AppId, Ctx } from './state';
import type { WindowManager } from './wm';

// ---------------------------------------------------------------------------
// Notification sources
// ---------------------------------------------------------------------------

export interface Source {
  /** App tile id used for the icon. */
  app: string;
  name: string;
  title: string;
  body: string;
  open?: AppId;
}

/**
 * Works out which "app" a log line came from, for toasts and the notification center. Routing
 * reads the English wording; what's shown is in the player's language.
 */
export function sourceOf(text: Text, kind: LogKind): Source {
  const en = enText(text);
  // The interesting part of a message (a goal, a night summary) travels as its `detail` param.
  const detail = typeof text === 'object' && text.p?.detail !== undefined ? stripEmoji(tx(text.p.detail as Text)) : null;
  const body = stripEmoji(tx(text));
  if (en.startsWith('💸')) return { app: 'bank', name: 'Liberty Crest Bank', title: t('Transfer sent'), body, open: 'bank' };
  if (en.startsWith('🚗')) return { app: 'driver', name: t('Dispatch'), title: t('Ride update'), body, open: 'calendar' };
  if (en.startsWith('🪟')) return { app: 'properties', name: 'Keyring', title: t('Property damaged'), body, open: 'properties' };
  if (en.startsWith('📰')) return { app: 'news', name: 'The Nightly Herald', title: t('In the news'), body, open: 'news' };
  if (en.startsWith('🏆')) return { app: 'trophy', name: t('Achievements'), title: t('Achievement unlocked'), body: detail ?? body.replace(/^Goal complete:\s*/, '') };
  if (/^(🚨|🚔|🚓)/u.test(en)) return { app: 'police', name: t('Police Scanner'), title: t('Police activity'), body, open: 'events' };
  if (en.startsWith('🌅')) return { app: 'cells', name: 'Cells', title: t('Your daily report is ready'), body: detail ?? body.replace(/^Night report:\s*/, ''), open: 'cells' };
  if (/in the red|bankrupt/i.test(en)) return { app: 'bank', name: 'Liberty Crest Bank', title: t('Low balance alert'), body, open: 'bank' };
  if (en.startsWith('🛡️')) return { app: 'people', name: 'Synergy HCM', title: t('Security incident report'), body, open: 'people' };
  if (en.startsWith('🤝')) return { app: 'people', name: 'Synergy HCM', title: t('New hire onboarded'), body, open: 'people' };
  if (/\bquit\b|was let go/i.test(en)) return { app: 'people', name: 'Synergy HCM', title: t('Workforce update'), body, open: 'people' };
  if (en.startsWith('⚖️')) return { app: 'people', name: 'Synergy HCM', title: t('Outside counsel engaged'), body, open: 'people' };
  if (en.startsWith('🔑') || /gave up the lease/.test(en)) return { app: 'properties', name: 'Keyring', title: en.startsWith('🔑') ? t('Lease signed') : t('Lease ended'), body, open: 'properties' };
  if (/never showed up/.test(en)) return { app: 'calendar', name: t('Calendar'), title: t('No-show'), body, open: 'calendar' };
  if (/^(Receptionist )?[Bb]ooked /.test(en)) return { app: 'calendar', name: t('Calendar'), title: t('Booking confirmed'), body, open: 'calendar' };
  if (/advertis/i.test(en)) return { app: 'adpilot', name: 'AdPilot', title: t('Campaign update'), body, open: 'adpilot' };
  if (/lease|redecorated/i.test(en)) return { app: 'properties', name: 'Keyring', title: t('Property update'), body, open: 'properties' };
  if (/became a regular|stopped replying|blocked you|left\.|vanished|elsewhere|invasive|turned away|declined|moved on/i.test(en))
    return { app: 'phone', name: t('Messages'), title: t('Conversation update'), body };
  if (/attacked|aggressive|back at work|appreciated|new deal|upset you refused/i.test(en))
    return { app: 'people', name: 'Synergy HCM', title: t('Workforce update'), body, open: 'people' };
  if (en.startsWith('🗺️')) return { app: 'system', name: 'VelvetOS', title: t('New desktop added'), body };
  if (/^(🎉|📉|🧾)/u.test(en)) return { app: 'system', name: t('Local News'), title: kind === 'good' ? t('Good news') : t('Heads up'), body };
  if (en.startsWith('🤫') || /back in business/i.test(en)) return { app: 'system', name: 'VelvetOS', title: en.startsWith('🤫') ? t('Lay low is on') : t('Lay low is off'), body };
  const title = kind === 'bad' ? t('Something went wrong') : kind === 'warn' ? t('Heads up') : kind === 'good' ? t('Done') : t('Notification');
  return { app: 'system', name: 'VelvetOS', title, body };
}

function ago(m: number) {
  if (m < 1) return t('now');
  if (m < 60) return t('{n}m ago', { n: Math.round(m) });
  if (m < 1440) return t('{n}h ago', { n: Math.floor(m / 60) });
  return t('{n}d ago', { n: Math.floor(m / 1440) });
}

/** An app's name in the current language (brand names stay as they are). */
export const appName = (id: AppId) => t(APPS[id].name);

// ---------------------------------------------------------------------------
// Taskbar
// ---------------------------------------------------------------------------

function wxIcon(hour: number) {
  if (hour >= 6 && hour < 18) return ['sun', I.sun];
  if (hour >= 18 && hour < 20) return ['dusk', I.sunset];
  return ['moon', I.moon];
}

export function taskbarLeft({ game, ui }: Ctx): string {
  const s = game.state;
  const cs = s.cities[s.currentCityId];
  const [cls, icon] = wxIcon(game.hour);
  const sub = cs.unlocked
    ? t('{level} heat · {status}', { level: heatLabel(cs.heat), status: cs.layLow ? t('Laying low') : t('Open') })
    : t('Not operating');
  return `<button class="tb-wx${ui.flyout === 'widgets' ? ' on' : ''}"${act('flyout', { f: 'widgets' })} data-flyout-toggle title="${esc(t('Widgets — city overview'))}">
    <span class="tb-wx-ico ${cls}">${icon}</span>
    <span class="tb-wx-t"><b>${esc(cityName(s.currentCityId))}</b><span>${esc(sub)}</span></span>
  </button>
  <button class="tb-map${ui.mapOn ? ' on' : ''}"${act('map')} title="${esc(ui.mapOn ? t('Back to the streets (M)') : t('City map (M)'))}">${ui.mapOn ? I.home : I.map}</button>`;
}

export function taskbarCenter({ game, ui }: Ctx, wm: WindowManager): string {
  const s = game.state;
  const active = wm.activeId();
  const unread = s.inquiries.filter((i) => !i.seen && i.pendingAction !== 'auto').length + chatsUnread(game);
  const elsewhere = s.inquiries.filter((i) => i.cityId !== s.currentCityId).length;
  // Pinned apps, plus unpinned ones (Settings) while they're open.
  const apps = ALL_APPS.filter((id) => APP_ORDER.includes(id) || wm.isOpen(id)).map((id) => {
    const running = wm.isOpen(id);
    const count = id === 'phone' ? unread : id === 'news' ? unreadNews(game) : id === 'mail' ? unreadMail(game) : 0;
    const badge = count
      ? `<b class="tb-badge${id === 'news' || id === 'mail' ? ' red' : ''}">${count > 9 ? '9+' : count}</b>`
      : id === 'bank' && bankHasNews(game)
        ? `<i class="tb-ndot" title="${esc(t('New account activity'))}"></i>`
        : id === 'music' && ui.musicNew.length
          ? `<i class="tb-ndot" title="${esc(t('New song unlocked'))}"></i>`
          : id === 'relations' && relHasNews(game)
            ? `<i class="tb-ndot" title="${esc(t('Someone new on your map'))}"></i>`
            : '';
    return `<button class="tb-btn${running ? ' running' : ''}${active === id ? ' active' : ''}"${act('tb-app', { app: id })} title="${esc(appName(id))}">${appIcon(id, 24, game.day)}${badge}</button>`;
  }).join('');
  const tvTitle = elsewhere ? t('Task view — switch city ({n} messages in other cities)', { n: elsewhere }) : t('Task view — switch city');
  return `<button class="tb-btn tb-start${ui.flyout === 'start' ? ' pressed' : ''}"${act('flyout', { f: 'start' })} data-flyout-toggle title="${esc(t('Start'))}">${I.logo}</button>
    <button class="tb-btn tb-tv${ui.flyout === 'taskview' ? ' pressed' : ''}"${act('flyout', { f: 'taskview' })} data-flyout-toggle title="${esc(tvTitle)}">${I.taskview}${
      elsewhere ? '<i class="tb-dotb"></i>' : ''
    }</button>
    <span class="tb-sep"></span>${apps}`;
}

/** `paused` = the clock is held because a client's conversation is open, or you're looking at a street scene. */
export function taskbarTray({ game, ui }: Ctx, unreadNotes: number, paused: 'reading' | 'watching' | null = null): string {
  const s = game.state;
  const cs = s.cities[s.currentCityId];
  const speeds = BALANCE.speeds
    .map(
      (sp, i) =>
        `<button class="${i === game.speedIndex ? 'on' : ''}"${act('speed', { i })} title="${esc(i === 0 ? t('Pause (Space)') : t('{n}× speed ({key})', { n: sp, key: i }))}">${i === 0 ? I.pause : `${sp}×`}</button>`,
    )
    .join('');
  const heatCls = cs.heat >= BALANCE.raidHeatThreshold ? 'crit' : cs.heat >= 50 ? 'hi' : cs.heat >= 25 ? 'mid' : 'low';
  const qs = [cs.layLow ? I.airplane : I.wifi, s.lawyer ? I.shield : '', cs.autoScreen ? I.headset : '', sound.volume ? I.volume : I.mute].join('');
  // A bubble above the speed buttons. Always rendered (hidden when idle) so the DOM keeps its shape between patches.
  const watching = paused === 'watching';
  const why = watching ? t('Time stands still while you look — click to go back') : t('Time stands still while a conversation is open — click to close it');
  const held = `<button class="tb-held"${act(watching ? 'scene-back' : 'back')} title="${esc(why)}"${paused ? '' : ' hidden'}>${I.pause}<span>${watching ? t('Paused while you look') : t('Paused while you read')}</span></button>`;
  return `<div class="tb-speed${paused ? ' held' : ''}">${held}${speeds}</div>
    <button class="tb-tray tb-cash${s.cash < 0 ? ' neg' : ''}"${act('tb-app', { app: 'cells' })} title="${esc(t('Cash on hand — open Ledger.xlsx'))}">${fmtMoney(s.cash)}</button>
    <button class="tb-tray tb-qs${ui.flyout === 'quick' ? ' pressed' : ''}"${act('flyout', { f: 'quick' })} data-flyout-toggle title="${esc(t('Quick settings · Heat {heat} · Reputation {rep}', { heat: Math.round(cs.heat), rep: Math.round(cs.rep) }))}">
      <span class="tb-heat ${cs.unlocked ? heatCls : ''}">${I.flame}<b>${cs.unlocked ? Math.round(cs.heat) : '–'}</b></span>
      <span class="tb-rep">${I.star}<b>${cs.unlocked ? Math.round(cs.rep) : '–'}</b></span>
      <span class="tb-qs-i">${qs}</span>
    </button>
    <button class="tb-clock${ui.flyout === 'notifications' ? ' pressed' : ''}"${act('flyout', { f: 'notifications' })} data-flyout-toggle title="${esc(t('Notifications and calendar'))}">
      <span><b>${fmtTime(game.minute)}</b><small>${esc(t('{weekday} · Day {day}', { weekday: dayShort(game.weekday), day: game.day }))}</small></span>
      <span class="tb-bell">${I.bell}${unreadNotes ? `<i>${unreadNotes > 9 ? '9+' : unreadNotes}</i>` : ''}</span>
    </button>`;
}

// ---------------------------------------------------------------------------
// Desktop
// ---------------------------------------------------------------------------

/** `dots` marks apps whose icon should carry a notification dot. */
export function desktopIcons(sel: string | null, day: number, dots: Set<string> = new Set()): string {
  const items: [string, string][] = [...APP_ORDER.map((id) => [id, t(APPS[id].label)] as [string, string]), ['shredder', t('Shredder')]];
  return items
    .map(
      ([id, label]) =>
        `<button class="dicon${sel === id ? ' sel' : ''}" data-dicon="${id}" title="${esc(t('{name} — double-click to open', { name: label }))}"><span class="dicon-i">${appIcon(id, 40, day)}${dots.has(id) ? '<i class="tb-ndot"></i>' : ''}</span><span>${esc(label)}</span></button>`,
    )
    .join('');
}

// ---------------------------------------------------------------------------
// Start menu
// ---------------------------------------------------------------------------

export function startMenu({ game, ui }: Ctx, saveInfo: string): string {
  const s = game.state;
  const q = ui.startQuery.trim().toLowerCase();
  // Search matches the English and the translated names, so either works.
  const hay = (id: AppId) => {
    const a = APPS[id];
    return `${a.name} ${a.label} ${a.desc} ${t(a.name)} ${t(a.label)} ${t(a.desc)}`.toLowerCase();
  };
  const apps = ALL_APPS.filter((id) => !q || hay(id).includes(q));
  const pinned = apps
    .map((id) => `<button class="sm-app"${act('open-app', { app: id })} title="${esc(t(APPS[id].desc))}">${appIcon(id, 32, game.day)}<span>${esc(t(APPS[id].label))}</span></button>`)
    .join('');
  const rec = (icon: string, title: string, sub: string, name: string, data: Record<string, string> = {}) =>
    `<button class="sm-rec"${act(name, data)}>${icon}<span><b>${esc(title)}</b><small>${esc(sub)}</small></span></button>`;
  const done = s.goalsDone.length;
  return `<div class="fly fly-start" id="fly-start">
    <div class="sm-search">${I.search}<input type="text" placeholder="${esc(t('Search for apps'))}" value="${esc(ui.startQuery)}" data-input="start-q" spellcheck="false" autocomplete="off" aria-label="${esc(t('Search apps'))}"/></div>
    <div class="sm-sec">
      <div class="sm-h"><b>${t('Pinned')}</b><span class="sm-pill">${t('All apps')} ${I.chevR}</span></div>
      <div class="sm-grid">${pinned || `<p class="sm-none">${t('No apps match your search.')}</p>`}</div>
    </div>
    <div class="sm-sec">
      <div class="sm-h"><b>${t('Recommended')}</b></div>
      <div class="sm-recs">
        ${rec(appIcon('tips', 32), t('Get started'), t('How VelvetOS and the game work'), 'howto')}
        ${rec(appIcon('trophy', 32), t('Goals'), t('{done} of {total} complete', { done, total: GOALS.length }), 'flyout', { f: 'widgets' })}
        ${rec(appIcon('cells', 32), 'Ledger.xlsx', t('Cash {amount}', { amount: fmtMoney(s.cash) }), 'open-app', { app: 'cells' })}
        ${rec(`<span class="sm-ico">${I.refresh}</span>`, t('Load last save'), saveInfo, 'load')}
      </div>
    </div>
    <div class="sm-foot">
      <span class="sm-user"><span class="sm-av">${I.user}</span>${t('Manager')}</span>
      <span class="sm-sp"></span>
      <button class="sm-pow sm-set"${act('open-app', { app: 'settings' })} title="${esc(t('Settings'))}">${I.gear}</button>
      <button class="sm-pow${ui.powerOpen ? ' on' : ''}"${act('power')} title="${esc(t('Power'))}">${I.power}</button>
      ${
        ui.powerOpen
          ? `<div class="sm-powmenu">${btn(`${I.pause}${t('Sleep (pause game)')}`, 'sleep')}${btn(`${I.note}${t('Save now')}`, 'save')}${btn(`${I.refresh}${t('Restart (new game)')}`, 'new-game-ask')}${btn(`${I.user}${t('Sign out (to the title screen)')}`, 'sign-out')}${
              game.state.plot && !game.state.plot.ending ? btn(`${I.door}${t('Walk away (end your story)')}`, 'walk-away-ask') : ''
            }</div>`
          : ''
      }
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Quick settings
// ---------------------------------------------------------------------------

function battery(f: number) {
  const w = (14 * clamp(f, 0, 1)).toFixed(1);
  return `<svg class="ic batt${f < 0.25 ? ' low' : ''}" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="7" width="18" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="4" y="9" width="${w}" height="6" rx="1" fill="currentColor"/><path d="M21.6 10.5v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
}

/** What's playing in Encore, with controls — like the media card in Windows 11's Quick settings. */
function mediaCard(): string {
  const tr = music.current ? TRACK_BY_ID.get(music.current) : undefined;
  if (!tr) return '';
  return `<div class="qs-media">
    <button class="qs-media-t"${act('open-app', { app: 'music' })} title="${esc(t('Open {app}', { app: 'Encore' }))}">${trackArt(tr, 'md')}<span><b>${esc(tr.title)}</b><small>Encore</small></span></button>
    <div class="qs-media-b">${transport('qs-mb', false)}</div>
  </div>`;
}

export function quickSettings({ game }: Ctx): string {
  const s = game.state;
  const id = s.currentCityId;
  const cs = s.cities[id];
  const rec = game.bestStaff(id, 'receptionist');
  const bill = game.dailyCosts();
  const runway = bill > 0 ? s.cash / bill : Infinity;
  const tile = (on: boolean, icon: string, label: string, sub: string, name: string, disabled: boolean, title: string) =>
    `<div class="qs-t"><button class="qs-b${on ? ' on' : ''}"${act(name)}${disabled ? ' disabled' : ''} title="${esc(title)}">${icon}</button><span>${esc(label)}</span><small>${esc(sub)}</small></div>`;
  const runwayText =
    runway === Infinity
      ? t('No running costs')
      : runway <= 0
        ? t('In the red')
        : t('Runway {days} days', { days: runway >= 99 ? '99+' : runway.toFixed(1) });
  return `<div class="fly fly-quick" id="fly-quick">
    ${mediaCard()}
    <div class="qs-tiles">
      ${tile(cs.layLow, I.airplane, t('Lay low'), cs.unlocked ? cityName(id) : t('Not operating'), 'laylow', !cs.unlocked, t('No new inquiries, ads paused, heat cools faster. Rent and wages still apply.'))}
      ${tile(cs.autoScreen, I.headset, t('Auto-screen'), rec ? rec.name : t('Needs receptionist'), 'autoscreen', !rec && !cs.autoScreen, t('Your receptionist accepts or declines new inquiries on gut feeling'))}
      ${tile(s.lawyer, I.shield, t('Lawyer'), s.lawyer ? t('On retainer') : t('{cost}/day', { cost: fmtMoney(BALANCE.lawyerPerDay) }), 'lawyer', false, t('Halves fines and shortens police closures, in every city'))}
    </div>
    <div class="qs-meters">
      <div class="qs-m"><span>${I.flame}</span><div><div class="qs-mh"><b>${t('Heat')}</b><span>${cs.unlocked ? `${Math.round(cs.heat)} · ${esc(heatLabel(cs.heat))}` : '—'}</span></div><div class="qs-bar heat"><i style="width:${cs.heat.toFixed(1)}%"></i><em style="left:${BALANCE.raidHeatThreshold}%" title="${esc(t('Raids possible above {n}', { n: BALANCE.raidHeatThreshold }))}"></em></div></div></div>
      <div class="qs-m"><span>${I.star}</span><div><div class="qs-mh"><b>${t('Reputation')}</b><span>${cs.unlocked ? `${Math.round(cs.rep)} · ${esc(repLabel(cs.rep))}` : '—'}</span></div><div class="qs-bar rep"><i style="width:${cs.rep.toFixed(1)}%"></i></div></div></div>
      <div class="qs-m"><button class="qs-mute"${act('snd-mute')} title="${esc(sound.prefs.muted ? t('Unmute') : t('Mute'))}" aria-pressed="${sound.prefs.muted}">${sound.volume ? I.volume : I.mute}</button><div><div class="qs-mh"><b>${t('Volume')}</b><span>${Math.round(sound.volume * 100)}%</span></div><input class="qs-range" type="range" min="0" max="1" step="0.01" value="${sound.volume.toFixed(2)}" data-input="snd-vol" data-bus="master" aria-label="${esc(t('Volume'))}"/></div></div>
      <div class="qs-m"><span>${game.speed ? I.play : I.pause}</span><div><div class="qs-mh"><b>${t('Game speed')}</b><span>${game.speed ? `${game.speed}×` : t('Paused')}</span></div><input class="qs-range" type="range" min="0" max="${BALANCE.speeds.length - 1}" step="1" value="${game.speedIndex}" data-input="speed" aria-label="${esc(t('Game speed'))}"/></div></div>
    </div>
    <div class="qs-foot"><span class="qs-batt">${battery(runway === Infinity ? 1 : runway / 10)}<span>${esc(runwayText)}</span></span><span class="qs-sp"></span><span>${t('Tonight’s bill')} <b>${fmtMoney(bill)}</b></span></div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Notification center
// ---------------------------------------------------------------------------

export function notificationCenter({ game, ui }: Ctx): string {
  const s = game.state;
  const items = s.log.filter((e) => e.minute >= ui.notifClearedAt).slice(-30).reverse();
  const cards = items
    .map((e) => {
      const src = sourceOf(e.text, e.kind);
      const where = e.cityId ? ` · ${cityName(e.cityId)}` : '';
      return `<div class="nc-it ${e.kind}"${src.open ? act('open-app', { app: src.open }) : ''}><div class="nc-h">${appIcon(src.app, 16)}<span>${esc(src.name)}${esc(where)}</span><em>${esc(ago(s.minute - e.minute))}</em></div><p>${esc(src.body)}</p></div>`;
    })
    .join('');
  const today = game.day;
  const start = Math.max(1, Math.floor((today - 1) / 7) * 7 + 1 - 7);
  // The grid starts on Friday (Day 1 is a Friday).
  const head = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'].map((d) => `<span>${esc(dayInitial(d))}</span>`).join('');
  const cells = Array.from({ length: 35 }, (_, k) => {
    const d = start + k;
    if (d < 1) return '<i></i>';
    return `<i class="${d === today ? 'today' : d < today ? 'past' : ''}">${d}</i>`;
  }).join('');
  return `<div class="fly fly-notes" id="fly-notes">
    <div class="nc-panel">
      <div class="nc-top"><b>${t('Notifications')}</b>${items.length ? btn(esc(t('Clear all')), 'notes-clear', {}, { cls: 'nc-clear' }) : ''}</div>
      <div class="nc-list">${cards || `<p class="nc-none">${t('No new notifications')}</p>`}</div>
    </div>
    <div class="nc-cal">
      <div class="nc-cal-h"><b>${esc(t('{weekday}, Day {day}', { weekday: dayLong(game.weekday), day: today }))}</b><span>${fmtTime(game.minute)}</span></div>
      <div class="nc-cal-g">${head}${cells}</div>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Task view — every city is a desktop
// ---------------------------------------------------------------------------

function skyline(id: string): string {
  let h = hashHue(id) * 7 + 13;
  const rnd = () => {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    return h / 0x7fffffff;
  };
  let x = 0;
  let out = '';
  while (x < 200) {
    const w = 12 + rnd() * 22;
    const hh = 18 + rnd() * 52;
    out += `<rect x="${x.toFixed(1)}" y="${(80 - hh).toFixed(1)}" width="${(w - 2).toFixed(1)}" height="${hh.toFixed(1)}" fill="rgba(10,8,20,.85)"/>`;
    for (let wy = 80 - hh + 5; wy < 74; wy += 8) {
      for (let wx = x + 3; wx < x + w - 5; wx += 6) if (rnd() < 0.35) out += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="2.4" height="3" fill="currentColor" opacity=".9"/>`;
    }
    x += w;
  }
  return `<svg viewBox="0 0 200 80" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${out}</svg>`;
}

export function taskView({ game, ui }: Ctx): string {
  const s = game.state;
  const cards = CITY_ORDER.map((id) => {
    const def = CITIES[id];
    const cs = s.cities[id];
    const cur = id === s.currentCityId;
    const waiting = s.inquiries.filter((i) => i.cityId === id).length;
    const venues = game.venuesIn(id).length;
    const can = s.cash >= def.unlockCost;
    const style = `--sky1:${hex(def.theme.sky.dusk.top)};--sky2:${hex(def.theme.sky.dusk.horizon)};color:${hex(def.theme.accents[0])}`;
    const cost = fmtMoneyShort(def.unlockCost);
    const unlock = cs.unlocked
      ? ''
      : can
        ? confirmBtn(ui, `unlock-${id}`, esc(t('Expand · {cost}', { cost })), 'unlock', { city: id }, 'tv-unlock', esc(t('Confirm · {cost}', { cost })))
        : `<button class="tv-unlock" disabled title="${esc(t('You need {amount} more', { amount: fmtMoney(def.unlockCost - s.cash) }))}">${esc(t('Expand · {cost}', { cost }))}</button>`;
    const line = cs.unlocked
      ? t('{n, plural, one {# venue} other {# venues}} · Heat {heat} · Rep {rep}', { n: venues, heat: Math.round(cs.heat), rep: Math.round(cs.rep) })
      : t(def.tagline);
    return `<div class="tv-desk${cur ? ' cur' : ''}${cs.unlocked ? '' : ' locked'}">
      <button class="tv-thumb" style="${style}"${act('city', { city: id })} title="${esc(t('Switch to {city}', { city: cityName(id) }))}">${skyline(id)}${cs.unlocked ? '' : `<span class="tv-lock">${I.lock}</span>`}${
        waiting ? `<b class="tv-badge" title="${esc(t('{n, plural, one {# open inquiry} other {# open inquiries}}', { n: waiting }))}">${waiting}</b>` : ''
      }</button>
      <div class="tv-name"><b>${esc(cityName(id))}</b><span>${esc(line)}</span></div>
      ${unlock}
    </div>`;
  }).join('');
  return `<div class="fly fly-tv" id="fly-tv">
    <div class="tv-scrim"${act('flyout-close')}></div>
    <div class="tv-strip">
      <div class="tv-title"><b>${t('Desktops')}</b><span>${t('Each city runs on its own desktop')}</span></div>
      <div class="tv-desks">${cards}</div>
    </div>
  </div>`;
}

/** Day/time line used in a few places. */
export const dayLine = (minute: number) =>
  t('{weekday}, Day {day} · {time}', { weekday: dayLong(weekdayOf(dayOf(minute))), day: dayOf(minute), time: fmtTime(minute) });
