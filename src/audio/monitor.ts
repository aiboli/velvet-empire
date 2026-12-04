import { sound, type CueNote } from './engine';

const SHOW_MS = 5000;
const MAX_ROWS = 12;

const MARK: Record<CueNote['outcome'], string> = { file: '▶', synth: '∿', tone: '♪', silent: '·', skip: '×' };

/**
 * Development only: lists sound cues in a corner of the screen as they fire, so you can check
 * where sounds go and how often before the audio files exist. Turned on in Settings › Sound.
 * ▶ played a file · ∿ played a sound made in code · ♪ played a test tone · · no sound yet ·
 * × skipped (too soon, out of earshot, or audio not unlocked yet).
 */
export class SoundMonitor {
  private el: HTMLElement | null = null;
  private off: (() => void) | null = null;

  constructor() {
    sound.onPrefs(() => this.sync());
    this.sync();
  }

  private sync() {
    const on = sound.prefs.monitor;
    if (on && !this.el) {
      this.el = document.createElement('div');
      this.el.className = 'snd-mon';
      this.el.setAttribute('aria-hidden', 'true');
      document.body.appendChild(this.el);
      this.off = sound.onCue((n) => this.add(n));
    } else if (!on && this.el) {
      this.off?.();
      this.el.remove();
      this.el = null;
    }
  }

  private add(n: CueNote) {
    const list = this.el!;
    const row = document.createElement('div');
    row.className = `snd-row ${n.bus} ${n.outcome}`;
    row.textContent = `${MARK[n.outcome]} ${n.id}${n.loop ? ` (${n.loop})` : ''}`;
    list.prepend(row);
    while (list.children.length > MAX_ROWS) list.lastElementChild?.remove();
    setTimeout(() => {
      row.classList.add('old');
      setTimeout(() => row.remove(), 600);
    }, SHOW_MS);
  }
}
