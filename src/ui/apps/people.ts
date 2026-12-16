import { BALANCE } from '../../config/game';
import { CITIES, CITY_ORDER } from '../../config/cities';
import { DRIVING, STAFF_ORDER, STAFF_ROLES } from '../../config/staff';
import { VENUE_TYPES } from '../../config/venues';
import { SCREENING } from '../../config/screening';
import { N_, t } from '../../i18n';
import { driverNow, driversIn, isLive, rideTrips, upcomingRides } from '../../sim/schedule';
import type { Game } from '../../sim/game';
import type { Booking, Companion, Staff, StaffRole } from '../../sim/types';
import { fmtMoney, fmtMoneyShort, fmtTime, hashHue, heatLabel, initials, pct } from '../../util/format';
import { act, btn, confirmBtn, esc, toggle } from '../html';
import { I } from '../icons';
import type { Ctx, UIState } from '../state';
import { cityName, clientName, companionStatus, lockedCity, nextBooking, whenLong } from './common';

/** Corporate job titles, because this is a very serious HR platform. English source: show with t(). */
export const STAFF_TITLES: Record<StaffRole, string> = {
  receptionist: N_('Front Desk Coordinator'),
  security: N_('Asset Protection Specialist'),
  cleaner: N_('Environmental Services Technician'),
  driver: N_('Mobility Logistics Coordinator'),
};
export const STAFF_GLYPH: Record<StaffRole, string> = { receptionist: I.headset, security: I.shield, cleaner: I.broom, driver: I.car };

/** A staff role's plain name (“Driver”) in the current language. */
export const roleName = (r: StaffRole) => t(STAFF_ROLES[r].name);

const empId = (id: number) => `EMP-${String(id).padStart(5, '0')}`;

function position(c: Companion) {
  const q = (c.charm + c.skill) / 2;
  if (q >= 72) return t('Principal Guest Experience Lead');
  if (q >= 56) return t('Senior Hospitality Consultant');
  if (q >= 40) return t('Hospitality Consultant');
  return t('Hospitality Associate');
}

function rating(v: number): [string, string] {
  if (v >= 75) return [t('Exceeds expectations'), 'ex'];
  if (v >= 50) return [t('Meets expectations'), 'me'];
  if (v >= 30) return [t('Developing'), 'dv'];
  return [t('Needs improvement'), 'ni'];
}

function engagement(m: number) {
  return m >= 75 ? t('Highly engaged') : m >= 55 ? t('Engaged') : m >= 35 ? t('Disengaged') : t('Flight risk');
}

function attrition(m: number): [string, string] {
  if (m < BALANCE.quitMorale) return [t('Critical'), 'crit'];
  if (m < 40) return [t('Elevated'), 'hi'];
  if (m < 60) return [t('Moderate'), 'mid'];
  return [t('Low'), 'low'];
}

function hrStatus(game: Game, c: Companion): [string, string] {
  if (c.unavailableReason === 'detained') return [t('Legal hold'), 'crit'];
  if (c.unavailableReason === 'injured') return [t('Medical leave'), 'crit'];
  if (c.unavailableReason === 'dayoff') return [t('Paid time off'), 'pto'];
  switch (companionStatus(game, c).kind) {
    case 'session':
      return [t('In engagement'), 'busy'];
    case 'booked':
      return [t('Scheduled'), 'info'];
    case 'tired':
      return [t('Fatigue advisory'), 'warn'];
    default:
      return [t('Available'), 'ok'];
  }
}

/** Synergy HCM: companions, operations staff and compliance, in corporate HR speak. */
export function renderPeople({ game, ui }: Ctx): string {
  const s = game.state;
  const cityId = s.currentCityId;
  let page: string;
  if (!s.cities[cityId].unlocked) page = lockedCity(game, 'Synergy HCM');
  else if (ui.hrPage === 'staff') page = opsStaff(game, ui, cityId);
  else if (ui.hrPage === 'compliance') page = compliance(game, cityId);
  else {
    const person = ui.hrPerson !== null ? game.companion(ui.hrPerson) : undefined;
    page = person && person.cityId === cityId ? profile(game, ui, person) : directory(game, cityId);
  }
  const nav = (id: UIState['hrPage'], icon: string, label: string, count?: number) =>
    `<button class="${ui.hrPage === id ? 'on' : ''}"${act('hr-page', { p: id })}>${icon}<span>${label}</span>${count !== undefined ? `<em>${count}</em>` : ''}</button>`;
  return `<div class="hcm">
    <header class="hcm-top">
      <span class="hcm-logo"><i></i>Synergy<b>HCM</b></span>
      <div class="hcm-search">${I.search}<span>${t('Search workers, policies, forms…')}</span></div>
      <span class="hcm-sp"></span>
      <span class="hcm-ico" title="${esc(t('Notifications'))}">${I.bell}</span>
      <button class="hcm-ico"${act('help', { app: 'people' })} title="${esc(t('Help (F1)'))}">${I.help}</button>
      <span class="hcm-me" title="${esc(t('Signed in as Administrator'))}">MG</span>
    </header>
    <div class="hcm-main">
      <nav class="hcm-nav">
        <div class="hcm-org">${I.pin}<span><b>${esc(cityName(cityId))}</b><small>${t('Business unit')}</small></span></div>
        ${nav('directory', I.people, t('Workforce Directory'), game.companionsIn(cityId).length)}
        ${nav('staff', I.briefcase, t('Operations Staff'), game.staffIn(cityId).length)}
        ${nav('compliance', I.shield, esc(t('Compliance & Risk')))}
        <div class="hcm-nav-f">Synergy HCM 24.2<br>${t('Human Capital, Optimized™')}</div>
      </nav>
      <section class="hcm-content">${page}</section>
    </div>
  </div>`;
}

function meter(v: number, cls: string) {
  return `<div class="hcm-meter ${cls}"><i style="width:${Math.max(0, Math.min(100, v)).toFixed(0)}%"></i></div>`;
}

const crumbs = (...parts: string[]) => `<div class="hcm-crumbs">${parts.join(' <span>›</span> ')}</div>`;

function directory(game: Game, cityId: string): string {
  const comps = game.companionsIn(cityId);
  const n = comps.length;
  const avg = n ? Math.round(comps.reduce((a, c) => a + c.morale, 0) / n) : 0;
  const atRisk = comps.filter((c) => c.morale < 40).length;
  const avail = comps.filter((c) => companionStatus(game, c).kind === 'free').length;
  const rows = comps
    .map((c) => {
      const v = game.venue(c.venueId);
      const [st, cls] = hrStatus(game, c);
      return `<tr id="hr-${c.id}"${act('hr-person', { id: c.id })}>
        <td><div class="hcm-who"><span class="hcm-av" style="--h:${hashHue(c.name)}">${esc(initials(c.name))}</span><span><b>${esc(c.name)}${c.celeb ? ` <em class="hcm-star" title="${esc(t('Celebrity hire'))}">★ ${t('Celebrity')}</em>` : ''}</b><small>${empId(c.id)}</small></span></div></td>
        <td data-l="${esc(t('Position'))}">${position(c)}</td>
        <td data-l="${esc(t('Location'))}">${v ? esc(v.name) : '—'}</td>
        <td data-l="${esc(t('Status'))}"><span class="hcm-pill ${cls}">${st}</span></td>
        <td data-l="${esc(t('Engagement'))}" data-help="morale">${meter(c.morale, c.morale < 35 ? 'ni' : c.morale < 55 ? 'dv' : 'me')}<small>${engagement(c.morale)}</small></td>
        <td data-l="${esc(t('Capacity'))}" data-help="energy">${meter(c.energy, c.energy < BALANCE.exhaustedEnergy ? 'ni' : 'cap')}<small>${Math.round(c.energy)}%</small></td>
        <td data-l="${esc(t('Commission'))}" class="num">${pct(c.cut)}</td>
      </tr>`;
    })
    .join('');
  const table = n
    ? `<div class="hcm-card flush"><table class="hcm-table"><thead><tr><th>${t('Worker')}</th><th>${t('Position')}</th><th>${t('Location')}</th><th>${t('Status')}</th><th>${t('Engagement')}</th><th>${t('Capacity')}</th><th class="num">${t('Commission')}</th></tr></thead><tbody>${rows}</tbody></table></div>`
    : `<div class="hcm-card hcm-empty">${I.people}<b>${t('No workers on file')}</b><span>${t('Use Hirewire to recruit your first hospitality consultant.')}</span></div>`;
  return `<div class="hcm-page">
    ${crumbs(t('Home'), t('Workforce'), `<b>${t('Directory')}</b>`)}
    <div class="hcm-h1"><h1>${t('Workforce Directory')}</h1>${btn(`${I.plus}${t('New requisition')}`, 'open-app', { app: 'hirewire', tab: 'companions' }, { cls: 'hcm-btn primary', title: t('Recruit in Hirewire') })}</div>
    <div class="hcm-kpis">
      <div><span>${t('Headcount')}</span><b>${n}</b></div>
      <div><span>${t('Available now')}</span><b>${avail}</b></div>
      <div><span>${t('Avg. engagement index')}</span><b>${n ? avg : '—'}</b></div>
      <div class="${atRisk ? 'alert' : ''}"><span>${t('Attrition risk')}</span><b>${atRisk}</b></div>
    </div>
    ${table}
    <p class="hcm-fine">${t('Engagement indices are recalculated daily at 06:00 by the Synergy™ Insight Engine from pay, workload, safety and premises quality. Workers whose index falls below {n} may separate voluntarily without notice.', { n: BALANCE.quitMorale })}</p>
  </div>`;
}

function profile(game: Game, ui: UIState, c: Companion): string {
  const s = game.state;
  const v = game.venue(c.venueId);
  const venues = game.venuesIn(c.cityId);
  const hasLive = s.bookings.some((b) => b.companionId === c.id && isLive(b));
  const [st, stCls] = hrStatus(game, c);
  const [risk, riskCls] = attrition(c.morale);
  const next = nextBooking(game, c.id);
  const tenure = game.day - c.hiredDay;
  const metric = (label: string, hint: string, key: string, val: number) => {
    const [r, rc] = rating(val);
    return `<div class="hcm-metric" data-help="${key}"><div class="hm-top"><span>${label}<small>${hint}</small></span><b>${Math.round(val)}</b></div>${meter(val, rc)}<em class="${rc}">${r}</em></div>`;
  };
  const nextText = next
    ? t('{when} · {client}{where}', {
        when: whenLong(next.start, s.minute),
        client: clientName(next),
        where: next.ride ? ` · 🚗 ${game.venue(next.venueId)?.name ?? ''}` : '',
      })
    : t('None scheduled');
  return `<div class="hcm-page">
    <div class="hcm-crumbs"><a${act('hr-back')}>${t('Workforce Directory')}</a> <span>›</span> <b>${esc(c.name)}</b></div>
    <div class="hcm-hero">
      <span class="hcm-av big" style="--h:${hashHue(c.name)}">${esc(initials(c.name))}</span>
      <div class="hcm-hero-m"><h1>${esc(c.name)}</h1><p>${position(c)} · ${v ? esc(v.name) : '—'}, ${esc(cityName(c.cityId))}</p>
        <div class="hcm-tags"><span class="hcm-pill ${stCls}">${st}</span><span>${empId(c.id)}</span><span>${esc(tenure ? t('Hired Day {day} · {n}d tenure', { day: c.hiredDay, n: tenure }) : t('Hired Day {day} · New hire', { day: c.hiredDay }))}</span><span>${esc(t('Age {n}', { n: c.age }))}</span></div></div>
      <div class="hcm-hero-k"><div><b>${c.bookingsTotal}</b><span>${t('Engagements completed')}</span></div><div><b>${fmtMoneyShort(c.earned)}</b><span>${t('Total compensation')}</span></div></div>
    </div>
    <div class="hcm-grid">
      <section class="hcm-card"><h3>${t('Performance Snapshot')}</h3>
        ${metric(t('Client Rapport'), t('Charm'), 'charm', c.charm)}${metric(t('Service Excellence'), t('Skill'), 'skill', c.skill)}${metric(t('Confidentiality Compliance'), t('Discretion'), 'discretion', c.discretion)}
      </section>
      <section class="hcm-card"><h3>${esc(t('Wellbeing & Capacity'))}</h3>
        ${metric(t('Employee Engagement Index'), t('Morale'), 'morale', c.morale)}
        ${metric(t('Operational Capacity'), t('Energy'), 'energy', c.energy)}
        <div class="hcm-risk ${riskCls}">${I.warn}<span>${t('Attrition risk: <b>{level}</b>', { level: risk })}</span></div>
        <small class="hcm-fine tight">${t('Predictive analytics. Not a guarantee of future behavior.')}</small>
      </section>
      <section class="hcm-card"><h3>${t('Compensation')}</h3>
        <div class="hcm-comp"><span>${t('Commission rate')}</span><div class="hcm-step">${btn('−', 'cut', { id: c.id, dir: -1 }, {
          cls: 'hcm-btn sq',
          title: t('Reduce by 5 points (engagement −6)'),
        })}<b>${pct(c.cut)}</b>${btn('+', 'cut', { id: c.id, dir: 1 }, { cls: 'hcm-btn sq', title: t('Increase by 5 points (engagement +4)') })}</div></div>
        <p class="hcm-note">${t('The house retains {share} of each engagement. Adjustments take effect immediately and are reflected in the Engagement Index.', { share: pct(1 - c.cut) })}</p>
        ${btn(`${I.sparkle}${esc(t('Issue spot bonus · {amount}', { amount: fmtMoney(BALANCE.bonusCost) }))}`, 'bonus', { id: c.id }, {
          cls: 'hcm-btn',
          disabled: s.cash < BALANCE.bonusCost,
          title: t('Engagement +{n}', { n: BALANCE.bonusMorale }),
        })}
      </section>
      <section class="hcm-card"><h3>${esc(t('Scheduling & Assignment'))}</h3>
        <label class="hcm-field"><span>${t('Assigned location')}</span><select data-change="move" data-id="${c.id}"${hasLive ? ` disabled title="${esc(t('Has upcoming engagements'))}"` : ''}>${venues
          .map((x) => `<option value="${x.id}"${x.id === c.venueId ? ' selected' : ''}>${esc(x.name)}</option>`)
          .join('')}</select></label>
        <div class="hcm-field"><span>${t('Next engagement')}</span><b>${esc(nextText)}</b></div>
        ${btn(`${I.clock}${esc(t('Approve paid time off (24h)'))}`, 'dayoff', { id: c.id }, {
          cls: 'hcm-btn',
          disabled: !!c.unavailableReason,
          title: t('Rest for 24h: engagement up, capacity recovers twice as fast'),
        })}
      </section>
      <section class="hcm-card danger"><h3>${t('Separation')}</h3>
        <p class="hcm-note">${t('Offboarding cancels any scheduled engagements and may reduce engagement among colleagues at the same location.')}</p>
        ${confirmBtn(ui, `fire-${c.id}`, esc(t('Initiate offboarding')), 'fire', { id: c.id }, 'hcm-btn danger', esc(t('Confirm separation')))}
      </section>
    </div>
    <p class="hcm-fine">${t('CONFIDENTIAL — This record is subject to Synergy™ Data Governance Policy HR-7.3. Unauthorized disclosure may result in disciplinary action.')}</p>
  </div>`;
}

/** Where a staff member works, and for drivers what they're doing right now. */
function staffPlace(game: Game, x: Staff): string {
  if (x.role !== 'driver') {
    const v = game.venue(x.venueId);
    return v ? esc(v.name) : '—';
  }
  const now = driverNow(game, x);
  const status = now
    ? now.leg === 'out'
      ? t('Driving {name} to {venue}', { name: game.companion(now.booking.companionId)?.name ?? '—', venue: game.venue(now.booking.venueId)?.name ?? '—' })
      : t('Driving {name} back', { name: game.companion(now.booking.companionId)?.name ?? '—' })
    : t('In the garage');
  return `${t('City-wide')}<small class="hcm-sub">${esc(status)}</small>`;
}

/** Fleet & dispatch: every ride that hasn't finished, for the drivers of this city. */
function dispatch(game: Game, cityId: string): string {
  const s = game.state;
  const drivers = driversIn(game, cityId);
  const rides = upcomingRides(game, cityId).slice(0, 12);
  const ridesToday = s.night.rides ?? 0;
  const state = (b: Booking): [string, string] => {
    const { out, back } = rideTrips(b);
    if (back && s.minute >= back[0]) return [b.ride!.taxi || b.ride!.back === 'taxi' ? t('Taxi back') : t('Driving back'), 'busy'];
    if (out && s.minute >= out[0]) return [t('On the road'), 'busy'];
    if (b.status === 'active') return [t('With client'), 'ok'];
    return [t('Scheduled'), 'info'];
  };
  const rows = rides
    .map((b) => {
      const c = game.companion(b.companionId);
      const from = game.venue(b.ride!.from);
      const to = game.venue(b.venueId);
      const r = b.ride!;
      // Once they've arrived, show whoever does the drive back.
      const backLeg = b.status !== 'scheduled' || s.minute >= b.start;
      const d = drivers.find((x) => x.id === (backLeg ? (r.backDriverId ?? r.driverId) : r.driverId));
      const [st, cls] = state(b);
      const by = r.taxi || (backLeg && r.back === 'taxi') ? `${I.car}${t('Taxi')}` : esc(d?.name ?? t('Former driver'));
      return `<tr>
        <td><b>${fmtTime(b.start - b.ride!.minutes)}</b><small class="hcm-sub">${esc(t('client {from}–{to}', { from: fmtTime(b.start), to: fmtTime(b.end) }))}</small></td>
        <td data-l="${esc(t('Consultant'))}">${esc(c?.name ?? '—')}</td>
        <td data-l="${esc(t('Route'))}">${esc(from?.name ?? '—')} → ${esc(to?.name ?? '—')}<small class="hcm-sub">${esc(t('{m} min each way', { m: b.ride!.minutes }))}</small></td>
        <td data-l="${esc(t('Driver'))}">${by}</td>
        <td><span class="hcm-pill ${cls}">${st}</span></td>
      </tr>`;
    })
    .join('');
  const table = rows
    ? `<div class="hcm-card flush"><table class="hcm-table"><thead><tr><th>${t('Departs')}</th><th>${t('Consultant')}</th><th>${t('Route')}</th><th>${t('Driver')}</th><th>${t('Status')}</th></tr></thead><tbody>${rows}</tbody></table></div>`
    : `<div class="hcm-card hcm-empty">${I.car}<b>${t('No rides scheduled')}</b><span>${
        drivers.length
          ? t('Your drivers step in when a consultant’s room is taken or their venue is closed.')
          : t('Hire a driver in Hirewire: they take consultants to a free room at another venue when theirs is taken.')
      }</span></div>`;
  return `<h2 class="hcm-h2">${esc(t('Fleet & dispatch'))}</h2>
    <div class="hcm-kpis hcm-fleet"><div><span>${t('Drivers')}</span><b>${drivers.length}/${DRIVING.maxPerCity}</b></div><div><span>${t('Rides today')}</span><b>${ridesToday}</b></div><div><span>${t('Fuel per ride')}</span><b>${fmtMoney(Math.round(DRIVING.fuelCost * CITIES[cityId].rentMult))}</b></div></div>
    <div class="hcm-dispatch">${table}</div>`;
}

function opsStaff(game: Game, ui: UIState, cityId: string): string {
  const staff = game.staffIn(cityId);
  const venues = game.venuesIn(cityId);
  const payroll = staff.reduce((a, x) => a + x.wage, 0);
  const rows = staff
    .map(
      (x) => `<tr id="st-${x.id}" class="${x.role === 'driver' ? 'drv' : ''}">
        <td><div class="hcm-who"><span class="hcm-av sq">${STAFF_GLYPH[x.role]}</span><span><b>${esc(x.name)}</b><small>${empId(x.id)}</small></span></div></td>
        <td data-l="${esc(t('Job title'))}">${t(STAFF_TITLES[x.role])}<small class="hcm-sub">${esc(roleName(x.role))}</small></td>
        <td data-l="${esc(t('Location'))}">${staffPlace(game, x)}</td>
        <td data-l="${esc(t('Competency'))}">${meter(x.skill, 'cap')}<small>${x.skill}/100</small></td>
        <td data-l="${esc(t('Daily comp.'))}" class="num">${fmtMoney(x.wage)}</td>
        <td data-l="${esc(t('Start date'))}">${esc(t('Day {day}', { day: x.hiredDay }))}</td>
        <td class="num">${confirmBtn(ui, `fire-staff-${x.id}`, esc(t('Terminate')), 'fire-staff', { id: x.id }, 'hcm-btn danger sm', esc(t('Confirm')))}</td>
      </tr>`,
    )
    .join('');
  // Drivers don't belong to a venue, so coverage lists the per-venue roles only.
  const venueRoles = STAFF_ORDER.filter((r) => r !== 'driver');
  const coverage = venues
    .map((v) => {
      const here = game.staffAt(v.id);
      const roles = venueRoles.map((r) => `<span class="${here.some((x) => x.role === r) ? 'ok' : 'gap'}">${esc(roleName(r))}</span>`).join('');
      return `<div class="hcm-cov"><b>${esc(v.name)}</b><span>${esc(t('{n}/{max} positions filled', { n: here.length, max: VENUE_TYPES[v.typeId].staffSlots }))}</span><div class="hcm-cov-r">${roles}</div></div>`;
    })
    .join('');
  const table = staff.length
    ? `<div class="hcm-card flush"><table class="hcm-table"><thead><tr><th>${t('Employee')}</th><th>${t('Job title')}</th><th>${t('Location')}</th><th>${t('Competency')}</th><th class="num">${t('Daily comp.')}</th><th>${t('Start date')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
    : `<div class="hcm-card hcm-empty">${I.briefcase}<b>${t('No operations staff')}</b><span>${t('Front desk coordinators read clients, asset protection keeps people safe, environmental services keep venues presentable, and drivers get consultants to a free room.')}</span></div>`;
  return `<div class="hcm-page">
    ${crumbs(t('Home'), t('Workforce'), `<b>${t('Operations Staff')}</b>`)}
    <div class="hcm-h1"><h1>${t('Operations Staff')}</h1>${btn(`${I.plus}${t('New requisition')}`, 'open-app', { app: 'hirewire', tab: 'staff' }, { cls: 'hcm-btn primary' })}</div>
    <div class="hcm-kpis"><div><span>${t('Headcount')}</span><b>${staff.length}</b></div><div><span>${t('Daily payroll')}</span><b>${fmtMoney(payroll)}</b></div><div><span>${t('Locations')}</span><b>${venues.length}</b></div></div>
    ${table}
    ${dispatch(game, cityId)}
    ${venues.length ? `<h2 class="hcm-h2">${t('Staffing coverage')}</h2><div class="hcm-covs">${coverage}</div>` : ''}
    <div class="hcm-card hcm-roles">${STAFF_ORDER.map(
      (r) => `<div><b>${t(STAFF_TITLES[r])}</b> <small>(${esc(roleName(r))})</small><p>${esc(t(STAFF_ROLES[r].desc))}</p></div>`,
    ).join('')}</div>
  </div>`;
}

function compliance(game: Game, cityId: string): string {
  const s = game.state;
  const cs = s.cities[cityId];
  const rec = game.bestStaff(cityId, 'receptionist');
  const acc = rec ? SCREENING.hintAccuracyBase + rec.skill * SCREENING.hintAccuracyPerSkill : 0;
  const policy = (icon: string, title: string, sub: string, on: boolean, name: string, body: string, foot: string, disabled = false) =>
    `<section class="hcm-card policy${on ? ' on' : ''}" data-help="${name}">
      <div class="pol-h"><span class="pol-ico">${icon}</span><div><h3>${title}</h3><small>${sub}</small></div>${toggle(on, name, {}, { disabled, cls: 'hcm-tgl' })}</div>
      <p>${body}</p><div class="pol-f">${foot}</div>
    </section>`;
  const rows = CITY_ORDER.filter((id) => s.cities[id].unlocked)
    .map((id) => {
      const c = s.cities[id];
      const crack = s.modifiers.some((m) => m.cityId === id && m.kind === 'police' && m.until > s.minute);
      const lvl = c.heat >= BALANCE.raidHeatThreshold ? 'crit' : c.heat >= 50 ? 'warn' : c.heat >= 25 ? 'info' : 'ok';
      const status = `${c.layLow ? t('Reduced operations') : t('Normal operations')}${crack ? ` · ${t('Elevated enforcement')}` : ''}`;
      return `<tr><td><b>${esc(cityName(id))}</b></td><td data-l="${esc(t('Exposure'))}">${meter(c.heat, 'heat')}</td><td data-l="${esc(t('Index'))}" class="num">${Math.round(c.heat)}</td><td data-l="${esc(t('Level'))}"><span class="hcm-pill ${lvl}">${esc(heatLabel(c.heat))}</span></td><td data-l="${esc(t('Status'))}">${esc(status)}</td></tr>`;
    })
    .join('');
  return `<div class="hcm-page">
    ${crumbs(t('Home'), t('Governance'), `<b>${esc(t('Compliance & Risk'))}</b>`)}
    <div class="hcm-h1"><h1>${esc(t('Compliance & Risk'))}</h1></div>
    <div class="hcm-pols">
      ${policy(
        I.shield,
        t('Outside Counsel Retainer'),
        esc(t('Whitfield & Associates LLP · all business units')),
        s.lawyer,
        'lawyer',
        t('Halves regulatory penalties. After an enforcement action, premises reopen and detained workers are released {n} days sooner.', { n: BALANCE.lawyerDaysOff }),
        esc(t('Retainer {cost}/day · {state}', { cost: fmtMoney(BALANCE.lawyerPerDay), state: s.lawyer ? t('Engaged') : t('Not engaged') })),
      )}
      ${policy(
        I.headset,
        t('Automated Client Screening'),
        esc(t('ACSP · {city} business unit', { city: cityName(cityId) })),
        cs.autoScreen,
        'autoscreen',
        rec
          ? t('{name} (competency {skill}) accepts or declines new inquiries on judgment — approx. <b>{accuracy}</b> accurate — and assigns the best available consultant (with a driver when their room is taken).', {
              name: esc(rec.name),
              skill: rec.skill,
              accuracy: pct(acc),
            })
          : t('Requires a Front Desk Coordinator in this business unit.'),
        rec ? t('Decisions are final and recorded in Event Viewer.') : t('Unavailable'),
        !rec && !cs.autoScreen,
      )}
      ${policy(
        I.airplane,
        t('Reduced Operations Mode'),
        esc(t('Business continuity plan · {city}', { city: cityName(cityId) })),
        cs.layLow,
        'laylow',
        t('Suspends new inquiries and pauses campaigns. Regulatory exposure decreases {n}× faster. Rent and payroll continue.', { n: BALANCE.layLowHeatDecayPerDay / BALANCE.heatDecayPerDay }),
        cs.layLow ? t('Currently active') : t('Currently inactive'),
      )}
    </div>
    <h2 class="hcm-h2">${t('Regulatory Exposure Index')}</h2>
    <div class="hcm-card flush" data-help="heat"><table class="hcm-table"><thead><tr><th>${t('Business unit')}</th><th>${t('Exposure')}</th><th class="num">${t('Index')}</th><th>${t('Level')}</th><th>${t('Status')}</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="hcm-fine">${t('Above {n}, unannounced enforcement visits may occur daily at 21:00. Synergy HCM is not a law firm and does not provide legal advice.', { n: BALANCE.raidHeatThreshold })}</p>
  </div>`;
}
