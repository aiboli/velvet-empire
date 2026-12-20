import { t, tx } from '../../i18n';
import { rideTrips, unavailableText } from '../../sim/schedule';
import type { Game } from '../../sim/game';
import type { Booking, Companion } from '../../sim/types';
import { dayOf, fmtMoney, fmtTime, hashHue, initials, pct } from '../../util/format';
import { act, esc } from '../html';
import { I, appIcon } from '../icons';
import type { Ctx, UIState } from '../state';
import { cityName, clientName, dayInitial, dayLong, dayShort, lockedCity, lotAddress, platformName, statusLabel, weekdayOf } from './common';

/** Pixel height of one hour in the day grid. */
export const HOUR_PX = 44;

/** A calendar "day" runs 08:00 → 08:00, so each night's bookings sit on one page. */
export const DAY_START = 8 * 60;
export const bizDay = (minute: number) => dayOf(minute - DAY_START);
export const bizStart = (day: number) => (day - 1) * 1440 + DAY_START;

const dayTitle = (day: number) => t('{weekday}, Day {day}', { weekday: dayLong(weekdayOf(day)), day });

/** A Google/Outlook-style calendar: one column per companion, events per booking. */
export function renderCalendar({ game, ui }: Ctx): string {
  const s = game.state;
  const cityId = s.currentCityId;
  const day = ui.calDay ?? bizDay(game.minute);
  const top = topBar(game, ui, day);
  if (!s.cities[cityId].unlocked) return `<div class="gc">${top}<div class="gc-locked">${lockedCity(game, t('Calendar'))}</div></div>`;
  const comps = game.companionsIn(cityId).sort((a, b) => a.venueId - b.venueId || a.name.localeCompare(b.name));
  const shown = comps.filter((c) => !ui.calHidden.includes(c.id));
  const bookings = s.bookings.filter((b) => b.cityId === cityId);
  const main = ui.calView === 'day' ? dayView(game, ui, day, shown, bookings) : scheduleView(game, ui, bookings);
  return `<div class="gc">${top}<div class="gc-main">${sidebar(game, ui, day, comps, bookings)}${main}${detail(game, ui)}</div></div>`;
}

function topBar(game: Game, ui: UIState, day: number): string {
  const views = (['day', 'schedule'] as const)
    .map((v) => `<button class="${ui.calView === v ? 'on' : ''}"${act('cal-view', { v })}>${v === 'day' ? t('Day') : t('Schedule')}</button>`)
    .join('');
  return `<div class="gc-top">
    <div class="gc-brand">${appIcon('calendar', 30, game.day)}<span>${t('Calendar')}</span></div>
    <button class="gc-btn"${act('cal-today')}>${t('Today')}</button>
    <span class="gc-arrows"><button class="gc-ico"${act('cal-nav', { d: -1 })} title="${esc(t('Previous day'))}">${I.chevL}</button><button class="gc-ico"${act('cal-nav', { d: 1 })} title="${esc(t('Next day'))}">${I.chevR}</button></span>
    <h2 class="gc-title">${esc(dayTitle(day))}<small>08:00 – 08:00</small></h2>
    <span class="gc-sp"></span>
    <span class="gc-city">${I.pin}${esc(cityName(game.state.currentCityId))}</span>
    <button class="gc-ico gc-help"${act('help', { app: 'calendar' })} title="${esc(t('Support (F1)'))}">${I.help}</button>
    <div class="gc-views">${views}</div>
  </div>`;
}

function sidebar(game: Game, ui: UIState, day: number, comps: Companion[], bookings: Booking[]): string {
  const today = bizDay(game.minute);
  const busy = new Set(bookings.filter((b) => b.status !== 'cancelled').map((b) => bizDay(b.start)));
  const week0 = Math.max(0, Math.floor((day - 1) / 7) - 1);
  // Day 1 is a Friday, so the grid's columns start on Friday.
  const head = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'].map((d) => `<span>${esc(dayInitial(d))}</span>`).join('');
  let cells = '';
  for (let w = week0; w < week0 + 5; w++) {
    for (let k = 0; k < 7; k++) {
      const d = w * 7 + k + 1;
      const cls = [d === today ? 'today' : '', d === day ? 'sel' : '', busy.has(d) ? 'dot' : ''].join(' ');
      cells += `<button class="${cls}"${act('cal-goto', { d })} title="${esc(t('Day {day}', { day: d }))}">${d}</button>`;
    }
  }
  const cals = comps
    .map((c) => {
      const on = !ui.calHidden.includes(c.id);
      return `<button class="gc-cal"${act('cal-toggle', { id: c.id })}><span class="gc-chk ${on ? 'on' : ''}" style="--h:${hashHue(c.name)}">${on ? I.check : ''}</span><span>${esc(c.name)}</span></button>`;
    })
    .join('');
  return `<aside class="gc-side">
    <button class="gc-create" disabled title="${esc(t('New bookings are made by accepting clients in Messages'))}">${I.plus}<span>${t('Create')}</span></button>
    <div class="gc-mini"><div class="gc-mini-h">${esc(t('Days {from} – {to}', { from: week0 * 7 + 1, to: (week0 + 5) * 7 }))}</div><div class="gc-mini-g">${head}${cells}</div></div>
    <div class="gc-cals"><div class="gc-cals-h">${t('My calendars')}</div>${cals || `<p class="gc-none">${t('No companions here yet.')}</p>`}</div>
  </aside>`;
}

function dayView(game: Game, ui: UIState, day: number, comps: Companion[], bookings: Booking[]): string {
  if (!comps.length) {
    return `<section class="gc-day"><div class="gc-empty">${I.people}<b>${t('No calendars to show')}</b><span>${t('Hire companions in Hirewire — each one gets a column here.')}</span></div></section>`;
  }
  const d0 = bizStart(day);
  const d1 = d0 + 1440;
  const now = game.minute;
  const head = comps
    .map((c) => {
      const v = game.venue(c.venueId);
      return `<div class="gc-hc"><span class="gc-hav" style="--h:${hashHue(c.name)}">${esc(initials(c.name))}</span><span class="gc-hn"><b>${esc(c.name)}</b><small>${v ? esc(v.name) : ''}</small></span></div>`;
    })
    .join('');
  const cols = comps
    .map((c) => column(game, ui, c, bookings.filter((b) => b.companionId === c.id && b.end > d0 && b.start < d1), d0, now))
    .join('');
  const startHour = DAY_START / 60;
  const hours = Array.from({ length: 24 }, (_, k) => {
    const h = (startHour + k) % 24;
    return `<span style="top:${k * HOUR_PX}px">${k ? `${String(h).padStart(2, '0')}:00` : ''}</span>`;
  }).join('');
  const midnight = (24 - startHour) * HOUR_PX;
  const nowLine = now >= d0 && now < d1 ? `<div class="gc-now" style="top:${(((now - d0) / 60) * HOUR_PX).toFixed(1)}px"></div>` : '';
  return `<section class="gc-day">
    <div class="gc-head" style="--cols:${comps.length}"><div class="gc-tz">${day === bizDay(now) ? t('Today') : ''}</div>${head}</div>
    <div class="gc-scroll" data-cal-scroll="${day}">
      <div class="gc-grid" style="--cols:${comps.length};height:${24 * HOUR_PX}px">
        <div class="gc-gutter">${hours}</div>${cols}
        <div class="gc-midnight" style="top:${midnight}px"><span>${esc(dayTitle(day + 1))}</span></div>${nowLine}
      </div>
    </div>
  </section>`;
}

function column(game: Game, ui: UIState, c: Companion, list: Booking[], d0: number, now: number): string {
  const d1 = d0 + 1440;
  const y = (m: number) => ((m - d0) / 60) * HOUR_PX;
  const parts: string[] = [];
  const shade = (from: number, to: number, cls: string, label: string) => {
    const a = Math.max(d0, from);
    const b = Math.min(d1, to);
    if (b > a) parts.push(`<div class="gc-ooo ${cls}" style="top:${y(a).toFixed(1)}px;height:${(y(b) - y(a)).toFixed(1)}px"><span>${esc(label)}</span></div>`);
  };
  if (c.unavailableReason) shade(now, c.unavailableUntil, c.unavailableReason, unavailableText(c.unavailableReason));
  const v = game.venue(c.venueId);
  if (v && v.closedUntil > now) shade(now, v.closedUntil, 'closed', t('Venue closed by police'));
  const lanes: number[] = [];
  for (const b of list.slice().sort((a, z) => a.start - z.start)) {
    let lane = lanes.findIndex((end) => end <= b.start);
    if (lane < 0) {
      lane = lanes.length;
      lanes.push(b.end);
    } else lanes[lane] = b.end;
    const top = y(Math.max(b.start, d0));
    const h = Math.max(20, y(Math.min(b.end, d1)) - top - 2);
    const status = b.status === 'scheduled' ? '' : ` · ${statusLabel(b.status)}`;
    // A ride: hatched blocks for the drive there and back (the companion can't work then).
    if (b.ride) {
      const r = b.ride;
      const { out, back } = rideTrips(b);
      for (const [leg, taxi] of [[out, r.taxi], [back, r.taxi || r.back === 'taxi']] as const) {
        if (!leg) continue;
        const a0 = Math.max(d0, leg[0]);
        const z0 = Math.min(d1, leg[1]);
        const m = leg[1] - leg[0];
        const tip = taxi ? t('Taxi · {m} min', { m }) : t('Driving · {m} min', { m });
        if (z0 > a0) parts.push(`<div class="gc-ride" style="top:${y(a0).toFixed(1)}px;height:${(y(z0) - y(a0)).toFixed(1)}px;--lane:${lane}" title="${esc(tip)}">${I.car}</div>`);
      }
    }
    const venue = game.venue(b.venueId);
    const where = b.place ? ` · ${b.place}` : b.ride && venue ? ` · ${venue.name}` : '';
    parts.push(
      `<div class="gc-ev st-${b.status}${b.ride ? ' ride' : ''}${ui.calSel === b.id ? ' sel' : ''}${h < 40 ? ' short' : ''}" id="ev-${b.id}" style="top:${top.toFixed(1)}px;height:${h.toFixed(1)}px;--lane:${lane}"${act('cal-sel', { id: b.id })}><b>${b.ride ? I.car : ''}${esc(clientName(b))}</b><span>${fmtTime(b.start)} – ${fmtTime(b.end)}${esc(where)}${esc(status)}</span></div>`,
    );
  }
  return `<div class="gc-col" style="--h:${hashHue(c.name)}">${parts.join('')}</div>`;
}

function scheduleView(game: Game, ui: UIState, bookings: Booking[]): string {
  const today = bizDay(game.minute);
  const list = bookings.filter((b) => bizDay(b.start) >= today - 1).sort((a, b) => a.start - b.start);
  if (!list.length) {
    return `<section class="gs"><div class="gc-empty">${I.clock}<b>${t('Nothing on the schedule')}</b><span>${t('Accept clients in Messages and they’ll show up here.')}</span></div></section>`;
  }
  const days = new Map<number, Booking[]>();
  for (const b of list) {
    const d = bizDay(b.start);
    const arr = days.get(d);
    if (arr) arr.push(b);
    else days.set(d, [b]);
  }
  let html = '';
  for (const [d, items] of days) {
    const rows = items
      .map((b) => {
        const c = game.companion(b.companionId);
        const v = game.venue(b.venueId);
        const line = t('<b>{client}</b> with {companion} · {venue}', {
          client: esc(clientName(b)),
          companion: c ? esc(c.name) : t('a former companion'),
          venue: b.place ? esc(b.place) : v ? esc(v.name) : t('closed venue'),
        });
        return `<div class="gs-it${ui.calSel === b.id ? ' sel' : ''}" id="gs-${b.id}"${act('cal-sel', { id: b.id })}>
          <span class="gs-dot" style="--h:${c ? hashHue(c.name) : 0}"></span>
          <span class="gs-time">${fmtTime(b.start)} – ${fmtTime(b.end)}</span>
          <span class="gs-t">${line}</span>
          <span class="gc-chip st-${b.status}">${esc(statusLabel(b.status))}</span>
        </div>`;
      })
      .join('');
    html += `<div class="gs-day${d === today ? ' today' : ''}"><div class="gs-date"><b>${d}</b><span>${esc(dayShort(weekdayOf(d)).toUpperCase())}</span></div><div class="gs-items">${rows}</div></div>`;
  }
  return `<section class="gs">${html}</section>`;
}

function detail(game: Game, ui: UIState): string {
  const b = ui.calSel !== null ? game.state.bookings.find((x) => x.id === ui.calSel) : undefined;
  if (!b) return '';
  const c = game.companion(b.companionId);
  const v = game.venue(b.venueId);
  const d = dayOf(b.start);
  const house = c ? Math.round(b.budget * (1 - c.cut)) : null;
  const money = [b.deposit ? t('{amount} deposit paid', { amount: fmtMoney(b.deposit) }) : t('No deposit'), house !== null ? t('house share {amount}', { amount: fmtMoney(house) }) : '']
    .filter(Boolean)
    .join(' · ');
  return `<aside class="gc-detail">
    <div class="gcd-tools"><button class="gc-ico"${act('cal-sel', { id: 0 })} title="${esc(t('Close'))}">${I.x}</button></div>
    <div class="gcd-title"><span class="gcd-sq" style="--h:${c ? hashHue(c.name) : 0}"></span><div><h3>${esc(clientName(b))}</h3><p>${esc(dayTitle(d))} · ${fmtTime(b.start)} – ${fmtTime(b.end)}</p></div></div>
    <div class="gcd-row">${I.tag}<div><span class="gc-chip st-${b.status}">${esc(statusLabel(b.status))}</span>${b.regular ? `<span class="gc-chip reg">${t('Regular')}</span>` : ''}</div></div>
    <div class="gcd-row">${I.user}<div>${c ? esc(c.name) : t('Former companion')}<small>${c ? esc(t('Companion · keeps {share}', { share: pct(c.cut) })) : ''}</small></div></div>
    <div class="gcd-row">${I.pin}<div>${b.place ? esc(b.place) : v ? esc(v.name) : t('Closed venue')}<small>${b.place ? esc(cityName(b.cityId)) : v ? `${esc(lotAddress(v.cityId, v.lot))}, ${esc(cityName(v.cityId))}` : ''}</small></div></div>
    <div class="gcd-row">${I.dollar}<div>${fmtMoney(b.budget)}<small>${esc(money)}</small></div></div>
    ${rideRow(game, b)}
    <div class="gcd-row">${I.bubble}<div>${esc(platformName(b.platformId))}<small>${t('Booked via')}</small></div></div>
    ${b.note ? `<div class="gcd-row">${I.note}<div>${esc(tx(b.note))}</div></div>` : ''}
  </aside>`;
}

/** The detail panel's ride line: who drives, from where, and how it went. */
function rideRow(game: Game, b: Booking): string {
  const r = b.ride;
  if (!r) return '';
  const from = game.venue(r.from);
  const to = game.venue(b.venueId);
  const staffName = (id: number) => game.state.staff.find((x) => x.id === id)?.name;
  const driver = staffName(r.driverId);
  const who = r.taxi ? t('Taxi') : driver ? t('{name} (driver)', { name: driver }) : t('Former driver');
  const backBy =
    r.taxi || !rideTrips(b).out
      ? ''
      : r.back === 'none'
        ? t('no ride back — detained')
        : r.back === 'taxi'
          ? t('taxi back')
          : r.backDriverId !== undefined && r.backDriverId !== r.driverId
            ? t('{name} drove back', { name: staffName(r.backDriverId) ?? t('another driver') })
            : '';
  const how = [
    t('{from} → {to}', { from: from?.name ?? '—', to: to?.name ?? '—' }),
    t('{m} min each way', { m: r.minutes }),
    r.late ? t('arrived late') : '',
    backBy,
  ]
    .filter(Boolean)
    .join(' · ');
  return `<div class="gcd-row ride">${I.car}<div>${esc(who)}<small>${esc(how)}</small></div></div>`;
}
