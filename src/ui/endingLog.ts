/**
 * Endings reached on this computer, across every save (the Casebook's gallery). Kept in
 * localStorage, like the settings, not in a save: starting a new game doesn't forget them.
 */

const KEY = 'velvet-empire.endings';

export interface Reached {
  /** The game day it was reached on. */
  day: number;
  /** When (Date.now()). */
  at: number;
}

export function reachedEndings(): Record<string, Reached> {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return d && typeof d === 'object' ? d : {};
  } catch {
    return {};
  }
}

/** Remembers an ending; returns whether it's the first time on this computer. */
export function recordEnding(id: string, day: number): boolean {
  const all = reachedEndings();
  const first = !all[id];
  if (first) all[id] = { day, at: Date.now() };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage unavailable: the gallery just won't remember it.
  }
  return first;
}
