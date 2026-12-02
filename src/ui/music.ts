import { GAME_TITLE } from '../config/game';
import { MUSIC, TRACKS, TRACK_BY_ID } from '../config/music';

/**
 * The audio behind Encore (ui/apps/music.ts). One <audio> element for the whole page, so the
 * music keeps going when the window is closed or minimised, while the game is paused, and
 * across loads. The UI tells it which tracks are unlocked through `playlist`.
 */

// Vite turns every audio file in src/music/ into a served URL (copied into the build).
const FILES = import.meta.glob<string>('../music/*.{mp3,ogg,m4a,wav}', { eager: true, query: '?url', import: 'default' });
const URLS = new Map(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url]));

/** The served URL of a track's file, or undefined when the file isn't in src/music/. */
export const trackUrl = (id: string) => URLS.get(TRACK_BY_ID.get(id)?.file ?? '');

/** After the last track: start over, play the same track again, or stop. */
export type Repeat = 'all' | 'one' | 'off';

/** Player preferences, kept on this computer (not in the save), like the window layout. */
const STORE_KEY = 'velvet-empire.music';

export class MusicPlayer {
  /** The track in the player (playing or paused), or null when nothing is loaded. */
  current: string | null = null;
  volume = MUSIC.volume;
  muted = false;
  repeat: Repeat = 'all';
  /** Fires on any change worth redrawing (play, pause, track, volume, durations). */
  onChange: () => void = () => {};
  /** Unlocked track ids, in album order. */
  playlist: () => string[] = () => [];

  private audio = new Audio();
  private durations = new Map<string, number>();
  private probed = false;

  constructor() {
    this.restore();
    const a = this.audio;
    a.preload = 'auto';
    this.applyVolume();
    for (const ev of ['play', 'pause', 'loadedmetadata', 'durationchange', 'seeked', 'error']) a.addEventListener(ev, () => this.onChange());
    a.addEventListener('loadedmetadata', () => {
      if (this.current && Number.isFinite(a.duration)) this.durations.set(this.current, a.duration);
    });
    a.addEventListener('ended', () => this.next(true));
    // The keyboard's media keys and the system's media overlay.
    const handlers: [MediaSessionAction, () => void][] = [
      ['play', () => !this.playing && this.toggle()],
      ['pause', () => this.pause()],
      ['previoustrack', () => this.prev()],
      ['nexttrack', () => this.next()],
    ];
    for (const [action, fn] of handlers) {
      try {
        navigator.mediaSession?.setActionHandler(action, fn);
      } catch {
        // This browser doesn't support that action.
      }
    }
  }

  get playing(): boolean {
    return this.current !== null && !this.audio.paused;
  }
  /** Seconds into the current track. */
  get time(): number {
    return this.current ? this.audio.currentTime : 0;
  }
  /** Length of a track in seconds, once known. */
  duration(id: string | null = this.current): number {
    return (id && this.durations.get(id)) || 0;
  }

  /** Plays a track from the start, or resumes when it's already the current one. */
  play(id: string) {
    const url = trackUrl(id);
    if (!url || !this.playlist().includes(id)) return;
    if (this.current !== id) {
      this.current = id;
      this.audio.src = url;
      if (navigator.mediaSession && typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({ title: TRACK_BY_ID.get(id)?.title ?? '', artist: GAME_TITLE, album: GAME_TITLE });
      }
    }
    this.audio.loop = this.repeat === 'one';
    // Browsers only allow sound after the player has clicked something; every call here comes from a click.
    this.audio.play().catch(() => this.onChange());
    this.onChange();
  }

  pause() {
    this.audio.pause();
  }

  /** Play/pause. With nothing loaded, starts the first unlocked track. */
  toggle() {
    if (this.playing) this.pause();
    else {
      const id = this.current ?? this.playlist()[0];
      if (id) this.play(id);
    }
  }

  /** Unloads the player. */
  stop() {
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.current = null;
    if (navigator.mediaSession) navigator.mediaSession.metadata = null;
    this.onChange();
  }

  /** The next unlocked track. `ended`: the current one just finished, so "repeat off" may stop here. */
  next(ended = false) {
    const list = this.playlist();
    if (!list.length) return this.stop();
    const i = this.current ? list.indexOf(this.current) : -1;
    if (ended && i === list.length - 1 && this.repeat === 'off') {
      // End of the album: stay on the last track, paused at the start.
      this.audio.currentTime = 0;
      this.pause();
      return;
    }
    this.play(list[(i + 1) % list.length]);
  }

  /** Back to the start of the track, or to the previous one if it has only just begun. */
  prev() {
    const list = this.playlist();
    const i = this.current ? list.indexOf(this.current) : -1;
    if (i < 0) return this.toggle();
    if (this.audio.currentTime > MUSIC.restartAfter || (i === 0 && this.repeat !== 'all')) {
      this.audio.currentTime = 0;
      if (!this.playing) this.play(list[i]);
      return;
    }
    this.play(list[(i - 1 + list.length) % list.length]);
  }

  seek(seconds: number) {
    if (!this.current || !Number.isFinite(seconds)) return;
    this.audio.currentTime = Math.max(0, Math.min(seconds, this.duration() || seconds));
    this.onChange();
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    this.muted = this.volume === 0;
    this.applyVolume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted && this.volume === 0) this.volume = MUSIC.volume;
    this.applyVolume();
  }

  cycleRepeat() {
    this.repeat = this.repeat === 'all' ? 'one' : this.repeat === 'one' ? 'off' : 'all';
    this.audio.loop = this.repeat === 'one';
    this.persist();
    this.onChange();
  }

  /** After a load or a new game: drop the current track if that save hasn't unlocked it. */
  sync() {
    if (this.current && !this.playlist().includes(this.current)) this.stop();
  }

  /** Reads every track's length (file headers only), once, so the track list can show it. */
  probe() {
    if (this.probed) return;
    this.probed = true;
    for (const tr of TRACKS) {
      const url = trackUrl(tr.id);
      if (!url) continue;
      const a = new Audio();
      a.preload = 'metadata';
      a.addEventListener(
        'loadedmetadata',
        () => {
          if (Number.isFinite(a.duration)) this.durations.set(tr.id, a.duration);
          a.removeAttribute('src');
          a.load();
          this.onChange();
        },
        { once: true },
      );
      a.src = url;
    }
  }

  private applyVolume() {
    this.audio.volume = this.volume;
    this.audio.muted = this.muted;
    this.persist();
    this.onChange();
  }

  private persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ volume: this.volume, muted: this.muted, repeat: this.repeat }));
    } catch {
      // Storage unavailable — the settings just won't persist.
    }
  }

  private restore() {
    try {
      const d = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
      if (!d || typeof d !== 'object') return;
      if (typeof d.volume === 'number' && d.volume >= 0 && d.volume <= 1) this.volume = d.volume;
      this.muted = d.muted === true;
      if (d.repeat === 'all' || d.repeat === 'one' || d.repeat === 'off') this.repeat = d.repeat;
    } catch {
      // Unreadable settings: keep the defaults.
    }
  }
}

/** The page's one music player. */
export const music = new MusicPlayer();

/** "3:07" */
export function fmtClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
