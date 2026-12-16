import { BILLS, BILL_IDS, type BillId, type BillShape } from '../../config/bills';
import { Rng } from '../../sim/rng';

/**
 * The printed side of the bills pasted up round town (config/bills.ts has what they say close up).
 * Each is drawn with a few flat shapes and a few big words, because most of them are only a
 * hand's breadth wide on the screen. They're painted into the bottom of the shared sign atlas, so
 * they draw with every other sign; the close-up card (ui/billCard.ts) paints the same drawing
 * larger. All names are made up.
 */

/** Size of each shape in the atlas, in pixels. */
const SIZE: Record<BillShape, readonly [number, number]> = { poster: [128, 192], notice: [128, 160], note: [128, 128], strip: [256, 80], label: [128, 64] };
export const billSize = (id: BillId) => SIZE[BILLS[id].shape];

/** Where each bill sits in the atlas: in rows 1024 pixels wide, posters first. */
const CELLS = new Map<BillId, readonly [number, number, number, number]>();
let used = 0;
for (const shape of ['poster', 'notice', 'note', 'strip', 'label'] as const) {
  const ids = BILL_IDS.filter(id => BILLS[id].shape === shape), [w, h] = SIZE[shape], row = 1024 / w;
  ids.forEach((id, i) => CELLS.set(id, [(i % row) * w, used + Math.floor(i / row) * h, w, h]));
  used += Math.ceil(ids.length / row) * h;
}
export const billCell = (id: BillId) => CELLS.get(id)!;
export const BILLS_H = used;

export const SANS = '"Oswald", "Bebas Neue", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
export const SERIF = 'Georgia, "Times New Roman", serif';
const TYPED = '"Courier New", Courier, monospace';
export const HAND = '"Segoe Print", "Bradley Hand", "Marker Felt", "Comic Sans MS", cursive';
const SCRIPT = '"Brush Script MT", "Segoe Script", "Snell Roundhand", cursive';

const INK = '#211b1a', CREAM = '#e6d7b0', PAPER = '#dcd3bb', RED = '#8f2a20', NAVY = '#22395a', TEAL = '#24504c', GOLD = '#cf9c3f';

type P = readonly [number, number];

/** A pen for one bill (or anything else printed), in its own pixels. */
export class Pen {
  constructor(readonly g: CanvasRenderingContext2D, readonly w: number, readonly h: number, readonly rng: Rng) {}

  rect(c: string, x: number, y: number, w: number, h: number) {
    this.g.fillStyle = c;
    this.g.fillRect(x, y, w, h);
  }
  disc(c: string, x: number, y: number, r: number, ry = r) {
    this.g.fillStyle = c;
    this.g.beginPath();
    this.g.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
    this.g.fill();
  }
  ring(c: string, x: number, y: number, r: number, line: number, a0 = 0, a1 = Math.PI * 2) {
    this.g.strokeStyle = c;
    this.g.lineWidth = line;
    this.g.beginPath();
    this.g.arc(x, y, r, a0, a1);
    this.g.stroke();
  }
  shape(c: string, pts: readonly P[]) {
    this.g.fillStyle = c;
    this.g.beginPath();
    pts.forEach(([x, y], i) => (i ? this.g.lineTo(x, y) : this.g.moveTo(x, y)));
    this.g.fill();
  }
  stroke(c: string, line: number, pts: readonly P[]) {
    this.g.strokeStyle = c;
    this.g.lineWidth = line;
    this.g.beginPath();
    pts.forEach(([x, y], i) => (i ? this.g.lineTo(x, y) : this.g.moveTo(x, y)));
    this.g.stroke();
  }
  frame(c: string, inset = 5, line = 2) {
    this.g.strokeStyle = c;
    this.g.lineWidth = line;
    this.g.strokeRect(inset, inset, this.w - inset * 2, this.h - inset * 2);
  }
  /** A line of lettering centred on `x`, as large as `size` if it fits. */
  say(s: string, y: number, size: number, c: string, font = SANS, style = '700', x = this.w / 2, maxW = this.w - 15) {
    const { g } = this;
    g.fillStyle = c;
    g.font = `${style} ${size}px ${font}`;
    const k = Math.min(1, maxW / g.measureText(s).width);
    if (k < 1) g.font = `${style} ${size * k}px ${font}`;
    g.fillText(s, x, y);
  }
  /** Something added later by hand, at an angle. */
  scrawl(s: string, x: number, y: number, size: number, c: string, turn: number, maxW = 104) {
    this.g.save();
    this.g.translate(x, y);
    this.g.rotate(turn);
    this.say(s, 0, size, c, HAND, '700', 0, maxW);
    this.g.restore();
  }
  /** A coloured band across the top with the issuer's name. */
  head(s: string, c: string, fg = '#efe6cc', size = 25) {
    this.rect(c, 5, 5, this.w - 10, 32);
    this.say(s, 22, size, fg);
  }
  /** Telephone numbers cut into strips along the foot, some already torn off. */
  strips(paper: string, gone: readonly number[]) {
    const y = this.h - 28;
    this.rect('#4e4438', 0, y, this.w, 30);
    for (let i = 0; i < 8; i++) {
      if (gone.includes(i)) continue;
      this.rect(paper, i * 16 + 1, y, 14, 30);
      for (let k = 0; k < 3; k++) this.rect('rgba(30,24,22,0.55)', i * 16 + 4 + k * 3, y + 4, 1.4, 20);
    }
  }
}

/** The same cat on both notes: an ear and a half. */
function cat(p: Pen, x: number, y: number, k: number, smug: boolean) {
  const c = '#5d5f62', at = (a: number, b: number): P => [x + a * k, y + b * k];
  p.disc(c, x, y + 17 * k, 17 * k, 15 * k);
  p.disc(c, x, y - 4 * k, 13 * k, 12 * k);
  p.shape(c, [at(-12, -8), at(-11, -25), at(-1, -14)]);
  p.shape(c, [at(12, -8), at(11, -18), at(7, -15), at(1, -14)]);
  p.ring(c, x + 22 * k, y + 16 * k, 9 * k, 4 * k, -0.4, Math.PI * 0.9);
  for (const s of [-1, 1]) {
    if (smug) p.stroke('#e8d38a', 2.4 * k, [at(s * 8, -5), at(s * 5, -7), at(s * 2, -5)]);
    else p.disc('#e8d38a', x + s * 5 * k, y - 6 * k, 3 * k);
    p.stroke('#2a2a2c', 0.9 * k, [at(s * 6, 1), at(s * 18, -1)]);
    p.stroke('#2a2a2c', 0.9 * k, [at(s * 6, 2), at(s * 18, 4)]);
  }
  p.ring('#2a2a2c', x, y + 1 * k, 3 * k, 1.3 * k, smug ? 0.1 : Math.PI + 0.3, smug ? Math.PI - 0.1 : -0.3);
}

/** A fedora, its brim `w` across. */
function hat(p: Pen, x: number, y: number, w: number, c: string, band: string) {
  p.disc(c, x, y, w / 2, w * 0.085);
  p.shape(c, [[x - w * 0.29, y], [x - w * 0.25, y - w * 0.3], [x - w * 0.1, y - w * 0.36], [x, y - w * 0.3], [x + w * 0.1, y - w * 0.36], [x + w * 0.25, y - w * 0.3], [x + w * 0.29, y]]);
  p.shape(band, [[x - w * 0.28, y - w * 0.08], [x + w * 0.28, y - w * 0.08], [x + w * 0.29, y], [x - w * 0.29, y]]);
}

function herald(p: Pen, lines: readonly [string, number, number][]) {
  p.say('The Nightly Herald', 17, 17, INK, SERIF);
  p.rect(INK, 9, 29, p.w - 18, 2);
  for (const [s, y, size] of lines) p.say(s, y, size, INK);
  p.frame(INK, 4, 1.5);
}

/** A bicycle seen from the side, its wheels `r` across their middles. */
function bicycle(p: Pen, x: number, y: number, r: number, c: string) {
  for (const s of [-1, 1]) p.ring(INK, x + s * r * 1.45, y, r, r * 0.16);
  const a: P = [x - r * 1.45, y], b: P = [x - r * 0.1, y], seat: P = [x - r * 0.5, y - r * 1.25], bars: P = [x + r * 1.05, y - r * 1.35];
  p.stroke(c, r * 0.24, [a, b, seat, a]);
  p.stroke(c, r * 0.24, [seat, [x + r * 0.95, y - r * 1.1], b]);
  p.stroke(c, r * 0.24, [[x + r * 1.45, y], bars]);
  p.stroke(INK, r * 0.2, [[bars[0] - r * 0.35, bars[1] - r * 0.1], [bars[0] + r * 0.2, bars[1]]]);
  p.stroke(INK, r * 0.3, [[seat[0] - r * 0.3, seat[1] - r * 0.1], [seat[0] + r * 0.25, seat[1] - r * 0.1]]);
}

/** A mop, its head at (x, y). */
function mop(p: Pen, x: number, y: number, tilt: number) {
  p.g.save();
  p.g.translate(x, y);
  p.g.rotate(tilt);
  p.rect('#3f6f9c', -1.6, -46, 3.2, 42);
  p.rect('#6a5844', -7, -6, 14, 5);
  for (let i = 0; i < 7; i++) p.stroke(i % 2 ? '#cfc6ae' : '#f0ead6', 3.2, [[-6 + i * 2, -1], [-10 + i * 3.4, 10 + (i % 3) * 2]]);
  p.g.restore();
}

interface Art {
  /** What it's printed on; none for paint or chalk straight on the wall. */
  paper?: string;
  /** 0 fresh from the press … 1 a winter outside. */
  wear: number;
  /** Corners torn off: 0 top left, then clockwise. */
  torn?: readonly number[];
  draw(p: Pen): void;
}

const ART: Record<BillId, Art> = {
  // ------------------------------------------------------------------ posters
  purdy: { paper: CREAM, wear: 0.35, draw(p) {
    p.say('PURDY', 27, 42, RED);
    p.rect(NAVY, 12, 50, 104, 82);
    p.disc('#d9b48c', 64, 84, 21, 24);
    p.shape('#3c2a22', [[42, 80], [44, 60], [64, 54], [84, 60], [86, 80], [80, 68], [48, 68]]);
    p.shape('#e8e0cc', [[26, 132], [36, 112], [54, 106], [64, 116], [74, 106], [92, 112], [102, 132]]);
    p.shape(RED, [[60, 112], [68, 112], [70, 132], [58, 132]]);
    for (const s of [-1, 1]) p.disc(INK, 64 + s * 8, 80, 2.4);
    // Rather too many teeth.
    p.shape('#f6f2e4', [[49, 90], [79, 90], [73, 100], [55, 100]]);
    for (let i = 0; i < 5; i++) p.rect('#8d7a64', 53.5 + i * 5, 90, 1, 9);
    p.say('SOMEBODY HAS TO', 148, 20, NAVY);
    p.rect(RED, 5, 162, 118, 25);
    p.say('CITY COUNCIL', 176, 20, CREAM);
  } },
  cash: { paper: '#1b181c', wear: 0.3, draw(p) {
    p.say('MONEY', 30, 44, GOLD);
    p.say('TODAY', 70, 44, GOLD);
    for (let i = 0; i < 4; i++) {
      p.disc('#7c5a20', 64, 136 - i * 9, 34, 9);
      p.disc(i === 3 ? '#e4b650' : GOLD, 64, 132 - i * 9, 34, 9);
    }
    p.say('$', 106, 15, '#5a4016', SERIF);
    p.say('SORREL & SONS', 160, 19, CREAM, SERIF);
    p.say('private lending', 177, 13, GOLD, SERIF, 'italic 400');
    p.frame(GOLD, 5, 1.5);
  } },
  glass: { paper: '#c8d2cc', wear: 0.4, torn: [2], draw(p) {
    p.say('WINDOWS', 24, 32, RED);
    p.say('BROKEN?', 54, 33, RED);
    p.rect('#3a2c24', 30, 74, 68, 70);
    for (const [x, y] of [[34, 78], [66, 78], [34, 111], [66, 111]]) p.rect('#7fa3ad', x, y, 28, 29);
    // A neat hole, the size of a brick.
    const c: P = [78, 94];
    p.shape('#20282c', [[70, 90], [76, 85], [85, 89], [88, 97], [80, 103], [71, 99]]);
    for (const [x, y] of [[67, 79], [80, 79], [93, 84], [93, 105], [76, 106], [67, 105]]) p.stroke('#e8f0ee', 1.2, [c, [x, y]]);
    p.say('SAME-DAY GLASS', 158, 19, INK);
    p.say('PELL & DAUGHTER', 177, 15, INK, SERIF);
  } },
  visit: { paper: '#d88a4c', wear: 0.5, draw(p) {
    p.disc('#f0dca0', 78, 84, 30);
    p.rect('#2b4650', 0, 118, 128, 74);
    for (const x of [22, 46]) {
      p.rect('#2a2226', x, 66, 4, 54);
      p.stroke('#2a2226', 3, [[x - 12, 78], [x + 32, 58]]);
      p.stroke('#2a2226', 1.2, [[x + 26, 61], [x + 26, 86]]);
    }
    for (const [y, a] of [[92, 0.75], [103, 0.85], [114, 0.8]]) p.rect(`rgba(206,204,192,${a})`, 0, y, 128, 8);
    p.say('RUSTPORT', 28, 34, '#3a1c1c');
    p.say('STAY FOR THE', 133, 18, CREAM, SERIF, 'italic 700');
    p.say('WEATHER', 154, 27, CREAM);
    p.scrawl('+ the trouble!', 70, 178, 15, '#f4f0e6', -0.06);
  } },
  stars: { paper: '#141b2e', wear: 0.25, draw(p) {
    for (let i = 0; i < 46; i++) p.disc('#e8e2c8', p.rng.range(6, 122), p.rng.range(46, 138), p.rng.range(0.5, 1.5));
    p.ring('#8a93a8', 64, 84, 24, 3);
    p.rect('#141b2e', 53, 102, 22, 10);
    p.rect('#8a93a8', 54, 106, 20, 14);
    for (const y of [110, 115]) p.rect('#141b2e', 54, y, 20, 1.5);
    p.stroke('#8a93a8', 1.6, [[57, 104], [58, 86], [62, 92], [66, 86], [70, 92], [71, 104]]);
    p.say('PAY YOUR BILL', 26, 27, GOLD);
    p.say('OR ENJOY', 146, 20, CREAM);
    p.say('THE STARS', 170, 30, CREAM);
  } },
  cruise: { paper: '#e2d2a6', wear: 0.45, draw(p) {
    p.disc('#d9823c', 98, 76, 18);
    p.rect('#22606a', 0, 122, 128, 70);
    p.shape('#1f1c22', [[14, 106], [116, 102], [104, 130], [26, 130]]);
    p.rect(RED, 22, 122, 84, 7);
    p.rect('#efe8d4', 34, 90, 62, 14);
    for (const x of [44, 62, 80]) {
      p.rect(RED, x, 70, 9, 20);
      p.rect('#1f1c22', x, 70, 9, 5);
    }
    for (let x = 38; x < 94; x += 8) p.disc('#22606a', x, 97, 1.8);
    p.say('GET AWAY', 25, 34, '#22606a');
    p.say('FROM IT ALL', 52, 21, '#22606a');
    p.say('ONE WAY · ½ PRICE', 152, 18, CREAM);
    p.say('HARBOR CRUISE LINES', 175, 15, GOLD);
  } },
  eyes: { paper: GOLD, wear: 0.4, draw(p) {
    p.say('SEEN TOO', 26, 33, INK);
    p.say('MUCH?', 60, 40, RED);
    for (const x of [36, 92]) {
      p.disc(INK, x, 108, 26);
      p.disc('#efe6cc', x, 108, 21);
      p.disc('#35606a', x + 3, 109, 10);
      p.disc(INK, x + 3, 109, 5);
      p.disc('#ffffff', x + 6, 105, 2.2);
    }
    p.rect(INK, 58, 102, 12, 5);
    p.say('DR. BLUM', 152, 25, INK, SERIF);
    p.say('OPTICIAN', 176, 18, INK);
  } },
  herald: { paper: '#d8d0ba', wear: 0.35, draw(p) {
    p.rect(INK, 0, 0, 128, 46);
    p.say('YOU DID IT.', 25, 29, CREAM);
    p.g.save();
    p.g.translate(64, 94);
    p.g.rotate(-0.12);
    p.rect('rgba(30,24,20,0.3)', -39, -29, 84, 66);
    p.rect('#f0ead8', -42, -32, 84, 66);
    p.say('HERALD', -21, 17, INK, SERIF, '700', 0, 76);
    p.rect(INK, -38, -11, 76, 1.5);
    p.rect(INK, -38, -7, 34, 26);
    for (let i = 0; i < 8; i++) p.rect('#8a8272', 1, -6 + i * 4.6, i % 3 === 2 ? 26 : 36, 2);
    for (let i = 0; i < 2; i++) p.rect('#8a8272', -38, 23 + i * 4.6, 34, 2);
    p.g.restore();
    p.say('WE PRINT IT.', 154, 27, RED);
    p.say('The Nightly Herald', 177, 14, INK, SERIF);
  } },
  nimbus: { paper: '#d4dde0', wear: 0.15, draw(p) {
    for (const [x, y, r] of [[46, 92, 19], [66, 80, 24], [87, 93, 18]]) p.disc('#3a7fa8', x, y, r);
    p.rect('#3a7fa8', 44, 92, 45, 19);
    for (const s of [-1, 1]) p.disc('#f2f6f6', 66 + s * 9, 88, 2.6);
    p.ring('#f2f6f6', 66, 92, 9, 2.4, 0.3, Math.PI - 0.3);
    p.say('JOIN THE', 24, 24, '#24485c');
    p.say('FAMILY', 50, 34, '#24485c');
    p.say('NIMBUS LABS', 130, 22, '#24485c');
    p.scrawl('they still have', 62, 154, 15, '#2a3a8c', -0.08);
    p.scrawl('MY MUG', 70, 174, 19, '#2a3a8c', -0.08);
  } },
  flirtr: { paper: '#b93a5c', wear: 0.2, draw(p) {
    p.shape('#f2e4da', [[64, 138], [26, 98], [102, 98]]);
    for (const s of [-1, 1]) p.disc('#f2e4da', 64 + s * 20, 90, 22.5);
    // The badge rather gives it away.
    const star: P[] = [];
    for (let i = 0; i < 12; i++) star.push([64 + Math.sin((i * Math.PI) / 6) * (i % 2 ? 10 : 19), 97 - Math.cos((i * Math.PI) / 6) * (i % 2 ? 10 : 19)]);
    p.shape(GOLD, star);
    p.disc(NAVY, 64, 97, 6.5);
    p.say('SHE’S REAL', 28, 32, '#f2e4da');
    p.say('probably', 52, 18, '#f2e4da', SERIF, 'italic 400');
    p.say('Flirtr', 166, 40, '#f2e4da', SCRIPT, '400');
  } },
  neighbour: { paper: NAVY, wear: 0.4, torn: [1], draw(p) {
    p.disc(CREAM, 64, 92, 30);
    p.shape(CREAM, [[50, 108], [78, 108], [88, 148], [40, 148]]);
    p.disc('#ffffff', 64, 92, 24, 13);
    p.disc('#4a6a4a', 64, 92, 11);
    p.disc(INK, 64, 92, 5.5);
    p.ring(INK, 64, 104, 27, 2.4, Math.PI * 1.2, Math.PI * 1.8);
    p.say('IS YOUR NEIGHBOUR', 22, 19, CREAM);
    p.say('HAVING FUN?', 46, 27, GOLD);
    p.say('TELL PRECINCT 9', 170, 21, CREAM);
  } },
  auto: { paper: '#d0a24a', wear: 0.4, draw(p) {
    p.rect('#5a4a34', 0, 122, 128, 10);
    p.shape(RED, [[12, 120], [14, 100], [38, 96], [50, 78], [84, 78], [98, 97], [116, 101], [117, 120]]);
    p.shape('#cfe0e0', [[44, 95], [53, 82], [65, 82], [65, 95]]);
    p.shape('#cfe0e0', [[69, 95], [69, 82], [82, 82], [92, 95]]);
    p.rect('#e8e0cc', 14, 106, 102, 2);
    for (const x of [36, 94]) {
      p.disc(INK, x, 121, 12);
      p.disc('#e8e0cc', x, 121, 6);
    }
    p.say('DRIVE IT HOME', 25, 25, INK);
    p.say('TONIGHT!', 54, 34, RED);
    p.say('RUSTPORT', 152, 21, INK);
    p.say('AUTO CREDIT', 175, 23, INK);
  } },
  laundry: { paper: '#9dbab6', wear: 0.35, draw(p) {
    p.stroke('#3a3a3c', 1.6, [[0, 66], [64, 71], [128, 66]]);
    p.shape('#f2eee0', [[40, 72], [54, 69], [64, 77], [74, 69], [88, 72], [108, 92], [96, 102], [88, 95], [88, 136], [40, 136], [40, 95], [32, 102], [20, 92]]);
    p.rect('#c9c2ae', 63, 78, 2, 58);
    // Most of it came out.
    p.ring('#b5485c', 77, 84, 4, 2.4, 0.2, 2.9);
    p.ring('#b5485c', 77, 87, 5, 2.4, Math.PI + 0.3, -0.3);
    for (const x of [50, 78]) p.rect('#8a5a34', x, 63, 4, 11);
    p.say('WE GET IT', 24, 29, '#1d3a44');
    p.say('OUT', 49, 28, RED);
    p.say('LAUNDRY', 154, 25, '#1d3a44');
    p.say('14 DOCKSIDE ROW', 177, 16, '#1d3a44');
  } },
  farewell: { paper: '#e0a864', wear: 0.2, draw(p) {
    p.disc('#f0d890', 64, 100, 36);
    p.shape('#e9efe6', [[34, 78], [94, 78], [64, 110]]);
    p.shape('#c2405a', [[41, 84], [87, 84], [64, 108]]);
    p.rect('#e9efe6', 62.5, 108, 3, 22);
    p.disc('#e9efe6', 64, 131, 15, 3.4);
    p.stroke('#5a3a24', 1.6, [[78, 100], [96, 62]]);
    p.shape('#2f7a70', [[82, 66], [96, 56], [112, 72], [98, 68]]);
    p.say('BON VOYAGE', 22, 25, '#5c1c30');
    p.say('Velma!', 52, 42, '#5c1c30', SCRIPT, '400');
    p.say('20 YEARS', 152, 21, '#5c1c30');
    p.say('NO REFUNDS', 175, 22, '#5c1c30');
  } },
  dots: { paper: '#7a2220', wear: 0.35, draw(p) {
    p.say('DOT’S', 30, 42, CREAM, SERIF);
    p.disc('#f0e6cc', 60, 122, 40, 7);
    p.shape('#f0e6cc', [[30, 82], [90, 82], [84, 110], [72, 120], [48, 120], [36, 110]]);
    p.ring('#f0e6cc', 92, 94, 10, 5, -1.5, 1.6);
    p.disc('#3a1d14', 60, 83, 28, 5);
    for (const x of [48, 60, 72]) p.stroke('rgba(240,230,204,0.75)', 2.4, [[x, 76], [x - 4, 69], [x + 4, 62], [x, 55]]);
    p.say('HOT COFFEE', 149, 25, GOLD);
    p.say('NO QUESTIONS', 175, 21, CREAM);
    p.frame(GOLD, 5, 1.5);
  } },
  cargo: { paper: '#d6c498', wear: 0.45, torn: [0], draw(p) {
    p.say('CARGO DOES', 25, 26, TEAL);
    p.say('NOT WALK', 53, 32, RED);
    for (const [x, k] of [[46, -1], [80, 1]]) {
      p.stroke(INK, 6, [[x, 120], [x + k * 7, 134], [x + k * 3, 146]]);
      p.shape(INK, [[x + k * 3 - 4, 143], [x + k * 3 + 12, 146], [x + k * 3 + 13, 151], [x + k * 3 - 5, 151]]);
    }
    p.rect('#8a5a34', 32, 72, 64, 50);
    for (const y of [72, 92, 112]) p.rect('#a87446', 32, y, 64, 9);
    for (const x of [32, 88]) p.rect('#6a4226', x, 72, 8, 50);
    p.say('FRAGILE', 97, 13, '#3a2416', SANS, '700', 64, 46);
    p.say('DOCKERS’ LOCAL 9', 172, 19, TEAL);
  } },

  // ------------------------------------------------------------------ notices
  mortgage: { paper: '#e0dcc4', wear: 0.15, draw(p) {
    p.head('HARBOR HILL S&L', '#2c4a38');
    p.shape('#2c4a38', [[38, 72], [64, 47], [90, 72]]);
    p.rect('#2c4a38', 44, 71, 40, 26);
    for (const s of [-1, 1]) p.disc(RED, 64 + s * 4.6, 78, 5.2);
    p.shape(RED, [[55, 80], [73, 80], [64, 92]]);
    p.say('YOUR HOME IS OUR', 112, 17, INK);
    p.say('FAVOURITE HOME', 135, 20, '#2c4a38');
  } },
  nobills: { paper: PAPER, wear: 0.6, draw(p) {
    p.head('NOTICE', INK, '#efe6cc', 29);
    p.say('POSTING NOTICES', 58, 19, INK);
    p.say('IS FORBIDDEN', 81, 23, RED);
    p.rect(INK, 24, 97, 80, 1.6);
    p.say('SEE OTHER', 115, 17, INK);
    p.say('NOTICES', 137, 22, INK);
  } },
  hat: { paper: '#dfe0d6', wear: 0.25, draw(p) {
    p.head('PRECINCT 9', NAVY, '#efe6cc', 27);
    p.say('NO UNDERCOVER', 53, 18, INK);
    p.say('OFFICERS HERE', 72, 18, INK);
    hat(p, 64, 112, 66, NAVY, '#9aa4b0');
    p.say('ASK THE MAN IN THE HAT', 139, 17, RED);
  } },
  wanted: { paper: '#d9c596', wear: 0.6, torn: [1], draw(p) {
    p.say('WANTED', 24, 38, INK, SERIF);
    p.rect('#b8a06c', 36, 44, 56, 60);
    p.disc('#4a3c2c', 64, 72, 13, 15);
    p.shape('#4a3c2c', [[40, 104], [46, 91], [64, 86], [82, 91], [88, 104]]);
    p.say('?', 73, 26, '#d9c596', SERIF);
    p.say('INFORMATION', 119, 21, RED);
    p.say('about anything', 141, 16, INK, TYPED);
  } },
  ferry: { paper: '#dfe2da', wear: 0.35, draw(p) {
    p.head('FERRY POINT', TEAL);
    p.say('11.40', 70, 48, INK);
    p.say('will leave at 11.40', 102, 14, INK, SERIF, 'italic 400');
    p.say('IF THE FOG', 122, 19, TEAL);
    p.say('CAN FIND IT', 142, 19, TEAL);
  } },
  hospital: { paper: '#e4e8e2', wear: 0.2, draw(p) {
    p.head('ST. BRIGID’S', '#2f6d6a', '#f0f2e8');
    p.say('VISITING', 55, 18, INK);
    p.say('2 TO 4', 79, 27, '#2f6d6a');
    p.rect(INK, 24, 97, 80, 1.4);
    p.say('BILLING', 112, 18, INK);
    p.say('ALWAYS', 137, 28, RED);
  } },
  daycare: { paper: '#ecd98a', wear: 0.1, draw(p) {
    // By one of the children. It may be somebody's father.
    const y = '#c2772c';
    p.rect(y, 40, 78, 40, 17);
    for (const x of [42, 51, 66, 75]) p.rect(y, x, 94, 4, 18);
    p.shape(y, [[73, 80], [84, 46], [91, 48], [82, 84]]);
    p.disc(y, 91, 46, 9, 6);
    for (const [x, b] of [[47, 84], [57, 89], [67, 83], [80, 70], [84, 59]]) p.disc('#7c4416', x, b, 2.6);
    p.disc(INK, 92, 45, 1.5);
    for (const x of [86, 90]) p.stroke(y, 1.8, [[x, 42], [x, 36]]);
    for (let i = 0; i < 12; i++) p.stroke('#4f8a44', 1.8, [[8 + i * 10, 115], [11 + i * 10, 108]]);
    p.say('LITTLE ANCHORS', 21, 21, '#2f5f86', HAND);
    p.say('SIX O’CLOCK', 128, 17, '#2f5f86');
    p.say('MEANS SIX', 146, 17, RED);
  } },
  gulls: { paper: '#e2e0d2', wear: 0.45, draw(p) {
    p.rect(RED, 5, 5, 118, 52);
    p.say('DO NOT FEED', 21, 22, '#f0ead6');
    p.say('THE GULLS', 43, 22, '#f0ead6');
    p.disc('#f7f5ec', 60, 97, 25, 14);
    p.disc('#f7f5ec', 84, 80, 10);
    p.shape('#8d969a', [[26, 95], [64, 84], [72, 98], [44, 106]]);
    p.shape('#d98a2c', [[93, 78], [106, 82], [93, 84]]);
    p.disc(INK, 87, 78, 1.8);
    p.stroke(INK, 1.8, [[82, 73], [91, 76]]);
    for (const x of [56, 66]) p.stroke('#d98a2c', 2, [[x, 110], [x, 121]]);
    p.say('THEY REMEMBER', 140, 19, INK);
  } },
  pier: { paper: '#b9ad8e', wear: 0.65, draw(p) {
    p.say('PIER NINE', 26, 32, INK);
    p.rect(INK, 14, 46, 100, 2.4);
    p.say('NOTHING', 66, 27, RED);
    p.say('HAPPENS HERE', 92, 20, RED);
    p.say('FRIDAYS', 120, 19, INK);
    p.say('AT MIDNIGHT', 142, 19, INK);
  } },
  radios: { paper: PAPER, wear: 0.35, draw(p) {
    p.say('FOUND', 22, 31, RED);
    for (const [x, y, c] of [[16, 62, '#6a3f26'], [48, 50, '#7a4a2c'], [78, 60, '#5c3722']] as const) {
      p.rect(c, x, y, 38, 30);
      p.disc(c, x + 19, y + 2, 19, 9);
      p.rect('#d8b878', x + 5, y + 6, 17, 17);
      p.disc('#e8dcb8', x + 30, y + 10, 4);
      p.disc('#e8dcb8', x + 30, y + 20, 3);
    }
    p.say('40 RADIOS', 113, 25, INK);
    p.say('from one window', 139, 15, INK, TYPED);
  } },
  lawyer: { paper: '#e6e0cc', wear: 0.1, draw(p) {
    p.say('SAY', 34, 36, NAVY, SERIF);
    p.say('NOTHING', 66, 28, NAVY, SERIF);
    p.say('then say it to us', 93, 15, RED, SERIF, 'italic 400');
    p.rect(GOLD, 40, 108, 48, 1.6);
    p.say('WHITFIELD', 124, 17, NAVY, SERIF);
    p.say('& ASSOCIATES LLP', 142, 13, NAVY, SERIF);
    p.frame(GOLD, 5, 1.5);
  } },
  room: { paper: '#e4dab8', wear: 0.3, draw(p) {
    p.say('ROOM TO LET', 22, 26, INK);
    p.rect('#3a4a58', 44, 40, 40, 48);
    p.rect('#f0c46a', 47, 43, 34, 42);
    p.rect('#3a4a58', 62.5, 43, 3, 42);
    p.rect('#3a4a58', 47, 62, 34, 3);
    p.shape(RED, [[47, 43], [60, 43], [51, 85], [47, 85]]);
    p.shape(RED, [[81, 43], [68, 43], [77, 85], [81, 85]]);
    p.say('QUIET BY DAY', 108, 21, RED);
    p.strips('#e4dab8', [1, 2, 5]);
  } },
  painter: { paper: '#d8cfae', wear: 0.3, draw(p) {
    p.say('SIGN', 23, 29, INK);
    p.say('PAITNER', 53, 31, INK);
    p.stroke(RED, 3.4, [[14, 60], [114, 45]]);
    p.scrawl('painter', 72, 80, 22, RED, -0.08);
    p.say('WANTED', 109, 24, INK);
    p.say('MUST SPELL', 139, 24, TEAL);
  } },
  fog: { paper: '#e8e2cc', wear: 0.1, draw: p => herald(p, [['FOG', 60, 50], ['NOBODY', 101, 34], ['SAW IT', 137, 34]]) },
  denies: { paper: '#e6d488', wear: 0.1, draw: p => herald(p, [['COUNCIL', 56, 33], ['DENIES', 95, 38], ['IT', 135, 42]]) },
  paid: { paper: '#e4c9b4', wear: 0.1, draw: p => herald(p, [['MAN PAYS', 56, 30], ['BILL', 95, 48], ['ON TIME', 137, 31]]) },

  // ------------------------------------------------------------------ scraps of paper
  lostcat: { paper: '#e8e4d2', wear: 0.35, draw(p) {
    p.say('LOST CAT', 20, 25, INK, HAND);
    cat(p, 60, 58, 0.92, false);
    p.say('answers to', 96, 12, INK, HAND);
    p.say('“DEPOSIT”', 112, 16, RED, HAND);
  } },
  foundcat: { paper: '#d9e2c4', wear: 0.15, draw(p) {
    p.say('CAT FOUND', 19, 24, '#2c4a38', HAND);
    cat(p, 60, 64, 1.05, true);
    p.say('he lives here now', 108, 15, '#2c4a38', HAND);
  } },
  book: { paper: PAPER, wear: 0.4, torn: [2], draw(p) {
    p.say('LOST', 19, 26, INK, TYPED);
    p.g.save();
    p.g.translate(64, 62);
    p.g.rotate(0.14);
    p.rect('#efe6cc', -20, -24, 44, 50);
    p.rect('#16130f', -23, -27, 43, 52);
    p.rect(GOLD, -18, -22, 1.6, 42);
    p.rect(RED, 10, 25, 4, 11);
    p.g.restore();
    p.scrawl('mine', 22, 48, 15, '#2a3a8c', -0.3);
    p.scrawl('MINE', 103, 46, 15, RED, 0.2);
    p.scrawl('mine!', 26, 88, 14, '#2c5a3c', 0.16);
    p.scrawl('Mine.', 104, 86, 14, '#5a2a6a', -0.12);
    p.say('no questions', 112, 15, INK, TYPED);
  } },
  whistle: { paper: '#e2d3a4', wear: 0.3, draw(p) {
    p.say('CAN YOU', 20, 22, INK, HAND);
    p.say('WHISTLE?', 46, 26, RED, HAND);
    for (const x of [44, 78]) {
      p.disc(INK, x, 84, 6, 4.6);
      p.rect(INK, x + 4, 66, 2.4, 18);
    }
    p.shape(INK, [[48, 66], [84, 64], [84, 69], [48, 71]]);
    p.strips('#e2d3a4', [0, 3, 4, 6]);
  } },
  crypto: { paper: '#22303a', wear: 0.1, draw(p) {
    p.say('CRYPTO', 22, 28, GOLD);
    p.say('& COFFEE SUMMIT', 44, 16, '#e8e0cc');
    p.disc(GOLD, 44, 77, 20);
    p.ring('#8a6420', 44, 77, 15.5, 2);
    p.say('?', 78, 23, '#5a4016', SERIF, '700', 44);
    p.shape('#e8e0cc', [[72, 64], [104, 64], [100, 90], [76, 90]]);
    p.ring('#e8e0cc', 106, 75, 6, 3, -1.4, 1.4);
    p.disc('#3a1d14', 88, 65, 15, 3.4);
    p.say('CASH ONLY', 113, 22, '#e8e0cc');
  } },
  trumpet: { paper: '#e8e0c8', wear: 0.2, draw(p) {
    p.say('TRUMPET', 22, 27, INK, HAND);
    p.rect('#b98526', 18, 64, 74, 5);
    p.shape('#b98526', [[84, 63], [114, 50], [114, 83], [84, 70]]);
    p.ring('#b98526', 56, 72, 13, 4.5, 0, Math.PI);
    p.ring('#b98526', 56, 70, 13, 4.5, Math.PI, 0);
    for (const x of [48, 56, 64]) p.rect('#8a6018', x - 2, 52, 4, 20);
    p.rect('#8a6018', 13, 62, 6, 9);
    p.say('for sale. please.', 108, 16, RED, HAND);
  } },
  thanks: { paper: '#e9ccc4', wear: 0.1, draw(p) {
    p.say('Thank you,', 24, 26, '#5c1c30', SCRIPT, '400');
    p.say('V.', 54, 38, '#5c1c30', SCRIPT, '400');
    for (const s of [-1, 1]) p.shape('#b5344c', [[64 + s * 24, 90], [64 + s * 9, 80], [64, 84], [64, 89]]);
    p.shape('#b5344c', [[40, 91], [64, 92], [88, 91], [76, 102], [64, 105], [52, 102]]);
    p.stroke('#e9ccc4', 1.6, [[42, 91], [64, 89], [86, 91]]);
    for (let i = 0; i < 9; i++) p.stroke('rgba(233,204,196,0.7)', 0.9, [[47 + i * 4.3, 84], [46 + i * 4.5, 100]]);
  } },
  swim: { paper: '#cfdcd8', wear: 0.35, draw(p) {
    p.say('LEARN TO SWIM', 19, 22, '#1d4a5c');
    hat(p, 64, 66, 46, INK, RED);
    for (let k = 0; k < 3; k++) {
      p.g.strokeStyle = k ? '#2f7488' : '#1d4a5c';
      p.g.lineWidth = 3.4;
      p.g.beginPath();
      for (let x = 0; x <= 128; x += 4) p.g.lineTo(x, 76 + k * 9 + Math.sin(x / 8 + k * 2) * 2.6);
      p.g.stroke();
    }
    p.say('before you have to', 113, 15, RED, SERIF, 'italic 700');
  } },

  // ------------------------------------------------------------------ strips
  drains: { paper: GOLD, wear: 0.4, draw(p) {
    p.say('DRAINS', 30, 50, INK, SANS, '700', 88, 156);
    p.say('we find things', 63, 18, RED, SERIF, 'italic 700', 88, 150);
    // A pipe, and what came out of it.
    p.rect('#4a5558', 184, 10, 22, 34);
    p.rect('#4a5558', 184, 30, 46, 20);
    p.rect('#2f383a', 226, 25, 8, 30);
    p.rect('#2f383a', 180, 8, 30, 7);
    p.disc('#35606a', 241, 48, 4, 6);
    p.ring('#f0dca0', 238, 66, 5, 2.4);
    p.shape('#ffffff', [[235, 60], [241, 60], [238, 64]]);
  } },
  keys: { paper: '#8c2c22', wear: 0.35, draw(p) {
    p.ring('#f0e2b8', 32, 40, 15, 8);
    p.rect('#f0e2b8', 46, 36, 50, 8);
    p.rect('#f0e2b8', 76, 42, 6, 14);
    p.rect('#f0e2b8', 88, 42, 6, 10);
    p.say('KEYS CUT', 31, 44, '#f0e2b8', SANS, '700', 176, 140);
    p.say('ANY DOOR', 62, 20, GOLD, SANS, '700', 176, 140);
  } },
  movers: { paper: '#1c2740', wear: 0.3, draw(p) {
    p.disc('#ece0b4', 232, 18, 10);
    p.disc('#1c2740', 227, 15, 9);
    p.rect('#0e1422', 0, 66, 256, 14);
    p.rect('#c9b98e', 160, 26, 48, 36);
    p.shape('#c9b98e', [[208, 36], [224, 38], [232, 50], [232, 62], [208, 62]]);
    p.shape('#1c2740', [[212, 40], [221, 41], [227, 50], [212, 50]]);
    for (const x of [174, 220]) {
      p.disc('#0a0d16', x, 63, 8);
      p.disc('#8a8064', x, 63, 3);
    }
    for (const y of [34, 44, 54]) p.rect('#8a93a8', 142 - (y % 4) * 2, y, 12, 2);
    p.say('MOVING?', 26, 38, '#ece0b4', SANS, '700', 72, 124);
    p.say('TONIGHT?', 54, 24, GOLD, SANS, '700', 72, 124);
  } },
  papers: { paper: '#e6e4d8', wear: 0.5, draw(p) {
    p.say('PAPERS', 29, 46, INK, SANS, '700', 78, 136);
    p.say('ALL KINDS', 62, 22, RED, SANS, '700', 78, 136);
    p.rect('#c9d2c0', 166, 9, 76, 48);
    p.g.strokeStyle = '#51704f';
    p.g.lineWidth = 2;
    p.g.strokeRect(169, 12, 70, 42);
    p.say('DIPLOMER', 23, 13, '#2c4a38', SERIF, '700', 204, 62);
    for (const y of [32, 38]) p.rect('#7f8f7c', 178, y, 52, 1.6);
    p.disc(RED, 228, 46, 6);
    p.say('555-0142', 69, 14, INK, TYPED, '700', 204, 76);
  } },
  boiler: { paper: PAPER, wear: 0.4, torn: [1], draw(p) {
    p.say('BOILER FIXED ON', 21, 27, INK, TYPED, '700', 122, 210);
    ['MONDAY', 'TUESDAY', 'FRIDAY'].forEach((s, i) => {
      const x = 48 + i * 80;
      p.say(s, 47, 20, INK, SANS, '700', x, 68);
      p.stroke(RED, 3, [[x - 33, 52 - i * 2], [x + 33, 42 + i * 3]]);
    });
    p.scrawl('soon', 128, 67, 18, '#2a3a8c', -0.04);
  } },
  washer: { paper: '#dfe6e2', wear: 0.2, draw(p) {
    p.rect('#f7f7f0', 12, 9, 52, 62);
    p.g.strokeStyle = '#5a6468';
    p.g.lineWidth = 2;
    p.g.strokeRect(12, 9, 52, 62);
    p.rect('#5a6468', 12, 20, 52, 2);
    for (const x of [20, 28]) p.disc('#5a6468', x, 15, 2.4);
    p.disc('#5a6468', 38, 46, 19);
    p.disc('#9cc0c8', 38, 46, 15);
    p.shape(RED, [[34, 35], [42, 35], [42, 47], [52, 51], [50, 57], [35, 54]]);
    // It shakes.
    for (const [x, k] of [[7, -1], [70, 1]]) for (const y of [24, 40, 56]) p.stroke('#5a6468', 1.8, [[x, y - 5], [x + k * 2.4, y], [x, y + 5]]);
    p.say('WASHER FOR SALE', 27, 30, '#1d3a44', SANS, '700', 164, 168);
    p.say('works. shakes. 1 sock.', 58, 18, RED, HAND, '700', 164, 168);
  } },
  piano: { paper: '#e8dcc0', wear: 0.3, draw(p) {
    p.say('PIANO LESSONS', 21, 32, '#3c1c24', SERIF, '700', 128, 236);
    p.rect('#1a1616', 0, 41, 256, 39);
    for (let i = 0; i < 16; i++) p.rect('#f6f0de', i * 16 + 0.8, 43, 14.4, 37);
    for (let i = 0; i < 15; i++) if (![2, 6, 9, 13].includes(i)) p.rect('#1a1616', i * 16 + 11, 43, 10, 20);
    p.rect(RED, 6 * 16 + 0.8, 43, 14.4, 37);
    p.say('!', 63, 22, '#f6f0de', SANS, '700', 104, 12);
  } },
  knives: { paper: TEAL, wear: 0.35, draw(p) {
    p.shape('#dfe4de', [[14, 40], [108, 26], [112, 40], [108, 47], [60, 48]]);
    p.shape('#f4f6f0', [[14, 40], [60, 48], [108, 47], [110, 43]]);
    p.rect('#7a4a2c', 110, 27, 34, 17);
    for (const x of [118, 127, 136]) p.disc(GOLD, x, 35.5, 2);
    p.stroke('#f0e2b8', 1.8, [[20, 20], [24, 28]]);
    p.stroke('#f0e2b8', 1.8, [[10, 24], [17, 31]]);
    p.say('KNIVES', 24, 34, '#f0e2b8', SANS, '700', 202, 96);
    p.say('SHARPENED', 48, 21, '#f0e2b8', SANS, '700', 202, 96);
    p.say('listen for the bell', 66, 15, GOLD, SERIF, 'italic 400', 128, 220);
  } },
  rats: { paper: '#d9cfa8', wear: 0.5, torn: [3], draw(p) {
    p.say('RATS?', 33, 54, RED, SANS, '700', 66, 112);
    p.say('we know them', 66, 16, INK, SERIF, 'italic 700', 70, 108);
    // He has been to the barber.
    const c = '#3d3836';
    p.disc(c, 180, 46, 32, 18);
    p.shape(c, [[202, 34], [236, 46], [234, 52], [204, 60]]);
    for (const [x, y] of [[204, 30], [196, 28]]) p.disc(c, x, y, 7);
    p.disc('#c98a86', 204, 30, 4);
    p.disc('#ffffff', 218, 43, 2.8);
    p.disc(INK, 219, 43, 1.5);
    p.disc('#c98a86', 237, 48, 3);
    p.stroke('#b5807c', 3.4, [[150, 52], [136, 60], [130, 48], [122, 54]]);
    for (const x of [166, 178, 196]) p.rect(c, x, 60, 5, 8);
    for (const y of [-3, 2, 7]) p.stroke('#cfc6ae', 1, [[231, 50], [248, 48 + y]]);
    hat(p, 199, 24, 34, INK, RED);
  } },
  soup: { paper: '#c9702e', wear: 0.25, draw(p) {
    p.say('SOUP AT 6', 30, 46, '#f6e8c4', SANS, '700', 90, 158);
    p.say('back door. come as you are.', 62, 18, '#3a1c14', SERIF, 'italic 700', 90, 162);
    p.shape('#f2e9d4', [[182, 40], [246, 40], [236, 62], [226, 68], [202, 68], [192, 62]]);
    p.disc('#f2e9d4', 214, 40, 33, 6);
    p.disc('#8c3a1c', 214, 40, 28, 4);
    for (const x of [202, 214, 226]) p.stroke('rgba(246,232,196,0.85)', 2.6, [[x, 32], [x - 4, 25], [x + 4, 18], [x, 11]]);
  } },
  party: { paper: '#e9dcb4', wear: 0.15, draw(p) {
    p.stroke(INK, 1.4, [[0, 5], [64, 13], [128, 15], [192, 13], [256, 5]]);
    for (let i = 0; i < 13; i++) {
      const x = 8 + i * 20, y = 5 + 10 * Math.sin((x / 256) * Math.PI);
      p.shape([RED, '#2f6d6a', GOLD, NAVY][i % 4], [[x - 7, y], [x + 7, y], [x, y + 14]]);
    }
    p.say('YARD PARTY', 43, 33, RED, SANS, '700', 104, 176);
    p.say('SATURDAY · BRING A CHAIR', 67, 16, INK, SANS, '700', 104, 186);
    for (const [a, b, c, d] of [[212, 34, 4, 38], [212, 52, 26, 5], [234, 52, 4, 22], [212, 34, 4, 20]]) p.rect('#7a4a2c', a, b, c, d);
    p.rect('#7a4a2c', 206, 34, 4, 20);
    p.rect('#7a4a2c', 206, 36, 10, 4);
  } },
  bread: { paper: '#efe2bd', wear: 0.25, draw(p) {
    p.disc('#8a4f22', 52, 43, 42, 21);
    p.disc('#b9752f', 52, 39, 39, 17);
    for (const x of [30, 48, 66]) p.stroke('#f0d8a0', 4, [[x, 48], [x + 10, 29]]);
    p.say('BREAD', 27, 42, '#5a2e14', SERIF, '700', 174, 140);
    p.say('5 A.M. · BACK DOOR', 60, 21, RED, SANS, '700', 174, 144);
  } },
  finder: { paper: '#191719', wear: 0.3, draw(p) {
    p.ring(GOLD, 38, 34, 21, 5);
    p.stroke(GOLD, 8, [[54, 51], [68, 67]]);
    p.disc('#efe6cc', 38, 34, 15, 9);
    p.disc('#35606a', 38, 34, 7);
    p.disc(INK, 38, 34, 3.4);
    p.say('WE FIND PEOPLE', 27, 34, '#efe6cc', SANS, '700', 162, 166);
    p.say('KESSLER · private inquiries', 57, 17, GOLD, SERIF, 'italic 700', 162, 166);
    p.frame(GOLD, 4, 1.4);
  } },
  ballgames: { wear: 0.5, draw(p) {
    p.say('NO BALL GAMES', 27, 45, '#e4dcc6', SANS, '700', 128, 246);
    p.scrawl('3 – 2', 178, 63, 24, '#f2c9c0', -0.05);
    for (let i = 0; i < 4; i++) p.stroke('#f2c9c0', 2.2, [[54 + i * 7, 54], [52 + i * 7, 70]]);
    p.stroke('#f2c9c0', 2.2, [[48, 67], [80, 57]]);
  } },
  parking: { wear: 0.45, draw(p) {
    p.say('NO PARKING', 28, 50, '#e8e2d0', SANS, '700', 128, 246);
    p.scrawl('it broke down, Walter', 128, 65, 19, '#f0cf6a', -0.02, 196);
  } },
  mama: { wear: 0.35, draw(p) {
    p.say('MAMA, I’M AT DOT’S', 26, 30, '#efe9da', HAND, '700', 128, 244);
    p.say('no, you are not.', 62, 19, '#f0b8c4', SCRIPT, '400', 164, 150);
    p.stroke('#f0b8c4', 2, [[112, 72], [216, 71]]);
  } },

  // ------------------------------------------------------------------ labels
  bins: { paper: '#d3d8c4', wear: 0.35, draw(p) {
    p.rect('#4a5a52', 12, 20, 26, 34);
    p.rect('#37443e', 9, 14, 32, 6);
    p.rect('#37443e', 20, 10, 10, 4);
    for (const x of [18, 25, 32]) p.rect('#37443e', x, 25, 2, 24);
    p.say('BINS:', 20, 24, INK, SANS, '700', 84, 76);
    p.say('THURSDAY', 45, 22, RED, SANS, '700', 84, 78);
  } },
  mop: { paper: '#eee6cc', wear: 0.1, draw(p) {
    mop(p, 106, 48, 0.2);
    p.say('WHO HAS', 20, 19, INK, HAND, '700', 50, 84);
    p.say('MY MOP?', 44, 21, RED, HAND, '700', 50, 84);
  } },
  hasmop: { paper: '#cfe0e4', wear: 0.1, draw(p) {
    p.say('I HAVE', 18, 19, '#22395a', HAND, '700', 62, 108);
    p.say('THE MOP.', 42, 23, '#22395a', HAND, '700', 64, 114);
    p.stroke('#22395a', 2, [[24, 57], [104, 55]]);
  } },
  mopback: { paper: '#ecd2c4', wear: 0.1, draw(p) {
    mop(p, 20, 46, -0.2);
    for (const [x, y] of [[10, 60], [22, 61], [33, 58]]) p.disc('#3f6f9c', x, y, 2, 2.8);
    p.say('RETURNED.', 22, 20, INK, HAND, '700', 80, 86);
    p.say('WET.', 46, 23, '#3f6f9c', HAND, '700', 80, 80);
  } },
  asleep: { paper: '#26304a', wear: 0.2, draw(p) {
    p.disc('#ece0b4', 24, 30, 15);
    p.disc('#26304a', 31, 25, 13);
    p.say('QUIET', 21, 27, '#ece0b4', SANS, '700', 84, 76);
    p.say('night shift asleep', 46, 15, '#ece0b4', SERIF, 'italic 400', 82, 82);
  } },
  dog: { paper: '#c8372a', wear: 0.4, draw(p) {
    p.say('BEWARE', 18, 26, '#f4ead0', SANS, '700', 64, 114);
    p.say('OF THE DOG', 38, 18, '#f4ead0', SANS, '700', 64, 114);
    p.rect('#f4ead0', 8, 48, 112, 13);
    p.scrawl('he is asleep', 64, 55, 12, '#2a3a8c', -0.02);
  } },
  bell: { paper: '#e6dfc6', wear: 0.25, draw(p) {
    p.disc('#8a8064', 20, 32, 12);
    p.disc('#2c2824', 20, 32, 5);
    p.stroke(RED, 4, [[8, 20], [32, 44]]);
    p.say('BELL BROKEN', 19, 18, INK, SANS, '700', 80, 84);
    p.say('SHOUT', 43, 26, RED, HAND, '700', 80, 84);
  } },
  eggs: { paper: '#d9b75c', wear: 0.2, draw(p) {
    for (const [x, c] of [[18, '#f7efe0'], [34, '#e4c3a0'], [50, '#f7efe0']] as const) p.disc(c, x, 26, 8, 11);
    p.shape('#6a4226', [[6, 32], [62, 32], [56, 50], [12, 50]]);
    for (const y of [38, 44]) p.rect('#8a5a34', 10, y, 48, 1.6);
    p.say('EGGS', 24, 30, '#4a2414', SANS, '700', 94, 56);
    p.say('ring twice', 48, 13, '#4a2414', SERIF, 'italic 700', 94, 58);
  } },
  haircut: { paper: '#e4e6da', wear: 0.2, draw(p) {
    for (const s of [-1, 1]) {
      p.ring(RED, 18, 32 + s * 12, 6.5, 3.4);
      p.stroke('#5a6468', 4, [[23, 32 + s * 8], [48, 32 - s * 9]]);
    }
    p.say('HAIRCUTS', 20, 21, INK, SANS, '700', 88, 72);
    p.say('$2', 45, 28, RED, SANS, '700', 88, 70);
  } },
  stolen: { paper: '#ece6d4', wear: 0.2, draw(p) {
    p.say('STOLEN', 14, 23, RED, SANS, '700', 64, 110);
    bicycle(p, 62, 48, 10, RED);
  } },
  bike: { paper: '#bcd0b4', wear: 0.05, draw(p) {
    bicycle(p, 34, 36, 11, RED);
    p.say('FOR', 18, 20, INK, HAND, '700', 98, 50);
    p.say('SALE', 43, 22, INK, HAND, '700', 98, 52);
  } },
  hungry: { paper: '#e8e0c4', wear: 0.2, draw(p) {
    cat(p, 24, 30, 0.82, true);
    p.say('DO NOT', 20, 22, RED, SANS, '700', 88, 70);
    p.say('FEED HIM', 44, 22, RED, SANS, '700', 88, 72);
  } },
  stairs: { paper: '#d4c9a6', wear: 0.3, draw(p) {
    p.shape('#4e4438', [[8, 56], [8, 46], [18, 46], [18, 36], [28, 36], [28, 26], [38, 26], [38, 16], [48, 16], [48, 56]]);
    p.say('STAIRS:', 20, 19, INK, SANS, '700', 88, 70);
    p.say('2A', 43, 25, RED, HAND, '700', 69, 34);
    p.say('again', 48, 12, '#2a3a8c', HAND, '700', 107, 34);
  } },
  call: { paper: '#efe9dc', wear: 0.1, draw(p) {
    p.say('CALL YOUR', 20, 22, '#22395a', SANS, '700', 64, 112);
    p.say('MOTHER', 45, 30, RED, SANS, '700', 64, 112);
  } },
  sweethearts: { wear: 0.35, draw(p) {
    const c = '#f3dcd8';
    p.g.strokeStyle = c;
    p.g.lineWidth = 3.4;
    p.g.beginPath();
    p.g.moveTo(64, 60);
    p.g.bezierCurveTo(4, 34, 20, -6, 64, 14);
    p.g.bezierCurveTo(108, -6, 124, 34, 64, 60);
    p.g.stroke();
    p.say('J + R', 30, 26, c, HAND, '700', 64, 62);
    // Put back more firmly each time.
    p.say('R', 30, 28, '#f0a8a8', HAND, '700', 83, 30);
  } },
  vwashere: { wear: 0.4, draw(p) {
    p.say('V. WAS HERE', 22, 30, '#ebe4d2', SANS, '700', 64, 120);
    p.scrawl('when?', 88, 49, 17, '#f0cf6a', -0.08);
  } },
};

/** Painted or chalked on the wall, rather than printed on something stuck to it. */
export const isPainted = (id: BillId) => !ART[id].paper;

/** Weather and bricks have had some of the paint. */
function flake(g: CanvasRenderingContext2D, w: number, h: number, wear: number, rng: Rng) {
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < wear * w * 1.5; i++) g.fillRect(rng.range(0, w), rng.range(0, h), rng.range(0.6, 3.2), rng.range(0.5, 1.8));
}

/** Brickwork behind what's there already, for the close-up of something painted on it. */
function bricks(g: CanvasRenderingContext2D, w: number, h: number, rng: Rng) {
  g.globalCompositeOperation = 'destination-over';
  for (let y = 0, row = 0; y < h; y += 9, row++) for (let x = row % 2 ? -11 : 0; x < w; x += 22) {
    const k = rng.range(0.82, 1.1);
    g.fillStyle = `rgb(${104 * k},${50 * k},${40 * k})`;
    g.fillRect(x, y, 20.8, 7.8);
  }
  g.fillStyle = '#332522';
  g.fillRect(0, 0, w, h);
}

/** A sheet of paper with rough edges, and any torn corners missing. */
function sheet(w: number, h: number, rng: Rng, torn: readonly number[]): P[] {
  const corners: P[] = [[1.5, 1.5], [w - 1.5, 1.5], [w - 1.5, h - 1.5], [1.5, h - 1.5]];
  const out: P[] = [];
  corners.forEach((c, i) => {
    const prev = corners[(i + 3) % 4], next = corners[(i + 1) % 4];
    const toward = (q: P, d: number): P => {
      const l = Math.hypot(q[0] - c[0], q[1] - c[1]);
      return [c[0] + ((q[0] - c[0]) * d) / l, c[1] + ((q[1] - c[1]) * d) / l];
    };
    if (torn.includes(i)) {
      const a = toward(prev, rng.range(17, 27)), b = toward(next, rng.range(17, 27));
      for (let k = 0; k <= 6; k++) {
        const t = k / 6, j = k % 6 ? rng.range(-2.6, 2.6) : 0;
        out.push([a[0] + (b[0] - a[0]) * t + j, a[1] + (b[1] - a[1]) * t + j]);
      }
    } else out.push(c);
    const l = Math.hypot(next[0] - c[0], next[1] - c[1]);
    for (let d = 32; d < l - 30; d += rng.range(12, 22)) {
      const q = toward(next, d), j = rng.range(0, 1);
      out.push(i % 2 ? [q[0] + (i === 1 ? -j : j), q[1]] : [q[0], q[1] + (i === 0 ? j : -j)]);
    }
  });
  return out;
}

/**
 * Paints a bill with its top left corner at the context's origin, in its atlas pixels. What's
 * painted straight on a wall has nothing behind it, unless `wall` asks for some brick.
 */
export function drawBill(g: CanvasRenderingContext2D, id: BillId, wall = false) {
  const art = ART[id], [w, h] = billSize(id);
  const rng = new Rng(5200 + BILL_IDS.indexOf(id) * 17);
  g.save();
  g.beginPath();
  if (art.paper) for (const [x, y] of sheet(w, h, rng, art.torn ?? [])) g.lineTo(x, y);
  else g.rect(0, 0, w, h);
  g.clip();
  if (art.paper) {
    g.fillStyle = art.paper;
    g.fillRect(0, 0, w, h);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineCap = g.lineJoin = 'round';
  art.draw(new Pen(g, w, h, rng));

  const k = art.wear;
  if (!art.paper) {
    flake(g, w, h, k, rng);
    if (wall) bricks(g, w, h, rng);
    g.restore();
    return;
  }
  // Folds (a label is too small to have been folded), paste showing through, rain, and the grime
  // that rises off a street.
  const shape = BILLS[id].shape, across = shape === 'label' ? [] : shape === 'strip' ? [1 / 3, 2 / 3] : [0.5], down = h > 100 ? [0.5] : [];
  for (const [tint, d] of [[`rgba(255,250,235,${0.1 + k * 0.1})`, -1], [`rgba(20,16,14,${0.1 + k * 0.12})`, 0]] as const) {
    g.fillStyle = tint;
    for (const a of down) g.fillRect(0, Math.round(h * a) + d, w, 1);
    for (const a of across) g.fillRect(Math.round(w * a) + d, 0, 1, h);
  }
  for (let i = 0; i < k * 9; i++) {
    g.fillStyle = `rgba(74,52,30,${rng.range(0.05, 0.14)})`;
    g.beginPath();
    g.ellipse(rng.range(0, w), rng.range(0, h), rng.range(6, 26), rng.range(4, 15), rng.range(0, 3), 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < k * 7; i++) {
    g.fillStyle = `rgba(60,42,26,${rng.range(0.08, 0.2)})`;
    g.fillRect(rng.range(0, w), rng.range(0, h * 0.4), rng.range(0.7, 2), rng.range(h * 0.2, h * 0.6));
  }
  for (let i = 0; i < k * 46; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(236,228,206,0.4)' : 'rgba(34,28,24,0.32)';
    g.fillRect(rng.range(0, w), rng.range(0, h), rng.range(0.8, 3), rng.range(0.8, 2));
  }
  const foot = g.createLinearGradient(0, h * 0.4, 0, h);
  foot.addColorStop(0, 'rgba(0,0,0,0)');
  foot.addColorStop(1, `rgba(0,0,0,${0.08 + k * 0.22})`);
  g.fillStyle = foot;
  g.fillRect(0, 0, w, h);
  g.restore();
}

/** Paints every bill into the sign atlas, its first row at `top`. */
export function paintBills(g: CanvasRenderingContext2D, top: number) {
  for (const id of BILL_IDS) {
    const [x, y] = billCell(id);
    g.save();
    g.translate(x, top + y);
    drawBill(g, id);
    g.restore();
  }
}
