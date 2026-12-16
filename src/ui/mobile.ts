/**
 * Mobile mode: a phone-sized touch screen (an iPhone in Safari, say) gets a VelvetOS laid out for
 * it — every window fills the screen, the taskbar becomes two rows (tray on top, apps below), a
 * tap opens a desktop icon, and the parts of the desktop that need a mouse step aside.
 *
 * The mode is a class on <html> (`m-ui`, plus `m-land` when the phone is on its side), so the CSS
 * and the code always agree. `?mobile=1` / `?mobile=0` in the address forces it on or off.
 */

const QUERY = '(pointer: coarse) and (max-width: 820px), (pointer: coarse) and (max-height: 520px)';

function forced(): boolean | null {
  const v = new URLSearchParams(location.search).get('mobile');
  return v === null ? null : v !== '0';
}

const mq = window.matchMedia(QUERY);
const listeners: (() => void)[] = [];

/** Whether the game is laid out for a phone right now. */
export function isMobile(): boolean {
  return document.documentElement.classList.contains('m-ui');
}

/** Whether the phone is on its side. */
export function isSideways(): boolean {
  return document.documentElement.classList.contains('m-land');
}

/** Calls `fn` whenever mobile mode turns on or off, or the phone turns between portrait and landscape. */
export function onMobileChange(fn: () => void) {
  listeners.push(fn);
}

function apply() {
  const on = forced() ?? mq.matches;
  const land = on && window.innerWidth > window.innerHeight;
  const root = document.documentElement;
  const changed = root.classList.contains('m-ui') !== on || root.classList.contains('m-land') !== land;
  root.classList.toggle('m-ui', on);
  root.classList.toggle('m-land', land);
  if (changed) for (const fn of listeners) fn();
}

/** Sets the mode once at startup and keeps it up to date. */
export function initMobile() {
  apply();
  mq.addEventListener('change', apply);
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', apply);
  // iOS Safari zooms the page on a pinch or a double tap even with user-scalable=no; the game
  // has its own pinch (the city) and nothing to zoom into.
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }
}

