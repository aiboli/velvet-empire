import { isMobile } from './mobile';

/**
 * Vmail's gestures on a phone (the layout is phoneMail in apps/mail.ts):
 *
 * - drag an email right to archive it, left to mark it read or unread; it follows the finger and
 *   springs back if you let go too soon;
 * - hold an email to start ticking emails;
 * - drag in from the left edge for the folders, and back to put them away;
 * - drag an open email to the right to go back to the list, which waits underneath.
 *
 * Each ends in the same action a tap would run. While a finger (or an animation) has hold of
 * something, `data-held` on the app's root tells the shell not to redraw it.
 */

type Run = (name: string, data: Record<string, string>) => void;

interface Drag {
  kind: 'row' | 'open' | 'close' | 'read';
  root: HTMLElement;
  /** The email's row, when it's one that moves. */
  row: HTMLElement | null;
  pointer: number;
  x: number;
  y: number;
  /** Which way it may go: 1 right, −1 left, 0 both. */
  way: number;
  width: number;
  /** The finger has moved far enough sideways to mean it. */
  live: boolean;
  dx: number;
  /** Speed in px/ms, smoothed. */
  v: number;
  at: number;
}

/** A drag starting this close to the left edge is for the folders. */
const EDGE = 24;
/** Travel before a touch counts as a drag, and how long a hold is. */
const SLOP = 9;
const HOLD = 420;
/** Share of the width past which letting go carries on instead of springing back. */
const PAST = 0.3;
const GLIDE = 230;
const EASE = 'cubic-bezier(0.2, 0.85, 0.25, 1)';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const part = (root: HTMLElement, sel: string) => root.querySelector<HTMLElement>(sel);

/** Moves `el` to `to`, then calls `done`. */
function glide(el: HTMLElement, to: string, done?: () => void) {
  const ms = still() ? 0 : GLIDE;
  el.style.transition = `transform ${ms}ms ${EASE}`;
  el.style.transform = to;
  if (done) window.setTimeout(done, ms + 10);
}

function rest(...els: (HTMLElement | null)[]) {
  for (const el of els) el?.removeAttribute('style');
}

/** Slides the open email off to the right, the list coming back under it; false when none is open. */
export function slideMailAway(body: HTMLElement | null, done: () => void): boolean {
  const root = body && part(body, '.gm.m');
  const read = root && part(root, '.gm-read');
  if (!root || !read) return false;
  root.dataset.held = '1';
  const page = part(root, '.gm-page');
  if (page) glide(page, 'translateX(0)');
  glide(read, 'translateX(100%)', () => {
    done();
    root.classList.remove('reading');
    rest(page);
    delete root.dataset.held;
  });
  return true;
}

export function bindMailTouch(layer: HTMLElement, run: Run) {
  let drag: Drag | null = null;
  let hold = 0;
  /** The click that follows a drag or a hold belongs to it, not to what's under the finger. */
  let eat = false;

  const letGo = () => {
    window.clearTimeout(hold);
    drag = null;
  };

  layer.addEventListener('pointerdown', (e) => {
    eat = false;
    if (!isMobile() || !e.isPrimary || e.button !== 0) return;
    const t = e.target as HTMLElement;
    const root = t.closest<HTMLElement>('.gm.m');
    if (!root || root.dataset.held || t.closest('input')) return;
    const box = root.getBoundingClientRect();
    const row = t.closest<HTMLElement>('.gm-row');
    const picking = !!part(root, '.gmm-bar.pick');
    const base = { root, pointer: e.pointerId, x: e.clientX, y: e.clientY, live: false, dx: 0, v: 0, at: e.timeStamp, width: box.width };
    if (root.classList.contains('drawer')) drag = { ...base, kind: 'close', row: null, way: -1, width: part(root, '.gm-side')?.offsetWidth ?? 280 };
    else if (t.closest('.gm-read')) drag = { ...base, kind: 'read', row: null, way: 1 };
    else if (e.clientX - box.left < EDGE) drag = { ...base, kind: 'open', row: null, way: 1, width: part(root, '.gm-side')?.offsetWidth ?? 280 };
    else if (row && !picking) drag = { ...base, kind: 'row', row, way: 0 };
    if (row && !picking) {
      hold = window.setTimeout(() => {
        if (drag?.live) return;
        eat = true;
        letGo();
        navigator.vibrate?.(10);
        run('mail-pick', { id: row.dataset.mail! });
      }, HOLD);
    }
  });

  layer.addEventListener('pointermove', (e) => {
    const d = drag;
    if (!d || e.pointerId !== d.pointer) return;
    let dx = e.clientX - d.x;
    if (!d.live) {
      const dy = Math.abs(e.clientY - d.y);
      if (Math.abs(dx) < SLOP && dy < SLOP) return;
      window.clearTimeout(hold);
      if (dy > Math.abs(dx) || (d.way && Math.sign(dx) !== d.way)) {
        drag = null;
        return;
      }
      d.live = true;
      // Start from here, so nothing jumps by the distance it took to be sure.
      d.x = e.clientX;
      dx = 0;
      d.root.dataset.held = '1';
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    if (d.way) dx = Math.max(0, Math.min(d.width, dx * d.way)) * d.way;
    const dt = Math.max(1, e.timeStamp - d.at);
    d.v = d.v * 0.6 + ((dx - d.dx) / dt) * 0.4;
    d.at = e.timeStamp;
    d.dx = dx;
    draw(d);
  });

  const end = (e: PointerEvent, cancelled: boolean) => {
    const d = drag;
    if (!d || e.pointerId !== d.pointer) return;
    letGo();
    if (!d.live) return;
    eat = true;
    const flick = Math.abs(d.v) > 0.45 && Math.sign(d.v) === Math.sign(d.dx) && Math.abs(d.dx) > 36;
    settle(d, !cancelled && (flick || Math.abs(d.dx) > d.width * PAST), run);
  };
  layer.addEventListener('pointerup', (e) => end(e, false));
  layer.addEventListener('pointercancel', (e) => end(e, true));
  layer.addEventListener(
    'click',
    (e) => {
      if (!eat) return;
      eat = false;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
  // Holding a finger down opens a menu on Android; here it ticks the email.
  layer.addEventListener('contextmenu', (e) => {
    if (isMobile() && (e.target as HTMLElement).closest('.gm.m')) e.preventDefault();
  });

  // The search bar slides away as you read down the list and comes back as soon as you turn round.
  const tops = new WeakMap<HTMLElement, number>();
  layer.addEventListener(
    'scroll',
    (e) => {
      const el = e.target as HTMLElement;
      if (!el.classList?.contains('gm-rows') || !isMobile()) return;
      const y = Math.max(0, Math.min(el.scrollTop, el.scrollHeight - el.clientHeight));
      const was = tops.get(el) ?? 0;
      const down = y > 48 && y > was;
      if (y > 48 && Math.abs(y - was) < 10) return;
      tops.set(el, y);
      el.closest('.win-body')?.classList.toggle('gm-down', down);
    },
    { capture: true, passive: true },
  );
}

/** Everything where the finger has it. */
function draw(d: Drag) {
  const { root, row, dx, width } = d;
  if (row) {
    const inner = part(row, '.gmm-in')!;
    inner.style.transform = `translateX(${dx}px)`;
    const past = Math.abs(dx) > width * PAST;
    if (past && !row.classList.contains('past')) navigator.vibrate?.(6);
    row.dataset.dir = dx > 0 ? 'r' : 'l';
    row.classList.toggle('past', past);
    return;
  }
  if (d.kind === 'read') {
    const read = part(root, '.gm-read')!;
    const page = part(root, '.gm-page')!;
    read.style.transition = page.style.transition = 'none';
    read.style.transform = `translateX(${dx}px)`;
    page.style.transform = `translateX(${-24 * (1 - dx / width)}%)`;
    return;
  }
  const side = part(root, '.gm-side')!;
  const scrim = part(root, '.gmm-scrim')!;
  const out = d.kind === 'open' ? dx - width : dx;
  side.style.transition = scrim.style.transition = 'none';
  side.style.transform = `translateX(${out}px)`;
  scrim.style.opacity = String(1 + out / width);
}

/** The finger is gone: carry on to the end, or go back. */
function settle(d: Drag, go: boolean, run: Run) {
  const { root, row } = d;
  const free = () => delete root.dataset.held;
  if (row) {
    const inner = part(row, '.gmm-in')!;
    const data = { id: row.dataset.mail! };
    const clear = () => {
      rest(inner, row);
      row.classList.remove('past');
      delete row.dataset.dir;
      free();
    };
    const archived = row.dataset.arch === '1';
    if (go && d.dx > 0 && !archived && part(root, '.gm-rows')?.dataset.view?.startsWith('inbox')) {
      // It leaves this list: out to the side, then the rows below close up.
      glide(inner, 'translateX(100%)', () => {
        const ms = still() ? 0 : 170;
        row.style.height = `${row.offsetHeight}px`;
        void row.offsetHeight;
        row.style.transition = `height ${ms}ms ease`;
        row.style.height = '0px';
        window.setTimeout(() => {
          run('mail-archive', { ...data, to: '1' });
          free();
        }, ms + 10);
      });
      return;
    }
    glide(inner, 'translateX(0)', () => {
      clear();
      if (!go) return;
      if (d.dx > 0) run('mail-archive', { ...data, to: archived ? '0' : '1' });
      else run('mail-read', { ...data, to: row.dataset.unread! });
    });
    return;
  }
  if (d.kind === 'read') {
    const read = part(root, '.gm-read')!;
    const page = part(root, '.gm-page')!;
    if (!go) {
      glide(page, 'translateX(-24%)');
      glide(read, 'translateX(0)', () => {
        rest(page, read);
        free();
      });
      return;
    }
    glide(page, 'translateX(0)');
    glide(read, 'translateX(100%)', () => {
      run('mail-back', { now: '1' });
      root.classList.remove('reading');
      rest(page);
      free();
    });
    return;
  }
  // The stylesheet takes the drawer the rest of the way from wherever it was let go.
  const open = (d.kind === 'open') === go;
  root.classList.toggle('drawer', open);
  rest(part(root, '.gm-side'), part(root, '.gmm-scrim'));
  free();
  run('mail-drawer', { on: open ? '1' : '0' });
}
