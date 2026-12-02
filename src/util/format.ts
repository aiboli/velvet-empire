import { t, tc } from '../i18n';

export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export const dayOf = (minute: number) => Math.floor(minute / 1440) + 1;

export function fmtMoney(n: number): string {
  const r = Math.round(n);
  return (r < 0 ? '−$' : '$') + Math.abs(r).toLocaleString('en-US');
}

export function fmtMoneyShort(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (a >= 1_000_000) return `${sign}$${(a / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)}M`;
  if (a >= 10_000) return `${sign}$${Math.round(a / 1000)}k`;
  return fmtMoney(n);
}

export function fmtTime(minute: number): string {
  const m = ((Math.floor(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** "22:30", "01:00 tmrw" or "Day 5 22:00" relative to `now`. */
export function fmtWhen(minute: number, now: number): string {
  const d = dayOf(minute) - dayOf(now);
  const time = fmtTime(minute);
  if (d === 0) return time;
  // i18n: “tmrw” = tomorrow, kept very short.
  if (d === 1) return t('{time} tmrw', { time });
  return t('Day {day} {time}', { day: dayOf(minute), time });
}

export function fmtDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  // i18n: compact durations — d = days, h = hours, m = minutes.
  if (h === 0) return t('{m}m', { m: r });
  if (h >= 24) return t('{d}d {h}h', { d: Math.floor(h / 24), h: h % 24 });
  return r ? t('{h}h {m}m', { h, m: r }) : t('{h}h', { h });
}

export const round10 = (n: number) => Math.round(n / 10) * 10;

export function hashHue(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;

export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

export function initials(name: string): string {
  const parts = name.replace(/[^A-Za-z0-9 ._-]/g, '').split(/[ ._-]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function heatLabel(h: number): string {
  if (h >= 70) return tc('heat level', 'Critical');
  if (h >= 50) return tc('heat level', 'High');
  if (h >= 25) return tc('heat level', 'Moderate');
  return tc('heat level', 'Low');
}
