import type { Cond } from './plot';

/**
 * The soundtrack, played in the Encore app (ui/apps/music.ts).
 *
 * Audio files live in src/music/ and are matched by file name. The first track plays from the
 * start; the others unlock as the story moves on. `unlock` takes the same conditions as the
 * story (config/plot.ts), and an unlock is permanent once it has happened, so any condition
 * works, not only story ones. Unlocks are saved with the game.
 *
 * To add a track: drop the file into src/music/ and add an entry here (album order = list order).
 */

export interface Track {
  id: string;
  /** Song title. A name, so it's never translated. */
  title: string;
  /** File name in src/music/. */
  file: string;
  /** Album-art colour (hue, 0–360). */
  hue: number;
  /** Unlocks the first time this holds. Omit to have it from the start. */
  unlock?: Cond;
  /** Shown while locked: how to unlock it (English source, translated when shown). */
  hint?: string;
}

export const TRACKS: Track[] = [
  { id: 'welcome', title: 'Welcome to Rustport', file: 'Welcome to Rustport.mp3', hue: 22 },
  {
    id: 'legal',
    title: 'Perfectly Legal',
    file: 'Perfectly Legal.mp3',
    hue: 150,
    // Chapter 1 ("The Keys") is over: you're in business.
    unlock: { chapterDone: 'ch1' },
    hint: 'Unlocks in Chapter 2',
  },
  {
    id: 'king',
    title: 'The King of Rustport',
    file: 'The King of Rustport.mp3',
    hue: 280,
    // Chapter 2 ("Sharks in the Harbor") is over: Rustport is yours.
    unlock: { chapterDone: 'ch2' },
    hint: 'Unlocks in Chapter 3',
  },
];

export const TRACK_BY_ID = new Map(TRACKS.map((tr) => [tr.id, tr]));

export const MUSIC = {
  /** Starting volume, 0–1 (the player's own setting is remembered on this computer). */
  volume: 0.7,
  /** "Previous" restarts the track instead when it has played longer than this (seconds). */
  restartAfter: 3,
};
