import { inPoly } from '../../plan/geom';
import type { CityPlan, Pt } from '../../plan/types';

/**
 * The streets are dressed in two rounds: first where you play, then on out to the edge of where the
 * camera goes. The second works round what's already there, so however far the camera is let out, the
 * middle of town stays as it was.
 */
export interface Round {
  /** Whether what's at this point belongs to this round. */
  has: (q: Pt) => boolean;
  /** Added to the seeds, so the outskirts aren't dealt the same hand again. */
  seed: number;
}

export const inTown = ({ zone }: CityPlan): Round => ({ has: q => inPoly(q, zone), seed: 0 });
export const outskirts = ({ zone, view }: CityPlan): Round => ({ has: q => inPoly(q, view) && !inPoly(q, zone), seed: 5000 });
