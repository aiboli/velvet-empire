/**
 * Story map model: reads every scripted storyline from config and works out what triggers what.
 *
 * Nodes are the things that happen (chapters, endings, story emails, the beats of your wife's chat and Ruby's,
 * your thoughts, soundtrack unlocks, favors people do for you, booking requests the story sends).
 * Edges say why one leads to another:
 *   next       a chapter moves on to the next chapter or an ending
 *   sends      an effect sends an email, starts a chat beat or plays a thought (a reply, a payment…)
 *   requires   a trigger condition reads something another node sets (a flag, a variable, a reply…)
 *   gate       a trigger waits for a chapter (during it, or once it's done)
 *   objective  completing it counts towards a chapter's objectives, which open the next chapter
 *   offers     a reply is only offered if this holds (doesn't trigger anything by itself)
 * Game-state conditions (day, cash, reputation…) have no node: they show as chips on the node.
 */
import { CHARACTERS, CHAPTERS, ENDINGS, type Chapter, type Cond, type Ending } from '../../config/plot';
import { mailParts, SENDERS, STORY, STORY_PAYEES, type StoryEffect, type StoryMail } from '../../config/story';
import { BEATS, type HomeBeat } from '../../config/home';
import { FAMILY_BEATS, FAMILY_MAIL, FIRST_FLARE_CALL } from '../../config/family';
import { RUBY_BEATS } from '../../config/ruby';
import { TRACKS, type Track } from '../../config/music';
import { THOUGHTS, type Thought } from '../../config/thoughts';
import { CALLS, type Call } from '../../config/calls';
import { CROSSROADS, DEFAULT_FATES, FACES, FATE_RULES, WIFE_CODA, type Fate } from '../../config/endings';
import { CONTACTS, TIES } from '../../config/relationships';
import { FAVORS, FAVOR_MAILS, FAVOR_RULES, type Favor } from '../../config/favors';
import { ORDERS, ORDER_BY_ID, type StoryOrder } from '../../config/orders';
import { CITIES, START_CITY } from '../../config/cities';
import { chatOfBeat } from '../../sim/chats';
import { GOALS } from '../../sim/events';
import { fmtMoney } from '../../util/format';

export type Lane = 'main' | 'side' | 'home' | 'thoughts' | 'calls' | 'favors' | 'music' | 'system';

export const LANES: { id: Lane; name: string; hint: string }[] = [
  { id: 'main', name: 'Main story', hint: 'Chapters, endings and story emails' },
  { id: 'side', name: 'Side plots', hint: 'Story emails labelled “Side plot”, and story orders (booking requests in Messages)' },
  { id: 'home', name: 'Texts · wife, Ruby', hint: 'Beats of the two pinned chats: your wife’s and Ruby’s' },
  { id: 'thoughts', name: 'Thoughts', hint: 'What you think to yourself, shown as subtitles' },
  { id: 'calls', name: 'Calls', hint: 'Phone calls: their lines as subtitles, then a timed answer' },
  { id: 'favors', name: 'Favors', hint: 'What people on your Relationships map will do for you, and what it costs' },
  { id: 'music', name: 'Soundtrack', hint: 'Encore songs and what unlocks them' },
  { id: 'system', name: 'System mail', hint: 'Other scripted emails (bank…)' },
];

export type NodeKind = 'chapter' | 'ending' | 'mail' | 'beat' | 'thought' | 'call' | 'track' | 'favor' | 'order';

export interface StoryNode {
  id: string;
  kind: NodeKind;
  /** Id or key in config. */
  key: string;
  lane: Lane;
  title: string;
  sub: string;
  /** Starts on its own when this holds (story emails, beats and songs with a trigger). */
  when?: Cond;
  /** Game-state parts of the trigger, e.g. "Day 2 · 11:00", "cash ≥ $20,000". */
  chips: string[];
  /** Config file it's defined in. */
  file: string;
  src: StoryMail | HomeBeat | Chapter | Ending | Thought | Call | Track | Favor | StoryOrder;
  /** Lower-cased text for search. */
  hay: string;
}

export type EdgeKind = 'next' | 'sends' | 'requires' | 'gate' | 'objective' | 'offers';

export interface StoryEdge {
  from: string;
  to: string;
  kind: EdgeKind;
  label: string;
}

export interface Issue {
  level: 'error' | 'warn' | 'info';
  text: string;
  node?: string;
}

/** Who sets a flag / variable / trust, and who reads it. */
export interface StateUse {
  name: string;
  type: 'flag' | 'var' | 'trust';
  setters: { node: string; ctx: string; detail?: string }[];
  readers: { node: string; ctx: string; detail: string }[];
}

export interface StoryGraph {
  nodes: StoryNode[];
  byId: Map<string, StoryNode>;
  edges: StoryEdge[];
  state: StateUse[];
  issues: Issue[];
}

// ---------------------------------------------------------------- describing

const chapterNo = (id: string) => CHAPTERS.findIndex((c) => c.id === id) + 1;
const chapterName = (id: string) => {
  const c = CHAPTERS.find((x) => x.id === id);
  return c ? `Chapter ${chapterNo(id)} · ${c.title}` : `chapter “${id}” (missing)`;
};
const cityName = (id: string) => (id === 'here' ? 'the city you’re in' : (CITIES[id]?.name ?? id));
const who = (id: string) => CHARACTERS.find((c) => c.id === id)?.name ?? id;
const clock = (h = 0) => `${String(h).padStart(2, '0')}:00`;
const range = (atLeast?: number, below?: number) =>
  atLeast !== undefined && below !== undefined ? `${atLeast} ≤ x < ${below}` : atLeast !== undefined ? `≥ ${atLeast}` : below !== undefined ? `< ${below}` : 'any';
const short = (s: string, n = 46) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const MAIL_BY_KEY = new Map(STORY.map((m) => [m.key, m]));
const ALL_BEATS: readonly HomeBeat[] = [...BEATS, ...FAMILY_BEATS, ...RUBY_BEATS];
const BEAT_BY_ID = new Map(ALL_BEATS.map((b) => [b.id, b]));
/** Whose chat a beat is in, for labels. */
const beatOf = (id: string) => (chatOfBeat(id) === 'ruby' ? 'Ruby beat' : 'wife beat');
/** Started by the family's money system (sim/family.ts), not by a trigger or an effect. */
const FAMILY_STARTED = new Set([...FAMILY_BEATS.map((b) => `beat:${b.id}`), ...FAMILY_MAIL.map((m) => `mail:${m.key}`), `call:${FIRST_FLARE_CALL}`]);
const THOUGHT_BY_ID = new Map(THOUGHTS.map((x) => [x.id, x]));
const CALL_BY_ID = new Map(CALLS.map((x) => [x.id, x]));
/** Everyone who can be on the Relationships map: story characters and other contacts. */
const CONTACT_IDS = new Set([...CHARACTERS.map((c) => c.id), ...CONTACTS.map((c) => c.id)]);

/** One condition (not all/any/not) in plain words. */
export function describeLeaf(c: Cond): string {
  if ('flag' in c) return `flag ${c.flag}`;
  if ('goal' in c) return `goal “${GOALS.find((g) => g.id === c.goal)?.text ?? c.goal}”`;
  if ('chapterDone' in c) return `${chapterName(c.chapterDone)} done`;
  if ('ended' in c) return 'the story has ended';
  if ('chapter' in c) return `during ${chapterName(c.chapter)}`;
  if ('hoursInChapter' in c) return `≥ ${c.hoursInChapter} h into the chapter`;
  if ('deadline' in c) return c.deadline > 0 ? `≤ ${c.deadline} h to the chapter’s deadline` : c.deadline < 0 ? `≥ ${-c.deadline} h past the chapter’s deadline` : 'the chapter’s deadline has passed';
  if ('exit' in c) return `chose “${CROSSROADS.find((x) => x.id === c.exit)?.label ?? c.exit}” at the Crossroads`;
  if ('time' in c) return `${clock(c.time[0])}–${clock(c.time[1])}${c.weekday ? ' on a weekday' : ''}`;
  if ('day' in c) return `Day ${c.day} · ${clock(c.hour)} or later`;
  if ('cash' in c) return `cash ≥ ${fmtMoney(c.cash)}`;
  if ('served' in c) return `≥ ${c.served} clients served`;
  if ('venues' in c) return `≥ ${c.venues} venues`;
  if ('unlocked' in c) return `${cityName(c.unlocked)} unlocked`;
  if ('rep' in c) return `reputation ≥ ${c.rep} in ${cityName(c.city ?? START_CITY)}`;
  if ('heat' in c) return `heat ≥ ${c.heat} in ${c.city ? cityName(c.city) : 'any city'}`;
  if ('trust' in c) return `trust ${who(c.trust)} ${range(c.atLeast, c.below)}`;
  if ('paid' in c) return `“${c.paid}” paid`;
  if ('missed' in c) return `“${c.missed}” payment missed`;
  if ('replied' in c) {
    if (c.choice === undefined) return `replied to “${c.replied}”`;
    const label = MAIL_BY_KEY.get(c.replied)?.replies?.[c.choice]?.label;
    return `replied to “${c.replied}” with #${c.choice}${label ? ` “${label}”` : ''}`;
  }
  if ('received' in c) return `received “${c.received}”`;
  if ('objective' in c) return `objective ${c.objective} done`;
  if ('busts' in c) return `≥ ${c.busts} police busts`;
  if ('hired' in c) return `employs a ${c.hired}`;
  if ('var' in c) return `${c.var} ${range(c.atLeast, c.below)}`;
  if ('met' in c) return `met ${c.met === 'wife' ? 'your wife' : who(c.met)}`;
  if ('texted' in c) return `${beatOf(c.texted)} “${c.texted}” started`;
  if ('family' in c) return `at home: ${c.family}`;
  if ('works' in c) return `${who(c.works)} still works for you`;
  if ('called' in c) {
    if (c.choice === undefined) return `call “${c.called}” happened`;
    if (c.choice === -1) return `said nothing on call “${c.called}”`;
    const label = CALL_BY_ID.get(c.called)?.choices[c.choice]?.label;
    return `answered call “${c.called}” with #${c.choice}${label ? ` “${label}”` : ''}`;
  }
  if ('answered' in c) {
    if (c.choice === undefined) return `answered ${beatOf(c.answered)} “${c.answered}”`;
    if (c.choice === -1) return `never answered ${beatOf(c.answered)} “${c.answered}”`;
    const label = BEAT_BY_ID.get(c.answered)?.replies?.[c.choice]?.label;
    return `answered ${beatOf(c.answered)} “${c.answered}” with #${c.choice}${label ? ` “${label}”` : ''}`;
  }
  return JSON.stringify(c);
}

/** Every leaf condition inside a compound one. */
export function leaves(c: Cond, out: Cond[] = []): Cond[] {
  if ('all' in c) c.all.forEach((x) => leaves(x, out));
  else if ('any' in c) c.any.forEach((x) => leaves(x, out));
  else if ('not' in c) leaves(c.not, out);
  else out.push(c);
  return out;
}

/** Conditions on the world rather than on another node. */
const isStateLeaf = (c: Cond) =>
  ['day', 'time', 'cash', 'served', 'venues', 'unlocked', 'rep', 'heat', 'trust', 'goal', 'busts', 'hired', 'hoursInChapter', 'deadline', 'met', 'family'].some((k) => k in c);

export function describeEffect(e: StoryEffect): string {
  switch (e.kind) {
    case 'cash':
      return `💵 ${e.amount >= 0 ? '+' : '−'}${fmtMoney(Math.abs(e.amount))} · “${e.memo}”`;
    case 'rep':
      return `★ reputation ${e.amount >= 0 ? '+' : ''}${e.amount} in ${cityName(e.city ?? START_CITY)}`;
    case 'heat':
      return `🔥 heat ${e.amount >= 0 ? '+' : ''}${e.amount} in ${cityName(e.city ?? START_CITY)}`;
    case 'modifier':
      return `⏳ ${e.mod} ×${e.mult} for ${e.days} days in ${cityName(e.city ?? START_CITY)} · “${e.label}”`;
    case 'flag':
      return `🚩 set flag ${e.flag}`;
    case 'trust':
      return `🤝 trust ${who(e.who)} ${e.amount >= 0 ? '+' : ''}${e.amount}`;
    case 'morale':
      return `💛 morale of ${who(e.who)} ${e.amount >= 0 ? '+' : ''}${e.amount}`;
    case 'dayOff':
      return `🛏️ ${who(e.who)} takes ${e.hours} h off`;
    case 'declineOrder':
      return `🛎️ turn down order “${e.order}”, if it’s still open`;
    case 'journal':
      return `📓 Casebook: “${short(e.text, 70)}”`;
    case 'email':
      return `✉️ send email “${e.key}”${e.delayHours ? ` after ${e.delayHours} h` : ' now'}`;
    case 'vandalism':
      return `🪟 smash a venue’s windows (cleanliness −${e.condition})`;
    case 'article':
      return `📰 Herald ${e.front ? 'front page' : 'article'}: “${short(e.headline, 60)}”`;
    case 'cancelPayment':
      return '✖ withdraw this email’s payment request';
    case 'var':
      return `📈 ${e.name} ${e.amount >= 0 ? '+' : ''}${e.amount}`;
    case 'text':
      return `💬 start ${beatOf(e.key)} “${e.key}”${e.delayHours ? ` after ${e.delayHours} h` : ' now'}`;
    case 'think':
      return `💭 think “${e.key}”${e.delayHours ? ` after ${e.delayHours} h` : ' now'}`;
    case 'call':
      return `📞 call “${e.key}”${e.delayHours ? ` after ${e.delayHours} h` : ' now'}`;
    case 'scene':
      return `🎬 street scene “${e.key}”${e.delayHours ? ` after ${e.delayHours} h` : ' now'}`;
    case 'meet':
      return `🤝 meet ${e.who === 'wife' ? 'your wife' : who(e.who)} (Relationships map)`;
    case 'perk':
      return `🛡️ ${e.perk} for ${e.days} days in ${cityName(e.city ?? START_CITY)}`;
    case 'reopen':
      return `🔓 reopen police-closed venues in ${cityName(e.city ?? START_CITY)}`;
    case 'endMods':
      return `✂️ end ${e.mod} effects that hurt you in ${cityName(e.city ?? START_CITY)}`;
    case 'clients':
      return `💎 ${e.count} genuine tier-${e.tier} clients in ${cityName(e.city ?? START_CITY)}`;
    case 'sendHome':
      return `🏠 send ${e.share !== undefined && e.share !== 1 ? `${Math.round(e.share * 100)}% of ` : ''}what she’s waiting for to the joint account`;
  }
}

// ---------------------------------------------------------------- building

/** An email's whole text, for search: every paragraph it can have. */
const mailText = (m: StoryMail) =>
  mailParts(m.body)
    .map((x) => x.text)
    .join(' ');

const laneOfMail = (m: StoryMail): Lane => (m.labels?.includes('Side plot') ? 'side' : m.labels?.includes('Story') ? 'main' : 'system');

export function buildGraph(): StoryGraph {
  const nodes: StoryNode[] = [];
  const byId = new Map<string, StoryNode>();
  const edges: StoryEdge[] = [];
  const issues: Issue[] = [];
  const seen = new Set<string>();

  const add = (n: Omit<StoryNode, 'chips' | 'hay'>, extra = '') => {
    const chips = n.when ? leaves(n.when).filter(isStateLeaf).map(describeLeaf) : [];
    const node: StoryNode = { ...n, chips, hay: `${n.key} ${n.title} ${n.sub} ${extra}`.toLowerCase() };
    if (byId.has(node.id)) issues.push({ level: 'error', text: `Duplicate id “${n.key}” (${n.kind}).`, node: node.id });
    nodes.push(node);
    byId.set(node.id, node);
  };
  const edge = (from: string, to: string, kind: EdgeKind, label: string) => {
    if (from === to) return;
    const k = `${from}|${to}|${kind}|${label}`;
    if (seen.has(k)) return;
    seen.add(k);
    edges.push({ from, to, kind, label });
  };

  // ---- nodes
  for (const ch of CHAPTERS) {
    add({ id: `chapter:${ch.id}`, kind: 'chapter', key: ch.id, lane: 'main', title: `Chapter ${chapterNo(ch.id)} · ${ch.title}`, sub: `${ch.objectives.length} objectives`, file: 'config/plot.ts', src: ch }, ch.blurb);
  }
  for (const e of ENDINGS) add({ id: `ending:${e.id}`, kind: 'ending', key: e.id, lane: 'main', title: e.title, sub: 'Ending', file: 'config/endings.ts', src: e }, e.text);
  for (const m of STORY) {
    const from = SENDERS[m.from];
    if (!from) issues.push({ level: 'error', text: `Email “${m.key}” is from “${m.from}”, who isn’t in SENDERS.`, node: `mail:${m.key}` });
    add(
      { id: `mail:${m.key}`, kind: 'mail', key: m.key, lane: laneOfMail(m), title: m.subject, sub: `${from?.name ?? m.from} · ${m.key}`, when: m.when, file: 'config/story.ts', src: m },
      `${mailText(m)} ${(m.replies ?? []).map((r) => `${r.label} ${r.text}`).join(' ')}`,
    );
  }
  for (const b of ALL_BEATS) {
    const family = FAMILY_STARTED.has(`beat:${b.id}`);
    const ruby = chatOfBeat(b.id) === 'ruby';
    add(
      {
        id: `beat:${b.id}`,
        kind: 'beat',
        key: b.id,
        lane: 'home',
        title: short(b.texts[0] ?? b.id, 40),
        sub: `${ruby ? 'Ruby' : 'Wife'} · ${b.id}${family ? ' · family money' : ''}`,
        when: b.when,
        file: ruby ? 'config/ruby.ts' : family ? 'config/family.ts' : 'config/home.ts',
        src: b,
      },
      `${b.texts.join(' ')} ${(b.replies ?? []).map((r) => `${r.label} ${r.text}`).join(' ')}`,
    );
  }
  // Household bills (config/family.ts): sent by the family system, so they have no trigger.
  for (const m of FAMILY_MAIL) {
    add({ id: `mail:${m.key}`, kind: 'mail', key: m.key, lane: 'system', title: m.subject, sub: `${SENDERS[m.from]?.name ?? m.from} · household bill`, file: 'config/family.ts', src: m }, mailText(m));
  }
  for (const th of THOUGHTS) {
    add(
      { id: `thought:${th.id}`, kind: 'thought', key: th.id, lane: 'thoughts', title: short(th.lines[0] ?? th.id, 40), sub: `Thought · ${th.id}`, when: th.when, file: 'config/thoughts.ts', src: th },
      th.lines.join(' '),
    );
  }
  for (const c of CALLS) {
    add(
      { id: `call:${c.id}`, kind: 'call', key: c.id, lane: 'calls', title: short(c.lines[0] ?? c.id, 40), sub: `Call · ${c.from === 'wife' ? 'your wife' : who(c.from)}`, when: c.when, file: 'config/calls.ts', src: c },
      `${c.lines.join(' ')} ${c.choices.map((ch) => `${ch.label} ${ch.say} ${(ch.reply ?? []).join(' ')}`).join(' ')}`,
    );
  }
  for (const f of FAVORS) {
    const body = typeof f.reply.body === 'string' ? f.reply.body : f.reply.body.map((b) => b.text).join(' ');
    add(
      { id: `favor:${f.id}`, kind: 'favor', key: f.id, lane: 'favors', title: f.title, sub: `${who(f.from)} · ${f.minTrust !== undefined ? `trust ≥ ${f.minTrust}` : 'any trust'}`, when: f.when, file: 'config/favors.ts', src: f },
      `${f.desc} ${body}`,
    );
  }
  for (const o of ORDERS) {
    add(
      { id: `order:${o.id}`, kind: 'order', key: o.id, lane: 'side', title: `${o.handle} asks for ${who(o.wants)}`, sub: `Order · ${fmtMoney(o.budget)} · ${o.place}`, when: o.when, file: 'config/orders.ts', src: o },
      o.text,
    );
  }
  for (const tr of TRACKS) {
    add({ id: `track:${tr.id}`, kind: 'track', key: tr.id, lane: 'music', title: tr.title, sub: tr.unlock ? `Song · ${tr.hint ?? 'unlockable'}` : 'Song · from the start', when: tr.unlock, file: 'config/music.ts', src: tr });
  }

  // ---- effects: what each node sets and sends
  const state = new Map<string, StateUse>();
  const use = (type: StateUse['type'], name: string) => {
    const k = `${type}:${name}`;
    let u = state.get(k);
    if (!u) state.set(k, (u = { type, name, setters: [], readers: [] }));
    return u;
  };
  const effects = (node: string, ctx: string, list: StoryEffect[] | undefined) => {
    for (const e of list ?? []) {
      if (e.kind === 'email') {
        if (MAIL_BY_KEY.has(e.key)) edge(node, `mail:${e.key}`, 'sends', `${ctx}${e.delayHours ? ` · +${e.delayHours} h` : ''}`);
        else issues.push({ level: 'error', text: `${node} (${ctx}) sends email “${e.key}”, which doesn’t exist.`, node });
      } else if (e.kind === 'text') {
        if (BEAT_BY_ID.has(e.key)) edge(node, `beat:${e.key}`, 'sends', `${ctx}${e.delayHours ? ` · +${e.delayHours} h` : ''}`);
        else issues.push({ level: 'error', text: `${node} (${ctx}) starts a chat beat “${e.key}”, which doesn’t exist.`, node });
      } else if (e.kind === 'think') {
        if (THOUGHT_BY_ID.has(e.key)) edge(node, `thought:${e.key}`, 'sends', `${ctx}${e.delayHours ? ` · +${e.delayHours} h` : ''}`);
        else issues.push({ level: 'error', text: `${node} (${ctx}) plays thought “${e.key}”, which doesn’t exist.`, node });
      } else if (e.kind === 'call') {
        if (CALL_BY_ID.has(e.key)) edge(node, `call:${e.key}`, 'sends', `${ctx}${e.delayHours ? ` · +${e.delayHours} h` : ''}`);
        else issues.push({ level: 'error', text: `${node} (${ctx}) starts call “${e.key}”, which doesn’t exist.`, node });
      } else if (e.kind === 'meet') {
        if (!CONTACT_IDS.has(e.who)) issues.push({ level: 'error', text: `${node} (${ctx}) meets “${e.who}”, who isn’t a character or contact.`, node });
      } else if (e.kind === 'flag') use('flag', e.flag).setters.push({ node, ctx });
      else if (e.kind === 'var') use('var', e.name).setters.push({ node, ctx, detail: `${e.amount >= 0 ? '+' : ''}${e.amount}` });
      else if (e.kind === 'trust') {
        if (!CHARACTERS.some((c) => c.id === e.who)) issues.push({ level: 'error', text: `${node} (${ctx}) changes trust of “${e.who}”, who isn’t a character.`, node });
        use('trust', e.who).setters.push({ node, ctx, detail: `${e.amount >= 0 ? '+' : ''}${e.amount}` });
      } else if (e.kind === 'morale' || e.kind === 'dayOff') {
        if (!CHARACTERS.some((c) => c.id === e.who)) issues.push({ level: 'error', text: `${node} (${ctx}) changes the mood of “${e.who}”, who isn’t a character.`, node });
      } else if (e.kind === 'declineOrder') {
        if (!ORDER_BY_ID.has(e.order)) issues.push({ level: 'error', text: `${node} (${ctx}) turns down order “${e.order}”, which doesn’t exist.`, node });
      }
    }
  };
  for (const ch of CHAPTERS) effects(`chapter:${ch.id}`, 'chapter starts', ch.onStart);
  for (const m of STORY) {
    const id = `mail:${m.key}`;
    effects(id, 'arrives', m.onArrive);
    m.replies?.forEach((r, i) => effects(id, `reply #${i} “${r.label}”`, r.effects));
    if (m.payment) {
      effects(id, 'paid', m.payment.onPaid);
      effects(id, 'payment missed', m.payment.onMissed);
      if (!STORY_PAYEES[m.payment.payee]) issues.push({ level: 'error', text: `Email “${m.key}” asks for payment to “${m.payment.payee}”, who isn’t in STORY_PAYEES.`, node: id });
    }
  }
  for (const b of ALL_BEATS) {
    const id = `beat:${b.id}`;
    effects(id, 'starts', b.onArrive);
    b.replies?.forEach((r, i) => effects(id, `reply #${i} “${r.label}”`, r.effects));
    effects(id, 'no reply', b.noReply?.effects);
  }
  for (const th of THOUGHTS) effects(`thought:${th.id}`, 'plays', th.onPlay);
  for (const c of CALLS) {
    const id = `call:${c.id}`;
    c.choices.forEach((ch, i) => effects(id, `answer #${i} “${ch.label}”`, ch.effects));
    effects(id, 'said nothing', c.silence?.effects);
    effects(id, 'declined or missed', c.missed?.effects);
    if (c.from !== 'wife' && !CONTACT_IDS.has(c.from)) issues.push({ level: 'error', text: `Call “${c.id}” is from “${c.from}”, who isn’t a character or contact.`, node: id });
  }
  for (const o of ORDERS) {
    const id = `order:${o.id}`;
    effects(id, 'arrives', o.onArrive);
    effects(id, 'accepted', o.onAccept);
    effects(id, 'declined', o.onDecline);
    effects(id, 'never answered', o.onExpire);
    if (!CHARACTERS.some((c) => c.id === o.wants)) issues.push({ level: 'error', text: `Order “${o.id}” asks for “${o.wants}”, who isn’t a character.`, node: id });
    if (o.beat && !BEAT_BY_ID.has(o.beat)) issues.push({ level: 'error', text: `Order “${o.id}” settles chat beat “${o.beat}”, which doesn’t exist.`, node: id });
  }
  const FAVOR_MAIL_BY_KEY = new Map(FAVOR_MAILS.map((m) => [m.key, m]));
  const calledIn = new Set<string>([FAVOR_RULES.raidWarning]);
  for (const f of FAVORS) {
    const id = `favor:${f.id}`;
    if (!CHARACTERS.some((c) => c.id === f.from)) issues.push({ level: 'error', text: `Favor “${f.id}” is from “${f.from}”, who isn’t a story character.`, node: id });
    effects(id, 'asked', f.effects);
    if (f.trust) use('trust', f.from).setters.push({ node: id, ctx: 'asked', detail: `−${f.trust}` });
    if (f.minTrust !== undefined) use('trust', f.from).readers.push({ node: id, ctx: 'can be asked', detail: `trust ${who(f.from)} ≥ ${f.minTrust}` });
    const pay = f.reply.payment;
    if (pay) {
      effects(id, 'loan paid back', pay.onPaid);
      effects(id, 'loan payment missed', pay.onMissed);
      if (!STORY_PAYEES[pay.payee]) issues.push({ level: 'error', text: `Favor “${f.id}” asks for payment to “${pay.payee}”, who isn’t in STORY_PAYEES.`, node: id });
    }
    if (f.owe) {
      const m = FAVOR_MAIL_BY_KEY.get(f.owe.email);
      calledIn.add(f.owe.email);
      if (!m) issues.push({ level: 'error', text: `Favor “${f.id}” is called in with email “${f.owe.email}”, which isn’t in FAVOR_MAILS.`, node: id });
      m?.replies?.forEach((r, i) => effects(id, `called in · reply #${i} “${r.label}”`, r.effects));
      if (m?.payment) {
        effects(id, 'called in · paid', m.payment.onPaid);
        effects(id, 'called in · payment missed', m.payment.onMissed);
      }
    }
    if (THOUGHT_BY_ID.has(FAVOR_RULES.firstThought)) edge(id, `thought:${FAVOR_RULES.firstThought}`, 'sends', 'the first favor you ask');
  }
  if (!THOUGHT_BY_ID.has(FAVOR_RULES.firstThought)) issues.push({ level: 'error', text: `FAVOR_RULES.firstThought is “${FAVOR_RULES.firstThought}”, which isn’t a thought.` });
  for (const m of FAVOR_MAILS) {
    if (!calledIn.has(m.key)) issues.push({ level: 'warn', text: `Favor email “${m.key}” isn’t used by any favor — it never arrives.` });
    if (!SENDERS[m.from]) issues.push({ level: 'error', text: `Favor email “${m.key}” is from “${m.from}”, who isn’t in SENDERS.` });
  }
  for (const e of ENDINGS) {
    if (!e.email) continue;
    if (MAIL_BY_KEY.has(e.email)) edge(`ending:${e.id}`, `mail:${e.email}`, 'sends', 'ending reached');
    else issues.push({ level: 'error', text: `Ending “${e.id}” sends email “${e.email}”, which doesn’t exist.`, node: `ending:${e.id}` });
  }

  // What choosing a way out sets off (config/endings.ts CROSSROADS): it belongs to the chapter that leads there.
  const lastChapter = CHAPTERS.find((ch) => ch.next.some((r) => r.crossroads));
  if (lastChapter) for (const x of CROSSROADS) effects(`chapter:${lastChapter.id}`, `Crossroads: ${x.label}`, x.onChoose);

  // ---- conditions: what each trigger waits for
  /** `targets` read the condition; `kind` is the edge kind for node references. */
  const reads = (targets: string[], ctx: string, c: Cond | undefined, kind: EdgeKind = 'requires') => {
    if (!c) return;
    for (const leaf of leaves(c)) {
      const what = describeLeaf(leaf);
      const sources: string[] = [];
      let k: EdgeKind = kind;
      if ('flag' in leaf) {
        const u = use('flag', leaf.flag);
        targets.forEach((t) => u.readers.push({ node: t, ctx, detail: what }));
        sources.push(...u.setters.map((s) => s.node));
      } else if ('var' in leaf) {
        const u = use('var', leaf.var);
        targets.forEach((t) => u.readers.push({ node: t, ctx, detail: what }));
        sources.push(...u.setters.map((s) => s.node));
      } else if ('trust' in leaf) {
        const u = use('trust', leaf.trust);
        targets.forEach((t) => u.readers.push({ node: t, ctx, detail: what }));
      } else if ('chapter' in leaf) {
        sources.push(`chapter:${leaf.chapter}`);
        if (kind === 'requires') k = 'gate';
      } else if ('ended' in leaf) {
        sources.push(...ENDINGS.map((e) => `ending:${e.id}`));
        if (kind === 'requires') k = 'gate';
      } else if ('chapterDone' in leaf) {
        // A chapter is done the moment the next chapter (or an ending) begins.
        const ch = CHAPTERS.find((x) => x.id === leaf.chapterDone);
        const next = ch?.next.map((r) => (r.chapter ? `chapter:${r.chapter}` : `ending:${r.ending}`)) ?? [];
        sources.push(...next);
        if (kind === 'requires') k = 'gate';
      } else if ('replied' in leaf || 'received' in leaf || 'paid' in leaf || 'missed' in leaf) {
        const key = 'replied' in leaf ? leaf.replied : 'received' in leaf ? leaf.received : 'paid' in leaf ? leaf.paid : leaf.missed;
        sources.push(`mail:${key}`);
      } else if ('texted' in leaf || 'answered' in leaf) {
        sources.push(`beat:${'texted' in leaf ? leaf.texted : leaf.answered}`);
      } else if ('called' in leaf) {
        sources.push(`call:${leaf.called}`);
      } else if ('exit' in leaf) {
        // A way out belongs to the chapter that ends at the Crossroads.
        const ch = CHAPTERS.find((x) => x.next.some((r) => r.crossroads));
        if (!CROSSROADS.some((x) => x.id === leaf.exit)) issues.push({ level: 'error', text: `${targets.join(', ')} (${ctx}) reads way out “${leaf.exit}”, which doesn’t exist.` });
        else if (ch) sources.push(`chapter:${ch.id}`);
        if (kind === 'requires') k = 'gate';
      } else if ('objective' in leaf) {
        const ch = CHAPTERS.find((x) => x.objectives.some((o) => o.id === leaf.objective));
        if (ch) sources.push(`chapter:${ch.id}`);
        else issues.push({ level: 'error', text: `${targets.join(', ')} (${ctx}) reads objective “${leaf.objective}”, which doesn’t exist.` });
      }
      for (const s of sources) {
        if (!byId.has(s)) {
          issues.push({ level: 'error', text: `${targets.join(', ')} (${ctx}) waits for ${what}, but ${s} doesn’t exist.`, node: targets[0] });
          continue;
        }
        targets.forEach((t) => edge(s, t, k, `${what}${ctx === 'trigger' ? '' : ` · ${ctx}`}`));
      }
    }
  };
  for (const m of STORY) {
    reads([`mail:${m.key}`], 'trigger', m.when);
    m.replies?.forEach((r, i) => reads([`mail:${m.key}`], `reply #${i} offered if`, r.if, 'offers'));
    mailParts(m.body).forEach((x, i) => reads([`mail:${m.key}`], `paragraph ${i + 1} is there if`, x.if, 'offers'));
  }
  // An ending's versions, and where everyone ends up in it.
  const fates = (target: string[], where: string, list: Record<string, Fate[]> | undefined) => {
    for (const [id, lines] of Object.entries(list ?? {})) {
      if (!CONTACT_IDS.has(id)) issues.push({ level: 'error', text: `${where} has a fate for “${id}”, who isn’t a character or contact.` });
      lines.forEach((f) => reads(target, `what becomes of ${id === 'wife' ? 'your wife' : who(id)}`, f.if, 'offers'));
    }
  };
  for (const e of ENDINGS) {
    const id = `ending:${e.id}`;
    fates([id], `Ending “${e.id}”`, e.fates);
    for (const v of e.variants ?? []) {
      reads([id], `version “${v.id}” if`, v.if, 'offers');
      fates([id], `Ending “${e.id}” (${v.id})`, v.fates);
    }
  }
  for (const b of ALL_BEATS) {
    reads([`beat:${b.id}`], 'trigger', b.when);
    b.replies?.forEach((r, i) => reads([`beat:${b.id}`], `reply #${i} offered if`, r.if, 'offers'));
  }
  for (const th of THOUGHTS) reads([`thought:${th.id}`], 'trigger', th.when);
  // Fates that can end the story in any chapter (config/endings.ts FATE_RULES).
  for (const r of FATE_RULES) {
    if (!byId.has(`ending:${r.ending}`)) issues.push({ level: 'error', text: `FATE_RULES ends the story with “${r.ending}”, which isn’t an ending.` });
    else reads([`ending:${r.ending}`], 'fate (any chapter)', r.if);
  }
  for (const c of CALLS) {
    reads([`call:${c.id}`], 'trigger', c.when);
    c.choices.forEach((ch, i) => reads([`call:${c.id}`], `answer #${i} offered if`, ch.if, 'offers'));
  }
  for (const o of ORDERS) reads([`order:${o.id}`], 'trigger', o.when);
  for (const f of FAVORS) {
    reads([`favor:${f.id}`], 'offered while', f.when, 'offers');
    reads([`favor:${f.id}`], 'cheaper once', f.cheaper?.if, 'offers');
  }
  for (const tr of TRACKS) reads([`track:${tr.id}`], 'trigger', tr.unlock);
  for (const ch of CHAPTERS) {
    const next = ch.next.flatMap((r) => (r.crossroads ? CROSSROADS.flatMap((x) => x.endings.map((e) => `ending:${e.ending}`)) : [r.chapter ? `chapter:${r.chapter}` : `ending:${r.ending}`]));
    // The Crossroads: each way out you've earned, then how it ends on the day.
    if (ch.next.some((x) => x.crossroads)) {
      for (const x of CROSSROADS) {
        for (const e of x.endings) {
          const to = `ending:${e.ending}`;
          if (!byId.has(to)) {
            issues.push({ level: 'error', text: `Crossroads way out “${x.id}” ends in ${to}, which doesn’t exist.`, node: `chapter:${ch.id}` });
            continue;
          }
          edge(`chapter:${ch.id}`, to, 'next', `Crossroads: ${x.label}${e.if ? ` · if ${leaves(e.if).map(describeLeaf).join(', ')}` : ''}`);
          reads([to], `Crossroads “${x.label}” is offered if`, x.earned);
          reads([to], `Crossroads “${x.label}” ends this way if`, e.if);
        }
      }
    }
    for (const r of ch.next.filter((x) => !x.crossroads)) {
      const to = r.chapter ? `chapter:${r.chapter}` : `ending:${r.ending}`;
      if (!byId.has(to)) {
        issues.push({ level: 'error', text: `Chapter “${ch.id}” moves on to ${to}, which doesn’t exist.`, node: `chapter:${ch.id}` });
        continue;
      }
      edge(`chapter:${ch.id}`, to, 'next', r.if ? `if ${leaves(r.if).map(describeLeaf).join(', ')}` : 'otherwise');
      reads([to], `${chapterName(ch.id)} ends this way if`, r.if);
    }
    // Objectives: what completes (or fails) them leads to whatever comes after the chapter.
    for (const o of ch.objectives) {
      const ctx = `objective${o.optional ? ' (optional)' : ''}: ${o.text}`;
      reads(next, ctx, o.done, 'objective');
      reads(next, `${ctx} — fails`, o.fail, 'objective');
    }
  }

  // Relationships map (config/relationships.ts): what its labels read counts as a reader (node "rel:…").
  const relReads = (where: string, ctx: string, c: Cond | undefined) => {
    for (const leaf of c ? leaves(c) : []) {
      const reader = { node: `rel:${where}`, ctx, detail: describeLeaf(leaf) };
      if ('flag' in leaf) use('flag', leaf.flag).readers.push(reader);
      else if ('var' in leaf) use('var', leaf.var).readers.push(reader);
      else if ('trust' in leaf) use('trust', leaf.trust).readers.push(reader);
    }
  };
  for (const c of CONTACTS) {
    const name = c.id === 'wife' ? 'your wife' : who(c.id);
    relReads(name, 'met when', c.met);
    c.bonds?.forEach((b) => relReads(name, `label “${b.label}”`, b.when));
  }
  // What every ending's fates page falls back on, and its list of who has seen your face.
  for (const [id, lines] of Object.entries(DEFAULT_FATES)) lines.forEach((f) => relReads(who(id), 'what becomes of them', f.if));
  WIFE_CODA.forEach((f) => relReads('your wife', 'what becomes of her', f.if));
  FACES.forEach((f) => relReads(who(f.who), 'has seen your face if', f.if));
  for (const x of TIES) relReads(`${who(x.from)} → ${who(x.to)}`, `arrow “${x.label}”`, x.when);

  // ---- lint
  for (const u of state.values()) {
    if (u.type === 'flag' && !u.setters.length) issues.push({ level: 'warn', text: `Flag “${u.name}” is read but never set — whatever waits for it can’t happen.`, node: u.readers[0]?.node });
    if (u.type === 'var' && !u.setters.length) issues.push({ level: 'warn', text: `Variable “${u.name}” is read but nothing changes it.`, node: u.readers[0]?.node });
    if (u.type === 'flag' && !u.readers.length) issues.push({ level: 'info', text: `Flag “${u.name}” is set but nothing reads it yet.`, node: u.setters[0]?.node });
  }
  const sent = new Set(edges.filter((e) => e.kind === 'sends').map((e) => e.to));
  for (const n of nodes) {
    if ((n.kind === 'mail' || n.kind === 'beat' || n.kind === 'thought' || n.kind === 'call') && !n.when && !sent.has(n.id) && !FAMILY_STARTED.has(n.id)) {
      const what = n.kind === 'mail' ? 'Email' : n.kind === 'beat' ? (chatOfBeat(n.key) === 'ruby' ? 'Ruby beat' : 'Wife beat') : n.kind === 'call' ? 'Call' : 'Thought';
      issues.push({ level: 'warn', text: `${what} “${n.key}” has no trigger and nothing sends it — it never happens.`, node: n.id });
    }
  }
  const reached = new Set(edges.filter((e) => e.kind === 'next').map((e) => e.to));
  // Endings that come from a fate rule, walking away or bankruptcy aren't reached by a chapter.
  for (const r of FATE_RULES) reached.add(`ending:${r.ending}`);
  for (const e of ENDINGS) if (e.via) reached.add(`ending:${e.id}`);
  for (const n of nodes) {
    if ((n.kind === 'chapter' && n.key !== CHAPTERS[0]?.id) || n.kind === 'ending') {
      if (!reached.has(n.id)) issues.push({ level: 'warn', text: `${n.title} is never reached: no chapter moves on to it.`, node: n.id });
    }
  }
  for (const ch of CHAPTERS) {
    if (!ch.next.some((r) => !r.if)) issues.push({ level: 'info', text: `${chapterName(ch.id)} has no fallback “next” rule (one without “if”) — it can get stuck.`, node: `chapter:${ch.id}` });
  }

  // Relationships map (config/relationships.ts): every id must be someone who can be met.
  for (const c of CONTACTS) {
    const named = CHARACTERS.some((x) => x.id === c.id) || c.name || c.label;
    if (!named) issues.push({ level: 'error', text: `Relationships contact “${c.id}” isn’t a story character and has no name or label.` });
  }
  for (const x of TIES) {
    for (const end of [x.from, x.to]) {
      if (!CONTACT_IDS.has(end)) issues.push({ level: 'error', text: `Relationships tie “${x.id}” connects “${end}”, who isn’t a character or contact.` });
    }
  }
  for (const c of CONTACTS) for (const leaf of c.met ? leaves(c.met) : []) if ('met' in leaf && !CONTACT_IDS.has(leaf.met)) issues.push({ level: 'error', text: `Contact “${c.id}” waits to meet “${leaf.met}”, who doesn’t exist.` });

  const order = { error: 0, warn: 1, info: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level]);
  const stateList = [...state.values()].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
  return { nodes, byId, edges, state: stateList, issues };
}
