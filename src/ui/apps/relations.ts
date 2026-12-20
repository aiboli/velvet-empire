import { WIFE } from '../../config/home';
import { CITIES } from '../../config/cities';
import { trustLabel } from '../../config/plot';
import { STORY } from '../../config/story';
import { FAVORS, FAVOR_RULES, FAVOR_TEMPLATES, PERKS, type Favor } from '../../config/favors';
import type { Tie } from '../../config/relationships';
import { t, tx } from '../../i18n';
import type { Game } from '../../sim/game';
import { WIFE_CONTACT, bondOf, isMet, knownTies, metPeople, person, trustOf, type Person } from '../../sim/relations';
import { activePerks, debtTo, effectCity, favorStatus, favorTrust, favorsOf, favorsReady, openDebts, rivalsOf, warnedRaids } from '../../sim/favors';
import { chatState } from '../../sim/chats';
import type { ChatId, FavorState } from '../../sim/types';
import { dayOf, fmtMoney, fmtTime } from '../../util/format';
import { act, confirmBtn, esc } from '../html';
import { I } from '../icons';
import { isMobile, isSideways } from '../mobile';
import { PORTRAITS } from '../portraits';
import type { Ctx, UIState } from '../state';

/**
 * Relationships — a graph view of the people in your story (config/relationships.ts). You sit in
 * the middle; everyone you've met sits around you at a fixed spot, so the map fills in as the
 * story goes. Your line to each person is coloured by their trust in you; dashed arrows between
 * them are the connections you've learned about. Click someone for their profile and history.
 *
 * A gold star on someone means they'd do you a favor right now; an IOU tag means you owe them one.
 * Favors are asked from their profile (config/favors.ts).
 *
 * Lines are SVG in a 1000×620 box; people and labels are HTML laid over it at the same
 * proportions (the canvas keeps the box's aspect ratio), so text stays crisp and readable.
 * Names sit on the outside of the ring and arrows bow through the open middle, so labels and
 * lines don't fight for the same space.
 *
 * On a phone held upright the box is taller than it is wide (TALL): names go above or below
 * people instead of beside them, and only names are written on the map. The rest is a tap away.
 */

interface Box {
  W: number;
  H: number;
  /** Where you are. */
  CX: number;
  CY: number;
  /** The ring's radii. */
  RX: number;
  RY: number;
  tall?: boolean;
}
const WIDE: Box = { W: 1000, H: 620, CX: 500, CY: 312, RX: 272, RY: 190 };
const TALL: Box = { W: 600, H: 650, CX: 300, CY: 320, RX: 214, RY: 232, tall: true };
/** The box the map is being drawn in (set at the start of each render). */
let box = WIDE;
/** Arrows between two people stay at least this far from you in the middle. */
const CLEAR_YOU = 92;
/** Arrow labels keep clear of: you (radius), anyone's avatar (radius), each other (half box). */
const LABEL_CLEAR_YOU = 122;
const LABEL_CLEAR_AV = 58;
const LABEL_HALF = { x: 78, y: 20 };
/** Lines stop this far from a person's centre (avatars are at most 30px across the radius). */
const TRIM = 36;
const TRIM_YOU = 42;

const TIE_COLOR = { friendly: '#5fd394', neutral: '#a3abc2', hostile: '#ff7a6b' } as const;

const stamp = (m: number) => t('Day {day} · {time}', { day: dayOf(m), time: fmtTime(m) });
const pctX = (x: number) => `${((x / box.W) * 100).toFixed(2)}%`;
const pctY = (y: number) => `${((y / box.H) * 100).toFixed(2)}%`;

/** Someone's name as shown: a real name as is, a label (“Wife”) translated, then any emoji. */
export function personName(p: Person): string {
  return `${p.isLabel ? t(p.name) : p.name}${p.emoji ? ` ${p.emoji}` : ''}`;
}

const roleOf = (p: Person) => (p.role ? t(p.role, { company: WIFE.company }) : '');

/** One or two letters for the avatar: first and last word, titles left out. */
function mono(p: Person): string {
  if (p.isLabel) return p.emoji || p.name.slice(0, 1);
  const words = p.name.replace(/^(Det|Dr|Mr|Mrs|Ms)\.?\s+|^The\s+/i, '').split(/\s+/).filter(Boolean);
  if (words.length < 2) return (words[0] ?? '?').slice(0, 1).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/** What goes in someone's avatar: their face if you know what they look like, else their initials. */
const face = (p: Person) => (PORTRAITS[p.id] ? `<img class="rel-pic" src="${PORTRAITS[p.id]}" alt="" draggable="false">` : esc(mono(p)));

interface Standing {
  /** CSS class of the line and pill: a trust tier, or `family`. */
  cls: string;
  /** Pill text: what they are to you, and/or how much they trust you. */
  pill: string;
  trust: number | null;
}

function standing(game: Game, p: Person): Standing {
  const bond = bondOf(game, p.id);
  const trust = trustOf(game, p.id);
  if (trust === null) return { cls: 'family', pill: bond ? t(bond) : '', trust };
  const [tier, cls] = trustLabel(trust);
  return { cls, pill: bond ? t('{bond} · {trust}', { bond: t(bond), trust: t(tier) }) : t(tier), trust };
}

/** True when someone new or a new connection hasn't been looked at yet (the icon's dot). */
export function relHasNews(game: Game): boolean {
  const r = game.state.relations;
  if (!r) return false;
  return Object.values(r.met).some((m) => m > r.seen) || Object.values(r.ties).some((m) => m > r.seen);
}

// ------------------------------------------------------------------ geometry

interface Pt {
  x: number;
  y: number;
}

const spot = (p: Person): Pt => {
  const a = (p.angle * Math.PI) / 180;
  return { x: box.CX + Math.sin(a) * box.RX, y: box.CY - Math.cos(a) * box.RY };
};

function toward(a: Pt, b: Pt, d: number): Pt {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: a.x + ((b.x - a.x) / l) * d, y: a.y + ((b.y - a.y) / l) * d };
}

const f = (n: number) => n.toFixed(1);

/** Which side of the avatar a name goes: always away from you, so names stay out of the middle. */
function side(angle: number): string {
  const a = ((angle % 360) + 360) % 360;
  if (box.tall) return a < 60 || a >= 300 ? 'lab-top' : 'lab-bottom';
  if (a < 22.5 || a >= 337.5) return 'lab-top';
  if (a < 157.5) return 'lab-right';
  if (a < 202.5) return 'lab-bottom';
  return 'lab-left';
}

/**
 * A connection's curve: bowed in towards the open middle of the map (where no names are),
 * but never close enough to cover you; trimmed so the arrowhead clears the avatar.
 */
function tieCurve(a: Pt, b: Pt): { d: string; at: (t: number) => Pt } {
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  let dx = box.CX - m.x;
  let dy = box.CY - m.y;
  const l = Math.hypot(dx, dy);
  // The curve's midpoint moves half the bend: keep it CLEAR_YOU away from the centre.
  let bend = Math.min(0.2 * Math.hypot(b.x - a.x, b.y - a.y), Math.max(0, (l - CLEAR_YOU) * 2));
  if (l < 1) {
    // Straight through the middle: bow sideways instead.
    dx = -(b.y - a.y);
    dy = b.x - a.x;
    bend = CLEAR_YOU * 2;
  }
  const n = Math.hypot(dx, dy) || 1;
  const c = { x: m.x + (dx / n) * bend, y: m.y + (dy / n) * bend };
  const a2 = toward(a, c, TRIM);
  const b2 = toward(b, c, TRIM + 4);
  const at = (t: number) => {
    const u = 1 - t;
    return { x: u * u * a2.x + 2 * u * t * c.x + t * t * b2.x, y: u * u * a2.y + 2 * u * t * c.y + t * t * b2.y };
  };
  return { d: `M${f(a2.x)} ${f(a2.y)}Q${f(c.x)} ${f(c.y)} ${f(b2.x)} ${f(b2.y)}`, at };
}

/** Where on its arrow a label goes: as near the middle as possible, clear of you, avatars and other labels. */
function labelSpot(at: (t: number) => Pt, avatars: Pt[], taken: Pt[]): Pt {
  let best = at(0.5);
  let bestHits = Infinity;
  for (const t of [0.5, 0.42, 0.58, 0.34, 0.66, 0.27, 0.73]) {
    const p = at(t);
    let hits = 0;
    if (Math.hypot(p.x - box.CX, p.y - box.CY) < LABEL_CLEAR_YOU) hits += 2;
    for (const q of avatars) if (Math.hypot(p.x - q.x, p.y - q.y) < LABEL_CLEAR_AV) hits++;
    for (const q of taken) if (Math.abs(p.x - q.x) < LABEL_HALF.x * 2 && Math.abs(p.y - q.y) < LABEL_HALF.y * 2) hits++;
    if (hits < bestHits) {
      best = p;
      bestHits = hits;
    }
    if (!hits) break;
  }
  taken.push(best);
  return best;
}

// ------------------------------------------------------------------ app

export function renderRelations({ game, ui }: Ctx): string {
  box = isMobile() && !isSideways() ? TALL : WIDE;
  const r = game.state.relations;
  const people = metPeople(game);
  const ties = knownTies(game);
  const sel = ui.relSel && isMet(game, ui.relSel) ? ui.relSel : null;
  const since = ui.relSince;
  const isNewPerson = (id: string) => (r?.met[id] ?? -1) > since;
  const isNewTie = (id: string) => (r?.ties[id] ?? -1) > since;

  // With someone selected, everything that doesn't touch them steps back.
  const near = new Set<string>();
  if (sel) {
    near.add(sel);
    for (const x of ties) if (x.from === sel || x.to === sel) near.add(x.from === sel ? x.to : x.from);
  }
  const dimP = (id: string) => (sel && !near.has(id) ? ' dim' : '');
  const touches = (x: Tie) => !sel || x.from === sel || x.to === sel;

  const you: Pt = { x: box.CX, y: box.CY };
  const markers = (Object.keys(TIE_COLOR) as (keyof typeof TIE_COLOR)[])
    .map(
      (k) =>
        `<marker id="rel-ah-${k}" viewBox="0 0 10 10" refX="7" refY="5" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" orient="auto"><path d="M0 0.8 9.6 5 0 9.2z" fill="${TIE_COLOR[k]}"/></marker>`,
    )
    .join('');

  const spokes = people
    .map((p) => {
      const at = spot(p);
      const st = standing(game, p);
      const a = toward(you, at, TRIM_YOU);
      const b = toward(at, you, TRIM);
      const w = st.trust === null ? 3 : 1.6 + (Math.abs(st.trust) / 100) * 3.4;
      const cls = `rel-spoke t-${st.cls}${sel ? (sel === p.id ? ' hl' : ' dim') : ''}${isNewPerson(p.id) ? ' new' : ''}`;
      return `<line class="${cls}" x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.x)}" y2="${f(b.y)}" stroke-width="${f(w)}"/>`;
    })
    .join('');

  const tieLines: string[] = [];
  const tieChips: string[] = [];
  const avatars = people.map(spot);
  const taken: Pt[] = [];
  for (const x of ties) {
    const pa = person(x.from);
    const pb = person(x.to);
    if (!pa || !pb) continue;
    const tone = x.tone ?? 'neutral';
    const { d, at } = tieCurve(spot(pa), spot(pb));
    const mid = labelSpot(at, avatars, taken);
    const state = `${sel ? (touches(x) ? ' hl' : ' dim') : ''}${isNewTie(x.id) ? ' new' : ''}`;
    tieLines.push(`<path class="rel-tie tone-${tone}${state}" d="${d}" marker-end="url(#rel-ah-${tone})"/>`);
    const title = t('{from} → {label} → {to}', { from: personName(pa), label: t(x.label), to: personName(pb) });
    tieChips.push(
      `<span class="rel-chip tone-${tone}${state}" style="left:${pctX(mid.x)};top:${pctY(mid.y)}" title="${esc(title)}">${esc(t(x.label))}</span>`,
    );
  }

  const nodes = people
    .map((p) => {
      const at = spot(p);
      const st = standing(game, p);
      const fresh = isNewPerson(p.id);
      const ready = favorsReady(game, p.id);
      const owe = debtTo(game, p.id);
      const badges = `${ready ? `<i class="rel-badge fav" title="${esc(t('{n, plural, one {A favor you can ask for} other {# favors you can ask for}}', { n: ready }))}">${I.star}</i>` : ''}${
        owe ? `<i class="rel-badge iou" title="${esc(t('You owe {name} a favor', { name: personName(p) }))}">${t('IOU')}</i>` : ''
      }`;
      return `<button class="rel-node ${side(p.angle)}${sel === p.id ? ' sel' : ''}${dimP(p.id)}${fresh ? ' new' : ''}" style="left:${pctX(at.x)};top:${pctY(at.y)};--h:${p.hue}"${act('rel-sel', { id: p.id })} title="${esc(personName(p))}">
        <span class="rel-av t-${st.cls}">${face(p)}${badges}${fresh ? `<em class="rel-new">${t('New')}</em>` : ''}</span>
        <span class="rel-lab">
          <span class="rel-nm">${esc(personName(p))}</span>
          <span class="rel-rl">${esc(roleOf(p))}</span>
          ${st.pill ? `<span class="rel-pill t-${st.cls}">${esc(st.pill)}</span>` : ''}
        </span>
      </button>`;
    })
    .join('');

  const youNode = `<button class="rel-node rel-you lab-bottom${sel ? ' dim-soft' : ''}" style="left:${pctX(box.CX)};top:${pctY(box.CY)}"${act('rel-sel', { id: '' })} title="${esc(t('You'))}">
      <span class="rel-av">${I.logo}</span><span class="rel-lab"><span class="rel-nm">${t('You')}</span></span>
    </button>`;

  const empty = people.length
    ? ''
    : `<p class="rel-empty" style="top:${pctY(box.CY + 110)}">${t('Nobody yet. People join your map once you’ve dealt with them.')}</p>`;

  return `<div class="rel${box.tall ? ' tall' : ''}"><div class="rel-in">
    <div class="rel-stage">
      <div class="rel-canvas">
        <svg class="rel-svg" viewBox="0 0 ${box.W} ${box.H}" aria-hidden="true">
          <defs>${markers}</defs>
          <rect class="rel-bg" width="${box.W}" height="${box.H}"${act('rel-sel', { id: '' })}/>
          ${spokes}${tieLines.join('')}
        </svg>
        ${tieChips.join('')}${youNode}${nodes}${empty}
      </div>
      <button class="rel-help"${act('help', { app: 'relations' })} title="${esc(t('Help (F1)'))}">?</button>
    </div>
    <aside class="rel-side">${sel ? personPanel(game, ui, person(sel)!) : overview(game, since)}</aside>
  </div></div>`;
}

// ------------------------------------------------------------------ side panel

function overview(game: Game, since: number): string {
  const r = game.state.relations;
  const people = metPeople(game);
  const ties = knownTies(game);
  const swatch = (cls: string, label: string) => `<li><i class="rel-sw t-${cls}"></i>${esc(label)}</li>`;
  const dash = (tone: keyof typeof TIE_COLOR, label: string) => `<li><i class="rel-sw dash tone-${tone}"></i>${esc(label)}</li>`;

  // Newest first: people you met and connections you found out about.
  const feed: { at: number; html: string }[] = [];
  for (const p of people) {
    const at = r?.met[p.id] ?? 0;
    feed.push({ at, html: `<button class="rel-feed-i"${act('rel-sel', { id: p.id })}><span class="rel-av xs" style="--h:${p.hue}">${face(p)}</span><span><b>${esc(t('You met {name}', { name: personName(p) }))}</b><small>${esc(stamp(at))}</small></span>${at > since ? `<em class="rel-new">${t('New')}</em>` : ''}</button>` });
  }
  for (const x of ties) {
    const pa = person(x.from);
    const pb = person(x.to);
    if (!pa || !pb) continue;
    const at = r?.ties[x.id] ?? 0;
    const text = t('{from} → {label} → {to}', { from: personName(pa), label: t(x.label), to: personName(pb) });
    feed.push({ at, html: `<button class="rel-feed-i"${act('rel-sel', { id: x.from })}><span class="rel-feed-ic tone-${x.tone ?? 'neutral'}">${I.people}</span><span><b>${esc(text)}</b><small>${esc(stamp(at))}</small></span>${at > since ? `<em class="rel-new">${t('New')}</em>` : ''}</button>` });
  }
  feed.sort((a, b) => b.at - a.at);

  const ready = favorsReady(game);
  return `<h2 class="rel-h2">${t('Your network')}</h2>
    <div class="rel-stats">
      <div><b>${people.length}</b><span>${esc(t('{n, plural, one {person} other {people}}', { n: people.length }))}</span></div>
      <div><b>${ties.length}</b><span>${esc(t('{n, plural, one {connection} other {connections}}', { n: ties.length }))}</span></div>
      <div class="${ready ? 'fav' : ''}"><b>${ready}</b><span>${esc(t('{n, plural, one {favor ready} other {favors ready}}', { n: ready }))}</span></div>
    </div>
    ${favorSummary(game)}
    <h3 class="rel-h3">${t('Your line to someone · how they feel about you')}</h3>
    <ul class="rel-legend">
      ${swatch('ally', t('Ally'))}${swatch('friendly', t('Friendly'))}${swatch('neutral', t('Neutral'))}${swatch('hostile', t('Hostile'))}${swatch('enemy', t('Enemy'))}${swatch('family', t('Family'))}
    </ul>
    <h3 class="rel-h3">${t('Arrows between them · how they get on')}</h3>
    <ul class="rel-legend">${dash('friendly', t('Get along'))}${dash('neutral', t('Business'))}${dash('hostile', t('At odds'))}</ul>
    <h3 class="rel-h3">${t('Latest')}</h3>
    ${feed.length ? `<div class="rel-feed">${feed.slice(0, 8).map((x) => x.html).join('')}</div>` : `<p class="rel-muted">${t('Nothing yet.')}</p>`}
    <p class="rel-tip">${I.info}<span>${t('People join your map once you’ve dealt with them: an email, a text, a meeting. Click someone to see more.')}</span></p>`;
}

function personPanel(game: Game, ui: UIState, p: Person): string {
  const r = game.state.relations;
  const st = standing(game, p);
  const met = r?.met[p.id];

  let meter = '';
  if (st.trust !== null) {
    const v = st.trust;
    const left = v < 0 ? 50 + v / 2 : 50;
    // A tick where each favor opens up.
    const ticks = favorsOf(game, p.id)
      .filter((f) => f.minTrust !== undefined)
      .map((f) => `<u class="${v >= f.minTrust! ? 'on' : ''}" style="left:${50 + f.minTrust! / 2}%" title="${esc(t('{favor}: needs trust {n}', { favor: t(f.title), n: signed(f.minTrust!) }))}"></u>`)
      .join('');
    meter = `<div class="rel-trust">
      <div class="rel-trust-h"><span>${t('Trust in you')}</span><b class="t-${st.cls}">${v > 0 ? '+' : ''}${v}</b></div>
      <span class="rel-trust-bar"><i class="t-${st.cls}" style="left:${left}%;width:${Math.abs(v) / 2}%"></i><em></em>${ticks}</span>
      <div class="rel-trust-s"><span>−100</span><span>0</span><span>+100</span></div>
    </div>`;
  }

  const ties = knownTies(game).filter((x) => x.from === p.id || x.to === p.id);
  const tieRows = ties
    .map((x) => {
      const other = person(x.from === p.id ? x.to : x.from)!;
      const pa = person(x.from)!;
      const pb = person(x.to)!;
      return `<button class="rel-tie-row"${act('rel-sel', { id: other.id })} title="${esc(t('Show {name}', { name: personName(other) }))}">
        <b>${esc(personName(pa))}</b><span class="rel-chip-s tone-${x.tone ?? 'neutral'}">${esc(t(x.label))} →</span><b>${esc(personName(pb))}</b>
      </button>`;
    })
    .join('');

  return `<button class="rel-back"${act('rel-sel', { id: '' })}>${I.chevL}<span>${t('Your network')}</span></button>
    <div class="rel-ph">
      <span class="rel-av lg${PORTRAITS[p.id] ? ' photo' : ''} t-${st.cls}" style="--h:${p.hue}">${face(p)}</span>
      <div><b>${esc(personName(p))}</b><small>${esc(roleOf(p))}</small></div>
    </div>
    ${st.pill ? `<span class="rel-pill t-${st.cls}">${esc(st.pill)}</span>` : ''}
    ${meter}
    ${met !== undefined ? `<p class="rel-met">${I.clock}<span>${esc(t('Met {when}', { when: stamp(met) }))}</span></p>` : ''}
    ${p.blurb ? `<p class="rel-blurb">${esc(t(p.blurb, { company: WIFE.company }))}</p>` : ''}
    ${favorsPanel(game, ui, p)}
    <h3 class="rel-h3">${t('Connections')}</h3>
    ${tieRows ? `<div class="rel-ties">${tieRows}</div>` : `<p class="rel-muted">${t('None that you know of — yet.')}</p>`}
    <h3 class="rel-h3">${t('History')}</h3>
    ${history(game, p)}`;
}

/** What has passed between you: their story emails (and your answers), or the chat with your wife. */
function history(game: Game, p: Person): string {
  const s = game.state;
  const who: ChatId | null = p.id === WIFE_CONTACT ? 'wife' : p.id === 'ruby' ? 'ruby' : null;
  const thread = (who && chatState(s, who)?.thread) ?? [];
  const last = thread[thread.length - 1];
  const chat = who && (last || who === 'wife') ? `<button class="rel-h"${act('open-chat', { who })}>${I.bubble}<span><b>${esc(t('{n, plural, one {# message} other {# messages}}', { n: thread.length }))}</b><small>${last ? esc(tx(last.text)) : ''}</small></span>${I.chevR}</button>` : '';
  if (who === 'wife') return `<div class="rel-hist">${chat}</div>`;
  const keys = new Set([...STORY, ...FAVOR_TEMPLATES].filter((m) => m.from === p.id).map((m) => m.key));
  const mails = (s.mail ?? []).filter((m) => keys.has(m.key)).sort((a, b) => a.minute - b.minute);
  if (!mails.length && !chat) return `<p class="rel-muted">${t('Nothing yet.')}</p>`;
  const rows = mails
    .map((m) => {
      let status = '';
      let cls = '';
      const pay = m.payment;
      if (m.replied !== undefined) {
        const label = m.replies?.[m.replied]?.label;
        status = m.autoReplied ? t('No answer') : label ? t('You chose “{reply}”', { reply: tx(label) }) : t('Answered');
      } else if (pay?.status === 'paid') status = t('Paid {amount}', { amount: fmtMoney(pay.amount) });
      else if (pay?.status === 'missed') status = t('Payment missed');
      else if (pay?.status === 'cancelled') status = t('Payment withdrawn');
      else if (pay?.status === 'open') {
        status = t('{amount} due by the end of Day {day}', { amount: fmtMoney(pay.amount), day: dayOf(pay.due - 1) });
        cls = ' wait';
      } else if (m.replies?.length && !m.settled) {
        status = t('Waiting for your reply');
        cls = ' wait';
      }
      return `<button class="rel-h${cls}"${act('mail-open', { id: m.id })}>${I.mail}<span><b>${esc(tx(m.subject))}</b><small>${esc(stamp(m.minute))}${status ? ` · ${esc(status)}` : ''}</small></span>${I.chevR}</button>`;
    })
    .join('');
  return `<div class="rel-hist">${chat}${rows}</div>`;
}

// ------------------------------------------------------------------ favors

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const cityName = (id: string) => t(CITIES[id]?.name ?? id);
const charName = (id: string) => {
  const p = person(id);
  return p ? personName(p) : id;
};

/** What asking costs right now, as small chips. */
function costChips(game: Game, f: Favor): string {
  const chips: string[] = [];
  const trust = favorTrust(game, f);
  if (trust) chips.push(`<span class="rel-cost trust">${esc(t('Trust −{n}', { n: trust }))}</span>`);
  if (f.cash) chips.push(`<span class="rel-cost cash">${esc(fmtMoney(f.cash))}</span>`);
  if (f.owe || f.reply.payment) chips.push(`<span class="rel-cost iou" title="${esc(t('You’ll owe them: they’ll ask for something back'))}">${t('IOU')}</span>`);
  if (!chips.length) chips.push(`<span class="rel-cost free">${t('Free')}</span>`);
  return chips.join('');
}

type Debt = FavorState['debts'][number];

/** Where a debt stands, in one line (translated), and the email that settles it, if it has arrived. */
function debtLine(game: Game, d: Debt): { text: string; mail?: number } {
  const m = d.mailId !== undefined ? game.state.mail?.find((x) => x.id === d.mailId) : undefined;
  const pay = m?.payment;
  if (pay?.status === 'open') return { text: t('{amount} due by the end of Day {day}', { amount: fmtMoney(pay.amount - pay.paid), day: dayOf(pay.due - 1) }), mail: m!.id };
  if (m) return { text: t('They’ve called it in. Answer in Vmail.'), mail: m.id };
  return { text: t('They’ll ask for something in return soon.') };
}

/** A person's favors: what you owe them, help in effect, and what you could ask for. */
function favorsPanel(game: Game, ui: UIState, p: Person): string {
  const list = favorsOf(game, p.id);
  const debt = debtTo(game, p.id);
  const perks = activePerks(game).filter((x) => x.by === p.id);
  const raids = warnedRaids(game).filter((r) => r.by === p.id);
  if (!list.length && !debt && !perks.length && !raids.length) return '';
  const name = personName(p);
  const rows: string[] = [];

  for (const r of raids) rows.push(raidRow(game, r));
  if (debt) {
    const line = debtLine(game, debt);
    rows.push(`<div class="rel-owe">
      <b>${I.warn}<span>${esc(t('You owe {name} a favor', { name }))}</span></b>
      <p>${esc(line.text)} ${esc(t('Until it’s settled, you can’t ask for anything else.'))}</p>
      ${line.mail !== undefined ? `<button class="rel-link"${act('mail-open', { id: line.mail })}>${I.mail}<span>${t('Open in Vmail')}</span></button>` : ''}
    </div>`);
  }
  for (const x of perks) {
    rows.push(`<div class="rel-perk">${I.shield}<span><b>${esc(t(PERKS[x.perk].name))} · ${esc(cityName(x.city))}</b><small>${esc(t(PERKS[x.perk].text))} ${esc(t('Until {when}.', { when: stamp(x.until) }))}</small></span></div>`);
  }

  const cards = list
    .map((f) => {
      const st = favorStatus(game, f);
      const rivals = (f.secret ? [] : rivalsOf(game, f.from))
        .map((r) => {
          const a = person(r.tie.from);
          const b = person(r.tie.to);
          const why = a && b ? t('{from} → {label} → {to}', { from: personName(a), label: t(r.tie.label), to: personName(b) }) : '';
          return `<li title="${esc(why)}">${I.warn}<span>${esc(t('{name} won’t like it: trust −{n}', { name: charName(r.id), n: FAVOR_RULES.rivalTrust }))}</span></li>`;
        })
        .join('');
      let foot: string;
      if (st.state === 'ready') {
        foot = confirmBtn(ui, `favor-${f.id}`, esc(t('Ask')), 'favor-ask', { id: f.id }, 'rel-ask', esc(t('Ask {name}?', { name })));
      } else {
        const why =
          st.state === 'locked'
            ? t('Needs trust {need} (now {trust})', { need: signed(st.need), trust: signed(st.trust) })
            : st.state === 'owe'
              ? t('Settle what you owe first')
              : st.state === 'wait'
                ? t('Again from {when}', { when: stamp(st.until) })
                : st.reason;
        foot = `<span class="rel-fav-why">${st.state === 'locked' ? I.lock : I.clock}<span>${esc(why)}</span></span>`;
      }
      return `<div class="rel-fav s-${st.state}">
        <div class="rel-fav-h"><b>${esc(t(f.title))}</b><span>${costChips(game, f)}</span></div>
        <p>${esc(t(f.desc, { city: cityName(effectCity(game, 'here')) }))}</p>
        ${rivals ? `<ul class="rel-rivals">${rivals}</ul>` : ''}
        <div class="rel-fav-f">${foot}</div>
      </div>`;
    })
    .join('');

  return `<h3 class="rel-h3">${t('Favors')}</h3>${rows.join('')}${cards ? `<div class="rel-favs">${cards}</div>` : ''}`;
}

/** A raid you were warned about, with a one-click way out. */
function raidRow(game: Game, r: FavorState['raids'][number]): string {
  const v = game.venue(r.venueId);
  const cs = game.state.cities[r.city];
  const safe = cs?.layLow;
  return `<div class="rel-raid${safe ? ' safe' : ''}">
    <b>${I.siren}<span>${esc(t('Raid on {venue}, {when}', { venue: v?.name ?? '?', when: stamp(r.at) }))}</span></b>
    <p>${esc(safe ? t('You’re laying low in {city}. It should be called off.', { city: cityName(r.city) }) : t('Lay low in {city} before then and it’s called off.', { city: cityName(r.city) }))}</p>
    ${safe ? '' : `<button class="rel-link"${act('laylow', { city: r.city })}>${I.moon}<span>${esc(t('Lay low in {city}', { city: cityName(r.city) }))}</span></button>`}
  </div>`;
}

/** Overview: warned raids, debts, help in effect and favors you could ask for, across everyone. */
function favorSummary(game: Game): string {
  const rows: string[] = [];
  for (const r of warnedRaids(game)) rows.push(raidRow(game, r));
  for (const d of openDebts(game)) {
    const p = person(d.who);
    if (!p) continue;
    rows.push(
      `<button class="rel-feed-i"${act('rel-sel', { id: p.id })}><span class="rel-av xs" style="--h:${p.hue}">${face(p)}</span><span><b>${esc(t('You owe {name} a favor', { name: personName(p) }))}</b><small>${esc(debtLine(game, d).text)}</small></span><em class="rel-tag iou">${t('IOU')}</em></button>`,
    );
  }
  for (const x of activePerks(game)) {
    const p = person(x.by);
    rows.push(
      `<button class="rel-feed-i"${p ? act('rel-sel', { id: p.id }) : ''}><span class="rel-feed-ic perk">${I.shield}</span><span><b>${esc(t(PERKS[x.perk].name))} · ${esc(cityName(x.city))}</b><small>${esc(p ? t('From {name}, until {when}', { name: personName(p), when: stamp(x.until) }) : t('Until {when}', { when: stamp(x.until) }))}</small></span></button>`,
    );
  }
  for (const f of FAVORS) {
    const p = person(f.from);
    if (!p || !favorsOf(game, f.from).includes(f) || favorStatus(game, f).state !== 'ready') continue;
    rows.push(
      `<button class="rel-feed-i"${act('rel-sel', { id: p.id })}><span class="rel-av xs" style="--h:${p.hue}">${face(p)}</span><span><b>${esc(t(f.title))}</b><small>${esc(personName(p))}</small></span><em class="rel-tag fav">${I.star}</em></button>`,
    );
  }
  if (!rows.length) return '';
  return `<h3 class="rel-h3">${t('Favors')}</h3><div class="rel-feed">${rows.slice(0, 7).join('')}</div>`;
}
