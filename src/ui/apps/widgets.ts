import { BALANCE, HOURLY_DEMAND, WEEKEND } from '../../config/game';
import { CITIES } from '../../config/cities';
import { t, tx } from '../../i18n';
import { GOALS } from '../../sim/events';
import type { Game } from '../../sim/game';
import { clamp, dayOf, fmtDuration, fmtMoney, fmtMoneyShort, fmtTime, heatLabel } from '../../util/format';
import { act, btn, esc, toggle } from '../html';
import { I } from '../icons';
import type { Ctx } from '../state';
import { cityName, companionStatus, dayLong, expectedPerDay, repLabel } from './common';
import { stripEmoji } from './events';

function gauge(v: number, label: string, sub: string, cls: string): string {
  const r = 34;
  const len = Math.PI * r;
  const f = clamp(v / 100, 0, 1);
  return `<div class="wg-gauge ${cls}">
    <svg viewBox="0 0 84 50" aria-hidden="true"><path d="M8 46a34 34 0 0 1 68 0" class="trk"/><path d="M8 46a34 34 0 0 1 68 0" class="val" style="stroke-dasharray:${(len * f).toFixed(1)} ${len.toFixed(1)}"/></svg>
    <b>${Math.round(v)}</b><span>${esc(label)}</span><small>${esc(sub)}</small>
  </div>`;
}

function sparkline(values: number[]): string {
  if (values.length < 2) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 200).toFixed(1)},${(44 - ((v - min) / span) * 40).toFixed(1)}`);
  return `<svg class="wg-spark" viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.join(' ')}" vector-effect="non-scaling-stroke"/><polygon points="0,48 ${pts.join(' ')} 200,48"/></svg>`;
}

function ago(m: number) {
  if (m < 60) return t('{n}m ago', { n: Math.max(1, Math.round(m)) });
  if (m < 1440) return t('{n}h ago', { n: Math.floor(m / 60) });
  return t('{n}d ago', { n: Math.floor(m / 1440) });
}

/** The Widgets board: a glanceable city overview (weather-style), money, heat and goals. */
export function renderWidgets({ game }: Ctx): string {
  const s = game.state;
  const id = s.currentCityId;
  const cs = s.cities[id];
  const h = game.hour;
  const tod = h >= 6 && h < 18 ? 'day' : h >= 18 && h < 20 ? 'dusk' : 'night';
  return `<div class="fly fly-widgets" id="fly-widgets">
    <div class="wg-head"><div><b>${fmtTime(game.minute)}</b><span>${esc(t('{weekday}, Day {day}', { weekday: dayLong(game.weekday), day: game.day }))}</span></div><span class="wg-sp"></span><span class="wg-tag">${t('Widgets')}</span></div>
    <div class="wg-grid">
      ${cityCard(game, tod)}
      ${cs.unlocked ? heatCard(game) : ''}
      ${cashCard(game)}
      ${cs.unlocked ? teamCard(game) : ''}
      ${heraldCard(game)}
      ${todoCard(game)}
      ${newsCard(game)}
    </div>
    <p class="wg-foot">${esc(t('Widgets show {city}. Switch cities in Task view.', { city: cityName(id) }))}</p>
  </div>`;
}

function cityCard(game: Game, tod: string): string {
  const s = game.state;
  const id = s.currentCityId;
  const def = CITIES[id];
  const cs = s.cities[id];
  const icon = tod === 'day' ? I.sun : tod === 'dusk' ? I.sunset : I.moon;
  const switcher = btn(`${I.taskview}${t('Switch city')}`, 'flyout', { f: 'taskview' }, { cls: 'wg-link' });
  if (!cs.unlocked) {
    const can = s.cash >= def.unlockCost;
    return `<section class="wg wg-city ${tod} wide">
      <div class="wg-city-top"><div><b>${esc(cityName(id))}</b><span>${esc(t(def.tagline))}</span></div>${switcher}</div>
      <p class="wg-city-blurb">${esc(t(def.blurb))}</p>
      <div class="wg-city-lock">${I.lock}<span>${t('You don’t operate here yet.')}</span>${btn(esc(t('Expand · {cost}', { cost: fmtMoney(def.unlockCost) })), 'unlock', { city: id }, { cls: 'wg-btn', disabled: !can })}</div>
    </section>`;
  }
  const perDay = expectedPerDay(game, id);
  const demand = CITIES[id].demand * game.demandMult(id);
  const mods = s.modifiers.filter((m) => m.cityId === id && m.until > s.minute);
  const hours = Array.from({ length: 6 }, (_, k) => {
    const hh = (game.hour + k + 1) % 24;
    const w = HOURLY_DEMAND[hh] / 2;
    return `<div><span>${String(hh).padStart(2, '0')}</span><i style="height:${Math.round(clamp(w, 0.1, 1) * 34)}px"></i></div>`;
  }).join('');
  const state = cs.layLow ? t('Laying low') : perDay ? t('Open for business') : t('No staffed venue open');
  return `<section class="wg wg-city ${tod} wide">
    <div class="wg-city-top"><div><b>${esc(cityName(id))}</b><span>${esc(t(def.tagline))}</span></div>${switcher}</div>
    <div class="wg-city-mid">
      <span class="wg-wx">${icon}</span>
      <div class="wg-big">${perDay ? `~${Math.round(perDay)}` : '0'}<small>${t('inquiries / day')}</small></div>
      <div class="wg-city-r">
        <span>${esc(t('Demand ×{n}', { n: demand.toFixed(2) }))}</span>
        <span>${WEEKEND.has(game.weekday) ? t('Weekend rush') : t('Weekday')}</span>
        <span>${state}</span>
      </div>
    </div>
    ${mods.length ? `<div class="wg-mods">${mods.map((m) => {
      const harmful = m.kind === 'police' ? m.mult > 1 : m.mult < 1;
      const when = (m.from ?? 0) > s.minute ? t('from Day {day}', { day: dayOf(m.from!) }) : t('{time} left', { time: fmtDuration(m.until - s.minute) });
      return `<span class="${harmful ? 'bad' : 'good'}">${esc(tx(m.label))} · ${esc(when)}</span>`;
    }).join('')}</div>` : ''}
    <div class="wg-hours" title="${esc(t('How busy the next hours usually are'))}">${hours}</div>
  </section>`;
}

function heatCard(game: Game): string {
  const cs = game.state.cities[game.state.currentCityId];
  const hcls = cs.heat >= BALANCE.raidHeatThreshold ? 'crit' : cs.heat >= 50 ? 'hi' : cs.heat >= 25 ? 'mid' : 'low';
  const tip = cs.heat >= BALANCE.raidHeatThreshold ? t('Heat is critical — raids possible at 21:00') : t('No new clients, heat cools {n}× faster', { n: BALANCE.layLowHeatDecayPerDay / BALANCE.heatDecayPerDay });
  return `<section class="wg wg-heat">
    <div class="wg-h">${I.flame}${esc(t('Police & reputation'))}</div>
    <div class="wg-gauges">${gauge(cs.heat, t('Heat'), heatLabel(cs.heat), `heat ${hcls}`)}${gauge(cs.rep, t('Reputation'), repLabel(cs.rep), 'rep')}</div>
    <div class="wg-laylow"><span><b>${t('Lay low')}</b><small>${esc(tip)}</small></span>${toggle(cs.layLow, 'laylow', {}, { cls: 'wg-tgl' })}</div>
  </section>`;
}

function cashCard(game: Game): string {
  const s = game.state;
  const days = s.ledger.slice(-7);
  const nets = days.map((d) => Object.values(d.lines).reduce((a, b) => a + b, 0));
  const hist: number[] = [];
  let c = s.cash;
  for (let i = days.length - 1; i >= 0; i--) {
    hist.unshift(c);
    c -= nets[i];
  }
  hist.unshift(c);
  const today = days.length && days[days.length - 1].day === game.day ? nets[nets.length - 1] : 0;
  const up = today >= 0;
  return `<section class="wg wg-cash"${act('open-app', { app: 'cells' })} title="${esc(t('Open Ledger.xlsx'))}">
    <div class="wg-h">${I.chart}Velvet Empire <em>VELV</em></div>
    <div class="wg-cash-v"><b class="${s.cash < 0 ? 'bad' : ''}">${fmtMoney(s.cash)}</b><span class="${up ? 'up' : 'down'}">${up ? I.up : I.down}${esc(t('{amount} today', { amount: fmtMoneyShort(Math.abs(today)) }))}</span></div>
    ${sparkline(hist)}
    <div class="wg-cash-f"><span>${t('Tonight’s bill')}</span><b>${fmtMoney(game.dailyCosts())}</b></div>
  </section>`;
}

function teamCard(game: Game): string {
  const id = game.state.currentCityId;
  const comps = game.companionsIn(id);
  const kinds = comps.map((c) => companionStatus(game, c).kind);
  const n = (k: string) => kinds.filter((x) => x === k).length;
  const venues = game.venuesIn(id);
  return `<section class="wg wg-team"${act('open-app', { app: 'people' })} title="${esc(t('Open Synergy HCM'))}">
    <div class="wg-h">${I.people}${t('Team')}</div>
    <div class="wg-team-g">
      <div><b>${n('session')}</b><span>${t('With clients')}</span></div>
      <div><b>${n('free') + n('booked')}</b><span>${t('Available')}</span></div>
      <div><b>${n('dayoff') + n('out') + n('tired')}</b><span>${t('Off or resting')}</span></div>
      <div><b>${game.staffIn(id).length}</b><span>${t('Staff')}</span></div>
      <div><b>${venues.length}/5</b><span>${t('Lots leased')}</span></div>
      <div><b>${venues.reduce((a, v) => a + game.busyRooms(v), 0)}</b><span>${t('Rooms busy')}</span></div>
    </div>
  </section>`;
}

function todoCard(game: Game): string {
  const done = new Set(game.state.goalsDone);
  const next = GOALS.filter((g) => !done.has(g.id)).slice(0, 4);
  const last = GOALS.filter((g) => done.has(g.id)).slice(-1);
  return `<section class="wg wg-todo">
    <div class="wg-h">${I.check}${t('To Do')}<em>${done.size}/${GOALS.length}</em></div>
    <ul>
      ${last.map((g) => `<li class="done"><span class="wg-chk">${I.check}</span>${esc(t(g.text))}</li>`).join('')}
      ${next.map((g) => `<li><span class="wg-chk"></span>${esc(t(g.text))}</li>`).join('') || `<li>${t('Every goal complete. Legendary.')}</li>`}
    </ul>
  </section>`;
}

function heraldCard(game: Game): string {
  const s = game.state;
  const items = [...(s.news ?? [])].reverse().slice(0, 4);
  return `<section class="wg wg-herald"${act('open-app', { app: 'news' })} title="${esc(t('Open The Nightly Herald'))}">
    <div class="wg-h">${I.newspaper}The Nightly Herald</div>
    <ul>${
      items
        .map((a) => {
          const meta = [t(a.category), a.cityId ? cityName(a.cityId) : '', a.impact.length ? t('affects business') : ''].filter(Boolean).join(' · ');
          return `<li class="${a.tone}${a.read ? '' : ' unread'}"><b>${esc(tx(a.headline))}</b><small>${esc(meta)}</small></li>`;
        })
        .join('') || `<li><b>${t('The presses are warming up.')}</b></li>`
    }</ul>
  </section>`;
}

function newsCard(game: Game): string {
  const s = game.state;
  const items = s.log.slice(-5).reverse();
  return `<section class="wg wg-news"${act('open-app', { app: 'events' })} title="${esc(t('Open Event Viewer'))}">
    <div class="wg-h">${I.globe}${t('Latest')}</div>
    <ul>${
      items
        .map((e) => `<li class="${e.kind}"><span>${esc(stripEmoji(tx(e.text)))}</span><small>${esc(`${e.cityId ? cityName(e.cityId) : t('Head office')} · ${ago(s.minute - e.minute)}`)}</small></li>`)
        .join('') || `<li><span>${t('Nothing yet. Quiet night.')}</span></li>`
    }</ul>
  </section>`;
}
