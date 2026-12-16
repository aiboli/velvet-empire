import type { Rng } from '../../sim/rng';
import { NEON } from './shops';

/**
 * Lettering and pictures for the one-off buildings (curios.ts): neon, marquees, painted boards,
 * rooftop billboards, stained glass and fly posters. They're painted into the bottom of the shared
 * sign atlas, so these buildings draw in the same batch as every other sign. All names are made up.
 */

type Neon = (g: CanvasRenderingContext2D, text: string, cx: number, cy: number, maxW: number, size: number, color: number, font?: string) => void;

/** Each cell: x, y, width, height in pixels. */
const CELLS = {
  diner: [0, 0, 512, 128],
  radio: [512, 0, 512, 128],
  marqueeA: [0, 128, 512, 128],
  marqueeB: [512, 128, 512, 128],
  mission: [0, 256, 512, 96],
  engine: [512, 256, 512, 96],
  smoke: [0, 352, 512, 96],
  nets: [512, 352, 512, 96],
  bank: [0, 448, 768, 64],
  welcome: [768, 448, 256, 64],
  builders: [0, 512, 512, 96],
  ladder: [512, 512, 512, 96],
  adCoffee: [0, 608, 512, 256],
  adWatch: [512, 608, 512, 256],
  adHats: [0, 864, 512, 256],
  fuel: [512, 864, 256, 256],
  glass: [768, 864, 128, 256],
  rose: [896, 864, 128, 128],
  condemned: [896, 992, 128, 128],
  posterA: [0, 1120, 128, 192],
  posterB: [128, 1120, 128, 192],
  posterC: [256, 1120, 128, 192],
  posterD: [384, 1120, 128, 192],
  pelican: [512, 1120, 128, 384],
  onair: [640, 1120, 256, 64],
  gas: [640, 1184, 256, 64],
  port: [0, 1312, 512, 96],
  sorrel: [0, 1408, 512, 96],
  berth: [640, 1248, 384, 96],
  trespass: [640, 1344, 192, 128],
  flammable: [832, 1344, 192, 128],
  ship: [640, 1472, 384, 32],
} as const;

export type CurioSign = keyof typeof CELLS;
export const curioCell = (key: CurioSign) => CELLS[key];
export const CURIO_SIGNS_H = 1504;

const SANS = '"Oswald", "Bebas Neue", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

export function paintCurioSigns(g: CanvasRenderingContext2D, top: number, rng: Rng, neon: Neon) {
  /** Draws one cell in its own coordinates, clipped to it. */
  const cell = (key: CurioSign, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = CELLS[key];
    g.save();
    g.translate(x, top + y);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    draw(w, h);
    g.restore();
  };
  const fill = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const disc = (color: string, x: number, y: number, r: number) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  const text = (s: string, x: number, y: number, maxW: number, size: number, color: string, font = SANS, style = '700') => {
    g.fillStyle = color;
    g.font = `${style} ${size}px ${font}`;
    g.fillText(s, x, y, maxW);
  };
  const frame = (color: string, w: number, h: number, inset = 6, line = 3) => {
    g.strokeStyle = color;
    g.lineWidth = line;
    g.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  };
  /** Rain streaks, flaked paint and a darker foot, as on the other painted boards. */
  const weather = (w: number, h: number, k = 1) => {
    const grime = g.createLinearGradient(0, 0, 0, h);
    grime.addColorStop(0, 'rgba(0,0,0,0)');
    grime.addColorStop(1, `rgba(0,0,0,${0.32 * k})`);
    g.fillStyle = grime;
    g.fillRect(0, 0, w, h);
    g.fillStyle = `rgba(50,36,24,${0.22 * k})`;
    for (let i = 0; i < w / 44; i++) g.fillRect(rng.range(0, w), rng.range(0, h * 0.5), rng.range(1, 3), rng.range(h * 0.2, h * 0.6));
    g.fillStyle = `rgba(36,32,28,${0.4 * k})`;
    for (let i = 0; i < (w * h) / 420; i++) g.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 4), rng.range(1, 3));
  };

  cell('diner', (w, h) => {
    neon(g, 'DOT’S', w * 0.27, h / 2 + 2, 210, 96, NEON.red, SERIF);
    neon(g, 'DINER', w * 0.74, h / 2 + 2, 220, 78, NEON.teal);
  });
  cell('radio', (w, h) => neon(g, 'RADIO RUSTPORT', w / 2, h / 2 + 3, w - 34, 92, NEON.orange));
  cell('onair', (w, h) => neon(g, 'ON AIR', w / 2, h / 2 + 2, w - 30, 46, NEON.red));
  cell('gas', (w, h) => neon(g, 'GASOLINE', w / 2, h / 2 + 2, w - 24, 46, NEON.green));
  cell('welcome', (w, h) => neon(g, 'ALL WELCOME', w / 2, h / 2 + 2, w - 24, 42, NEON.cyan));

  // Cinema readerboards: black letters slotted on milky glass.
  const marquee = (key: CurioSign, film: string, line: string) => cell(key, (w, h) => {
    // Dim enough that the letters still read when it's lit from behind.
    fill('#b09a68', 0, 0, w, h);
    g.fillStyle = 'rgba(60,44,24,0.4)';
    for (const y of [10, 68, 78, 116]) g.fillRect(8, y, w - 16, 2);
    text(film, w / 2, 41, w - 44, 54, '#0e0a08');
    text(line, w / 2, 98, w - 60, 32, '#5e130e');
    frame('#5a3a22', w, h, 3, 6);
  });
  marquee('marqueeA', 'FOG OVER PIER NINE', 'TWO SHOWS NIGHTLY · NEWSREEL');
  marquee('marqueeB', 'THE LADY FROM ROOM SIX', 'LATE SHOW 11.30 · CARTOON');
  cell('pelican', (w, h) => {
    fill('#181419', 0, 0, w, h);
    frame('#c99a4c', w, h, 5, 3);
    [...'PELICAN'].forEach((ch, i) => neon(g, ch, w / 2, 34 + i * 53, 80, 54, i % 2 ? NEON.orange : NEON.red));
  });

  // Painted and carved boards.
  const board = (key: CurioSign, s: string, bg: string, fg: string, font = SANS) => cell(key, (w, h) => {
    fill(bg, 0, 0, w, h);
    frame(fg, w, h);
    text(s, w / 2, h / 2 + 3, w - 48, h * 0.62, fg, font);
    weather(w, h);
  });
  board('mission', 'SEAMEN’S MISSION', '#1c3440', '#ecd9a6', SERIF);
  board('engine', 'ENGINE CO. 7', '#5c1714', '#efc667');
  board('ladder', 'LADDER CO. 12', '#5c1714', '#efc667');
  board('smoke', 'OLSEN’S SMOKED FISH', '#e0d2b0', '#27424c');
  board('nets', 'NET LOFT · ROPE & TWINE', '#2d4238', '#e6d6ac');
  board('builders', 'HOLT & SONS · BUILDERS', '#c89a34', '#231d18');
  cell('bank', (w, h) => {
    // Bronze letters fixed to the stone, with nothing behind them.
    text('RUSTPORT SAVINGS & TRUST', w / 2, h / 2 + 2, w - 16, 48, '#3a2e22', SERIF);
  });
  cell('condemned', (w, h) => {
    fill('#e2d6b8', 0, 0, w, h);
    frame('#8e231c', w, h, 5, 5);
    text('CONDEMNED', w / 2, 36, w - 22, 30, '#8e231c');
    for (let i = 0; i < 5; i++) fill('#5b5044', 18, 58 + i * 11, w - 36 - (i % 2) * 22, 3);
    weather(w, h, 0.6);
  });

  // Rooftop billboards: one bold picture and a few words each.
  cell('adCoffee', (w, h) => {
    fill('#7c2a20', 0, 0, w, h);
    disc('#e3b45c', 128, 128, 98);
    g.fillStyle = '#f5ead0';
    g.beginPath();
    g.moveTo(72, 108);
    g.lineTo(184, 108);
    g.quadraticCurveTo(180, 182, 128, 184);
    g.quadraticCurveTo(76, 182, 72, 108);
    g.fill();
    g.strokeStyle = '#f5ead0';
    g.lineWidth = 12;
    g.beginPath();
    g.arc(188, 136, 20, -Math.PI / 2, Math.PI / 2);
    g.stroke();
    fill('#3a1d14', 80, 106, 96, 9);
    fill('#f5ead0', 62, 190, 132, 9);
    g.lineWidth = 6;
    for (const x of [104, 128, 152]) {
      g.beginPath();
      g.moveTo(x, 94);
      g.bezierCurveTo(x - 14, 78, x + 14, 66, x, 46);
      g.stroke();
    }
    text('BLUE ANCHOR', 366, 78, 264, 58, '#f5ead0');
    text('COFFEE', 366, 142, 250, 70, '#efc667');
    text('good all night', 366, 204, 240, 36, '#f5ead0', SERIF, 'italic 400');
    frame('#f5ead0', w, h, 8, 3);
    weather(w, h, 0.55);
  });
  cell('adWatch', (w, h) => {
    fill('#1f3a44', 0, 0, w, h);
    disc('#c99a4c', 384, 128, 104);
    disc('#f2e7cc', 384, 128, 90);
    g.strokeStyle = '#2a211b';
    g.lineCap = 'round';
    const hand = (a: number, r0: number, r1: number, line: number) => {
      g.lineWidth = line;
      g.beginPath();
      g.moveTo(384 + Math.sin(a) * r0, 128 - Math.cos(a) * r0);
      g.lineTo(384 + Math.sin(a) * r1, 128 - Math.cos(a) * r1);
      g.stroke();
    };
    for (let i = 0; i < 12; i++) hand((i * Math.PI) / 6, 70, i % 3 ? 79 : 83, i % 3 ? 4 : 8);
    hand(5.15, 0, 44, 10);
    hand(1.05, 0, 68, 7);
    text('ST. CLAIR', 148, 72, 242, 58, '#f2e7cc', SERIF);
    text('WATCHES', 148, 130, 236, 48, '#efc667');
    text('is it that late?', 148, 192, 236, 36, '#f2e7cc', SERIF, 'italic 400');
    frame('#efc667', w, h, 8, 3);
    weather(w, h, 0.55);
  });
  cell('adHats', (w, h) => {
    fill('#d8b65e', 0, 0, w, h);
    g.fillStyle = '#2b2224';
    g.beginPath();
    g.ellipse(146, 164, 116, 24, -0.06, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(76, 158);
    g.bezierCurveTo(80, 80, 104, 52, 142, 74);
    g.bezierCurveTo(176, 46, 212, 76, 216, 152);
    g.closePath();
    g.fill();
    g.fillStyle = '#7c2a20';
    g.beginPath();
    g.moveTo(78, 138);
    g.quadraticCurveTo(146, 154, 214, 132);
    g.lineTo(216, 154);
    g.quadraticCurveTo(146, 174, 76, 160);
    g.fill();
    text('DOVER', 382, 80, 226, 76, '#2b2224');
    text('HATS', 382, 148, 200, 64, '#7c2a20');
    text('keep it under yours', 382, 208, 236, 30, '#2b2224', SERIF, 'italic 400');
    frame('#2b2224', w, h, 8, 3);
    weather(w, h, 0.55);
  });

  // A filling station's round enamel sign: a compass rose.
  cell('fuel', (w) => {
    const c = w / 2;
    disc('#f2e7cc', c, c, 124);
    disc('#1d4a44', c, c, 114);
    // Lit from behind, like the marquees, so no brighter than they are.
    disc('#b8a272', c, c, 76);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, r = i % 2 ? 42 : 70;
      for (const side of [-1, 1]) {
        g.fillStyle = side > 0 ? '#7d1a12' : '#120d0d';
        g.beginPath();
        g.moveTo(c, c);
        g.lineTo(c + Math.sin(a) * r, c - Math.cos(a) * r);
        g.lineTo(c + Math.sin(a + side * 0.39) * 18, c - Math.cos(a + side * 0.39) * 18);
        g.fill();
      }
    }
    text('COMPASS', c, 36, 104, 27, '#f2e7cc');
    text('MOTOR OIL', c, 220, 104, 23, '#f2e7cc');
  });

  // Leaded glass: coloured quarries, dark cames.
  const quarries = ['#c9913a', '#2f6a7a', '#8c2f2a', '#d8c27c', '#3f6b45', '#31466e'];
  cell('glass', (w, h) => {
    fill('#17140f', 0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) fill(rng.pick(quarries), x * 32 + 2, y * 32 + 2, 28, 28);
    fill('#f0dca0', 58, 40, 12, 150);
    fill('#f0dca0', 34, 82, 60, 12);
    frame('#17140f', w, h, 3, 6);
  });
  cell('rose', (w) => {
    const c = w / 2;
    disc('#17140f', c, c, 63);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      disc(quarries[i % quarries.length], c + Math.cos(a) * 43, c + Math.sin(a) * 43, 10);
      if (i % 2) disc(quarries[(i + 3) % quarries.length], c + Math.cos(a) * 22, c + Math.sin(a) * 22, 7);
    }
    disc('#f0dca0', c, c, 11);
  });

  // Bills pasted up on hoardings and in the picture house's cases.
  const poster = (key: CurioSign, bg: string, ink: string, lines: [string, number, number][], mark: (w: number) => void) => cell(key, (w, h) => {
    fill(bg, 0, 0, w, h);
    mark(w);
    for (const [s, y, size] of lines) text(s, w / 2, y, w - 16, size, ink);
    frame(ink, w, h, 4, 2);
    weather(w, h, 0.5);
  });
  poster('posterA', '#e0cd9a', '#7c231d', [['BOXING', 30, 38], ['FRIDAY NIGHT', 148, 24], ['DOCKERS’ HALL', 174, 20]], () => {
    disc('#7c231d', 46, 88, 24);
    disc('#2b2224', 84, 88, 24);
    fill('#7c231d', 24, 106, 30, 16);
    fill('#2b2224', 76, 106, 30, 16);
  });
  poster('posterB', '#24414a', '#f0dca0', [['HARBOUR', 30, 34], ['DANCE', 152, 42], ['SATURDAYS', 178, 18]], (w) => {
    disc('#c99a4c', w / 2, 90, 34);
    fill('#24414a', 48, 70, 8, 40);
    fill('#24414a', 72, 62, 8, 40);
    fill('#24414a', 48, 62, 32, 9);
    disc('#24414a', 46, 108, 9);
    disc('#24414a', 70, 102, 9);
  });
  poster('posterC', '#c05a2c', '#f6e8c4', [['CIRCUS', 34, 42], ['ONE WEEK', 152, 28], ['EAST END LOTS', 176, 17]], () => {
    for (let i = 0; i < 6; i++) {
      g.fillStyle = i % 2 ? '#f6e8c4' : '#7c231d';
      g.beginPath();
      g.moveTo(64, 58);
      g.lineTo(16 + i * 16, 128);
      g.lineTo(32 + i * 16, 128);
      g.fill();
    }
  });
  poster('posterD', '#d9d2bd', '#233a5c', [['KELLER', 34, 42], ['FOR ALDERMAN', 152, 22], ['HE KNOWS YOU', 176, 18]], (w) => {
    disc('#233a5c', w / 2, 84, 20);
    fill('#233a5c', 36, 108, 56, 24);
    fill('#233a5c', 36, 66, 56, 6);
    fill('#233a5c', 48, 50, 32, 18);
  });

  // The port (dockyard.ts): enamel gate signs, stencilled notices, a ship's name on her stern.
  board('port', 'PORT OF RUSTPORT', '#1d3a3c', '#ecd9a8');
  board('sorrel', 'SORREL & SONS · STEVEDORES', '#2a2018', '#d8a850', SERIF);
  board('berth', 'BERTH 3 · GENERAL CARGO', '#4a241c', '#e8d6b0');
  const notice = (key: CurioSign, head: string, bg: string, lines: [string, number, number][]) => cell(key, (w, h) => {
    fill('#e4dcc4', 0, 0, w, h);
    fill(bg, 6, 6, w - 12, 42);
    text(head, w / 2, 29, w - 32, 34, '#f2ead2');
    for (const [s, y, size] of lines) text(s, w / 2, y, w - 24, size, '#1c1a1a');
    weather(w, h);
  });
  notice('trespass', 'PRIVATE', '#1f2a38', [['NO TRESPASSING', 72, 30], ['DOGS ON PATROL', 104, 24]]);
  notice('flammable', 'DANGER', '#9c2c20', [['FLAMMABLE', 72, 34], ['NO SMOKING', 104, 26]]);
  cell('ship', (w, h) => text('CORMORANT · RUSTPORT', w / 2, h / 2 + 2, w - 12, 28, '#d8d0bc', SERIF));
}
