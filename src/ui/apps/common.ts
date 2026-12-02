import { BALANCE, WEEKDAYS } from '../../config/game';
import { CITIES } from '../../config/cities';
import { LOT_ADDRESSES } from '../../config/text';
import { PLATFORMS } from '../../config/platforms';
import { N_, t, tc } from '../../i18n';
import { inquirySources } from '../../sim/inquiries';
import { unavailableText } from '../../sim/bookings';
import type { Game } from '../../sim/game';
import type { Booking, BookingStatus, Companion, Inquiry } from '../../sim/types';
import { dayOf, fmtDuration, fmtMoney, fmtTime } from '../../util/format';
import { btn, esc } from '../html';
import { I } from '../icons';

/** English weekday ids (as the simulation uses them) → full names, translated with dayLong(). */
export const WEEKDAY_LONG: Record<string, string> = {
  Fri: N_('Friday'),
  Sat: N_('Saturday'),
  Sun: N_('Sunday'),
  Mon: N_('Monday'),
  Tue: N_('Tuesday'),
  Wed: N_('Wednesday'),
  Thu: N_('Thursday'),
};
const WEEKDAY_SHORT: Record<string, string> = {
  Fri: N_('Fri'),
  Sat: N_('Sat'),
  Sun: N_('Sun'),
  Mon: N_('Mon'),
  Tue: N_('Tue'),
  Wed: N_('Wed'),
  Thu: N_('Thu'),
};

export const weekdayOf = (day: number) => WEEKDAYS[(((day - 1) % 7) + 7) % 7];
/** “Friday” in the current language. */
export const dayLong = (wd: string) => t(WEEKDAY_LONG[wd] ?? wd);
/** “Fri” in the current language. */
export const dayShort = (wd: string) => t(WEEKDAY_SHORT[wd] ?? wd);

/** One-letter weekday for calendar grids (each day has its own entry: S is Saturday or Sunday). */
export function dayInitial(wd: string): string {
  switch (wd) {
    case 'Fri':
      return tc('Friday, one letter', 'F');
    case 'Sat':
      return tc('Saturday, one letter', 'S');
    case 'Sun':
      return tc('Sunday, one letter', 'S');
    case 'Mon':
      return tc('Monday, one letter', 'M');
    case 'Tue':
      return tc('Tuesday, one letter', 'T');
    case 'Wed':
      return tc('Wednesday, one letter', 'W');
    default:
      return tc('Thursday, one letter', 'T');
  }
}

/** "Tonight 22:00", "Tomorrow 01:30", "Today 16:00", "Day 5 22:00". */
export function whenLong(minute: number, now: number): string {
  const d = dayOf(minute) - dayOf(now);
  const h = Math.floor((minute % 1440) / 60);
  const time = fmtTime(minute);
  if (d === 0) return h >= 17 ? t('Tonight {time}', { time }) : t('Today {time}', { time });
  if (d === 1) return t('Tomorrow {time}', { time });
  return t('Day {day} {time}', { day: dayOf(minute), time });
}

export const durLabel = (h: number) => t('{n, plural, one {# hour} other {# hours}}', { n: h });
export const durShort = (h: number) => t('{h}h', { h });

const STATUS_LABEL: Record<BookingStatus, string> = {
  scheduled: N_('Booked'),
  active: N_('In session'),
  completed: N_('Completed'),
  noshow: N_('No-show'),
  busted: N_('Police sting'),
  incident: N_('Incident'),
  aborted: N_('Called off'),
  cancelled: N_('Cancelled'),
};
export const statusLabel = (s: BookingStatus) => t(STATUS_LABEL[s]);

/** Street address of a lot (addresses are names and stay untranslated). */
export function lotAddress(cityId: string, lot: number): string {
  return LOT_ADDRESSES[cityId]?.[lot] ?? t('Lot {n}', { n: lot + 1 });
}

/**
 * A client's display name. Online handles are names and stay as they are; walk-ins are described
 * (“Man in a grey suit”), so those translate.
 */
export const clientName = (c: { platformId: string; handle: string }) => (c.platformId === 'walkin' ? t(c.handle) : c.handle);

/** A client's message in the current language (older saves only kept the English text). */
export const inquiryText = (i: Inquiry) => (i.msgT ? t(i.msgT, i.msgV) : i.message);

/** Where an inquiry came from. Ad platforms are brands and keep their name; word of mouth and walk-ins translate. */
export const platformName = (id: string) => t(PLATFORMS[id]?.name ?? id);

/** A city's name in the current language. */
export const cityName = (id: string) => t(CITIES[id].name);

export function repLabel(r: number) {
  if (r >= 75) return t('Renowned');
  if (r >= 50) return t('Well known');
  if (r >= 25) return t('Getting noticed');
  return t('Unknown');
}

export function nextBooking(game: Game, companionId: number): Booking | undefined {
  let best: Booking | undefined;
  for (const b of game.state.bookings) {
    if (b.companionId === companionId && b.status === 'scheduled' && (!best || b.start < best.start)) best = b;
  }
  return best;
}

export type CompKind = 'session' | 'booked' | 'free' | 'dayoff' | 'out' | 'tired';

export function companionStatus(game: Game, c: Companion): { kind: CompKind; text: string } {
  const s = game.state;
  if (c.unavailableReason) {
    return {
      kind: c.unavailableReason === 'dayoff' ? 'dayoff' : 'out',
      text: t('{reason} · {left}', { reason: unavailableText(c.unavailableReason), left: fmtDuration(c.unavailableUntil - s.minute) }),
    };
  }
  const active = s.bookings.find((b) => b.companionId === c.id && b.status === 'active');
  if (active) return { kind: 'session', text: t('With a client until {time}', { time: fmtTime(active.end) }) };
  if (c.energy < BALANCE.exhaustedEnergy) return { kind: 'tired', text: t('Exhausted') };
  const next = nextBooking(game, c.id);
  if (next) return { kind: 'booked', text: t('Next booking {time}', { time: fmtTime(next.start) }) };
  return { kind: 'free', text: t('Available') };
}

/** Expected inquiries per day in a city right now. */
export function expectedPerDay(game: Game, cityId: string) {
  return inquirySources(game, cityId).reduce((a, x) => a + x.perDay, 0);
}

/** Why the phone is quiet, for empty states. */
export function quietReason(game: Game, cityId: string): string {
  const cs = game.state.cities[cityId];
  if (!cs.unlocked) return t('You don’t operate in {city} yet.', { city: cityName(cityId) });
  if (cs.layLow) return t('You’re laying low here — no new inquiries until you resume.');
  if (!inquirySources(game, cityId).length) return t('Keep a venue open with at least one companion to receive inquiries.');
  if (!Object.values(cs.ads).some(Boolean)) return t('Tip: run an ad in AdPilot to get more inquiries.');
  return t('Most clients get in touch in the evening.');
}

/** Shared "you don't operate here" screen for city-scoped apps. `appName` is already translated. */
export function lockedCity(game: Game, appName: string): string {
  const id = game.state.currentCityId;
  const def = CITIES[id];
  const can = game.state.cash >= def.unlockCost;
  return `<div class="locked-view">
    <div class="locked-card">
      <span class="locked-ico">${I.lock}</span>
      <h2>${esc(t('{app} isn’t set up in {city}', { app: appName, city: cityName(id) }))}</h2>
      <p class="locked-tag">${esc(t(def.tagline))}</p>
      <p>${esc(t(def.blurb))}</p>
      ${btn(esc(t('Expand to {city} · {cost}', { city: cityName(id), cost: fmtMoney(def.unlockCost) })), 'unlock', { city: id }, { cls: 'locked-btn', disabled: !can })}
      <small>${can ? t('Includes permits, local contacts and a talent pool.') : t('You need {amount} more.', { amount: fmtMoney(def.unlockCost - game.state.cash) })}</small>
    </div>
  </div>`;
}
