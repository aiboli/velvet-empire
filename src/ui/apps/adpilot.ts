import { CITIES } from '../../config/cities';
import { AD_PLATFORMS, PLATFORMS, type PlatformDef } from '../../config/platforms';
import { t } from '../../i18n';
import { inquirySources, type RateSource } from '../../sim/inquiries';
import type { Game } from '../../sim/game';
import { fmtMoney } from '../../util/format';
import { act, btn, esc, toggle } from '../html';
import { I } from '../icons';
import type { Ctx } from '../state';
import { cityName, lockedCity, platformName } from './common';

function lvl(v: number, lo: number, hi: number): [string, string] {
  return v < lo ? [t('Low'), 'low'] : v < hi ? [t('Medium'), 'mid'] : [t('High'), 'high'];
}

/** AdPilot: an ads-manager style table of advertising campaigns. */
export function renderAdPilot({ game }: Ctx): string {
  const s = game.state;
  const cityId = s.currentCityId;
  const cs = s.cities[cityId];
  const def = CITIES[cityId];
  const city = cityName(cityId);
  const head = `<header class="ap-top">
    <span class="ap-logo">${I.megaphone}<b>AdPilot</b><em>${t('Ads Manager')}</em></span>
    <span class="ap-acct">${I.user}<span>Velvet Empire · ${esc(city)}</span>${I.chevD}</span>
    <span class="ap-sp"></span><button class="ap-ico"${act('help', { app: 'adpilot' })} title="${esc(t('Help (F1)'))}">${I.help}</button><span class="ap-ico">${I.bell}</span><span class="ap-ico">${I.gear}</span>
  </header>`;
  if (!cs.unlocked) return `<div class="ap">${head}<div class="ap-body">${lockedCity(game, 'AdPilot')}</div></div>`;

  const sources = inquirySources(game, cityId);
  const total = sources.reduce((a, x) => a + x.perDay, 0);
  const mult = def.demand * game.demandMult(cityId);
  const estimate = (p: PlatformDef) => p.perDay * (p.repScaling ? 0.5 + cs.rep / 100 : 1) * mult;
  const today = s.ledger.find((L) => L.day === game.day);
  const spent = -(today?.lines.Advertising ?? 0);
  const budget = AD_PLATFORMS.filter((p) => cs.ads[p.id] && cs.rep >= p.minRep).reduce((a, p) => a + game.adCost(cityId, p.id), 0);
  const delivering = sources.length > 0;

  let notice = '';
  if (cs.layLow) {
    notice = `<div class="ap-notice warn">${I.warn}<span>${t('<b>Delivery paused.</b> Reduced operations (lay low) is on in {city}, so no campaigns run and no inquiries arrive.', {
      city: esc(city),
    })}</span>${btn(esc(t('Resume')), 'laylow', {}, { cls: 'ap-btn' })}</div>`;
  } else if (!delivering) {
    notice = `<div class="ap-notice warn">${I.warn}<span>${t('<b>Campaigns can’t deliver.</b> Keep a venue open with at least one companion in {city}.', { city: esc(city) })}</span></div>`;
  }

  const mix = sources.length
    ? `<div class="ap-mix"><div class="ap-mix-h"><b>${t('Inquiry sources')}</b><span>${t('Expected share of today’s volume')}</span></div>
        <div class="ap-mix-bar">${sources
          .map(
            (x) =>
              `<i style="flex:${x.perDay.toFixed(3)};background:${PLATFORMS[x.platformId].color}" title="${esc(
                t('{platform} ~{n}/day', { platform: platformName(x.platformId), n: x.perDay.toFixed(1) }),
              )}"></i>`,
          )
          .join('')}</div>
        <div class="ap-mix-l">${sources
          .map((x) => `<span><i style="background:${PLATFORMS[x.platformId].color}"></i>${esc(platformName(x.platformId))} <b>${Math.round((x.perDay / total) * 100)}%</b></span>`)
          .join('')}</div></div>`
    : '';

  const rows =
    AD_PLATFORMS.map((p) => paidRow(game, cityId, p, sources, estimate(p))).join('') +
    ['organic', 'walkin'].map((id) => freeRow(id, sources)).join('');

  const status = cs.layLow ? t('Paused') : delivering ? t('Active') : t('Limited');
  return `<div class="ap">${head}
    <div class="ap-body">
      <div class="ap-h1"><h1>${t('Campaigns')}</h1><span class="ap-tabs"><b>${t('Campaigns')}</b><span>${t('Ad sets')}</span><span>${t('Ads')}</span></span></div>
      ${notice}
      <div class="ap-kpis">
        <div><span>${t('Amount spent today')}</span><b>${fmtMoney(spent)}</b></div>
        <div><span>${t('Daily budget')}</span><b>${fmtMoney(budget)}</b><small>${t('Billed at midnight')}</small></div>
        <div><span>${t('Inquiries / day')}</span><b>~${total.toFixed(1)}</b><small>${t('All sources')}</small></div>
        <div><span>${t('Account status')}</span><b class="${cs.layLow ? 'warn' : delivering ? 'ok' : 'warn'}">${status}</b></div>
      </div>
      ${mix}
      <div class="ap-table-wrap"><table class="ap-table">
        <thead><tr><th></th><th>${t('Campaign')}</th><th>${t('Delivery')}</th><th class="num">${t('Budget')}</th><th class="num">${t('Results')}</th><th class="num">${t(
          'Cost per result',
        )}</th><th>${t('Audience')}</th><th>${t('Spam rate')}</th><th>${t('Sting risk')}</th><th class="num">${t('Heat')}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <p class="ap-fine">${t(
        'Starting a campaign charges the rest of today up front; budgets bill nightly at 00:00. Each platform attracts a different crowd — cheap reach brings more time-wasters and more attention from the vice squad.',
      )}</p>
    </div>
  </div>`;
}

function paidRow(game: Game, cityId: string, p: PlatformDef, sources: RateSource[], est: number): string {
  const cs = game.state.cities[cityId];
  const on = !!cs.ads[p.id];
  const locked = cs.rep < p.minRep;
  let delivery: [string, string, string];
  if (locked)
    delivery = on
      ? [t('Not delivering'), 'warn', t('Needs {n} reputation', { n: p.minRep })]
      : [t('Not eligible'), 'off', t('Needs {n} reputation (you have {rep})', { n: p.minRep, rep: Math.round(cs.rep) })];
  else if (!on) delivery = [t('Off'), 'off', ''];
  else if (cs.layLow) delivery = [t('Paused'), 'warn', t('Lay low is on')];
  else if (!sources.length) delivery = [t('Limited'), 'warn', t('No staffed venue open')];
  else delivery = [t('Active'), 'on', ''];
  const live = sources.find((x) => x.platformId === p.id)?.perDay;
  const results = on && live !== undefined ? live : est;
  const cost = game.adCost(cityId, p.id);
  const [spam, spamC] = lvl(p.trollRate, 0.1, 0.3);
  const [risk, riskC] = lvl(p.copFactor, 0.7, 1.3);
  const audience = p.tierSkew > 0.1 ? t('Affluent') : p.tierSkew < -0.05 ? t('Budget') : t('Broad');
  const tip = on ? t('Turn off') : locked ? t('Needs {n} reputation in this city', { n: p.minRep }) : t('Turn on — charges the rest of today up front');
  return `<tr class="${on ? 'on' : ''}" id="ad-${p.id}">
    <td>${toggle(on, 'ad', { platform: p.id }, { disabled: !on && locked, title: tip, cls: 'ap-tgl' })}</td>
    <td><div class="ap-camp"><span class="ap-dot" style="background:${p.color}"></span><div><b>${esc(platformName(p.id))}</b><small>${esc(t(p.kind))}</small></div></div></td>
    <td><span class="ap-del ${delivery[1]}">${esc(delivery[0])}</span>${delivery[2] ? `<small>${esc(delivery[2])}</small>` : ''}</td>
    <td class="num" data-l="${esc(t('Budget'))}">${fmtMoney(cost)}<small>${t('Daily')}</small></td>
    <td class="num" data-l="${esc(t('Results'))}">~${results.toFixed(1)}<small>${on ? t('Inquiries/day') : t('Est. inquiries/day')}</small></td>
    <td class="num" data-l="${esc(t('Cost per result'))}">${results > 0 ? fmtMoney(cost / results) : '—'}<small>${t('Per inquiry')}</small></td>
    <td data-l="${esc(t('Audience'))}">${esc(audience)}</td>
    <td data-l="${esc(t('Spam rate'))}"><span class="ap-lv ${spamC}">${esc(spam)}</span></td>
    <td data-l="${esc(t('Sting risk'))}"><span class="ap-lv ${riskC}">${esc(risk)}</span></td>
    <td class="num" data-l="${esc(t('Heat'))}">+${p.heatPerDay}<small>${t('per day')}</small></td>
  </tr>`;
}

function freeRow(id: string, sources: RateSource[]): string {
  const p = PLATFORMS[id];
  const live = sources.find((x) => x.platformId === id)?.perDay ?? 0;
  const [spam, spamC] = lvl(p.trollRate, 0.1, 0.3);
  const [risk, riskC] = lvl(p.copFactor, 0.7, 1.3);
  return `<tr class="free" id="ad-${id}">
    <td><span class="ap-always" title="${esc(t('Free source — always on'))}">${t('Auto')}</span></td>
    <td><div class="ap-camp"><span class="ap-dot" style="background:${p.color}"></span><div><b>${esc(platformName(id))}</b><small>${esc(t('{kind} · organic', { kind: t(p.kind) }))}</small></div></div></td>
    <td><span class="ap-del ${live ? 'on' : 'off'}">${live ? t('Active') : t('No traffic')}</span></td>
    <td class="num" data-l="${esc(t('Budget'))}">—<small>${t('Free')}</small></td>
    <td class="num" data-l="${esc(t('Results'))}">~${live.toFixed(1)}<small>${t('Inquiries/day')}</small></td>
    <td class="num" data-l="${esc(t('Cost per result'))}">$0</td>
    <td data-l="${esc(t('Audience'))}">${t('Local')}</td>
    <td data-l="${esc(t('Spam rate'))}"><span class="ap-lv ${spamC}">${esc(spam)}</span></td>
    <td data-l="${esc(t('Sting risk'))}"><span class="ap-lv ${riskC}">${esc(risk)}</span></td>
    <td class="num" data-l="${esc(t('Heat'))}">—</td>
  </tr>`;
}
