import { BALANCE } from '../config/game';
import { CITIES, CITY_ORDER } from '../config/cities';
import { VENUE_TYPES } from '../config/venues';
import { SCREENING } from '../config/screening';
import { DRIVING } from '../config/staff';
import { N_, msg, type Msg, type Text } from '../i18n';
import { clamp, fmtMoney } from '../util/format';
import type { Game } from './game';
import type { Booking, Companion, Venue } from './types';
import { endEarly, isLive, reroute, rideCost } from './schedule';
import { dueRaids, nameOf, perkActive, raidPending, warnRaid } from './favors';
import { treatCompanion } from './plot';
import { addScene } from './scenes';

// Scheduling helpers live in schedule.ts; re-exported here for older imports.
export { bookingConflict, isLive, overlaps, unavailableText } from './schedule';

/** How a client appears in messages: online handles are names (kept as they are); walk-ins are descriptions (translated). */
export const clientRef = (b: { platformId: string; handle: string }): Text => (b.platformId === 'walkin' ? msg(b.handle) : b.handle);

export function tickBookings(game: Game) {
  const s = game.state;
  for (const b of s.bookings) {
    if (b.status === 'scheduled' && s.minute >= b.start) startBooking(game, b);
    else if (b.status === 'active' && s.minute >= b.end) finishBooking(game, b);
  }
  if (s.bookings.length > 90) {
    const live = s.bookings.filter(isLive);
    const done = s.bookings.filter((b) => !isLive(b)).slice(-40);
    s.bookings = [...done, ...live];
  }
}

function cancel(game: Game, b: Booking, note: Text, repHit = 0) {
  b.status = 'cancelled';
  b.note = note;
  if (repHit) game.addRep(b.cityId, -repHit);
  game.changed();
}

function securityAt(game: Game, v: Venue) {
  return game.staffAt(v.id).filter((x) => x.role === 'security');
}

/** Chance that security notices a sting team before it goes down. */
export function spotChance(game: Game, v: Venue): number {
  let p = 0;
  for (const g of securityAt(game, v)) p += SCREENING.spotBase + g.skill * SCREENING.spotPerSkill;
  return Math.min(SCREENING.spotCap, p);
}

/** Chance that security subdues an aggressive client before anyone gets hurt. */
export function handleChance(game: Game, v: Venue): number {
  let miss = 1;
  for (const g of securityAt(game, v)) miss *= 1 - (SCREENING.handleBase + g.skill * SCREENING.handlePerSkill);
  return 1 - miss;
}

/**
 * The drive to another venue happens just before the booking: pay for fuel (or a taxi when the
 * driver has left) and see whether traffic or a police checkpoint makes the companion late.
 */
function takeRide(game: Game, b: Booking, v: Venue, c: Companion) {
  const s = game.state;
  const r = b.ride!;
  const driver = r.taxi ? undefined : s.staff.find((x) => x.id === r.driverId && x.role === 'driver');
  if (!driver) r.taxi = true;
  const cost = rideCost(b.cityId, r.taxi);
  game.book('Rides', -cost, r.taxi ? msg('Taxi · {name} to {venue}', { name: c.name, venue: v.name }) : msg('Ride · {name} to {venue}', { name: c.name, venue: v.name }));
  s.night.rides = (s.night.rides ?? 0) + 1;
  // Police operations put checkpoints on the roads.
  const pressure = Math.max(1, game.modMult(b.cityId, 'police'));
  const base = driver ? DRIVING.lateBase - driver.skill * DRIVING.latePerSkill : DRIVING.taxiLate;
  if (game.rng.chance(clamp(base * pressure, DRIVING.lateMin, DRIVING.lateMax))) {
    r.late = true;
    game.log('warn', msg('🚗 Traffic: {name} arrived late at {venue}.', { name: c.name, venue: v.name }), b.cityId);
  }
}

function startBooking(game: Game, b: Booking) {
  const s = game.state;
  const v = game.venue(b.venueId);
  const c = game.companion(b.companionId);
  if (!v || !c) return cancel(game, b, msg('Cancelled — venue or companion no longer available.'), 0.5);
  if (v.closedUntil > s.minute && !b.place) return cancel(game, b, msg('Cancelled — venue closed.'));
  if (c.unavailableUntil > s.minute) return cancel(game, b, msg('Cancelled — {name} was unavailable.', { name: c.name }), 0.5);
  if (b.ride) takeRide(game, b, v, c);
  const client = clientRef(b);

  switch (b.trueType) {
    case 'troll': {
      b.status = 'noshow';
      endEarly(game, b, s.minute);
      s.night.noShows++;
      if (b.deposit > 0) {
        game.book('Deposits kept', b.deposit, msg('Deposit kept · {client} (no-show)', { client }));
        b.note = msg('No-show. You kept the {amount} deposit.', { amount: fmtMoney(b.deposit) });
        game.log('warn', msg('{client} never showed up at {venue}. Deposit kept.', { client, venue: v.name }), b.cityId);
      } else {
        b.note = msg('No-show — a time-waster.');
        game.addMorale(c, -2);
        game.log('warn', msg('{client} never showed up at {venue}. {name} waited for nothing.', { client, venue: v.name, name: c.name }), b.cityId, true);
        if (game.rng.chance(0.3)) {
          game.addRep(b.cityId, -1.5);
          game.log('bad', msg('{client} posted a fake bad review about {venue}.', { client, venue: v.name }), b.cityId);
        }
      }
      game.changed();
      return;
    }
    case 'cop': {
      game.emit({ type: 'arrive', cityId: b.cityId, lot: v.lot, kind: 'cop' });
      if (game.rng.chance(spotChance(game, v))) {
        b.status = 'aborted';
        endEarly(game, b, s.minute);
        b.note = msg('Security spotted the sting team and called it off.');
        game.addHeat(b.cityId, 6);
        const scene = addScene(game, 'spotted', v);
        game.log('good', msg('🛡️ Security at {venue} spotted an undercover team outside — the booking with {client} was called off.', { venue: v.name, client }), b.cityId, true, scene);
        game.changed();
        return;
      }
      bust(game, b, v, c);
      return;
    }
    case 'danger': {
      game.emit({ type: 'arrive', cityId: b.cityId, lot: v.lot, kind: 'danger' });
      b.status = 'incident';
      // Borrowed muscle (a favor) at the door handles it before anyone gets hurt.
      const guard = perkActive(game, 'guard', b.cityId);
      if (guard) {
        b.note = msg('Aggressive client — {name}’s men threw him out.', { name: nameOf(guard.by) });
        endEarly(game, b, s.minute);
        game.addMorale(c, -3);
        const scene = addScene(game, 'ejected', v, { look: 'guards', p: { client }, why: msg('{who}’s men were at the door, because you asked.', { who: nameOf(guard.by) }) });
        game.log('warn', msg('🛡️ {client} got aggressive at {venue}. {name}’s men showed him the door.', { client, venue: v.name, name: nameOf(guard.by) }), b.cityId, true, scene);
      } else if (game.rng.chance(handleChance(game, v))) {
        b.note = msg('Aggressive client — security threw him out.');
        endEarly(game, b, s.minute);
        game.addMorale(c, -6);
        const scene = addScene(game, 'ejected', v, { p: { client }, why: msg('The security you hired for {venue} earned its wages.', { venue: v.name }) });
        game.log('warn', msg('🛡️ {client} got aggressive at {venue}. Security showed him the door.', { client, venue: v.name }), b.cityId, true, scene);
      } else {
        b.note = msg('{name} was hurt by an aggressive client.', { name: c.name });
        c.unavailableUntil = s.minute + 2 * 1440;
        c.unavailableReason = 'injured';
        game.addMorale(c, -35);
        game.addRep(b.cityId, -3);
        game.addHeat(b.cityId, 8);
        s.stats.incidents++;
        s.night.incidents++;
        game.log('bad', msg('{client} attacked {name} at {venue}.', { client, name: c.name, venue: v.name }), b.cityId);
        endEarly(game, b, s.minute);
        game.emit({
          type: 'modal',
          tone: 'bad',
          scene: addScene(game, 'assault', v, {
            p: { client, name: c.name },
            why: securityAt(game, v).length ? msg('{client} got past your security.', { client }) : msg('{client} walked straight in. There was no security at the door.', { client }),
          }),
          title: msg('⚠️ Violent client'),
          body: msg(
            '<p><b>{client}</b> turned violent at <b>{venue}</b>. {name} is hurt and will be out for 2 days.</p><p class="muted">Neighbours called the police, so heat went up. Security guards at a venue can stop this — and careful screening catches most aggressive clients before they arrive.</p>',
            { client, venue: v.name, name: c.name },
          ),
        });
      }
      game.changed();
      return;
    }
    default: {
      b.status = 'active';
      b.exhausted = c.energy < BALANCE.exhaustedEnergy;
      if (!b.place) game.emit({ type: 'arrive', cityId: b.cityId, lot: v.lot, kind: 'real' });
      game.changed();
    }
  }
}

function satisfaction(game: Game, b: Booking, c: Companion, v: Venue): number {
  const vt = VENUE_TYPES[v.typeId];
  const effectiveClass = vt.class + Math.floor(v.decor / 2);
  const tierGap = Math.max(0, b.tier - effectiveClass);
  let sat = 24 + c.charm * 0.3 + c.skill * 0.3 + v.decor * 6 + v.condition * 0.12 + vt.class * 4 - tierGap * 10;
  if (b.exhausted) sat -= 20;
  if (c.morale < 30) sat -= 8;
  if (b.ride?.late) sat -= DRIVING.latePenalty;
  sat += game.rng.range(-10, 10);
  return Math.round(clamp(sat, 0, 100));
}

function satWord(sat: number): string {
  if (sat >= 85) return N_('Delighted');
  if (sat >= 70) return N_('Happy');
  if (sat >= 50) return N_('Satisfied');
  if (sat >= 35) return N_('Underwhelmed');
  return N_('Unhappy');
}

function finishBooking(game: Game, b: Booking) {
  const s = game.state;
  const v = game.venue(b.venueId);
  const c = game.companion(b.companionId);
  if (!v || !c) return cancel(game, b, msg('Ended early.'));
  const vt = VENUE_TYPES[v.typeId];
  const sat = satisfaction(game, b, c, v);
  b.satisfaction = sat;
  b.status = 'completed';

  const share = Math.round(b.budget * c.cut);
  const house = b.budget - share;
  game.book('Bookings', house, msg('Booking · {client} with {name}, {venue}', { client: clientRef(b), name: c.name, venue: b.place ?? v.name }));
  c.earned += share;
  c.bookingsShift++;
  c.bookingsTotal++;
  c.skill = Math.min(100, c.skill + 0.4);
  if (sat >= 85) {
    c.earned += Math.round(b.budget * 0.15); // tip goes to the companion
    game.addMorale(c, 2);
  }
  game.addMorale(c, sat >= 70 ? 1.5 : sat < 40 ? -2 : 0);
  // Reputation gains shrink as it grows, so the top end takes a long, clean run to reach.
  const repDelta = clamp((sat - 55) / 20, -2, 1.2);
  game.addRep(b.cityId, repDelta > 0 ? repDelta * Math.max(0.05, 1 - s.cities[b.cityId].rep / 110) : repDelta);
  game.addHeat(b.cityId, 0.35 * vt.visibility * (1.25 - c.discretion / 100));
  if (!b.place) v.condition = Math.max(0, v.condition - BALANCE.conditionLossPerBooking);

  const cs = s.cities[b.cityId];
  if (b.regular) {
    const r = cs.regulars.find((x) => x.handle === b.handle);
    if (r) r.visits++;
  } else if (b.platformId !== 'walkin' && !b.place && sat >= 75 && cs.regulars.length < 25 && game.rng.chance(0.35)) {
    cs.regulars.push({ handle: b.handle, tier: b.tier, visits: 1 });
    s.night.regulars = (s.night.regulars ?? 0) + 1;
    game.log('good', msg('⭐ {client} loved it and became a regular.', { client: b.handle }), b.cityId);
  }

  s.stats.served++;
  s.stats.earnedTotal += house;
  s.night.served++;
  s.night.income += house;
  const mood: Msg = msg(satWord(sat));
  b.note = b.ride?.late
    ? msg('{mood} ({sat}/100) — arrived late. House took {amount}.', { mood, sat, amount: fmtMoney(house) })
    : msg('{mood} ({sat}/100). House took {amount}.', { mood, sat, amount: fmtMoney(house) });
  game.emit({ type: 'money', cityId: b.cityId, lot: v.lot, amount: house });
  game.changed();
}

/**
 * Closes a venue. Bookings that haven't started move elsewhere if they can (another venue with a
 * free room and a free driver, or the companion's own venue); the rest are cancelled.
 */
export function closeVenue(game: Game, v: Venue, days: number) {
  const now = game.state.minute;
  v.closedUntil = now + days * 1440;
  for (const o of game.state.bookings) {
    if (o.venueId !== v.id || o.place || !isLive(o)) continue;
    if (o.status === 'active' || o.start < v.closedUntil) {
      if (o.status === 'scheduled' && reroute(game, o)) continue;
      // Under way (in session, or already on the road there)? They stop now and head back.
      const underway = o.status === 'active' || (!!o.ride && now >= o.start - o.ride.minutes);
      o.status = 'cancelled';
      o.note = msg('Venue shut down by police.');
      if (underway) endEarly(game, o, now);
    }
  }
}

function lawyerDays(game: Game, days: number) {
  return Math.max(1, days - (game.state.lawyer ? BALANCE.lawyerDaysOff : 0));
}

/** How an undercover officer got as far as the door: the screening you did, or didn't do. */
function letIn(b: Booking): Text {
  const client = clientRef(b);
  switch (b.screened) {
    case 'none':
      return msg('{client} was never asked for ID.', { client });
    case 'passed':
      return msg('{client} showed you ID that checked out. The police print their own.', { client });
    case 'failed':
      return msg('{client} failed the ID check, and you took the booking anyway.', { client });
    case 'desk':
      return msg('{client} got past your front desk.', { client });
    default:
      return msg('{client} had a booking, because you took it.', { client });
  }
}

function bust(game: Game, b: Booking, v: Venue, c: Companion) {
  const s = game.state;
  const def = CITIES[v.cityId];
  b.status = 'busted';
  b.note = msg('Undercover police sting.');
  const fine = Math.round(def.fineBase * (s.lawyer ? BALANCE.lawyerFineMult : 1));
  game.book('Fines', -fine, msg('Fine · {city} Police Department', { city: msg(def.name) }));
  const closeDays = lawyerDays(game, BALANCE.bustCloseDays);
  const detainDays = lawyerDays(game, BALANCE.bustDetainDays);
  // Detain first, so the closure doesn't reroute this companion's other bookings.
  c.unavailableUntil = s.minute + detainDays * 1440;
  c.unavailableReason = 'detained';
  endEarly(game, b, s.minute);
  closeVenue(game, v, closeDays);
  game.addMorale(c, -30);
  treatCompanion(game, c, 'detained');
  game.addHeat(v.cityId, BALANCE.bustHeat);
  game.addRep(v.cityId, -BALANCE.bustRep);
  s.stats.busts++;
  s.night.busts++;
  const scene = addScene(game, 'sting', v, { p: { name: c.name }, why: letIn(b) });
  game.emit({ type: 'police', cityId: v.cityId, lot: v.lot });
  game.log('bad', msg('🚨 {client} was an undercover cop. {venue} was raided.', { client: clientRef(b), venue: v.name }), v.cityId);
  game.emit({
    type: 'modal',
    tone: 'bad',
    scene,
    title: msg('🚨 Sting operation!'),
    body: msg(
      '<p><b>{client}</b> was an undercover police officer. <b>{venue}</b> has been raided.</p><ul><li>Fine: <b>{fine}</b>{lawyer, select, yes { (halved by your lawyer)} other {}}</li><li>{venue} is closed for <b>{closeDays, plural, one {# day} other {# days}}</b></li><li>{name} is detained for <b>{detainDays, plural, one {# day} other {# days}}</b></li><li>Heat +{heat}, reputation −{rep} in {city}</li></ul><p class="muted">New accounts, no references and clients who push you to spell out prices are classic sting signs. Verifying ID catches most of them.</p>',
      {
        client: clientRef(b),
        venue: v.name,
        fine: fmtMoney(fine),
        lawyer: s.lawyer ? 'yes' : 'no',
        closeDays,
        name: c.name,
        detainDays,
        heat: BALANCE.bustHeat,
        rep: BALANCE.bustRep,
        city: msg(def.name),
      },
    ),
  });
  game.changed();
}

/**
 * At 21:00: cities with critical heat may get raided even without a sting. With a police tip-off
 * (a favor) the raid is announced a day ahead instead, and comes then unless you lay low.
 */
export function raidCheck(game: Game) {
  const s = game.state;
  for (const v of dueRaids(game)) raid(game, v, true);
  for (const cityId of CITY_ORDER) {
    const cs = s.cities[cityId];
    if (!cs.unlocked || cs.heat < BALANCE.raidHeatThreshold || raidPending(game, cityId)) continue;
    if (!game.rng.chance((cs.heat - 65) / 120)) continue;
    const open = game.venuesIn(cityId).filter((v) => game.isOpen(v));
    if (open.length === 0) continue;
    const v = game.rng.pick(open);
    if (!warnRaid(game, v)) raid(game, v);
  }
}

function raid(game: Game, v: Venue, warned = false) {
  const s = game.state;
  const def = CITIES[v.cityId];
  const cs = s.cities[v.cityId];
  const fine = Math.round(def.fineBase * 1.2 * (s.lawyer ? BALANCE.lawyerFineMult : 1));
  game.book('Fines', -fine, msg('Fine · {city} Police Department', { city: msg(def.name) }));
  const detainDays = lawyerDays(game, 2);
  // Anyone working at the venue right now gets picked up.
  const caught = s.bookings
    .filter((b) => b.venueId === v.id && !b.place && b.status === 'active')
    .map((b) => game.companion(b.companionId))
    .filter((c): c is Companion => !!c);
  for (const c of caught) {
    c.unavailableUntil = s.minute + detainDays * 1440;
    c.unavailableReason = 'detained';
    game.addMorale(c, -25);
    treatCompanion(game, c, 'detained');
  }
  const closeDays = lawyerDays(game, 3);
  closeVenue(game, v, closeDays);
  cs.heat = Math.max(35, cs.heat - 25);
  game.addRep(v.cityId, -4);
  s.stats.busts++;
  s.night.busts++;
  const scene = addScene(game, 'raid', v, {
    // Whoever was working is led out to the wagon.
    look: caught.length ? 'caught' : undefined,
    why: warned ? msg('You were warned a day ahead, and you didn’t lay low.') : msg('You let heat in {city} climb too high.', { city: msg(def.name) }),
  });
  game.emit({ type: 'police', cityId: v.cityId, lot: v.lot });
  game.log('bad', msg('🚔 Police raided {venue} in {city}. Heat was too high.', { venue: v.name, city: msg(def.name) }), v.cityId);
  game.emit({
    type: 'modal',
    tone: 'bad',
    scene,
    title: msg('🚔 Police raid!'),
    body: msg(
      '<p>Heat in <b>{city}</b> got too high and the police raided <b>{venue}</b>.</p><ul><li>Fine: <b>{fine}</b></li><li>Closed for <b>{closeDays, plural, one {# day} other {# days}}</b></li>{caught, select, none {} other {<li>Detained: {caught}</li>}}</ul><p class="muted">Keep heat under {threshold}: lay low for a few days, cut back on noisy ads, and avoid stings.</p>',
      { city: msg(def.name), venue: v.name, fine: fmtMoney(fine), closeDays, caught: caught.length ? caught.map((c) => c.name).join(', ') : 'none', threshold: BALANCE.raidHeatThreshold },
    ),
  });
  game.changed();
}

/** Cancels a companion's upcoming bookings (when they quit or are let go). */
export function cancelCompanionBookings(game: Game, companionId: number, note: Text): number {
  let n = 0;
  for (const b of game.state.bookings) {
    if (b.companionId === companionId && b.status === 'scheduled') {
      b.status = 'cancelled';
      b.note = note;
      n++;
    }
  }
  return n;
}
