import { LOT_SIZE, landmarkLand } from '../../plan/build';
import { add, closestOnLine, dist, dot, lerp, mul, norm, rect, right, segInside, sub } from '../../plan/geom';
import type { Pt } from '../../plan/types';
import { Rng } from '../../sim/rng';
import type { V3 } from '../kit/geo';
import { BASE_Y } from '../layout';
import type { Surfaces } from '../planSurfaces';
import { billThere, facing, type Ground, type Wall } from './backstreets';
import { tags } from './light';
import { beam, para, type NoirParts } from './parts';
import type { Round } from './rounds';
import { scrapSize, scrapUV, type ScrapId } from './scrapArt';
import { SURF } from './surface';
import { ROPE, pegOut } from './washing';

/**
 * Everything above head height: on the fronts, trade signs on brackets, banners, bed sheets with
 * something to say, flags and rugs; from front to front over the street, cables, pennants, strings
 * of bulbs and the odd banner; and across the alleys, the washing, with the alley's name hung at
 * its mouth. Nobody hangs their shirts over the traffic: washing stays inside its own block. Signs and cloth keep to the bare wall between the windows, and nothing is strung over
 * the player's plots. Seeded, like the rest of the town.
 */

const IRON = 0x23282b, POLE = 0x4a3a2c, PORCELAIN = 0xb9b4a4;

const FRONT_BANNERS: readonly ScrapId[] = ['closing', 'torent', 'management', 'opening', 'cannery', 'hiring', 'local', 'purdy'];
const LINEN: readonly ScrapId[] = ['strike', 'welcome', 'hear', 'marry', 'heat'];
const FLAGS: readonly ScrapId[] = ['city', 'union', 'saint', 'ferry', 'signal', 'faded'];
const TRADES: readonly ScrapId[] = ['pawn', 'cobbler', 'tailor', 'dentist', 'locks', 'eyes', 'fish', 'mug', 'licence', 'clock'];
/** Over the side streets. */
const SIDE_BANNERS: readonly ScrapId[] = ['picnic', 'cleanstreets', 'dance', 'champions', 'clams', 'party'];
const ALLEYS: readonly ScrapId[] = ['cooper', 'tar', 'eel', 'rope', 'milk', 'noexit', 'widow', 'nine'];
const HOME: Partial<Record<ScrapId, readonly string[]>> = { local: ['docks', 'cannery'], cannery: ['cannery'], union: ['docks', 'cannery', 'mill'], ferry: ['ferry'], fish: ['docks', 'cannery', 'ferry'], pawn: ['docks', 'market'], purdy: ['oldtown', 'market'] };

/** Deals a set out evenly, never the same one twice in view of itself. */
class Deck {
  private readonly out: { id: ScrapId; q: Pt }[] = [];
  constructor(private readonly rng: Rng, private readonly ids: readonly ScrapId[], private readonly apart: number) {}
  deal(q: Pt, district: string): ScrapId | null {
    const free = this.ids.filter(id => !this.out.some(o => o.id === id && dist(o.q, q) < this.apart));
    if (!free.length) return null;
    const id = this.rng.weighted(free, b => (HOME[b] ? (HOME[b]!.includes(district) ? 3 : 0.4) : 1) / (1 + this.out.filter(o => o.id === b).length) ** 2);
    this.out.push({ id, q });
    return id;
  }
}

// ------------------------------------------------------------------------------- on the fronts

/** Local space of a front: x along it from its left corner, +z out of the wall. */
export function dressFronts(p: NoirParts, ground: Ground, round: Round) {
  const rng = new Rng(6140 + round.seed);
  const trades = new Deck(rng, TRADES, 34), banners = new Deck(rng, FRONT_BANNERS, 42), linen = new Deck(rng, LINEN, 60), flags = new Deck(rng, FLAGS, 24);
  const signs: Pt[] = [], big: Pt[] = [], poles: Pt[] = [];
  for (const house of ground.houses) {
    const f = house.front, wall = house.walls.front, w = f.w, bay = w / f.bays, n = f.floors.length;
    const roll = Array.from({ length: 6 }, () => rng.next()), side = rng.chance(0.5);
    if (!round.has(house.c) || !n) continue;
    const used: [number, number, number, number][] = f.taken.map(([a, b]) => [a, b, 0, 99]);
    const clear = (a: number, b: number, y0: number, y1: number) => a >= 0.02 && b <= w - 0.02 && !used.some(u => a < u[1] && b > u[0] && y0 < u[3] && y1 > u[2]) && !billThere(p, wall, a, b, y0, y1);
    const spot = (s: number): Pt => add(wall.at, mul(wall.u, s));
    const spaced = (list: Pt[], q: Pt, gap: number) => !list.some(o => dist(o, q) < gap);
    p.at(facing(wall.at, wall.n));
    const g = p.solid.surf(SURF.plain);

    // A sign on a bracket over the shop, beside the first floor windows.
    const edge = Math.min(0.34, (bay - f.pane) / 4 + 0.08), s = side ? edge : w - edge, y = f.floors[0] + 0.34;
    if (f.shop && roll[0] < 0.62 && clear(s - 0.06, s + 0.06, y, y + 1.2) && spaced(signs, spot(s), 8)) {
      const id = trades.deal(spot(s), house.district);
      if (id) {
        const size = 0.98, out = 0.22;
        p.scrap.light(tags.underLamp(roll[1], 0.12));
        p.scrap.board(id, [s, y, out], [0, 0, 1], size, true);
        p.scrap.light(tags.none);
        g.box(s - 0.025, y + size, 0, s + 0.025, y + size + 0.05, out + size + 0.06, IRON, true);
        beam(g, [s, y + size + 0.42, 0.02], [s, y + size + 0.04, out + size * 0.7], 0.03, IRON);
        g.box(s - 0.06, y + size - 0.14, 0, s + 0.06, y + size + 0.5, 0.03, IRON);
        used.push([s - 0.4, s + 0.4, y - 0.3, y + 1.6]);
        signs.push(spot(s));
      }
    }

    // A banner between two rows of windows, roped at its corners.
    const floor = n > 1 ? rng.int(0, n - 2) : -1, [lo, hi] = f.gap;
    if (floor >= 0 && roll[2] < 0.3 && spaced(big, house.c, 13)) {
      const room = hi - lo - 0.1, [pw, ph] = scrapSize('closing'), long = Math.min(w - 0.6, (room * pw) / ph), tall = (long * ph) / pw, x = (w - long) / 2, top = f.floors[floor] + (lo + hi) / 2 + tall / 2;
      if (long > 2.6 && clear(x, x + long, top - tall, top)) {
        const id = banners.deal(house.c, house.district);
        if (id) {
          p.scrap.hang(id, [x, top, 0.19], [x + long, top, 0.19], tall, { swing: 0.025, cols: 6, rows: 1, fold: 0.03 }, 0.035);
          for (const [a, b, yy] of [[x, x - 0.22, top], [x + long, x + long + 0.22, top], [x, x - 0.2, top - tall], [x + long, x + long + 0.2, top - tall]] as const) p.wires.line([[a, yy, 0.19], [b, yy + (yy === top ? 0.14 : -0.1), 0.02]], 0.025, ROPE);
          used.push([x - 0.2, x + long + 0.2, top - tall - 0.2, top + 0.2]);
          big.push(house.c);
        }
      }
    }

    // A bed sheet out of somebody's window.
    if (roll[3] < 0.16 && n > 1 && f.gap[0] > 2.7 && spaced(big, house.c, 13)) {
      const b = rng.int(0, f.bays - 1), x = (b + 0.5) * bay, k = rng.int(1, n - 1), top = f.floors[k] + 0.72, half = Math.min(0.78, bay * 0.62);
      if (clear(x - half, x + half, top - half * 1.4, top)) {
        const id = linen.deal(house.c, house.district);
        if (id) {
          p.scrap.hang(id, [x - half, top, 0.17], [x + half, top, 0.17], half * 1.375, { swing: 0.05, cols: 4, rows: 3, fold: 0.05 });
          used.push([x - half - 0.1, x + half + 0.1, top - half * 1.5, top + 0.1]);
          big.push(house.c);
        }
      }
    }

    // A flag on a slanted pole, hanging because there's hardly a wind.
    if (roll[4] < (f.gap[0] < 2.7 ? 0.6 : 0.2) && f.bays > 1 && spaced(poles, house.c, 11)) {
      const x = Math.round(f.bays / 2) * bay, y0 = f.floors[Math.min(1, n - 1)] + (n > 1 ? 0.5 : 1.2);
      if (clear(x - 0.12, x + 0.12, y0 - 0.4, y0 + 1.6)) {
        const id = flags.deal(house.c, house.district);
        if (id) {
          const tip: V3 = [x, y0 + 1.25, 2.1], foot: V3 = [x, y0, 0.05], on = (t: number): V3 => [x, foot[1] + (tip[1] - foot[1]) * t, foot[2] + (tip[2] - foot[2]) * t];
          beam(g, foot, tip, 0.045, 0x8a7a58);
          g.box(x - 0.05, tip[1] - 0.03, tip[2] - 0.03, x + 0.05, tip[1] + 0.07, tip[2] + 0.07, 0xb28c3c, true);
          para(g, [x - 0.09, y0 - 0.12, 0], [0.18, 0, 0], [0, 0.26, 0], [0, 0, 0.1], IRON);
          p.scrap.hang(id, on(0.34), on(0.98), 0.98, { swing: 0.13, cols: 5, rows: 3, fold: 0.1, both: true });
          used.push([x - 0.2, x + 0.2, y0 - 0.4, y0 + 1.6]);
          poles.push(house.c);
        }
      }
    }

    // Airing over the rail of the fire escape.
    for (const [a, b] of f.taken) {
      if (b - a < 2 || rng.chance(0.35)) continue;
      for (const floor of f.floors) {
        if (!rng.chance(0.5)) continue;
        const id = rng.pick<ScrapId>(['rug', 'rug', 'stripes', 'towel', 'bedsheet']), wide = id === 'bedsheet' ? 1.2 : id === 'towel' ? 0.5 : 0.8, x = rng.range(a + wide / 2 + 0.2, b - wide / 2 - 0.2), [pw, ph] = scrapSize(id);
        p.scrap.hang(id, [x - wide / 2, floor + 0.975, 1.075], [x + wide / 2, floor + 0.975, 1.075], Math.min(1.05, (wide * ph) / pw), { swing: 0.03, cols: 2, rows: 2, fold: 0.03 });
      }
    }

    // Cables tacked along under the cornice and down one corner.
    if (roll[5] < 0.55 && w > 3) {
      const top = f.h - 0.95, out = 0.2, x = side ? w - 0.28 : 0.28, far = side ? 0.2 : w - 0.2;
      for (const k of [0, 1]) {
        const pts: V3[] = [];
        for (let i = 0; i <= 8; i++) pts.push([far + ((x - far) * i) / 8, top - k * 0.1 - Math.abs(Math.sin(i * 1.57)) * 0.07, out]);
        for (let yy = top - 0.8; yy > (k ? f.floors[0] + 0.4 : 2.2); yy -= 1.4) pts.push([x + Math.sin(yy * 2.1 + k) * 0.035 + k * 0.06, yy, 0.16]);
        p.wires.line(pts, 0.028);
      }
      g.box(x - 0.13, 2.0, 0.02, x + 0.13, 2.4, 0.16, 0x4b5353, true);
    }
    p.at(null);
  }
}

// ------------------------------------------------------------------------------- over the street

/** Where the strings of lights went up for the feast, and stayed up: middle and radius. */
const FEASTS: readonly (readonly [number, number, number])[] = [[-64, -8, 24], [100, 46, 24]];

interface Span { a: Pt; b: Pt; mid: Pt; y: number; long: number }

/** A bracket with insulators, and the end of a cable on it. */
function bracket(p: NoirParts, q: Pt, n: Pt, y: number): V3 {
  const g = p.solid.surf(SURF.plain);
  p.at(facing(q, n));
  g.box(-0.03, y - 0.03, 0, 0.03, y + 0.03, 0.34, IRON, true);
  g.box(-0.2, y - 0.02, 0.28, 0.2, y + 0.02, 0.33, IRON, true);
  for (const x of [-0.16, 0.16]) g.box(x - 0.03, y + 0.02, 0.275, x + 0.03, y + 0.13, 0.335, PORCELAIN);
  p.at(null);
  const e = add(q, mul(n, 0.3));
  return [e.x, BASE_Y + y + 0.06, e.y];
}

const BULBS = [0xffc070, 0xff5a38, 0xffb040, 0x58c48c, 0x62a4e4];

/** Bulbs on a wire already hung, a few of them dead, and the light they throw. */
function bulbs(p: NoirParts, rng: Rng, on: (t: number) => V3, long: number, coloured: boolean) {
  const seed = rng.next(), tag = tags.neon(seed, 18.1 + seed * 0.4, 2), n = Math.round(long / 0.72);
  for (let i = 1; i < n; i++) {
    const [x, y, z] = on(i / n), c = coloured ? BULBS[i % 5] : BULBS[0], dead = rng.chance(0.09);
    p.solid.surf(SURF.plain).box(x - 0.03, y - 0.07, z - 0.03, x + 0.03, y + 0.02, z + 0.03, 0x17191b);
    p.glow.light(dead ? tags.none : tag).prism(x, z, y - 0.2, y - 0.1, 0.095, 6, c, 0, Math.PI * 2, false);
    p.glow.cone(x, z, y - 0.1, 0.08, 0.095, 6, c);
  }
  for (let d = 3; d < long - 2; d += 5) {
    const [x, , z] = on(d / long);
    p.emit(x, 3, z, { color: coloured ? 0xffa860 : 0xffb868, tag, pool: 5.4, power: 0.3, halo: 0.6 });
  }
}

function pennants(p: NoirParts, rng: Rng, on: (t: number) => V3, long: number) {
  const n = Math.round(long / 0.46), colors = rng.pick([[0x8f3a2d, 0xc9bc9a, 0x2c5a58], [0xb88a35, 0x2b4258, 0xc9bc9a], [0x7d7a6d, 0x8f5a48, 0x6a7a74]]);
  for (let i = 0; i < n; i++) {
    if (rng.chance(0.08)) continue;
    const a = on((i + 0.12) / n), b = on((i + 0.88) / n), m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.42, (a[2] + b[2]) / 2], e = 0.03;
    const u = norm({ x: b[0] - a[0], y: b[2] - a[2] });
    p.scrap.quad([m[0] - u.x * e, m[1], m[2] - u.y * e], [m[0] + u.x * e, m[1], m[2] + u.y * e], b, a, scrapUV('white'), colors[i % 3], [0.07, 0], [-u.y, 0, u.x]);
  }
}

/** The night market's roof: bulbs back and forth between four poles, its name over the way in. */
function marketLights(p: NoirParts, ground: Ground, rng: Rng) {
  const court = ground.plan.courts.find(c => c.kind === 'market');
  if (!court) return;
  const u = { x: court.front.y, y: -court.front.x }, X = 6.75, Z = 2.95, H = 5.3;
  const at = (x: number, y: number, z: number): V3 => [court.c.x + u.x * x + court.front.x * z, BASE_Y + y, court.c.y + u.y * x + court.front.y * z];
  p.at(facing(court.c, court.front));
  const g = p.solid;
  for (const x of [-X, X]) for (const z of [-Z, Z]) {
    g.surf(SURF.wood).prism(x, z, 0, H + 0.12, 0.085, 7, POLE);
    g.surf(SURF.plain).prism(x, z, 0, 0.3, 0.2, 7, 0x55585a);
  }
  p.at(null);
  const hang = (a: V3, b: V3, sag: number) => bulbs(p, rng, p.wires.sag(a, b, sag, 0.035), Math.hypot(a[0] - b[0], a[2] - b[2]), true);
  for (const z of [-Z, Z]) hang(at(-X, H, z), at(X, H, z), 0.5);
  for (const x of [-X, X]) hang(at(x, H, -Z), at(x, H, Z), 0.25);
  // Back and forth across the middle, from one long string to the other.
  const n = 6, rope = (i: number, z: number): V3 => {
    const t = i / n;
    return at(-X + 2 * X * t, H - 2 * t * (1 - t), z);
  };
  for (let i = 1; i < n; i++) hang(rope(i - 0.5, i % 2 ? -Z : Z), rope(i + 0.5, i % 2 ? Z : -Z), 0.35);
  const w = 4.4, h = (w * 112) / 512, l = at(-w / 2, H - 0.62, Z), r = at(w / 2, H - 0.62, Z);
  p.scrap.hang('market', l, r, h, { swing: 0.06, cols: 6, rows: 2, fold: 0.05, both: true, tag: tags.underLamp(0.3, 0.5) }, 0.05);
  for (const [q, x] of [[l, -w / 2], [r, w / 2]] as const) p.wires.line([q, at(x * 1.02, H - 0.42, Z)], 0.03, ROPE);
  for (const [q, x] of [[l, -X], [r, X]] as const) p.wires.line([[q[0], q[1] - h, q[2]], at(x, H - 1.7, Z)], 0.025, ROPE);
}

export function stringStreets(p: NoirParts, ground: Ground, round: Round) {
  const { plan, hung } = ground, rng = new Rng(6141 + round.seed), spans: Span[] = [], first = p.emitters.length;
  const lots = plan.lots.map(l => rect(l.c, right(l.f), LOT_SIZE + 3, LOT_SIZE + 3));
  const clear = (a: Pt, b: Pt, mid: Pt) => !(lots.some(l => segInside(a, b, l).length) || (plan.rail && closestOnLine(mid, plan.rail.line).d < 9) || plan.landmarks.some(l => dist(l.at, mid) < 8));
  if (!round.seed) marketLights(p, ground, rng);

  for (const house of ground.houses) {
    const wall = house.walls.front;
    if (!round.has(house.c) || house.h < 6.4) continue;
    for (let k = 1; k <= Math.max(1, house.front.bays - 1); k++) {
      const s = (k * wall.w) / Math.max(2, house.front.bays);
      if (house.front.taken.some(([a, b]) => s > a - 0.3 && s < b + 0.3)) continue;
      const a = add(wall.at, mul(wall.u, s)), hit = ground.opposite(a, wall.n, 27, 0.6);
      // (The second round strings the streets between the two.)
      if (!hit || hit.gap < 6 || hit.house.h < 6.4 || (hit.house.outer && !round.seed)) continue;
      const b = add(a, mul(wall.n, hit.gap)), mid = lerp(a, b, 0.5);
      const there = hit.side === 'front' ? hit.house.front.taken : hit.side === 'back' ? hit.house.back.taken : [];
      if (there.some(([x, y]) => hit.s > x - 0.3 && hit.s < y + 0.3)) continue;
      if (!clear(a, b, mid)) continue;
      spans.push({ a, b, mid, y: Math.min(house.h, hit.house.h) - 0.75, long: hit.gap });
    }
  }
  // Nothing is strung over the big buildings' own ground.
  const land = landmarkLand(ground.plan), over = (a: Pt, b: Pt) => land.some(q => segInside(a, b, q).length);
  // Round the feasts first, the nearest to the middle of them leading.
  const festive = (q: Pt) => FEASTS.some(([x, y, r]) => dist(q, { x, y }) < r);
  const order = spans.map(s => ({ s, k: rng.next() + (festive(s.mid) ? -2 : 0) })).sort((x, y) => x.k - y.k).map(x => x.s);
  const overhead: ScrapId[] = round.seed ? [] : ['feast', 'rustport', 'regatta'];
  const near = (q: Pt, kind: string | null, d: number) => hung.some(h => (!kind || h.kind === kind) && dist(h.q, q) < d);
  /** Cloth on a wire already hung, held out flat by cords from its lower corners. */
  const banner = (id: ScrapId, A: V3, B: V3, on: (t: number) => V3, long: number, sag: number) => {
    const w = Math.min(5.4, long - 4), h = (w * scrapSize(id)[1]) / scrapSize(id)[0], t = w / 2 / long;
    const l = on(0.5 - t), r = on(0.5 + t), drop = 0.16;
    p.scrap.hang(id, [l[0], l[1] - drop, l[2]], [r[0], r[1] - drop, r[2]], h, { swing: 0.12, cols: 7, rows: 2, fold: 0.07, both: true }, sag * 0.3);
    for (const q of [l, r]) p.wires.line([q, [q[0], q[1] - drop, q[2]]], 0.03, ROPE);
    for (const [q, e] of [[l, A], [r, B]] as const) p.wires.line([[q[0], q[1] - drop - h, q[2]], [(q[0] + e[0]) / 2, q[1] - h * 0.55, (q[2] + e[2]) / 2], e], 0.025, ROPE);
  };
  for (const { a, b, mid, y, long } of order) {
    const party = festive(mid), roll = rng.next();
    if (near(mid, null, party ? 3.4 : 6.5) || (!party && roll < 0.12) || over(a, b)) continue;
    const n = norm(sub(b, a)), high = Math.min(y, rng.range(7, 7.9));
    const A = bracket(p, a, n, high), B = bracket(p, b, mul(n, -1), high + rng.range(-0.3, 0.2));
    let kind = party ? (roll < 0.72 ? 'lights' : roll < 0.88 ? 'pennants' : 'cable') : roll < 0.5 ? 'lights' : roll < 0.66 ? 'pennants' : 'cable';
    if (overhead.length && long > 8 && long < 22 && !near(mid, 'banner', 30) && (party || roll > 0.8)) kind = 'banner';
    hung.push({ q: mid, kind });
    const sag = long * (kind === 'cable' ? 0.045 : 0.07), on = p.wires.sag(A, B, sag, 0.04);
    if (kind === 'lights') bulbs(p, rng, on, long, party ? rng.chance(0.45) : rng.chance(0.2));
    else if (kind === 'pennants') pennants(p, rng, on, long);
    else if (kind === 'banner') banner(overhead.splice(party ? 0 : rng.int(0, overhead.length - 1), 1)[0], A, B, on, long, sag);
    else {
      // Two or three cables side by side, and what ends up on them.
      const across = right(n);
      for (let i = 1, m = rng.int(2, 3); i < m; i++) {
        const o = i * 0.16;
        p.wires.sag([A[0] + across.x * o, A[1], A[2] + across.y * o], [B[0] + across.x * o, B[1] - 0.05, B[2] + across.y * o], sag * rng.range(0.9, 1.5), 0.035);
      }
      if (roll > 0.86) boots(p, on(rng.range(0.35, 0.65)), across);
      else if (roll > 0.7) for (let i = 0, c = rng.range(0.15, 0.7); i < rng.int(2, 5); i++, c += rng.range(0.025, 0.05)) gull(p, on(c), across, rng);
    }
  }
  // The side streets, corner to corner: bulbs, pennants and banners, from dice of their own.
  const own = new Rng(6143 + round.seed), sides: Span[] = [];
  /** The one that's up in the fewest places, and not in this part of town. */
  const spare = (q: Pt) => {
    const up = (id: ScrapId) => hung.filter(h => h.banner === id), free = SIDE_BANNERS.filter(id => up(id).every(h => dist(h.q, q) > 80));
    return free.sort((x, y) => up(x).length - up(y).length)[0] ?? null;
  };
  for (const house of ground.houses) {
    if (!round.has(house.c) || house.h < 6.4) continue;
    for (const side of ['left', 'right', 'back'] as const) {
      const wall = house.walls[side];
      for (const s of [0.3, wall.w / 2, wall.w - 0.3]) {
        const a = add(wall.at, mul(wall.u, s)), hit = ground.opposite(a, wall.n, 27, 0.6);
        if (!hit || hit.side === 'front' || hit.house.block === house.block || hit.gap < 6 || hit.house.h < 6.4 || (hit.house.outer && !round.seed)) continue;
        const b = add(a, mul(wall.n, hit.gap)), mid = lerp(a, b, 0.5);
        if (clear(a, b, mid) && !over(a, b)) sides.push({ a, b, mid, y: Math.min(house.h, hit.house.h) - 0.75, long: hit.gap });
      }
    }
  }
  for (const { a, b, mid, y, long } of sides.map(s => ({ s, k: own.next() })).sort((x, y) => x.k - y.k).map(x => x.s)) {
    if (near(mid, null, 7.5)) continue;
    const n = norm(sub(b, a)), high = Math.min(y, own.range(7, 7.9)), roll = own.next();
    const id = long > 8 && long < 22 && !near(mid, 'banner', 34) ? spare(mid) : null;
    const A = bracket(p, a, n, high), B = bracket(p, b, mul(n, -1), high + own.range(-0.3, 0.2)), sag = long * 0.07, on = p.wires.sag(A, B, sag, 0.04);
    hung.push(id ? { q: mid, kind: 'banner', banner: id } : { q: mid, kind: roll < 0.6 ? 'lights' : 'pennants' });
    if (id) banner(id, A, B, on, long, sag);
    else if (roll < 0.6) bulbs(p, own, on, long, own.chance(0.35));
    else pennants(p, own, on, long);
  }
  // The shops' light goes over these in the pool maps, so their hours win where the two meet.
  p.emitters.unshift(...p.emitters.splice(first));
}

/** Somebody's boots, tied by the laces and thrown. */
function boots(p: NoirParts, [x, y, z]: V3, u: Pt) {
  const g = p.solid.surf(SURF.plain), c = 0x3a241a;
  for (const [k, drop] of [[-1, 0.34], [1, 0.46]] as const) {
    const bx = x + u.x * k * 0.09, bz = z + u.y * k * 0.09;
    p.wires.line([[x, y, z], [bx, y - drop, bz]], 0.02, 0xb8ad92);
    g.box(bx - 0.06, y - drop - 0.2, bz - 0.06, bx + 0.06, y - drop, bz + 0.06, c, true);
    g.box(bx - 0.06, y - drop - 0.27, bz - 0.06, bx + 0.06, y - drop - 0.18, bz + 0.17, c, true);
  }
}

/** A gull on the wire, minding everybody's business. */
function gull(p: NoirParts, [x, y, z]: V3, u: Pt, rng: Rng) {
  const g = p.solid.surf(SURF.plain), k = rng.chance(0.5) ? 1 : -1, d: V3 = [u.x * k, 0, u.y * k];
  beam(g, [x - d[0] * 0.17, y + 0.1, z - d[2] * 0.17], [x + d[0] * 0.1, y + 0.17, z + d[2] * 0.1], 0.12, 0xc9c8c0);
  beam(g, [x - d[0] * 0.25, y + 0.1, z - d[2] * 0.25], [x - d[0] * 0.02, y + 0.17, z - d[2] * 0.02], 0.1, 0x6e7577);
  beam(g, [x + d[0] * 0.1, y + 0.2, z + d[2] * 0.1], [x + d[0] * 0.18, y + 0.3, z + d[2] * 0.18], 0.085, 0xd4d3cb);
  beam(g, [x + d[0] * 0.2, y + 0.28, z + d[2] * 0.2], [x + d[0] * 0.28, y + 0.265, z + d[2] * 0.28], 0.03, 0xc08a2c);
}

// ------------------------------------------------------------------------------- along the street

/** Where the mains never went underground. */
const POLED = ['docks', 'cannery', 'mill', 'ferry', 'eastend', 'saltmarsh', 'railyards', 'ropewalk'];
interface Pole { q: Pt; out: Pt; u: Pt }

/**
 * Timber poles on the kerb line, carrying the mains and the telephone from one to the next, with a
 * drop to a house here and there. Returns where they stand.
 */
export function plantPoles(p: NoirParts, ground: Ground, spare: Surfaces['kerbs'], posts: readonly Pt[], rounds: readonly Round[]): Pt[] {
  const poles: Pole[] = [], standing = new Set<Pole>(), strung = new Set<Pole>();
  for (const round of rounds) plantRound(p, ground, spare, posts, round, poles, standing, strung);
  return [...standing].map(a => a.q);
}

/** One round of poles, carried on from the last of those already `standing`. Those `strung` have a line on to the next. */
function plantRound(p: NoirParts, ground: Ground, spare: Surfaces['kerbs'], posts: readonly Pt[], round: Round, poles: Pole[], standing: Set<Pole>, strung: Set<Pole>) {
  const { plan } = ground, rng = new Rng(6143 + round.seed);
  for (const { p: k, out, block, taken } of spare) {
    const q = add(k, mul(out, 0.2)), go = rng.chance(0.8);
    if (!go || taken || !POLED.includes(plan.blocks[block].district) || !round.has(q)) continue;
    if (posts.some(o => dist(o, q) < 1.5) || poles.some(o => dist(o.q, q) < (Math.abs(dot(o.out, out)) > 0.9 ? 17 : 9))) continue;
    if (plan.lots.some(l => dist(l.c, q) < 8.5) || plan.landmarks.some(l => dist(l.at, q) < 11)) continue;
    poles.push({ q, out, u: right(out) });
  }
  const land = landmarkLand(plan);
  const lines = poles.map(a => {
    // On to the next one down the same side of the street.
    let best: Pole | null = null, near = 33;
    if (strung.has(a)) return best;
    for (const b of poles) {
      const v = sub(b.q, a.q), s = dot(v, a.u);
      if (dot(a.out, b.out) > 0.95 && Math.abs(dot(v, a.out)) < 1.4 && s > 4 && s < near && !land.some(q => segInside(a.q, b.q, q).length)) [best, near] = [b, s];
    }
    return best;
  });
  const up = (q: Pt, out: Pt, o: number, y: number): V3 => [q.x + out.x * o, BASE_Y + y, q.y + out.y * o];
  poles.forEach((a, i) => {
    const to = lines[i], fresh = !standing.has(a);
    if (!to && (!fresh || !lines.includes(a))) return;
    if (fresh) pole(p, rng, a);
    standing.add(a);
    if (to) {
      strung.add(a);
      const long = dist(a.q, to.q);
      for (const o of [-0.88, -0.45, 0.45, 0.88]) p.wires.sag(up(a.q, a.out, o, 7.94), up(to.q, to.out, o, 7.94), long * rng.range(0.022, 0.03), 0.03);
      for (const o of [-0.5, 0.5]) p.wires.sag(up(a.q, a.out, o, 7.07), up(to.q, to.out, o, 7.07), long * 0.034, 0.05);
    }
    if (!fresh) return;
    const inward = mul(a.out, -1), hit = ground.opposite(a.q, inward, 9, 0.6);
    if (hit && hit.house.h > 5 && rng.chance(0.75)) {
      const b = add(a.q, mul(inward, hit.gap - 0.05)), y = Math.min(hit.house.h - 0.5, rng.range(5.6, 6.8));
      for (const o of [-0.5, 0.5]) p.wires.sag(up(a.q, a.out, o, 7.07), [b.x, BASE_Y + y + o * 0.12, b.y], 0.3, 0.03);
    }
  });
}

function pole(p: NoirParts, rng: Rng, { q, out }: Pole) {
  p.at(facing(q, out));
  const g = p.solid.surf(SURF.wood), H = 8.3;
  g.prism(0, 0, 0, 3, 0.15, 7, POLE, 0, Math.PI * 2, false);
  g.prism(0, 0, 3, H, 0.12, 7, POLE);
  for (const [y, r] of [[7.75, 0.95], [7.0, 0.62]] as const) {
    g.box(-0.05, y - 0.06, -r, 0.05, y + 0.06, r, POLE, true);
    beam(g, [0.06, y - 0.5, 0], [0.06, y, r * 0.6], 0.035, IRON);
    beam(g, [0.06, y - 0.5, 0], [0.06, y, -r * 0.6], 0.035, IRON);
  }
  g.surf(SURF.plain);
  for (const z of [-0.88, -0.45, 0.45, 0.88]) g.box(-0.035, 7.81, z - 0.035, 0.035, 7.95, z + 0.035, PORCELAIN);
  for (let y = 2.6; y < 6.6; y += 0.8) g.box(-0.2, y, -0.015, 0.2, y + 0.03, 0.015, IRON, true);
  if (rng.chance(0.4)) {
    // A transformer, humming.
    g.prism(0.36, 0, 5.7, 6.55, 0.23, 9, 0x59605f);
    g.prism(0.36, 0, 6.55, 6.62, 0.26, 9, 0x454b4b);
    for (const z of [-0.1, 0.1]) g.box(0.33, 6.62, z - 0.03, 0.39, 6.8, z + 0.03, PORCELAIN);
    g.box(0.1, 6.0, -0.04, 0.16, 6.3, 0.04, IRON);
  }
  p.at(null);
}

// ------------------------------------------------------------------------------- across the alleys

export function stringAlleys(p: NoirParts, ground: Ground, round: Round) {
  const { plan, washing: lines } = ground, rng = new Rng(6142 + round.seed), mouths: Pt[] = [];

  // The alley's name, on a bar between the two corners at its mouth. Each has only the one.
  const names = round.seed ? [] : [...ALLEYS];
  for (const house of ground.houses) {
    for (const side of ['left', 'right'] as const) {
      const wall: Wall = house.walls[side], s = side === 'right' ? 0.7 : wall.w - 0.7;
      const a = add(wall.at, mul(wall.u, s)), go = rng.chance(0.75);
      if (!go || !names.length || !round.has(a) || house.h < 5 || mouths.some(m => dist(m, a) < 19)) continue;
      const hit = ground.opposite(a, wall.n, 8, 0.75);
      if (!hit || hit.side === 'front' || hit.gap < 1.15 || hit.house.h < 5) continue;
      const b = add(a, mul(wall.n, hit.gap)), y = BASE_Y + 4.25, g = p.solid.surf(SURF.plain);
      if (plan.lots.some(l => dist(l.c, a) < 7)) continue;
      mouths.push(a);
      beam(g, [a.x, y, a.y], [b.x, y, b.y], 0.06, IRON);
      const front = mul(wall.u, side === 'right' ? -1 : 1), u = { x: front.y, y: -front.x }, mid = lerp(a, b, 0.5);
      const w = Math.min(1.9, hit.gap - 0.2), h = (w * 88) / 256, o = add(mid, mul(u, -w / 2));
      p.scrap.light(tags.underLamp(0.4, 0.5)).board(names.splice(rng.int(0, names.length - 1), 1)[0], [o.x, y - 0.16 - h, o.y], [u.x, 0, u.y], w, true);
      p.scrap.light(tags.none);
      for (const k of [-0.36, 0.36]) {
        const q = add(mid, mul(u, k * w));
        p.wires.line([[q.x, y, q.y], [q.x, y - 0.2, q.y]], 0.03, IRON);
      }
      // A shaded bulb over it, left on.
      const lamp = add(mid, mul(front, 0.3)), tag = tags.lamp(0.4);
      beam(g, [mid.x, y, mid.y], [lamp.x, y + 0.2, lamp.y], 0.035, IRON);
      g.cone(lamp.x, lamp.y, y + 0.06, 0.16, 0.17, 8, 0x27443d);
      p.lit(lamp.x - 0.055, y - 0.02, lamp.y - 0.055, lamp.x + 0.055, y + 0.07, lamp.y + 0.055, 0xffc27a, tag);
      p.emit(mid.x, 2, mid.y, { color: 0xffb868, tag, pool: 3.8, power: 0.5, halo: 0.6 });
    }
  }

  // Washing, from window to window.
  for (const house of ground.houses) {
    if (!round.has(house.c) || house.h < 6) continue;
    for (const side of ['back', 'left', 'right'] as const) {
      const wall = house.walls[side];
      for (let s = rng.range(0.6, 1.6); s < wall.w - 0.5; s += rng.range(1.6, 3)) {
        if (!rng.chance(0.62)) continue;
        const a = add(wall.at, mul(wall.u, s)), hit = ground.opposite(a, wall.n, 12, 0.7);
        if (!hit || hit.side === 'front' || hit.gap < 1.5 || hit.house.block !== house.block) continue;
        const top = Math.min(house.h, hit.house.h) - 0.7, b = add(a, mul(wall.n, hit.gap)), floors = [4.9, 7.9, 10.9, 13.9].filter(y => y < top);
        for (const floor of floors) {
          if (!rng.chance(0.62)) continue;
          const y = BASE_Y + floor + rng.range(-0.2, 0.3), m = lerp(a, b, 0.5);
          if (lines.some(l => Math.abs(l[1] - y) < 1.9 && Math.hypot(l[0] - m.x, l[2] - m.y) < 1.7)) continue;
          lines.push([m.x, y, m.y]);
          const on = p.wires.sag([a.x, y, a.y], [b.x, y + rng.range(-0.15, 0.15), b.y], Math.max(0.06, hit.gap * 0.045), 0.025, ROPE);
          pegOut(p, rng, on, hit.gap);
        }
      }
    }
  }
}
