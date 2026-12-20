/**
 * Inline SVG glyphs (24×24, drawn with currentColor) and the coloured app tiles used
 * across the VelvetOS shell. App tiles get their colours from CSS, never from SVG
 * gradients, so duplicate ids in hidden subtrees can't break them.
 */

const svg = (body: string, vb = '0 0 24 24', cls = '') =>
  `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;
const ln = (d: string, w = 1.7) =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fl = (d: string) => `<path d="${d}" fill="currentColor"/>`;
const CIRCLE = 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17z';

export const I = {
  // Window caption buttons (thin, 10×10).
  capMin: svg('<path d="M0.5 5.5h10" stroke="currentColor" stroke-width="1"/>', '0 0 11 11', 'cap-g'),
  capMax: svg('<rect x="0.5" y="0.5" width="10" height="10" rx="1.6" fill="none" stroke="currentColor" stroke-width="1"/>', '0 0 11 11', 'cap-g'),
  capRestore: svg(
    '<rect x="0.5" y="2.5" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1"/><path d="M2.5 2.5V2A1.5 1.5 0 0 1 4 .5h5A1.5 1.5 0 0 1 10.5 2v5A1.5 1.5 0 0 1 9 8.5h-.5" fill="none" stroke="currentColor" stroke-width="1"/>',
    '0 0 11 11',
    'cap-g',
  ),
  capClose: svg('<path d="M.5.5l10 10M10.5.5l-10 10" stroke="currentColor" stroke-width="1"/>', '0 0 11 11', 'cap-g'),

  // VelvetOS logo: a four-petal rose.
  logo: `<svg class="ic logo" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><ellipse cx="12" cy="6.7" rx="3.7" ry="5" fill="#ff5c93"/><ellipse cx="17.3" cy="12" rx="5" ry="3.7" fill="#ff8ab4"/><ellipse cx="12" cy="17.3" rx="3.7" ry="5" fill="#e23a73"/><ellipse cx="6.7" cy="12" rx="5" ry="3.7" fill="#ffb0cd"/><circle cx="12" cy="12" r="2.5" fill="#fff5f9"/></svg>`,

  bubble: svg(fl('M12 3.5c-5.1 0-9.2 3.4-9.2 7.6 0 2.4 1.3 4.5 3.4 5.9-.1 1.3-.7 2.6-1.8 3.5 2 0 3.8-.7 5-1.8.8.2 1.7.3 2.6.3 5.1 0 9.2-3.4 9.2-7.6S17.1 3.5 12 3.5z')),
  brush: svg(ln('M20 4c-4.6 1.4-8.4 4.6-10.7 8.9l2.8 2.8C16.4 13.4 19 9 20 4zM9.2 13.1c-2.3-.2-3.9 1.2-4 3.3-.1 1.5-.7 2.5-1.9 3.2 3.6 1 7.7.2 8.6-3.8')),
  key: svg(ln('M19.7 8.5a4.2 4.2 0 1 1-8.4 0 4.2 4.2 0 0 1 8.4 0zM12.4 11.6 4 20M6.6 17.4l2.2 2.2M9.1 14.9l1.9 1.9') + ln('M16.6 7.4h.01', 2.4)),
  people: svg(ln('M9 11.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM3.2 19.5c.5-3.2 2.8-5.3 5.8-5.3s5.3 2.1 5.8 5.3M16.3 11a2.6 2.6 0 1 0 0-5.2M17.4 14.2c2 .4 3.4 2.1 3.8 4.6')),
  megaphone: svg(ln('M3.5 10v4a1 1 0 0 0 1 1h2.2L12 19V5L6.7 9H4.5a1 1 0 0 0-1 1zM15.5 9.2a3.8 3.8 0 0 1 0 5.6M18.2 6.6a7.4 7.4 0 0 1 0 10.8')),
  grid: svg(ln('M6 4.5h12A1.5 1.5 0 0 1 19.5 6v12a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V6A1.5 1.5 0 0 1 6 4.5zM4.5 9.5h15M4.5 14.5h15M9.5 9.5v10')),
  eventlog: svg(ln('M7 3.5h10A1.5 1.5 0 0 1 18.5 5v14a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5zM8.5 8h7M8.5 11.5h7M8.5 15h4')),
  taskview: svg(ln('M8 4.5h11a1.5 1.5 0 0 1 1.5 1.5v8.5M4.5 8h11A1.5 1.5 0 0 1 17 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 17.5v-8A1.5 1.5 0 0 1 4.5 8z')),
  sun: svg(`<circle cx="12" cy="12" r="4.2" fill="currentColor"/>` + ln('M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4')),
  moon: svg(fl('M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z')),
  sunset: svg(ln('M3 17.5h18M7.5 17.5a4.5 4.5 0 0 1 9 0M12 7v2.5M5.6 10.6l1.6 1.6M18.4 10.6l-1.6 1.6M7 21h10')),
  wifi: svg(ln('M2.8 9.2a13.5 13.5 0 0 1 18.4 0M5.8 12.6a9 9 0 0 1 12.4 0M8.9 15.9a4.6 4.6 0 0 1 6.2 0') + ln('M12 19.2h.01', 2.8)),
  airplane: svg(fl('M12 2.6c.7 0 1.3.6 1.3 1.4v5.3l7.4 4.4v1.9l-7.4-2.2v4.7l2 1.4v1.5L12 20.2l-3.3.9v-1.5l2-1.4v-4.7l-7.4 2.2v-1.9l7.4-4.4V4c0-.8.6-1.4 1.3-1.4z')),
  shield: svg(ln('M12 3.2l7 2.8v5.6c0 4.3-2.9 7.7-7 9.2-4.1-1.5-7-4.9-7-9.2V6zM9 12l2 2 4-4')),
  headset: svg(ln('M4.5 14.5V12a7.5 7.5 0 0 1 15 0v2.5M4.5 14.5h2.8v4.8H5.8a1.3 1.3 0 0 1-1.3-1.3zM19.5 14.5h-2.8v4.8h1.5a1.3 1.3 0 0 0 1.3-1.3z')),
  bell: svg(ln('M6.5 16.5v-5a5.5 5.5 0 0 1 11 0v5l1.5 1.8h-14zM10 20.5a2.2 2.2 0 0 0 4 0')),
  search: svg(ln('M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.3 15.3 20 20')),
  power: svg(ln('M12 3.5v8M7.4 6.3a7.5 7.5 0 1 0 9.2 0')),
  chevL: svg(ln('M14.5 5.5 8 12l6.5 6.5', 2)),
  chevR: svg(ln('M9.5 5.5 16 12l-6.5 6.5', 2)),
  chevD: svg(ln('M5.5 9.5 12 16l6.5-6.5', 2)),
  info: svg(ln(CIRCLE + 'M12 11v5.5') + ln('M12 7.8v.1', 2.4)),
  help: svg(ln(CIRCLE + 'M9.6 9.4a2.5 2.5 0 0 1 4.9.7c0 1.7-2.5 2.1-2.5 3.7') + ln('M12 16.9v.1', 2.4)),
  car: svg(ln('M5.5 16.5h13M7 16.5l1.5-4.4a1.8 1.8 0 0 1 1.7-1.2h3.6a1.8 1.8 0 0 1 1.7 1.2l1.5 4.4M4.5 16.5v2.2h2.2v-1.2h10.6v1.2h2.2v-2.2a1.2 1.2 0 0 0-1.2-1.2H5.7a1.2 1.2 0 0 0-1.2 1.2zM9.5 8.2h5') + ln('M8 14h.01M16 14h.01', 2.4)),
  pointer: svg(ln('M6.5 3.8v14.6l3.7-3.6 2.6 5.6 2.4-1.1-2.6-5.5h5.1z')),
  check: svg(ln('M5 12.5l4.5 4.5L19 7.5', 2.2)),
  x: svg(ln('M6 6l12 12M18 6 6 18', 2)),
  plus: svg(ln('M12 5v14M5 12h14', 2)),
  lock: svg(ln('M7 10.5V8a5 5 0 0 1 10 0v2.5M6.5 10.5h11a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z')),
  pin: svg(ln('M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z')),
  user: svg(ln('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-3.9 3.7-6 7.5-6s6.7 2.1 7.5 6')),
  clock: svg(ln(CIRCLE + 'M12 7.5V12l3 2')),
  dollar: svg(ln('M12 3v18M16.5 7.2C15.6 6 14 5.4 12.1 5.4c-2.5 0-4.3 1.2-4.3 3.1 0 4.4 8.6 2.4 8.6 6.9 0 2-1.9 3.2-4.5 3.2-2.1 0-3.8-.8-4.7-2.2')),
  tag: svg(ln('M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3-8.7 8.7z') + ln('M8 8h.01', 2.6)),
  note: svg(ln('M6 3.5h8.5l3.5 3.5v13.5H6zM14.5 3.5V7h3.5M8.5 11.5h7M8.5 15h7')),
  menu: svg(ln('M4 7h16M4 12h16M4 17h16')),
  compose: svg(ln('M12.5 4.5h-7a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-7M10 14l.7-3.2 8-8a1.6 1.6 0 0 1 2.3 2.3l-8 8z')),
  signal: svg(
    '<rect x="2" y="15" width="3.4" height="5" rx=".9" fill="currentColor"/><rect x="7" y="12" width="3.4" height="8" rx=".9" fill="currentColor"/><rect x="12" y="8.5" width="3.4" height="11.5" rx=".9" fill="currentColor"/><rect x="17" y="5" width="3.4" height="15" rx=".9" fill="currentColor"/>',
  ),
  batteryIOS: svg(
    '<rect x="1.5" y="7" width="19" height="10" rx="3" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".45"/><rect x="3.2" y="8.7" width="14" height="6.6" rx="1.6" fill="currentColor"/><path d="M22.2 10.6v2.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>',
  ),
  siren: svg(ln('M7 18.5V13a5 5 0 0 1 10 0v5.5M5 18.5h14V21H5zM12 3v2.2M4.6 6.2l1.5 1.5M19.4 6.2l-1.5 1.5M10 13a2 2 0 0 1 2-2')),
  trophy: svg(ln('M8 4.5h8v5a4 4 0 0 1-8 0zM8 6.5H5.5a2.5 2.5 0 0 0 2.6 3.5M16 6.5h2.5a2.5 2.5 0 0 1-2.6 3.5M12 13.5v3.5M8.5 20.5h7M10 17h4v3.5h-4z')),
  bank: svg(ln('M3.5 9.5 12 4.5l8.5 5M5.5 10.5v7M9.8 10.5v7M14.2 10.5v7M18.5 10.5v7M3.5 20h17')),
  warn: svg(ln('M12 4 21.5 20h-19zM12 10v4.5') + ln('M12 17.3v.1', 2.4)),
  checkCircle: svg(ln(CIRCLE + 'M8 12.3l2.7 2.7L16.2 9.5')),
  xCircle: svg(ln(CIRCLE + 'M9 9l6 6M15 9l-6 6')),
  bin: svg(ln('M5 7h14M9.5 7V4.8h5V7M6.5 7l1 13h9l1-13M10 10.5v6M14 10.5v6')),
  home: svg(ln('M4.5 11 12 4.5l7.5 6.5v9h-5v-5.5h-5v5.5h-5z')),
  briefcase: svg(ln('M4 8h16v11H4zM9 8V5.5h6V8M4 13h16')),
  chart: svg(ln('M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6')),
  star: svg(fl('M12 3.5l2.6 5.5 6 .7-4.5 4.1 1.2 5.9L12 16.8l-5.3 2.9 1.2-5.9-4.5-4.1 6-.7z')),
  play: svg(fl('M8 5.5v13l10.5-6.5z')),
  pause: svg(fl('M7 5h3.5v14H7zM13.5 5H17v14h-3.5z')),
  refresh: svg(ln('M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.2h-4.2')),
  gear: svg(ln('M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1')),
  more: svg('<circle cx="5.5" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="18.5" cy="12" r="1.7" fill="currentColor"/>'),
  archive: svg(ln('M4 4.5h16v4H4zM5.5 8.5v10a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-10M12 11v5.5M9.5 14l2.5 2.5 2.5-2.5')),
  inbox: svg(ln('M5 4.5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zM4 14h4.5a3.5 3.5 0 0 0 7 0H20')),
  mailOpen: svg(ln('M4.5 9.5 12 4l7.5 5.5v9a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1zM4.8 10l7.2 5 7.2-5')),
  mailNew: svg(ln('M14.5 6h-10a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h15a1 1 0 0 0 1-1v-6.5M3.8 6.8 12 13l3.6-2.7') + '<circle cx="19" cy="6.5" r="2.7" fill="currentColor"/>'),
  reply: svg(ln('M10 6.5 4.5 12l5.5 5.5M4.5 12H14a5.5 5.5 0 0 1 5.5 5.5v1', 1.8)),
  mail: svg(ln('M4.5 6h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM3.8 6.8 12 13l8.2-6.2')),
  door: svg(ln('M6 20.5V4.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v16M4 20.5h16') + ln('M14.5 12.5v.1', 2.4)),
  idcard: svg(ln('M4.5 6h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM7 10.5a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 0 0-3.6 0zM6 15.5c.4-1.4 1.4-2.2 2.8-2.2s2.4.8 2.8 2.2M14 10h4M14 13h3')),
  bulb: svg(ln('M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z')),
  filter: svg(ln('M4 5h16l-6 7.5V19l-4-2v-4.5z')),
  folder: svg(ln('M3.5 6.5a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z')),
  up: svg(ln('M12 19V5M6 11l6-6 6 6', 2)),
  down: svg(ln('M12 5v14M6 13l6 6 6-6', 2)),
  sparkle: svg(ln('M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6')),
  map: svg(ln('M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5-5.5 2.5zM9 4v13.5M15 6.5V20')),
  broom: svg(ln('M14 3.5 9.5 12M6 12.5h7.5l2 8h-11zM8 16.5l-.5 4M11.5 16.5v4')),
  heart: svg(ln('M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z')),
  bolt: svg(fl('M13.5 2.5 5 13.5h6l-1 8 8.5-11h-6z')),
  flame: svg(fl('M12 2.8c.6 3-1.4 4.6-2.8 6.3C7.7 10.9 6.5 12.7 6.5 15a5.5 5.5 0 0 0 11 0c0-2.2-1-3.7-2.2-5 .1 1.4-.4 2.6-1.5 3.2.4-3.6-.7-7.6-1.8-10.4z')),
  globe: svg(ln(CIRCLE + 'M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5S9.7 5.9 12 3.5z')),
  edit: svg(ln('M4.5 19.5h4l10-10-4-4-10 10zM13 7l4 4')),
  graph: svg(
    ln('M7.6 8.6l8.6-2.2M7 9.8l4 6.6M16.9 8.3l-3.6 8.2') +
      '<circle cx="6" cy="8.4" r="2.6" fill="currentColor"/><circle cx="18" cy="6" r="2.6" fill="currentColor"/><circle cx="12.4" cy="18" r="2.6" fill="currentColor"/>',
  ),
  captions: svg(ln('M4.5 5.5h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM10.6 10.3a2.1 2.1 0 1 0 0 3.4M16.6 10.3a2.1 2.1 0 1 0 0 3.4')),
  newspaper: svg(ln('M5 5.5h11.5v13a1.5 1.5 0 0 0 1.5 1.5H6.5A1.5 1.5 0 0 1 5 18.5zM16.5 9H19v9.5a1.5 1.5 0 0 1-3 0M7.5 8.5h6M7.5 12h6M7.5 15.5h4')),

  // Music player (Encore).
  music: svg(fl('M9 5.6 19.5 3.4v12.2a2.9 2.9 0 1 1-1.8-2.7V7.6L10.8 9v9a2.9 2.9 0 1 1-1.8-2.7z')),
  prev: svg(fl('M6 5h2.2v14H6zM19 5.6v12.8L9.6 12z')),
  next: svg(fl('M15.8 5H18v14h-2.2zM5 5.6v12.8L14.4 12z')),
  repeat: svg(ln('M4.5 11V9.5a3 3 0 0 1 3-3h11M15.5 3.5l3 3-3 3M19.5 13v1.5a3 3 0 0 1-3 3h-11M8.5 20.5l-3-3 3-3')),
  volume: svg(fl('M3.5 9.5h3.6L12 5.2v13.6l-4.9-4.3H3.5z') + ln('M15.2 9.2a4 4 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8')),
  mute: svg(fl('M3.5 9.5h3.6L12 5.2v13.6l-4.9-4.3H3.5z') + ln('M15.5 9.5l5 5M20.5 9.5l-5 5')),
};

export type Glyph = keyof typeof I;

const APP_GLYPH: Record<string, string> = {
  phone: I.bubble,
  properties: I.key,
  people: I.people,
  hirewire: '<b class="ai-hw">hw</b>',
  adpilot: I.megaphone,
  cells: I.grid,
  events: I.eventlog,
  news: I.newspaper,
  mail: I.mail,
  bank: I.bank,
  casebook: '<b class="ai-cb">C</b>',
  relations: I.graph,
  settings: I.gear,
  driver: I.car,
  shredder: I.bin,
  tips: I.bulb,
  police: I.siren,
  street: I.map,
  system: I.logo,
  trophy: I.trophy,
  music: I.music,
};

/** A coloured, rounded app tile. `size` is the CSS pixel size of the tile. */
export function appIcon(id: string, size = 24, day?: number): string {
  if (id === 'calendar') {
    return `<span class="ai ai-calendar" style="--s:${size}px"><i></i><b>${day ?? ''}</b></span>`;
  }
  return `<span class="ai ai-${id}" style="--s:${size}px">${APP_GLYPH[id] ?? ''}</span>`;
}
