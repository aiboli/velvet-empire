import { BALANCE } from '../../config/game';
import { CITIES } from '../../config/cities';
import { VENUE_ORDER, VENUE_TYPES } from '../../config/venues';
import { lotCount } from '../../plan/build';
import { N_, t, tc } from '../../i18n';
import type { Game } from '../../sim/game';
import type { Venue } from '../../sim/types';
import { fmtDuration, fmtMoney, fmtMoneyShort, hex } from '../../util/format';
import { act, btn, confirmBtn, esc } from '../html';
import { I } from '../icons';
import type { Ctx, UIState } from '../state';
import { cityName, lockedCity, lotAddress } from './common';

const DECOR_NAMES = [N_('Basic'), N_('Stylish'), N_('Luxe'), N_('Iconic')];

/** Distant buildings that fill the sides when a photo is wider than the scene. */
const BACKDROP =
  '<g fill="#000" opacity=".16"><rect x="-190" y="40" width="50" height="62"/><rect x="-130" y="22" width="40" height="80"/><rect x="-82" y="52" width="62" height="50"/><rect x="214" y="30" width="44" height="72"/><rect x="264" y="50" width="56" height="52"/><rect x="328" y="16" width="36" height="86"/></g>';
const GROUND = `${BACKDROP}<rect x="-400" y="102" width="1000" height="18" fill="#2b2930"/><rect x="-400" y="100" width="1000" height="3" fill="#57525e"/>`;

/** Little "listing photos" for each venue type. Neon parts use currentColor. */
const PHOTO: Record<string, string> = {
  apartment: `<svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${GROUND}
    <rect x="8" y="46" width="46" height="56" fill="#4b4453"/><rect x="150" y="36" width="48" height="66" fill="#3f3a48"/>
    <rect x="60" y="14" width="82" height="88" fill="#8a6a5c"/><rect x="58" y="10" width="86" height="6" fill="#6e5348"/>
    <g fill="#ffd98a">${[24, 42, 60]
      .map((yy) => [68, 92, 116].map((xx) => `<rect x="${xx}" y="${yy}" width="16" height="11" rx="1"/>`).join(''))
      .join('')}</g>
    <rect x="60" y="78" width="82" height="24" fill="#5d4a42"/><rect x="66" y="83" width="36" height="17" fill="#8fd0e3" opacity=".85"/>
    <text x="84" y="81" font-size="5.5" font-family="Arial" font-weight="700" fill="#fff" text-anchor="middle">LAUNDRY</text>
    <rect x="110" y="82" width="15" height="20" fill="#241d22"/><rect x="128" y="72" width="12" height="8" rx="2" fill="currentColor"/></svg>`,
  parlor: `<svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${GROUND}
    <rect x="18" y="38" width="164" height="64" fill="#e9dccd"/><rect x="16" y="32" width="168" height="8" fill="#c9b49e"/>
    <path d="M24 60h152v7l-8 6H32l-8-6z" fill="#fff"/><path d="M24 60h19v7l-8 6h-3l-8-6zM62 60h19v13H62zM100 60h19v13h-19zM138 60h19v13h-19z" fill="currentColor" opacity=".9"/>
    <rect x="32" y="76" width="52" height="26" fill="#ffe7b8"/><rect x="116" y="76" width="52" height="26" fill="#ffe7b8"/>
    <rect x="92" y="76" width="16" height="26" fill="#3a2a2a"/>
    <rect x="70" y="43" width="60" height="11" rx="5.5" fill="currentColor"/><text x="100" y="51.5" font-size="8" font-family="Arial" font-weight="700" fill="#fff" text-anchor="middle">SPA</text>
    <circle cx="26" cy="97" r="6" fill="#3d8b57"/><circle cx="174" cy="97" r="6" fill="#3d8b57"/></svg>`,
  lounge: `<svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${GROUND}
    <rect x="8" y="20" width="184" height="82" fill="#2b2140"/><rect x="8" y="20" width="184" height="5" fill="currentColor"/>
    <g fill="#ff9ad5" opacity=".55">${[20, 46, 72, 98, 124, 150, 172]
      .map((xx) => `<rect x="${xx}" y="32" width="14" height="14" rx="1"/>`)
      .join('')}</g>
    <rect x="38" y="56" width="124" height="16" rx="3" fill="currentColor"/><text x="100" y="67.5" font-size="9" font-family="Arial" font-weight="700" fill="#fff" text-anchor="middle" letter-spacing="2">LOUNGE</text>
    <g fill="#fff6c2">${[44, 60, 76, 92, 108, 124, 140, 156].map((xx) => `<circle cx="${xx}" cy="74.5" r="1.4"/>`).join('')}</g>
    <rect x="86" y="78" width="28" height="24" fill="#120c1c"/>
    <rect x="68" y="90" width="3" height="12" fill="#d4af37"/><rect x="129" y="90" width="3" height="12" fill="#d4af37"/>
    <path d="M70 92q30 9 60 0" stroke="#b01e4b" stroke-width="2" fill="none"/></svg>`,
  villa: `<svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <path d="M-400 98Q-220 58 -20 88T380 82T640 98Z" fill="#000" opacity=".12"/><rect x="-400" y="98" width="1000" height="22" fill="#4f7a43"/>
    <rect x="44" y="52" width="112" height="48" fill="#f2ead8"/><path d="M36 54 100 20l64 34z" fill="#b5653e"/>
    <rect x="56" y="64" width="22" height="16" fill="#ffd98a"/><rect x="122" y="64" width="22" height="16" fill="#ffd98a"/>
    <rect x="91" y="68" width="18" height="32" fill="#7a4a2a"/><circle cx="100" cy="44" r="3.4" fill="currentColor"/>
    <path d="M176 100q-4-30 4-52" stroke="#7b5a3a" stroke-width="4" fill="none"/>
    <path d="M180 48q-20-6-28 6M180 48q18-10 26 2M180 48q-6-16-20-18M180 48q10-16 22-14" stroke="#3f8f4a" stroke-width="5" fill="none" stroke-linecap="round"/>
    <rect x="6" y="104" width="44" height="8" rx="4" fill="#5ec8e5"/></svg>`,
};

/** Keyring: a property-listings style manager for venues and vacant lots. */
export function renderProperties({ game, ui }: Ctx): string {
  const s = game.state;
  const id = s.currentCityId;
  const cs = s.cities[id];
  const venues = game.venuesIn(id);
  const vacant = lotCount(id) - venues.length;
  const night = game.hour >= 19 || game.hour < 6;
  const tab = (tb: UIState['propTab'], label: string, n: number) =>
    `<button class="${ui.propTab === tb ? 'on' : ''}"${act('prop-tab', { t: tb })}>${esc(label)}<span>${n}</span></button>`;
  const body = !cs.unlocked ? lockedCity(game, 'Keyring') : ui.propTab === 'mine' ? mine(game, ui, id, night) : lease(game, ui, id, night);
  return `<div class="kr">
    <header class="kr-top">
      <span class="kr-logo">${I.key}<b>keyring</b></span>
      <nav class="kr-tabs">${tab('mine', t('My properties'), venues.length)}${tab('lease', t('Find a lease'), cs.unlocked ? vacant : 0)}</nav>
      <span class="kr-sp"></span>
      <span class="kr-loc">${I.pin}${esc(cityName(id))}</span>
      <button class="kr-help"${act('help', { app: 'properties' })}>${I.help}${t('Help')}</button>
    </header>
    <div class="kr-body">${body}</div>
  </div>`;
}

function mine(game: Game, ui: UIState, cityId: string, night: boolean): string {
  const venues = game.venuesIn(cityId).sort((a, b) => a.lot - b.lot);
  if (!venues.length) {
    return `<div class="kr-empty">${I.home}<b>${esc(t('No properties in {city} yet', { city: cityName(cityId) }))}</b><span>${t('Lease a vacant lot to open your first venue here.')}</span>${btn(
      esc(t('Find a lease')),
      'prop-tab',
      { t: 'lease' },
      { cls: 'kr-btn primary' },
    )}</div>`;
  }
  const rent = venues.reduce((a, v) => a + game.venueRent(v), 0);
  const rooms = venues.reduce((a, v) => a + VENUE_TYPES[v.typeId].rooms, 0);
  const busy = venues.reduce((a, v) => a + game.busyRooms(v), 0);
  const closed = venues.filter((v) => !game.isOpen(v)).length;
  return `<div class="kr-sum">
      <div><b>${venues.length}</b><span>${tc('real estate', 'Properties')}</span></div>
      <div><b>${fmtMoney(rent)}</b><span>${t('Rent per day')}</span></div>
      <div><b>${busy}/${rooms}</b><span>${t('Rooms in use')}</span></div>
      <div class="${closed ? 'bad' : ''}"><b>${closed}</b><span>${t('Closed by police')}</span></div>
    </div>
    <div class="kr-grid">${venues.map((v) => venueCard(game, ui, v, night)).join('')}</div>`;
}

function venueCard(game: Game, ui: UIState, v: Venue, night: boolean): string {
  const s = game.state;
  const vt = VENUE_TYPES[v.typeId];
  const open = game.isOpen(v);
  const decorCost = game.decorCost(v);
  const clean = game.cleanCost(v);
  const condCls = v.condition < 35 ? 'bad' : v.condition < 60 ? 'warn' : 'good';
  const badge = open ? t('Open') : t('Closed by police · {time}', { time: fmtDuration(v.closedUntil - s.minute) });
  const specs = t('{rooms, plural, one {<b>#</b> room} other {<b>#</b> rooms}}<i></i><b>{comps}</b> companions<i></i><b>{staff}</b> staff', {
    rooms: vt.rooms,
    comps: `${game.companionsAt(v.id).length}/${vt.companionSlots}`,
    staff: `${game.staffAt(v.id).length}/${vt.staffSlots}`,
  });
  return `<article class="kr-card${ui.focusLot === v.lot ? ' focus' : ''}" id="lot-${v.lot}"${act('focus-lot', { lot: v.lot })}>
    <div class="kr-photo${night ? ' night' : ''}" style="color:${hex(vt.neon)}">${PHOTO[v.typeId]}
      <span class="kr-badge ${open ? 'open' : 'closed'}">${esc(badge)}</span>
      <span class="kr-kind">${esc(t(vt.name))}</span>
    </div>
    <div class="kr-info">
      <div class="kr-row1"><span class="kr-price">${fmtMoney(game.venueRent(v))}<small>${t('/day')}</small></span><span class="kr-occ">${esc(
        t('{busy}/{rooms} in use now', { busy: game.busyRooms(v), rooms: vt.rooms }),
      )}</span></div>
      <div class="kr-specs">${specs}</div>
      <div class="kr-name">${esc(v.name)}</div>
      <div class="kr-addr">${esc(t('{address}, {city} · Lot {n}', { address: lotAddress(v.cityId, v.lot), city: cityName(v.cityId), n: v.lot + 1 }))}</div>
      <div class="kr-metrics">
        <div><span>${t('Cleanliness')}</span><span class="kr-bar ${condCls}"><i style="width:${v.condition.toFixed(0)}%"></i></span><b>${Math.round(v.condition)}%</b></div>
        <div><span>${t('Interior')}</span><span class="kr-stars">${'★'.repeat(v.decor)}<em>${'★'.repeat(BALANCE.maxDecor - v.decor)}</em></span><b>${esc(t(DECOR_NAMES[v.decor]))}</b></div>
      </div>
      <div class="kr-actions">
        ${
          v.decor < BALANCE.maxDecor
            ? btn(`${I.sparkle}${esc(t('Renovate · {cost}', { cost: fmtMoneyShort(decorCost) }))}`, 'decor', { id: v.id }, {
                cls: 'kr-btn',
                disabled: s.cash < decorCost,
                title: t('Upgrade the interior: happier clients, and wealthier clients feel at home'),
              })
            : `<span class="kr-maxed">${t('Fully renovated')}</span>`
        }
        ${btn(`${I.broom}${esc(t('Clean · {cost}', { cost: fmtMoney(clean) }))}`, 'clean', { id: v.id }, { cls: 'kr-btn', disabled: v.condition >= 99 || s.cash < clean, title: t('Deep clean to 100%') })}
        ${btn(`${I.map}${t('Map')}`, 'focus-lot', { lot: v.lot }, { cls: 'kr-btn ghost', title: t('Show on the city map') })}
        ${confirmBtn(ui, `giveup-${v.id}`, esc(t('End lease')), 'giveup', { id: v.id }, 'kr-btn danger', esc(t('Confirm: end lease')))}
      </div>
    </div>
  </article>`;
}

function lease(game: Game, ui: UIState, cityId: string, night: boolean): string {
  const vacant = Array.from({ length: lotCount(cityId) }, (_, i) => i).filter((i) => !game.venueAt(cityId, i));
  const city = cityName(cityId);
  if (!vacant.length) {
    return `<div class="kr-empty">${I.key}<b>${esc(t('No vacant lots in {city}', { city }))}</b><span>${t('Every lot is leased. End a lease to free one up.')}</span></div>`;
  }
  const f = ui.focusLot;
  if (f !== null && vacant.includes(f)) vacant.sort((a, b) => (a === f ? -1 : b === f ? 1 : a - b));
  const lots = vacant
    .map((lot) => {
      const plans = VENUE_ORDER.map((type) => plan(game, cityId, lot, type, night)).join('');
      return `<section class="kr-lot${f === lot ? ' focus' : ''}" id="lot-${lot}"${act('focus-lot', { lot })}>
        <header><span class="kr-lot-pin">${I.pin}</span><div><b>${esc(lotAddress(cityId, lot))}</b><span>${esc(t('Lot {n} · Vacant · {city}', { n: lot + 1, city }))}</span></div>${btn(
          `${I.map}${t('Map')}`,
          'focus-lot',
          { lot },
          { cls: 'kr-btn ghost' },
        )}</header>
        <div class="kr-plans">${plans}</div>
      </section>`;
    })
    .join('');
  const lead = t('{n, plural, one {# vacant lot} other {# vacant lots}} in {city}. Choose a floor plan to sign — setup is paid up front, rent every midnight.', {
    n: vacant.length,
    city,
  });
  return `<p class="kr-lead">${esc(lead)}</p>${lots}`;
}

function plan(game: Game, cityId: string, lot: number, type: string, night: boolean): string {
  const vt = VENUE_TYPES[type];
  const cost = game.leaseCost(cityId, type);
  const full = game.venueSetupCost(cityId, type);
  const rent = Math.round(vt.rentPerDay * CITIES[cityId].rentMult);
  const vis = vt.visibility >= 1.2 ? t('High') : vt.visibility >= 0.8 ? t('Medium') : t('Low');
  const chips = [
    t('{n, plural, one {# room} other {# rooms}}', { n: vt.rooms }),
    t('{stars} class', { stars: '★'.repeat(vt.class + 1) }),
    t('Street profile: {level}', { level: vis }),
    vt.walkInsPerDay ? t('Walk-ins') : '',
    t('Up to {n} companions', { n: vt.companionSlots }),
  ].filter(Boolean);
  return `<div class="kr-plan">
    <div class="kr-photo sm${night ? ' night' : ''}" style="color:${hex(vt.neon)}">${PHOTO[type]}</div>
    <div class="kr-plan-b">
      <b>${esc(t(vt.name))}</b>
      <p>${esc(t(vt.desc))}</p>
      <div class="kr-chips">${chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div>
      ${cost < full ? `<p class="kr-deal">${esc(t('Fast-tracked: half price (usually {cost})', { cost: fmtMoney(full) }))}</p>` : ''}
      <div class="kr-plan-f"><span><b>${fmtMoney(rent)}</b>${t('/day')}</span>${btn(esc(t('Sign lease · {cost}', { cost: fmtMoneyShort(cost) })), 'lease', { lot, type }, {
        cls: 'kr-btn primary',
        disabled: game.state.cash < cost,
        title: game.state.cash < cost ? t('You need {cost}', { cost: fmtMoney(cost) }) : '',
      })}</div>
    </div>
  </div>`;
}
