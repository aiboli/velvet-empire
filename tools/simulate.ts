/**
 * Headless balance simulator: plays the real game rules for N days with a simple
 * scripted manager, then prints a daily summary. Use it to sanity-check tuning changes.
 *
 *   npm run simulate             (30 days, seed 1)
 *   npm run simulate -- 60 7     (60 days, seed 7)
 */
import { Game } from '../src/sim/game';
import { createNewState } from '../src/sim/newGame';
import { autoAssignCompanion, canCheck } from '../src/sim/inquiries';
import { BALANCE } from '../src/config/game';
import { VENUE_TYPES } from '../src/config/venues';
import { enText } from '../src/i18n';
import { openAsks, owedHome } from '../src/sim/family';
import { JOINT } from '../src/sim/bank';
import type { ClientType } from '../src/sim/types';

const DAYS = Number(process.argv[2] ?? 30);
const SEED = Number(process.argv[3] ?? 1);

const game = new Game(createNewState(SEED));
const s = () => game.state;
const step = () => (game as unknown as { step(): void }).step();
const accepted: Record<ClientType, number> = { real: 0, troll: 0, cop: 0, danger: 0 };
const declined: Record<ClientType, number> = { real: 0, troll: 0, cop: 0, danger: 0 };
// Count rides (fuel/taxi charges), late arrivals and police-closure reroutes as they happen.
const drive = { rides: 0, taxis: 0, late: 0, rerouted: 0 };
// Money spent on the family (the joint account and the household bills, config/family.ts).
let household = 0;
const book = game.book.bind(game);
game.book = (category, amount, memo) => {
  if (category === 'Household') household -= amount;
  if (category === 'Rides') {
    drive.rides++;
    if (enText(memo).startsWith('Taxi')) drive.taxis++;
  }
  return book(category, amount, memo);
};
const log = game.log.bind(game);
game.log = (kind, text, ...rest) => {
  const en = enText(text);
  if (en.startsWith('🚗 Traffic')) drive.late++;
  if (/^🚗 .* rerouted /.test(en)) drive.rerouted++;
  return log(kind, text, ...rest);
};

/** A cautious manager: verify everyone, ask deposits, decline anything suspicious. */
function screen() {
  for (const inq of s().inquiries.slice()) {
    if (inq.pendingAction) continue;
    const sketchy = inq.accountAgeDays >= 0 && inq.accountAgeDays < 7 && !inq.verifiedBadge && inq.references === 0;
    if (inq.verify === 'failed' || inq.deposit === 'refused' || (sketchy && !inq.regular)) {
      declined[inq.trueType]++;
      game.declineInquiry(inq.id);
      continue;
    }
    if (inq.verify === 'none' && canCheck(game, inq, BALANCE.verifyMinutes)) {
      game.verifyInquiry(inq.id);
      continue;
    }
    if (inq.deposit === 'none' && !inq.regular && canCheck(game, inq, BALANCE.depositMinutes)) {
      game.requestDeposit(inq.id);
      continue;
    }
    const cid = autoAssignCompanion(game, inq);
    if (cid !== null && !game.acceptInquiry(inq.id, cid)) accepted[inq.trueType]++;
    else {
      declined[inq.trueType]++;
      game.declineInquiry(inq.id);
    }
  }
}

/** Grow the business when there is spare cash. */
function manage() {
  const city = 'rustport';
  const cs = s().cities[city];
  if (!cs.ads.nightpages) game.toggleAd(city, 'nightpages');
  if (cs.rep >= 15 && !cs.ads.flirtr && s().cash > 4000) game.toggleAd(city, 'flirtr');
  // A player who reads The Nightly Herald lays low while a big police operation is running.
  const sweep = game.modMult(city, 'police') >= 1.8;
  if ((cs.heat > 60 || sweep) && !cs.layLow) game.toggleLayLow(city);
  if (cs.heat < 25 && !sweep && cs.layLow) game.toggleLayLow(city);
  if (game.venuesIn(city).length < 2 && s().cash > game.venueSetupCost(city, 'parlor') + 2500) {
    game.leaseVenue(city, 1, 'parlor');
  }
  // Once there are two venues, a driver lets a companion use a free room at the other one.
  if (game.venuesIn(city).length >= 2 && !game.staffIn(city).some((x) => x.role === 'driver')) {
    const dc = cs.staffCandidates.find((x) => x.role === 'driver');
    if (dc && s().cash > dc.fee + 4000) game.hireStaff(city, dc.id, 0);
  }
  // Staff the emptiest venue first (fewest companions per room).
  const venues = game.venuesIn(city).sort(
    (a, b) => game.companionsAt(a.id).length / VENUE_TYPES[a.typeId].rooms - game.companionsAt(b.id).length / VENUE_TYPES[b.typeId].rooms,
  );
  for (const v of venues) {
    const vt = VENUE_TYPES[v.typeId];
    const staff = game.staffAt(v.id);
    const want = vt.rooms + 1;
    const cand = cs.candidates.slice().sort((a, b) => b.charm + b.skill - (a.charm + a.skill))[0];
    if (cand && game.companionsAt(v.id).length < want && s().cash > cand.fee + 1500) game.hireCompanion(city, cand.id, v.id);
    for (const role of ['receptionist', 'security'] as const) {
      if (role === 'receptionist' && game.bestStaff(city, 'receptionist')) continue;
      if (staff.some((x) => x.role === role)) continue;
      const sc = cs.staffCandidates.find((x) => x.role === role);
      if (sc && s().cash > sc.fee + 4000) game.hireStaff(city, sc.id, v.id);
    }
    if (v.condition < 40 && s().cash > game.cleanCost(v) + 2000) game.deepClean(v.id);
    if (v.decor < 2 && s().cash > game.decorCost(v) + 8000) game.upgradeDecor(v.id);
  }
  for (const c of s().companions) {
    if (c.morale < 35 && s().cash > 3000) game.giveBonus(c.id);
  }
  for (const ch of s().choices.slice()) game.resolveChoice(ch.id, 0);
  // Answer the wife (the Home chat): the first suggestion — but when she asks for money (config/family.ts),
  // send it all only with a cushion left, else half, else stall (option 2) and top up before her deadline.
  const ask = s().home?.ask;
  if (ask?.until !== undefined) {
    const want = ask.fam !== undefined ? owedHome(game, ask.fam) : 0;
    const pick = !want || s().cash > want + 1500 ? 0 : s().cash > want / 2 + 1500 ? 1 : 2;
    if (game.answerWife(pick) !== undefined) game.answerWife(ask.replies.length - 1);
  }
  for (const a of openAsks(game)) {
    const left = a.amount - a.paid;
    if (a.due - s().minute < 12 * 60 && s().cash > left + 800) game.transfer(JOINT, left, 'bot');
  }
  // The demo story's final chapter needs Lumen City; expand when there's money to spare.
  if (s().plot?.chapter === 'ch3' && !s().cities.lumen.unlocked && s().cash > 25000) game.unlockCity('lumen');
  // Read the mail like a cooperative player: take the first reply, pay what's asked when affordable.
  for (const m of s().mail ?? []) {
    if (m.replies && m.replied === undefined) game.replyMail(m.id, 0);
    const p = m.payment;
    // With a cushion — or, on the last day, whatever leaves a little over.
    const cushion = p && p.due - s().minute < 24 * 60 ? 500 : 2000;
    if (p?.status === 'open' && s().cash > p.amount - p.paid + cushion) game.transfer(`p:${p.payee}`, p.amount - p.paid, 'bot');
  }
}

const rows: string[] = [];
const pad = (v: string | number, n: number) => String(v).padStart(n);
rows.push(
  ['day', 'cash', 'home', 'served', 'rides', 'busts', 'incid', 'rep', 'heat', 'team', 'venues', 'inqs', 'health'].map((h, i) => pad(h, i ? 8 : 4)).join(''),
);
let lastServed = 0;
let lastHome = 0;
let lastRides = 0;
for (let d = 1; d <= DAYS && !s().gameOver; d++) {
  for (let m = 0; m < 1440 && !s().gameOver; m++) {
    step();
    if (m % 5 === 0) screen();
    if (m % 60 === 0) manage();
  }
  const cs = s().cities.rustport;
  rows.push(
    [
      pad(game.day - 1, 4),
      pad(Math.round(s().cash), 8),
      pad(Math.round(household - lastHome), 8),
      pad(s().stats.served - lastServed, 8),
      pad(drive.rides - lastRides, 8),
      pad(s().stats.busts, 8),
      pad(s().stats.incidents, 8),
      pad(cs.rep.toFixed(0), 8),
      pad(cs.heat.toFixed(0), 8),
      pad(`${s().companions.length}+${s().staff.length}`, 8),
      pad(s().venues.length, 8),
      pad(s().stats.inquiries, 8),
      pad(Math.round(s().vars?.health ?? 0), 8),
    ].join(''),
  );
  lastHome = household;
  lastServed = s().stats.served;
  lastRides = drive.rides;
}

console.log(`Velvet Empire balance sim — ${DAYS} days, seed ${SEED}${s().gameOver ? ' (GAME OVER)' : ''}\n`);
console.log(rows.join('\n'));
console.log('\nAccepted by hidden type:', accepted);
console.log('Declined by hidden type:', declined);
console.log('Rides:', drive.rides, `(taxis ${drive.taxis}, late ${drive.late}, police-closure reroutes ${drive.rerouted})`);
const h = s().home;
console.log('Home chat:', h ? `${h.thread.filter((m) => m.from === 'her').length} texts from her, ${h.thread.filter((m) => m.from === 'me').length} answers; beats ${h.started.join(', ') || '—'}; suspicion ${s().vars?.suspicion ?? 0}` : '—');
const f = s().family;
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const billStates = f ? Object.entries(f.bills).map(([k, b]) => `${k} ${b.state}${b.owed ? ` (owes ${usd(b.owed)})` : ''}`) : [];
console.log(
  'Family:',
  f
    ? `${usd(household)} on the household (${usd(f.sent)} to joint, ${usd(f.surplus + f.extra)} beyond what she asked); ${f.paydays} paydays, ${f.overs} over, short run ${f.shortRun}, kid home ${f.kidHome}; ${f.flares} hospital days; bills: ${billStates.join(', ')}`
    : '—',
);
console.log('Goals done:', s().goalsDone.join(', ') || '—');
console.log('Story:', s().plot ? `chapter ${s().plot!.chapter}${s().plot!.ending ? `, ending: ${s().plot!.ending}` : ''}; flags: ${(s().flags ?? []).join(', ')}` : '—');
console.log('\nLast log lines:');
for (const l of s().log.slice(-8)) console.log(`  [${l.kind}] ${enText(l.text)}`);
