/**
 * Story map — a developer tool (never shipped: production builds only include index.html).
 *
 *   npm run story-map      or open /tools/story-map.html on the dev server
 *
 * Shows every scripted storyline (main story, side plots, the wife's chat, soundtrack unlocks),
 * what triggers each beat and what it leads to, the random events that come and go, every flag
 * and variable, and problems in the config. With a save in this browser it also shows how far
 * that game has got and what fires next. Edit config and the page reloads with the change.
 */
import './storyMap.css';
import { CHAPTERS, type Chapter, type Cond, type Ending } from '../../config/plot';
import { MAIL, mailParts, PROMOS, STORY_PAYEES, type StoryEffect, type StoryMail } from '../../config/story';
import { CHATTER, WIFE, type HomeBeat } from '../../config/home';
import { RUBY } from '../../config/ruby';
import { chatOfBeat, chatState } from '../../sim/chats';
import type { Track } from '../../config/music';
import type { Thought } from '../../config/thoughts';
import { CALL_RULES, type Call } from '../../config/calls';
import { CROSSROADS } from '../../config/endings';
import { FAVOR_MAILS, type Favor } from '../../config/favors';
import type { StoryOrder } from '../../config/orders';
import { NEWS, NEWS_TEMPLATES, type NewsEffect } from '../../config/news';
import { SAVE_KEY } from '../../config/game';
import { DAILY_EVENT_CHANCE, EVENTS, GOALS } from '../../sim/events';
import { fmtMoney, pct } from '../../util/format';
import { esc } from '../../ui/html';
import { LANES, buildGraph, describeEffect, describeLeaf, leaves, type EdgeKind, type Lane, type StoryEdge, type StoryNode } from './model';
import { NODE_H, NODE_W, layout, type Layout } from './layout';
import { holds, loadLive, statusOf, summary, type Live, type NodeStatus } from './live';

const G = buildGraph();

type View = 'graph' | 'random' | 'state' | 'issues';

const st = {
  view: 'graph' as View,
  lanes: new Set<Lane>(LANES.map((l) => l.id)),
  sel: null as string | null,
  q: '',
  live: loadLive() as Live | null,
  cam: { x: 0, y: 0, k: 1 },
};

const ICON: Record<StoryNode['kind'], string> = { chapter: '📖', ending: '🏁', mail: '✉️', beat: '💬', thought: '💭', call: '📞', track: '🎵', favor: '🤝', order: '🛎️' };
const KIND_NAME: Record<StoryNode['kind'], string> = { chapter: 'Chapter', ending: 'Ending', mail: 'Story email', beat: 'Text beat', thought: 'Thought', call: 'Call', track: 'Song', favor: 'Favor', order: 'Story order' };
const EDGE: Record<EdgeKind, { name: string; color: string; hint: string }> = {
  next: { name: 'next', color: '#ff5c93', hint: 'A chapter moves on to the next chapter or an ending' },
  sends: { name: 'sends', color: '#5b9bff', hint: 'An effect sends an email, starts a chat beat or plays a thought (reply, payment, chapter start…)' },
  requires: { name: 'requires', color: '#f5a524', hint: 'The trigger reads what this sets: a flag, a variable, a reply, a payment…' },
  gate: { name: 'gate', color: '#9aa3b5', hint: 'The trigger waits for a chapter (during it, or once it’s done)' },
  objective: { name: 'objective', color: '#3ccf7a', hint: 'Counts towards a chapter objective, which opens what comes next' },
  offers: { name: 'offers', color: '#b18cff', hint: 'A reply is only offered if this holds (doesn’t trigger anything)' },
};
const STATUS_NAME: Record<NodeStatus['status'], string> = { done: 'Done', waiting: 'Waiting for the player', queued: 'Scheduled', ready: 'Fires at the next check', locked: 'Not yet' };

const laneName = (l: Lane) => LANES.find((x) => x.id === l)!.name;
/** A link to a node. `icon: false` when the label already starts with one. */
const go = (id: string, label: string, icon = true) => {
  const n = G.byId.get(id);
  return `<button class="sm-go k-${n?.kind ?? 'x'}" data-go="${esc(id)}">${icon ? `${n ? ICON[n.kind] : '?'} ` : ''}${esc(label)}</button>`;
};
const nodeLabel = (id: string) => G.byId.get(id)?.title ?? id;

// ------------------------------------------------------------------- page

const root = document.getElementById('app')!;
root.innerHTML = `<div class="sm">
  <header class="sm-top">
    <div class="sm-brand"><b>Story map</b><span>Velvet Empire · dev tool</span></div>
    <nav class="sm-tabs" id="tabs"></nav>
    <label class="sm-search"><input id="q" type="search" placeholder="Search keys, subjects, texts…" autocomplete="off" spellcheck="false"/></label>
    <div class="sm-save" id="save"></div>
  </header>
  <div class="sm-body">
    <aside class="sm-side" id="side"></aside>
    <main class="sm-main" id="main"></main>
    <aside class="sm-detail" id="detail"></aside>
  </div>
</div>`;
const $ = (id: string) => document.getElementById(id)!;

function render() {
  renderTop();
  renderSide();
  renderMain();
  renderDetail();
}

function renderTop() {
  const problems = G.issues.filter((i) => i.level !== 'info').length;
  const tab = (v: View, label: string, badge = '') => `<button class="${st.view === v ? 'on' : ''}" data-view="${v}">${label}${badge}</button>`;
  $('tabs').innerHTML =
    tab('graph', 'Storylines') +
    tab('random', 'Random events') +
    tab('state', 'Flags & variables') +
    tab('issues', 'Problems', problems ? ` <em class="bad">${problems}</em>` : ` <em>0</em>`);
  $('save').innerHTML = st.live
    ? `<span class="sm-dot on"></span><span title="As of the game’s last save (06:00 autosave, leaving the game tab, or Start → Power → Save now)">Save: ${esc(summary(st.live))}</span><button data-act="reload" title="Read the save again">↻</button>`
    : `<span class="sm-dot"></span><span>No save in this browser</span><button data-act="reload" title="Read the save again">↻</button>`;
}

// ------------------------------------------------------------------- sidebar

function statuses(): Map<string, NodeStatus> {
  const m = new Map<string, NodeStatus>();
  if (st.live) for (const n of G.nodes) m.set(n.id, statusOf(st.live, n));
  return m;
}

function renderSide() {
  const count = (l: Lane) => G.nodes.filter((n) => n.lane === l).length;
  const lanes = LANES.map(
    (l) => `<label class="sm-lane l-${l.id}" title="${esc(l.hint)}"><input type="checkbox" data-lane="${l.id}"${st.lanes.has(l.id) ? ' checked' : ''}/><i></i><span>${l.name}</span><em>${count(l.id)}</em></label>`,
  ).join('');
  const legend = (Object.keys(EDGE) as EdgeKind[])
    .map((k) => `<li title="${esc(EDGE[k].hint)}"><svg width="34" height="10"><line x1="1" y1="5" x2="33" y2="5" class="e-${k}" stroke="${EDGE[k].color}"/></svg><span><b>${EDGE[k].name}</b> ${esc(EDGE[k].hint)}</span></li>`)
    .join('');
  let save = `<p class="sm-muted">Play the game at <a href="/" target="_blank">/</a> in this browser, then press ↻. The map then shows how far that save has got and what fires next.</p>`;
  if (st.live) {
    const ss = statuses();
    const pick = (s: NodeStatus['status']) => G.nodes.filter((n) => ss.get(n.id)?.status === s);
    const byAt = (a: StoryNode, b: StoryNode) => (ss.get(a.id)!.at ?? 1e12) - (ss.get(b.id)!.at ?? 1e12);
    const row = (n: StoryNode) => `<li>${go(n.id, n.title)}<small>${esc(ss.get(n.id)!.note)}</small></li>`;
    const waiting = pick('waiting').sort(byAt);
    const queued = pick('queued').sort(byAt);
    const ready = pick('ready');
    save = `<div class="sm-next">
      ${waiting.length ? `<h4>Waiting for the player</h4><ul>${waiting.map(row).join('')}</ul>` : ''}
      ${queued.length ? `<h4>Scheduled</h4><ul>${queued.map(row).join('')}</ul>` : ''}
      ${ready.length ? `<h4>Fires at the next check</h4><ul>${ready.map(row).join('')}</ul>` : ''}
      ${waiting.length + queued.length + ready.length ? '' : '<p class="sm-muted">Nothing scripted is pending: every remaining beat is waiting for its trigger.</p>'}
    </div>
    <ul class="sm-slegend">${(['done', 'waiting', 'queued', 'ready', 'locked'] as const).map((s) => `<li><i class="sm-st s-${s}"></i>${STATUS_NAME[s]}</li>`).join('')}</ul>`;
  }
  $('side').innerHTML = `<section><h3>Storylines</h3>${lanes}</section>
    <section><h3>Arrows</h3><ul class="sm-legend">${legend}</ul><p class="sm-muted">Columns run cause → effect: everything a beat needs is to its left. Chips on a node are game-state triggers (day, cash…).</p></section>
    <section><h3>Your save</h3>${save}</section>`;
}

// ------------------------------------------------------------------- main views

let L: Layout | null = null;
const visible = () => G.nodes.filter((n) => st.lanes.has(n.lane));
const relayout = () => {
  L = layout(visible(), G.edges, LANES.map((l) => l.id).filter((l) => st.lanes.has(l)));
};

function renderMain() {
  const main = $('main');
  main.dataset.view = st.view;
  if (st.view === 'graph') {
    if (!main.querySelector('#canvas')) {
      main.innerHTML = `<div class="sm-canvas" id="canvas"><div class="sm-world" id="world"></div>
        <div class="sm-zoom"><button data-act="zoom-in" title="Zoom in">+</button><button data-act="zoom-out" title="Zoom out">−</button><button data-act="fit" title="Fit to screen">⤢</button></div></div>`;
      bindCanvas();
    }
    $('world').innerHTML = graphHtml();
    applyCam();
    return;
  }
  main.innerHTML = st.view === 'random' ? randomHtml() : st.view === 'state' ? stateHtml() : issuesHtml();
}

/** Everything upstream (what it needs) and downstream (what it leads to) of a node. */
function chain(id: string, edges: StoryEdge[]) {
  const walk = (dir: 'up' | 'down') => {
    const seen = new Set<string>();
    const todo = [id];
    while (todo.length) {
      const cur = todo.pop()!;
      for (const e of edges) {
        const [a, b] = dir === 'up' ? [e.to, e.from] : [e.from, e.to];
        if (a === cur && !seen.has(b) && b !== id) {
          seen.add(b);
          todo.push(b);
        }
      }
    }
    return seen;
  };
  return { up: walk('up'), down: walk('down') };
}

function edgePath(e: StoryEdge, L: Layout) {
  const a = L.pos.get(e.from)!;
  const b = L.pos.get(e.to)!;
  const x1 = a.x + NODE_W;
  const y1 = a.y + NODE_H / 2;
  const x2 = b.x;
  const y2 = b.y + NODE_H / 2;
  const dx = x2 > x1 + 10 ? Math.max(50, (x2 - x1) / 2) : 90;
  const p = [x1, y1, x1 + dx, y1, x2 - dx, y2, x2, y2];
  // Midpoint of the cubic, for its label.
  const mx = (p[0] + 3 * p[2] + 3 * p[4] + p[6]) / 8;
  const my = (p[1] + 3 * p[3] + 3 * p[5] + p[7]) / 8;
  return { d: `M${x1} ${y1} C${p[2]} ${p[3]} ${p[4]} ${p[5]} ${x2} ${y2}`, mx, my };
}

function graphHtml(): string {
  if (!L) relayout();
  const lay = L!;
  const nodes = visible();
  const ids = new Set(nodes.map((n) => n.id));
  const edges = G.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  const focus = st.sel && ids.has(st.sel) ? chain(st.sel, edges) : null;
  const inFocus = (id: string) => !focus || id === st.sel || focus.up.has(id) || focus.down.has(id);
  const q = st.q.trim().toLowerCase();
  const ss = statuses();

  const bands = lay.lanes
    .map((b) => `<div class="sm-band l-${b.id}" style="top:${b.top}px;height:${b.height}px;width:${lay.width}px"><span>${laneName(b.id)}</span></div>`)
    .join('');
  const guides = nodes
    .filter((n) => n.kind === 'chapter')
    .map((n) => `<div class="sm-guide" style="left:${lay.pos.get(n.id)!.x - 24}px;height:${lay.height}px"><span>${esc(n.title)}</span></div>`)
    .join('');
  const markers = (Object.keys(EDGE) as EdgeKind[])
    .map((k) => `<marker id="m-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${EDGE[k].color}"/></marker>`)
    .join('');
  let labels = '';
  const paths = edges
    .map((e) => {
      const { d, mx, my } = edgePath(e, lay);
      const upstream = focus && (e.to === st.sel || focus.up.has(e.to)) && (e.from === st.sel || focus.up.has(e.from));
      const downstream = focus && (e.from === st.sel || focus.down.has(e.from)) && (e.to === st.sel || focus.down.has(e.to));
      const cls = !focus ? '' : upstream || downstream ? ' on' : ' dim';
      if (focus && (e.from === st.sel || e.to === st.sel)) labels += `<text x="${mx}" y="${my - 4}" class="sm-elabel">${esc(e.label.length > 60 ? `${e.label.slice(0, 59)}…` : e.label)}</text>`;
      return `<path d="${d}" class="e-${e.kind}${cls}" stroke="${EDGE[e.kind].color}" marker-end="url(#m-${e.kind})"><title>${esc(`${EDGE[e.kind].name}: ${nodeLabel(e.from)} → ${nodeLabel(e.to)}\n${e.label}`)}</title></path>`;
    })
    .join('');
  const cards = nodes
    .map((n) => {
      const p = lay.pos.get(n.id)!;
      const s = ss.get(n.id);
      const hit = q && n.hay.includes(q);
      const cls = [
        `k-${n.kind}`,
        `l-${n.lane}`,
        s ? `s-${s.status}` : '',
        n.id === st.sel ? 'sel' : '',
        focus ? (inFocus(n.id) ? (focus.up.has(n.id) ? 'up' : focus.down.has(n.id) ? 'down' : '') : 'dim') : q ? (hit ? 'hit' : 'dim') : '',
      ].join(' ');
      return `<div class="sm-node ${cls}" style="left:${p.x}px;top:${p.y}px;width:${NODE_W}px;height:${NODE_H}px" data-node="${esc(n.id)}" title="${esc(s ? `${STATUS_NAME[s.status]} — ${s.note}` : n.key)}">
        <div class="sm-n-h"><span>${ICON[n.kind]}</span><b>${esc(n.title)}</b></div>
        <small>${esc(n.sub)}</small>
        ${n.chips.length ? `<div class="sm-chips">${n.chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div>` : ''}
        ${s ? `<i class="sm-st s-${s.status}"></i>` : ''}
      </div>`;
    })
    .join('');
  return `${bands}${guides}<svg class="sm-edges" width="${lay.width}" height="${lay.height}"><defs>${markers}</defs>${paths}${labels}</svg>${cards}`;
}

// ---- camera

function applyCam() {
  const w = document.getElementById('world');
  if (w) w.style.transform = `translate(${st.cam.x}px, ${st.cam.y}px) scale(${st.cam.k})`;
}
function fit() {
  const c = document.getElementById('canvas');
  if (!c || !L) return;
  const k = Math.max(0.2, Math.min(1, (c.clientWidth - 40) / L.width, (c.clientHeight - 40) / L.height));
  st.cam = { k, x: Math.max(20, (c.clientWidth - L.width * k) / 2), y: 20 };
  applyCam();
}
/** The starting view: readable text, the start of the story at the left (⤢ fits everything). */
function home() {
  const c = document.getElementById('canvas');
  if (!c || !L) return;
  const k = Math.max(0.85, Math.min(1, (c.clientHeight - 40) / L.height));
  st.cam = { k, x: 16, y: 16 };
  applyCam();
}
function zoomAt(f: number, cx: number, cy: number) {
  const k = Math.max(0.15, Math.min(2.5, st.cam.k * f));
  st.cam.x = cx - ((cx - st.cam.x) * k) / st.cam.k;
  st.cam.y = cy - ((cy - st.cam.y) * k) / st.cam.k;
  st.cam.k = k;
  applyCam();
}
function centerOn(id: string) {
  const c = document.getElementById('canvas');
  const p = L?.pos.get(id);
  if (!c || !p) return;
  st.cam.k = Math.max(st.cam.k, 0.7);
  st.cam.x = c.clientWidth / 2 - (p.x + NODE_W / 2) * st.cam.k;
  st.cam.y = c.clientHeight / 2 - (p.y + NODE_H / 2) * st.cam.k;
  applyCam();
}

function bindCanvas() {
  const c = $('canvas');
  let drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
  c.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.sm-zoom')) return;
    drag = { x: e.clientX, y: e.clientY, cx: st.cam.x, cy: st.cam.y, moved: false };
    c.setPointerCapture(e.pointerId);
  });
  c.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    c.classList.add('panning');
    st.cam.x = drag.cx + dx;
    st.cam.y = drag.cy + dy;
    applyCam();
  });
  c.addEventListener('pointerup', (e) => {
    const d = drag;
    drag = null;
    c.classList.remove('panning');
    if (!d || d.moved) return;
    // A click: on a node selects it, on the background clears the selection.
    c.releasePointerCapture(e.pointerId);
    const hit = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el instanceof HTMLElement && el.dataset.node) as HTMLElement | undefined;
    select(hit?.dataset.node ?? null, false);
  });
  c.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    },
    { passive: false },
  );
}

function select(id: string | null, center: boolean) {
  st.sel = id;
  if (id && st.view !== 'graph') st.view = 'graph';
  const n = id ? G.byId.get(id) : null;
  if (n && !st.lanes.has(n.lane)) {
    st.lanes.add(n.lane);
    relayout();
  }
  render();
  if (id && center) centerOn(id);
}

// ---- other views

function newsEffect(e: NewsEffect): string {
  if (e.kind === 'celebCandidate') return `celebrity on Hirewire for ${NEWS.celebDays} days`;
  if ('amount' in e) return `${e.kind} ${e.amount >= 0 ? '+' : ''}${e.amount}`;
  return `${e.kind} ×${e.mult}`;
}

function randomHtml(): string {
  const total = NEWS_TEMPLATES.reduce((a, n) => a + n.weight, 0);
  const span = (r?: [number, number]) => (r ? (r[0] === r[1] ? `${r[0]} d` : `${r[0]}–${r[1]} d`) : '—');
  const news = NEWS_TEMPLATES.map(
    (n) => `<tr><td><code>${esc(n.id)}</code></td><td>${esc(n.category)}</td><td class="num">${pct(n.weight / total)}</td><td>${esc(n.where)}</td><td>${span(n.leadDays)}</td><td>${span(n.days)}</td>
      <td>${n.effects.length ? esc(n.effects.map(newsEffect).join(', ')) : '<span class="sm-muted">colour only</span>'}</td><td>${n.label ? esc(n.label) : ''}</td><td class="sm-muted">${esc(n.headlines[0] ?? '')}</td></tr>`,
  ).join('');
  const evTotal = EVENTS.reduce((a, e) => a + e.weight, 0);
  const daily = EVENTS.map((e) => `<tr><td><code>${esc(e.id)}</code></td><td class="num">${pct(e.weight / evTotal)}</td></tr>`).join('');
  const goals = GOALS.map((g) => `<tr><td><code>${esc(g.id)}</code></td><td>${esc(g.text)}</td><td>${CHAPTERS.some((c) => c.objectives.some((o) => JSON.stringify(o.done).includes(`"goal":"${g.id}"`))) ? 'Story objective' : ''}</td></tr>`).join('');
  return `<div class="sm-page">
    <h2>The Nightly Herald <small>config/news.ts · sim/news.ts</small></h2>
    <p>Each hour from 07:00 to 22:00 a story drops with a ${pct(NEWS.perHour)} chance (≈ ${(NEWS.perHour * 15).toFixed(1)} a day), at most ${NEWS.maxPerDay} a day. ${pct(NEWS.operatingBias)} are set in a city where you run venues. Stories with effects raise a toast; police operations are announced days ahead.</p>
    <table class="sm-table"><thead><tr><th>Template</th><th>Desk</th><th>Odds</th><th>Where</th><th>Announced</th><th>Lasts</th><th>Effects</th><th>Chip</th><th>Sample headline</th></tr></thead><tbody>${news}</tbody></table>
    <h2>Daily events <small>sim/events.ts</small></h2>
    <p>At 09:00 there’s a ${pct(DAILY_EVENT_CHANCE)} chance of one event, picked by weight. If it can’t apply (no unhappy companion, no open venue…) another is tried, up to 3 times.</p>
    <table class="sm-table narrow"><thead><tr><th>Event</th><th>Odds</th></tr></thead><tbody>${daily}</tbody></table>
    <h2>Goals <small>sim/events.ts</small></h2>
    <p>Checked every hour; each completes once and shows as an achievement.</p>
    <table class="sm-table"><thead><tr><th>Goal</th><th>Text</th><th>Used by</th></tr></thead><tbody>${goals}</tbody></table>
    <h2>Wife’s small talk <small>config/home.ts CHATTER</small></h2>
    <p>${CHATTER.length} lines. Each waking hour (${WIFE.awakeFrom}:00–${WIFE.awakeTo}:00) with nothing else going on there’s a ${pct(WIFE.chatterPerHour)} chance of one, at least ${WIFE.quietMinutes} min after her last conversation. Story beats wait ${WIFE.beatGapMinutes} min after a conversation.</p>
    <details><summary>All lines</summary><ul class="sm-lines">${CHATTER.map((c) => `<li>${c.map(esc).join(' <span class="sm-muted">/</span> ')}</li>`).join('')}</ul></details>
    <h2>Junk mail <small>config/story.ts PROMOS</small></h2>
    <p>${PROMOS.length} promos. Each hour from 07:00 to 23:00 there’s a ${pct(MAIL.promoPerHour)} chance of one in the Promotions tab. Staff requests (a raise…) answer themselves after ${MAIL.decisionDays} days.</p>
    <details><summary>All promos</summary><ul class="sm-lines">${PROMOS.map(([from, , subject]) => `<li><b>${esc(from)}</b> — ${esc(subject)}</li>`).join('')}</ul></details>
  </div>`;
}

function stateHtml(): string {
  const q = st.q.trim().toLowerCase();
  const s = st.live?.state;
  const value = (type: string, name: string) => {
    if (!s) return '';
    if (type === 'flag') return (s.flags ?? []).includes(name) ? '<b class="sm-yes">set</b>' : '<span class="sm-muted">not set</span>';
    if (type === 'var') return `<b>${s.vars?.[name] ?? 0}</b>`;
    return `<b>${Math.round(s.plot?.trust[name] ?? 0)}</b>`;
  };
  const rows = G.state
    .filter((u) => !q || u.name.includes(q) || u.setters.concat(u.readers as never[]).some((x) => x.node.includes(q)))
    .map(
      (u) => `<tr><td><span class="sm-type t-${u.type}">${u.type}</span></td><td><code>${esc(u.name)}</code></td>${s ? `<td>${value(u.type, u.name)}</td>` : ''}
      <td>${u.setters.map((x) => `<div>${go(x.node, nodeLabel(x.node))} <small>${esc(x.ctx)}${x.detail ? ` · ${esc(x.detail)}` : ''}</small></div>`).join('') || '<span class="sm-warn">nothing sets it</span>'}</td>
      <td>${u.readers.map((x) => `<div>${x.node.startsWith('rel:') ? `<span class="sm-go">🤝 ${esc(x.node.slice(4))}</span>` : go(x.node, nodeLabel(x.node))} <small>${esc(x.detail)}${x.ctx === 'trigger' ? '' : ` · ${esc(x.ctx)}`}</small></div>`).join('') || '<span class="sm-muted">nothing reads it</span>'}</td></tr>`,
    )
    .join('');
  return `<div class="sm-page">
    <h2>Flags, variables and trust</h2>
    <p>Everything the story remembers, who changes it and whose trigger reads it. Flags are set by effects (<code>{ kind: 'flag' }</code>) and read by <code>{ flag }</code> conditions.</p>
    <table class="sm-table"><thead><tr><th>Type</th><th>Name</th>${s ? '<th>In your save</th>' : ''}<th>Set / changed by</th><th>Read by</th></tr></thead><tbody>${rows}</tbody></table>
  </div>`;
}

function issuesHtml(): string {
  const icon = { error: '⛔', warn: '⚠️', info: 'ℹ️' };
  const rows = G.issues.map((i) => `<li class="lv-${i.level}"><span>${icon[i.level]}</span><p>${esc(i.text)}</p>${i.node ? go(i.node, 'Show') : ''}</li>`).join('');
  return `<div class="sm-page">
    <h2>Problems in the story config</h2>
    <p>Broken references are errors; beats that can never happen are warnings; loose ends are notes.</p>
    ${rows ? `<ul class="sm-issues">${rows}</ul>` : '<p>No problems found. 🎉</p>'}
  </div>`;
}

// ------------------------------------------------------------------- detail panel

function condHtml(c: Cond): string {
  const v = holds(st.live, c);
  const mark = v === null ? '' : `<i class="sm-ok ${v ? 'y' : 'n'}" title="${v ? 'Holds in your save' : 'Doesn’t hold in your save'}">${v ? '✓' : '✗'}</i>`;
  if ('all' in c) return `<div class="sm-cond">${mark}<b>All of</b><ul>${c.all.map((x) => `<li>${condHtml(x)}</li>`).join('')}</ul></div>`;
  if ('any' in c) return `<div class="sm-cond">${mark}<b>Any of</b><ul>${c.any.map((x) => `<li>${condHtml(x)}</li>`).join('')}</ul></div>`;
  if ('not' in c) return `<div class="sm-cond">${mark}<b>Not</b><ul><li>${condHtml(c.not)}</li></ul></div>`;
  return `<span class="sm-leaf">${mark}${esc(describeLeaf(c))}</span>`;
}

function fxHtml(list: StoryEffect[] | undefined): string {
  if (!list?.length) return '<p class="sm-muted">No effects.</p>';
  return `<ul class="sm-fx">${list
    .map((e) => {
      const to = e.kind === 'email' ? `mail:${e.key}` : e.kind === 'text' ? `beat:${e.key}` : e.kind === 'think' ? `thought:${e.key}` : null;
      return `<li>${to ? go(to, describeEffect(e), false) : esc(describeEffect(e))}</li>`;
    })
    .join('')}</ul>`;
}

const sec = (title: string, body: string) => `<section><h4>${title}</h4>${body}</section>`;

function edgeList(list: StoryEdge[], side: 'from' | 'to'): string {
  if (!list.length) return '<p class="sm-muted">Nothing.</p>';
  return `<ul class="sm-links">${list
    .map((e) => `<li>${go(e[side], nodeLabel(e[side]))}<span class="sm-ek" style="--c:${EDGE[e.kind].color}">${EDGE[e.kind].name}</span><small>${esc(e.label)}</small></li>`)
    .join('')}</ul>`;
}

function renderDetail() {
  const el = $('detail');
  const n = st.sel ? G.byId.get(st.sel) : null;
  if (!n) {
    const errors = G.issues.filter((i) => i.level === 'error').length;
    const warns = G.issues.filter((i) => i.level === 'warn').length;
    el.innerHTML = `<div class="sm-d-empty">
      <h3>${G.nodes.length} scripted beats · ${G.edges.length} links</h3>
      <ul>${LANES.map((l) => `<li><i class="sm-sw l-${l.id}"></i>${l.name}: ${G.nodes.filter((n) => n.lane === l.id).length}</li>`).join('')}</ul>
      <p>Click a beat to see its trigger, what it does and what it leads to. Everything it needs lights up on the left, everything it causes on the right.</p>
      <p>Drag to pan, scroll to zoom, <kbd>Esc</kbd> to clear.</p>
      ${errors + warns ? `<p><button class="sm-go" data-view="issues">${errors ? `⛔ ${errors} errors` : ''}${errors && warns ? ' · ' : ''}${warns ? `⚠️ ${warns} warnings` : ''}</button> in the story config.</p>` : ''}
    </div>`;
    return;
  }
  const s = st.live ? statusOf(st.live, n) : null;
  const inE = G.edges.filter((e) => e.to === n.id);
  const outE = G.edges.filter((e) => e.from === n.id);
  const started = inE.filter((e) => e.kind === 'sends' || e.kind === 'next');
  let trigger: string;
  if (n.when) trigger = condHtml(n.when);
  else if (n.kind === 'chapter' && n.key === CHAPTERS[0]?.id) trigger = '<p>The story starts here, on a new game.</p>';
  else if (started.length) trigger = `<p>No trigger of its own. Started by:</p>${edgeList(started, 'from')}`;
  else trigger = '<p class="sm-warn">No trigger, and nothing starts it.</p>';
  el.innerHTML = `<div class="sm-d">
    <button class="sm-x" data-act="clear" title="Close (Esc)">✕</button>
    <div class="sm-d-h"><span class="sm-d-i">${ICON[n.kind]}</span><div><h3>${esc(n.title)}</h3><small>${KIND_NAME[n.kind]} · ${laneName(n.lane)} · <code>${esc(n.key)}</code> · ${n.file}</small></div></div>
    ${s ? `<div class="sm-pill s-${s.status}"><i class="sm-st s-${s.status}"></i><b>${STATUS_NAME[s.status]}</b><span>${esc(s.note)}</span></div>` : ''}
    ${sec(n.kind === 'chapter' || n.kind === 'ending' ? 'How it’s reached' : 'Trigger', trigger)}
    ${kindDetail(n)}
    ${sec('Needs (incoming)', edgeList(inE, 'from'))}
    ${sec('Leads to (outgoing)', edgeList(outE, 'to'))}
  </div>`;
}

/** An email's text; paragraphs that are only there sometimes say when. */
function bodyHtml(m: StoryMail): string {
  return mailParts(m.body)
    .map((x) => (x.if ? `<div class="sm-reply"><div class="sm-if">If ${condHtml(x.if)}</div><pre>${esc(x.text)}</pre></div>` : `<pre>${esc(x.text)}</pre>`))
    .join('');
}

function kindDetail(n: StoryNode): string {
  const s = st.live?.state;
  switch (n.kind) {
    case 'mail': {
      const m = n.src as StoryMail;
      const got = s?.mail?.find((x) => x.key === m.key);
      const chose = got?.replied !== undefined ? (got.replies?.[got.replied]?.t ?? got.replied) : undefined;
      const replies = (m.replies ?? [])
        .map(
          (r, i) => `<div class="sm-reply${chose === i ? ' chosen' : ''}"><b>#${i} “${esc(r.label)}”</b>${chose === i ? ' <em>your choice</em>' : ''}
          ${r.text ? `<q>${esc(r.text)}</q>` : '<p class="sm-muted">(no reply sent)</p>'}
          ${r.if ? `<div class="sm-if">Offered only if ${condHtml(r.if)}</div>` : ''}${fxHtml(r.effects)}</div>`,
        )
        .join('');
      const pay = m.payment
        ? sec(
            'Payment request',
            `<p>${fmtMoney(m.payment.amount)} to <b>${esc(STORY_PAYEES[m.payment.payee]?.name ?? m.payment.payee)}</b> within ${m.payment.dueDays} days. Paying through the bank answers the email.</p>
            <h5>If paid</h5>${fxHtml(m.payment.onPaid)}<h5>If missed</h5>${fxHtml(m.payment.onMissed)}`,
          )
        : '';
      return `${sec('Email', `<p><b>${esc(m.subject)}</b><br><span class="sm-muted">Labels: ${esc((m.labels ?? []).join(', ') || '—')} · tab ${esc(m.tab ?? 'primary')}${m.attachments?.length ? ` · 📎 ${esc(m.attachments.join(', '))}` : ''}</span></p><details><summary>Body</summary>${bodyHtml(m)}</details>`)}
        ${m.onArrive?.length ? sec('When it arrives', fxHtml(m.onArrive)) : ''}
        ${m.replies?.length ? sec(`Replies${m.replyDays ? ` · no answer in ${m.replyDays} d → the last one is chosen` : ''}`, replies) : ''}
        ${pay}`;
    }
    case 'beat': {
      const b = n.src as HomeBeat;
      const who = chatOfBeat(b.id);
      const ans = s && chatState(s, who)?.answers[b.id];
      const replies = (b.replies ?? [])
        .map(
          (r, i) => `<div class="sm-reply${ans === i ? ' chosen' : ''}"><b>#${i} “${esc(r.label)}”</b>${ans === i ? ' <em>your choice</em>' : ''}<q>${esc(r.text)}</q>
          ${r.answer?.length ? `<p class="sm-her">${r.answer.map(esc).join('<br>')}</p>` : ''}${r.if ? `<div class="sm-if">Offered only if ${condHtml(r.if)}</div>` : ''}${fxHtml(r.effects)}</div>`,
        )
        .join('');
      return `${sec('She texts', `<p class="sm-her">${b.texts.map(esc).join('<br>')}</p>`)}
        ${b.onArrive?.length ? sec('When it starts', fxHtml(b.onArrive)) : ''}
        ${b.replies?.length ? sec(`Your answers · she waits ${b.replyHours ?? (who === 'ruby' ? RUBY : WIFE).replyHours} h`, replies) : ''}
        ${b.noReply ? sec(`No answer${ans === -1 ? ' <em>what happened</em>' : ''}`, `${b.noReply.answer?.length ? `<p class="sm-her">${b.noReply.answer.map(esc).join('<br>')}</p>` : ''}${fxHtml(b.noReply.effects)}`) : ''}`;
    }
    case 'chapter': {
      const ch = n.src as Chapter;
      const res = s?.plot?.objectives ?? {};
      const objs = ch.objectives
        .map(
          (o) => `<div class="sm-obj ${res[o.id] ?? ''}"><b>${res[o.id] === 'done' ? '☑' : res[o.id] === 'failed' ? '☒' : '☐'} ${esc(o.text)}</b>${o.optional ? ' <em>optional</em>' : ''} <code>${esc(o.id)}</code>
          <div class="sm-if">Done when ${condHtml(o.done)}</div>${o.fail ? `<div class="sm-if">Fails when ${condHtml(o.fail)}</div>` : ''}</div>`,
        )
        .join('');
      const next = ch.next
        .map((r) =>
          r.crossroads
            ? `<li>${r.if ? `If ${condHtml(r.if)}` : 'Otherwise'} → the Crossroads: ${CROSSROADS.map(
                (x) => `<div class="sm-reply"><b>${esc(x.label)}</b>${x.earned ? ` — offered if ${condHtml(x.earned)}` : ' — always offered'}<ul>${x.endings
                  .map((e) => `<li>${e.if ? `If ${condHtml(e.if)}` : 'Otherwise'} → ${go(`ending:${e.ending}`, nodeLabel(`ending:${e.ending}`))}</li>`)
                  .join('')}</ul>${x.at === 'deadline' ? '<p class="sm-muted">Plays out at the chapter’s deadline.</p>' : ''}${x.onChoose?.length ? fxHtml(x.onChoose) : ''}</div>`,
              ).join('')}</li>`
            : `<li>${r.if ? `If ${condHtml(r.if)}` : 'Otherwise'} → ${r.chapter ? go(`chapter:${r.chapter}`, nodeLabel(`chapter:${r.chapter}`)) : go(`ending:${r.ending}`, nodeLabel(`ending:${r.ending}`))}</li>`,
        )
        .join('');
      return `${sec('Blurb', `<p>${esc(ch.blurb)}</p>`)}
        ${ch.onStart?.length ? sec('When it starts', fxHtml(ch.onStart)) : ''}
        ${sec('Objectives · the chapter ends when every required one is done or failed', objs)}
        ${sec('Then (first rule that holds)', `<ol class="sm-next-rules">${next}</ol>`)}`;
    }
    case 'ending': {
      const e = n.src as Ending;
      const versions = (e.variants ?? []).map((v) => `<div class="sm-reply"><b>${esc(v.id)}</b><div class="sm-if">If ${condHtml(v.if)}</div>${v.text ? `<p>${esc(v.text)}</p>` : ''}${v.herald ? `<p class="sm-muted">📰 ${esc(v.herald.headline)}</p>` : ''}</div>`).join('');
      return `${sec('Text', `<p>${esc(e.text)}</p>`)}${versions ? sec('Other ways it can have gone · the first that holds', versions) : ''}${e.email ? sec('Email', go(`mail:${e.email}`, nodeLabel(`mail:${e.email}`))) : ''}`;
    }
    case 'call': {
      const c = n.src as Call;
      const said = c.choices
        .map(
          (ch, i) =>
            `<div class="sm-reply">${ch.if ? `<div class="sm-if">Offered if ${condHtml(ch.if)}</div>` : ''}<b>#${i} ${esc(ch.label)}</b> — “${esc(ch.say)}”${ch.reply?.length ? `<p class="sm-think">${ch.reply.map(esc).join('<br>')}</p>` : ''}${ch.effects?.length ? fxHtml(ch.effects) : ''}</div>`,
        )
        .join('');
      return `${sec(`${c.from === 'wife' ? 'Your wife' : esc(c.from)} says · one subtitle per line`, `<p class="sm-think">${c.lines.map(esc).join('<br>')}</p>`)}
        ${sec(`Your answer · ${c.seconds ?? CALL_RULES.answerSeconds} s${c.mustAnswer ? ' · can’t be declined' : ''}`, said)}
        ${sec('Said nothing', `${c.silence?.reply?.length ? `<p class="sm-think">${c.silence.reply.map(esc).join('<br>')}</p>` : ''}${fxHtml(c.silence?.effects ?? [])}`)}
        ${c.missed?.effects?.length ? sec('Declined or missed', fxHtml(c.missed.effects)) : ''}`;
    }
    case 'order': {
      const o = n.src as StoryOrder;
      return `${sec('Message', `<p>“${esc(o.text)}” — ${esc(o.handle)}</p><p class="sm-muted">${fmtMoney(o.budget)} for ${o.durationH} h at ${esc(o.place)}, the next day at ${o.hour}:00 · gives up after ${o.answerHours} h</p>`)}
        ${sec('When it arrives', fxHtml(o.onArrive ?? []))}${sec('Accept & book', fxHtml(o.onAccept ?? []))}${sec('Decline', fxHtml(o.onDecline ?? []))}${sec('Never answered', fxHtml(o.onExpire ?? []))}`;
    }
    case 'thought': {
      const th = n.src as Thought;
      return `${sec('He thinks · one subtitle per line', `<p class="sm-think">${th.lines.map(esc).join('<br>')}</p>`)}
        ${th.onPlay?.length ? sec('When it plays', fxHtml(th.onPlay)) : ''}`;
    }
    case 'track': {
      const tr = n.src as Track;
      return sec('Song', `<p>File <code>src/music/${esc(tr.file)}</code>${tr.hint ? ` · shown while locked: “${esc(tr.hint)}”` : ''}</p>`);
    }
    case 'favor': {
      const f = n.src as Favor;
      const cost = [f.trust ? `trust −${f.trust}` : '', f.cheaper ? `only −${f.cheaper.trust} once ${leaves(f.cheaper.if).map(describeLeaf).join(', ')}` : '', f.cash ? fmtMoney(f.cash) : '', f.owe ? `you owe them (called in after ${f.owe.afterHours} h)` : '', f.reply.payment ? 'a loan to pay back' : '']
        .filter(Boolean)
        .join(' · ');
      const bodies =
        typeof f.reply.body === 'string'
          ? `<pre>${esc(f.reply.body)}</pre>`
          : f.reply.body.map((b) => `<div class="sm-reply">${b.when ? `<div class="sm-if">If ${condHtml(b.when)}</div>` : '<div class="sm-if">Otherwise</div>'}<pre>${esc(b.text)}</pre></div>`).join('');
      const pay = f.reply.payment
        ? sec('Loan', `<p>${fmtMoney(f.reply.payment.amount)} back within ${f.reply.payment.dueDays} days.</p><h5>If paid</h5>${fxHtml(f.reply.payment.onPaid)}<h5>If missed</h5>${fxHtml(f.reply.payment.onMissed)}`)
        : '';
      const m = f.owe ? FAVOR_MAILS.find((x) => x.key === f.owe!.email) : undefined;
      const callIn = m
        ? sec(
            `Called in: “${esc(m.subject)}”${m.replyDays ? ` · no answer in ${m.replyDays} d → the last reply` : ''}`,
            `<details><summary>Body</summary>${bodyHtml(m)}</details>${(m.replies ?? []).map((r, i) => `<div class="sm-reply"><b>#${i} “${esc(r.label)}”</b><q>${esc(r.text)}</q>${fxHtml(r.effects)}</div>`).join('')}${
              m.payment ? `<p>${fmtMoney(m.payment.amount)} within ${m.payment.dueDays} days.</p><h5>If paid</h5>${fxHtml(m.payment.onPaid)}<h5>If missed</h5>${fxHtml(m.payment.onMissed)}` : ''
            }`,
          )
        : '';
      return `${sec('What it does', `<p>${esc(f.desc)}</p><p class="sm-muted">${f.minTrust !== undefined ? `Needs trust ≥ ${f.minTrust}` : 'Any trust'} · costs ${esc(cost || 'nothing')} · again after ${f.cooldownDays} d · rivals (hostile arrows) lose trust</p>`)}
        ${sec('When asked', fxHtml(f.effects))}
        ${sec(`Their answer: “${esc(f.reply.subject)}”`, bodies)}
        ${pay}${callIn}`;
    }
  }
}

// ------------------------------------------------------------------- events

document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const goEl = t.closest<HTMLElement>('[data-go]');
  if (goEl) {
    select(goEl.dataset.go!, true);
    return;
  }
  const v = t.closest<HTMLElement>('[data-view]');
  if (v) {
    st.view = v.dataset.view as View;
    render();
    if (st.view === 'graph') st.sel ? centerOn(st.sel) : home();
    return;
  }
  const a = t.closest<HTMLElement>('[data-act]')?.dataset.act;
  const c = document.getElementById('canvas');
  if (a === 'fit') fit();
  else if (a === 'zoom-in' && c) zoomAt(1.25, c.clientWidth / 2, c.clientHeight / 2);
  else if (a === 'zoom-out' && c) zoomAt(0.8, c.clientWidth / 2, c.clientHeight / 2);
  else if (a === 'clear') select(null, false);
  else if (a === 'reload') {
    st.live = loadLive();
    render();
  }
});

document.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement;
  const lane = el.dataset.lane as Lane | undefined;
  if (!lane) return;
  if (el.checked) st.lanes.add(lane);
  else st.lanes.delete(lane);
  if (st.sel && !st.lanes.has(G.byId.get(st.sel)!.lane)) st.sel = null;
  relayout();
  render();
  home();
});

const search = $('q') as HTMLInputElement;
search.addEventListener('input', () => {
  st.q = search.value;
  renderMain();
});
search.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const q = st.q.trim().toLowerCase();
  const hit = q && visible().find((n) => n.hay.includes(q));
  if (hit) select(hit.id, true);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && st.sel) select(null, false);
});

// The game saves to localStorage; another tab writing it fires `storage` here.
window.addEventListener('storage', (e) => {
  if (e.key !== SAVE_KEY) return;
  st.live = loadLive();
  render();
});

relayout();
render();
home();
