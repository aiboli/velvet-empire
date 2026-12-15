import { BALANCE } from '../config/game';
import { CITIES } from '../config/cities';
import { STAFF_ORDER, STAFF_ROLES } from '../config/staff';
import { COMPANION_NAMES, STAFF_FIRST, STAFF_LAST } from '../config/text';
import { msg } from '../i18n';
import { clamp } from '../util/format';
import type { Rng } from './rng';
import { morningTrust } from './plot';
import type { Game } from './game';
import type { CityState, CompanionCandidate, Looks, StaffCandidate, StaffRole } from './types';

const stat = (x: number) => Math.round(clamp(x, 5, 99));

export function randomLooks(rng: Rng): Looks {
  return { skin: rng.int(0, 5), hair: rng.int(0, 5), outfit: rng.int(0, 7) };
}

export function genCompanionCandidate(
  rng: Rng,
  cityId: string,
  id: number,
  usedNames: Set<string>,
): CompanionCandidate {
  const bonus = CITIES[cityId].talentBonus;
  const charm = stat(rng.normal(50 + bonus, 16));
  const skill = stat(rng.normal(40 + bonus, 16));
  const discretion = stat(rng.normal(50, 18));
  const quality = (charm + skill) / 200;
  // Better talent asks for a bigger share of each booking and a bigger signing fee.
  const cut = clamp(Math.round((0.38 + quality * 0.3 + rng.range(-0.03, 0.03)) * 20) / 20, 0.35, 0.7);
  const fee = Math.round(((charm + skill + discretion) * 5 * (0.7 + quality)) / 10) * 10;
  let name = rng.pick(COMPANION_NAMES);
  for (let i = 0; i < 12 && usedNames.has(name); i++) name = rng.pick(COMPANION_NAMES);
  usedNames.add(name);
  return { id, name, age: rng.int(21, 42), charm, skill, discretion, cut, fee, looks: randomLooks(rng) };
}

export function genStaffCandidate(rng: Rng, cityId: string, role: StaffRole, id: number): StaffCandidate {
  const def = STAFF_ROLES[role];
  const skill = stat(rng.normal(50, 18));
  const wage = Math.round(((def.baseWage + skill * def.wagePerSkill) * CITIES[cityId].rentMult) / 5) * 5;
  const fee = Math.round((wage * 2) / 10) * 10;
  return { id, name: `${rng.pick(STAFF_FIRST)} ${rng.pick(STAFF_LAST)}`, role, skill, wage, fee };
}

/** 4 companion candidates + one candidate per staff role + one random extra. */
export function fillPools(rng: Rng, cs: CityState, nextId: () => number, usedNames: Set<string>) {
  cs.candidates = [];
  for (let i = 0; i < 4; i++) cs.candidates.push(genCompanionCandidate(rng, cs.id, nextId(), usedNames));
  cs.staffCandidates = STAFF_ORDER.map((role) => genStaffCandidate(rng, cs.id, role, nextId()));
  cs.staffCandidates.push(genStaffCandidate(rng, cs.id, rng.pick(STAFF_ORDER), nextId()));
}

export function refreshPools(game: Game, cityId: string) {
  const s = game.state;
  const cs = s.cities[cityId];
  // A celebrity from the news stays on the market until their deadline.
  const keep = cs.candidates.filter((c) => c.celeb && (c.until ?? 0) > s.minute);
  const used = new Set([...s.companions.map((c) => c.name), ...keep.map((c) => c.name)]);
  fillPools(game.rng, cs, () => game.nextId(), used);
  cs.candidates.unshift(...keep);
  cs.poolRefreshedDay = game.day;
}

/** Runs at 06:00: morale drifts toward a target based on pay, venue, safety and workload. */
export function morningPeople(game: Game) {
  const s = game.state;
  const rng = game.rng;
  for (const c of s.companions.slice()) {
    const v = game.venue(c.venueId);
    const safe = game.staffAt(c.venueId).some((x) => x.role === 'security');
    let target = 55 + (c.cut - 0.5) * 120 + (v ? v.decor * 4 : 0) + (safe ? 6 : -6);
    if (c.energy < 30) target -= 8;
    if (c.unavailableReason === '') {
      if (c.bookingsShift === 0) target -= 4; // no work = no income
      else if (c.bookingsShift > 4) target -= 8; // overworked
      else target += 3;
    }
    c.morale = clamp(c.morale + (target - c.morale) * 0.25 + rng.range(-3, 3), 0, 100);
    c.bookingsShift = 0;
    morningTrust(game, c);
    if (
      c.morale < BALANCE.quitMorale &&
      c.unavailableReason !== 'detained' &&
      rng.chance((BALANCE.quitMorale - c.morale) / 50)
    ) {
      game.removeCompanion(c.id, msg('{name} quit — morale was too low.', { name: c.name }));
    }
  }
}
