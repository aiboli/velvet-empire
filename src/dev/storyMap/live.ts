/**
 * The story map's overlay of the player's save: what has happened, what's queued, what would fire
 * at the next check. It reads the save the game keeps in this browser (same origin as the dev
 * server), as of its last autosave, and never changes it.
 */
import { SAVE_KEY } from '../../config/game';
import { CHAPTERS, ENDINGS, type Cond } from '../../config/plot';
import { STORY } from '../../config/story';
import type { HomeBeat } from '../../config/home';
import { CALLS } from '../../config/calls';
import { CROSSROADS } from '../../config/endings';
import { TRACKS } from '../../config/music';
import { FAVORS } from '../../config/favors';
import { chatOfBeat, chatState } from '../../sim/chats';
import type { Game } from '../../sim/game';
import { evalCond } from '../../sim/plot';
import type { GameState } from '../../sim/types';
import { dayOf, fmtMoney, fmtTime } from '../../util/format';
import type { StoryNode } from './model';

export interface Live {
  state: GameState;
  /** Just enough of a Game for evalCond (it reads state, day and hour). */
  game: Game;
}

export function loadLive(): Live | null {
  try {
    const state = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as GameState | null;
    if (!state || typeof state.minute !== 'number') return null;
    const game = {
      state,
      get day() {
        return dayOf(state.minute);
      },
      get hour() {
        return Math.floor((state.minute % 1440) / 60);
      },
    } as unknown as Game;
    return { state, game };
  } catch {
    return null;
  }
}

export const when = (minute: number) => `Day ${dayOf(minute)} · ${fmtTime(minute)}`;

/** Does this condition hold in the save? null when there's no save. */
export function holds(live: Live | null, c: Cond): boolean | null {
  if (!live) return null;
  try {
    return evalCond(live.game, c);
  } catch {
    return null;
  }
}

/**
 * done     it happened
 * waiting  it happened and waits for the player (an unanswered question, an open payment)
 * queued   scheduled: arrives at a set time
 * ready    its trigger holds: it fires at the next check (hourly, or after a decision)
 * locked   not yet
 */
export type Status = 'done' | 'waiting' | 'queued' | 'ready' | 'locked';

export interface NodeStatus {
  status: Status;
  note: string;
  /** For sorting "up next". */
  at?: number;
}

export function statusOf(live: Live, n: StoryNode): NodeStatus {
  const s = live.state;
  const p = s.plot;
  switch (n.kind) {
    case 'chapter': {
      if (p?.done.includes(n.key)) return { status: 'done', note: 'Completed' };
      if (p && p.chapter === n.key && !p.ending) {
        const ch = CHAPTERS.find((c) => c.id === n.key);
        const req = ch?.objectives.filter((o) => !o.optional) ?? [];
        const left = req.filter((o) => !p.objectives[o.id]).length;
        return { status: 'waiting', note: `Current chapter · ${left} required objective${left === 1 ? '' : 's'} left` };
      }
      return { status: 'locked', note: 'Not reached' };
    }
    case 'ending':
      if (p?.ending === n.key) return { status: 'done', note: 'Your ending' };
      if (p?.exit && CROSSROADS.find((x) => x.id === p.exit!.id)?.endings.some((e) => e.ending === n.key)) return { status: 'queued', note: `Your way out — plays out ${when(p.exit.due)}`, at: p.exit.due };
      return { status: 'locked', note: p?.crossroads !== undefined && !p.exit ? 'At the Crossroads: choose a way out' : 'Not reached' };
    case 'mail': {
      const queued = s.mailQueue?.find((q) => q.key === n.key);
      if (queued) return { status: 'queued', note: `Arrives ${when(queued.at)}`, at: queued.at };
      if (s.storyDone?.includes(n.key)) {
        const m = s.mail?.find((x) => x.key === n.key);
        if (!m) return { status: 'done', note: 'Delivered (no longer in the inbox)' };
        const tpl = STORY.find((x) => x.key === n.key);
        if (m.payment?.status === 'open') return { status: 'waiting', note: `Payment due ${when(m.payment.due)}`, at: m.payment.due };
        if (m.replies?.length && m.replied === undefined && !m.settled) {
          return { status: 'waiting', note: m.expires ? `Waiting for a reply · auto-answers ${when(m.expires)}` : 'Waiting for a reply', at: m.expires };
        }
        if (m.replied !== undefined) {
          const t = m.replies?.[m.replied]?.t ?? m.replied;
          return { status: 'done', note: `${m.autoReplied ? 'No answer → ' : 'Replied '}#${t} “${tpl?.replies?.[t]?.label ?? '?'}”` };
        }
        if (m.payment) return { status: 'done', note: `Payment ${m.payment.status}` };
        return { status: 'done', note: `Delivered ${when(m.minute)}` };
      }
      if (n.when && holds(live, n.when)) return { status: 'ready', note: 'Trigger holds — arrives at the next check' };
      return { status: 'locked', note: n.when ? 'Waiting for its trigger' : 'Sent by another event' };
    }
    case 'beat': {
      const h = chatState(s, chatOfBeat(n.key));
      const queued = h?.queue.find((q) => q.key === n.key);
      if (queued) return { status: 'queued', note: `Starts ${when(queued.at)} (when she’s awake)`, at: queued.at };
      if (h?.started.includes(n.key)) {
        if (h.ask?.beat === n.key) return { status: 'waiting', note: h.ask.until ? `Asked you · stops waiting ${when(h.ask.until)}` : 'Typing / asking you', at: h.ask.until };
        const a = h.answers[n.key];
        if (a === undefined) return { status: 'done', note: 'Started' };
        if (a === -1) return { status: 'done', note: 'You never answered' };
        return { status: 'done', note: `Answered #${a} “${(n.src as HomeBeat).replies?.[a]?.label ?? '?'}”` };
      }
      if (n.when && holds(live, n.when)) return { status: 'ready', note: 'Trigger holds — starts when she’s awake and free' };
      return { status: 'locked', note: n.when ? 'Waiting for its trigger' : 'Started by another event' };
    }
    case 'call': {
      const cs = s.calls;
      const a = cs?.done[n.key];
      if (a !== undefined) return { status: 'done', note: a === -1 ? 'You said nothing (or missed it)' : `Answered #${a} “${CALLS.find((c) => c.id === n.key)?.choices[a]?.label ?? '?'}”` };
      if (cs?.active === n.key) return { status: 'waiting', note: 'Ringing / on the line now' };
      const queued = cs?.queue.find((q) => q.key === n.key);
      if (queued) return { status: 'queued', note: `Rings ${when(queued.at)}`, at: queued.at };
      if (n.when && holds(live, n.when)) return { status: 'ready', note: 'Trigger holds — rings within the next game minute (one call at a time)' };
      return { status: 'locked', note: n.when ? 'Waiting for its trigger' : 'Started by another event' };
    }
    case 'order': {
      if (s.storyDone?.includes(`order:${n.key}`)) {
        const open = s.inquiries.find((i) => i.story === n.key);
        return open ? { status: 'waiting', note: `Waiting for your answer · gives up ${when(open.expiresAt)}`, at: open.expiresAt } : { status: 'done', note: 'Answered, or it ran out' };
      }
      if (n.when && holds(live, n.when)) return { status: 'ready', note: 'Trigger holds — arrives at the next hour she’s free' };
      return { status: 'locked', note: 'Waiting for its trigger' };
    }
    case 'thought': {
      const ts = s.thoughts;
      if (ts?.played.includes(n.key)) return { status: 'done', note: 'Played' };
      const queued = ts?.queue.find((q) => q.key === n.key);
      if (queued) return { status: 'queued', note: `Plays ${when(queued.at)}`, at: queued.at };
      if (n.when && holds(live, n.when)) return { status: 'ready', note: 'Trigger holds — plays within the next game minute' };
      return { status: 'locked', note: n.when ? 'Waiting for its trigger' : 'Played by another event' };
    }
    case 'favor': {
      const f = FAVORS.find((x) => x.id === n.key);
      if (!f) return { status: 'locked', note: 'Missing' };
      const owed = s.favors?.debts.find(
        (d) => d.favor === f.id && (d.mailId === undefined || !!s.mail?.some((m) => m.id === d.mailId && (m.payment?.status === 'open' || (!!m.replies && m.replied === undefined && !m.settled)))),
      );
      if (owed) return { status: 'waiting', note: owed.mailId === undefined ? `You owe them · called in ${when(owed.at)}` : 'You owe them · waiting on you', at: owed.at };
      const last = s.favors?.asked[f.id];
      const trust = s.plot?.trust[f.from] ?? 0;
      const met = s.relations?.met[f.from] !== undefined;
      const offered = met && (!f.when || holds(live, f.when));
      if (last !== undefined && last + f.cooldownDays * 1440 > s.minute) return { status: 'done', note: `Asked ${when(last)} · again ${when(last + f.cooldownDays * 1440)}` };
      if (offered && (f.minTrust === undefined || trust >= f.minTrust)) return { status: 'ready', note: `Can be asked now${last !== undefined ? ` · last asked ${when(last)}` : ''}` };
      return { status: 'locked', note: !met ? 'You haven’t met them' : !offered ? 'Not offered right now' : `Needs trust ≥ ${f.minTrust} (now ${Math.round(trust)})` };
    }
    case 'track': {
      if (s.tracks?.includes(n.key)) return { status: 'done', note: 'Unlocked' };
      const tr = TRACKS.find((x) => x.id === n.key);
      if (tr?.unlock && holds(live, tr.unlock)) return { status: 'ready', note: 'Unlocks at the next check' };
      return { status: 'locked', note: 'Locked' };
    }
  }
}

/** One line about the save, for the header. */
export function summary(live: Live): string {
  const s = live.state;
  const p = s.plot;
  const story = p?.ending ? `Ending: ${ENDINGS.find((e) => e.id === p.ending)?.title ?? p.ending}` : p ? `Chapter ${CHAPTERS.findIndex((c) => c.id === p.chapter) + 1}` : 'No story yet';
  return `${when(s.minute)} · ${story} · ${fmtMoney(s.cash)}`;
}
