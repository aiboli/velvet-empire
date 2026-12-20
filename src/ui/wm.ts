import { I } from './icons';
import { sound } from '../audio/engine';
import { t } from '../i18n';
import type { AppId } from './state';
import { isMobile, onMobileChange } from './mobile';

export const TASKBAR_H = 48;
const STORE_KEY = 'velvet-empire.desktop';
const RESIZE_DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Desk {
  w: number;
  h: number;
}

export interface WinSpec {
  id: AppId;
  title: string;
  icon: string;
  /** No title bar: the app draws its own frame and marks drag handles with [data-drag]. */
  chromeless?: boolean;
  resizable?: boolean;
  minW: number;
  minH: number;
  initial: (desk: Desk, cascade: number) => Rect;
}

interface Win {
  spec: WinSpec;
  /** Where the window is and how big it is on screen (a small screen can squeeze it). */
  rect: Rect;
  /** The size the window wants: its first size, then the player's last resize or snap. */
  want: { w: number; h: number };
  placed: boolean;
  open: boolean;
  min: boolean;
  max: boolean;
  el: HTMLElement | null;
  body: HTMLElement | null;
  titleEl: HTMLElement | null;
  maxBtn: HTMLElement | null;
  timer: number;
}

interface Saved {
  r?: Rect;
  open?: boolean;
  min?: boolean;
  max?: boolean;
}

type Snap = '' | 'left' | 'right' | 'max';

/**
 * A small Windows-style window manager: open/close/minimise/maximise, z-order,
 * dragging by the title bar, resizing from any edge, edge snapping, and a layout
 * that persists in localStorage (separately from the game save).
 */
export class WindowManager {
  /** Fires whenever open/focus/minimise state changes, so the taskbar can refresh. */
  onChange: () => void = () => {};
  /** Whether a saved desktop layout existed when the page loaded. */
  readonly hadLayout: boolean;

  private wins = new Map<AppId, Win>();
  private order: AppId[] = [];
  private cascade = 0;
  private preview: HTMLElement;
  private lastDown = { id: '', t: 0, x: 0, y: 0 };

  constructor(
    private layer: HTMLElement,
    specs: WinSpec[],
  ) {
    for (const spec of specs) {
      this.wins.set(spec.id, {
        spec,
        rect: { x: 0, y: 0, w: 0, h: 0 },
        want: { w: 0, h: 0 },
        placed: false,
        open: false,
        min: false,
        max: false,
        el: null,
        body: null,
        titleEl: null,
        maxBtn: null,
        timer: 0,
      });
    }
    this.order = specs.map((s) => s.id);
    this.preview = document.createElement('div');
    this.preview.className = 'snap-preview';
    this.preview.hidden = true;
    layer.appendChild(this.preview);
    this.hadLayout = this.restore();
    this.bind();
    const refitAll = () => {
      for (const w of this.wins.values()) {
        if (!w.el) continue;
        this.refit(w);
        this.apply(w);
      }
    };
    window.addEventListener('resize', refitAll);
    onMobileChange(refitAll);
  }

  /** The room windows have: the window layer, which stops at the taskbar (two rows on a phone). */
  get desk(): Desk {
    const w = this.layer.clientWidth;
    const h = this.layer.clientHeight;
    return w && h ? { w, h } : { w: window.innerWidth, h: window.innerHeight - TASKBAR_H };
  }

  // ----------------------------------------------------------------- queries

  isOpen(id: AppId) {
    return this.wins.get(id)!.open;
  }
  isVisible(id: AppId) {
    const w = this.wins.get(id)!;
    return w.open && !w.min;
  }
  /** The top-most visible window, which has keyboard "focus". */
  activeId(): AppId | null {
    for (let i = this.order.length - 1; i >= 0; i--) {
      const w = this.wins.get(this.order[i])!;
      if (w.open && !w.min) return w.spec.id;
    }
    return null;
  }
  /** The body element of a visible window, for the UI to render into. */
  body(id: AppId): HTMLElement | null {
    const w = this.wins.get(id)!;
    return w.open && !w.min ? w.body : null;
  }
  /** The window's body even while it's hidden (null until it was first opened). */
  rawBody(id: AppId): HTMLElement | null {
    return this.wins.get(id)!.body ?? null;
  }
  setTitle(id: AppId, title: string) {
    const el = this.wins.get(id)!.titleEl;
    if (el && el.textContent !== title) el.textContent = title;
  }

  // ----------------------------------------------------------------- actions

  open(id: AppId) {
    const w = this.wins.get(id)!;
    this.ensureEl(w);
    const wasVisible = w.open && !w.min;
    w.open = true;
    w.min = false;
    this.clamp(w);
    this.apply(w);
    if (!wasVisible) {
      this.show(w);
      sound.play('os.window.open');
    }
    this.focus(id);
  }

  close(id: AppId) {
    const w = this.wins.get(id)!;
    if (!w.open) return;
    w.open = false;
    w.min = false;
    this.hide(w);
    sound.play('os.window.close');
    this.changed();
  }

  minimize(id: AppId) {
    const w = this.wins.get(id)!;
    if (!w.open || w.min) return;
    w.min = true;
    this.hide(w, 'minimizing');
    sound.play('os.window.min');
    this.changed();
  }

  /** Clears the desktop for a look at the streets. Returns what was open, for `comeBack`. */
  stepAside(): AppId[] {
    const ids = this.order.filter((id) => this.isVisible(id));
    for (const id of ids) {
      const w = this.wins.get(id)!;
      w.min = true;
      this.hide(w, 'minimizing');
    }
    if (ids.length) {
      sound.play('os.window.min');
      this.changed();
    }
    return ids;
  }

  /** Puts windows that stepped aside back where they were (not any that was closed or opened since). */
  comeBack(ids: AppId[]) {
    const back = ids.map((id) => this.wins.get(id)!).filter((w) => w.open && w.min);
    for (const w of back) {
      w.min = false;
      this.show(w);
    }
    if (back.length) {
      sound.play('os.window.restore');
      this.changed();
    }
  }

  toggleMax(id: AppId) {
    const w = this.wins.get(id)!;
    if (w.spec.resizable === false) return;
    w.max = !w.max;
    this.apply(w);
    sound.play('os.window.max');
    this.changed();
  }

  focus(id: AppId) {
    this.order = [...this.order.filter((x) => x !== id), id];
    this.restack();
    this.changed();
  }

  /** Taskbar behaviour: open, restore, focus — or minimise if already in front. */
  taskbarClick(id: AppId) {
    const w = this.wins.get(id)!;
    if (!w.open) this.open(id);
    else if (w.min) {
      w.min = false;
      this.show(w);
      sound.play('os.window.restore');
      this.focus(id);
    } else if (this.activeId() === id) this.minimize(id);
    else this.focus(id);
  }

  /** Re-applies translated caption tooltips after the language changes (titles update on render). */
  relabel() {
    for (const w of this.wins.values()) {
      if (!w.el) continue;
      w.el.querySelector('[data-wact="min"]')?.setAttribute('title', t('Minimize'));
      w.el.querySelector('[data-wact="close"]')?.setAttribute('title', t('Close'));
      this.apply(w);
    }
  }

  // ------------------------------------------------------------------ DOM

  private ensureEl(w: Win) {
    if (w.el) return;
    if (!w.placed) {
      w.rect = w.spec.initial(this.desk, this.cascade++ % 6);
      w.want = { w: w.rect.w, h: w.rect.h };
      w.placed = true;
    }
    const el = document.createElement('section');
    el.className = `win app-${w.spec.id}${w.spec.chromeless ? ' chromeless' : ''}`;
    el.dataset.win = w.spec.id;
    el.hidden = true;
    const chrome = w.spec.chromeless
      ? ''
      : `<header class="win-titlebar" data-drag>
          <span class="win-icon">${w.spec.icon}</span><span class="win-title">${w.spec.title}</span>
          <span class="win-caption">
            <button class="win-cap" data-wact="min" title="${t('Minimize')}">${I.capMin}</button>
            ${w.spec.resizable === false ? '' : `<button class="win-cap" data-wact="max" title="${t('Maximize')}">${I.capMax}</button>`}
            <button class="win-cap x" data-wact="close" title="${t('Close')}">${I.capClose}</button>
          </span>
        </header>`;
    const handles = w.spec.resizable === false ? '' : RESIZE_DIRS.map((d) => `<i class="rz rz-${d}" data-rz="${d}"></i>`).join('');
    el.innerHTML = `${chrome}<div class="win-body"></div>${handles}`;
    this.layer.appendChild(el);
    w.el = el;
    w.body = el.querySelector<HTMLElement>('.win-body');
    w.titleEl = el.querySelector<HTMLElement>('.win-title');
    w.maxBtn = el.querySelector<HTMLElement>('[data-wact="max"]');
  }

  private apply(w: Win) {
    const el = w.el;
    if (!el) return;
    // On a phone every window fills the screen, whatever size it has on a desktop.
    const r = w.max || isMobile() ? { x: 0, y: 0, ...this.desk } : w.rect;
    el.style.left = `${Math.round(r.x)}px`;
    el.style.top = `${Math.round(r.y)}px`;
    el.style.width = `${Math.round(r.w)}px`;
    el.style.height = `${Math.round(r.h)}px`;
    el.classList.toggle('max', w.max);
    if (w.maxBtn) {
      w.maxBtn.innerHTML = w.max ? I.capRestore : I.capMax;
      w.maxBtn.title = w.max ? t('Restore down') : t('Maximize');
    }
  }

  private show(w: Win) {
    const el = w.el!;
    clearTimeout(w.timer);
    el.hidden = false;
    el.classList.remove('closing', 'minimizing');
    el.classList.add('opening');
    void el.offsetWidth;
    el.classList.remove('opening');
  }

  private hide(w: Win, cls = 'closing') {
    const el = w.el;
    if (!el) return;
    clearTimeout(w.timer);
    el.classList.add(cls);
    w.timer = window.setTimeout(() => {
      el.hidden = true;
      el.classList.remove(cls);
    }, 170);
  }

  private restack() {
    const active = this.activeId();
    this.order.forEach((id, i) => {
      const w = this.wins.get(id)!;
      if (!w.el) return;
      w.el.style.zIndex = String(10 + i);
      w.el.classList.toggle('active', id === active);
    });
  }

  private changed() {
    this.restack();
    this.persist();
    this.onChange();
  }

  /**
   * Fits the window on the desktop. The size comes from what the window wants, never from what a
   * smaller screen squeezed it to, so it grows back when there's room again.
   */
  private clamp(w: Win) {
    const d = this.desk;
    const r = w.rect;
    const want = this.wanted(w);
    r.w = Math.min(Math.max(want.w, w.spec.minW), d.w);
    r.h = Math.min(Math.max(want.h, w.spec.minH), d.h);
    r.x = Math.min(Math.max(r.x, -r.w + 140), d.w - 140);
    r.y = Math.min(Math.max(r.y, 0), d.h - 44);
  }

  /** A fixed-size window (the phone) is always its own size for this screen; others keep the player's choice. */
  private wanted(w: Win): { w: number; h: number } {
    if (w.spec.resizable !== false) return w.want;
    const r = w.spec.initial(this.desk, 0);
    return { w: r.w, h: r.h };
  }

  /** After the screen size changed: fit again, and keep a window that grew back from running off the bottom. */
  private refit(w: Win) {
    const h0 = w.rect.h;
    this.clamp(w);
    const d = this.desk;
    if (w.rect.h > h0 && w.rect.y + w.rect.h > d.h) w.rect.y = Math.max(0, d.h - w.rect.h);
  }

  // ------------------------------------------------------------ persistence

  private persist() {
    const wins: Record<string, Saved> = {};
    for (const [id, w] of this.wins) {
      if (!w.placed) continue;
      // The size saved is the one the window wants, not one a small screen squeezed it to.
      wins[id] = { r: { ...w.rect, ...this.wanted(w) }, open: w.open, min: w.min, max: w.max };
    }
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ wins, order: this.order }));
    } catch {
      // Storage unavailable — the layout just won't persist.
    }
  }

  private restore(): boolean {
    let data: { wins?: Record<string, Saved>; order?: string[] } | null = null;
    try {
      data = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
    } catch {
      data = null;
    }
    if (!data || typeof data !== 'object') return false;
    const saved = data.wins ?? {};
    for (const [id, w] of this.wins) {
      const sv = saved[id];
      if (!sv) continue;
      const r = sv.r;
      if (r && [r.x, r.y, r.w, r.h].every((n) => Number.isFinite(n))) {
        w.rect = { x: r.x, y: r.y, w: r.w, h: r.h };
        w.want = { w: r.w, h: r.h };
        w.placed = true;
      }
      w.max = !!sv.max;
      if (sv.open && w.placed) {
        w.open = true;
        w.min = !!sv.min;
      }
    }
    const known = (data.order ?? []).filter((id): id is AppId => this.wins.has(id as AppId));
    this.order = [...known, ...this.order.filter((id) => !known.includes(id))];
    for (const id of this.order) {
      const w = this.wins.get(id)!;
      if (!w.open) continue;
      this.ensureEl(w);
      this.refit(w);
      this.apply(w);
      w.el!.hidden = w.min;
    }
    this.restack();
    return true;
  }

  // ------------------------------------------------------- pointer handling

  private bind() {
    this.layer.addEventListener('pointerdown', (e) => this.onDown(e));
    this.layer.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-wact]');
      const id = b?.closest<HTMLElement>('.win')?.dataset.win as AppId | undefined;
      if (!b || !id) return;
      if (b.dataset.wact === 'min') this.minimize(id);
      else if (b.dataset.wact === 'max') this.toggleMax(id);
      else if (b.dataset.wact === 'close') this.close(id);
    });
  }

  private onDown(e: PointerEvent) {
    if (e.button !== 0) return;
    const t = e.target as HTMLElement;
    const el = t.closest<HTMLElement>('.win');
    if (!el) return;
    const id = el.dataset.win as AppId;
    if (this.activeId() !== id) this.focus(id);
    const rz = t.closest<HTMLElement>('[data-rz]');
    if (rz && !isMobile()) {
      this.startResize(e, id, rz.dataset.rz!);
      return;
    }
    // A phone has no room to move windows about: they stay full screen.
    if (isMobile()) return;
    if (!t.closest('[data-drag]') || t.closest('[data-nodrag], button, input, select, textarea, a, [data-act], [data-wact]')) return;
    // Double-click on a title bar toggles maximise. Detected here because the drag's
    // pointer capture retargets the browser's own dblclick event to the window.
    const now = performance.now();
    const last = this.lastDown;
    if (t.closest('.win-titlebar') && last.id === id && now - last.t < 450 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 6) {
      this.lastDown = { id: '', t: 0, x: 0, y: 0 };
      this.toggleMax(id);
      return;
    }
    this.lastDown = { id, t: now, x: e.clientX, y: e.clientY };
    this.startDrag(e, id);
  }

  /** The on-screen rect of a visible window (the desktop when maximised). */
  visibleRect(id: AppId): Rect | null {
    const w = this.wins.get(id)!;
    if (!w.open || w.min) return null;
    return w.max || isMobile() ? { x: 0, y: 0, ...this.desk } : { ...w.rect };
  }

  private showPreview(snap: Snap) {
    this.preview.hidden = !snap;
    if (!snap) return;
    const d = this.desk;
    const r = snap === 'max' ? { x: 0, w: d.w } : { x: snap === 'left' ? 0 : d.w / 2, w: d.w / 2 };
    Object.assign(this.preview.style, { left: `${r.x + 8}px`, top: '8px', width: `${r.w - 16}px`, height: `${d.h - 16}px` });
  }

  private startDrag(e: PointerEvent, id: AppId) {
    const w = this.wins.get(id)!;
    const el = w.el!;
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    let start = { ...w.rect };
    let moved = false;
    let snap: Snap = '';
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!moved) {
        if (Math.hypot(dx, dy) < 4) return;
        moved = true;
        el.classList.add('dragging');
        if (w.max) {
          // Dragging a maximised window restores it under the cursor, like Windows.
          w.max = false;
          start = { ...w.rect, x: sx - w.rect.w * (sx / this.desk.w), y: 0 };
        }
      }
      w.rect.x = start.x + dx;
      w.rect.y = start.y + dy;
      this.clamp(w);
      this.apply(w);
      if (w.spec.resizable !== false) {
        const d = this.desk;
        snap = ev.clientY <= 2 ? 'max' : ev.clientX <= 3 ? 'left' : ev.clientX >= d.w - 3 ? 'right' : '';
        this.showPreview(snap);
      }
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.classList.remove('dragging');
      this.showPreview('');
      if (snap) sound.play('os.window.snap');
      if (snap === 'max') w.max = true;
      else if (snap) {
        const d = this.desk;
        w.rect = { x: snap === 'left' ? 0 : Math.round(d.w / 2), y: 0, w: Math.round(d.w / 2), h: d.h };
        w.want = { w: w.rect.w, h: w.rect.h };
        this.clamp(w);
      }
      this.apply(w);
      if (moved) this.changed();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  private startResize(e: PointerEvent, id: AppId, dir: string) {
    const w = this.wins.get(id)!;
    if (w.max) return;
    const el = w.el!;
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    const r0 = { ...w.rect };
    const { minW, minH } = w.spec;
    el.setPointerCapture(e.pointerId);
    el.classList.add('resizing');
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      const r = { ...r0 };
      if (dir.includes('e')) r.w = Math.max(minW, r0.w + dx);
      if (dir.includes('s')) r.h = Math.max(minH, r0.h + dy);
      if (dir.includes('w')) {
        r.w = Math.max(minW, r0.w - dx);
        r.x = r0.x + r0.w - r.w;
      }
      if (dir.includes('n')) {
        r.h = Math.max(minH, r0.h - dy);
        r.y = r0.y + r0.h - r.h;
      }
      w.rect = r;
      w.want = { w: r.w, h: r.h };
      this.clamp(w);
      this.apply(w);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.classList.remove('resizing');
      this.changed();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
}
