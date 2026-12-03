import { CITIES } from '../../config/cities';
import { PLAN_DEFS } from '../../config/plans';
import { buildPlan } from '../../plan/build';
import type { CityPlan, Poly } from '../../plan/types';

/**
 * City plan viewer (dev only): the generated plan of a city with its districts, roads, blocks,
 * building plots, lots and the road graph, plus anything wrong with the authored data.
 * Open with `npm run dev`, then /tools/city-plan.html. The pointer's coordinates are shown so
 * the plans in src/config/plans/ are easy to edit.
 */

const HUES = [12, 48, 95, 160, 200, 230, 265, 300, 330, 25, 140, 185, 250, 70];

document.head.insertAdjacentHTML(
  'beforeend',
  `<style>
  html,body{margin:0;height:100%;background:#f3eee2;font:13px system-ui,sans-serif;color:#222;overflow:hidden}
  #bar{position:fixed;top:0;left:0;right:0;display:flex;gap:12px;align-items:center;padding:8px 12px;background:#fffd;border-bottom:1px solid #ccc;z-index:2}
  #bar label{display:flex;gap:4px;align-items:center}
  #pos{margin-left:auto;font-family:monospace}
  #probs{position:fixed;left:12px;bottom:12px;max-width:560px;max-height:40vh;overflow:auto;background:#fff;border:1px solid #c33;padding:8px 12px;border-radius:6px;z-index:2}
  #probs:empty{display:none}
  svg{width:100%;height:100%;cursor:grab}
</style>`,
);
document.body.insertAdjacentHTML(
  'beforeend',
  `<div id="bar"><select id="city"></select>
${['districts', 'blocks', 'parcels', 'roads', 'graph', 'lots', 'labels'].map((k) => `<label><input type="checkbox" id="t-${k}" checked>${k}</label>`).join('')}
<span id="stats"></span><span id="pos"></span></div><div id="probs"></div><svg id="svg"></svg>`,
);

const $ = <T extends Element>(s: string) => document.querySelector(s) as T;
const svg = $<SVGSVGElement>('#svg');
const sel = $<HTMLSelectElement>('#city');
for (const id of Object.keys(PLAN_DEFS)) sel.add(new Option(CITIES[id]?.name ?? id, id));

let plan: CityPlan;
let view = { x: -240, y: -240, w: 480, h: 360 };

const d = (p: Poly, close = true) => (p.length ? `M${p.map((q) => `${q.x.toFixed(2)},${q.y.toFixed(2)}`).join('L')}${close ? 'Z' : ''}` : '');
const on = (k: string) => $<HTMLInputElement>(`#t-${k}`).checked;

function build() {
  const id = sel.value;
  const t0 = performance.now();
  plan = buildPlan(id, PLAN_DEFS[id], CITIES[id]?.theme.seed ?? 1);
  const ms = performance.now() - t0;
  $('#stats').textContent = `${ms.toFixed(0)} ms · ${plan.roads.length} roads · ${plan.blocks.length} blocks · ${plan.parcels.length} plots (${plan.parcels.filter((p) => !p.lite).length} detailed) · ${plan.edges.length} graph edges`;
  $('#probs').innerHTML = plan.problems.map((p) => `<div>⚠ ${p}</div>`).join('');
  const b = plan.bounds;
  view = { x: b.x0 - 20, y: b.y0 - 20, w: b.x1 - b.x0 + 40, h: b.y1 - b.y0 + 60 };
  draw();
}

function draw() {
  const p = plan;
  const parts: string[] = [];
  parts.push(`<rect x="-2000" y="-2000" width="4000" height="4000" fill="#efe9da"/>`);
  for (const s of p.sea) parts.push(`<path d="${d(s)}" fill="#bcd3e6"/>`);
  if (on('districts'))
    p.districts.forEach((dd, i) => parts.push(`<path d="${d(dd.poly)}" fill="hsl(${HUES[i % HUES.length]} 60% 85%)" stroke="hsl(${HUES[i % HUES.length]} 50% 40%)" stroke-width=".6"/>`));
  if (p.river) for (const w of p.river.water) parts.push(`<path d="${d(w)}" fill="#7fb0d8"/>`);
  if (p.rail) parts.push(`<path d="${d(p.rail.line, false)}" fill="none" stroke="#333" stroke-width="1.2" stroke-dasharray="3 2"/>`);
  if (on('roads')) parts.push(`<path d="${p.roadArea.map((r) => d(r)).join('')}" fill="#fff" fill-rule="nonzero" stroke="#999" stroke-width=".2"/>`);
  if (on('blocks'))
    for (const b of p.blocks) {
      const fill = b.kind === 'park' ? '#9ccf8a' : b.kind === 'quay' ? '#cfc6b4' : b.kind === 'plaza' ? '#e6dcc8' : '#7fbab2';
      parts.push(`<path d="${d(b.poly)}" fill="${fill}" stroke="#2d5f5a" stroke-width=".3"><title>block ${b.id} · ${b.district} · ${b.kind}</title></path>`);
      for (const inner of b.inner) parts.push(`<path d="${d(inner)}" fill="none" stroke="#2d5f5a" stroke-width=".15" stroke-dasharray="1 1"/>`);
    }
  if (on('parcels'))
    for (const pc of p.parcels) {
      const t = { x: -pc.f.y, y: pc.f.x };
      const hw = pc.w / 2;
      const hd = pc.d / 2;
      const c = [
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd],
      ].map(([u, v]) => ({ x: pc.c.x + t.x * u + pc.f.x * v, y: pc.c.y + t.y * u + pc.f.y * v }));
      parts.push(`<path d="${d(c)}" fill="${pc.lite ? '#f3eee2' : '#fff8ea'}" stroke="#2d5f5a" stroke-width=".2"/>`);
      parts.push(`<line x1="${pc.c.x}" y1="${pc.c.y}" x2="${pc.c.x + pc.f.x * hd}" y2="${pc.c.y + pc.f.y * hd}" stroke="#c33" stroke-width=".25"/>`);
    }
  if (on('graph')) {
    for (const e of p.edges) {
      const a = p.nodes[e.a].p;
      const b = p.nodes[e.b].p;
      parts.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#36c" stroke-width=".35"/>`);
    }
    for (const n of p.nodes) parts.push(`<circle cx="${n.p.x}" cy="${n.p.y}" r="${n.edges.length >= 3 ? 0.9 : 0.5}" fill="${n.edges.length === 1 ? '#c33' : '#36c'}"/>`);
  }
  for (const isl of p.islands) parts.push(`<circle cx="${isl.c.x}" cy="${isl.c.y}" r="${isl.r}" fill="#9ccf8a" stroke="#2d5f5a" stroke-width=".3"/>`);
  parts.push(`<path d="${d(p.zone)}" fill="none" stroke="#c00" stroke-width="1" stroke-dasharray="4 2"/>`);
  if (on('lots'))
    for (const l of p.lots) {
      parts.push(`<circle cx="${l.c.x}" cy="${l.c.y}" r="3.4" fill="#b3122e" opacity=".85"/>`);
      parts.push(`<path d="${d(l.approach, false)}" fill="none" stroke="#06f" stroke-width=".5"/>`);
      parts.push(`<circle cx="${l.walk.x}" cy="${l.walk.y}" r=".6" fill="#fc0"/><circle cx="${l.lane.x}" cy="${l.lane.y}" r=".6" fill="#06f"/>`);
      const s0 = { x: l.walk.x - l.along.x * l.span[0], y: l.walk.y - l.along.y * l.span[0] };
      const s1 = { x: l.walk.x + l.along.x * l.span[1], y: l.walk.y + l.along.y * l.span[1] };
      parts.push(`<line x1="${s0.x}" y1="${s0.y}" x2="${s1.x}" y2="${s1.y}" stroke="#fc0" stroke-width=".5"/>`);
      parts.push(`<text x="${l.c.x}" y="${l.c.y + 1.3}" font-size="3.6" text-anchor="middle" fill="#fff">${l.index + 1}</text>`);
    }
  if (on('labels')) {
    for (const dd of p.districts)
      parts.push(
        `<text x="${dd.label.at.x}" y="${dd.label.at.y}" font-size="${7 * dd.label.size}" text-anchor="middle" font-style="italic" font-family="Georgia" fill="#123" transform="rotate(${dd.label.angle} ${dd.label.at.x} ${dd.label.at.y})">${dd.name}${dd.playable ? ' ●' : ''}</text>`,
      );
    for (const r of p.roads)
      if (r.name) {
        const a = r.line[0];
        const b = r.line[r.line.length - 1];
        parts.push(`<text x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2}" font-size="3" text-anchor="middle" fill="#a00">${r.name}</text>`);
      }
    for (const l of p.landmarks) parts.push(`<rect x="${l.at.x - 1.5}" y="${l.at.y - 1.5}" width="3" height="3" fill="#000"/><text x="${l.at.x + 2.5}" y="${l.at.y + 1}" font-size="3.4">${l.name}</text>`);
  }
  svg.innerHTML = parts.join('');
  applyView();
}

function applyView() {
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
}

function toWorld(e: MouseEvent) {
  const r = svg.getBoundingClientRect();
  const s = Math.max(view.w / r.width, view.h / r.height);
  const ox = view.x + (view.w - r.width * s) / 2;
  const oy = view.y + (view.h - r.height * s) / 2;
  return { x: ox + (e.clientX - r.left) * s, y: oy + (e.clientY - r.top) * s, s };
}

svg.addEventListener('wheel', (e) => {
  e.preventDefault();
  const w = toWorld(e);
  const k = Math.exp(e.deltaY * 0.0015);
  view = { x: w.x - (w.x - view.x) * k, y: w.y - (w.y - view.y) * k, w: view.w * k, h: view.h * k };
  applyView();
});
let drag: { x: number; y: number; vx: number; vy: number; s: number } | null = null;
svg.addEventListener('pointerdown', (e) => {
  const w = toWorld(e);
  drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, s: w.s };
  svg.setPointerCapture(e.pointerId);
});
svg.addEventListener('pointermove', (e) => {
  const w = toWorld(e);
  $('#pos').textContent = `x ${w.x.toFixed(1)}  y ${w.y.toFixed(1)}`;
  if (!drag) return;
  view.x = drag.vx - (e.clientX - drag.x) * drag.s;
  view.y = drag.vy - (e.clientY - drag.y) * drag.s;
  applyView();
});
svg.addEventListener('pointerup', () => (drag = null));
sel.addEventListener('change', build);
document.querySelectorAll('#bar input').forEach((i) => i.addEventListener('change', draw));
build();
Object.defineProperty(window, "plan", { get: () => plan });
