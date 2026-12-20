import { BALANCE } from '../config/game';
import { CITIES, START_CITY } from '../config/cities';
import { BEATS, SCENES, SCENE_RULES, type SceneBeat } from '../config/scenes';
import { msg, type Params, type Text } from '../i18n';
import { nameOf, perkActive, warnedRaids } from './favors';
import { evalCond } from './plot';
import type { Game } from './game';
import type { SceneKind, SceneEntry, Venue } from './types';

/**
 * Street scenes (content in config/scenes.ts): what's going on out in the city because of you.
 *
 * The simulation only says what is happening, where and until when. The streets (render/scenes/)
 * and the City plan (ui/cityMap.ts) draw it from here, so a scene is still there after a reload,
 * in another city's streets when you get there, and on the map.
 *
 * Two sources: scenes kept in the save (a sting, smashed windows, the story's BEATS), which end
 * at their hour, and scenes read off the state of things (patrols while heat is high, borrowed
 * muscle while the favor lasts), which are there for as long as their reason is.
 */

/** A scene as the streets, the City plan and its card see it. */
export interface LiveScene {
  /** The same for as long as it lasts: `s12` for one kept in the save, `posted:3` for one read off the state of things. */
  key: string;
  kind: SceneKind;
  city: string;
  lot?: number;
  place?: string;
  /** Game minutes: when it began, and when it ends, where that's known. */
  at?: number;
  until?: number;
  look?: string;
  p: Params;
  why?: Text;
}

const BEAT_BY_ID = new Map(BEATS.map((b) => [b.id, b]));
/** Story scenes that start on their own. */
const TRIGGERED = BEATS.filter((b) => b.when);
/** Nobody hangs about at a door the police have closed. */
const SCATTER = new Set<SceneKind>(['spotted', 'ejected', 'stakeout', 'guards', 'muscle', 'press', 'flowers']);
/** The police, while it's happening. Once they're done, one car stays (`posted`). */
const BUST = new Set<SceneKind>(['sting', 'raid']);

/** Creates the state on a save from before scenes existed: whatever is already past is skipped. */
export function ensureScenes(game: Game) {
  const s = game.state;
  if (s.scenes) return;
  s.scenes = { list: [], played: TRIGGERED.filter((b) => evalCond(game, b.when!)).map((b) => b.id), queue: [] };
}

interface SceneOpts {
  p?: Params;
  why?: Text;
  look?: string;
  /** Default: the kind's own (config/scenes.ts). */
  hours?: number;
}

/** Something starts happening outside a venue, or somewhere in town. Returns its key. */
export function addScene(game: Game, kind: SceneKind, where: Venue | { city: string; place: string }, o: SceneOpts = {}): string {
  const st = game.state.scenes;
  if (!st) return '';
  const now = game.state.minute;
  const at = 'place' in where ? { city: where.city, place: where.place } : { city: where.cityId, lot: where.lot };
  // More of the same in the same spot: it starts over.
  st.list = st.list.filter((x) => !(x.kind === kind && x.city === at.city && x.place === ('place' in at ? at.place : undefined) && x.lot === ('lot' in at ? at.lot : undefined)));
  const p: Params = { ...('place' in where ? {} : { venue: where.name }), ...o.p };
  const scene: SceneEntry = { id: game.nextId(), kind, ...at, at: now, until: now + Math.round((o.hours ?? SCENES[kind].hours ?? 1) * 60), p };
  if (o.look) scene.look = o.look;
  if (o.why) scene.why = o.why;
  st.list.push(scene);
  return `s${scene.id}`;
}

/** Scenes whose reason has gone: the glass is swept up, the venue is open again. */
export function endScenes(game: Game, over: (s: SceneEntry) => boolean) {
  const st = game.state.scenes;
  if (st) st.list = st.list.filter((x) => !over(x));
}

/** The same, outside one venue. */
export const endScenesAt = (game: Game, v: Venue, ...kinds: SceneKind[]) => endScenes(game, (x) => x.city === v.cityId && x.lot === v.lot && kinds.includes(x.kind));

// ------------------------------------------------------------------ the story's scenes

/** Plays a story scene now, unless it already has. */
function playBeat(game: Game, b: SceneBeat) {
  const st = game.state.scenes!;
  if (st.played.includes(b.id)) return;
  st.played.push(b.id);
  st.queue = st.queue.filter((q) => q.key !== b.id);
  const city = b.city ?? START_CITY;
  const opts: SceneOpts = { look: b.look, hours: b.hours };
  let spots: (Venue | { city: string; place: string })[] = [{ city, place: b.place }];
  if (b.place === 'venues' || b.place === 'venue') {
    const open = game.venuesIn(city).filter((v) => game.isOpen(v));
    spots = b.place === 'venues' ? open : open.slice(0, 1);
  }
  const keys = spots.map((x) => addScene(game, b.kind, x, opts));
  if (keys.length) game.emit({ type: 'scene', city, key: keys[0] });
  game.changed();
}

/** Plays a story scene now, or after `delayHours` game hours (what the `scene` story effect does). */
export function startScene(game: Game, id: string, delayHours = 0) {
  const st = game.state.scenes;
  const b = BEAT_BY_ID.get(id);
  if (!b) {
    if (import.meta.env?.DEV) console.warn(`Scenes: no scene “${id}” in config/scenes.ts BEATS`);
    return;
  }
  if (!st || st.played.includes(id) || st.queue.some((q) => q.key === id)) return;
  st.queue.push({ key: id, at: game.state.minute + Math.round(delayHours * 60) });
  if (delayHours <= 0) tickScenes(game);
}

/** Whether a scene may start at this hour (a meeting at nine doesn't start at noon). */
function inHours(game: Game, b: SceneBeat): boolean {
  if (!b.between) return true;
  const [from, to] = b.between, h = game.hour;
  return from < to ? h >= from && h < to : h >= from || h < to;
}

/** Every game minute: what's over goes, and the story's scenes that are due start. */
export function tickScenes(game: Game) {
  const st = game.state.scenes;
  if (!st) return;
  const now = game.state.minute;
  if (st.list.some((x) => x.until <= now || (x.lot !== undefined && !game.venueAt(x.city, x.lot)))) {
    st.list = st.list.filter((x) => x.until > now && (x.lot === undefined || game.venueAt(x.city, x.lot)));
  }
  for (const q of [...st.queue]) {
    const b = BEAT_BY_ID.get(q.key);
    if (!b) st.queue = st.queue.filter((x) => x !== q);
    else if (q.at <= now && inHours(game, b)) playBeat(game, b);
  }
  for (const b of TRIGGERED) {
    if (!st.played.includes(b.id) && inHours(game, b) && evalCond(game, b.when!)) playBeat(game, b);
  }
}

// ------------------------------------------------------------------ what's going on

/** Everything going on in a city's streets because of you, the loudest first. */
export function scenesIn(game: Game, city: string): LiveScene[] {
  const s = game.state;
  const cs = s.cities[city];
  if (!cs?.unlocked) return [];
  const now = s.minute;
  const venues = game.venuesIn(city);
  const shut = (lot: number) => venues.some((v) => v.lot === lot && v.closedUntil > now);
  const out: LiveScene[] = [];
  const busy = new Set<number>();
  for (const x of s.scenes?.list ?? []) {
    if (x.city !== city || x.until <= now) continue;
    if (x.lot !== undefined) {
      if (!venues.some((v) => v.lot === x.lot) || (SCATTER.has(x.kind) && shut(x.lot))) continue;
      if (BUST.has(x.kind)) busy.add(x.lot);
    }
    out.push({ key: `s${x.id}`, kind: x.kind, city, lot: x.lot, place: x.place, at: x.at, until: x.until, look: x.look, p: x.p ?? {}, why: x.why });
  }
  for (const v of venues) {
    // The police have it shut: after the sting, or on a save from before there were scenes.
    if (v.closedUntil > now && !busy.has(v.lot)) out.push({ key: `posted:${v.id}`, kind: 'posted', city, lot: v.lot, until: v.closedUntil, p: { venue: v.name } });
  }
  for (const r of warnedRaids(game)) {
    const v = r.city === city ? venues.find((x) => x.id === r.venueId) : undefined;
    if (v && !shut(v.lot)) out.push({ key: `stakeout:${v.id}`, kind: 'stakeout', city, lot: v.lot, until: r.at, p: { venue: v.name, who: nameOf(r.by) } });
  }
  // A police operation: the strongest one in effect gives its name.
  const ops = s.modifiers.filter((m) => m.cityId === city && m.kind === 'police' && m.mult > 1 && (m.from ?? 0) <= now && m.until > now);
  if (ops.length) {
    const top = ops.reduce((a, b) => (b.mult > a.mult ? b : a));
    out.push({ key: 'checkpoint', kind: 'checkpoint', city, until: Math.max(...ops.map((m) => m.until)), p: { city: msg(CITIES[city].name), label: top.label } });
  }
  if (cs.heat >= SCENE_RULES.patrolHeat && venues.length) {
    const heat = Math.round(cs.heat);
    out.push({ key: 'patrol', kind: 'patrol', city, look: cs.heat >= SCENE_RULES.patrolHeat2 ? 'two' : undefined, p: { city: msg(CITIES[city].name), heat, n: BALANCE.raidHeatThreshold } });
  }
  const guard = perkActive(game, 'guard', city);
  if (guard) {
    for (const v of venues) if (!shut(v.lot)) out.push({ key: `guards:${v.id}`, kind: 'guards', city, lot: v.lot, until: guard.until, p: { venue: v.name, who: nameOf(guard.by) } });
  }
  return out;
}

/** The scene with this key, if it's still going on. */
export function sceneByKey(game: Game, city: string, key: string): LiveScene | undefined {
  return scenesIn(game, city).find((x) => x.key === key);
}

/** What its card says: the title, what you see, and what you did that led to it. */
export function sceneText(x: LiveScene): { title: Text; text: Text; why: Text | null } {
  const spec = SCENES[x.kind];
  const pick = (v: string | Record<string, string> | undefined) => (typeof v === 'string' ? v : v?.[x.look ?? ''] ?? null);
  const why = pick(spec.why);
  return { title: msg(spec.title, x.p), text: msg(pick(spec.text) ?? '', x.p), why: x.why ?? (why ? msg(why, x.p) : null) };
}
