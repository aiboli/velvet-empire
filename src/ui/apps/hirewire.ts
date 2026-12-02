import { BALANCE, GAME_TITLE } from '../../config/game';
import { DRIVING } from '../../config/staff';
import { VENUE_TYPES } from '../../config/venues';
import { N_, t, tx } from '../../i18n';
import { driveTime, driversIn, lateChance } from '../../sim/schedule';
import type { Game } from '../../sim/game';
import type { CompanionCandidate, StaffCandidate, StaffRole, Venue } from '../../sim/types';
import { fmtDuration, fmtMoney, hashHue, initials, pct } from '../../util/format';
import { act, btn, esc } from '../html';
import { I } from '../icons';
import type { Ctx, UIState } from '../state';
import { cityName, lockedCity, repLabel } from './common';
import { STAFF_GLYPH, STAFF_TITLES, roleName } from './people';

type Kind = 'companion' | 'staff';

/** Venues in the current city with a free slot, emptiest first. */
export function hireVenues(game: Game, cityId: string, kind: Kind): Venue[] {
  const free = (v: Venue) =>
    kind === 'companion'
      ? VENUE_TYPES[v.typeId].companionSlots - game.companionsAt(v.id).length
      : VENUE_TYPES[v.typeId].staffSlots - game.staffAt(v.id).length;
  return game
    .venuesIn(cityId)
    .filter((v) => free(v) > 0)
    .sort((a, b) => free(b) - free(a) || a.lot - b.lot);
}

/** The venue a candidate would be hired into (the dropdown choice, or the emptiest venue). */
export function hireVenueFor(game: Game, ui: UIState, candId: number, kind: Kind): number | null {
  const list = hireVenues(game, game.state.currentCityId, kind);
  const pick = ui.hireVenue[candId];
  if (list.some((v) => v.id === pick)) return pick;
  return list[0]?.id ?? null;
}

function compHeadline(c: CompanionCandidate): string {
  const top = Math.max(c.charm, c.skill, c.discretion);
  const lead = top === c.charm ? t('Guest Experience Specialist') : top === c.skill ? t('Hospitality Professional') : t('Discreet Companion');
  const tags = [
    c.charm >= 55 ? t('People Person') : '',
    c.skill >= 55 ? t('Client Care') : '',
    c.discretion >= 60 ? t('Confidentiality First') : '',
    c.charm + c.skill >= 125 ? t('Top 5% Talent') : '',
  ].filter(Boolean);
  return [lead, ...tags.slice(0, 2), t('Open to work')].join(' | ');
}

const STAFF_HEAD: Record<StaffRole, string> = {
  receptionist: N_('Front Desk & Client Relations | Reads people for a living'),
  security: N_('Licensed Security Professional | De-escalation | Former doorman'),
  cleaner: N_('Facilities & Hygiene Specialist | Detail-oriented'),
  driver: N_('Professional Chauffeur | Clean license | Knows every back street'),
};

const skill = (label: string, v: number) =>
  `<span class="hw-skill${v >= 65 ? ' top' : ''}"><b>${esc(label)}</b> · ${esc(t('{n} endorsements', { n: Math.round(v) }))}</span>`;

const degree = (id: number, shift: number) => [t('1st'), t('2nd'), t('3rd')][(id + shift) % 3];
const connections = (n: number) => (n >= 500 ? t('500+ connections') : t('{n} connections', { n }));

function venueSelect(candId: number, venues: Venue[], chosen: number | null) {
  if (!venues.length) return `<span class="hw-full">${t('No open positions')}</span>`;
  return `<select class="hw-sel" data-change="hire-venue" data-id="${candId}" title="${esc(t('Work location'))}">${venues
    .map((v) => `<option value="${v.id}"${v.id === chosen ? ' selected' : ''}>${esc(v.name)}</option>`)
    .join('')}</select>`;
}

function hireTitle(game: Game, fee: number, chosen: number | null) {
  if (chosen === null) return t('No free slots — lease a venue or a bigger one in Keyring');
  if (game.state.cash < fee) return t('Not enough cash — {cost} needed', { cost: fmtMoney(fee) });
  return t('Hire for {cost}', { cost: fmtMoney(fee) });
}

function compCard(game: Game, ui: UIState, c: CompanionCandidate, venues: Venue[]): string {
  const hue = hashHue(c.name);
  const chosen = hireVenueFor(game, ui, c.id, 'companion');
  const conns = 40 + ((c.id * 37) % 520);
  const left = c.until !== undefined ? c.until - game.minute : 0;
  const head = c.celeb ? t('Reality TV Star | Household Name | Looking for “a real job with real people”') : compHeadline(c);
  const where = [cityName(game.state.currentCityId), t('{n} yrs', { n: c.age }), c.celeb ? t('2.4M followers') : connections(conns)].join(' · ');
  return `<article class="hw-card hw-cand${c.celeb ? ' celeb' : ''}" id="cand-${c.id}">
    <div class="hw-banner" style="--h:${hue}"></div>
    <div class="hw-av otw" style="--h:${hue}">${esc(initials(c.name))}<span>${c.celeb ? t('★ CELEBRITY') : t('#AVAILABLE')}</span></div>
    <div class="hw-b">
      <div class="hw-name"><b>${esc(c.name)}</b><span>· ${c.celeb ? t('Verified') : degree(c.id, 0)}</span></div>
      <p class="hw-head">${esc(head)}</p>
      <p class="hw-loc">${esc(where)}</p>
      ${c.celeb ? `<p class="hw-celeb">${esc(t('In the news · leaves Hirewire in {time} · brings fame, clients and heat', { time: fmtDuration(left) }))}</p>` : ''}
      <div class="hw-skills">${skill(t('Charm'), c.charm)}${skill(t('Skill'), c.skill)}${skill(t('Discretion'), c.discretion)}</div>
      <div class="hw-terms"><span>${t('Expected commission')}<b>${pct(c.cut)}</b></span><span>${t('Signing fee')}<b>${fmtMoney(c.fee)}</b></span></div>
      <div class="hw-act">${venueSelect(c.id, venues, chosen)}${btn(`${I.plus}${t('Hire')}`, 'hire', { id: c.id }, {
        cls: 'hw-btn primary',
        disabled: chosen === null || game.state.cash < c.fee,
        title: hireTitle(game, c.fee, chosen),
      })}</div>
    </div>
  </article>`;
}

function staffCard(game: Game, ui: UIState, c: StaffCandidate, venues: Venue[]): string {
  const hue = (hashHue(c.name) + 180) % 360;
  const driver = c.role === 'driver';
  const conns = 60 + ((c.id * 53) % 480);
  // Drivers work for every venue in the city, so there's no workplace to pick — only room in the garage.
  const garageFull = driver && driversIn(game, game.state.currentCityId).length >= DRIVING.maxPerCity;
  const chosen = driver ? (garageFull ? null : 0) : hireVenueFor(game, ui, c.id, 'staff');
  const place = driver
    ? `<span class="hw-citywide">${I.car}${t('City-wide · all venues')}</span>`
    : venueSelect(c.id, venues, chosen);
  const title = garageFull ? t('The garage holds {n} drivers. Let one go in Synergy HCM to hire another.', { n: DRIVING.maxPerCity }) : hireTitle(game, c.fee, chosen);
  const drive = driver
    ? `<p class="hw-drv">${esc(t('Typical drive {m} min · on time {pct}', { m: driveTime(c.skill, 2), pct: pct(1 - lateChance(c.skill)) }))}</p>`
    : '';
  return `<article class="hw-card hw-cand${driver ? ' drv' : ''}" id="scand-${c.id}">
    <div class="hw-banner" style="--h:${hue}"></div>
    <div class="hw-av otw role" style="--h:${hue}">${STAFF_GLYPH[c.role]}<span>${t('#AVAILABLE')}</span></div>
    <div class="hw-b">
      <div class="hw-name"><b>${esc(c.name)}</b><span>· ${degree(c.id, 1)}</span></div>
      <p class="hw-head">${esc(`${t(STAFF_TITLES[c.role])} (${roleName(c.role)}) | ${t(STAFF_HEAD[c.role])}`)}</p>
      <p class="hw-loc">${esc(`${cityName(game.state.currentCityId)} · ${connections(conns)}`)}</p>
      <div class="hw-skills">${skill(roleName(c.role), c.skill)}</div>
      ${drive}
      <div class="hw-terms"><span>${t('Salary expectation')}<b>${esc(t('{cost}/day', { cost: fmtMoney(c.wage) }))}</b></span><span>${t('Signing fee')}<b>${fmtMoney(c.fee)}</b></span></div>
      <div class="hw-act">${place}${btn(`${I.plus}${t('Hire')}`, 'hire-staff', { id: c.id }, {
        cls: 'hw-btn primary',
        disabled: chosen === null || game.state.cash < c.fee,
        title,
      })}</div>
    </div>
  </article>`;
}

function news(game: Game): string {
  const s = game.state;
  // Real headlines from The Nightly Herald first, then evergreen career fluff.
  const items: [string, string, number][] = [...(s.news ?? [])]
    .reverse()
    .slice(0, 5)
    .map((a) => [tx(a.headline), t('{section} · {n} readers', { section: t(a.category), n: (800 + ((a.id * 977) % 9000)).toLocaleString('en-US') }), a.id]);
  const evergreen: [string, string][] = [
    [t('Nightlife hiring is up 12% this quarter'), t('Top news · {n} readers', { n: '4,210' })],
    [t('Why discretion is the #1 soft skill this year'), t('{ago} · {n} readers', { ago: t('{n}d ago', { n: 2 }), n: '1,877' })],
    [t('Hospitality workers push for better commission'), t('{ago} · {n} readers', { ago: t('{n}d ago', { n: 1 }), n: '3,094' })],
    [t('Remote work? Not in this industry'), t('{ago} · {n} readers', { ago: t('{n}h ago', { n: 5 }), n: '988' })],
    [t('5 signs your front desk is underpaid'), t('{ago} · {n} readers', { ago: t('{n}d ago', { n: 3 }), n: '2,301' })],
  ];
  for (const [head, sub] of evergreen) if (items.length < 5) items.push([head, sub, 0]);
  return items.map(([head, sub, id]) => `<li${id ? act('news-open', { id }) : ''}><b>${esc(head)}</b><span>${esc(sub)}</span></li>`).join('');
}

/** Hirewire: a professional-network style recruiting feed. */
export function renderHirewire({ game, ui }: Ctx): string {
  const s = game.state;
  const cityId = s.currentCityId;
  const cs = s.cities[cityId];
  const navItem = (icon: string, label: string, on = false) => `<span class="hw-nav-i${on ? ' on' : ''}">${icon}<small>${label}</small></span>`;
  const top = `<header class="hw-top">
    <span class="hw-logo">hw</span>
    <div class="hw-search">${I.search}<span>${t('Search')}</span></div>
    <span class="hw-sp"></span>
    <nav class="hw-nav">${navItem(I.home, t('Home'), true)}${navItem(I.people, t('My Network'))}${navItem(I.briefcase, t('Jobs'))}${navItem(I.bubble, t('Messaging'))}${navItem(I.bell, t('Notifications'))}<button class="hw-nav-i hw-help"${act('help', { app: 'hirewire' })}>${I.help}<small>${t('Help')}</small></button>
      <span class="hw-nav-i me"><span class="hw-me-av">${I.logo}</span><small>${t('Me ▾')}</small></span></nav>
  </header>`;
  if (!cs.unlocked) return `<div class="hw">${top}<div class="hw-scroll">${lockedCity(game, 'Hirewire')}</div></div>`;

  const venues = game.venuesIn(cityId);
  const team = game.companionsIn(cityId).length + game.staffIn(cityId).length;
  const refreshIn = Math.max(0, BALANCE.poolRefreshDays - (game.day - cs.poolRefreshedDay));
  const compV = hireVenues(game, cityId, 'companion');
  const staffV = hireVenues(game, cityId, 'staff');
  const tab = (id: UIState['hwTab'], label: string, n: number) =>
    `<button class="${ui.hwTab === id ? 'on' : ''}"${act('hw-tab', { t: id })}>${label} <span>${n}</span></button>`;

  const nobody = `<div class="hw-card hw-empty">${I.people}<b>${t('You’ve seen everyone for now')}</b><span>${t('Post a job to find new candidates.')}</span></div>`;
  let feed: string;
  if (!venues.length) {
    feed = `<div class="hw-card hw-empty">${I.briefcase}<b>${t('Lease a venue first')}</b><span>${t('Candidates need somewhere to work. Find a lease in Keyring.')}</span>${btn(
      t('Open Keyring'),
      'open-app',
      { app: 'properties' },
      { cls: 'hw-btn primary' },
    )}</div>`;
  } else if (ui.hwTab === 'companions') {
    feed = cs.candidates.length ? `<div class="hw-grid">${cs.candidates.map((c) => compCard(game, ui, c, compV)).join('')}</div>` : nobody;
  } else {
    feed = cs.staffCandidates.length ? `<div class="hw-grid">${cs.staffCandidates.map((c) => staffCard(game, ui, c, staffV)).join('')}</div>` : nobody;
  }
  const fresh =
    refreshIn > 0
      ? t('Fresh profiles arrive in {n, plural, one {# day} other {# days}}. Promote a job post to see new candidates now.', { n: refreshIn })
      : t('Fresh profiles arrive tomorrow morning. Promote a job post to see new candidates now.');

  return `<div class="hw">${top}
    <div class="hw-scroll"><div class="hw-cols">
      <aside class="hw-left">
        <div class="hw-card hw-me">
          <div class="hw-banner me"></div>
          <span class="hw-av me">${I.logo}</span>
          <b class="hw-me-name">${t('The Manager')}</b>
          <p class="hw-me-head">${esc(t('Founder & CEO at {company} · Hospitality · Nightlife', { company: GAME_TITLE }))}</p>
          <div class="hw-me-stats">
            <div><span>${t('Profile viewers')}</span><b>${Math.round(cs.rep * 9 + s.stats.inquiries * 2)}</b></div>
            <div><span>${esc(t('Team in {city}', { city: cityName(cityId) }))}</span><b>${team}</b></div>
            <div><span>${t('Reputation')}</span><b>${Math.round(cs.rep)} · ${esc(repLabel(cs.rep))}</b></div>
          </div>
        </div>
        <div class="hw-card hw-post">
          <b>${esc(t('Hiring in {city}?', { city: cityName(cityId) }))}</b>
          <p>${esc(fresh)}</p>
          ${btn(`${I.briefcase}${esc(t('Post a job · {cost}', { cost: fmtMoney(BALANCE.poolRefreshCost) }))}`, 'refresh-pool', {}, {
            cls: 'hw-btn outline',
            disabled: s.cash < BALANCE.poolRefreshCost,
          })}
        </div>
      </aside>
      <main class="hw-feed">
        <div class="hw-card hw-tabs">
          <div class="hw-tabs-h"><b>${t('People you may want to hire')}</b><span>${esc(t('Based on your business in {city}', { city: cityName(cityId) }))}</span></div>
          <div class="hw-tabs-b">${tab('companions', t('Companions'), cs.candidates.length)}${tab('staff', t('Support staff'), cs.staffCandidates.length)}</div>
        </div>
        ${feed}
      </main>
      <aside class="hw-right">
        <div class="hw-card hw-news"><b>${t('Hirewire News')}</b><ul>${news(game)}</ul></div>
        <div class="hw-card hw-foot">${t('About')} · ${t('Accessibility')} · <button class="hw-foot-link"${act('help', { app: 'hirewire' })}>${t('Help Center')}</button><br>${esc(t('Privacy & Terms'))} · ${t('Ad Choices')}<br><span>Hirewire © ${new Date().getFullYear()}</span></div>
      </aside>
    </div></div>
  </div>`;
}
