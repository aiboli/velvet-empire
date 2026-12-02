import type { ClientType } from '../sim/types';

/**
 * Rules for the client-screening mini-game: what each hidden client type looks like
 * and how they react to the player's checks.
 */
export const SCREENING = {
  /**
   * Chance a client writes from their own type's message pool. Otherwise they use the
   * shared neutral pool (genuine clients may also use the "awkward" pool).
   */
  messageMix: {
    real: { own: 0.7, awkward: 0.18 },
    troll: { own: 0.75, awkward: 0 },
    cop: { own: 0.65, awkward: 0 },
    danger: { own: 0.75, awkward: 0 },
  } as Record<ClientType, { own: number; awkward: number }>,

  /** Multiplies the platform's verified-badge rate per hidden type. */
  verifiedBadgeMult: { real: 1, troll: 0.25, cop: 0.6, danger: 0.9 } as Record<ClientType, number>,

  /** "Verify ID & references": withdraw / pass odds per type. The rest fail the check. */
  verify: {
    real: { withdraw: 0.12, pass: 0.8 },
    troll: { withdraw: 0.55, pass: 0 },
    cop: { withdraw: 0, pass: 0.2 },
    danger: { withdraw: 0, pass: 0.4 },
  } as Record<ClientType, { withdraw: number; pass: number }>,

  /** "Ask for a deposit": withdraw / pay odds per type. The rest refuse but stay. */
  deposit: {
    real: { withdraw: 0.15, pay: 0.8 },
    troll: { withdraw: 0.9, pay: 0.1 },
    cop: { withdraw: 0, pay: 0.25 },
    danger: { withdraw: 0, pay: 0.55 },
  } as Record<ClientType, { withdraw: number; pay: number }>,

  /** Receptionist read accuracy = base + skill × perSkill (skill 0-100). */
  hintAccuracyBase: 0.55,
  hintAccuracyPerSkill: 0.004,
  /** When the receptionist is wrong, which wrong answer they give (weights). */
  hintConfusion: { real: 4, troll: 3, cop: 2, danger: 1 } as Record<ClientType, number>,

  /** Each security guard's chance to spot a sting team = base + skill × perSkill. */
  spotBase: 0.12,
  spotPerSkill: 1 / 400,
  spotCap: 0.6,
  /** Each guard's chance to subdue an aggressive client = base + skill × perSkill. */
  handleBase: 0.35,
  handlePerSkill: 1 / 250,
};
