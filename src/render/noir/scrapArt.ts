import * as THREE from 'three';
import { Rng } from '../../sim/rng';
import { HAND, Pen, SANS, SERIF } from './billArt';

/**
 * The atlas for everything flat that isn't a sign or a bill: cast-iron covers and grates, litter,
 * washing, flags, banners, hanging shop signs and the print on cardboard boxes. Each is drawn on
 * nothing, so its outline is cut out of the quad (`alphaTest`). Put on thin geometry by
 * noir/scraps.ts. All names are made up.
 */

type Art = (p: Pen) => void;
type Entry = readonly [w: number, h: number, art: Art];

const INK = '#1d1a1b', CHALK = '#ddd5c0', RED = '#8e3026', NAVY = '#23384f', TEAL = '#2a5a55', OCHRE = '#c2913f', SOOT = '#33363a';
const IRON = '#3c4144', IRON_HI = '#6b7276', IRON_LO = '#1b1e20';

// ------------------------------------------------------------------------------- cast iron

/** Lettering bent round a circle, reading clockwise from the top (or along the bottom). */
function ringText(p: Pen, s: string, r: number, size: number, c: string, under = false) {
  const { g } = p, n = s.length, step = (size * 0.6) / r;
  for (let i = 0; i < n; i++) {
    g.save();
    g.translate(p.w / 2, p.h / 2);
    g.rotate((i - (n - 1) / 2) * step * (under ? -1 : 1));
    p.say(s[i], under ? r : -r, size, c, SANS, '700', 0, size);
    g.restore();
  }
}

/** A round cover: a rim, the owner's name, and a tread of its own. */
const cover = (top: string, bottom: string, tread: (p: Pen, r: number) => void): Entry => [160, 160, p => {
  const c = p.w / 2;
  p.disc(IRON_LO, c, c, 79);
  p.disc(IRON, c, c, 73);
  p.ring(IRON_HI, c, c, 71, 2.5);
  tread(p, 45);
  p.ring(IRON_LO, c, c, 49, 2.5);
  ringText(p, top, 60, 15, '#8d9497');
  ringText(p, bottom, 60, 15, '#8d9497', true);
  // Two holes to lift it by.
  for (const s of [-1, 1]) p.disc('#08090a', c + s * 27, c, 4.5);
}];

/** A grating of `n` bars inside a frame, the dark showing between them. */
const grate = (w: number, h: number, n: number, cross: number): Entry => [w, h, p => {
  p.rect('#0a0b0d', 0, 0, w, h);
  for (let i = 0; i < n; i++) p.rect(i % 4 ? '#4b5154' : '#5c6366', 6 + ((w - 12) / n) * (i + 0.2), 5, ((w - 12) / n) * 0.48, h - 10);
  for (let i = 1; i <= cross; i++) p.rect('#3a3f42', 5, (h / (cross + 1)) * i - 2.5, w - 10, 5);
  p.g.strokeStyle = '#555c5f';
  p.g.lineWidth = 8;
  p.g.strokeRect(4, 4, w - 8, h - 8);
}];

// ------------------------------------------------------------------------------- paper and rubbish

/** A sheet that has been blown about: a crooked outline and creases. */
const sheet = (w: number, h: number, paper: string, art: Art, wild = 5): Entry => [w, h, p => {
  const j = () => p.rng.range(1, wild), m = w * p.rng.range(0.35, 0.65);
  p.g.save();
  p.g.beginPath();
  for (const [x, y] of [[j(), j()], [m, 1 + j() * 0.4], [w - j(), j()], [w - j() * 0.5, h * 0.55], [w - j(), h - j()], [m, h - j()], [j(), h - j()]] as const) p.g.lineTo(x, y);
  p.g.clip();
  p.rect(paper, 0, 0, w, h);
  art(p);
  for (let i = 0; i < 3; i++) p.stroke(i % 2 ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.35)', 1.6, [[p.rng.range(0, w), 0], [p.rng.range(0, w), h]]);
  p.rect('rgba(70,58,40,0.2)', 0, h * p.rng.range(0.5, 0.7), w, h);
  p.g.restore();
}];
const columns = (p: Pen, x0: number, x1: number, y0: number, y1: number, n: number) => {
  const cw = (x1 - x0) / n;
  for (let k = 0; k < n; k++) for (let y = y0; y < y1; y += 5) p.rect('rgba(40,36,32,0.55)', x0 + k * cw + 2, y, (cw - 5) * p.rng.range(0.6, 1), 2);
};
const bottle = (c: string, label: string): Entry => [72, 24, p => {
  p.g.beginPath();
  p.g.roundRect(2, 2, 44, 20, 5);
  p.g.fillStyle = c;
  p.g.fill();
  p.shape(c, [[44, 4], [54, 9], [54, 15], [44, 20]]);
  p.rect(c, 52, 9, 16, 6);
  p.rect(label, 14, 3, 18, 18);
  p.rect('rgba(255,255,255,0.4)', 5, 5, 38, 2.5);
}];

// ------------------------------------------------------------------------------- washing

/** A garment on the line: pegs along the top of the cell, the cloth hanging from them. */
const cloth = (w: number, h: number, art: Art): Entry => [w, h, p => {
  art(p);
  // Folds, only where there is cloth.
  p.g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 4; i++) {
    const x = (w * (i + p.rng.range(0.2, 0.8))) / 4;
    p.stroke('rgba(20,22,30,0.16)', 5, [[x, 0], [x + p.rng.range(-6, 6), h]]);
    p.stroke('rgba(255,255,255,0.14)', 2, [[x + 5, 0], [x + 8, h]]);
  }
  p.rect('rgba(40,36,30,0.12)', 0, h * 0.72, w, h);
  p.g.globalCompositeOperation = 'source-over';
  for (const k of [0.2, 0.8]) p.rect('#b89660', w * k - 3, 0, 6, 11);
}];
const shirt = (c: string, trim: string, stripes?: string): Entry => cloth(96, 112, p => {
  p.shape(c, [[22, 5], [36, 4], [48, 12], [60, 4], [74, 5], [95, 58], [80, 65], [72, 42], [72, 106], [24, 106], [24, 42], [16, 65], [1, 58]]);
  if (stripes) {
    p.g.globalCompositeOperation = 'source-atop';
    for (let y = 16; y < 110; y += 15) p.rect(stripes, 0, y, 96, 6);
    p.g.globalCompositeOperation = 'source-over';
  } else {
    p.stroke(trim, 2, [[48, 12], [48, 106]]);
    for (let y = 24; y < 100; y += 18) p.disc(trim, 48, y, 2.4);
  }
  p.stroke(trim, 4, [[36, 5], [48, 14], [60, 5]]);
});

// ------------------------------------------------------------------------------- cloth with something to say

/** Stains, a fade and a frayed hem: painted over any banner. */
function worn(p: Pen, dirt = 1) {
  const { g, rng, w, h } = p;
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 5 * dirt; i++) p.rect(`rgba(52,44,34,${rng.range(0.05, 0.14)})`, rng.range(0, w), 0, rng.range(4, 26), h * rng.range(0.4, 1));
  const shade = g.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(255,250,235,0.1)');
  shade.addColorStop(1, 'rgba(24,20,18,0.34)');
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 4 * dirt; i++) {
    const x = rng.range(0, w), d = rng.range(3, 9);
    p.shape('#000', [[x - d * 0.7, h + 1], [x, h - d], [x + d * 0.8, h + 1]]);
  }
  g.globalCompositeOperation = 'source-over';
}
const banner = (bg: string, art: Art, dirt = 1): Entry => [512, 88, p => {
  p.rect(bg, 0, 0, p.w, p.h);
  art(p);
  worn(p, dirt);
  for (const x of [9, p.w - 9]) for (const y of [10, p.h - 12]) p.disc('#8c8674', x, y, 4);
}];
/** (Two fit side by side in the atlas.) */
const across = (bg: string, art: Art): Entry => [510, 112, p => {
  p.rect(bg, 0, 0, p.w, p.h);
  art(p);
  worn(p);
  // Half-moon cuts to let the wind through.
  p.g.globalCompositeOperation = 'destination-out';
  for (const x of [34, 478]) p.disc('#000', x, 86, 9, 6);
  p.g.globalCompositeOperation = 'source-over';
}];
/** Somebody's bed linen, and what was left of the house paint. */
const linen = (bg: string, art: Art): Entry => [256, 176, p => {
  p.rect(bg, 0, 0, p.w, p.h);
  for (const x of [64, 128, 192]) p.rect('rgba(90,86,80,0.16)', x, 0, 2, p.h);
  p.rect('rgba(90,86,80,0.16)', 0, 88, p.w, 2);
  art(p);
  worn(p, 0.6);
}];
const brush = (p: Pen, s: string, y: number, size: number, c: string, turn = 0) => {
  p.g.save();
  p.g.translate(p.w / 2, y);
  p.g.rotate(turn);
  p.say(s, 0, size, c, HAND, '700', 0, p.w - 24);
  p.g.restore();
};
const flag = (art: Art): Entry => [192, 128, p => {
  art(p);
  worn(p, 0.7);
}];
function anchor(p: Pen, x: number, y: number, k: number, c: string) {
  p.ring(c, x, y - 26 * k, 7 * k, 5 * k);
  p.stroke(c, 6 * k, [[x, y - 19 * k], [x, y + 28 * k]]);
  p.stroke(c, 6 * k, [[x - 14 * k, y - 11 * k], [x + 14 * k, y - 11 * k]]);
  p.ring(c, x, y + 4 * k, 24 * k, 6 * k, 0.25, Math.PI - 0.25);
  for (const s of [-1, 1]) p.shape(c, [[x + s * 30 * k, y + 2 * k], [x + s * 15 * k, y + 10 * k], [x + s * 27 * k, y + 17 * k]]);
}

// ------------------------------------------------------------------------------- signs that hang

/** An enamel plate, the rust creeping in from its edge and down from the bolts. */
const plate = (w: number, h: number, bg: string, edge: string, art: Art): Entry => [w, h, p => {
  for (const [c, m, r] of [[edge, 1, 9], [bg, 6, 6]] as const) {
    p.g.fillStyle = c;
    p.g.beginPath();
    p.g.roundRect(m, m, w - 2 * m, h - 2 * m, r);
    p.g.fill();
  }
  art(p);
  p.g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 9; i++) p.disc('rgba(104,52,26,0.5)', p.rng.chance(0.5) ? p.rng.range(0, 10) : w - p.rng.range(0, 10), p.rng.range(0, h), p.rng.range(2, 6));
  for (const x of [w * 0.2, w * 0.8]) p.rect('rgba(104,52,26,0.32)', x - 1.5, 8, 3, h * p.rng.range(0.25, 0.6));
  p.g.globalCompositeOperation = 'source-over';
}];
const alley = (name: string, under: string): Entry => plate(256, 88, NAVY, CHALK, p => {
  p.say(name, under ? 36 : 45, 38, CHALK, SANS, '700', 128, 212);
  if (under) p.say(under, 67, 18, '#b9b39f', SERIF, 'italic');
});
const trade = (art: Art): Entry => [128, 128, art];
const carton = (s: string, c: string, mark?: Art): Entry => [80, 56, p => {
  p.say(s, mark ? 42 : 28, 21, c);
  mark?.(p);
}];

const CELLS = {
  // Streets: covers, grates, the mouth of a drain in the kerb.
  sewer: cover('RUSTPORT', 'SEWERS', (p, r) => {
    for (let a = -r; a <= r; a += 13) for (let b = -r; b <= r; b += 13) if (Math.hypot(a, b) < r - 4) p.rect(IRON_HI, 80 + a - 3.5, 80 + b - 3.5, 7, 7);
  }),
  power: cover('POWER & LIGHT', 'DANGER', (p, r) => {
    for (let k = 10; k < r; k += 11) p.ring(IRON_HI, 80, 80, k, 4);
    p.shape('#9ba2a4', [[86, 54], [64, 84], [78, 84], [72, 108], [97, 74], [82, 74]]);
  }),
  water: cover('CITY WATER', '1926', (p, r) => {
    p.g.save();
    p.g.beginPath();
    p.g.arc(80, 80, r - 2, 0, Math.PI * 2);
    p.g.clip();
    for (let y = 36; y < 130; y += 12) p.stroke(IRON_HI, 4, Array.from({ length: 12 }, (_, i) => [30 + i * 10, y + (i % 2) * 7] as const));
    p.g.restore();
  }),
  vent: grate(256, 96, 22, 2),
  gully: grate(80, 80, 8, 1),
  mouth: [160, 36, p => {
    p.rect('#565c5e', 0, 0, 160, 36);
    p.rect('#060708', 8, 11, 144, 25);
    for (const x of [56, 104]) p.rect('#474d4f', x - 3, 11, 6, 25);
    p.say('NO DUMPING. WE MEAN IT', 5.5, 10, '#a9a692', SANS, '700', 80, 150);
  }],

  // What's lying about.
  news: sheet(112, 80, '#c9c1ab', p => {
    p.say('THE NIGHTLY HERALD', 11, 13, INK, SERIF, '700', 56, 100);
    p.rect('#5d5a55', 60, 22, 44, 28);
    columns(p, 4, 56, 22, 78, 2);
    columns(p, 58, 108, 54, 78, 2);
    p.stroke('rgba(0,0,0,0.35)', 2, [[56, 0], [57, 80]]);
  }),
  page: sheet(72, 92, '#bfb69e', p => {
    p.say('FOG', 18, 30, INK, SERIF);
    p.rect('#4f4d4a', 8, 34, 56, 24);
    columns(p, 5, 69, 62, 90, 3);
  }, 8),
  flyer: sheet(56, 72, '#b98f52', p => {
    p.say('TONIGHT', 16, 18, INK);
    p.disc(RED, 28, 39, 13);
    p.rect(INK, 10, 58, 36, 4);
  }),
  ball: [52, 48, p => {
    p.shape('#cfc8b4', [[6, 16], [18, 3], [35, 5], [48, 17], [46, 34], [32, 45], [14, 42], [3, 30]]);
    p.shape('#a79f8a', [[6, 16], [22, 22], [14, 42], [3, 30]]);
    p.shape('#e4ddca', [[18, 3], [35, 5], [30, 20], [22, 22]]);
    p.shape('#8f8875', [[30, 20], [46, 34], [32, 45], [26, 32]]);
  }],
  beer: bottle('#4b3016', '#c9b98d'),
  gin: bottle('#39594a', '#d7d2c0'),
  can: [44, 28, p => {
    p.shape('#8c9291', [[3, 6], [30, 3], [41, 9], [38, 24], [12, 26], [2, 19]]);
    p.shape(RED, [[11, 5], [28, 4], [30, 24], [13, 25]]);
    p.stroke('rgba(255,255,255,0.5)', 2, [[5, 9], [36, 7]]);
  }],
  smokes: [112, 56, p => {
    // An empty packet and what was in it.
    p.shape('#d3c9b2', [[8, 14], [38, 8], [44, 40], [14, 46]]);
    p.shape(RED, [[9, 20], [39, 14], [41, 25], [11, 31]]);
    for (let i = 0; i < 9; i++) {
      const x = p.rng.range(54, 96), y = p.rng.range(10, 46), a = p.rng.range(0, 3), dx = Math.cos(a) * 6, dy = Math.sin(a) * 6;
      p.stroke('#d8d2c2', 4, [[x, y], [x + dx, y + dy]]);
      p.stroke('#a8703a', 4, [[x + dx, y + dy], [x + dx * 1.6, y + dy * 1.6]]);
    }
  }],
  bones: [72, 32, p => {
    p.stroke('#d2ccba', 3, [[12, 16], [58, 16]]);
    for (let x = 20; x < 54; x += 7) p.stroke('#d2ccba', 2.4, [[x - 3, 16 - (56 - x) * 0.24 - 3], [x, 16], [x - 3, 16 + (56 - x) * 0.24 + 3]]);
    p.shape('#d2ccba', [[54, 6], [70, 16], [54, 26], [50, 16]]);
    p.disc(INK, 59, 13, 2);
    p.shape('#d2ccba', [[12, 16], [2, 5], [5, 16], [2, 27]]);
  }],
  leaves: [96, 72, p => {
    for (let i = 0; i < 15; i++) {
      const x = p.rng.range(10, 86), y = p.rng.range(10, 62), a = p.rng.range(0, 6.3), k = p.rng.range(5, 9), ux = Math.cos(a) * k, uy = Math.sin(a) * k;
      p.shape(p.rng.pick(['#6b4a24', '#80562a', '#57462a', '#8a6b33']), [[x - ux, y - uy], [x - uy * 0.6, y + ux * 0.6], [x + ux, y + uy], [x + uy * 0.6, y - ux * 0.6]]);
    }
  }],
  glass: [72, 56, p => {
    for (let i = 0; i < 12; i++) {
      const x = p.rng.range(9, 63), y = p.rng.range(9, 47), k = p.rng.range(3, 8);
      p.shape(i % 3 ? '#57796a' : '#9db5a8', [[x, y - k], [x + k * p.rng.range(0.4, 1), y + k * 0.5], [x - k * p.rng.range(0.3, 0.9), y + k * 0.4]]);
    }
  }],
  flatbox: [128, 96, p => {
    p.shape('#7c5f3f', [[26, 4], [98, 8], [98, 28], [125, 30], [122, 70], [99, 70], [97, 92], [28, 88], [26, 68], [3, 66], [5, 26], [27, 26]]);
    p.stroke('#5b442c', 2.5, [[27, 27], [98, 29], [98, 70], [26, 68], [27, 27]]);
    p.say('THIS WAY UP', 48, 15, '#4a3623', SANS, '700', 62, 64);
    p.g.globalCompositeOperation = 'source-atop';
    p.rect('rgba(40,30,20,0.28)', 0, 60, 128, 36);
    p.g.globalCompositeOperation = 'source-over';
  }],
  white: [16, 16, p => p.rect('#ffffff', 0, 0, 16, 16)],

  // Washing day.
  shirt: shirt('#d8d6cc', '#9a978c'),
  work: shirt('#49627a', '#2c3b4a'),
  jersey: shirt('#d9d3c2', '#2f4258', '#2f4258'),
  vest: cloth(72, 88, p => p.shape('#d2cdbd', [[14, 3], [23, 3], [28, 26], [44, 26], [49, 3], [58, 3], [62, 34], [62, 84], [10, 84], [10, 34]])),
  johns: cloth(88, 144, p => {
    p.shape('#a4473a', [[22, 4], [66, 4], [86, 54], [74, 60], [66, 38], [68, 138], [50, 138], [44, 84], [38, 138], [20, 138], [22, 38], [14, 60], [2, 54]]);
    for (let y = 16; y < 76; y += 13) p.disc('#e6dfcb', 44, y, 2.6);
  }),
  trousers: cloth(64, 120, p => {
    p.shape('#4b443c', [[10, 4], [54, 4], [60, 115], [38, 115], [32, 36], [26, 115], [4, 115]]);
    p.rect('#2d2925', 10, 4, 44, 7);
  }),
  dress: cloth(96, 128, p => {
    p.shape('#7f3d4c', [[32, 4], [40, 4], [48, 18], [56, 4], [64, 4], [72, 24], [63, 50], [88, 122], [8, 122], [33, 50], [24, 24]]);
    p.rect('#d9c7a2', 33, 46, 30, 6);
    for (let i = 0; i < 16; i++) p.disc('#d9c7a2', p.rng.range(28, 68), p.rng.range(64, 116), 2.4);
  }),
  bedsheet: cloth(176, 128, p => p.rect('#c9c9c2', 2, 4, 172, 120)),
  stripes: cloth(112, 96, p => {
    p.rect('#d4ccb8', 2, 4, 108, 88);
    for (let x = 10; x < 108; x += 20) p.rect('#5c7f86', x, 4, 8, 88);
  }),
  towel: cloth(56, 88, p => {
    p.rect('#b9a071', 2, 4, 52, 80);
    for (const y of [60, 68]) p.rect(RED, 2, y, 52, 4);
  }),
  socks: cloth(72, 56, p => {
    for (const [x, c] of [[8, '#5a5f52'], [40, '#7c4a36']] as const) {
      p.shape(c, [[x, 3], [x + 13, 3], [x + 13, 34], [x + 26, 41], [x + 25, 51], [x + 4, 51], [x, 42]]);
      p.rect('#cbbf9f', x, 4, 13, 6);
    }
  }),
  rug: [112, 144, p => {
    p.rect('#6a2d2a', 0, 4, 112, 136);
    for (const [k, c] of [[8, OCHRE], [14, '#2c3d45'], [22, '#8a3b30']] as const) p.rect(c, k, 4 + k, 112 - 2 * k, 136 - 2 * k);
    for (const y of [44, 72, 100]) p.shape(OCHRE, [[56, y - 18], [80, y], [56, y + 18], [32, y]]);
    for (let x = 3; x < 112; x += 7) for (const y of [0, 138]) p.rect('#cdbf9d', x, y, 3, 6);
  }],

  // Flags: the city's, the union's, the saint's, the ferry's, and two nobody can read any more.
  city: flag(p => {
    p.rect(TEAL, 0, 0, 192, 128);
    p.rect('#b9793a', 0, 88, 192, 18);
    p.rect(CHALK, 0, 84, 192, 4);
    anchor(p, 96, 44, 0.95, CHALK);
  }),
  union: flag(p => {
    p.rect(RED, 0, 0, 192, 128);
    p.say('DOCKERS’ UNION', 26, 24, CHALK);
    p.disc(CHALK, 96, 80, 34);
    p.say('9', 83, 56, RED);
  }),
  saint: flag(p => {
    p.rect('#b28b3c', 0, 0, 192, 128);
    p.rect('#e0d6bb', 14, 12, 164, 104);
    // Blue fire at the top of a mast.
    p.rect('#4b3a2c', 92, 44, 8, 70);
    p.rect('#4b3a2c', 66, 68, 60, 5);
    p.shape('#4f86a8', [[96, 14], [110, 38], [96, 50], [82, 38]]);
    p.say('ST. ELMO', 98, 20, NAVY, SERIF, '700', 46, 58);
  }),
  ferry: flag(p => {
    p.rect(NAVY, 0, 0, 192, 64);
    p.rect('#c9c0aa', 0, 64, 192, 64);
    p.disc(OCHRE, 96, 64, 30);
    p.say('F', 67, 42, NAVY, SERIF);
  }),
  signal: flag(p => {
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) p.rect((i + k) % 2 ? '#8a352b' : '#cfc6ae', i * 48, k * 43, 48, 43);
  }),
  faded: flag(p => {
    p.rect('#7d8784', 0, 0, 192, 128);
    for (const y of [24, 72]) p.rect('#a5a493', 0, y, 192, 22);
  }),

  // Banners along the fronts.
  closing: banner('#a93a2c', p => {
    p.say('CLOSING DOWN SALE', 36, 50, '#efe3c4', SANS, '700', 256, 440);
    p.say('SINCE 1949', 72, 21, '#f0c766');
  }),
  torent: banner('#d6ccb2', p => {
    p.say('ROOMS TO RENT', 34, 48, INK, SANS, '700', 256, 420);
    p.say('HEAT BY ARRANGEMENT', 72, 21, RED);
  }),
  management: banner(NAVY, p => p.say('UNDER OLD MANAGEMENT', 45, 48, '#e8ddc0', SANS, '700', 256, 460)),
  opening: banner('#cfa445', p => {
    p.say('GRAND', 47, 52, INK, SANS, '700', 106, 150);
    p.say('OPENING', 47, 52, INK, SANS, '700', 384, 200);
    p.scrawl('re-re-', 228, 42, 36, RED, -0.16, 84);
  }),
  cannery: banner('#d9d1bb', p => {
    p.say('SAVE THE CANNERY', 34, 46, TEAL, HAND, '700', 256, 440);
    p.say('we have tins until spring', 70, 22, INK, HAND, '700', 256, 360);
  }),
  hiring: banner('#3b4a3c', p => {
    p.say('NOW HIRING', 34, 50, '#eadfbe', SANS, '700', 256, 420);
    p.say('PREVIOUS MAN FOUND', 72, 21, '#d3a548');
  }),
  local: banner('#82281f', p => {
    p.say('LOCAL 9', 45, 58, '#eadfbe', SANS, '700', 112, 190);
    p.say('TIDE WAITS FOR NO MAN', 30, 27, '#eadfbe', SANS, '700', 354, 270);
    p.say('WE DO, UNTIL FIVE', 62, 27, '#e0b04e', SANS, '700', 354, 270);
  }),
  purdy: banner('#e0d7be', p => {
    p.rect(NAVY, 0, 0, 512, 14);
    p.rect(RED, 0, 74, 512, 14);
    p.say('PURDY', 46, 54, NAVY, SANS, '700', 130, 220);
    p.say('AGAIN. SORRY.', 46, 38, RED, SANS, '700', 366, 250);
  }),

  // Bed linen out of a window.
  strike: linen('#d2d0c6', p => {
    brush(p, 'RENT STRIKE', 62, 44, '#962c22', -0.04);
    brush(p, 'DAY 212', 120, 40, '#962c22', 0.02);
  }),
  welcome: linen('#cfc8b4', p => {
    brush(p, 'WELCOME HOME SAL', 60, 40, NAVY, 0.02);
    brush(p, 'sorry about the trial', 120, 26, INK, -0.02);
  }),
  hear: linen('#c9ccc8', p => {
    brush(p, 'WE CAN HEAR', 58, 42, INK, -0.02);
    brush(p, 'YOU, 4B', 118, 46, INK, 0.03);
  }),
  marry: linen('#d8cfc0', p => {
    brush(p, 'MARRY ME DOT', 62, 42, '#a0303c', 0.02);
    brush(p, '(third sheet this week)', 122, 23, INK, -0.02);
  }),
  heat: linen('#cdc9bd', p => brush(p, 'HEAT. PLEASE.', 88, 48, '#2c5a78', -0.05)),

  // Over the street.
  feast: across('#25485f', p => {
    p.say('FEAST OF ST. ELMO', 42, 54, '#ecdfba', SERIF, '700', 256, 440);
    p.say('EVERY YEAR, WEATHER PERMITTING', 86, 22, '#d9a944', SANS, '700', 256, 380);
  }),
  market: across('#8b3527', p => {
    p.say('NIGHT MARKET', 42, 58, '#eddfb8', SANS, '700', 256, 420);
    p.say('OPEN LATE · NO RECEIPTS', 88, 23, '#e6bb5c', SANS, '700', 256, 380);
  }),
  rustport: across('#d3c9ae', p => {
    p.say('WELCOME TO RUSTPORT', 42, 48, TEAL, SANS, '700', 256, 450);
    p.say('mind the gulls', 86, 26, INK, HAND, '700', 256, 300);
  }),
  regatta: across('#2f5b55', p => {
    p.say('HARBOUR REGATTA', 40, 52, '#eadfbe', SANS, '700', 256, 440);
    p.rect('#b5382c', 110, 72, 292, 30);
    p.say('POSTPONED: FOG', 88, 24, '#f2e6c6', SANS, '700', 256, 270);
  }),
  picnic: across('#86302a', p => {
    p.say('LOCAL 9 PICNIC', 42, 56, '#eadfbe', SANS, '700', 256, 420);
    p.say('SUNDAY. BRING YOUR OWN SANDWICH.', 88, 23, '#e0b04e', SANS, '700', 256, 400);
  }),
  cleanstreets: across('#d8cfb6', p => {
    p.rect(NAVY, 0, 0, p.w, 9);
    p.say('CLEAN STREETS, SAFE NIGHTS', 47, 42, NAVY, SANS, '700', 256, 450);
    p.say('paid for by friends of Dale Purdy', 88, 24, RED, HAND, '700', 256, 380);
  }),
  dance: across('#2c3a54', p => {
    p.say('SEAMEN’S BALL TONIGHT', 42, 50, '#ecdfba', SERIF, '700', 256, 440);
    p.say('SHOES REQUIRED', 88, 24, '#d9a944', SANS, '700', 256, 300);
  }),
  champions: across('#a8772c', p => {
    p.say('CHAMPIONS, ONCE', 42, 56, '#2a1d16', SANS, '700', 256, 430);
    p.say('ASK ANYBODY. THEY’LL TELL YOU.', 88, 22, '#f2e6c6', SANS, '700', 256, 390);
  }),
  clams: across('#2f5f66', p => {
    p.say('CLAM SUPPER FRIDAY', 42, 52, '#eadfbe', SANS, '700', 256, 440);
    p.say('WHILE THE CLAMS LAST', 88, 23, '#e6bb5c', SANS, '700', 256, 340);
  }),
  party: across('#d3c4a2', p => {
    p.say('STREET PARTY SATURDAY', 42, 48, RED, SANS, '700', 256, 440);
    p.say('the police are also invited', 88, 25, INK, HAND, '700', 256, 340);
  }),

  // Names hung over the alleys.
  cooper: alley('COOPER’S ALLEY', ''),
  tar: alley('TAR LANE', 'keep to the dry side'),
  eel: alley('EEL PASSAGE', ''),
  rope: alley('ROPE WALK COURT', 'residents and cats only'),
  milk: alley('MILK ALLEY', 'no milk'),
  noexit: alley('NO EXIT', 'we have looked'),
  widow: alley('WIDOWS’ ROW', ''),
  nine: alley('No. 9 YARD', 'ring twice, then don’t'),

  // Signs on brackets over the shops.
  pawn: trade(p => {
    p.rect(SOOT, 14, 8, 100, 7);
    p.rect(SOOT, 61, 0, 6, 70);
    for (const [x, y] of [[34, 46], [94, 46], [64, 92]] as const) {
      p.rect(SOOT, x - 2, 12, 4, y - 30);
      p.disc('#9a6d22', x, y, 26);
      p.disc('#d3a03c', x - 3, y - 3, 21);
      p.disc('#f0cf7c', x - 9, y - 9, 7);
    }
  }),
  cobbler: trade(p => {
    p.rect(SOOT, 40, 0, 5, 16);
    p.shape('#5a2f1e', [[22, 14], [68, 14], [70, 62], [114, 82], [122, 104], [20, 104]]);
    p.rect('#2a1a14', 18, 104, 106, 12);
    p.rect('#2a1a14', 18, 104, 30, 22);
    for (let y = 26; y < 70; y += 11) p.stroke('#d9c9a4', 4, [[54, y], [70, y + 4]]);
    p.say('COBBLER', 92, 17, '#e6d7b0', SANS, '700', 66, 84);
  }),
  tailor: trade(p => {
    p.rect(SOOT, 62, 0, 4, 60);
    for (const s of [-1, 1]) {
      p.ring('#7c2f27', 64 + s * 22, 98, 16, 9);
      p.stroke('#b9bfbe', 11, [[64 + s * 12, 84], [64 - s * 20, 14]]);
    }
    p.disc(SOOT, 64, 62, 5);
  }),
  dentist: trade(p => {
    p.rect(SOOT, 62, 0, 4, 18);
    p.shape('#ddd8c8', [[26, 18], [46, 8], [64, 16], [82, 8], [102, 18], [106, 52], [92, 78], [86, 122], [72, 122], [64, 88], [56, 122], [42, 122], [36, 78], [22, 52]]);
    p.say('DENTIST', 42, 20, RED, SANS, '700', 64, 72);
    p.say('mostly', 62, 17, INK, HAND, '700', 64, 60);
  }),
  locks: trade(p => {
    p.rect(SOOT, 62, 0, 4, 14);
    p.ring('#c79b45', 64, 32, 19, 12);
    p.rect('#c79b45', 57, 50, 14, 74);
    p.rect('#c79b45', 70, 92, 24, 11);
    p.rect('#c79b45', 70, 111, 18, 11);
  }),
  eyes: trade(p => {
    p.rect(SOOT, 62, 0, 4, 62);
    p.rect(SOOT, 40, 58, 48, 6);
    for (const s of [-1, 1]) {
      p.disc('#d6e0dc', 64 + s * 31, 62, 26);
      p.ring('#1f2426', 64 + s * 31, 62, 27, 8);
      p.disc('#2f5f78', 64 + s * 31, 62, 12);
      p.disc(INK, 64 + s * 31, 62, 6);
    }
    p.rect(SOOT, 8, 96, 112, 26);
    p.say('OPTICIAN', 110, 20, '#d9cba8', SANS, '700', 64, 104);
  }),
  fish: trade(p => {
    for (const x of [38, 84]) p.rect(SOOT, x, 0, 4, 104);
    p.disc('#577a82', 56, 58, 48, 27);
    p.shape('#577a82', [[96, 58], [126, 30], [118, 58], [126, 86]]);
    p.disc('#dfe4da', 24, 50, 6);
    p.disc(INK, 24, 50, 3);
    for (const x of [48, 62, 76]) p.ring('#34525a', x, 58, 13, 3, -1, 1);
    p.rect(SOOT, 8, 94, 106, 28);
    p.say('FRESH-ISH', 109, 20, '#d9cba8', SANS, '700', 61, 96);
  }),
  mug: trade(p => {
    for (const x of [34, 80]) p.rect(SOOT, x, 0, 4, 30);
    p.ring('#8a6a3a', 94, 72, 20, 10);
    p.rect('#a87b35', 20, 36, 72, 80);
    for (const y of [46, 100]) p.rect('#4f3a20', 18, y, 76, 7);
    for (const [x, r] of [[28, 13], [46, 17], [66, 15], [84, 12]] as const) p.disc('#e8dfc8', x, 34, r);
    p.say('BAR', 78, 34, '#f1e5c6', SANS, '700', 56, 64);
  }),
  licence: trade(p => {
    for (const x of [30, 94]) p.rect(SOOT, x, 0, 4, 22);
    p.rect('#d8ceb3', 6, 20, 116, 100);
    p.g.strokeStyle = '#2c5149';
    p.g.lineWidth = 5;
    p.g.strokeRect(10, 24, 108, 92);
    p.say('LICENSED', 44, 24, '#2c5149', SANS, '700', 64, 94);
    p.say('PREMISES', 68, 24, '#2c5149', SANS, '700', 64, 94);
    p.say('(pending)', 96, 22, RED, HAND, '700', 64, 92);
  }),
  clock: trade(p => {
    p.rect(SOOT, 62, 0, 4, 18);
    p.disc('#b98f3d', 64, 70, 54);
    p.disc('#e5dcc3', 64, 70, 45);
    for (let i = 0; i < 12; i++) p.disc(INK, 64 + Math.sin((i * Math.PI) / 6) * 37, 70 - Math.cos((i * Math.PI) / 6) * 37, i % 3 ? 2 : 4);
    p.stroke(INK, 5, [[64, 70], [64, 42]]);
    p.stroke(INK, 5, [[64, 70], [86, 78]]);
    p.say('WATCHES', 94, 13, RED);
  }),

  // Stencilled on cartons, and on the side of the skip.
  bananas: carton('BANANAS', '#3e5a2c', p => p.ring('#b08a2a', 40, 2, 20, 8, 0.5, Math.PI - 0.5)),
  fragile: carton('FRAGILE', RED, p => p.shape(RED, [[30, 6], [50, 6], [44, 20], [42, 28], [50, 31], [30, 31], [38, 28], [36, 20]])),
  upward: carton('THIS WAY UP', INK, p => p.shape(INK, [[40, 4], [54, 18], [45, 18], [45, 30], [35, 30], [35, 18], [26, 18]])),
  tins: carton('COD · 48 TINS', NAVY),
  evidence: carton('NOT EVIDENCE', RED),
  nimbus: carton('NIMBUS LABS', '#2f5f86', p => [28, 40, 52].forEach((x, i) => p.disc('#2f5f86', x, 20 - (i % 2) * 5, 11))),
  skip: [192, 56, p => {
    p.say('CITY SANITATION', 20, 26, '#c9c19f', SANS, '700', 96, 180);
    p.say('THURSDAYS, MOSTLY', 43, 17, '#c9c19f', SANS, '700', 96, 170);
  }],
} satisfies Record<string, Entry>;

export type ScrapId = keyof typeof CELLS;
const cells: Record<ScrapId, Entry> = CELLS;
export const scrapSize = (id: ScrapId): readonly [number, number] => [cells[id][0], cells[id][1]];

// Shelves, tallest first, two pixels apart.
const W = 1024, GAP = 2;
const spots = new Map<ScrapId, readonly [number, number]>();
let H = 0;
{
  const ids = (Object.keys(CELLS) as ScrapId[]).sort((a, b) => cells[b][1] - cells[a][1] || cells[b][0] - cells[a][0]);
  const shelves: { x: number; y: number; h: number }[] = [];
  for (const id of ids) {
    const [w, h] = cells[id];
    let shelf = shelves.find(s => s.x + w <= W && s.h >= h);
    if (!shelf) {
      shelf = { x: 0, y: H, h };
      shelves.push(shelf);
      H += h + GAP;
    }
    spots.set(id, [shelf.x, shelf.y]);
    shelf.x += w + GAP;
  }
}

/** u0, v0, u1, v1 of a cell, half a pixel in from its edges. */
export function scrapUV(id: ScrapId): readonly [number, number, number, number] {
  const [x, y] = spots.get(id)!, [w, h] = cells[id];
  return [(x + 0.5) / W, 1 - (y + h - 0.5) / H, (x + w - 0.5) / W, 1 - (y + 0.5) / H];
}

/** Each cell is painted on a layer of its own, so its cut-outs can't touch its neighbours. */
export function paintScraps() {
  const layer = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return { c, g: c.getContext('2d')! };
  };
  const { c, g } = layer(W, H);
  for (const [id, [x, y]] of spots) {
    const [w, h, art] = cells[id], cell = layer(w, h);
    cell.g.textAlign = 'center';
    cell.g.textBaseline = 'middle';
    cell.g.lineJoin = cell.g.lineCap = 'round';
    art(new Pen(cell.g, w, h, new Rng(x * 31 + y * 17 + w)));
    g.drawImage(cell.c, x, y);
  }
  return c;
}

let texture: THREE.CanvasTexture | null = null;
export function scrapTexture() {
  if (!texture) {
    texture = new THREE.CanvasTexture(paintScraps());
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
  }
  return texture;
}
