import { CITIES, START_CITY } from '../config/cities';
import { TRACKS } from '../config/music';
import { CHAPTERS, CHARACTERS, ENDINGS, type Cond } from '../config/plot';
import type { StoryEffect } from '../config/story';
import { msg, type Text } from '../i18n';
import { clamp } from '../util/format';
import { publishCustom } from './news';
import { think } from './thoughts';
import { meet } from './relations';
import { effectCity, endModifiers, grantPerk, reopenVenues } from './favors';
import { spawnReferrals } from './inquiries';
import type { Game } from './game';
import type { GameState, JournalEntry, MailMessage } from './types';

const CHAPTER_BY_ID = new Map(CHAPTERS.map((c) => [c.id, c]));

export const chapterNumber = (id: string) => CHAPTERS.findIndex((c) => c.id === id) + 1;

function mailByKey(s: GameState, key: string): MailMessage | undefined {
  return s.mail?.find((m) => m.key === key);
}

/** Evaluates a story condition against the current game. */
export function evalCond(game: Game, c: Cond): boolean {
  const s = game.state;
  const p = s.plot;
  if ('all' in c) return c.all.every((x) => evalCond(game, x));
  if ('any' in c) return c.any.some((x) => evalCond(game, x));
  if ('not' in c) return !evalCond(game, c.not);
  if ('flag' in c) return (s.flags ?? []).includes(c.flag);
  if ('goal' in c) return s.goalsDone.includes(c.goal);
  if ('chapterDone' in c) return !!p?.done.includes(c.chapterDone);
  if ('chapter' in c) return !!p && !p.ending && p.chapter === c.chapter;
  if ('hoursInChapter' in c) return !!p && s.minute - p.chapterStart >= c.hoursInChapter * 60;
  if ('day' in c) return game.day > c.day || (game.day === c.day && game.hour >= (c.hour ?? 0));
  if ('cash' in c) return s.cash >= c.cash;
  if ('served' in c) return s.stats.served >= c.served;
  if ('venues' in c) return s.venues.length >= c.venues;
  if ('unlocked' in c) return !!s.cities[c.unlocked]?.unlocked;
  if ('rep' in c) return (s.cities[c.city ?? START_CITY]?.rep ?? 0) >= c.rep;
  if ('heat' in c) return c.city ? (s.cities[c.city]?.heat ?? 0) >= c.heat : Object.values(s.cities).some((x) => x.unlocked && x.heat >= c.heat);
  if ('trust' in c) {
    const t = p?.trust[c.trust] ?? 0;
    return (c.atLeast === undefined || t >= c.atLeast) && (c.below === undefined || t < c.below);
  }
  if ('paid' in c) return mailByKey(s, c.paid)?.payment?.status === 'paid';
  if ('missed' in c) return mailByKey(s, c.missed)?.payment?.status === 'missed';
  if ('replied' in c) {
    const m = mailByKey(s, c.replied);
    if (!m || m.replied === undefined) return false;
    return c.choice === undefined || (m.replies?.[m.replied]?.t ?? m.replied) === c.choice;
  }
  if ('received' in c) return !!mailByKey(s, c.received);
  if ('objective' in c) return p?.objectives[c.objective] === 'done';
  if ('busts' in c) return s.stats.busts >= c.busts;
  if ('hired' in c) return s.staff.some((x) => x.role === c.hired);
  if ('var' in c) {
    const v = s.vars?.[c.var] ?? 0;
    return (c.atLeast === undefined || v >= c.atLeast) && (c.below === undefined || v < c.below);
  }
  if ('met' in c) return s.relations?.met[c.met] !== undefined;
  if ('texted' in c) return !!s.home?.started.includes(c.texted);
  if ('answered' in c) {
    const a = s.home?.answers[c.answered];
    return a !== undefined && (c.choice === undefined || a === c.choice);
  }
  return false;
}

export function journal(game: Game, kind: JournalEntry['kind'], text: Text) {
  const p = game.state.plot;
  if (!p) return;
  p.journal.push({ minute: game.state.minute, kind, text });
  if (p.journal.length > 200) p.journal.splice(0, p.journal.length - 200);
}

export function addTrust(game: Game, who: string, amount: number) {
  const p = game.state.plot;
  if (p) p.trust[who] = clamp((p.trust[who] ?? 0) + amount, -100, 100);
}

/** Queues a story email (each story email is sent at most once). */
export function scheduleEmail(game: Game, key: string, delayHours: number) {
  const s = game.state;
  const done = (s.storyDone ??= []);
  if (done.includes(key)) return;
  done.push(key);
  (s.mailQueue ??= []).push({ key, at: s.minute + Math.round(delayHours * 60) });
}

/** Queues a Home chat beat (each beat happens at most once). It starts when due and she's awake. */
export function scheduleText(game: Game, key: string, delayHours: number) {
  const h = game.state.home;
  if (!h || h.started.includes(key) || h.queue.some((q) => q.key === key)) return;
  h.queue.push({ key, at: game.state.minute + Math.round(delayHours * 60) });
}

/** Applies story effects. `kind` decides how journal lines are filed. */
export function applyEffects(game: Game, effects: StoryEffect[], mail?: MailMessage, kind: JournalEntry['kind'] = 'event') {
  const s = game.state;
  for (const e of effects) {
    const city = effectCity(game, 'city' in e ? e.city : undefined);
    switch (e.kind) {
      case 'cash':
        game.book('Story', e.amount, e.memo);
        break;
      case 'rep':
        game.addRep(city, e.amount);
        break;
      case 'heat':
        game.addHeat(city, e.amount);
        break;
      case 'modifier':
        game.addModifier(city, e.mod, e.mult, e.days, msg(e.label));
        break;
      case 'flag': {
        const flags = (s.flags ??= []);
        if (!flags.includes(e.flag)) flags.push(e.flag);
        break;
      }
      case 'trust':
        addTrust(game, e.who, e.amount);
        break;
      case 'journal':
        journal(game, kind, msg(e.text));
        break;
      case 'email':
        scheduleEmail(game, e.key, e.delayHours);
        break;
      case 'vandalism': {
        const venues = game.venuesIn(city);
        if (!venues.length) break;
        const v = game.rng.pick(venues);
        v.condition = Math.max(0, v.condition - e.condition);
        game.log('bad', msg('🪟 Someone smashed the windows at {venue}. Cleanliness −{n}.', { venue: v.name, n: e.condition }), city, true);
        break;
      }
      case 'article': {
        const vars = { city: msg(CITIES[city].name) };
        publishCustom(game, { category: e.category, headline: msg(e.headline, vars), deck: msg(e.deck, vars), body: msg(e.body, vars), cityId: city });
        break;
      }
      case 'cancelPayment':
        if (mail?.payment?.status === 'open') mail.payment.status = 'cancelled';
        break;
      case 'var': {
        const vars = (s.vars ??= {});
        vars[e.name] = (vars[e.name] ?? 0) + e.amount;
        break;
      }
      case 'text':
        scheduleText(game, e.key, e.delayHours);
        break;
      case 'think':
        think(game, e.key, e.delayHours ?? 0);
        break;
      case 'meet':
        meet(game, e.who);
        break;
      case 'perk':
        grantPerk(game, e.perk, city, e.days, e.by ?? '');
        break;
      case 'reopen':
        reopenVenues(game, city);
        break;
      case 'endMods':
        endModifiers(game, e.mod, city);
        break;
      case 'clients':
        spawnReferrals(game, city, e.count, e.tier, e.text);
        break;
    }
  }
  game.changed();
}

/** Creates the story state on a new game, or on an old save that predates the story. */
export function ensurePlot(game: Game) {
  const s = game.state;
  // Soundtrack unlocks: an old save that predates them catches up without fanfare.
  if (s.plot) {
    if (!s.tracks) tickMusic(game, true);
    return;
  }
  s.plot = {
    chapter: CHAPTERS[0].id,
    chapterStart: s.minute,
    done: [],
    objectives: {},
    trust: Object.fromEntries(CHARACTERS.map((c) => [c.id, c.trust])),
    journal: [],
    cards: [],
  };
  journal(game, 'chapter', msg('Chapter {n} — {title}', { n: 1, title: msg(CHAPTERS[0].title) }));
  // An old save may already meet early objectives: catch up without fanfare.
  tickPlot(game, true);
}

function startChapter(game: Game, id: string, silent: boolean) {
  const p = game.state.plot!;
  const ch = CHAPTER_BY_ID.get(id);
  if (!ch) return;
  p.chapter = id;
  p.chapterStart = game.state.minute;
  journal(game, 'chapter', msg('Chapter {n} — {title}', { n: chapterNumber(id), title: msg(ch.title) }));
  if (ch.onStart) applyEffects(game, ch.onStart);
  if (silent) p.cards.push(id);
  else game.emit({ type: 'chapter', id });
  game.changed();
}

function reachEnding(game: Game, id: string, silent: boolean) {
  const p = game.state.plot!;
  const e = ENDINGS.find((x) => x.id === id);
  p.ending = id;
  journal(game, 'chapter', msg('Ending — {title}', { title: msg(e?.title ?? id) }));
  if (e?.email) scheduleEmail(game, e.email, 0);
  if (!silent) game.emit({ type: 'ending', id });
  game.changed();
}

/**
 * Checks the current chapter's objectives and moves the story on when they are all resolved,
 * then unlocks any soundtrack tracks that are now due. Runs hourly and right after story
 * decisions or payments.
 */
export function tickPlot(game: Game, silent = false) {
  advancePlot(game, silent);
  tickMusic(game, silent);
}

/** Unlocks soundtrack tracks (config/music.ts) whose condition holds. Unlocks are permanent. */
function tickMusic(game: Game, silent: boolean) {
  const have = (game.state.tracks ??= []);
  for (const tr of TRACKS) {
    if (have.includes(tr.id) || (tr.unlock && !evalCond(game, tr.unlock))) continue;
    have.push(tr.id);
    if (!silent) game.emit({ type: 'track', id: tr.id });
  }
}

function advancePlot(game: Game, silent: boolean) {
  const p = game.state.plot;
  if (!p || p.ending) return;
  for (let guard = 0; guard < CHAPTERS.length + 1; guard++) {
    const ch = CHAPTER_BY_ID.get(p.chapter);
    if (!ch) return;
    for (const o of ch.objectives) {
      if (p.objectives[o.id]) continue;
      let status: 'done' | 'failed' | null = null;
      if (evalCond(game, o.done)) status = 'done';
      else if (o.fail && evalCond(game, o.fail)) status = 'failed';
      if (!status) continue;
      p.objectives[o.id] = status;
      journal(game, 'objective', status === 'done' ? msg('Objective complete: {objective}', { objective: msg(o.text) }) : msg('Objective failed: {objective}', { objective: msg(o.text) }));
      if (!silent) game.emit({ type: 'objective', id: o.id, text: o.text, status });
      game.changed();
    }
    if (!ch.objectives.every((o) => o.optional || p.objectives[o.id])) return;
    p.done.push(ch.id);
    const rule = ch.next.find((r) => !r.if || evalCond(game, r.if));
    if (rule?.ending) {
      reachEnding(game, rule.ending, silent);
      return;
    }
    if (!rule?.chapter) return;
    startChapter(game, rule.chapter, silent);
  }
}
