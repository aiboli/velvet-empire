import { BALANCE, WEEKDAYS, WEEKEND } from '../config/game';
import { FAVOR_RULES } from '../config/favors';
import { CITIES, CITY_ORDER } from '../config/cities';
import { VENUE_TYPES } from '../config/venues';
import { AD_PLATFORMS, PLATFORMS } from '../config/platforms';
import { DRIVING, STAFF_ROLES } from '../config/staff';
import { msg, t, type Text } from '../i18n';
import { clamp, dayOf, fmtMoney, fmtTime, pct } from '../util/format';
import { Rng } from './rng';
import { createNewState } from './newGame';
import { refreshHints, removeInquiry, startCheck, tickInquiries } from './inquiries';
import { cancelCompanionBookings, clientRef, isLive, raidCheck, tickBookings } from './bookings';
import { orderAnswered, tickOrders } from './orders';
import { companionClash, driversIn, planInquiry, reassignRides } from './schedule';
import { morningPeople, refreshPools } from './people';
import { applyChoice, checkGoals, rollDailyEvent } from './events';
import { celebHired, ensureNews, tickNews } from './news';
import { mailFromChoice, markChoiceMail, replyMail as replyToMail, systemMail, tickMail } from './mail';
import { transfer as bankTransfer } from './bank';
import { chooseExit, ensurePlot, tickPlot, treatCompanion, walkAway } from './plot';
import { answerHome, ensureHome, hourlyHome, tickHome } from './home';
import { ensureFamily, tickFamily } from './family';
import { ensureThoughts, tickThoughts } from './thoughts';
import { endCall, ensureCalls, tickCalls } from './calls';
import { ensureRelations, tickRelations } from './relations';
import { askFavor, ensureFavors, perkActive, tickFavors, usePermit, nameOf } from './favors';
import { endScenesAt, ensureScenes, tickScenes } from './scenes';
import { buildReport, markDay } from './report';
import { saveGame } from './save';
import type { ChatId, ClientType, Companion, DayReport, GameState, LogKind, ModifierKind, PendingChoice, Staff, StaffRole, Venue } from './types';

export type GameEvent =
  | { type: 'tick' }
  | { type: 'changed' }
  | { type: 'reset' }
  | { type: 'saved' }
  /** `scene`: what it's about can be seen in the street (sim/scenes.ts). */
  | { type: 'toast'; kind: LogKind; text: Text; scene?: string }
  | { type: 'money'; cityId: string; lot: number; amount: number }
  | { type: 'arrive'; cityId: string; lot: number; kind: ClientType }
  | { type: 'police'; cityId: string; lot: number }
  | { type: 'modal'; title: Text; body: Text; tone: 'good' | 'bad' | 'info'; scene?: string }
  | { type: 'inquiry'; cityId: string }
  | { type: 'news'; id: number }
  | { type: 'mail'; id: number }
  /** A message from your wife landed in the Home chat. */
  | { type: 'text'; who: ChatId; id: number }
  | { type: 'tx'; id: number }
  | { type: 'dayEnd'; report: DayReport }
  | { type: 'chapter'; id: string }
  | { type: 'ending'; id: string }
  | { type: 'objective'; id: string; text: string; status: 'done' | 'failed' }
  /** A soundtrack track was unlocked (config/music.ts). */
  | { type: 'track'; id: string }
  /** You think something: subtitle lines to show (`id` is the thought in config/thoughts.ts, if any). */
  | { type: 'thought'; id?: string; lines: Text[] }
  /** You met someone (config/relationships.ts CONTACTS) — they're on the Relationships map now. */
  | { type: 'met'; id: string }
  /** You learned how two people are connected (config/relationships.ts TIES). */
  | { type: 'tie'; id: string }
  /** Someone's phoning you (config/calls.ts); the call is in `state.calls.active` until it ends. */
  | { type: 'call'; id: string }
  /** Something of the story has started in the streets (config/scenes.ts BEATS). */
  | { type: 'scene'; city: string; key: string }
  /** The last chapter is done: choose your way out (config/endings.ts CROSSROADS). */
  | { type: 'crossroads' }
  | { type: 'gameover'; reason: Text };

/** Player actions return an error message (already translated — it is shown at once), or undefined on success. */
export type ActionResult = string | undefined;

const randomSeed = () => (Math.random() * 0x7fffffff) | 0;

export class Game {
  state: GameState;
  rng: Rng;
  speedIndex = 1;
  /** Freezes the simulation without changing the speed setting (e.g. while a modal is open). */
  held = false;
  private lastSpeedIndex = 1;
  private acc = 0;
  private listeners = new Set<(e: GameEvent) => void>();

  constructor(state?: GameState | null) {
    this.state = state ?? createNewState(randomSeed());
    this.rng = new Rng(this.state.rngState);
    ensureNews(this);
    ensurePlot(this);
    ensureHome(this);
    ensureFamily(this);
    ensureThoughts(this);
    ensureCalls(this);
    ensureRelations(this);
    ensureFavors(this);
    ensureScenes(this);
    if (!this.state.dayMark) markDay(this);
    tickMail(this, false);
  }

  // ---------------------------------------------------------------- lifecycle

  load(state: GameState) {
    this.state = state;
    this.rng = new Rng(state.rngState);
    this.acc = 0;
    ensureNews(this);
    ensurePlot(this);
    ensureHome(this);
    ensureFamily(this);
    ensureThoughts(this);
    ensureCalls(this);
    ensureRelations(this);
    ensureFavors(this);
    ensureScenes(this);
    if (!this.state.dayMark) markDay(this);
    tickMail(this, false);
    this.emit({ type: 'reset' });
  }

  newGame() {
    this.load(createNewState(randomSeed()));
  }

  save(): boolean {
    this.state.rngState = this.rng.state;
    const ok = saveGame(this.state);
    if (ok) this.emit({ type: 'saved' });
    return ok;
  }

  on(fn: (e: GameEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(e: GameEvent) {
    for (const fn of this.listeners) fn(e);
  }

  changed() {
    this.emit({ type: 'changed' });
  }

  // --------------------------------------------------------------------- time

  get minute() {
    return this.state.minute;
  }
  /** Fractional minute for smooth animation between simulation steps. */
  get minuteFloat() {
    return this.state.minute + this.acc;
  }
  get day() {
    return dayOf(this.state.minute);
  }
  get hour() {
    return Math.floor((this.state.minute % 1440) / 60);
  }
  get weekday() {
    return WEEKDAYS[(this.day - 1) % 7];
  }
  get speed() {
    return BALANCE.speeds[this.speedIndex];
  }

  setSpeed(i: number) {
    this.speedIndex = clamp(i, 0, BALANCE.speeds.length - 1);
    if (this.speedIndex > 0) this.lastSpeedIndex = this.speedIndex;
    this.changed();
  }

  togglePause() {
    this.setSpeed(this.speedIndex === 0 ? this.lastSpeedIndex : 0);
  }

  update(dtSec: number) {
    if (this.state.gameOver || this.held || this.speed === 0) return;
    this.acc += dtSec * BALANCE.minutesPerSecond * this.speed;
    let steps = Math.floor(this.acc);
    if (steps <= 0) return;
    this.acc -= steps;
    steps = Math.min(steps, 240);
    for (let i = 0; i < steps && !this.state.gameOver && !this.held; i++) this.step();
    this.state.rngState = this.rng.state;
    this.emit({ type: 'tick' });
  }

  /** Advance the simulation by one game minute. */
  private step() {
    const s = this.state;
    s.minute++;
    const mod = s.minute % 1440;
    tickBookings(this);
    tickInquiries(this);
    tickHome(this);
    this.tickEnergy();
    if (mod % 60 === 0) this.hourly();
    if (mod === 0) this.midnight();
    if (mod === 6 * 60) this.morning();
    if (mod === 9 * 60) rollDailyEvent(this);
    if (mod === 21 * 60) raidCheck(this);
    // Last, so they can react to anything that happened this minute.
    tickRelations(this);
    tickThoughts(this);
    tickCalls(this);
    tickScenes(this);
  }

  private tickEnergy() {
    const s = this.state;
    const busy = new Set<number>();
    for (const b of s.bookings) if (b.status === 'active') busy.add(b.companionId);
    const cost = BALANCE.energyCostPerHour / 60;
    const regen = BALANCE.energyRegenPerHour / 60;
    for (const c of s.companions) {
      if (busy.has(c.id)) c.energy = Math.max(0, c.energy - cost);
      else c.energy = Math.min(100, c.energy + regen * (c.unavailableReason === 'dayoff' ? 2 : 1));
      if (c.unavailableReason && c.unavailableUntil <= s.minute) {
        if (c.unavailableReason !== 'dayoff') this.log('info', msg('{name} is back at work.', { name: c.name }), c.cityId);
        c.unavailableReason = '';
      }
    }
  }

  private hourly() {
    const s = this.state;
    s.modifiers = s.modifiers.filter((m) => m.until > s.minute);
    tickNews(this);
    checkGoals(this);
    tickPlot(this);
    tickMail(this);
    tickOrders(this);
    tickFavors(this);
    tickFamily(this);
    hourlyHome(this);
  }

  /** Daily costs are paid at midnight for the day ahead. */
  private midnight() {
    const s = this.state;
    const rent = s.venues.reduce((a, v) => a + this.venueRent(v), 0);
    if (rent) this.book('Rent', -rent, msg('Rent · {n, plural, one {# property} other {# properties}}', { n: s.venues.length }));
    const wages = s.staff.reduce((a, st) => a + st.wage, 0);
    if (wages) this.book('Wages', -wages, msg('Payroll · {n} staff', { n: s.staff.length }));
    let ads = 0;
    const adNames = new Set<string>();
    for (const id of CITY_ORDER) {
      const cs = s.cities[id];
      if (!cs.unlocked) continue;
      if (!cs.layLow) {
        for (const p of AD_PLATFORMS) {
          if (!cs.ads[p.id] || cs.rep < p.minRep) continue;
          ads += this.adCost(id, p.id);
          adNames.add(p.name);
          this.addHeat(id, p.heatPerDay);
        }
      }
      this.addHeat(id, -(cs.layLow ? BALANCE.layLowHeatDecayPerDay : BALANCE.heatDecayPerDay));
    }
    if (ads) this.book('Advertising', -ads, msg('Advertising · {platforms}', { platforms: [...adNames].join(', ') }));
    if (s.lawyer) this.book('Legal', -BALANCE.lawyerPerDay, msg('Whitfield & Associates LLP · retainer'));
    this.ledgerToday();

    if (s.cash < 0) {
      s.negativeDays++;
      if (s.negativeDays >= BALANCE.bankruptcyDays) {
        this.endGame(msg('Bankrupt. You were in the red for {n} days and the creditors took everything.', { n: BALANCE.bankruptcyDays }));
        return;
      }
      const left = BALANCE.bankruptcyDays - s.negativeDays;
      this.log('bad', msg('You’re in the red ({cash}). {n, plural, one {# day} other {# days}} before bankruptcy.', { cash: fmtMoney(s.cash), n: left }), null, true);
      systemMail(
        this,
        'bank',
        msg('Alert: your account is overdrawn'),
        msg('Your Business Advantage Checking account ending in 4821 has a balance of {cash}.\n\nPlease bring it back into the black. If it is still overdrawn at midnight {n, plural, one {# more time} other {# more times}}, the account will be closed and passed to collections.\n\nLiberty Crest Bank', { cash: fmtMoney(s.cash), n: left }),
        'updates',
        ['Bank'],
      );
    } else {
      s.negativeDays = 0;
    }
    this.changed();
  }

  private morning() {
    const s = this.state;
    // The closing report reads per-shift counters, so build it before the morning routine resets them.
    const report = buildReport(this);
    morningPeople(this);
    for (const v of s.venues) {
      for (const st of this.staffAt(v.id)) {
        if (st.role === 'cleaner') v.condition = Math.min(100, v.condition + 12 + st.skill / 8);
      }
    }
    for (const id of CITY_ORDER) {
      const cs = s.cities[id];
      if (cs.unlocked && this.day - cs.poolRefreshedDay >= BALANCE.poolRefreshDays) {
        refreshPools(this, id);
        const names = cs.candidates.map((c) => `• ${c.name}${c.celeb ? ' ★' : ''} · ${pct(c.cut)}`).join('\n');
        systemMail(
          this,
          'hirewire',
          msg('{n} new people you may want to hire in {city}', { n: cs.candidates.length, city: msg(CITIES[id].name) }),
          msg('New profiles near you (name · expected commission):\n\n{names}\n\nOpen Hirewire to see their full profiles.', { names }),
          'updates',
          ['Hirewire'],
        );
      }
    }
    const n = s.night;
    if (n.served || n.noShows || n.busts || n.incidents) {
      const detail = msg('{served, plural, one {# client} other {# clients}} served, {income} house income, {noShows, plural, one {# no-show} other {# no-shows}}, {incidents, plural, one {# incident} other {# incidents}}, {busts, plural, one {# bust} other {# busts}}{rides, plural, =0 {} one {, # ride} other {, # rides}}.', {
        served: n.served,
        income: fmtMoney(n.income),
        noShows: n.noShows,
        incidents: n.incidents,
        busts: n.busts,
        rides: n.rides ?? 0,
      });
      this.log(n.busts || n.incidents ? 'warn' : 'good', msg('🌅 Night report: {detail}', { detail }), null);
    }
    s.night = { served: 0, income: 0, noShows: 0, busts: 0, incidents: 0, missed: 0, rides: 0 };
    markDay(this);
    this.save();
    this.emit({ type: 'dayEnd', report });
    this.changed();
  }

  private endGame(reason: Text) {
    this.state.gameOver = true;
    this.log('bad', reason);
    this.emit({ type: 'gameover', reason });
    this.changed();
  }

  // ------------------------------------------------------------------ queries

  city(id: string) {
    return this.state.cities[id];
  }
  venue(id: number): Venue | undefined {
    return this.state.venues.find((v) => v.id === id);
  }
  companion(id: number): Companion | undefined {
    return this.state.companions.find((c) => c.id === id);
  }
  venueAt(cityId: string, lot: number): Venue | undefined {
    return this.state.venues.find((v) => v.cityId === cityId && v.lot === lot);
  }
  venuesIn(cityId: string) {
    return this.state.venues.filter((v) => v.cityId === cityId);
  }
  companionsIn(cityId: string) {
    return this.state.companions.filter((c) => c.cityId === cityId);
  }
  companionsAt(venueId: number) {
    return this.state.companions.filter((c) => c.venueId === venueId);
  }
  staffIn(cityId: string) {
    return this.state.staff.filter((x) => x.cityId === cityId);
  }
  staffAt(venueId: number) {
    return this.state.staff.filter((x) => x.venueId === venueId);
  }
  bestStaff(cityId: string, role: StaffRole): Staff | undefined {
    let best: Staff | undefined;
    for (const st of this.state.staff) {
      if (st.cityId === cityId && st.role === role && (!best || st.skill > best.skill)) best = st;
    }
    return best;
  }
  isOpen(v: Venue) {
    return v.closedUntil <= this.state.minute;
  }
  nextId() {
    return this.state.nextId++;
  }
  demandMult(cityId: string) {
    const boost = WEEKEND.has(this.weekday) ? CITIES[cityId].weekendBoost : 1;
    return boost * this.modMult(cityId, 'demand');
  }
  modMult(cityId: string, kind: ModifierKind) {
    const now = this.state.minute;
    let m = 1;
    for (const x of this.state.modifiers) {
      if (x.cityId === cityId && x.kind === kind && (x.from ?? 0) <= now && x.until > now) m *= x.mult;
    }
    return m;
  }
  venueSetupCost(cityId: string, typeId: string) {
    return Math.round((VENUE_TYPES[typeId].setupCost * CITIES[cityId].rentMult) / 50) * 50;
  }
  /** What signing a lease costs right now: the setup cost, halved by a fast-tracked lease (a favor). */
  leaseCost(cityId: string, typeId: string) {
    const base = this.venueSetupCost(cityId, typeId);
    return perkActive(this, 'permit', cityId) ? Math.round((base * FAVOR_RULES.permitDiscount) / 50) * 50 : base;
  }
  venueRent(v: Venue) {
    return Math.round(VENUE_TYPES[v.typeId].rentPerDay * CITIES[v.cityId].rentMult);
  }
  adCost(cityId: string, platformId: string) {
    return Math.round(PLATFORMS[platformId].costPerDay * CITIES[cityId].rentMult);
  }
  decorCost(v: Venue) {
    if (v.decor >= BALANCE.maxDecor) return 0;
    return Math.round((this.venueSetupCost(v.cityId, v.typeId) * BALANCE.decorCostFactors[v.decor]) / 50) * 50;
  }
  cleanCost(v: Venue) {
    return Math.round(BALANCE.cleanCostPerRoom * VENUE_TYPES[v.typeId].rooms * CITIES[v.cityId].rentMult);
  }
  busyRooms(v: Venue) {
    return this.state.bookings.filter((b) => b.venueId === v.id && b.status === 'active' && !b.place).length;
  }
  /** Total of tonight's midnight bill at current settings. */
  dailyCosts() {
    const s = this.state;
    let total = s.venues.reduce((a, v) => a + this.venueRent(v), 0) + s.staff.reduce((a, x) => a + x.wage, 0);
    for (const id of CITY_ORDER) {
      const cs = s.cities[id];
      if (!cs.unlocked || cs.layLow) continue;
      for (const p of AD_PLATFORMS) if (cs.ads[p.id] && cs.rep >= p.minRep) total += this.adCost(id, p.id);
    }
    if (s.lawyer) total += BALANCE.lawyerPerDay;
    return total;
  }

  // ----------------------------------------------------------------- mutators

  private ledgerToday() {
    const day = this.day;
    let last = this.state.ledger[this.state.ledger.length - 1];
    if (!last || last.day !== day) {
      last = { day, lines: {} };
      this.state.ledger.push(last);
      if (this.state.ledger.length > 14) this.state.ledger.shift();
    }
    return last;
  }

  /** Move money: updates cash, today's ledger line for `category`, and the bank's transaction list. */
  book(category: string, amount: number, memo: Text = category) {
    const s = this.state;
    s.cash += amount;
    const L = this.ledgerToday();
    L.lines[category] = (L.lines[category] ?? 0) + amount;
    const tx = { id: this.nextId(), minute: s.minute, category, memo, amount, balance: s.cash };
    const list = (s.transactions ??= []);
    list.push(tx);
    if (list.length > 300) list.splice(0, list.length - 300);
    this.emit({ type: 'tx', id: tx.id });
  }

  /** `scene`: the key of a street scene about it (sim/scenes.ts), for the toast to lead to. */
  log(kind: LogKind, text: Text, cityId: string | null = null, toast = false, scene?: string) {
    const log = this.state.log;
    log.push({ minute: this.state.minute, cityId, kind, text });
    if (log.length > 150) log.splice(0, log.length - 150);
    if (toast) this.emit({ type: 'toast', kind, text, scene });
  }

  addHeat(cityId: string, d: number) {
    const cs = this.state.cities[cityId];
    cs.heat = clamp(cs.heat + d, 0, 100);
  }
  addRep(cityId: string, d: number) {
    const cs = this.state.cities[cityId];
    cs.rep = clamp(cs.rep + d, 0, 100);
  }
  addMorale(c: Companion, d: number) {
    c.morale = clamp(c.morale + d, 0, 100);
  }
  /** Adds a temporary multiplier; `from` lets planned events start later than they are announced. */
  addModifier(cityId: string, kind: ModifierKind, mult: number, days: number, label: Text, from = this.state.minute) {
    this.state.modifiers.push({ id: this.nextId(), cityId, kind, mult, from, until: from + days * 1440, label });
  }
  /** Staff requests arrive by email (Vmail); replying resolves them. */
  addChoice(choice: Omit<PendingChoice, 'id'>) {
    const ch = { ...choice, id: this.nextId() };
    this.state.choices.push(ch);
    mailFromChoice(this, ch);
    this.changed();
  }

  removeCompanion(id: number, reason: Text) {
    const c = this.companion(id);
    if (!c) return;
    const n = cancelCompanionBookings(this, id, msg('Cancelled — {name} left.', { name: c.name }));
    if (n) this.addRep(c.cityId, -0.5 * n);
    this.state.companions = this.state.companions.filter((x) => x.id !== id);
    this.log('warn', reason, c.cityId, true);
    this.changed();
  }

  // ------------------------------------------------------------ player actions

  setCity(cityId: string) {
    this.state.currentCityId = cityId;
    this.changed();
  }

  unlockCity(cityId: string): ActionResult {
    const cs = this.state.cities[cityId];
    const def = CITIES[cityId];
    if (cs.unlocked) return t('Already operating there.');
    if (this.state.cash < def.unlockCost) return t('You need {cost} to expand into {city}.', { cost: fmtMoney(def.unlockCost), city: t(def.name) });
    this.book('Expansion', -def.unlockCost, msg('Expansion · {city} permits & contacts', { city: msg(def.name) }));
    cs.unlocked = true;
    refreshPools(this, cityId);
    this.log('good', msg('🗺️ Expanded into {city}! Lease a venue there to start.', { city: msg(def.name) }), cityId, true);
    this.changed();
    return undefined;
  }

  leaseVenue(cityId: string, lot: number, typeId: string): ActionResult {
    const vt = VENUE_TYPES[typeId];
    if (!this.state.cities[cityId].unlocked) return t('You don’t operate in that city yet.');
    if (this.venueAt(cityId, lot)) return t('That lot is taken.');
    const cost = this.leaseCost(cityId, typeId);
    if (this.state.cash < cost) return t('Not enough cash — {cost} needed.', { cost: fmtMoney(cost) });
    this.book('Venues', -cost, msg('Lease & setup · {type}, {city}', { type: msg(vt.name), city: msg(CITIES[cityId].name) }));
    const by = usePermit(this, cityId);
    const used = new Set(this.state.venues.map((v) => v.name));
    const name = vt.names.find((n) => !used.has(n)) ?? `${vt.name} ${lot + 1}`;
    this.state.venues.push({
      id: this.nextId(),
      cityId,
      lot,
      typeId,
      name,
      decor: 0,
      condition: 100,
      closedUntil: 0,
      openedDay: this.day,
    });
    this.log('good', msg('🔑 Leased {venue} ({type}) in {city}.', { venue: name, type: msg(vt.name), city: msg(CITIES[cityId].name) }), cityId, true);
    if (by) this.log('good', msg('🏛️ {name} fast-tracked the paperwork: the lease cost half.', { name: nameOf(by) }), cityId, true);
    this.changed();
    return undefined;
  }

  giveUpVenue(venueId: number): ActionResult {
    const v = this.venue(venueId);
    if (!v) return t('No such venue.');
    if (this.companionsAt(v.id).length || this.staffAt(v.id).length) return t('Move or let go everyone working there first.');
    if (this.state.bookings.some((b) => b.venueId === v.id && isLive(b))) return t('It still has bookings.');
    this.state.venues = this.state.venues.filter((x) => x.id !== v.id);
    this.log('info', msg('You gave up the lease on {venue}.', { venue: v.name }), v.cityId, true);
    this.changed();
    return undefined;
  }

  upgradeDecor(venueId: number): ActionResult {
    const v = this.venue(venueId);
    if (!v) return t('No such venue.');
    if (v.decor >= BALANCE.maxDecor) return t('Already fully decorated.');
    const cost = this.decorCost(v);
    if (this.state.cash < cost) return t('Not enough cash — {cost} needed.', { cost: fmtMoney(cost) });
    this.book('Venues', -cost, msg('Renovation · {venue}', { venue: v.name }));
    v.decor++;
    this.log('good', msg('✨ {venue} redecorated (level {level}).', { venue: v.name, level: v.decor }), v.cityId);
    this.changed();
    return undefined;
  }

  deepClean(venueId: number): ActionResult {
    const v = this.venue(venueId);
    if (!v) return t('No such venue.');
    const cost = this.cleanCost(v);
    if (this.state.cash < cost) return t('Not enough cash — {cost} needed.', { cost: fmtMoney(cost) });
    this.book('Venues', -cost, msg('Deep clean · {venue}', { venue: v.name }));
    v.condition = 100;
    endScenesAt(this, v, 'glass');
    this.changed();
    return undefined;
  }

  hireCompanion(cityId: string, candidateId: number, venueId: number): ActionResult {
    const cs = this.state.cities[cityId];
    const cand = cs.candidates.find((c) => c.id === candidateId);
    const v = this.venue(venueId);
    if (!cand) return t('That candidate is gone.');
    if (!v || v.cityId !== cityId) return t('Pick a venue in this city.');
    if (this.companionsAt(v.id).length >= VENUE_TYPES[v.typeId].companionSlots) return t('{venue} is full.', { venue: v.name });
    if (this.state.cash < cand.fee) return t('Not enough cash — {cost} needed.', { cost: fmtMoney(cand.fee) });
    this.book('Hiring', -cand.fee, msg('Signing fee · {name}', { name: cand.name }));
    cs.candidates = cs.candidates.filter((c) => c.id !== candidateId);
    this.state.companions.push({
      id: cand.id,
      name: cand.name,
      age: cand.age,
      cityId,
      venueId: v.id,
      charm: cand.charm,
      skill: cand.skill,
      discretion: cand.discretion,
      energy: 100,
      morale: 60,
      cut: cand.cut,
      unavailableUntil: 0,
      unavailableReason: '',
      bookingsShift: 0,
      bookingsTotal: 0,
      earned: 0,
      hiredDay: this.day,
      looks: cand.looks,
      celeb: cand.celeb,
    });
    this.log('good', msg('🤝 {name} joined {venue}.', { name: cand.name, venue: v.name }), cityId, true);
    if (cand.celeb) celebHired(this, this.state.companions[this.state.companions.length - 1], v);
    this.changed();
    return undefined;
  }

  /** Hire support staff. Drivers work for the whole city, so `venueId` is ignored for them. */
  hireStaff(cityId: string, candidateId: number, venueId: number): ActionResult {
    const cs = this.state.cities[cityId];
    const cand = cs.staffCandidates.find((c) => c.id === candidateId);
    if (!cand) return t('That candidate is gone.');
    const driver = cand.role === 'driver';
    const v = driver ? undefined : this.venue(venueId);
    if (driver) {
      if (driversIn(this, cityId).length >= DRIVING.maxPerCity) return t('The garage in {city} has room for {n} drivers.', { city: t(CITIES[cityId].name), n: DRIVING.maxPerCity });
    } else {
      if (!v || v.cityId !== cityId) return t('Pick a venue in this city.');
      if (this.staffAt(v.id).length >= VENUE_TYPES[v.typeId].staffSlots) return t('{venue} has no room for more staff.', { venue: v.name });
    }
    if (this.state.cash < cand.fee) return t('Not enough cash — {cost} needed.', { cost: fmtMoney(cand.fee) });
    this.book('Hiring', -cand.fee, msg('Signing fee · {name}', { name: cand.name }));
    cs.staffCandidates = cs.staffCandidates.filter((c) => c.id !== candidateId);
    this.state.staff.push({
      id: cand.id,
      name: cand.name,
      role: cand.role,
      skill: cand.skill,
      wage: cand.wage,
      cityId,
      venueId: v ? v.id : 0,
      hiredDay: this.day,
    });
    if (cand.role === 'receptionist') refreshHints(this, cityId);
    if (v) this.log('good', msg('🤝 Hired {name} as {role} at {venue}.', { name: cand.name, role: msg(STAFF_ROLES[cand.role].name), venue: v.name }), cityId, true);
    else this.log('good', msg('🤝 Hired {name} as a driver for all your venues in {city}.', { name: cand.name, city: msg(CITIES[cityId].name) }), cityId, true);
    this.changed();
    return undefined;
  }

  fireCompanion(id: number): ActionResult {
    const c = this.companion(id);
    if (!c) return t('No such companion.');
    this.removeCompanion(id, msg('{name} was let go.', { name: c.name }));
    for (const o of this.companionsAt(c.venueId)) this.addMorale(o, -3);
    return undefined;
  }

  fireStaff(id: number): ActionResult {
    const st = this.state.staff.find((x) => x.id === id);
    if (!st) return t('No such staff member.');
    // A leaving driver's rides go to other drivers, or by taxi.
    const handover = st.role === 'driver' ? reassignRides(this, st.id) : null;
    this.state.staff = this.state.staff.filter((x) => x.id !== id);
    if (st.role === 'receptionist' && !this.bestStaff(st.cityId, 'receptionist')) {
      this.state.cities[st.cityId].autoScreen = false;
    }
    this.log('info', msg('{name} was let go.', { name: st.name }), st.cityId);
    if (handover && (handover.moved || handover.taxis)) {
      this.log(
        handover.taxis ? 'warn' : 'info',
        msg('🚗 {moved, plural, =0 {} one {# ride went to another driver. } other {# rides went to other drivers. }}{taxis, plural, =0 {} one {# ride will be a taxi.} other {# rides will be taxis.}}', handover),
        st.cityId,
        true,
      );
    }
    this.changed();
    return undefined;
  }

  adjustCut(id: number, dir: 1 | -1): ActionResult {
    const c = this.companion(id);
    if (!c) return t('No such companion.');
    const next = Math.round(clamp(c.cut + dir * BALANCE.cutStep, BALANCE.minCut, BALANCE.maxCut) * 100) / 100;
    if (next === c.cut) return dir > 0 ? t('That’s the maximum cut.') : t('That’s the minimum cut.');
    c.cut = next;
    this.addMorale(c, dir > 0 ? 4 : -6);
    treatCompanion(this, c, dir > 0 ? 'raise' : 'lowerCut');
    this.changed();
    return undefined;
  }

  giveBonus(id: number): ActionResult {
    const c = this.companion(id);
    if (!c) return t('No such companion.');
    if (this.state.cash < BALANCE.bonusCost) return t('Not enough cash.');
    this.book('Bonuses', -BALANCE.bonusCost, msg('Bonus · {name}', { name: c.name }));
    c.earned += BALANCE.bonusCost;
    this.addMorale(c, BALANCE.bonusMorale);
    treatCompanion(this, c, 'bonus');
    this.log('good', msg('{name} appreciated the {amount} bonus.', { name: c.name, amount: fmtMoney(BALANCE.bonusCost) }), c.cityId);
    this.changed();
    return undefined;
  }

  giveDayOff(id: number): ActionResult {
    const c = this.companion(id);
    if (!c) return t('No such companion.');
    if (c.unavailableReason) return t('{name} is already off.', { name: c.name });
    const until = this.state.minute + 1440;
    // Counts the drive to a booking at another venue, too.
    if (companionClash(this, c, this.state.minute, until)) return t('{name} has bookings in the next 24 hours.', { name: c.name });
    c.unavailableUntil = until;
    c.unavailableReason = 'dayoff';
    this.addMorale(c, 6);
    this.changed();
    return undefined;
  }

  moveCompanion(id: number, venueId: number): ActionResult {
    const c = this.companion(id);
    const v = this.venue(venueId);
    if (!c || !v || v.cityId !== c.cityId) return t('Invalid move.');
    if (c.venueId === v.id) return undefined;
    if (this.state.bookings.some((b) => b.companionId === id && isLive(b))) return t('{name} has upcoming bookings.', { name: c.name });
    if (this.companionsAt(v.id).length >= VENUE_TYPES[v.typeId].companionSlots) return t('{venue} is full.', { venue: v.name });
    c.venueId = v.id;
    this.changed();
    return undefined;
  }

  toggleAd(cityId: string, platformId: string): ActionResult {
    const cs = this.state.cities[cityId];
    const p = PLATFORMS[platformId];
    if (!p?.purchasable) return t('Unknown platform.');
    if (!cs.ads[platformId]) {
      if (cs.rep < p.minRep) return t('{platform} needs {n} reputation in this city.', { platform: p.name, n: p.minRep });
      // Pay for the rest of today up front, so ads can't be toggled around midnight for free.
      const cost = Math.round((this.adCost(cityId, platformId) * (1440 - (this.state.minute % 1440))) / 1440);
      if (this.state.cash < cost) return t('Not enough cash.');
      this.book('Advertising', -cost, msg('Advertising · {platform} (rest of today)', { platform: p.name }));
      cs.ads[platformId] = true;
      this.log('info', msg('📣 Started advertising on {platform} in {city}.', { platform: p.name, city: msg(CITIES[cityId].name) }), cityId);
    } else {
      cs.ads[platformId] = false;
      this.log('info', msg('Stopped advertising on {platform} in {city}.', { platform: p.name, city: msg(CITIES[cityId].name) }), cityId);
    }
    this.changed();
    return undefined;
  }

  toggleLayLow(cityId: string): ActionResult {
    const cs = this.state.cities[cityId];
    cs.layLow = !cs.layLow;
    this.log(
      'info',
      cs.layLow
        ? msg('🤫 Laying low in {city}: no new inquiries, ads paused, heat cools faster.', { city: msg(CITIES[cityId].name) })
        : msg('Back in business in {city}.', { city: msg(CITIES[cityId].name) }),
      cityId,
      true,
    );
    this.changed();
    return undefined;
  }

  toggleAutoScreen(cityId: string): ActionResult {
    const cs = this.state.cities[cityId];
    if (!cs.autoScreen && !this.bestStaff(cityId, 'receptionist')) return t('Hire a receptionist in this city first.');
    cs.autoScreen = !cs.autoScreen;
    this.changed();
    return undefined;
  }

  toggleLawyer(): ActionResult {
    const s = this.state;
    if (!s.lawyer) {
      if (s.cash < BALANCE.lawyerPerDay) return t('Not enough cash.');
      this.book('Legal', -BALANCE.lawyerPerDay, msg('Whitfield & Associates LLP · first day'));
      s.lawyer = true;
      this.log('good', msg('⚖️ A lawyer is now on retainer.'), null, true);
    } else {
      s.lawyer = false;
      this.log('info', msg('You ended the lawyer’s retainer.'));
    }
    this.changed();
    return undefined;
  }

  refreshPool(cityId: string): ActionResult {
    if (this.state.cash < BALANCE.poolRefreshCost) return t('Not enough cash.');
    this.book('Hiring', -BALANCE.poolRefreshCost, msg('Hirewire · job post, {city}', { city: msg(CITIES[cityId].name) }));
    refreshPools(this, cityId);
    this.changed();
    return undefined;
  }

  verifyInquiry(id: number): ActionResult {
    const inq = this.state.inquiries.find((i) => i.id === id);
    if (!inq) return t('That inquiry is gone.');
    return startCheck(this, inq, 'verify');
  }

  requestDeposit(id: number): ActionResult {
    const inq = this.state.inquiries.find((i) => i.id === id);
    if (!inq) return t('That inquiry is gone.');
    return startCheck(this, inq, 'deposit');
  }

  declineInquiry(id: number): ActionResult {
    const inq = this.state.inquiries.find((i) => i.id === id);
    if (!inq) return t('That inquiry is gone.');
    removeInquiry(this, id);
    if (inq.story) orderAnswered(this, inq, 'decline');
    this.changed();
    return undefined;
  }

  acceptInquiry(inqId: number, companionId: number, auto = false): ActionResult {
    const s = this.state;
    const inq = s.inquiries.find((i) => i.id === inqId);
    if (!inq) return t('That inquiry is gone.');
    if (inq.pendingAction && !auto) return t('Wait for the check to finish.');
    const c = this.companion(companionId);
    if (!c || c.cityId !== inq.cityId) return t('Pick a companion in that city.');
    const end = inq.requestedStart + inq.durationH * 60;
    const planned = planInquiry(this, c, inq);
    if (!planned.ok) return t('{name}: {reason}.', { name: c.name, reason: planned.reason });
    const { venue: v, ride, driver } = planned.plan;
    s.bookings.push({
      id: this.nextId(),
      cityId: inq.cityId,
      venueId: v.id,
      companionId: c.id,
      platformId: inq.platformId,
      handle: inq.handle,
      trueType: inq.trueType,
      tier: inq.tier,
      regular: inq.regular,
      budget: inq.budget,
      deposit: inq.deposit === 'paid' ? Math.round(inq.budget * BALANCE.depositShare) : 0,
      start: inq.requestedStart,
      end,
      status: 'scheduled',
      exhausted: false,
      satisfaction: 0,
      note: '',
      screened: auto ? 'desk' : inq.verify,
      ...(ride ? { ride } : {}),
      ...(inq.place ? { place: inq.place } : {}),
    });
    removeInquiry(this, inq.id);
    const p = { client: clientRef(inq), name: c.name, venue: inq.place ?? v.name, time: fmtTime(inq.requestedStart), share: pct(c.cut) };
    this.log('info', auto ? msg('Receptionist booked {client} with {name} at {venue}, {time} ({share} to {name}).', p) : msg('Booked {client} with {name} at {venue}, {time} ({share} to {name}).', p), inq.cityId);
    if (ride && driver) {
      this.log('info', msg('🚗 {driver} will drive {name} to {venue} and back ({m} min each way).', { driver: driver.name, name: c.name, venue: v.name, m: ride.minutes }), inq.cityId);
    }
    if (inq.story) orderAnswered(this, inq, 'accept');
    this.changed();
    return undefined;
  }

  resolveChoice(choiceId: number, optionIndex: number) {
    applyChoice(this, choiceId, optionIndex);
    markChoiceMail(this, choiceId, optionIndex);
  }

  /** Answer a Vmail decision (story beats, staff requests). */
  replyMail(mailId: number, index: number): ActionResult {
    return replyToMail(this, mailId, index);
  }

  /** Answer your wife's question, or Ruby's, with one of the offered replies. */
  answerChat(who: ChatId, index: number): ActionResult {
    return answerHome(this, index, who);
  }

  /** Answer your wife. */
  answerWife(index: number): ActionResult {
    return this.answerChat('wife', index);
  }

  /** Start › Power › Walk away: the ending you can take any time. */
  walkAway(): boolean {
    return walkAway(this);
  }

  /** At the Crossroads: the way out you choose (it plays out at dusk tomorrow). */
  chooseExit(id: string): ActionResult {
    return chooseExit(this, id) ? undefined : t('That way out isn’t open to you.');
  }

  /** A phone call is over: the option you chose, −1 for saying nothing, −2 for declining or missing it. */
  endCall(id: string, choice: number) {
    endCall(this, id, choice);
  }

  /** Ask someone on your Relationships map for a favor (config/favors.ts). */
  askFavor(id: string): ActionResult {
    return askFavor(this, id);
  }

  /** Send money from the business account (bank app). */
  transfer(payeeId: string, amount: number, memo = ''): ActionResult {
    return bankTransfer(this, payeeId, amount, memo);
  }
}
