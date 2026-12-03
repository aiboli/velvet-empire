import { CHARACTERS } from '../config/plot';
import { SENDERS } from '../config/story';
import { CONTACTS, TIES, type Contact, type Tie } from '../config/relationships';
import { evalCond } from './plot';
import type { Game } from './game';

/**
 * Relationships (content in config/relationships.ts): who you've met, and which connections
 * between them have come to light — remembered in the save with when it happened. The
 * Relationships app draws it; the Casebook lists the same people.
 */

/** Your wife's id on the map (she isn't a story character). */
export const WIFE_CONTACT = 'wife';

/** Someone on the map, resolved: a story character's details come from config/plot.ts. Text is English source. */
export interface Person {
  id: string;
  /** A real name (shown as is), or — when `isLabel` — a label to translate (“Wife”). */
  name: string;
  isLabel: boolean;
  emoji: string;
  role: string;
  hue: number;
  blurb: string;
  /** A story character: has trust (−100…100). */
  character: boolean;
  /** Degrees clockwise from the top. */
  angle: number;
  src: Contact;
}

const CHARACTER_BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]));

/** Everyone who can be on the map: the configured contacts, then any story character they leave out. */
const ALL: Contact[] = [...CONTACTS, ...CHARACTERS.filter((c) => !CONTACTS.some((x) => x.id === c.id)).map((c) => ({ id: c.id }))];

export const PEOPLE: Person[] = ALL.map((c, i) => {
  const ch = CHARACTER_BY_ID.get(c.id);
  return {
    id: c.id,
    name: c.label ?? c.name ?? ch?.name ?? c.id,
    isLabel: !!c.label,
    emoji: c.emoji ?? '',
    role: c.role ?? ch?.role ?? '',
    hue: c.hue ?? ch?.hue ?? 0,
    blurb: c.blurb ?? ch?.blurb ?? '',
    character: !!ch,
    angle: c.angle ?? (i * 360) / ALL.length,
    src: c,
  };
});

const PERSON_BY_ID = new Map(PEOPLE.map((p) => [p.id, p]));

export const person = (id: string): Person | undefined => PERSON_BY_ID.get(id);

export const isMet = (game: Game, id: string) => game.state.relations?.met[id] !== undefined;

/** People you've met, in map order. */
export const metPeople = (game: Game): Person[] => PEOPLE.filter((p) => isMet(game, p.id));

/** Connections that have come to light. */
export const knownTies = (game: Game): Tie[] => TIES.filter((x) => game.state.relations?.ties[x.id] !== undefined);

/** What someone is to you right now (English source), or null — then their trust says it. */
export function bondOf(game: Game, id: string): string | null {
  const bonds = PERSON_BY_ID.get(id)?.src.bonds ?? [];
  return bonds.find((b) => !b.when || evalCond(game, b.when))?.label ?? null;
}

/** Their trust in you, for story characters (−100…100); null for anyone else. */
export function trustOf(game: Game, id: string): number | null {
  const ch = CHARACTER_BY_ID.get(id);
  if (!ch) return null;
  return Math.round(game.state.plot?.trust[id] ?? ch.trust);
}

/** Connections that come to light now: both people known, and the tie's condition holds. */
function revealTies(game: Game, silent: boolean) {
  const r = game.state.relations;
  if (!r) return;
  for (const x of TIES) {
    if (r.ties[x.id] !== undefined || r.met[x.from] === undefined || r.met[x.to] === undefined) continue;
    if (x.when && !evalCond(game, x.when)) continue;
    r.ties[x.id] = game.state.minute;
    if (!silent) game.emit({ type: 'tie', id: x.id });
    game.changed();
  }
}

/** You meet someone: they join your map (once). Ids that aren't on the map are ignored. */
export function meet(game: Game, id: string, silent = false) {
  const r = game.state.relations;
  if (!r || !PERSON_BY_ID.has(id) || r.met[id] !== undefined) return;
  r.met[id] = game.state.minute;
  if (!silent) game.emit({ type: 'met', id });
  revealTies(game, silent);
  game.changed();
}

/** Every game minute: people whose `met` condition now holds, and connections that came to light. */
export function tickRelations(game: Game) {
  const r = game.state.relations;
  if (!r) return;
  for (const p of PEOPLE) {
    if (p.src.met && r.met[p.id] === undefined && evalCond(game, p.src.met)) meet(game, p.id);
  }
  revealTies(game, false);
}

/** When you first heard from someone in a save made before the map existed, or null. */
function firstContact(game: Game, p: Person): number | null {
  const s = game.state;
  const addr = SENDERS[p.id]?.address;
  let at: number | null = null;
  for (const m of s.mail ?? []) if (addr && m.fromAddr === addr) at = Math.min(at ?? m.minute, m.minute);
  if (p.id === WIFE_CONTACT) {
    const first = s.home?.thread.find((x) => x.from === 'her');
    if (first) at = Math.min(at ?? first.minute, first.minute);
  }
  if (at === null && p.src.met && evalCond(game, p.src.met)) at = s.minute;
  return at;
}

/** Creates the map on a save from before it existed: everyone you've already heard from, quietly. */
export function ensureRelations(game: Game) {
  const s = game.state;
  if (s.relations) return;
  s.relations = { met: {}, ties: {}, seen: 0 };
  for (const p of PEOPLE) {
    const at = firstContact(game, p);
    if (at !== null) s.relations.met[p.id] = at;
  }
  revealTies(game, true);
}
