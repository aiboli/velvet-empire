import * as THREE from 'three';
import { Geo, type UV4, type V3 } from '../kit/geo';
import { litTextureMaterial, tags, type LightTag } from './light';
import type { Face } from './parts';

/**
 * The lettering of the station, the hotel, City Hall and the café, on one atlas and in one draw.
 * Like every sign in Rustport it's part of the architecture and stays in English; what the player
 * reads about these places (ui/streetLabels.ts) is translated.
 */

type Pen = CanvasRenderingContext2D;
type Cell = readonly [w: number, h: number, draw: (g: Pen, w: number, h: number) => void];

const IVORY = '#f7ead0', GOLD = '#e0b566', INK = '#221d1a', NAVY = '#16304f', GREEN = '#143c37', MAROON = '#5c1f1f', CREAM = '#e9dcbd';
const SERIF = 'Georgia, "Times New Roman", serif', SANS = '"Arial Narrow", Arial, sans-serif', BLACK = '"Arial Black", Arial, sans-serif', SCRIPT = '"Brush Script MT", "Segoe Script", "Snell Roundhand", cursive', CHALK = '"Segoe Print", "Comic Sans MS", cursive';

const say = (g: Pen, text: string, x: number, y: number, px: number, color: string, font = SERIF, weight = 'bold', fit = 9999) => {
  g.font = `${weight} ${px}px ${font}`;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x, y, fit);
};

/** An enamelled board with a lined border. */
const enamel = (text: string, w: number, h: number, bg: string, fg: string, font = SERIF): Cell => [w, h, g => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = fg;
  g.lineWidth = Math.max(2, h * 0.035);
  g.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16);
  say(g, text, w / 2, h * 0.535, h * 0.6, fg, font, 'bold', w - h * 0.5);
}];

/** Bent glass tube: a thick line of colour with a paler, hotter core. */
const hot = (color: string) => `color-mix(in srgb, ${color} 55%, #fff4e4)`;
function tube(g: Pen, color: string, wide: number, path: () => void) {
  g.lineJoin = g.lineCap = 'round';
  for (const [c, k] of [['#1a1013', 1.7], [color, 1], [hot(color), 0.3]] as const) {
    g.strokeStyle = c;
    g.lineWidth = wide * k;
    g.beginPath();
    path();
    g.stroke();
  }
}
const neon = (g: Pen, text: string, x: number, y: number, px: number, color: string, font: string, weight = 'bold', fit = 9999) => {
  g.font = `${weight} ${px}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  for (const [c, k] of [['#1a1013', 0.2], [color, 0.115], [hot(color), 0.03]] as const) {
    g.strokeStyle = c;
    g.lineWidth = px * k;
    g.strokeText(text, x, y, fit);
  }
};

function anchor(g: Pen, cx: number, y0: number, h: number) {
  const w = h * 0.36;
  g.moveTo(cx + h * 0.075, y0 + h * 0.08);
  g.arc(cx, y0 + h * 0.08, h * 0.075, 0, Math.PI * 2);
  g.moveTo(cx, y0 + h * 0.155);
  g.lineTo(cx, y0 + h * 0.96);
  g.moveTo(cx - w * 0.62, y0 + h * 0.27);
  g.lineTo(cx + w * 0.62, y0 + h * 0.27);
  g.moveTo(cx - w, y0 + h * 0.62);
  g.quadraticCurveTo(cx - w * 0.9, y0 + h * 0.94, cx, y0 + h * 0.96);
  g.quadraticCurveTo(cx + w * 0.9, y0 + h * 0.94, cx + w, y0 + h * 0.62);
  for (const s of [-1, 1]) {
    g.moveTo(cx + s * w * 1.24, y0 + h * 0.73);
    g.lineTo(cx + s * w, y0 + h * 0.6);
    g.lineTo(cx + s * w * 0.72, y0 + h * 0.75);
  }
}

/** Words round a circle, reading clockwise from `from` (radians, 0 = the top). */
function ring(g: Pen, text: string, cx: number, cy: number, r: number, from: number, to: number, px: number, color: string, under = false) {
  [...text].forEach((c, i, all) => {
    const a = from + ((to - from) * i) / Math.max(1, all.length - 1);
    g.save();
    g.translate(cx + Math.sin(a) * r, cy - Math.cos(a) * r);
    g.rotate(under ? a + Math.PI : a);
    say(g, c, 0, 0, px, color);
    g.restore();
  });
}

/** Tonight's trains. The last one is the one that matters. */
const TRAINS: readonly (readonly [string, string, string, string])[] = [
  ['6:10', 'MILL CITY', '1', 'ON TIME'], ['7:35', 'HARBOR HILL', '1', 'LATE'], ['9:20', 'CAPITAL CITY', '1', 'LATER'],
  ['10:40', 'THE COAST', '1', 'ASK'], ['11:52', 'LAST TRAIN OUT', '1', 'ON TIME'],
];

const CELLS = {
  // ------------------------------------------------------------------ Union Station
  union: [1024, 150, (g, w, h) => {
    g.lineJoin = 'round';
    g.font = `900 124px ${BLACK}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.strokeStyle = '#6d231c';
    g.lineWidth = 18;
    g.strokeText('UNION STATION', w / 2, h * 0.53, w - 24);
    g.fillStyle = '#ffe0ae';
    g.fillText('UNION STATION', w / 2, h * 0.53, w - 24);
  }],
  since: [768, 64, (g, w, h) => {
    g.fillStyle = '#b3a587';
    g.fillRect(0, 0, w, h);
    say(g, 'ALL  LINES  END  HERE  ·  MCMXI', w / 2, h * 0.54, 40, '#43382b', SERIF, 'bold', w - 30);
  }],
  trains: [104, 480, (g, w, h) => {
    g.fillStyle = '#1c2226';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b98a4c';
    g.lineWidth = 5;
    g.strokeRect(6, 6, w - 12, h - 12);
    [...'TRAINS'].forEach((c, i) => neon(g, c, w / 2, 48 + i * 76, 70, '#ff3a2c', SANS));
  }],
  departures: [512, 320, (g, w, h) => {
    g.fillStyle = '#12171a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#23423c';
    g.fillRect(0, 0, w, 56);
    say(g, 'DEPARTURES', w / 2, 30, 40, IVORY, SANS);
    TRAINS.forEach((row, i) => {
      const y = 84 + i * 50, last = i === TRAINS.length - 1, c = last ? '#ffb23e' : '#f2e6c6';
      for (let x = 10; x < w - 20; x += 25) {
        g.fillStyle = (x / 25 | 0) % 2 ? '#1f2629' : '#1a2124';
        g.fillRect(x, y - 19, 23, 38);
      }
      g.font = `bold 33px ${SANS}`;
      g.textBaseline = 'middle';
      g.fillStyle = c;
      g.textAlign = 'right';
      g.fillText(row[0], 96, y);
      g.textAlign = 'left';
      g.fillText(row[1], 116, y, 226);
      g.fillText(row[3], 372, y, 126);
      g.fillStyle = '#0c1012';
      g.fillRect(0, y - 1, w, 2);
    });
  }],
  luggage: enamel('LEFT LUGGAGE', 400, 64, NAVY, IVORY, SANS),
  tickets: enamel('TICKETS', 256, 64, NAVY, IVORY, SANS),
  waiting: enamel('WAITING ROOM', 400, 64, NAVY, IVORY, SANS),
  totrains: enamel('TO ALL TRAINS', 400, 60, MAROON, IVORY, SANS),
  lunch: [448, 104, g => {
    neon(g, 'LUNCH ROOM', 224, 54, 74, '#2fd6cf', SANS, 'bold', 424);
  }],
  rustport: [512, 88, (g, w, h) => {
    g.fillStyle = '#d9cfb4';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#7c2b24';
    g.fillRect(0, 0, w, 10);
    g.fillRect(0, h - 10, w, 10);
    say(g, 'RUSTPORT', w / 2, h * 0.53, 62, INK, BLACK, '900', w - 40);
  }],
  taxi: [192, 72, (g, w, h) => {
    g.fillStyle = '#f0b429';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 24; i++) {
      g.fillStyle = INK;
      g.fillRect(i * 8 + (i % 2) * 0, (i % 2) * 5, 8, 5);
      g.fillRect(i * 8, h - 10 + (i % 2) * 5, 8, 5);
    }
    say(g, 'TAXI', w / 2, h * 0.54, 50, INK, BLACK, '900', w - 20);
  }],
  flowers: enamel('FLOWERS', 256, 60, GREEN, '#f5d7c8'),
  shine: enamel('SHOE SHINE 25¢', 300, 60, MAROON, IVORY, SANS),
  chestnuts: enamel('HOT CHESTNUTS', 300, 60, '#8e3a24', '#ffe7b4', SANS),
  phones: enamel('TELEPHONES', 320, 60, NAVY, IVORY, SANS),
  clock: enamel('MEET UNDER THE CLOCK', 420, 48, GREEN, GOLD),
  prophet: [160, 224, (g, w, h) => {
    g.fillStyle = CREAM;
    g.fillRect(0, 0, w, h);
    ['THE END', 'OF THE LINE', 'IS NEAR'].forEach((t, i) => say(g, t, w / 2, 40 + i * 42, 31, '#8b2a20', CHALK, 'bold', w - 14));
    say(g, '(mind the gap)', w / 2, 178, 18, INK, CHALK, 'bold', w - 18);
  }],

  // ------------------------------------------------------------------ Rustport House
  house: [1024, 250, (g, w) => {
    neon(g, 'Rustport House', w / 2, 116, 196, '#ff3226', SCRIPT, 'bold', w - 50);
    tube(g, '#ff3226', 13, () => {
      g.moveTo(170, 214);
      g.quadraticCurveTo(w / 2, 250, w - 130, 196);
    });
  }],
  houseName: [768, 72, (g, w, h) => {
    g.fillStyle = '#3c1518';
    g.fillRect(0, 0, w, h);
    say(g, 'R U S T P O R T   H O U S E', w / 2, h * 0.54, 46, '#ffd98c', SERIF, 'bold', w - 40);
  }],
  crest: [192, 192, (g, w) => {
    g.fillStyle = '#6a1c22';
    g.beginPath();
    g.arc(w / 2, w / 2, 92, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = GOLD;
    g.lineWidth = 7;
    g.beginPath();
    g.arc(w / 2, w / 2, 84, 0, Math.PI * 2);
    g.stroke();
    say(g, 'RH', w / 2, w / 2 + 12, 84, GOLD, SERIF, 'bold');
    g.fillStyle = GOLD;
    g.beginPath();
    for (const [x, y] of [[62, 52], [66, 30], [80, 44], [96, 24], [112, 44], [126, 30], [130, 52]]) g.lineTo(x, y);
    g.fill();
  }],
  palm: enamel('THE PALM COURT', 420, 60, GREEN, GOLD),
  service: [256, 96, (g, w, h) => {
    g.fillStyle = '#d8ceb4';
    g.fillRect(0, 0, w, h);
    say(g, 'SERVICE', w / 2, 30, 34, INK, SANS);
    say(g, 'You have seen nothing.', w / 2, 70, 20, '#7a2a22', SERIF, 'italic bold', w - 16);
  }],

  // ------------------------------------------------------------------ City Hall
  cityhall: [1024, 110, (g, w, h) => {
    g.fillStyle = '#c3b595';
    g.fillRect(0, 0, w, h);
    say(g, 'C I T Y   H A L L', w / 2 + 3, h * 0.55 + 3, 84, '#e9ddc0');
    say(g, 'C I T Y   H A L L', w / 2, h * 0.55, 84, '#4b3b28');
  }],
  people: [900, 48, (g, w, h) => {
    g.fillStyle = '#b9ab8c';
    g.fillRect(0, 0, w, h);
    say(g, 'ERECTED BY THE PEOPLE  ·  INVOICED TO THE PEOPLE', w / 2, h * 0.54, 30, '#4b3b28', SERIF, 'bold', w - 30);
  }],
  seal: [256, 256, (g, w) => {
    const c = w / 2;
    g.fillStyle = '#1d3f3a';
    g.beginPath();
    g.arc(c, c, 124, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = GOLD;
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      g.beginPath();
      g.arc(c + Math.cos(a) * 115, c + Math.sin(a) * 115, 5, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = GOLD;
    g.lineWidth = 4;
    for (const r of [106, 74]) {
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.stroke();
    }
    ring(g, 'CITY OF RUSTPORT', c, c, 90, -1.5, 1.5, 23, GOLD);
    ring(g, 'FERRUM ET NEBULA', c, c, 90, 4.2, 2.08, 18, GOLD, true);
    g.strokeStyle = IVORY;
    g.lineWidth = 9;
    g.lineJoin = g.lineCap = 'round';
    g.beginPath();
    anchor(g, c, c - 56, 112);
    g.stroke();
  }],
  records: enamel('HALL OF RECORDS', 512, 64, '#26302e', GOLD),
  hours: [224, 288, (g, w, h) => {
    g.fillStyle = '#e4d8b9';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d3f3a';
    g.fillRect(0, 0, w, 50);
    say(g, 'PUBLIC NOTICES', w / 2, 27, 23, IVORY, SANS, 'bold', w - 16);
    ['Open 10 to 12, and 2 to 3.', 'Permits: window 1', 'Complaints: window 9', '(there is no window 9)', 'The fog is not a', 'municipal responsibility.'].forEach((t, i) => say(g, t, w / 2, 80 + i * 33, 19, i === 3 ? '#8b2a20' : INK, SERIF, i === 3 ? 'italic bold' : 'bold', w - 16));
  }],
  money: [192, 144, (g, w, h) => {
    g.fillStyle = '#efe6cf';
    g.fillRect(0, 0, w, h);
    ['WHERE', 'DID THE', 'MONEY GO?'].forEach((t, i) => say(g, t, w / 2, 30 + i * 42, 36, i < 2 ? INK : '#a32b20', CHALK, 'bold', w - 12));
  }],
  fogtax: [192, 144, (g, w, h) => {
    g.fillStyle = '#e6d6a8';
    g.fillRect(0, 0, w, h);
    ['NO TAX', 'ON FOG'].forEach((t, i) => say(g, t, w / 2, 46 + i * 54, 44, i ? NAVY : INK, CHALK, 'bold', w - 12));
  }],
  wet: [96, 128, (g, w, h) => {
    g.fillStyle = '#e8b93a';
    g.fillRect(0, 0, w, h);
    say(g, 'RESERVED', w / 2, 32, 20, INK, SANS, 'bold', w - 8);
    say(g, 'MAYOR', w / 2, 64, 28, INK, SANS, 'bold', w - 8);
    say(g, '(all of it)', w / 2, 98, 16, '#8b2a20', CHALK, 'bold', w - 8);
  }],

  // ------------------------------------------------------------------ Blue Anchor Coffee
  blueanchor: [768, 110, (g, w, h) => {
    say(g, 'BLUE ANCHOR', w / 2 + 4, h * 0.55 + 4, 100, '#0d1c30', SERIF, 'bold', w - 20);
    say(g, 'BLUE ANCHOR', w / 2, h * 0.55, 100, '#f6ead0', SERIF, 'bold', w - 20);
  }],
  coffee: [512, 140, (g, w, h) => neon(g, 'COFFEE', w / 2, h * 0.54, 122, '#ff9a3c', SANS, 'bold', w - 24)],
  allnight: [448, 96, (g, w, h) => neon(g, 'good all night', w / 2, h * 0.5, 76, '#27c9f2', SCRIPT, 'bold', w - 24)],
  anchor: [256, 320, (g, w) => {
    tube(g, '#2fb4ff', 24, () => anchor(g, w / 2, 24, 268));
  }],
  ferry: enamel('FERRY', 224, 72, '#8c2c25', IVORY, BLACK),
  stern: [420, 150, (g, w) => {
    say(g, 'BLUE ANCHOR', w / 2, 52, 56, '#f6ead0', SERIF, 'bold', w - 20);
    say(g, 'RUSTPORT', w / 2, 112, 38, GOLD, SERIF, 'bold');
  }],
  menu: [176, 248, (g, w, h) => {
    g.fillStyle = '#6a4a30';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#20262a';
    g.fillRect(9, 9, w - 18, h - 18);
    [['COFFEE', 34, 30], ['black 10¢', 72, 23], ['blacker 15¢', 102, 23], ['PIE', 140, 28], ['ask Nell', 172, 22], ['no questions', 208, 19], ['after 3 a.m.', 228, 16]].forEach(([t, y, px]) => say(g, t as string, w / 2, y as number, px as number, '#efe9d6', CHALK, 'bold', w - 26));
  }],
  lifebuoy: [160, 160, (g, w) => {
    const c = w / 2;
    for (let i = 0; i < 8; i++) {
      g.strokeStyle = i % 2 ? '#c23a2c' : '#f3ead4';
      g.lineWidth = 34;
      g.beginPath();
      g.arc(c, c, 58, (i * Math.PI) / 4 - 0.2, ((i + 1) * Math.PI) / 4 - 0.2);
      g.stroke();
    }
    ring(g, 'BLUE ANCHOR', c, c, 58, -1.25, 1.25, 19, '#1b2a3c');
  }],
  payphone: enamel('PUBLIC TELEPHONE', 360, 56, NAVY, IVORY, SANS),
} satisfies Record<string, Cell>;

export type CivicSign = keyof typeof CELLS;
const cells: Record<CivicSign, Cell> = CELLS;

// Shelves, tallest first, two pixels apart.
const W = 1024, GAP = 4;
const spots = new Map<CivicSign, readonly [number, number]>();
let H = 0;
{
  const shelves: { x: number; y: number; h: number }[] = [];
  for (const id of (Object.keys(CELLS) as CivicSign[]).sort((a, b) => cells[b][1] - cells[a][1] || cells[b][0] - cells[a][0])) {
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

/** u0, v0, u1, v1 of a cell, a pixel in from its edges. */
const uvOf = (id: CivicSign): UV4 => {
  const [x, y] = spots.get(id)!, [w, h] = cells[id];
  return [(x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H];
};

let mat: THREE.MeshStandardMaterial | null = null;
function material() {
  if (mat) return mat;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  for (const [id, [x, y]] of spots) {
    const [w, h, draw] = cells[id];
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    draw(g, w, h);
    g.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;
  return (mat = litTextureMaterial(map, map, 'rustport-civic-signs', { alphaTest: 0.4, gain: 1.05, neon: 0.62, side: THREE.DoubleSide }));
}

/** Writes lettering at its own proportions, `w` metres wide, its middle at (s, y) on a face. */
export class CivicSigns {
  readonly geo = new Geo({ uv: true, light: true });

  /** How tall a sign is when it's `w` wide. */
  tall(id: CivicSign, w: number) {
    return (w * cells[id][1]) / cells[id][0];
  }
  on(id: CivicSign, f: Face, s: number, y: number, w: number, out = 0.02, tag: LightTag = tags.underLamp(0.2)) {
    const h = this.tall(id, w) / 2;
    this.geo.light(tag).face(f.side, s - w / 2, s + w / 2, y - h, y + h, f.plane + f.sign * out, 0xffffff, uvOf(id));
  }
  /** Standing free: its middle at `c`, running along `u` (a unit vector on the level), read from both sides. */
  board(id: CivicSign, c: V3, u: readonly [number, number], w: number, tag: LightTag = tags.underLamp(0.2), thick = 0.03) {
    const h = this.tall(id, w) / 2, n = [-u[1], u[0]];
    for (const k of [1, -1]) {
      const at = (a: number, y: number): V3 => [c[0] + u[0] * a * k + n[0] * thick * k, c[1] + y, c[2] + u[1] * a * k + n[1] * thick * k];
      this.geo.light(tag).quad(at(-w / 2, -h), at(w / 2, -h), at(w / 2, h), at(-w / 2, h), 0xffffff, uvOf(id));
    }
  }
  mesh() {
    const mesh = new THREE.Mesh(this.geo.build(), material());
    mesh.name = 'Rustport • station, hotel, City Hall and café lettering';
    return mesh;
  }
}
