import { GAME_TITLE } from '../config/game';
import { MUSIC, TRACKS, TRACK_BY_ID } from '../config/music';
import { sound } from '../audio/engine';

/**
 * The audio behind Encore (ui/apps/music.ts). One <audio> element for the whole page, so the
 * music keeps going when the window is closed or minimised, while the game is paused, and
 * across loads. The UI tells it which tracks are unlocked through `playlist`. Its volume is
 * Encore's own slider times the system's master volume and mix (audio/engine.ts `musicGain`).
 *
 * When the desktop appears, the `background` tracks start by themselves, quietly and on a loop
 * (`startBackground`). Picking a song in Encore takes over from them at full volume.
 */

// Vite turns every audio file in src/music/ into a served URL (copied into the build).
const FILES = import.meta.glob<string>('../music/*.{mp3,ogg,m4a,wav}', { eager: true, query: '?url', import: 'default' });
const URLS = new Map(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url]));

/** After the last track: start over, play the same track again, or stop. */
export type Repeat = 'all' | 'one' | 'off';

/** Player preferences, kept on this computer (not in the save), like the window layout. */
const STORE_KEY = 'velvet-empire.music';

const BACKGROUND = TRACKS.filter((tr) => tr.background).map((tr) => tr.id);

export class MusicPlayer {
  /** The track in the player (playing or paused), or null when nothing is loaded. */
  current: string | null = null;
  volume = MUSIC.volume;
  muted = false;
  repeat: Repeat = 'all';
  /** Start the background music when the game starts. */
  autoplay = true;
  /** Playing the background music (quietly, round the background tracks) rather than a song the player chose. */
  background = false;
  /** The recording chosen for songs with several (track id → version id; absent = the original). */
  versions: Record<string, string> = {};
  /** Fires on any change worth redrawing (play, pause, track, volume, durations). */
  onChange: () => void = () => {};
  /** Unlocked track ids, in album order. */
  playlist: () => string[] = () => [];

  private audio = new Audio();
  /** Lengths by URL (each version has its own). */
  private durations = new Map<string, number>();
  private probed = false;
  /** Fade-in multiplier, 0–1. */
  private fade = 1;
  private fadeTimer = 0;
  /** The track a browser refused to start without a tap (iOS Safari): the next tap starts it. */
  private refused: string | null = null;

  constructor() {
    this.restore();
    const a = this.audio;
    a.preload = 'auto';
    this.applyVolume();
    for (const ev of ['play', 'pause', 'loadedmetadata', 'durationchange', 'seeked', 'error']) a.addEventListener(ev, () => this.onChange());
    a.addEventListener('loadedmetadata', () => {
      const url = this.current ? trackUrl(this.current) : undefined;
      if (url && Number.isFinite(a.duration)) this.durations.set(url, a.duration);
    });
    a.addEventListener('ended', () => this.next(true));
    sound.onMix(() => this.applyGain());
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
  /** Length of a track in seconds (of its chosen version), once known. */
  duration(id: string | null = this.current): number {
    const url = id ? trackUrl(id) : undefined;
    return (url && this.durations.get(url)) || 0;
  }

  /** The file of a track's chosen version. */
  fileOf(id: string): string | undefined {
    const tr = TRACK_BY_ID.get(id);
    const v = this.versions[id];
    return tr?.versions?.find((x) => x.id === v)?.file ?? tr?.file;
  }

  /** The player chose a song: plays it from the start (or resumes it), at full volume. */
  play(id: string) {
    this.leaveBackground();
    this.start(id);
  }

  pause() {
    this.refused = null;
    this.audio.pause();
  }

  /** Play/pause. With nothing loaded, starts the first unlocked track. */
  toggle() {
    if (this.playing) this.pause();
    else {
      const id = this.current ?? this.list()[0];
      if (id) this.start(id);
    }
  }

  /** Unloads the player. */
  stop() {
    this.refused = null;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.current = null;
    this.background = false;
    if (navigator.mediaSession) navigator.mediaSession.metadata = null;
    this.onChange();
  }

  /** The next track. `ended`: the current one just finished, so "repeat off" may stop here. */
  next(ended = false) {
    const list = this.list();
    if (!list.length) return this.stop();
    const i = this.current ? list.indexOf(this.current) : -1;
    if (ended && !this.background && i === list.length - 1 && this.repeat === 'off') {
      // End of the album: stay on the last track, paused at the start.
      this.audio.currentTime = 0;
      this.pause();
      return;
    }
    this.start(list[(i + 1) % list.length]);
  }

  /** Back to the start of the track, or to the previous one if it has only just begun. */
  prev() {
    const list = this.list();
    const i = this.current ? list.indexOf(this.current) : -1;
    if (i < 0) return this.toggle();
    if (this.audio.currentTime > MUSIC.restartAfter || (i === 0 && this.repeat !== 'all' && !this.background)) {
      this.audio.currentTime = 0;
      if (!this.playing) this.start(list[i]);
      return;
    }
    this.start(list[(i - 1 + list.length) % list.length]);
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
    this.audio.loop = this.repeat === 'one' && !this.background;
    this.persist();
    this.onChange();
  }

  setAutoplay(on: boolean) {
    this.autoplay = on;
    this.persist();
    this.onChange();
  }

  /** Chooses a song's recording. If it's playing, the new one carries on from the same point. */
  setVersion(id: string, version: string) {
    const tr = TRACK_BY_ID.get(id);
    if (!tr?.versions) return;
    if (tr.versions.some((v) => v.id === version)) this.versions[id] = version;
    else delete this.versions[id];
    this.persist();
    if (this.current === id) {
      const at = this.audio.currentTime;
      const was = this.playing;
      this.current = null;
      this.start(id, false);
      this.audio.addEventListener('loadedmetadata', () => (this.audio.currentTime = Math.min(at, this.audio.duration || at)), { once: true });
      if (!was) this.audio.pause();
    }
    this.onChange();
  }

  /**
   * The game has started: unless the player switched it off or something is already playing,
   * the background tracks start, quietly, fading in, from a random one.
   */
  startBackground() {
    if (!this.autoplay || this.current) return;
    const open = this.playlist();
    const list = BACKGROUND.filter((id) => open.includes(id) && trackUrl(id));
    if (!list.length) return;
    this.background = true;
    this.fadeIn(MUSIC.backgroundFade);
    this.start(list[Math.floor(Math.random() * list.length)]);
  }

  /** The ending: its song from the top, at full volume, fading in. */
  playEnding(id: string, seconds = 3) {
    this.leaveBackground();
    this.fadeIn(seconds);
    this.current = null;
    this.start(id);
  }

  private fadeIn(seconds: number) {
    this.fade = 0;
    this.applyGain();
    const step = 0.05 / seconds;
    clearInterval(this.fadeTimer);
    this.fadeTimer = window.setInterval(() => {
      this.fade = Math.min(1, this.fade + step);
      this.applyGain();
      if (this.fade >= 1) clearInterval(this.fadeTimer);
    }, 50);
  }

  /** After a load or a new game: drop the current track if that save hasn't unlocked it. */
  sync() {
    if (this.current && !this.list().includes(this.current)) this.stop();
  }

  /** Reads every track's length (file headers only), once, so the track list can show it. */
  probe() {
    if (this.probed) return;
    this.probed = true;
    const files = TRACKS.flatMap((tr) => [tr.file, ...(tr.versions ?? []).map((v) => v.file)]);
    for (const file of files) {
      const url = URLS.get(file);
      if (!url) continue;
      const a = new Audio();
      a.preload = 'metadata';
      a.addEventListener(
        'loadedmetadata',
        () => {
          if (Number.isFinite(a.duration)) this.durations.set(url, a.duration);
          a.removeAttribute('src');
          a.load();
          this.onChange();
        },
        { once: true },
      );
      a.src = url;
    }
  }

  /** What plays next: round the background tracks, or the whole unlocked album. */
  private list(): string[] {
    const open = this.playlist();
    return this.background ? BACKGROUND.filter((id) => open.includes(id)) : open;
  }

  private leaveBackground() {
    if (!this.background && this.fade === 1) return;
    this.background = false;
    clearInterval(this.fadeTimer);
    this.fade = 1;
    this.applyGain();
  }

  /** Plays a track from the start, or resumes it when it's already the current one. */
  private start(id: string, resume = true) {
    const url = trackUrl(id);
    if (!url || !this.list().includes(id)) return;
    if (this.current !== id || !resume) {
      this.current = id;
      this.audio.src = url;
      if (navigator.mediaSession && typeof MediaMetadata !== 'undefined') {
        const tr = TRACK_BY_ID.get(id);
        const v = tr?.versions?.find((x) => x.id === this.versions[id]);
        navigator.mediaSession.metadata = new MediaMetadata({ title: `${tr?.title ?? ''}${v ? ` (${v.label})` : ''}`, artist: GAME_TITLE, album: GAME_TITLE });
      }
    }
    this.audio.loop = this.repeat === 'one' && !this.background;
    // Browsers only allow sound after the player has clicked something; the title screen asks for a click first.
    // A phone may still refuse a start that isn't in a tap itself (the background music, on a timer).
    this.refused = null;
    this.audio.play().catch((e: DOMException) => {
      if (e?.name === 'NotAllowedError') this.retryOnTap(id);
      this.onChange();
    });
    this.onChange();
  }

  /** Starts the refused track on the player's next tap or key, unless something else happened first. */
  private retryOnTap(id: string) {
    const armed = this.refused !== null;
    this.refused = id;
    if (armed) return;
    const events = ['pointerup', 'touchend', 'keydown'];
    const go = () => {
      for (const ev of events) window.removeEventListener(ev, go, true);
      const want = this.refused;
      this.refused = null;
      if (want && want === this.current && this.audio.paused) void this.audio.play().catch(() => {});
    };
    for (const ev of events) window.addEventListener(ev, go, true);
  }

  private applyVolume() {
    this.applyGain();
    this.audio.muted = this.muted;
    this.persist();
    this.onChange();
  }

  private applyGain() {
    const bg = this.background ? MUSIC.background : 1;
    this.audio.volume = Math.max(0, Math.min(1, this.volume * sound.musicGain * bg * this.fade));
  }

  private persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ volume: this.volume, muted: this.muted, repeat: this.repeat, autoplay: this.autoplay, versions: this.versions }));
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
      this.autoplay = d.autoplay !== false;
      if (d.versions && typeof d.versions === 'object') {
        for (const [id, v] of Object.entries(d.versions)) if (typeof v === 'string' && TRACK_BY_ID.get(id)?.versions?.some((x) => x.id === v)) this.versions[id] = v;
      }
    } catch {
      // Unreadable settings: keep the defaults.
    }
  }
}

/** The page's one music player. */
export const music = new MusicPlayer();

/** The served URL of a track's file (its chosen version), or undefined when the file isn't in src/music/. */
export function trackUrl(id: string): string | undefined {
  return URLS.get(music.fileOf(id) ?? '');
}

/** "3:07" */
export function fmtClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
