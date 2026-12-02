import { clamp, initials } from '../util/format';
import type { UIState } from './state';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

type Data = Record<string, string | number>;

/** ` data-act="name" data-id="1"…` — makes any element clickable through UI.act(). */
export function act(name: string, data: Data = {}): string {
  let out = ` data-act="${name}"`;
  for (const [k, v] of Object.entries(data)) out += ` data-${k}="${esc(String(v))}"`;
  return out;
}

export interface BtnOpts {
  cls?: string;
  disabled?: boolean;
  title?: string;
  /** Two-step confirmation key: the first click arms the button, the second runs it. */
  confirm?: string;
}

export function btn(label: string, name: string, data: Data = {}, o: BtnOpts = {}): string {
  return `<button class="${o.cls ?? ''}"${act(name, data)}${o.confirm ? ` data-confirm="${esc(o.confirm)}"` : ''}${
    o.disabled ? ' disabled' : ''
  }${o.title ? ` title="${esc(o.title)}"` : ''}>${label}</button>`;
}

/** A destructive button that needs two clicks. */
export function confirmBtn(
  ui: UIState,
  key: string,
  label: string,
  name: string,
  data: Data,
  cls = '',
  armedLabel = 'Click again to confirm',
): string {
  const armed = ui.confirm === key;
  return btn(armed ? armedLabel : label, name, data, { cls: `${cls}${armed ? ' armed' : ''}`, confirm: key });
}

export function bar(value: number, max = 100, cls = ''): string {
  const p = clamp((value / max) * 100, 0, 100);
  return `<span class="bar ${cls}"><i style="width:${p.toFixed(1)}%"></i></span>`;
}

/** Initials in a circle tinted by `hue`. */
export function avatar(name: string, hue: number, cls = ''): string {
  return `<span class="av ${cls}" style="--h:${Math.round(hue)}">${esc(initials(name))}</span>`;
}

export function stars(n: number, max: number): string {
  return `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(Math.max(0, max - n))}</span></span>`;
}

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** A switch styled by the host app. */
export function toggle(on: boolean, name: string, data: Data = {}, o: { disabled?: boolean; title?: string; cls?: string } = {}) {
  return `<button class="tgl ${o.cls ?? ''} ${on ? 'on' : ''}" role="switch" aria-checked="${on}"${act(name, data)}${
    o.disabled ? ' disabled' : ''
  }${o.title ? ` title="${esc(o.title)}"` : ''}><i></i></button>`;
}
