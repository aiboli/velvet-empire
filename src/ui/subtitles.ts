import { tx, type Text } from '../i18n';

/**
 * Subtitles: your thoughts, one line at a time, at the bottom of the screen above the taskbar.
 *
 * Lines play in real time, however fast the game runs: each stays up long enough to read (longer
 * lines longer; CJK characters count for more), then fades out. Thoughts that arrive while one is
 * playing wait their turn. While a dialog covers the screen the current line goes away and starts
 * again from the top once it closes, so nothing is missed behind a window. Clicks pass through.
 *
 * The player's preferences (on/off, text size) are a device setting, kept with the language in
 * localStorage — not in the save.
 */

export type SubSize = 'small' | 'medium' | 'large';

export interface SubPrefs {
  on: boolean;
  size: SubSize;
}

const SETTINGS_KEY = 'velvet-empire.settings';
const DEFAULTS: SubPrefs = { on: true, size: 'medium' };

/** Seconds: fade in/out, the pause between lines of one thought, and between thoughts. */
const FADE = 0.35;
const GAP_LINE = 0.25;
const GAP_THOUGHT = 0.9;

/** Seconds a line stays up: a base plus reading time, within sensible bounds. */
export function readSeconds(text: string): number {
  let units = 0;
  for (const ch of text) units += /[⺀-鿿가-힯豈-﫿]/.test(ch) ? 2.6 : 1;
  return Math.min(8, Math.max(2.6, 1.5 + units * 0.06));
}

export function loadSubPrefs(): SubPrefs {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')?.subtitles ?? {};
    return {
      on: typeof s.on === 'boolean' ? s.on : DEFAULTS.on,
      size: s.size === 'small' || s.size === 'large' || s.size === 'medium' ? s.size : DEFAULTS.size,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

function saveSubPrefs(p: SubPrefs) {
  try {
    const all = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') ?? {};
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...all, subtitles: p }));
  } catch {
    // Storage unavailable — the choice lasts for this session only.
  }
}

interface Line {
  text: Text;
  /** First line of a thought (a longer pause before it). */
  first: boolean;
}

export class Subtitles {
  readonly el: HTMLElement;
  private box: HTMLElement;
  private queue: Line[] = [];
  private cur: Line | null = null;
  /** Seconds into the current line (or, with no line, into the pause before the next). */
  private t = 0;
  private hold = 0;
  private wait = 0;
  private shown = false;
  private prefs = loadSubPrefs();

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'subs';
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'polite');
    this.box = document.createElement('p');
    this.box.className = 'sub';
    this.el.appendChild(this.box);
    parent.appendChild(this.el);
    this.applySize();
  }

  get settings(): SubPrefs {
    return { ...this.prefs };
  }

  /** Changes and remembers the player's preferences. Turning them off clears what's on screen. */
  set(p: Partial<SubPrefs>) {
    this.prefs = { ...this.prefs, ...p };
    saveSubPrefs(this.prefs);
    this.applySize();
    if (!this.prefs.on) this.clear();
  }

  /** Queues one thought's lines. Ignored while subtitles are off. */
  push(lines: Text[]) {
    if (!this.prefs.on) return;
    lines.forEach((text, i) => this.queue.push({ text, first: i === 0 }));
  }

  /** Drops everything (a new game, a loaded save). */
  clear() {
    this.queue = [];
    this.cur = null;
    this.t = 0;
    this.wait = 0;
    this.show(false);
  }

  /** The line on screen, re-rendered in a new language. */
  relabel() {
    if (this.cur) this.box.textContent = tx(this.cur.text);
  }

  get busy(): boolean {
    return !!this.cur || this.queue.length > 0;
  }

  /** `paused`: something covers the screen (a dialog): hide, and replay the line once it's gone. */
  update(dt: number, paused: boolean) {
    if (paused) {
      if (this.cur && this.t > 0) {
        this.t = 0;
        this.show(false);
      }
      return;
    }
    if (!this.cur) {
      if (!this.queue.length) return;
      this.wait -= dt;
      if (this.wait > 0) return;
      this.cur = this.queue.shift()!;
      this.t = 0;
      this.box.textContent = tx(this.cur.text);
      this.hold = readSeconds(this.box.textContent);
    }
    if (this.t === 0) this.show(true);
    this.t += dt;
    if (this.shown && this.t >= this.hold) this.show(false);
    if (this.t >= this.hold + FADE) {
      this.cur = null;
      this.t = 0;
      this.wait = this.queue[0]?.first ? GAP_THOUGHT : GAP_LINE;
    }
  }

  /** How far up the screen a line reaches above the taskbar, while there is one (pixels). */
  get height(): number {
    return this.shown ? this.el.offsetHeight + 40 : 0;
  }

  private show(on: boolean) {
    this.shown = on;
    this.el.classList.toggle('in', on);
  }

  private applySize() {
    this.el.dataset.size = this.prefs.size;
  }
}
