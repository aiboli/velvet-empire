import type { Rng } from '../../sim/rng';
import type { V3 } from '../kit/geo';
import { beam, type NoirParts } from './parts';
import { scrapSize, type ScrapId } from './scrapArt';

/** Washing hung on a line: over the alleys (noir/overhead.ts) and up on the roofs. */

/** Each thing, how wide it is (m) and how often it turns up. */
const WASHING: readonly (readonly [ScrapId, number, number])[] = [
  ['shirt', 0.86, 3], ['work', 0.86, 2], ['jersey', 0.86, 1.5], ['vest', 0.58, 2], ['johns', 0.72, 1.6], ['trousers', 0.54, 2.4],
  ['dress', 0.8, 1.4], ['bedsheet', 1.55, 1.7], ['stripes', 1, 1.3], ['towel', 0.52, 2], ['socks', 0.48, 2],
];
export const ROPE = 0x6a5c45;

/** Pegs things out along a line `long` metres long, with a gap here and there. */
export function pegOut(p: NoirParts, rng: Rng, on: (t: number) => V3, long: number) {
  for (let t = rng.range(0.2, 0.5); t < long - 0.5; ) {
    const [id, w] = rng.weighted([...WASHING], x => x[2]), [pw, ph] = scrapSize(id);
    if (t + w > long - 0.15) {
      t += 0.3;
      continue;
    }
    if (rng.chance(0.85)) p.scrap.hang(id, on(t / long), on((t + w) / long), (w * ph) / pw, { swing: 0.11, cols: w > 1.2 ? 4 : 2, rows: 2, fold: 0.05 });
    t += w + rng.range(0.06, 0.3);
  }
}

/** Lines between posts near the front of a flat roof at `y`, from x0 to x1. */
export function roofWashing(p: NoirParts, rng: Rng, x0: number, x1: number, z: number, y: number) {
  const g = p.solid;
  for (let i = 0, n = rng.int(1, 2); i < n; i++) {
    const zz = z - i * 0.85;
    for (const x of [x0, x1]) {
      beam(g, [x, y, zz], [x, y + 1.95, zz], 0.06, 0x3a3e44);
      beam(g, [x, y + 1.9, zz - 0.25], [x, y + 1.9, zz + 0.25], 0.05, 0x3a3e44);
    }
    pegOut(p, rng, p.wires.sag([x0, y + 1.9, zz], [x1, y + 1.9, zz], 0.1, 0.025, ROPE), x1 - x0);
  }
}
