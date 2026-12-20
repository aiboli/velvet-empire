import { VENUE_TYPES } from '../config/venues';
import { t, tx } from '../i18n';
import { getPlan } from '../plan/build';
import { add, centroid, closestOnLine, dist, inPoly, intersection, lineLength, mul, norm, pointAlong, right, sub } from '../plan/geom';
import { getMedianRuns } from '../plan/streets';
import type { CityPlan, Poly, Pt } from '../plan/types';
import { nameOf } from '../sim/favors';
import type { Game } from '../sim/game';
import { isMet } from '../sim/relations';
import { scenesIn, sceneText, type LiveScene } from '../sim/scenes';
import { fmtMoney } from '../util/format';
import { cityName } from './apps/common';
import { esc } from './html';
import { COP_CAR, markAt, type MarkBox, ringed, ringSize, sceneMarks } from './sceneMarks';

/**
 * The City plan: the paper map you see when you zoom right out. It's drawn from the same city plan
 * as the 3D streets (plan/build.ts), printed like an old newspaper city map — one spot colour on
 * newsprint — with the Herald's masthead, and marked up in red pen: your venues, police closures,
 * what's going on in the streets because of you (ui/sceneMarks.ts), money coming in. Districts and
 * street scenes show a card when you point at them; venues open Properties, the people you know
 * open their profile, and a scene takes you down to it.
 */

const NS = 'http://www.w3.org/2000/svg';

/** One spot colour per city, like separate print runs: [blocks, where you play, pointed at]. */
const INKS: Record<string, [string, string, string]> = {
  rustport: ['#8cc4bc', '#5fa79e', '#3f8a81'],
  lumen: ['#e3a6c4', '#cf7fa8', '#b45f8c'],
  palmcove: ['#f3b49e', '#e48f74', '#cc7155'],
  goldcrest: ['#a9cc9b', '#84b276', '#6a9a5d'],
};

export interface MapHooks {
  openLot(lot: number): void;
  openPerson(id: string): void;
  /** Down to the street for a look at a scene (its key, sim/scenes.ts). */
  openScene(key: string): void;
  /** The way a patrol goes round your venues in this city. */
  patrolRound(): Pt[];
  /** Zoomed in past the paper: back to the streets, over this point. */
  exit(at: Pt): void;
}

const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
};
const pathD = (p: Poly, close = true) => (p.length ? `M${p.map((q) => `${q.x.toFixed(2)} ${q.y.toFixed(2)}`).join('L')}${close ? 'Z' : ''}` : '');
const rectPts = (c: Pt, f: Pt, w: number, d: number): Poly => {
  const tt = { x: -f.y, y: f.x };
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([u, v]) => ({ x: c.x + tt.x * u + f.x * v, y: c.y + tt.y * u + f.y * v }));
};
/** Keeps text the right way up. */
const upright = (deg: number) => (deg > 90 ? deg - 180 : deg < -90 ? deg + 180 : deg);

interface Label {
  el: SVGGElement;
  at: Pt;
  angle: number;
  /** Shown from this zoom (px per unit) up, and hidden past `max`. */
  min: number;
  max: number;
  /** Grows a little as you zoom in. */
  grow: number;
}

export class CityMap {
  readonly el: HTMLElement;
  shown = false;
  private svg: SVGSVGElement;
  private gWorld: SVGGElement;
  private gInk: SVGGElement;
  private gLive: SVGGElement;
  private gBeat: SVGGElement;
  private card: HTMLElement;
  private caption: HTMLElement;
  private mastSub: HTMLElement;
  private plan!: CityPlan;
  private cityId = '';
  private labels: Label[] = [];
  private districtGroups = new Map<string, SVGGElement>();
  private lotEls: SVGPathElement[] = [];
  private cx = 0;
  private cy = 0;
  private s = 4;
  private minS = 2;
  private maxS = 9;
  private hover: string | null = null;
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
  private liveKey = '';
  /** What's going on in the streets, where it's marked on the sheet, and when it was first seen there. */
  private scenes: LiveScene[] = [];
  private marks: MarkBox[] = [];
  private readonly inked = new Map<string, number>();
  /** The patrol: its round, and the cars on it. */
  private beat: { line: Pt[]; len: number; cars: SVGGElement[] } | null = null;
  private beatKey = '';
  private zoomIn = 0;
  /** Fingers on the paper (a phone): two of them pinch to zoom. */
  private touches = new Map<number, { x: number; y: number }>();
  private pinch: { d: number } | null = null;

  constructor(
    parent: HTMLElement,
    private game: Game,
    private hooks: MapHooks,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'cmap';
    this.el.innerHTML = `
      <div class="cmap-paper"></div>
      <div class="cmap-ghost" aria-hidden="true"><p>${esc(t('ROOMS TO LET · DISCREET · ENQUIRE AFTER DARK'))}</p><p>${esc(t('SHIPPING NOTICES · TIDES · CLASSIFIEDS'))}</p><p>${esc(t('OPEN FROM 8 P.M. UNTIL DAWN'))}</p></div>
      <svg class="cmap-svg">
        <defs>
          <pattern id="cm-sea" width="3" height="2.2" patternUnits="userSpaceOnUse"><path d="M0 1.1h2.2" stroke="#1d1d1b" stroke-opacity=".42" stroke-width=".32"/></pattern>
          <pattern id="cm-river" width="2.4" height="1.6" patternUnits="userSpaceOnUse"><path d="M0 .8h1.6" stroke="#1d1d1b" stroke-opacity=".45" stroke-width=".26"/></pattern>
          <pattern id="cm-park" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#dfe8cf"/><circle cx="1.5" cy="1.5" r=".55" fill="#3f6b45" fill-opacity=".55"/></pattern>
          <pattern id="cm-quay" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 1h2" stroke="#1d1d1b" stroke-opacity=".22" stroke-width=".3"/></pattern>
        </defs>
        <g class="cmap-w"></g>
        <g class="cmap-i"></g>
        <g class="cmap-beat"></g>
        <g class="cmap-live"></g>
      </svg>
      <header class="cmap-mast"><h1>${esc(t('THE NIGHTLY HERALD'))}</h1><p></p></header>
      <div class="cmap-caption"></div>
      <div class="cmap-compass" aria-hidden="true"><svg viewBox="-20 -24 40 44"><path d="M0-18 5 0 0-4-5 0z" fill="#1d1d1b"/><path d="M0 14 5 0 0 4-5 0z" fill="none" stroke="#1d1d1b" stroke-width="1"/><text y="-19.5" text-anchor="middle">N</text></svg></div>
      <div class="cmap-scale" aria-hidden="true"><i></i><span></span></div>
      <div class="cmap-card" hidden></div>`;
    parent.prepend(this.el);
    this.svg = this.el.querySelector('svg')!;
    this.gWorld = this.svg.querySelector('.cmap-w')!;
    this.gInk = this.svg.querySelector('.cmap-i')!;
    this.gLive = this.svg.querySelector('.cmap-live')!;
    this.gBeat = this.svg.querySelector('.cmap-beat')!;
    this.card = this.el.querySelector('.cmap-card')!;
    this.caption = this.el.querySelector('.cmap-caption')!;
    this.mastSub = this.el.querySelector('.cmap-mast p')!;
    this.bind();
  }

  // ------------------------------------------------------------------ city

  setCity(id: string) {
    if (this.cityId === id) return;
    this.cityId = id;
    this.plan = getPlan(id);
    this.liveKey = this.beatKey = '';
    const ink = INKS[id] ?? INKS.rustport;
    this.el.style.setProperty('--ink-b', ink[0]);
    this.el.style.setProperty('--ink-z', ink[1]);
    this.el.style.setProperty('--ink-h', ink[2]);
    this.drawWorld();
    this.drawLabels();
    this.caption.textContent = t('MAP OF {city}.', { city: cityName(id).toUpperCase() });
  }

  private drawWorld() {
    const p = this.plan;
    const w = this.gWorld;
    w.replaceChildren();
    this.districtGroups.clear();
    for (const s of p.sea) svgEl('path', { d: pathD(s), class: 'cm-sea' }, w);
    // Blocks by district, so a district can light up when pointed at.
    for (const d of p.districts) {
      const g = svgEl('g', { 'data-d': d.id }, w);
      this.districtGroups.set(d.id, g);
      const blocks = p.blocks.filter((b) => b.district === d.id);
      const city = blocks.filter((b) => b.kind === 'city');
      const z = city.filter((b) => inPoly(centroid(b.poly), p.view));
      const out = city.filter((b) => !z.includes(b));
      if (out.length) svgEl('path', { d: out.map((b) => pathD(b.poly)).join(''), class: 'cm-b' }, g);
      if (z.length) svgEl('path', { d: z.map((b) => pathD(b.poly)).join(''), class: 'cm-b z' }, g);
      for (const kind of ['park', 'quay', 'plaza', 'beach'] as const) {
        const list = blocks.filter((b) => b.kind === kind);
        if (list.length) svgEl('path', { d: list.map((b) => pathD(b.poly)).join(''), class: `cm-${kind}` }, g);
      }
      // The station stands by the line, on no block's ground.
      const apart = p.landmarks.filter((l) => l.district === d.id && l.site && !city.some((b) => inPoly(l.at, b.poly)));
      if (apart.length) svgEl('path', { d: apart.flatMap((l) => l.site!.walls.map((q) => pathD(q))).join(''), class: 'cm-b z' }, g);
      // Plot lines, like the subdivisions on an old survey.
      const plots = p.parcels.filter((pc) => pc.district === d.id && !pc.cleared).map((pc) => pathD(rectPts(pc.c, pc.f, pc.w, pc.d)));
      plots.push(...p.landmarks.filter((l) => l.district === d.id).flatMap((l) => l.site?.walls.map((q) => pathD(q)) ?? []));
      if (plots.length) svgEl('path', { d: plots.join(''), class: 'cm-plot' }, g);
    }
    if (p.river) {
      for (const water of p.river.water) svgEl('path', { d: pathD(water), class: 'cm-river' }, w);
      for (const deck of intersection(p.roadArea, p.river.water)) svgEl('path', { d: pathD(deck), class: 'cm-bridge' }, w);
    }
    // Boulevard trees down the medians.
    const dots: string[] = [];
    const dot = (q: Pt) => dots.push(`M${(q.x - 0.55).toFixed(2)} ${q.y.toFixed(2)}a.55 .55 0 1 0 1.1 0a.55 .55 0 1 0-1.1 0`);
    if (p.id === 'rustport') {
      // The same unbroken rows as on the street.
      for (const run of getMedianRuns(p)) for (let s = 1.1; s < lineLength(run) - 1; s += 2.6) dot(pointAlong(run, s).p);
    } else for (const e of p.edges) {
      if (!p.roads[e.road].boulevard) continue;
      const A = p.nodes[e.a].p;
      const B = p.nodes[e.b].p;
      const d = norm(sub(B, A));
      for (let s = 5; s < e.len - 5; s += 3.2) dot(add(A, mul(d, s)));
    }
    if (dots.length) svgEl('path', { d: dots.join(''), class: 'cm-trees' }, w);
    for (const isl of p.islands) {
      svgEl('circle', { cx: isl.c.x, cy: isl.c.y, r: isl.r, class: 'cm-island' }, w);
      svgEl('circle', { cx: isl.c.x, cy: isl.c.y, r: Math.min(1.4, isl.r / 3), class: 'cm-dot' }, w);
    }
    if (p.rail) {
      svgEl('path', { d: pathD(p.rail.line, false), class: 'cm-rail' }, w);
      svgEl('path', { d: pathD(p.rail.line, false), class: 'cm-rail-t' }, w);
    }
    // District borders: dash-dot lines where two districts meet.
    const seen = new Set<string>();
    const key = (q: Pt) => `${Math.round(q.x * 2)},${Math.round(q.y * 2)}`;
    const segs: string[] = [];
    for (const d of p.districts) {
      for (let i = 0; i < d.poly.length; i++) {
        const a = d.poly[i];
        const b = d.poly[(i + 1) % d.poly.length];
        const k = [key(a), key(b)].sort().join('|');
        if (seen.has(k)) continue;
        seen.add(k);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const n = right(norm(sub(b, a)));
        const sides = [add(mid, mul(n, 2)), add(mid, mul(n, -2))].map((q) => p.districts.findIndex((x) => inPoly(q, x.poly)));
        if (sides[0] < 0 || sides[1] < 0 || sides[0] === sides[1]) continue;
        if (!p.land.some((l) => inPoly(mid, l))) continue;
        segs.push(`M${a.x.toFixed(2)} ${a.y.toFixed(2)}L${b.x.toFixed(2)} ${b.y.toFixed(2)}`);
      }
    }
    svgEl('path', { d: segs.join(''), class: 'cm-border' }, w);
    for (const s of p.sea) svgEl('path', { d: pathD(s), class: 'cm-coast' }, w);
    // Landmarks and lots.
    for (const l of p.landmarks) svgEl('rect', { x: l.at.x - 1.6, y: l.at.y - 1.6, width: 3.2, height: 3.2, class: 'cm-mark' }, w);
    this.lotEls = p.lots.map((l) => svgEl('path', { d: pathD(rectPts(l.c, l.f, 6.2, 6.2)), class: 'cm-lot', 'data-lot': l.index }, w));
  }

  private drawLabels() {
    const p = this.plan;
    this.gInk.replaceChildren();
    this.labels = [];
    const put = (html: string, at: Pt, angle = 0, min = 0, max = Infinity, grow = 0.25, cls = '') => {
      const g = svgEl('g', { class: `cm-l ${cls}` }, this.gInk);
      g.innerHTML = html;
      this.labels.push({ el: g, at, angle, min, max, grow });
      return g;
    };
    for (const d of p.districts) {
      const size = 1;
      put(`<text class="cm-dname" style="font-size:${(15 * d.label.size * size).toFixed(1)}px">${esc(t(d.name).toUpperCase())}</text>`, d.label.at, d.label.angle, 0, 14, 0.35, d.playable ? 'play' : '');
    }
    // Street names, once each, along their longest straight stretch.
    const named = new Map<string, { at: Pt; angle: number; len: number; avenue: boolean }>();
    for (const r of p.roads) {
      if (!r.name) continue;
      for (let i = 0; i < r.line.length - 1; i++) {
        const a = r.line[i];
        const b = r.line[i + 1];
        const len = dist(a, b);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (!p.land.some((l) => inPoly(mid, l))) continue;
        const cur = named.get(r.name);
        if (!cur || len > cur.len) named.set(r.name, { at: mid, angle: upright((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI), len, avenue: r.kind === 'avenue' });
      }
    }
    for (const [name, n] of named) put(`<text class="cm-street">${esc(name.toUpperCase())}</text>`, n.at, n.angle, n.avenue ? 3 : 4.2, Infinity, 0.15);
    if (p.river) {
      const c = closestOnLine(p.start, p.river.line);
      const at = add(c.p, mul(norm(c.dir), -40));
      const cc = closestOnLine(at, p.river.line);
      put(`<text class="cm-water">${esc(t(p.river.name).toUpperCase())}</text>`, cc.p, upright((Math.atan2(cc.dir.y, cc.dir.x) * 180) / Math.PI), 0, Infinity, 0.2);
    }
    if (p.rail) {
      const c = closestOnLine({ x: p.bounds.x0 + (p.bounds.x1 - p.bounds.x0) * 0.2, y: p.start.y }, p.rail.line);
      put(`<text class="cm-rail-n" dy="-7">${esc(t(p.rail.name).toUpperCase())}</text>`, c.p, upright((Math.atan2(c.dir.y, c.dir.x) * 180) / Math.PI), 2.6, Infinity, 0.15);
    }
    for (const a of p.areas) {
      if (!a.name || a.kind === 'quay') continue;
      put(`<text class="cm-area">${esc(t(a.name).toUpperCase())}</text>`, centroid(a.poly), 0, 3.2, Infinity, 0.15);
    }
    for (const isl of p.islands) if (isl.name) put(`<text class="cm-area" dy="${(isl.r + 3) * 4}">${esc(t(isl.name).toUpperCase())}</text>`, isl.c, 0, 4.5, Infinity, 0.1);
    // A harbour quay names the water off it.
    for (const q of p.areas) {
      if (q.kind !== 'quay' || !q.name) continue;
      const c = centroid(q.poly);
      const at = { x: c.x, y: c.y + 26 };
      if (p.sea.some((s) => inPoly(at, s))) put(`<text class="cm-water big">${esc(t(q.name).toUpperCase())}</text>`, at, 0, 0, Infinity, 0.2);
      else put(`<text class="cm-area">${esc(t(q.name).toUpperCase())}</text>`, c, 0, 3.2, Infinity, 0.15);
    }
  }

  // ------------------------------------------------------------------ view

  /** Opens the map centred on a point, at about the scale the street view was showing. */
  open(at: Pt) {
    this.shown = true;
    this.fitLimits();
    this.cx = at.x;
    this.cy = at.y;
    this.s = Math.min(this.maxS * 0.92, Math.max(this.minS, this.zoneScale()));
    this.liveKey = '';
    this.el.classList.add('on');
    this.layout();
  }

  close() {
    this.shown = false;
    this.el.classList.remove('on');
    this.hideCard();
  }

  private zoneScale() {
    const r = this.el.getBoundingClientRect();
    const xs = this.plan.zone.map((q) => q.x);
    const ys = this.plan.zone.map((q) => q.y);
    return Math.min(r.width / (Math.max(...xs) - Math.min(...xs)), r.height / (Math.max(...ys) - Math.min(...ys))) * 0.78;
  }

  private fitLimits() {
    const r = this.el.getBoundingClientRect();
    const b = this.plan.bounds;
    this.minS = Math.min(r.width / (b.x1 - b.x0 + 60), (r.height - 120) / (b.y1 - b.y0 + 60));
    this.maxS = Math.max(this.minS * 2, this.zoneScale() * 1.9);
  }

  private layout() {
    const r = this.el.getBoundingClientRect();
    const b = this.plan.bounds;
    // Don't let the city drift off the sheet.
    const hw = r.width / 2 / this.s;
    const hh = r.height / 2 / this.s;
    this.cx = Math.max(b.x0 - 20 + Math.min(hw, (b.x1 - b.x0) / 2 + 20), Math.min(b.x1 + 20 - Math.min(hw, (b.x1 - b.x0) / 2 + 20), this.cx));
    this.cy = Math.max(b.y0 - 20 + Math.min(hh, (b.y1 - b.y0) / 2 + 20), Math.min(b.y1 + 40 - Math.min(hh, (b.y1 - b.y0) / 2 + 40), this.cy));
    const tx = r.width / 2 - this.cx * this.s;
    const ty = r.height / 2 - this.cy * this.s;
    this.gWorld.setAttribute('transform', `matrix(${this.s} 0 0 ${this.s} ${tx.toFixed(1)} ${ty.toFixed(1)})`);
    for (const l of this.labels) {
      const show = this.s >= l.min && this.s <= l.max;
      l.el.style.display = show ? '' : 'none';
      if (!show) continue;
      const k = Math.pow(this.s / 4, l.grow);
      l.el.setAttribute('transform', `translate(${(l.at.x * this.s + tx).toFixed(1)} ${(l.at.y * this.s + ty).toFixed(1)}) rotate(${l.angle.toFixed(1)}) scale(${k.toFixed(3)})`);
    }
    // Scale bar: about 50 m a unit, rounded to a nice distance.
    const units = 80 / this.s;
    const metres = units * 5;
    const nice = [50, 100, 200, 250, 500, 1000].find((m) => m >= metres) ?? 1000;
    const bar = this.el.querySelector<HTMLElement>('.cmap-scale')!;
    bar.querySelector('i')!.style.width = `${((nice / 5) * this.s).toFixed(0)}px`;
    bar.querySelector('span')!.textContent = nice >= 1000 ? t('{n} km', { n: nice / 1000 }) : t('{n} m', { n: nice });
    this.liveKey = '';
  }

  private toWorld(e: { clientX: number; clientY: number }): Pt {
    const r = this.el.getBoundingClientRect();
    return { x: this.cx + (e.clientX - r.left - r.width / 2) / this.s, y: this.cy + (e.clientY - r.top - r.height / 2) / this.s };
  }

  /**
   * Zooms by `k` around `at` (a point on the map). Zooming in past the paper goes back down to
   * the streets (only over where you play); `push` is how hard, in wheel units.
   */
  private zoomBy(at: Pt, k: number, push: number) {
    const next = Math.max(this.minS, Math.min(this.maxS, this.s * k));
    if (k > 1 && this.s >= this.maxS - 1e-3) {
      this.zoomIn += push;
      if (this.zoomIn > 220) {
        this.zoomIn = 0;
        this.touches.clear();
        this.pinch = null;
        this.drag = null;
        this.hooks.exit(at);
      }
      return;
    }
    this.zoomIn = 0;
    this.cx = at.x - (at.x - this.cx) * (this.s / next);
    this.cy = at.y - (at.y - this.cy) * (this.s / next);
    this.s = next;
    this.layout();
  }

  private bind() {
    this.svg.addEventListener(
      'wheel',
      (e) => {
        if (!this.shown) return;
        e.preventDefault();
        this.zoomBy(this.toWorld(e), Math.exp(-e.deltaY * 0.0016), e.deltaY < 0 ? Math.abs(e.deltaY) : 0);
      },
      { passive: false },
    );
    const mid = () => {
      const [a, b] = [...this.touches.values()];
      return { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    this.svg.addEventListener('pointerdown', (e) => {
      if (!this.shown || e.button !== 0) return;
      this.svg.setPointerCapture(e.pointerId);
      if (e.pointerType === 'touch') {
        this.hideCard();
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.touches.size === 2) {
          // A second finger turns the drag into a pinch.
          this.drag = null;
          this.pinch = { d: mid().d };
          this.zoomIn = 0;
          return;
        }
        if (this.touches.size > 2) return;
      }
      this.drag = { x: e.clientX, y: e.clientY, cx: this.cx, cy: this.cy, moved: false };
    });
    this.svg.addEventListener('pointermove', (e) => {
      if (!this.shown) return;
      if (e.pointerType === 'touch' && this.touches.has(e.pointerId)) {
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.pinch && this.touches.size === 2) {
          const m = mid();
          if (m.d > 0 && this.pinch.d > 0) this.zoomBy(this.toWorld(m), m.d / this.pinch.d, Math.max(0, m.d - this.pinch.d));
          this.pinch.d = m.d;
          return;
        }
      }
      const d = this.drag;
      if (d) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) d.moved = true;
        if (d.moved) {
          this.cx = d.cx - (e.clientX - d.x) / this.s;
          this.cy = d.cy - (e.clientY - d.y) / this.s;
          this.layout();
          this.hideCard();
          return;
        }
      }
      if (e.pointerType !== 'touch') this.pointAt(e);
    });
    const lift = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        const was = this.touches.size;
        this.touches.delete(e.pointerId);
        if (was >= 2) {
          // Lifting one finger of a pinch ends it; the other doesn't start a drag or a tap.
          this.pinch = null;
          this.drag = null;
          return;
        }
      }
      const d = this.drag;
      this.drag = null;
      if (!d || d.moved || e.type === 'pointercancel') return;
      this.click(e);
    };
    this.svg.addEventListener('pointerup', lift);
    this.svg.addEventListener('pointercancel', lift);
    this.svg.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && this.hideCard());
    window.addEventListener('resize', () => this.shown && (this.fitLimits(), this.layout()));
  }

  private hit(e: PointerEvent): { lot?: number; person?: string; district?: string; scene?: string } {
    const at = this.toWorld(e);
    const p = this.plan;
    for (const l of p.lots) {
      if (dist(l.c, at) >= Math.max(4.5, 9 / this.s)) continue;
      // With police cars all round it, it's not the paperwork you want to see.
      const bust = this.scenes.find((x) => x.lot === l.index && ringed(x));
      return bust ? { scene: bust.key } : { lot: l.index };
    }
    const r = this.el.getBoundingClientRect();
    const scene = markAt(this.marks, e.clientX - r.left, e.clientY - r.top);
    if (scene) return { scene };
    for (const l of p.landmarks) if (l.person && isMet(this.game, l.person) && dist(l.at, at) < Math.max(4, 14 / this.s)) return { person: l.person };
    const d = p.districts.find((x) => inPoly(at, x.poly) && p.land.some((land) => inPoly(at, land)));
    return { district: d?.id };
  }

  private pointAt(e: PointerEvent) {
    const on = this.hit(e);
    this.svg.style.cursor = on.lot !== undefined || on.person || on.scene ? 'pointer' : 'grab';
    const id = on.district ?? null, scene = on.scene ? this.scenes.find((x) => x.key === on.scene) : undefined;
    if (id !== this.hover) {
      if (this.hover) this.districtGroups.get(this.hover)?.classList.remove('hov');
      this.hover = id;
      if (id) this.districtGroups.get(id)?.classList.add('hov');
    }
    if (!id && !scene) return this.hideCard();
    this.card.hidden = false;
    this.card.innerHTML = scene ? this.sceneHtml(scene) : this.cardHtml(id!, on);
    const r = this.el.getBoundingClientRect();
    const x = Math.min(e.clientX + 18, r.width - this.card.offsetWidth - 12);
    // Above the pointer near the bottom, where the subtitles and the taskbar are.
    const h = this.card.offsetHeight, y = e.clientY + 18 + h < r.height - 130 ? e.clientY + 18 : Math.max(12, e.clientY - h - 14);
    this.card.style.transform = `translate(${x}px, ${y}px)`;
  }

  private hideCard() {
    this.card.hidden = true;
    if (this.hover) this.districtGroups.get(this.hover)?.classList.remove('hov');
    this.hover = null;
  }

  private click(e: PointerEvent) {
    const h = this.hit(e);
    if (h.lot !== undefined) this.hooks.openLot(h.lot);
    else if (h.scene) this.hooks.openScene(h.scene);
    else if (h.person) this.hooks.openPerson(h.person);
    // A finger can't hover: a tap on a district shows its card instead.
    else if (e.pointerType === 'touch') this.pointAt(e);
  }

  private sceneHtml(x: LiveScene): string {
    const { title, text, why } = sceneText(x);
    return `<h3>${esc(tx(title))}</h3><p class="seen">${esc(tx(text))}</p>${why ? `<p class="why">${esc(tx(why))}</p>` : ''}<p class="hint">${esc(t('Click to go down to the street'))}</p>`;
  }

  private cardHtml(id: string, h: { lot?: number; person?: string }): string {
    const p = this.plan;
    const d = p.districts.find((x) => x.id === id)!;
    const g = this.game;
    const lots = p.lots.filter((l) => l.district === id);
    const venues = lots.map((l) => g.venueAt(this.cityId, l.index)).filter((v) => !!v);
    const free = lots.filter((l) => !g.venueAt(this.cityId, l.index)).length;
    const people = p.landmarks.filter((l) => l.district === id && l.person && isMet(g, l.person)).map((l) => nameOf(l.person!));
    const rows: string[] = [];
    if (!d.playable) rows.push(`<p class="out">${esc(t('Outside your patch'))}</p>`);
    else {
      rows.push(`<dl><dt>${esc(t('Yours'))}</dt><dd>${venues.length ? esc(venues.map((v) => v.name).join(', ')) : esc(t('Nothing yet'))}</dd>`);
      if (free) rows.push(`<dt>${esc(t('For lease'))}</dt><dd>${esc(free === 1 ? t('1 lot') : t('{n} lots', { n: free }))}</dd>`);
      rows.push(`<dt>${esc(t('People you know'))}</dt><dd>${people.length ? esc(people.join(', ')) : esc(t('Nobody yet'))}</dd></dl>`);
    }
    const hint =
      h.lot !== undefined
        ? `<p class="hint">${esc(g.venueAt(this.cityId, h.lot) ? t('Click to open in Properties') : t('Click to see the lease'))}</p>`
        : h.person
          ? `<p class="hint">${esc(t('Click to open {name}’s profile', { name: nameOf(h.person) }))}</p>`
          : '';
    return `<h3>${esc(t(d.name))}</h3><p class="blurb">${esc(t(d.blurb))}</p>${rows.join('')}${hint}`;
  }

  // ------------------------------------------------------------------ live ink

  /** Venue names and states, people you know, and red-pen warnings (redrawn when they change). */
  update() {
    if (!this.shown) return;
    const g = this.game;
    const s = g.state;
    const p = this.plan;
    const r = this.el.getBoundingClientRect();
    const scenes = (this.scenes = scenesIn(g, this.cityId));
    this.patrol(scenes.find((x) => x.kind === 'patrol'));
    const key = [
      this.s.toFixed(3),
      this.cx.toFixed(1),
      this.cy.toFixed(1),
      r.width,
      r.height,
      ...p.lots.map((l) => {
        const v = g.venueAt(this.cityId, l.index);
        return v ? `${v.id}:${v.name}:${g.busyRooms(v)}:${g.isOpen(v)}` : '-';
      }),
      ...scenes.map((x) => x.key),
      ...p.landmarks.map((l) => (l.person && isMet(g, l.person) ? 1 : 0)),
      s.cities[this.cityId]?.layLow,
    ].join('|');
    if (key === this.liveKey) return;
    this.liveKey = key;
    const tx = r.width / 2 - this.cx * this.s;
    const ty = r.height / 2 - this.cy * this.s;
    const scr = (q: Pt) => ({ x: q.x * this.s + tx, y: q.y * this.s + ty });
    const parts: string[] = [];
    const captions = new Map<string, number>();
    // Landmarks: small boxed captions; the people you know get their initials pinned on.
    if (this.s >= 2.6)
      for (const l of p.landmarks) {
        const q = scr(l.at);
        const name = t(l.name).toUpperCase();
        // Chinese characters take half as much room again.
        const w = [...name].reduce((n, c) => n + (c > '\u2e7f' ? 9.4 : 6.1), 12);
        captions.set(l.id, w / 2);
        const met = !!l.person && isMet(g, l.person);
        parts.push(
          `<g class="cm-lm${met ? ' met' : ''}" transform="translate(${q.x.toFixed(1)} ${(q.y - 14).toFixed(1)})"><rect x="${(-w / 2).toFixed(1)}" y="-9" width="${w.toFixed(1)}" height="15"/><text y="2">${esc(name)}</text>${
            met ? `<circle cx="${(w / 2).toFixed(1)}" cy="-9" r="7"/><text class="ini" x="${(w / 2).toFixed(1)}" y="-6">${esc(initialsOf(nameOf(l.person!)))}</text>` : ''
          }</g>`,
        );
      }
    p.lots.forEach((l, i) => {
      const v = g.venueAt(this.cityId, l.index);
      const el = this.lotEls[i];
      el.setAttribute('class', `cm-lot${v ? ' mine' : ''}${v && !g.isOpen(v) ? ' shut' : ''}`);
      const q = scr(l.c);
      // Clear of the cars, when there's a ring of them.
      const ringed = scenes.some((x) => x.lot === l.index && (x.kind === 'sting' || x.kind === 'raid'));
      const below = q.y + (ringed ? ringSize(this.s) + 12 : Math.max(10, 4 * this.s));
      if (v) {
        const status = !g.isOpen(v) ? t('Closed by police') : t('{busy}/{rooms} rooms busy', { busy: g.busyRooms(v), rooms: VENUE_TYPES[v.typeId].rooms });
        parts.push(`<g class="cm-venue" transform="translate(${q.x.toFixed(1)} ${below.toFixed(1)})"><text class="n" y="8">${esc(v.name)}</text><text class="s" y="21">${esc(status)}</text></g>`);
        if (!g.isOpen(v)) parts.push(`<g class="cm-stamp" transform="translate(${q.x.toFixed(1)} ${(q.y - 4).toFixed(1)}) rotate(-12)"><rect x="-38" y="-10" width="76" height="20"/><text y="5">${esc(t('CLOSED'))}</text></g>`);
      } else if (this.s >= 3.2) parts.push(`<text class="cm-lease" x="${q.x.toFixed(1)}" y="${(below + 8).toFixed(1)}">${esc(t('For lease'))}</text>`);
    });
    // What's going on in the streets, in red pen.
    const now = performance.now();
    for (const x of scenes) if (!this.inked.has(x.key)) this.inked.set(x.key, now);
    for (const k of this.inked.keys()) if (!scenes.some((x) => x.key === k)) this.inked.delete(k);
    const { svg, boxes } = sceneMarks({ plan: p, scenes, scr, scale: this.s, width: r.width, caption: (id) => captions.get(id) ?? 0, age: (k) => (now - (this.inked.get(k) ?? now)) / 1000 });
    parts.push(svg);
    this.marks = boxes;
    if (s.cities[this.cityId]?.layLow) parts.push(`<text class="cm-note" x="${(r.width / 2).toFixed(0)}" y="${(r.height - 76).toFixed(0)}">${esc(t('Laying low: every venue dark tonight'))}</text>`);
    this.gLive.innerHTML = parts.join('');
    this.mastSub.textContent = t('CITY GUIDE · DAY {day} EDITION · PRICE 5¢', { day: g.day });
  }

  /** Patrol cars going round and round your venues, on a dotted line. */
  private patrol(x: LiveScene | undefined) {
    const key = x ? `${this.cityId}|${x.look ?? ''}|${this.game.venuesIn(this.cityId).map((v) => v.lot).join()}` : '';
    if (key !== this.beatKey) {
      this.beatKey = key;
      this.gBeat.replaceChildren();
      const line = x ? this.hooks.patrolRound() : [];
      this.beat = line.length > 1 ? { line, len: lineLength(line), cars: [] } : null;
      if (this.beat) {
        svgEl('path', { class: 'cm-beat', d: pathD(line, false) }, this.gBeat);
        for (let i = 0; i < (x!.look === 'two' ? 2 : 1); i++) {
          const car = svgEl('g', { class: 'cm-ring off' }, this.gBeat);
          car.innerHTML = COP_CAR;
          this.beat.cars.push(car);
        }
      }
    }
    if (!x || !this.beat) return;
    const { line, len, cars } = this.beat, r = this.el.getBoundingClientRect(), tx = r.width / 2 - this.cx * this.s, ty = r.height / 2 - this.cy * this.s;
    this.gBeat.firstElementChild!.setAttribute('transform', `matrix(${this.s} 0 0 ${this.s} ${tx.toFixed(1)} ${ty.toFixed(1)})`);
    this.marks = this.marks.filter((m) => m.key !== x.key);
    cars.forEach((car, i) => {
      const { p, dir } = pointAlong(line, (performance.now() * 0.0065 + (len * i) / cars.length) % len), qx = p.x * this.s + tx, qy = p.y * this.s + ty;
      car.setAttribute('transform', `translate(${qx.toFixed(1)} ${qy.toFixed(1)}) rotate(${((Math.atan2(dir.y, dir.x) * 180) / Math.PI).toFixed(1)})`);
      this.marks.push({ key: x.key, x0: qx - 14, y0: qy - 14, x1: qx + 14, y1: qy + 14 });
    });
  }

  /** A payout: "+$120" written in red at the venue, drifting up. */
  money(lot: number, amount: number) {
    if (!this.shown) return;
    const l = this.plan.lots[lot];
    if (!l) return;
    const r = this.el.getBoundingClientRect();
    const x = (l.c.x - this.cx) * this.s + r.width / 2 + r.left;
    const y = (l.c.y - this.cy) * this.s + r.height / 2 + r.top;
    const d = document.createElement('div');
    d.className = `cmap-pop${amount >= 1000 ? ' big' : ''}`;
    d.textContent = `+${fmtMoney(amount)}`;
    d.style.left = `${x}px`;
    d.style.top = `${y - 18}px`;
    this.el.appendChild(d);
    setTimeout(() => d.remove(), 2200);
  }

  /** The world point at the middle of the screen. */
  get center(): Pt {
    return { x: this.cx, y: this.cy };
  }
}

const initialsOf = (name: string) =>
  name
    .replace(/^(Det\.|The)\s+/, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

