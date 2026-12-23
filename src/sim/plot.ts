import { CITIES, START_CITY } from '../config/cities';
import { WEEKDAYS } from '../config/game';
import { TRACKS } from '../config/music';
import { CHAPTERS, CHARACTERS, COMPANION_TRUST, ENDINGS, type Cond } from '../config/plot';
import { CROSSROADS, CROSSROADS_RULES, FATE_RULES, type Ending, type Exit } from '../config/endings';
import { saveGame } from './save';
import type { StoryEffect } from '../config/story';
import { msg, type Text } from '../i18n';
import { clamp } from '../util/format';
import { publishCustom } from './news';
import { think } from './thoughts';
import { scheduleCall } from './calls';
import { meet } from './relations';
import { effectCity, endModifiers, grantPerk, reopenVenues } from './favors';
import { addScene, startScene } from './scenes';
import { spawnReferrals } from './inquiries';
import { declineOrder } from './orders';
import { familyCond, owedHome, sendHome } from './family';
import type { Game } from './game';
import { chatOfBeat, chatState } from './chats';
import type { Companion, GameState, JournalEntry, MailMessage } from './types';

const CHAPTER_BY_ID = new Map(CHAPTERS.map((c) => [c.id, c]));

export const chapterNumber = (id: string) => CHAPTERS.findIndex((c) => c.id === id) + 1;

/**
 * The midnight the current chapter runs up to (config/plot.ts Chapter.deadline), as a game minute:
 * the end of the first Friday at least `after` hours after the chapter began.
 */
export function chapterDeadline(game: Game): number | undefined {
  const p = game.state.plot;
  const rule = p && CHAPTER_BY_ID.get(p.chapter)?.deadline;
  if (!p || !rule) return undefined;
  const from = p.chapterStart + rule.after * 60;
  // A day's midnight is the minute the next one starts; Day 1 is WEEKDAYS[0].
  let day = Math.ceil(from / 1440);
  while (WEEKDAYS[(day - 1) % 7] !== rule.weekday) day++;
  return day * 1440;
}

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
  if ('ended' in c) return !!p?.ending;
  if ('exit' in c) return !!p && !p.ending && p.exit?.id === c.exit;
  if ('morale' in c) return s.companions.length > 0 && s.companions.reduce((sum, x) => sum + x.morale, 0) / s.companions.length >= c.morale;
  if ('chapter' in c) return !!p && !p.ending && p.chapter === c.chapter;
  if ('hoursInChapter' in c) return !!p && s.minute - p.chapterStart >= c.hoursInChapter * 60;
  if ('deadline' in c) {
    const at = chapterDeadline(game);
    return at !== undefined && s.minute >= at - c.deadline * 60;
  }
  if ('day' in c) return game.day > c.day || (game.day === c.day && game.hour >= (c.hour ?? 0));
  if ('time' in c) {
    const [from, to] = c.time;
    if (c.weekday && (game.weekday === 'Sat' || game.weekday === 'Sun')) return false;
    return from < to ? game.hour >= from && game.hour < to : game.hour >= from || game.hour < to;
  }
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
  if ('texted' in c) return !!chatState(s, chatOfBeat(c.texted))?.started.includes(c.texted);
  if ('answered' in c) {
    const a = chatState(s, chatOfBeat(c.answered))?.answers[c.answered];
    return a !== undefined && (c.choice === undefined || a === c.choice);
  }
  if ('called' in c) {
    const a = s.calls?.done[c.called];
    return a !== undefined && (c.choice === undefined || a === c.choice);
  }
  if ('family' in c) return familyCond(game, c.family);
  if ('works' in c) return s.companions.some((x) => x.storyId === c.works);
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

/**
 * A companion who is also a story character (Ruby) notices how you treat her (config/plot.ts
 * COMPANION_TRUST): a bonus, a raise, a lower cut, a night in a cell. Nothing for anyone else.
 */
export function treatCompanion(game: Game, c: Companion, how: 'bonus' | 'raise' | 'lowerCut' | 'detained') {
  if (c.storyId) addTrust(game, c.storyId, COMPANION_TRUST[how]);
}

/** 06:00, after morale has moved: a good mood earns her trust, a bad one costs it. */
export function morningTrust(game: Game, c: Companion) {
  if (!c.storyId) return;
  const T = COMPANION_TRUST;
  if (c.morale >= T.high) addTrust(game, c.storyId, T.up);
  else if (c.morale <= T.low) addTrust(game, c.storyId, -T.down);
}

/** Queues a story email (each story email is sent at most once). */
export function scheduleEmail(game: Game, key: string, delayHours: number) {
  const s = game.state;
  const done = (s.storyDone ??= []);
  if (done.includes(key)) return;
  done.push(key);
  (s.mailQueue ??= []).push({ key, at: s.minute + Math.round(delayHours * 60) });
}

/** Queues a beat in your wife's chat or Ruby's (each beat happens at most once). It starts when due and she's awake. */
export function scheduleText(game: Game, key: string, delayHours: number) {
  const h = chatState(game.state, chatOfBeat(key));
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
      case 'morale': {
        const c = s.companions.find((x) => x.storyId === e.who);
        if (c) game.addMorale(c, e.amount);
        break;
      }
      case 'dayOff': {
        const c = s.companions.find((x) => x.storyId === e.who);
        if (c && !c.unavailableReason) {
          c.unavailableUntil = s.minute + e.hours * 60;
          c.unavailableReason = 'dayoff';
        }
        break;
      }
      case 'declineOrder':
        declineOrder(game, e.order);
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
        const scene = addScene(game, 'glass', v, { why: e.why ? msg(e.why) : undefined });
        game.log('bad', msg('🪟 Someone smashed the windows at {venue}. Cleanliness −{n}.', { venue: v.name, n: e.condition }), city, true, scene);
        break;
      }
      case 'article': {
        const vars = { city: msg(CITIES[city].name) };
        publishCustom(game, { category: e.category, headline: msg(e.headline, vars), deck: msg(e.deck, vars), body: msg(e.body, vars), cityId: city, front: e.front, author: e.by, art: e.art });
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
      case 'call':
        scheduleCall(game, e.key, e.delayHours ?? 0);
        break;
      case 'scene':
        startScene(game, e.key, e.delayHours ?? 0);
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
      case 'sendHome': {
        // As much of it as the account allows (her chat checks the balance before you answer).
        const amount = Math.min(Math.round(owedHome(game) * (e.share ?? 1)), Math.max(0, Math.floor(s.cash)));
        sendHome(game, amount);
        break;
      }
    }
  }
  game.changed();
}

/** Creates the story state on a new game, or on an old save that predates the story. */
export function ensurePlot(game: Game) {
  const s = game.state;
  // Soundtrack unlocks: a save catches up without fanfare on songs it already qualifies for (an
  // old save from before the soundtrack, or songs added to the game since it was made).
  if (s.plot) {
    // Characters added since the save was made start at their own trust, and a save from before
    // Ruby was in the story finds her: the companion you started with.
    for (const c of CHARACTERS) s.plot.trust[c.id] ??= c.trust;
    if (!s.companions.some((x) => x.storyId === 'ruby')) {
      const ruby = s.companions.find((x) => x.name === 'Ruby' && x.hiredDay === 1 && x.cityId === START_CITY);
      if (ruby) ruby.storyId = 'ruby';
    }
    // Calloway's coffee used to have three answers: “Send Ruby” and “Only by phone” now sit between
    // them, and whoever met her before that went in person.
    const coffee = mailByKey(s, 'calloway');
    if (coffee?.replies?.length === 3 && (coffee.replies[1].t ?? 1) === 1) coffee.replies.forEach((r, i) => (r.t = [0, 3, 4][i]));
    const flags = (s.flags ??= []);
    if (flags.includes('met-calloway') && !['seen-calloway', 'sent-ruby-calloway', 'phoned-calloway'].some((x) => flags.includes(x))) flags.push('seen-calloway');
    // Chapter 2 as it was before the real one: the interview had two answers (yes, in person, and no
    // comment), with “Send Ruby” and “Only by phone” between them now…
    const interview = mailByKey(s, 'herald-interview');
    if (interview?.replies?.length === 2 && (interview.replies[1].t ?? 1) === 1) interview.replies.forEach((r, i) => (r.t = [0, 3][i]));
    if (interview?.replied === 0 && !flags.includes('gave-interview')) flags.push('gave-interview', 'seen-nina');
    // …and Sorrel's proposition and Purdy's campaign fund have become other letters: these two need no answer.
    retireMail(s, ['sorrel-offer', 'purdy-offer']);
    realChapter3(game);
    tickMusic(game, true);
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

/** Letters from a version of the story that's gone: still in the mailbox, with nothing left to answer or pay. */
function retireMail(s: GameState, keys: string[]) {
  for (const key of keys) {
    const m = mailByKey(s, key);
    if (!m) continue;
    if (m.payment?.status === 'open') m.payment.status = 'cancelled';
    if (m.replies && m.replied === undefined) m.replies = undefined;
    m.expires = undefined;
    m.labels = m.labels.filter((l) => l !== 'Decision' || m.replies);
  }
}

/**
 * A save from the demo's third chapter (Lumen and the Countess): it starts the real one instead,
 * today, even from the demo's Crossroads, whose ways out no longer exist. A story that had already
 * ended stays ended, except at the Countess's side, an ending that's gone too.
 */
function realChapter3(game: Game) {
  const s = game.state;
  const p = s.plot!;
  const done = (s.storyDone ??= []);
  const DEMO = ['ch3-velma', 'countess-invite', 'nina-countess', 'end-favourite'];
  if (!DEMO.some((k) => done.includes(k))) return;
  retireMail(s, DEMO);
  s.storyDone = done.filter((k) => !DEMO.includes(k));
  s.mailQueue = (s.mailQueue ?? []).filter((q) => !DEMO.includes(q.key));
  if (p.ending === 'favourite') p.ending = undefined;
  if (p.ending || p.chapter !== 'ch3') return;
  p.crossroads = undefined;
  p.exit = undefined;
  p.done = p.done.filter((id) => id !== 'ch3');
  p.cards = p.cards.filter((id) => id !== 'ch3');
  for (const k of Object.keys(p.objectives)) if (k.startsWith('c3-')) delete p.objectives[k];
  // Calloway's call was about the Countess.
  if (s.calls) {
    delete s.calls.done['calloway-deal'];
    s.calls.queue = s.calls.queue.filter((q) => q.key !== 'calloway-deal');
  }
  p.journal = p.journal.filter((j) => j.kind !== 'chapter' || j.minute < p.chapterStart);
  p.chapterStart = s.minute;
  journal(game, 'chapter', msg('Chapter {n} — {title}', { n: chapterNumber('ch3'), title: msg(CHAPTER_BY_ID.get('ch3')!.title) }));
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

/**
 * The story ends. A `final` ending (jail, the harbour, walking away) also ends the game: it's saved
 * that way, so the title screen can't load back into it — only a new game.
 */
export function reachEnding(game: Game, id: string, silent = false) {
  const p = game.state.plot;
  if (!p || p.ending) return;
  const e = ENDINGS.find((x) => x.id === id);
  // Read before the story counts as over: how you played decides which version of it this is.
  p.endingVariant = e?.variants?.find((v) => evalCond(game, v.if))?.id;
  p.ending = id;
  journal(game, 'chapter', msg('Ending — {title}', { title: msg(e?.title ?? id) }));
  if (e?.email && !e.final) scheduleEmail(game, e.email, 0);
  // The ending's song unlocks with it (config/music.ts), before the ending plays it.
  tickMusic(game, silent);
  if (e?.final) {
    game.state.gameOver = true;
    game.state.rngState = game.rng.state;
    saveGame(game.state);
  }
  if (!silent) game.emit({ type: 'ending', id });
  game.changed();
}

/** An ending as it went for you: its own text, with whatever this version of it changes. */
export function endingAsPlayed(e: Ending, variant: string | undefined): Ending {
  const v = e.variants?.find((x) => x.id === variant);
  if (!v) return e;
  return { ...e, ...v, id: e.id, fates: { ...e.fates, ...v.fates } };
}

const EXIT_BY_ID = new Map(CROSSROADS.map((x) => [x.id, x]));

/** The ways out your play has earned, in config order (only while you're at the Crossroads). */
export function earnedExits(game: Game): Exit[] {
  const p = game.state.plot;
  if (!p || p.crossroads === undefined || p.exit || p.ending) return [];
  return CROSSROADS.filter((x) => !x.earned || evalCond(game, x.earned));
}

/** How many ways out are still closed to you. */
export const closedExits = (game: Game) => CROSSROADS.length - earnedExits(game).length;

/** The first dusk at least `lastDayHours` from now: when a chosen way out plays out. */
function nextDusk(minute: number): number {
  const day = Math.floor(minute / 1440) * 1440;
  let due = day + CROSSROADS_RULES.duskHour * 60;
  while (due < minute + CROSSROADS_RULES.lastDayHours * 60) due += 1440;
  return due;
}

/** You chose your way out at the Crossroads; it plays out at dusk tomorrow, or at the hour it names. False if it isn't open to you. */
export function chooseExit(game: Game, id: string): boolean {
  const p = game.state.plot;
  const x = earnedExits(game).find((e) => e.id === id);
  if (!p || !x) return false;
  p.exit = { id, due: (x.at === 'deadline' && chapterDeadline(game)) || nextDusk(game.state.minute) };
  journal(game, 'decision', msg('At the Crossroads: {choice}', { choice: msg(x.label) }));
  if (x.onChoose) applyEffects(game, x.onChoose);
  game.changed();
  return true;
}

/** Start › Power › Walk away: wipe everything and take the last train (an ending you can take any time). */
export function walkAway(game: Game): boolean {
  const p = game.state.plot;
  if (!p || p.ending || game.state.gameOver) return false;
  reachEnding(game, 'walk-away');
  return true;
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
  // Fates that can strike in any chapter (config/endings.ts). Never on a silent catch-up (a save
  // being loaded): the next hour brings it, with its ending sequence.
  if (!silent) {
    const fate = FATE_RULES.find((r) => evalCond(game, r.if));
    if (fate) {
      reachEnding(game, fate.ending);
      return;
    }
  }
  // Your last day: at dusk, the way out you chose plays out — the way you played decides how.
  if (p.exit) {
    if (!silent && game.state.minute >= p.exit.due) {
      const rule = EXIT_BY_ID.get(p.exit.id)?.endings.find((r) => !r.if || evalCond(game, r.if));
      if (rule) reachEnding(game, rule.ending);
    }
    return;
  }
  if (p.crossroads !== undefined) return;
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
    if (rule?.crossroads) {
      p.crossroads = game.state.minute;
      journal(game, 'chapter', msg('The Crossroads'));
      if (!silent) game.emit({ type: 'crossroads' });
      game.changed();
      return;
    }
    if (rule?.ending) {
      reachEnding(game, rule.ending, silent);
      return;
    }
    if (!rule?.chapter) return;
    startChapter(game, rule.chapter, silent);
  }
}
