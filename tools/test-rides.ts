/**
 * Drivers & rides: scenario checks against the real game rules (no browser needed).
 *
 *   npm run test:rides
 *
 * Covers the planner (overflow to another venue, classier rooms for wealthy clients, timing, too-late
 * rides), auto-assign, firing a driver, police closures and reroutes, early ends (no-shows, stings,
 * closures mid-booking or on the road) and save/load. Exits with code 1 when a check fails.
 */
import { Game } from '../src/sim/game';
import { createNewState } from '../src/sim/newGame';
import { spawnInquiry, autoAssignCompanion } from '../src/sim/inquiries';
import { closeVenue } from '../src/sim/bookings';
import { planBooking, companionSpan, driveLegs, driverFree, legsOf, rideMinutes, rideTrips, driversIn, upcomingRides } from '../src/sim/schedule';
import { enText } from '../src/i18n';
import type { Booking, Companion, Inquiry, Staff } from '../src/sim/types';

let failures = 0;
let checks = 0;
function check(name: string, ok: boolean, detail = '') {
  checks++;
  if (ok) console.log(`  ✓ ${name}`);
  else {
    failures++;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const game = new Game(createNewState(42));
const s = game.state;
s.cash = 500000;
game.setSpeed(0);
const step = (n: number) => {
  for (let i = 0; i < n; i++) (game as unknown as { step(): void }).step();
};

// ---- Setup: the apartment (1 room) with Ruby, a parlor (3 rooms) on another lot, a second companion at the apartment.
const apt = s.venues[0];
check('starting venue is a 1-room apartment', apt.typeId === 'apartment');
game.leaseVenue('rustport', 3, 'parlor');
const parlor = s.venues.find((v) => v.typeId === 'parlor')!;
const ruby = s.companions[0];
const hireCompanion = (venueId: number): Companion => {
  const cs = s.cities.rustport;
  if (!cs.candidates.length) game.refreshPool('rustport');
  const cand = cs.candidates[0];
  const err = game.hireCompanion('rustport', cand.id, venueId);
  if (err) throw new Error(err);
  return s.companions[s.companions.length - 1];
};
const hireDriver = (): Staff => {
  const cs = s.cities.rustport;
  let cand = cs.staffCandidates.find((c) => c.role === 'driver');
  for (let i = 0; i < 20 && !cand; i++) {
    game.refreshPool('rustport');
    cand = cs.staffCandidates.find((c) => c.role === 'driver');
  }
  const err = game.hireStaff('rustport', cand!.id, 0);
  if (err) throw new Error(err);
  return s.staff[s.staff.length - 1];
};
const B = hireCompanion(apt.id);
for (const c of s.companions) c.energy = 100;

/** A genuine client asking for [start, start + hours) — `tier` 0..2. */
function inquiry(start: number, hours = 1, tier: 0 | 1 | 2 = 0): Inquiry {
  const inq = spawnInquiry(game, 'rustport', 'organic');
  Object.assign(inq, { requestedStart: start, durationH: hours, tier, trueType: 'real', expiresAt: start - 10, pendingAction: '', pendingUntil: 0 });
  return inq;
}
const T = (Math.floor(s.minute / 1440) + 1) * 1440 + 14 * 60; // tomorrow 14:00
const last = (): Booking => s.bookings[s.bookings.length - 1];

console.log('\nThe user’s example: A and B share a one-room apartment; B has 14:00–15:00.');
let err = game.acceptInquiry(inquiry(T).id, B.id);
check('B books 14:00 at home', !err && last().venueId === apt.id && !last().ride, err);
let p = planBooking(game, ruby, T, T + 60, 0);
check('without a driver, A cannot take 14:00 (no free room)', !p.ok && /No free room/.test(p.ok ? '' : p.reason), p.ok ? 'planned!' : p.reason);

const d1 = hireDriver();
check('driver is city-wide (venueId 0) and counts as staff in the city', d1.venueId === 0 && driversIn(game, 'rustport').length === 1);
p = planBooking(game, ruby, T, T + 60, 0);
check('with a driver, A is planned at the parlor', p.ok && p.plan.venue.id === parlor.id && !!p.plan.ride);
const m = p.ok ? p.plan.ride!.minutes : 0;
check('ride time is rounded to 5 minutes within limits', m >= 10 && m <= 40 && m % 5 === 0, `${m}`);
check('ride time matches rideMinutes()', m === rideMinutes(d1, apt, parlor));

err = game.acceptInquiry(inquiry(T).id, ruby.id);
const rideA = last();
check('accepting books A at the parlor with a ride', !err && rideA.venueId === parlor.id && rideA.ride?.driverId === d1.id && rideA.ride.from === apt.id, err);
check('A is busy for the drive both ways', JSON.stringify(companionSpan(rideA)) === JSON.stringify([T - m, T + 60 + m]));
check('driver is busy only for the two drives', JSON.stringify(driveLegs(rideA).map((l) => l.at)) === JSON.stringify([[T - m, T], [T + 60, T + 60 + m]]));

console.log('\nTiming rules');
p = planBooking(game, ruby, T + 60, T + 120, 0);
check('A can’t start a home booking before the drive back ends', !p.ok && /Busy/.test(p.ok ? '' : p.reason), p.ok ? 'planned' : p.reason);
p = planBooking(game, ruby, T + 60 + m, T + 120 + m, 0);
check('A can work at home once back', p.ok && p.plan.venue.id === apt.id && !p.plan.ride, p.ok ? '' : p.reason);
check('driver is free during the booking itself', driverFree(game, d1.id, [[T + 5, T + 55]]));
check('driver is busy on the drive out', !driverFree(game, d1.id, [[T - 5, T + 1]]));

console.log('\nTwo overflows at once need two drivers');
const C = hireCompanion(apt.id);
C.energy = 100;
p = planBooking(game, C, T, T + 60, 0);
check('a third companion at 14:00: the only driver is busy', !p.ok && /drivers busy/.test(p.ok ? '' : p.reason), p.ok ? 'planned' : p.reason);
const d2 = hireDriver();
p = planBooking(game, C, T, T + 60, 0);
check('a second driver takes the third companion', p.ok && p.plan.ride?.driverId === d2.id, p.ok ? `driver ${p.plan.ride?.driverId}` : p.reason);
err = game.acceptInquiry(inquiry(T).id, C.id);
const rideC = last();
check('third companion booked at the parlor', !err && rideC.venueId === parlor.id && rideC.ride?.driverId === d2.id, err);

console.log('\nWealthy clients get a classier room when a driver is free');
game.leaseVenue('rustport', 1, 'villa');
// The first apartment is full (3 companions): a second one on lot 2 for E.
game.leaseVenue('rustport', 2, 'apartment');
const apt2 = s.venues.find((v) => v.typeId === 'apartment' && v.id !== apt.id)!;
const villa = s.venues.find((v) => v.typeId === 'villa')!;
const E = hireCompanion(apt2.id);
E.energy = 100;
const T2 = T + 6 * 60; // 20:00, nobody booked
p = planBooking(game, E, T2, T2 + 60, 2);
check('a high-roller booking for an apartment companion goes to the villa', p.ok && p.plan.venue.id === villa.id && !!p.plan.ride, p.ok ? `venue ${p.plan.venue.id}` : p.reason);
p = planBooking(game, E, T2, T2 + 60, 0);
check('a budget client stays at the apartment (no needless ride)', p.ok && p.plan.venue.id === apt2.id && !p.plan.ride);

console.log('\nToo late to drive there');
p = planBooking(game, E, s.minute + 5, s.minute + 65, 2);
check('no ride if the drive would have to start in the past', p.ok && !p.plan.ride, p.ok ? `venue ${p.plan.venue.id}` : p.reason);

console.log('\nAuto-assign (receptionist) uses rides too');
const inqAuto = inquiry(T); // 14:00 again: B, A, C are busy; D/E may need rides
const pick = autoAssignCompanion(game, inqAuto);
const pickPlan = pick !== null ? planBooking(game, game.companion(pick)!, T, T + 60, 0) : null;
check('auto-assign picks someone who can actually take it', pick === null || !!pickPlan?.ok);

console.log('\nFiring a driver hands rides over (or to a taxi)');
game.fireStaff(d1.id);
check('A’s ride no longer depends on the fired driver', rideA.ride!.taxi === true || rideA.ride!.driverId !== d1.id, JSON.stringify(rideA.ride));
check('the handover was logged', s.log.some((l) => enText(l.text).startsWith('🚗') && /taxi|driver/.test(enText(l.text))));

console.log('\nPolice close the parlor: its bookings move instead of being cancelled');
// D (home: parlor) has a booking at the parlor at 22:00; the apartment is free then.
const F = hireCompanion(parlor.id);
F.energy = 100;
const T3 = T + 8 * 60;
err = game.acceptInquiry(inquiry(T3).id, F.id);
const atParlor = last();
check('F booked at home (parlor) 22:00', !err && atParlor.venueId === parlor.id && !atParlor.ride, err);
closeVenue(game, parlor, 3);
check('after the closure F’s booking is rerouted to another venue', atParlor.status === 'scheduled' && atParlor.venueId !== parlor.id && !!atParlor.ride, `${atParlor.status} at ${atParlor.venueId}`);
check('A’s ride to the parlor moved (home) or was cancelled cleanly', rideA.status === 'cancelled' ? true : rideA.venueId !== parlor.id, `${rideA.status} ${rideA.venueId}`);
check('rerouted bookings never sit at the closed venue', !s.bookings.some((b) => b.status === 'scheduled' && b.venueId === parlor.id && b.start < parlor.closedUntil));
check('a reroute was announced', s.log.some((l) => /rerouted|moved back/.test(enText(l.text))));

console.log('\nNo double-booking anywhere (rooms, companions, drivers)');
function invariants(label: string) {
  const live = s.bookings.filter((b) => b.status === 'scheduled' || b.status === 'active');
  let ok = true;
  for (const v of s.venues) {
    const rooms = { apartment: 1, parlor: 3, lounge: 5, villa: 3 }[v.typeId]!;
    for (const b of live.filter((x) => x.venueId === v.id)) {
      const at = live.filter((x) => x.venueId === v.id && x.start < b.end && b.start < x.end).length;
      if (at > rooms) ok = false;
    }
  }
  check(`${label}: rooms never over capacity`, ok);
  let cOk = true;
  for (const b of live) {
    const [a0, a1] = companionSpan(b)!;
    for (const o of live) if (o !== b && o.companionId === b.companionId) {
      const [o0, o1] = companionSpan(o)!;
      if (a0 < o1 && o0 < a1) cOk = false;
    }
  }
  check(`${label}: no companion is in two places`, cOk);
  let dOk = true;
  const legs = s.bookings.flatMap((b) => driveLegs(b).map((l) => ({ ...l, b })));
  for (const x of legs) for (const y of legs) if (x.b !== y.b && x.driverId === y.driverId && x.at[0] < y.at[1] && y.at[0] < x.at[1]) dOk = false;
  check(`${label}: no driver drives two cars at once`, dOk);
}
invariants('after setup');

console.log('\nRun the clock through the rides');
const cash0 = s.cash;
const rides0 = s.transactions!.filter((x) => x.category === 'Rides').length;
step(T3 + 200 - s.minute);
const rideTx = s.transactions!.filter((x) => x.category === 'Rides').length - rides0;
check('rides were paid for when the bookings started', rideTx >= 1, `${rideTx} ride transactions`);
check('nothing broke: cash is a number', Number.isFinite(s.cash) && s.cash !== cash0);
const done = s.bookings.filter((b) => b.ride && b.status === 'completed');
check('ride bookings completed', done.length >= 1, `${done.length}`);
check('ride bookings have notes', done.every((b) => !!b.note));
invariants('after the night');

console.log('\nSave and load keep rides');
const copy = new Game(JSON.parse(JSON.stringify(s)));
check('rides survive a save round-trip', copy.state.bookings.filter((b) => b.ride).length === s.bookings.filter((b) => b.ride).length);
check('dispatch list works after load', Array.isArray(upcomingRides(copy, 'rustport')));


// ---------------------------------------------------------------------------
console.log('\nBookings that stop early (each in a fresh game)');
function scene(seed: number) {
  const g = new Game(createNewState(seed));
  const st = g.state;
  st.cash = 500000;
  g.setSpeed(0);
  const run = (n: number) => {
    for (let i = 0; i < n; i++) (g as unknown as { step(): void }).step();
  };
  const apt = st.venues[0];
  for (const lot of [3, 4, 1, 2, 5]) if (!g.leaseVenue('rustport', lot, 'parlor')) break;
  const parlor = st.venues.find((v) => v.typeId === 'parlor')!;
  const hireC = (venueId: number) => {
    const cs = st.cities.rustport;
    if (!cs.candidates.length) g.refreshPool('rustport');
    const e = g.hireCompanion('rustport', cs.candidates[0].id, venueId);
    if (e) throw new Error(e);
    const c = st.companions[st.companions.length - 1];
    c.energy = 100;
    return c;
  };
  const hireD = () => {
    const cs = st.cities.rustport;
    let cand = cs.staffCandidates.find((c) => c.role === 'driver');
    for (let i = 0; i < 20 && !cand; i++) {
      g.refreshPool('rustport');
      cand = cs.staffCandidates.find((c) => c.role === 'driver');
    }
    const e = g.hireStaff('rustport', cand!.id, 0);
    if (e) throw new Error(e);
    return st.staff[st.staff.length - 1];
  };
  const inq = (start: number, hours = 1) => {
    const i = spawnInquiry(g, 'rustport', 'organic');
    Object.assign(i, { requestedStart: start, durationH: hours, tier: 0, trueType: 'real', expiresAt: start - 10, pendingAction: '', pendingUntil: 0 });
    return i;
  };
  const lastB = () => st.bookings[st.bookings.length - 1];
  const A = st.companions[0];
  A.energy = 100;
  const B = hireC(apt.id);
  const d = hireD();
  const T = (Math.floor(st.minute / 1440) + 1) * 1440 + 14 * 60;
  let e = g.acceptInquiry(inq(T).id, B.id);
  if (e) throw new Error(e);
  e = g.acceptInquiry(inq(T).id, A.id);
  if (e) throw new Error(e);
  const rideA = lastB();
  if (!rideA.ride || rideA.ride.driverId !== d.id) throw new Error('scene: A should ride with the driver');
  const m = rideA.ride.minutes;
  const noOverlap = () => {
    const legs = st.bookings.flatMap((b) => driveLegs(b).map((l) => ({ ...l, b })));
    return legs.every((x) => legs.every((y) => x.b === y.b || x.driverId !== y.driverId || !(x.at[0] < y.at[1] && y.at[0] < x.at[1])));
  };
  return { g, st, run, apt, parlor, A, B, d, T, m, rideA, hireC, hireD, inq, lastB, noOverlap };
}

{
  // The stress test's finding: A's client doesn't show, but the driver already has C's drive then.
  const S = scene(11);
  const C = S.hireC(S.apt.id);
  const sC = S.T + S.m + 5;
  const e = S.g.acceptInquiry(S.inq(sC).id, C.id);
  const rideC = S.lastB();
  check('no-show + busy driver: C also rides with the driver, leaving during A’s booking', !e && rideC.ride?.driverId === S.d.id && rideC.start - rideC.ride.minutes < S.T + S.m, e);
  S.rideA.trueType = 'troll';
  S.rideA.deposit = 0;
  const tx0 = S.st.transactions!.length;
  S.run(S.T - S.st.minute + 1);
  check('no-show + busy driver: A’s client didn’t show', S.rideA.status === 'noshow');
  check('no-show + busy driver: A takes a taxi back', S.rideA.ride!.back === 'taxi' && legsOf(S.rideA, S.d.id).length === 1);
  check('no-show + busy driver: half a taxi fare is charged', S.st.transactions!.slice(tx0).some((x) => x.category === 'Rides' && enText(x.memo).startsWith('Taxi back')));
  check('no-show + busy driver: A is home again at start + m', JSON.stringify(companionSpan(S.rideA)) === JSON.stringify([S.T - S.m, S.T + S.m]));
  check('no-show + busy driver: the driver is never in two cars', S.noOverlap());
  check('no-show + busy driver: C’s drive is untouched', rideC.ride!.driverId === S.d.id && !rideC.ride!.taxi);
}
{
  const S = scene(12);
  S.rideA.trueType = 'troll';
  S.rideA.deposit = 0;
  S.run(S.T - S.st.minute + 1);
  check('no-show + free driver: the driver brings A straight back', !S.rideA.ride!.back && JSON.stringify(driveLegs(S.rideA).map((l) => l.at)) === JSON.stringify([[S.T - S.m, S.T], [S.T, S.T + S.m]]));
  check('no-show + free driver: A can work at home after B’s booking', planBooking(S.g, S.A, S.T + 60, S.T + 120, 0).ok);
}
{
  const S = scene(13);
  S.rideA.trueType = 'cop';
  S.run(S.T - S.st.minute + 1);
  check('sting on a ride: A is detained', S.rideA.status === 'busted' && S.A.unavailableReason === 'detained');
  check('sting on a ride: no drive back (only the drive there remains)', S.rideA.ride!.back === 'none' && driveLegs(S.rideA).length === 1);
  check('sting on a ride: the closed parlor cancels nothing it shouldn’t', S.noOverlap());
}
{
  const S = scene(14);
  const d2 = S.hireD();
  S.run(S.T - S.st.minute + 10);
  check('driver fired mid-session: A is with the client', S.rideA.status === 'active');
  S.g.fireStaff(S.d.id);
  check('driver fired mid-session: the drive back goes to the other driver', S.rideA.ride!.backDriverId === d2.id && S.rideA.ride!.driverId === S.d.id && !S.rideA.ride!.back);
  check('driver fired mid-session: the other driver has exactly the drive back', JSON.stringify(legsOf(S.rideA, d2.id).map((l) => l.leg)) === '["back"]');
  S.run(S.T + 60 + S.m + 1 - S.st.minute);
  check('driver fired mid-session: the booking still completes', S.rideA.status === 'completed' && S.noOverlap());
}
{
  const S = scene(15);
  S.run(S.T - S.st.minute + 10);
  S.g.fireStaff(S.d.id);
  check('only driver fired mid-session: A will take a taxi back', S.rideA.ride!.back === 'taxi' && !S.rideA.ride!.taxi);
  S.run(S.T + 60 + 1 - S.st.minute);
  check('only driver fired mid-session: the booking still completes', S.rideA.status === 'completed');
}
{
  const S = scene(16);
  S.run(S.T - S.m + 5 - S.st.minute);
  check('closure on the road: A is 5 minutes into the drive', S.st.minute === S.T - S.m + 5 && S.rideA.status === 'scheduled');
  closeVenue(S.g, S.parlor, 2);
  check('closure on the road: A turns around instead of being rerouted', S.rideA.status === 'cancelled' && S.rideA.endedAt === S.T - S.m + 5);
  const tr = rideTrips(S.rideA);
  check('closure on the road: the trip back is as long as the way they came', JSON.stringify(tr) === JSON.stringify({ out: [S.T - S.m, S.T - S.m + 5], back: [S.T - S.m + 5, S.T - S.m + 10] }), JSON.stringify(tr));
  check('closure on the road: the free driver drives them back', !S.rideA.ride!.back && legsOf(S.rideA, S.d.id).length === 2 && S.noOverlap());
}
{
  const S = scene(17);
  S.run(S.T - S.st.minute + 10);
  closeVenue(S.g, S.parlor, 2);
  check('closure mid-session: A stops now and is driven back', S.rideA.status === 'cancelled' && S.rideA.endedAt === S.T + 10 && JSON.stringify(rideTrips(S.rideA).back) === JSON.stringify([S.T + 10, S.T + 10 + S.m]));
  check('closure mid-session: the room isn’t held any more, the driver isn’t doubled', S.noOverlap());
}

console.log(`\n${checks - failures}/${checks} checks passed${failures ? ` — ${failures} FAILED` : ''}`);
if (failures) process.exitCode = 1;
