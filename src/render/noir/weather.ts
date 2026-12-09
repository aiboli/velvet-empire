/**
 * Rustport's weather, for the look of the streets only (it doesn't touch the game): each day is
 * clear, gets a night fog off the sea, or stays foggy all day.
 *
 *   • clear (55%): clear all day; a thin haze at night;
 *   • night fog (35%): rolls in from the evening, thickest after midnight, lifts between nine and
 *     eleven the next morning — the way sea fog comes and goes in a harbour town;
 *   • fog (10%): it never lifts.
 *
 * Worked out from the city and the day, so a day's weather is the same whenever you look.
 */

export type Weather = 'clear' | 'nightFog' | 'fog';

function hash01(text: string, n: number) {
  let h = 2166136261 ^ n;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function weatherOn(cityId: string, day: number): Weather {
  const r = hash01(cityId, day * 7919 + 13);
  return r < 0.55 ? 'clear' : r < 0.9 ? 'nightFog' : 'fog';
}

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** How thick the fog is (0 clear … 1 thick) at a game minute. */
export function fogAt(cityId: string, minute: number): number {
  const day = Math.floor(minute / 1440);
  const h = (minute - day * 1440) / 60;
  const today = weatherOn(cityId, day);
  if (today === 'fog') return 0.92 + 0.08 * Math.cos(((h - 3) / 24) * Math.PI * 2);
  let k = 0;
  // What's left of last night's fog, lifting in the morning.
  if (weatherOn(cityId, day - 1) !== 'clear') k = 1 - smooth((h - 9) / 2);
  // Tonight's fog, rolling in from six, thickening on after ten.
  if (today === 'nightFog') k = Math.max(k, smooth((h - 18) / 4) * (0.82 + 0.18 * smooth((h - 22) / 3)));
  return k;
}
