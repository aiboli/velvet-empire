import { CALL_BY_ID, CALL_RULES, type Call } from '../config/calls';
import { sound, type Loop } from '../audio/engine';
import { t } from '../i18n';
import type { Game } from '../sim/game';
import { callOptions, callVars } from '../sim/calls';
import { person } from '../sim/relations';
import { personName } from './apps/relations';
import { esc } from './html';
import { readSeconds } from './subtitles';

/**
 * A phone call on screen (content in config/calls.ts, timing in sim/calls.ts): it rings, you pick
 * up, the caller's lines play as subtitles under their name, then two or three things you could
 * say appear with a timer running out. Whatever you choose (or your silence) goes back to the
 * game, which applies what it does; their answer plays, and the line goes dead.
 *
 * Calls play in real time, like your thoughts, and wait while a dialog covers the screen. Keys:
 * Enter answers, Esc declines, 1–3 pick what to say.
 */

interface Said {
  me: boolean;
  text: string;
}

type Phase = 'ring' | 'talk' | 'ask' | 'after';

const GAP = 0.35;

export class CallPlayer {
  private el: HTMLElement;
  private call: Call | null = null;
  private phase: Phase = 'ring';
  private t = 0;
  private lines: Said[] = [];
  private cur: Said | null = null;
  private hold = 0;
  private options: number[] = [];
  private ringer: Loop | null = null;
  private talked = 0;

  constructor(
    parent: HTMLElement,
    private game: Game,
    /** The call is over (see sim/calls.ts endCall for `choice`). */
    private onEnd: (id: string, choice: number, missed: boolean) => void,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'call';
    this.el.hidden = true;
    parent.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-call]');
      if (!b) return;
      const a = b.dataset.call!;
      if (a === 'answer') this.answer();
      else if (a === 'decline') this.decline();
      else this.choose(Number(a));
    });
  }

  /** Text size, following the caption setting (Settings › Accessibility). */
  setSize(size: string) {
    this.el.dataset.size = size;
  }

  /** A call is ringing or on: the game's clock waits. */
  get active(): boolean {
    return !!this.call;
  }

  /** Starts ringing (from the game's `call` event, or again after a reload). */
  ring(id: string) {
    const c = CALL_BY_ID.get(id);
    if (!c || this.call?.id === id) return;
    if (this.call) this.stopRinging();
    this.call = c;
    this.phase = 'ring';
    this.t = 0;
    this.cur = null;
    this.lines = [];
    this.ringer = sound.loop('phone.ring');
    this.render();
    this.el.hidden = false;
    requestAnimationFrame(() => this.el.classList.add('in'));
  }

  /** Drops the call without an answer (a new game or a loaded save). */
  clear() {
    this.stopRinging();
    this.call = null;
    this.el.classList.remove('in');
    this.el.hidden = true;
  }

  /** Keyboard: Enter answers, Esc declines, 1–3 choose. Returns whether the key was used. */
  key(e: KeyboardEvent): boolean {
    if (!this.call) return false;
    if (this.phase === 'ring') {
      if (e.key === 'Enter') this.answer();
      else if (e.key === 'Escape' && !this.call.mustAnswer) this.decline();
      else return false;
      return true;
    }
    if (this.phase === 'ask' && e.key >= '1' && e.key <= String(this.options.length)) {
      this.choose(this.options[Number(e.key) - 1]);
      return true;
    }
    // Number keys mean nothing else during a call (no changing speed mid-conversation).
    return e.key >= '1' && e.key <= '4';
  }

  update(dt: number, paused: boolean) {
    const c = this.call;
    if (!c || paused) return;
    this.t += dt;
    if (this.phase === 'ring') {
      if (!c.mustAnswer && this.t >= CALL_RULES.ringSeconds) this.finish(-2, true);
      return;
    }
    this.talked += dt;
    if (this.phase === 'ask') {
      const left = Math.max(0, 1 - this.t / (c.seconds ?? CALL_RULES.answerSeconds));
      this.el.querySelector<HTMLElement>('.call-timer')?.style.setProperty('--left', left.toFixed(3));
      if (left <= 0) this.choose(-1);
      this.clock();
      return;
    }
    // Talking: one line at a time, each up long enough to read.
    if (!this.cur) {
      if (this.t < GAP) return;
      const next = this.lines.shift();
      if (!next) {
        if (this.phase === 'talk') this.ask();
        else this.finish(null, false);
        return;
      }
      this.cur = next;
      this.t = 0;
      this.hold = readSeconds(next.text);
      this.showLine(next);
    } else if (this.t >= this.hold) {
      this.cur = null;
      this.t = 0;
      this.el.querySelector('.call-line')?.classList.remove('in');
    }
    this.clock();
  }

  private answer() {
    const c = this.call;
    if (!c || this.phase !== 'ring') return;
    this.stopRinging();
    sound.play('phone.pickup');
    const v = callVars(this.game);
    this.lines = c.lines.map((x) => ({ me: false, text: t(x, v) }));
    this.phase = 'talk';
    this.t = 0;
    this.talked = 0;
    this.render();
  }

  private decline() {
    if (!this.call || this.phase !== 'ring' || this.call.mustAnswer) return;
    this.finish(-2, false);
  }

  /** Your turn: the options and the timer. */
  private ask() {
    this.options = callOptions(this.game, this.call!.id).slice(0, 3);
    this.phase = 'ask';
    this.t = 0;
    this.render();
  }

  /** You chose (−1: the time ran out). What you say, then what they say back. */
  private choose(i: number) {
    const c = this.call;
    if (!c || this.phase !== 'ask' || (i >= 0 && !this.options.includes(i))) return;
    const v = callVars(this.game);
    const ch = i >= 0 ? c.choices[i] : null;
    this.lines = [...(ch ? [{ me: true, text: t(ch.say, v) }] : []), ...(ch?.reply ?? c.silence?.reply ?? []).map((x) => ({ me: false, text: t(x, v) }))];
    sound.play(ch ? 'ui.select' : 'ui.error');
    // The game hears the answer now, so it's kept even if the page closes during their reply.
    this.onEnd(c.id, i, false);
    this.phase = 'after';
    this.t = 0;
    this.cur = null;
    this.render();
  }

  /** Hangs up. `choice` null: it was already reported (after your answer). */
  private finish(choice: number | null, missed: boolean) {
    const c = this.call;
    if (!c) return;
    this.stopRinging();
    if (choice !== null) this.onEnd(c.id, choice, missed);
    sound.play('phone.hangup');
    this.call = null;
    this.el.classList.remove('in');
    window.setTimeout(() => {
      if (!this.call) this.el.hidden = true;
    }, 400);
  }

  private stopRinging() {
    this.ringer?.stop(0.15);
    this.ringer = null;
  }

  private caller(): { name: string; hue: number; mono: string } {
    const p = person(this.call!.from);
    const name = p ? personName(p) : this.call!.from;
    const words = (p?.isLabel ? t(p.name) : (p?.name ?? '?')).split(' ').filter((w) => !/^(det\.|the|mr\.|mrs\.|dr\.)$/i.test(w));
    return { name, hue: p?.hue ?? 0, mono: words.length > 1 ? `${words[0][0]}${words[words.length - 1][0]}` : (words[0]?.[0] ?? '?') };
  }

  private render() {
    const c = this.call!;
    const who = this.caller();
    const ringing = this.phase === 'ring';
    const acts = ringing
      ? `<button class="call-btn yes" data-call="answer">${esc(t('Answer'))}</button>${c.mustAnswer ? '' : `<button class="call-btn no" data-call="decline">${esc(t('Decline'))}</button>`}`
      : '';
    const choices =
      this.phase === 'ask'
        ? `<div class="call-choices">${this.options
            .map((i, k) => `<button class="call-choice" data-call="${i}"><kbd>${k + 1}</kbd>${esc(t(c.choices[i].label, callVars(this.game)))}</button>`)
            .join('')}<i class="call-timer" style="--left:1"></i></div>`
        : '';
    this.el.dataset.phase = this.phase;
    this.el.innerHTML = `<div class="call-card" style="--h:${who.hue}">
        <span class="call-av">${esc(who.mono)}</span>
        <span class="call-who"><b>${esc(who.name)}</b><small class="call-st">${esc(ringing ? t('Incoming call…') : fmt(this.talked))}</small></span>
        ${acts}
      </div>
      ${choices}
      <p class="call-line"><span class="call-sp"></span><span class="call-tx"></span></p>`;
    if (this.cur) this.showLine(this.cur);
  }

  private showLine(s: Said) {
    const line = this.el.querySelector<HTMLElement>('.call-line');
    if (!line) return;
    const who = this.caller();
    line.style.setProperty('--h', String(s.me ? 0 : who.hue));
    line.classList.toggle('me', s.me);
    line.querySelector('.call-sp')!.textContent = s.me ? t('You') : who.name;
    line.querySelector('.call-tx')!.textContent = s.text;
    void line.offsetWidth;
    line.classList.add('in');
  }

  private clock() {
    const st = this.el.querySelector('.call-st');
    const v = fmt(this.talked);
    if (st && st.textContent !== v) st.textContent = v;
  }
}

/** "0:07" */
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
