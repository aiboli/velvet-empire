/**
 * Stress test for drivers & rides: a reckless scripted manager (accepts nearly every client, runs four
 * venues and three drivers, fires drivers mid-ride, gives random days off) on several seeds. Every game
 * hour it audits the whole booking history: no room over capacity, no companion in two places, no driver
 * in two cars, every upcoming drive has a driver on staff in that city.
 *
 *   npm run stress:rides                  (seeds 1–8, 25 days each)
 *   npm run stress:rides -- 9,10,11 40    (these seeds, 40 days)
 *
 * Exits with code 1 when any invariant breaks.
 */
import { Game } from '../src/sim/game';
import { createNewState } from '../src/sim/newGame';
import { autoAssignCompanion } from '../src/sim/inquiries';
import { companionSpan, driveLegs, planBooking } from '../src/sim/schedule';
import { VENUE_TYPES } from '../src/config/venues';
import { enText } from '../src/i18n';
import type { Booking } from '../src/sim/types';

const SEEDS = (process.argv[2] ?? '1,2,3,4,5,6,7,8').split(',').map(Number);
const DAYS = Number(process.argv[3] ?? 25);

type Problem = { seed: number; minute: number; what: string };
const problems: Problem[] = [];
const totals = { bookings: 0, rides: 0, taxis: 0, late: 0, rerouted: 0, fired: 0, closures: 0, taxiBackBusyDriver: 0 };
const seen = { earlyRideEnds: new Set<string>(), turnedAround: new Set<string>(), detainedNoReturn: new Set<string>(), handedBack: new Set<string>(), midSession: new Set<string>() };

const desc = (b: Booking) =>
  `#${b.id} ${b.status} ${b.start}-${b.end}${b.endedAt !== undefined ? ` ended@${b.endedAt}` : ''} ride{from ${b.ride?.from} to ${b.venueId}, ${b.ride?.minutes}m, drv ${b.ride?.driverId}/${b.ride?.backDriverId ?? '-'}, taxi ${!!b.ride?.taxi}, back ${b.ride?.back ?? '-'}} note=${b.note ? enText(b.note) : ''}`;

/** Peak simultaneous use of a venue's rooms over its whole (kept) history. */
function peakUse(list: [number, number][]): number {
  const e: [number, number][] = [];
  for (const [a, z] of list) if (z > a) e.push([a, 1], [z, -1]);
  e.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let u = 0;
  let m = 0;
  for (const [, d] of e) m = Math.max(m, (u += d));
  return m;
}

function audit(game: Game, seed: number) {
  const s = game.state;
  const now = s.minute;
  // Rooms: a booking holds its room for [start, end) — or until police stopped it mid-way.
  const roomUse = (b: Booking): [number, number] | null => {
    if (b.status === 'scheduled' || b.status === 'active' || b.status === 'completed') return [b.start, b.end];
    if (b.status === 'cancelled' && b.endedAt !== undefined && b.endedAt > b.start) return [b.start, b.endedAt];
    return null;
  };
  for (const v of s.venues) {
    const p = peakUse(s.bookings.filter((b) => b.venueId === v.id).map(roomUse).filter((x): x is [number, number] => !!x));
    if (p > VENUE_TYPES[v.typeId].rooms) problems.push({ seed, minute: now, what: `room over capacity at ${v.name}: ${p}/${VENUE_TYPES[v.typeId].rooms}` });
  }
  // Companions: never in two places.
  const byComp = new Map<number, Booking[]>();
  for (const b of s.bookings) if (companionSpan(b)) byComp.set(b.companionId, [...(byComp.get(b.companionId) ?? []), b]);
  for (const [cid, list] of byComp)
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const [a0, a1] = companionSpan(list[i])!;
        const [b0, b1] = companionSpan(list[j])!;
        if (a0 < b1 && b0 < a1) problems.push({ seed, minute: now, what: `companion ${cid} double-booked: ${desc(list[i])} vs ${desc(list[j])}` });
      }
  // Drivers: never in two cars.
  const legs = s.bookings.flatMap((b) => driveLegs(b).map((l) => ({ ...l, b })));
  for (let i = 0; i < legs.length; i++)
    for (let j = i + 1; j < legs.length; j++) {
      const x = legs[i];
      const y = legs[j];
      if (x.b === y.b || x.driverId !== y.driverId) continue;
      if (x.at[0] < y.at[1] && y.at[0] < x.at[1]) problems.push({ seed, minute: now, what: `driver ${x.driverId} in two cars: ${desc(x.b)} & ${desc(y.b)}` });
    }
  for (const b of s.bookings) {
    const v = s.venues.find((x) => x.id === b.venueId);
    if ((b.status === 'scheduled' || b.status === 'active') && !v) problems.push({ seed, minute: now, what: `live booking #${b.id} at a venue that no longer exists` });
    if (v && v.cityId !== b.cityId) problems.push({ seed, minute: now, what: `booking #${b.id} in another city` });
    if (b.ride && b.ride.from === b.venueId) problems.push({ seed, minute: now, what: `booking #${b.id} rides to its own venue` });
    // Every drive still to come has a driver on staff in this city.
    for (const l of driveLegs(b)) {
      if (l.at[0] <= now) continue;
      const d = s.staff.find((x) => x.id === l.driverId);
      if (!d || d.role !== 'driver') problems.push({ seed, minute: now, what: `upcoming drive with a missing driver: ${desc(b)}` });
      else if (d.cityId !== b.cityId) problems.push({ seed, minute: now, what: `driver from another city: ${desc(b)}` });
    }
  }
  if (!Number.isFinite(s.cash)) problems.push({ seed, minute: now, what: 'cash is not a number' });
  for (const b of s.bookings) {
    if (!b.ride) continue;
    const k = `${seed}:${b.id}`;
    if (b.endedAt !== undefined) seen.earlyRideEnds.add(k);
    if (b.endedAt !== undefined && b.endedAt < b.start) seen.turnedAround.add(k);
    if (b.endedAt !== undefined && b.endedAt > b.start) seen.midSession.add(k);
    if (b.ride.back === 'none') seen.detainedNoReturn.add(k);
    if (b.ride.backDriverId !== undefined) seen.handedBack.add(k);
  }
}

for (const seed of SEEDS) {
  const game = new Game(createNewState(seed));
  const s = game.state;
  s.cash = 60000;
  const step = () => (game as unknown as { step(): void }).step();
  const book = game.book.bind(game);
  game.book = (category, amount, memo) => {
    if (category === 'Rides') {
      totals.rides++;
      if (enText(memo).startsWith('Taxi')) totals.taxis++;
    }
    return book(category, amount, memo);
  };
  const log = game.log.bind(game);
  game.log = (kind, text, ...rest) => {
    const en = enText(text);
    if (en.startsWith('🚗 Traffic')) totals.late++;
    if (/^🚗 .* rerouted /.test(en)) totals.rerouted++;
    if (/already out on another drive/.test(en)) totals.taxiBackBusyDriver++;
    if (/closed|raid/i.test(en) && kind !== 'info') totals.closures++;
    return log(kind, text, ...rest);
  };
  const city = 'rustport';
  // The manager's own whims (firing, days off) are seeded too, so a failing run can be replayed.
  let x = seed * 2654435761;
  const rng = (n: number) => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return Math.floor((x / 2 ** 32) * n);
  };
  for (let d = 1; d <= DAYS && !s.gameOver; d++) {
    for (let m = 0; m < 1440 && !s.gameOver; m++) {
      step();
      if (m % 5 === 0) {
        // Accept almost everyone: plenty of bookings, busts and closures.
        for (const inq of s.inquiries.slice()) {
          if (inq.pendingAction) continue;
          const cid = autoAssignCompanion(game, inq);
          if (cid === null) {
            // Check: when no one can take it, is that really true? Every companion's plan must fail.
            // (Story orders, config/orders.ts, are never auto-assigned: whether she goes is the player's decision.)
            const end = inq.requestedStart + inq.durationH * 60;
            const anyOk = game.companionsIn(inq.cityId).some((c) => planBooking(game, c, inq.requestedStart, end, inq.tier).ok);
            if (anyOk && !inq.story && game.companionsIn(inq.cityId).some((c) => c.energy >= 0)) {
              // autoAssign may skip exhausted/low-morale picks; only flag if a plan existed for a rested companion.
              const rested = game.companionsIn(inq.cityId).some((c) => planBooking(game, c, inq.requestedStart, end, inq.tier).ok && c.energy > 30);
              if (rested) problems.push({ seed, minute: s.minute, what: `autoAssign found nobody for inquiry #${inq.id} though a plan exists` });
            }
            game.declineInquiry(inq.id);
            continue;
          }
          const err = game.acceptInquiry(inq.id, cid);
          if (err) {
            problems.push({ seed, minute: s.minute, what: `accept failed for the suggested companion: ${err}` });
            game.declineInquiry(inq.id);
          } else totals.bookings++;
        }
      }
      if (m % 60 === 0) {
        const cs = s.cities[city];
        for (const p of ['nightpages', 'flirtr', 'velvet']) if (!cs.ads[p]) game.toggleAd(city, p);
        if (cs.layLow) game.toggleLayLow(city);
        if (game.venuesIn(city).length < 2) game.leaseVenue(city, 4, 'parlor');
        if (game.venuesIn(city).length < 3 && d >= 3) game.leaseVenue(city, 1, 'lounge');
        if (game.venuesIn(city).length < 4 && d >= 5) game.leaseVenue(city, 2, 'villa');
        for (const v of game.venuesIn(city)) {
          const want = VENUE_TYPES[v.typeId].companionSlots;
          const cand = cs.candidates[0];
          if (cand && game.companionsAt(v.id).length < want) game.hireCompanion(city, cand.id, v.id);
        }
        const drivers = game.staffIn(city).filter((x) => x.role === 'driver');
        if (drivers.length < 3) {
          const dc = cs.staffCandidates.find((x) => x.role === 'driver');
          if (dc) game.hireStaff(city, dc.id, 0);
          else game.refreshPool(city);
        }
        // Every so often fire a driver mid-schedule to exercise handovers and taxis.
        if (drivers.length && rng(30) === 0) {
          game.fireStaff(drivers[rng(drivers.length)].id);
          totals.fired++;
        }
        // Random days off (refused when they have bookings in the next 24h).
        const comps = game.companionsIn(city);
        if (comps.length && rng(12) === 0) game.giveDayOff(comps[rng(comps.length)].id);
        for (const c of comps) if (c.morale < 30) game.giveBonus(c.id);
        for (const m2 of s.mail ?? []) if (m2.replies && m2.replied === undefined) game.replyMail(m2.id, 0);
        for (const ch of s.choices.slice()) game.resolveChoice(ch.id, 0);
        if (s.cash < 20000) s.cash += 50000;
        audit(game, seed);
      }
    }
  }
  audit(game, seed);
  const n = s.bookings.length;
  console.log(`seed ${seed}: day ${game.day}, ${n} bookings kept, cash ${Math.round(s.cash)}${s.gameOver ? ' (game over)' : ''}`);
}

console.log('\nTotals:', totals);
console.log('Paths:', Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, v.size])));
const uniq = new Map<string, Problem>();
for (const p of problems) if (!uniq.has(p.what)) uniq.set(p.what, p);
console.log(`Problems: ${problems.length} (${uniq.size} distinct)`);
for (const p of [...uniq.values()].slice(0, 25)) console.log(`  seed ${p.seed} @${p.minute}: ${p.what}`);
if (problems.length) process.exitCode = 1;
