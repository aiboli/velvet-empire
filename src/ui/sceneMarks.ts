import { SCENES } from '../config/scenes';
import { t, tx } from '../i18n';
import { whereIs } from '../plan/places';
import type { CityPlan, Pt } from '../plan/types';
import { sceneText, type LiveScene } from '../sim/scenes';
import type { SceneKind } from '../sim/types';
import { esc } from './html';
import { scenePath } from './sceneIcons';

/**
 * Street scenes on the City plan (ui/cityMap.ts), the way you'd mark up a map yourself: a ring of
 * little patrol cars round a bust, and for everything else a drawing and a word in red pen. Only
 * drawing here: the map puts it on the paper, and asks `at` what was pointed at.
 */

/** A part of the paper that belongs to a scene (screen pixels). */
export interface MarkBox {
  key: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Paper {
  plan: CityPlan;
  scenes: LiveScene[];
  /** From the plan to the screen, and how many pixels a unit of it is. */
  scr: (p: Pt) => Pt;
  scale: number;
  width: number;
  /** Half the width of the caption printed at a landmark (0 without one). */
  caption: (id: string) => number;
  /** Seconds since a scene was first marked: pan the map and it doesn't start over. */
  age: (key: string) => number;
}

/** How many cars make the ring. */
const RING: Partial<Record<SceneKind, number>> = { sting: 5, raid: 6 };
export const ringed = (x: LiveScene) => RING[x.kind] !== undefined;
/** Its radius in pixels. */
export const ringSize = (scale: number) => Math.max(27, 6.6 * scale);
/** The raid that's been warned of has the whole block circled. */
const loopSize = (scale: number) => Math.max(22, 6 * scale);
/** The Herald's masthead lies over the top of the sheet. */
const MASTHEAD = 92;

const f1 = (n: number) => n.toFixed(1);
/** About how wide handwriting is: Chinese characters are square. */
const penWidth = (s: string) => [...s].reduce((n, c) => n + (c > '\u2e7f' ? 15 : 8.6), 0);

/** A black-and-white seen from above, nose to the right. */
export const COP_CAR = `<rect class="k" x="-9" y="-4.5" width="18" height="9" rx="3"/><rect class="w" x="-3.6" y="-3.7" width="7" height="7.4" rx="1"/><g class="r"><circle class="g" r="15"/><circle cy="-1.9" r="1.9"/></g><g class="b"><circle class="g" r="15"/><circle cy="1.9" r="1.9"/></g>`;
/** The same street, a car nobody's supposed to notice. */
const DARK_CAR = '<rect class="k" x="-9" y="-4.5" width="18" height="9" rx="3"/><path class="w" d="M3-3.2v6.4M-4.5-3.2v6.4"/>';

/** Cars drawn up round a spot, noses in, each from its own side. */
function ring(q: Pt, n: number, r: number, age: number): string {
  let out = '';
  for (let i = 0; i < n; i++) {
    const a = -90 + (360 / n) * (i + 0.5), rad = (a * Math.PI) / 180;
    out += `<g transform="translate(${f1(q.x + Math.cos(rad) * r)} ${f1(q.y + Math.sin(rad) * r)}) rotate(${f1(a + 180)})"><g class="in" style="--d:${(i * 0.16).toFixed(2)}s">${COP_CAR}</g></g>`;
  }
  return `<g class="cm-ring" style="--age:${(-age).toFixed(2)}s">${out}</g>`;
}

/** Everything going on in a city, in red pen. */
export function sceneMarks(o: Paper): { svg: string; boxes: MarkBox[] } {
  const { plan, scr, scale, width } = o, boxes: MarkBox[] = [];
  let svg = '';
  const places = new Map<string, { at: Pt; scenes: LiveScene[] }>();
  for (const x of o.scenes) {
    const p = whereIs(plan, x);
    // A patrol drives about: the map moves that one itself.
    if (!p) continue;
    const id = x.lot !== undefined ? `lot:${x.lot}` : x.place ?? x.key, known = places.get(id);
    if (known) known.scenes.push(x);
    else places.set(id, { at: x.lot !== undefined ? plan.lots[x.lot].c : p, scenes: [x] });
  }
  for (const { at, scenes } of places.values()) {
    const q = scr(at), first = scenes[0];
    /** Where the note's line starts, seen from the mark. */
    let from = { x: 3.5 * scale + 4, y: -2.5 * scale };
    const bust = scenes.find((x) => RING[x.kind]);
    if (bust) {
      const r = ringSize(scale);
      svg += ring(q, RING[bust.kind]!, r, o.age(bust.key));
      boxes.push({ key: bust.key, x0: q.x - r - 12, y0: q.y - r - 12, x1: q.x + r + 12, y1: q.y + r + 12 });
      from = { x: r * 0.8 + 8, y: -r * 0.62 };
    } else if (first.lot === undefined) {
      const w = o.caption(first.place ?? '');
      if (w) from = { x: w - 3, y: -24 };
      else {
        svg += `<g class="cm-pen" style="--age:${(-o.age(first.key)).toFixed(2)}s"><path d="M${f1(q.x - 6)} ${f1(q.y - 5)}l12 10M${f1(q.x + 6)} ${f1(q.y - 5)}l-12 10"/></g>`;
        from = { x: 9, y: -7 };
      }
    }
    for (const x of scenes) {
      if (x.kind === 'stakeout') {
        const r = loopSize(scale);
        svg += `<g class="cm-pen" style="--age:${(-o.age(x.key)).toFixed(2)}s"><ellipse cx="${f1(q.x)}" cy="${f1(q.y)}" rx="${f1(r * 1.25)}" ry="${f1(r)}" transform="rotate(-8 ${f1(q.x)} ${f1(q.y)})"/></g>`;
        // Across the street from the door.
        const l = plan.lots[x.lot!], c = scr({ x: l.lane.x + l.f.x * 4, y: l.lane.y + l.f.y * 4 }), turn = (Math.atan2(l.f.x, -l.f.y) * 180) / Math.PI;
        svg += `<g class="cm-tail" transform="translate(${f1(c.x)} ${f1(c.y)}) rotate(${f1(turn)})">${DARK_CAR}</g>`;
        if (!bust) from = { x: r * 1.1, y: -r * 0.6 };
      } else if (x.kind === 'posted') {
        // The stamp over the door says it; one car is still there.
        const l = plan.lots[x.lot!], c = scr(l.lane), turn = (Math.atan2(l.f.x, -l.f.y) * 180) / Math.PI;
        svg += `<g class="cm-ring off" transform="translate(${f1(c.x)} ${f1(c.y)}) rotate(${f1(turn)})">${COP_CAR}</g>`;
        boxes.push({ key: x.key, x0: c.x - 13, y0: c.y - 13, x1: c.x + 13, y1: c.y + 13 });
      }
    }
    // The notes, one under the other, at the end of a line. On the other side, or lower down, when there's no room.
    const notes = scenes.filter((x) => x.kind !== 'posted');
    if (!notes.length) continue;
    const texts = notes.map((x) => (x.kind === 'stakeout' ? t('Raid expected — {name}', { name: String(x.p.who) }) : tx(sceneText(x).title)));
    const long = Math.max(...texts.map(penWidth)) + 26, side = q.x + from.x + 34 + long > width - 12 ? -1 : 1;
    const tall = (notes.length - 1) * 22, way = q.y + from.y - 26 - tall < MASTHEAD ? 1 : -1;
    const x0 = q.x + from.x * side, y0 = q.y - from.y * way, x1 = x0 + 30 * side, top = way > 0 ? y0 + 14 : y0 - 14 - tall;
    const age = Math.min(...notes.map((x) => o.age(x.key)));
    svg += `<g class="cm-pen" style="--age:${(-age).toFixed(2)}s"><path d="M${f1(x0)} ${f1(y0)}q${12 * side} ${11 * way} ${26 * side} ${13 * way}"/></g>`;
    notes.forEach((x, i) => {
      const y = top + i * 22, left = side > 0 ? x1 : x1 - long;
      svg += `<g class="cm-say ${SCENES[x.kind].tone}" data-scene="${esc(x.key)}" style="--age:${(-o.age(x.key)).toFixed(2)}s"><path class="i" transform="translate(${f1(left)} ${f1(y - 10)}) scale(.82)" d="${scenePath(x.kind)}"/><text x="${f1(left + 25)}" y="${f1(y + 5)}">${esc(texts[i])}</text></g>`;
      boxes.push({ key: x.key, x0: left - 4, y0: y - 12, x1: left + long + 2, y1: y + 11 });
    });
  }
  return { svg, boxes };
}

/** The scene whose mark is at this point of the paper. The last drawn lies on top. */
export const markAt = (boxes: readonly MarkBox[], x: number, y: number) => boxes.filter((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1).pop()?.key;
