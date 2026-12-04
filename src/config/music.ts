import type { Cond } from './plot';

/**
 * The soundtrack, played in the Encore app (ui/apps/music.ts).
 *
 * Audio files live in src/music/ and are matched by file name. Tracks without `unlock` are there
 * from the start; the others unlock as the story moves on. `unlock` takes the same conditions as
 * the story (config/plot.ts), and an unlock is permanent once it has happened, so any condition
 * works, not only story ones. Unlocks are saved with the game.
 *
 * `background` tracks play by themselves, quietly and on a loop, once the desktop appears (the
 * player can switch that off in Settings › Sound, or pick any song in Encore). A track with
 * `versions` is one song with several recordings: Encore lets the player choose which plays.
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
  /** Plays in the background when the game starts. */
  background?: boolean;
  /** Other recordings of the song; `file` is the first one (labelled “Original”). */
  versions?: TrackVersion[];
}

export interface TrackVersion {
  id: string;
  /** Shown on its button in Encore (English source, translated when shown). */
  label: string;
  file: string;
}

export const TRACKS: Track[] = [
  { id: 'welcome', title: 'Welcome to Rustport', file: 'Welcome to Rustport.mp3', hue: 22, background: true },
  { id: 'welcome-piano', title: 'Welcome to Rustport (Piano Ver.)', file: 'Welcome to Rustport v,Piano.mp3', hue: 205, background: true },
  { id: 'welcome-allegro', title: 'Welcome to Rustport (Allegro Ver.)', file: 'Welcome to Rustport (Allegro. Ver.).mp3', hue: 45, background: true },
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
    // The story's over, however it ended.
    unlock: { ended: true },
    hint: 'Unlocks when your story reaches an ending',
    versions: [{ id: 'v2', label: 'Ver. 2', file: 'The King of Rustport (Ver 2).mp3' }],
  },
];

export const TRACK_BY_ID = new Map(TRACKS.map((tr) => [tr.id, tr]));

export const MUSIC = {
  /** Starting volume, 0–1 (the player's own setting is remembered on this computer). */
  volume: 0.7,
  /** "Previous" restarts the track instead when it has played longer than this (seconds). */
  restartAfter: 3,
  /** Background music plays at this share of Encore's volume. */
  background: 0.45,
  /** Seconds after the desktop appears before the background music starts (after the startup sound), and its fade-in. */
  backgroundDelay: 1.8,
  backgroundFade: 4,
};
