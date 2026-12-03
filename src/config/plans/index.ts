import type { CityPlanDef } from '../../plan/types';
import { GOLDCREST_PLAN } from './goldcrest';
import { LUMEN_PLAN } from './lumen';
import { PALMCOVE_PLAN } from './palmcove';
import { RUSTPORT_PLAN } from './rustport';

/** Each city's plan (see plan/types.ts): districts, streets, water, railway, lots and landmarks. */
export const PLAN_DEFS: Record<string, CityPlanDef> = {
  rustport: RUSTPORT_PLAN,
  lumen: LUMEN_PLAN,
  palmcove: PALMCOVE_PLAN,
  goldcrest: GOLDCREST_PLAN,
};
