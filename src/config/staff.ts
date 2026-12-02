import type { StaffRole } from '../sim/types';

export interface StaffRoleDef {
  id: StaffRole;
  name: string;
  icon: string;
  desc: string;
  /** Daily wage = (baseWage + skill × wagePerSkill) × city rent multiplier. */
  baseWage: number;
  wagePerSkill: number;
}

export const STAFF_ROLES: Record<StaffRole, StaffRoleDef> = {
  receptionist: {
    id: 'receptionist',
    name: 'Receptionist',
    icon: '📱',
    desc: 'Reads every inquiry in the city and gives you a gut call. Unlocks auto-screening.',
    baseWage: 60,
    wagePerSkill: 1.0,
  },
  security: {
    id: 'security',
    name: 'Security',
    icon: '🛡️',
    desc: 'Removes aggressive clients, may spot sting teams, and makes companions feel safe.',
    baseWage: 80,
    wagePerSkill: 1.2,
  },
  cleaner: {
    id: 'cleaner',
    name: 'Cleaner',
    icon: '🧽',
    desc: 'Restores the venue’s condition every morning.',
    baseWage: 40,
    wagePerSkill: 0.6,
  },
  driver: {
    id: 'driver',
    name: 'Driver',
    icon: '🚗',
    desc: 'Works for every venue in the city. When a companion’s room is taken or their venue is closed, drives them to a free room elsewhere — and back.',
    baseWage: 70,
    wagePerSkill: 0.9,
  },
};

export const STAFF_ORDER: StaffRole[] = ['receptionist', 'security', 'cleaner', 'driver'];

/**
 * Drivers move companions between venues in the same city, so a booking can use a free room at
 * another venue when theirs is taken or closed (or a classier room for a wealthy client).
 */
export const DRIVING = {
  /** Drivers a city's garage holds. */
  maxPerCity: 3,
  /** One-way drive = base − skill × perSkill + perLot × lots apart, rounded to 5 minutes and clamped. */
  baseMinutes: 26,
  minutesPerSkill: 1 / 8,
  minutesPerLot: 2,
  minMinutes: 10,
  maxMinutes: 40,
  /** Fuel per ride (× the city's rent multiplier). A taxi costs taxiMult times as much. */
  fuelCost: 20,
  taxiMult: 3,
  /** Chance a ride runs late = lateBase − skill × latePerSkill (taxis: taxiLate), times police pressure during operations. */
  lateBase: 0.22,
  latePerSkill: 1 / 400,
  taxiLate: 0.15,
  lateMin: 0.02,
  lateMax: 0.4,
  /** Client satisfaction lost when the companion arrives late. */
  latePenalty: 12,
  /**
   * How much better (in satisfaction points) another venue must be before a driver takes a companion
   * there although their own room is free. Each missing class level costs a wealthy client 10.
   */
  ridePenalty: 6,
};
