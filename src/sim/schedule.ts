import { CITIES } from '../config/cities';
import { ORDER_BY_ID } from '../config/orders';
import { CHARACTERS } from '../config/plot';
import { DRIVING } from '../config/staff';
import { VENUE_TYPES } from '../config/venues';
import { msg, t } from '../i18n';
import { clamp, fmtTime } from '../util/format';
import type { Game } from './game';
import type { Booking, Companion, Inquiry, Ride, Staff, Unavailable, Venue } from './types';

/**
 * Who can work where and when. A booking normally uses a room at the companion's own venue; with a
 * driver in the city it can use a free room at another venue instead (see config/staff.ts DRIVING).
 *
 * Time rules for a ride (m = minutes each way):
 *   companion busy  [start − m, end + m)   — the drive there, the booking, the drive back
 *   driver busy     [start − m, start) and [end, end + m)   — free during the booking itself
 *   room busy       [start, end) at the destination venue
 *
 * When a booking stops early at minute t (no-show, sting, incident or called off at the start; police
 * closing the venue mid-way; turned around on the road), the drive back starts at t instead. It only
 * uses the driver if they're free then (see endEarly) — otherwise the companion takes a taxi, so a
 * driver is never in two cars. After a bust there is no drive back: the companion is detained.
 */

export const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1;
export const isLive = (b: Booking) => b.status === 'scheduled' || b.status === 'active';

export function unavailableText(r: Unavailable): string {
  switch (r) {
    case 'detained':
      return t('Detained');
    case 'injured':
      return t('Injured');
    case 'dayoff':
      return t('Day off');
    default:
      return t('Unavailable');
  }
}

/** The class a venue offers wealthy clients: its type's class, +1 for every two decor levels. */
export const effectiveClass = (v: Venue) => VENUE_TYPES[v.typeId].class + Math.floor(v.decor / 2);

/**
 * When the companion is done at the venue: the booking's end, or the minute it stopped early.
 * Null for a booking cancelled before anything happened.
 */
export function returnAt(b: Booking): number | null {
  switch (b.status) {
    case 'scheduled':
    case 'active':
    case 'completed':
      return b.end;
    case 'cancelled':
      return b.endedAt ?? null;
    default:
      return b.endedAt ?? b.start;
  }
}

type Span = [number, number];

/**
 * The companion's two trips for a ride booking, whoever drives: there, and back (null when that trip
 * didn't happen). Turned around on the road, the trip back is as long as the way they'd come.
 */
export function rideTrips(b: Booking): { out: Span | null; back: Span | null } {
  const r = b.ride;
  const t = returnAt(b);
  if (!r || t === null) return { out: null, back: null };
  const t0 = b.start - r.minutes;
  const out: Span | null = Math.min(b.start, t) > t0 ? [t0, Math.min(b.start, t)] : null;
  const len = t < b.start ? Math.max(0, t - t0) : r.minutes;
  const back: Span | null = r.back === 'none' || len <= 0 ? null : [t, t + len];
  return { out, back };
}

/** When a booking occupies its companion: travel, the booking itself, travel back. Null if it never happened. */
export function companionSpan(b: Booking): Span | null {
  const t = returnAt(b);
  if (t === null) return null;
  if (!b.ride) return [b.start, t];
  const { out, back } = rideTrips(b);
  return [out ? out[0] : b.start, back ? back[1] : t];
}

/** The drives `driverId` does for a booking (none for taxis, or legs other drivers took). */
export function legsOf(b: Booking, driverId: number): { leg: 'out' | 'back'; at: Span }[] {
  const r = b.ride;
  if (!r || r.taxi) return [];
  const { out, back } = rideTrips(b);
  const legs: { leg: 'out' | 'back'; at: Span }[] = [];
  if (out && r.driverId === driverId) legs.push({ leg: 'out', at: out });
  if (back && !r.back && (r.backDriverId ?? r.driverId) === driverId) legs.push({ leg: 'back', at: back });
  return legs;
}

/** Every drive a booking takes and who drives it (taxi trips aren't anyone's). */
export function driveLegs(b: Booking): { driverId: number; at: Span }[] {
  const r = b.ride;
  if (!r || r.taxi) return [];
  const ids = new Set([r.driverId, r.backDriverId ?? r.driverId]);
  return [...ids].flatMap((id) => legsOf(b, id).map((l) => ({ driverId: id, at: l.at })));
}

/** The companion's booking that clashes with [from, to), if any (`ignore` = a booking being moved). */
export function companionClash(game: Game, c: Companion, from: number, to: number, ignore?: number): Booking | null {
  for (const b of game.state.bookings) {
    if (b.companionId !== c.id || b.id === ignore) continue;
    const sp = companionSpan(b);
    if (sp && overlaps(from, to, sp[0], sp[1])) return b;
  }
  return null;
}

/** True when the driver has no drive overlapping any of `legs`. */
export function driverFree(game: Game, driverId: number, legs: Span[], ignore?: number): boolean {
  for (const b of game.state.bookings) {
    if (b.id === ignore || !b.ride) continue;
    for (const { at } of legsOf(b, driverId)) for (const [w0, w1] of legs) if (overlaps(at[0], at[1], w0, w1)) return false;
  }
  return true;
}

/**
 * A booking stopped early at minute `now` (no-show, sting, incident, called off, or police closed the
 * venue). The companion heads back right away: with their driver when the driver is free, by taxi
 * when not (they were already booked for another drive, or have left), and not at all when detained.
 */
export function endEarly(game: Game, b: Booking, now: number) {
  b.endedAt = now;
  const r = b.ride;
  if (!r || r.taxi) return;
  const c = game.companion(b.companionId);
  if (b.status === 'busted' || (c && c.unavailableReason === 'detained' && c.unavailableUntil > now)) {
    r.back = 'none';
    return;
  }
  const { back } = rideTrips(b);
  if (!back) return;
  const id = r.backDriverId ?? r.driverId;
  const driver = game.state.staff.find((x) => x.id === id && x.role === 'driver');
  if (driver && driverFree(game, id, [back], b.id)) return;
  taxiBack(game, b, driver?.name ?? null);
}

/** The companion comes back by taxi: half a taxi fare. */
function taxiBack(game: Game, b: Booking, busyDriver: string | null) {
  b.ride!.back = 'taxi';
  b.ride!.backDriverId = undefined;
  const c = game.companion(b.companionId);
  const v = game.venue(b.venueId);
  const name = c?.name ?? '—';
  game.book('Rides', -Math.round(rideCost(b.cityId, true) / 2), msg('Taxi back · {name}', { name }));
  if (busyDriver) {
    game.log(
      'info',
      msg('🚗 {driver} was already out on another drive, so {name} took a taxi back from {venue}.', { driver: busyDriver, name, venue: v?.name ?? '—' }),
      b.cityId,
    );
  }
}

/**
 * True when the venue is open at `start` and has a room free for all of [start, end):
 * at no moment in that window are all its rooms taken (back-to-back bookings share a room).
 */
export function roomFree(game: Game, v: Venue, start: number, end: number, ignore?: number): boolean {
  if (v.closedUntil > start) return false;
  const rooms = VENUE_TYPES[v.typeId].rooms;
  const edges: [number, number][] = [];
  for (const b of game.state.bookings) {
    if (b.id !== ignore && b.venueId === v.id && !b.place && isLive(b) && overlaps(start, end, b.start, b.end)) {
      edges.push([Math.max(start, b.start), 1], [Math.min(end, b.end), -1]);
    }
  }
  if (edges.length < rooms * 2) return true;
  // Sweep the window; at equal minutes a booking ending frees its room before the next one starts.
  edges.sort((a, z) => a[0] - z[0] || a[1] - z[1]);
  let used = 0;
  for (const [, d] of edges) if ((used += d) >= rooms) return false;
  return true;
}

export const driversIn = (game: Game, cityId: string) => game.staffIn(cityId).filter((x) => x.role === 'driver');

/** One-way driving time for a driver of this skill between lots this far apart (rounded to 5 minutes). */
export function driveTime(skill: number, lotsApart: number): number {
  const raw = DRIVING.baseMinutes - skill * DRIVING.minutesPerSkill + DRIVING.minutesPerLot * lotsApart;
  return clamp(Math.round(raw / 5) * 5, DRIVING.minMinutes, DRIVING.maxMinutes);
}

/** One-way driving time between two venues for this driver (better drivers know the back streets). */
export const rideMinutes = (driver: Staff, from: Venue, to: Venue) => driveTime(driver.skill, Math.abs(from.lot - to.lot));

/** Chance a ride with this driver runs late on a normal day (police operations raise it). */
export const lateChance = (skill: number) => clamp(DRIVING.lateBase - skill * DRIVING.latePerSkill, DRIVING.lateMin, DRIVING.lateMax);

/** What one ride costs: fuel, or a taxi fare when no driver could do it. */
export const rideCost = (cityId: string, taxi = false) => Math.round(DRIVING.fuelCost * CITIES[cityId].rentMult * (taxi ? DRIVING.taxiMult : 1));

export interface Plan {
  venue: Venue;
  ride: Ride | null;
  driver?: Staff;
}
export type PlanResult = { ok: true; plan: Plan } | { ok: false; reason: string };

const fail = (reason: string): PlanResult => ({ ok: false, reason });

/**
 * Where (and how) companion `c` can see a client for [start, end): at their own venue when a room
 * is free, otherwise — with a free driver — at another open venue with a free room. A driver also
 * takes a wealthy client's booking to a classier venue when that's free. `ignore` is a booking
 * being moved (it doesn't count against itself). Returns the best plan or why there is none.
 */
export function planBooking(game: Game, c: Companion, start: number, end: number, tier: number, ignore?: number): PlanResult {
  if (c.unavailableUntil > start) return fail(unavailableText(c.unavailableReason));
  const home = game.venue(c.venueId);
  if (!home) return fail(t('No venue'));
  const clash = companionClash(game, c, start, end, ignore);
  if (clash) {
    const [a, b] = companionSpan(clash)!;
    return fail(t('Busy {from}–{to}', { from: fmtTime(a), to: fmtTime(b) }));
  }

  const gap = (v: Venue) => Math.max(0, tier - effectiveClass(v));
  const homeOk = roomFree(game, home, start, end, ignore);
  const homeScore = -10 * gap(home);
  let best: { plan: Plan; score: number; minutes: number } | null = homeOk ? { plan: { venue: home, ride: null }, score: homeScore, minutes: 0 } : null;

  // Why rides failed, to explain a refusal.
  let roomElsewhere = false;
  let tooSoon = false;
  let noTime = false;
  const drivers = driversIn(game, c.cityId);
  if (drivers.length && (!homeOk || gap(home) > 0)) {
    for (const v of game.venuesIn(c.cityId)) {
      if (v.id === home.id || !roomFree(game, v, start, end, ignore)) continue;
      const score = -10 * gap(v) - DRIVING.ridePenalty;
      if (homeOk && score <= homeScore) continue; // home is just as good without a ride
      roomElsewhere = true;
      let pick: { d: Staff; m: number } | null = null;
      for (const d of drivers) {
        const m = rideMinutes(d, home, v);
        if (pick && m >= pick.m) continue;
        if (start - m < game.state.minute) {
          tooSoon = true;
          continue;
        }
        if (companionClash(game, c, start - m, end + m, ignore)) {
          noTime = true;
          continue;
        }
        if (!driverFree(game, d.id, [[start - m, start], [end, end + m]], ignore)) continue;
        pick = { d, m };
      }
      if (!pick) continue;
      if (!best || score > best.score || (score === best.score && pick.m < best.minutes)) {
        best = { plan: { venue: v, ride: { driverId: pick.d.id, from: home.id, minutes: pick.m }, driver: pick.d }, score, minutes: pick.m };
      }
    }
  }
  if (best) return { ok: true, plan: best.plan };

  const why = home.closedUntil > start ? t('Venue closed') : t('No free room');
  if (!drivers.length) return fail(why);
  if (!roomElsewhere) return fail(t('{reason} · no room elsewhere', { reason: why }));
  if (noTime) return fail(t('{reason} · no time to drive there', { reason: why }));
  if (tooSoon) return fail(t('{reason} · too late to drive there', { reason: why }));
  return fail(t('{reason} · drivers busy', { reason: why }));
}

/** Whether `c` can go out to a client at [start, end): somewhere of theirs, so no room or driver is needed. */
export function planOut(game: Game, c: Companion, start: number, end: number): PlanResult {
  if (c.unavailableUntil > start) return fail(unavailableText(c.unavailableReason));
  const home = game.venue(c.venueId);
  if (!home) return fail(t('No venue'));
  const span = companionClash(game, c, start, end);
  if (span) {
    const [a, b] = companionSpan(span)!;
    return fail(t('Busy {from}–{to}', { from: fmtTime(a), to: fmtTime(b) }));
  }
  return { ok: true, plan: { venue: home, ride: null } };
}

/**
 * Where and how `c` could take an inquiry: planBooking, or planOut when the client has a place of
 * their own. A story order is for one person only (config/orders.ts).
 */
export function planInquiry(game: Game, c: Companion, inq: Inquiry): PlanResult {
  const wants = inq.story ? ORDER_BY_ID.get(inq.story)?.wants : undefined;
  if (wants && c.storyId !== wants) return fail(t('They asked for {name}', { name: CHARACTERS.find((x) => x.id === wants)?.name ?? '' }));
  const end = inq.requestedStart + inq.durationH * 60;
  return inq.place ? planOut(game, c, inq.requestedStart, end) : planBooking(game, c, inq.requestedStart, end, inq.tier);
}

/** Why `c` can't take [start, end) at all, or null (kept for callers that only need a yes/no). */
export function bookingConflict(game: Game, c: Companion, start: number, end: number): string | null {
  const r = planBooking(game, c, start, end, 0);
  return r.ok ? null : r.reason;
}

/**
 * Moves a scheduled booking somewhere it can still happen — another venue with a free room (needs a
 * driver) or back to the companion's own venue. Used when police close a venue. Returns true if moved.
 */
export function reroute(game: Game, b: Booking): boolean {
  const c = game.companion(b.companionId);
  if (!c || b.status !== 'scheduled') return false;
  const now = game.state.minute;
  if (b.start <= now) return false;
  // Already on the road to the closed venue: they turn around instead (the caller cancels).
  if (b.ride && now >= b.start - b.ride.minutes) return false;
  const plan = planBooking(game, c, b.start, b.end, b.tier, b.id);
  if (!plan.ok) return false;
  const { venue, ride, driver } = plan.plan;
  b.venueId = venue.id;
  b.ride = ride ?? undefined;
  const client = b.platformId === 'walkin' ? msg(b.handle) : b.handle;
  if (driver) {
    game.log('warn', msg('🚗 {driver} rerouted {client}’s booking with {name} to {venue}.', { driver: driver.name, client, name: c.name, venue: venue.name }), b.cityId, true);
  } else {
    game.log('info', msg('{client}’s booking with {name} moved back to {venue}.', { client, name: c.name, venue: venue.name }), b.cityId);
  }
  return true;
}

/**
 * A driver is leaving: a drive they're in the middle of, they finish; drives they haven't started
 * go to another free driver in the city, or by taxi (dearer, more often late).
 * Returns how many rides moved and how many became taxis.
 */
export function reassignRides(game: Game, driverId: number): { moved: number; taxis: number } {
  const now = game.state.minute;
  let moved = 0;
  let taxis = 0;
  for (const b of game.state.bookings) {
    const r = b.ride;
    if (!r || r.taxi) continue;
    const todo = legsOf(b, driverId).filter((l) => l.at[0] > now);
    if (!todo.length) continue;
    const others = driversIn(game, b.cityId).filter((d) => d.id !== driverId);
    if (todo.some((l) => l.leg === 'out')) {
      // Nothing has started yet: the whole ride moves, or becomes a taxi.
      const other = others.find((d) => driverFree(game, d.id, todo.map((l) => l.at), b.id));
      if (other) {
        r.driverId = other.id;
        r.backDriverId = undefined;
        moved++;
      } else {
        r.taxi = true;
        taxis++;
      }
    } else {
      // Only the drive back is left.
      const other = others.find((d) => driverFree(game, d.id, [todo[0].at], b.id));
      if (other) {
        r.backDriverId = other.id;
        moved++;
      } else {
        taxiBack(game, b, null);
        taxis++;
      }
    }
  }
  return { moved, taxis };
}

/** A driver's drives that haven't finished yet, soonest first (for dispatch boards). */
export function upcomingRides(game: Game, cityId: string): Booking[] {
  const now = game.state.minute;
  return game.state.bookings
    .filter((b) => b.cityId === cityId && b.ride && (companionSpan(b)?.[1] ?? 0) > now)
    .sort((a, b) => a.start - b.start);
}

/** What a driver is doing right now: driving someone (and where), or null when free. */
export function driverNow(game: Game, d: Staff): { booking: Booking; leg: 'out' | 'back' } | null {
  const now = game.state.minute;
  for (const b of game.state.bookings) {
    if (!b.ride) continue;
    for (const l of legsOf(b, d.id)) if (now >= l.at[0] && now < l.at[1]) return { booking: b, leg: l.leg };
  }
  return null;
}
