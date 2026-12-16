import * as THREE from 'three';
import type { BillId } from '../../config/bills';
import { Rng } from '../../sim/rng';
import type { UV4 } from '../kit/geo';
import { BILLS_H, billCell, paintBills } from './billArt';
import { CURIO_SIGNS_H, curioCell, paintCurioSigns, type CurioSign } from './curioSigns';
import { BLADES, PAINTED, SHOPS } from './shops';
import { MURAL_H, MURAL_TOP, MURAL_W, muralLeft, paintTradeMurals } from './tradeMurals';

/**
 * Painted canvas textures for the noir kit, each in two layers: how it looks by day (`map`) and
 * what glows at night (`lit`, the emissive map — black where nothing glows). Which cells actually
 * glow, and when, is decided per window by its light tag (render/noir/light.ts).
 *
 *   • windows: 16 homes, 8 shop interiors, 4 factory sashes, 12 doors and 4 office windows;
 *   • signs: shop name boards, painted company names, neon, blade signs and port trade murals.
 *
 * Everything is painted once, on first use, from a fixed seed.
 */

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d')! };
}

function texture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const A = 1024;

// ------------------------------------------------------------------------------- window atlas

/** Cells of the window atlas. Homes: 64×128; shops and factories: 256×128; doors: 64×128. */
export const WIN = {
  /** Home windows: `frame` 0 dark, 1 cream; `room` 0..7 (5 is a TV room). */
  home: (frame: 0 | 1, room: number) => frame * 8 + (room % 8),
  TV_ROOM: 5,
};

export const DOOR = { wood: 0, green: 1, red: 2, steel: 3, shutter: 4, shutterTag: 5, shop: 6, boards: 7, loading: 8, double: 9, bright: 10, black: 11 } as const;

const HOME_W = 64;
const HOME_H = 128;

/** The window atlas is 1024 × 640. */
const WIN_H = 640;

export function homeUV(cell: number): UV4 {
  const col = cell % 16;
  return px(col * HOME_W, 0, HOME_W, HOME_H, WIN_H);
}
export function shopUV(i: number): UV4 {
  return px((i % 4) * 256, 128 + Math.floor(i / 4) * 128, 256, 128, WIN_H);
}
export function factoryUV(i: number): UV4 {
  return px((i % 4) * 256, 384, 256, 128, WIN_H);
}
export function doorUV(i: number): UV4 {
  return px((i % 16) * 64, 512, 64, 128, WIN_H);
}
export function officeUV(i: number): UV4 {
  return px(768 + i * 64, 512, 64, 128, WIN_H);
}

/** UVs (v up) for a pixel rectangle of an atlas A wide and `h` tall, inset half a texel. */
function px(x: number, y: number, w: number, h: number, H = A): UV4 {
  const e = 1.5;
  return [(x + e) / A, 1 - (y + h - e) / H, (x + w - e) / A, 1 - (y + e) / H];
}

type Ctx = CanvasRenderingContext2D;

function rect(g: Ctx, x: number, y: number, w: number, h: number, c: string) {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}

/** Overcast sky reflected in old glass, with a faint diagonal sheen. */
function glassDay(g: Ctx, x: number, y: number, w: number, h: number, rng: Rng) {
  const grd = g.createLinearGradient(x, y, x, y + h);
  grd.addColorStop(0, '#46505e');
  grd.addColorStop(0.5, '#2c333d');
  grd.addColorStop(1, '#1d2229');
  g.fillStyle = grd;
  g.fillRect(x, y, w, h);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.globalAlpha = 0.12 + rng.next() * 0.08;
  g.fillStyle = '#c8d0dc';
  const o = rng.range(-w, w);
  g.beginPath();
  g.moveTo(x + o, y + h);
  g.lineTo(x + o + w * 0.35, y + h);
  g.lineTo(x + o + w * 1.1, y);
  g.lineTo(x + o + w * 0.75, y);
  g.fill();
  g.restore();
}

/** Room behind a home window, lit. `room` picks the kind of room. */
function homeRoom(g: Ctx, x: number, y: number, w: number, h: number, room: number, rng: Rng) {
  const warm = ['#ffd08a', '#ffc070', '#ffdca0', '#f8c27e'][rng.int(0, 3)];
  const base = room === 5 ? '#3a5a9a' : room === 6 ? '#fff0c4' : warm;
  const lx = x + w * rng.range(0.25, 0.75);
  const ly = y + h * rng.range(0.15, 0.4);
  const grd = g.createRadialGradient(lx, ly, 2, lx, ly, h * 0.9);
  grd.addColorStop(0, room === 6 ? '#ffffff' : base);
  grd.addColorStop(1, room === 5 ? '#121c36' : room === 6 ? '#b08a50' : '#8a4a22');
  g.fillStyle = grd;
  g.fillRect(x, y, w, h);
  // Something of the room: a picture, a shelf, a lampshade.
  g.globalAlpha = 0.5;
  if (rng.chance(0.6)) rect(g, x + w * rng.range(0.1, 0.6), y + h * rng.range(0.15, 0.35), w * 0.25, h * 0.12, '#5a3018');
  rect(g, x, y + h * 0.78, w, h * 0.22, '#5a3018');
  g.globalAlpha = 1;
  switch (room) {
    case 1: // curtains drawn to the sides
      for (const side of [0, 1]) {
        const cx = side ? x + w * 0.74 : x;
        g.fillStyle = '#e8a860';
        g.fillRect(cx, y, w * 0.26, h);
        g.fillStyle = 'rgba(120,50,20,0.45)';
        for (let i = 0; i < 3; i++) g.fillRect(cx + i * w * 0.09, y, 2, h);
      }
      break;
    case 2: // venetian blinds, half down
      for (let yy = y; yy < y + h * 0.62; yy += 6) {
        rect(g, x, yy, w, 4, '#ffe2a8');
        rect(g, x, yy + 4, w, 2, '#7a4a20');
      }
      break;
    case 3: // a red curtain across, glowing
      g.fillStyle = '#d04a2a';
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(90,10,10,0.55)';
      for (let i = 0; i < 6; i++) g.fillRect(x + i * (w / 6), y, 3, h);
      break;
    case 4: // plants on the sill
      g.fillStyle = '#1c2a14';
      for (let i = 0; i < 3; i++) {
        const px0 = x + w * (0.2 + i * 0.3);
        g.beginPath();
        g.ellipse(px0, y + h * 0.72, w * 0.13, h * 0.12, 0, 0, Math.PI * 2);
        g.fill();
      }
      rect(g, x, y + h * 0.8, w, h * 0.2, '#2a1a10');
      break;
    case 5: // TV glow
      g.fillStyle = '#c8dcff';
      g.fillRect(x + w * 0.3, y + h * 0.55, w * 0.4, h * 0.18);
      break;
    case 6: // a bare bulb
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(x + w * 0.5, y + h * 0.18, 5, 0, Math.PI * 2);
      g.fill();
      rect(g, x + w * 0.5 - 1, y, 2, h * 0.16, '#3a2a10');
      break;
    case 7: // someone at the window
      g.fillStyle = '#1a0e08';
      g.beginPath();
      g.arc(x + w * 0.5, y + h * 0.36, w * 0.14, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(x + w * 0.5, y + h * 0.7, w * 0.3, h * 0.2, 0, Math.PI, 0);
      g.fill();
      g.fillRect(x + w * 0.2, y + h * 0.68, w * 0.6, h * 0.32);
      break;
  }
}

function paintHomes(day: Ctx, lit: Ctx, rng: Rng) {
  for (let i = 0; i < A / HOME_W; i++) {
    const x = i * HOME_W;
    const frame = i < 8 ? '#1b211e' : '#cbc2a8';
    const room = i % 8;
    rect(day, x, 0, HOME_W, HOME_H, frame);
    rect(lit, x, 0, HOME_W, HOME_H, '#000');
    const f = 5;
    const gx = x + f;
    const gw = HOME_W - f * 2;
    // Two sashes (one over one), with the meeting rail a little below half.
    const rail = 0.46 * HOME_H;
    const panes: [number, number][] = [
      [f, rail - 2],
      [rail + 3, HOME_H - f],
    ];
    // One room behind both panes so a lamp or a silhouette appears only once.
    for (const [y0, y1] of panes) glassDay(day, gx, y0, gw, y1 - y0, rng);
    homeRoom(lit, gx, f, gw, HOME_H - f * 2, room, new Rng(i * 31 + 7));
    rect(lit, gx, rail - 2, gw, 5, '#000');
    // By day, a hint of what's inside: curtains, blinds.
    day.globalAlpha = 0.35;
    if (room === 1 || room === 3) {
      day.fillStyle = room === 3 ? '#7a2a1e' : '#8a6a48';
      day.fillRect(gx, f, gw * 0.24, HOME_H - f * 2);
      day.fillRect(gx + gw * 0.76, f, gw * 0.24, HOME_H - f * 2);
    }
    if (room === 2) for (let yy = f; yy < HOME_H * 0.6; yy += 6) rect(day, gx, yy, gw, 3, '#b8b0a0');
    day.globalAlpha = 1;
    // Frame over both layers: the meeting rail, and a dark edge so neighbouring cells never bleed.
    rect(day, x, rail - 2, HOME_W, 5, frame);
    rect(lit, x, rail - 2, HOME_W, 5, '#000');
    for (const g of [day, lit]) {
      g.strokeStyle = g === lit ? '#000' : 'rgba(0,0,0,0.35)';
      g.lineWidth = 2;
      g.strokeRect(x + 1, 1, HOME_W - 2, HOME_H - 2);
    }
  }
}

/** A shop's interior, for the big display windows. `light` dims it for the day layer. */
function shopInterior(g: Ctx, x: number, y: number, w: number, h: number, kind: number, rng: Rng) {
  const wall = ['#f4d8a0', '#ffd890', '#c87830', '#e8f4e8', '#e8c890', '#f8ecd8', '#f8f8f0', '#6a7a50'][kind];
  const floor = ['#7a5a3a', '#8a2a24', '#3a2014', '#9aa0a0', '#5a4030', '#d8d0c0', '#c8c8c0', '#203020'][kind];
  rect(g, x, y, w, h, wall);
  rect(g, x, y + h * 0.82, w, h * 0.18, floor);
  // Ceiling lights.
  for (let i = 0; i < 4; i++) {
    const lx = x + w * (0.12 + i * 0.25);
    if (kind === 1 || kind === 2 || kind === 7) {
      g.fillStyle = kind === 7 ? '#a8f0a0' : '#fff4c8';
      g.beginPath();
      g.arc(lx, y + h * 0.12, 6, 0, Math.PI * 2);
      g.fill();
      rect(g, lx - 1, y, 2, h * 0.1, '#3a2a1a');
    } else rect(g, lx - 14, y + 4, 28, 4, '#ffffff');
  }
  const items = ['#c83a2a', '#e8b030', '#3a7ab0', '#4a9a4a', '#e8e0d0', '#a04a8a', '#d86a2a'];
  switch (kind) {
    case 0: // grocery: shelves of tins and crates of fruit
      for (let s = 0; s < 3; s++) {
        const sy = y + h * (0.2 + s * 0.18);
        rect(g, x + 6, sy + 14, w * 0.7, 3, '#5a3a20');
        for (let k = x + 8; k < x + w * 0.7; k += 7) rect(g, k, sy + 2, 5, 12, rng.pick(items));
      }
      for (let k = x + 6; k < x + w - 6; k += 16) {
        rect(g, k, y + h * 0.72, 14, 12, '#6a4a2a');
        g.fillStyle = rng.pick(['#e85a2a', '#4aa83a', '#f0c030', '#c82a2a']);
        for (let d = 0; d < 4; d++) {
          g.beginPath();
          g.arc(k + 3 + d * 3, y + h * 0.71, 2.5, 0, Math.PI * 2);
          g.fill();
        }
      }
      rect(g, x + w * 0.76, y + h * 0.5, w * 0.2, h * 0.32, '#8a6a4a');
      break;
    case 1: // diner: counter, red stools, a menu board
      rect(g, x + w * 0.1, y + h * 0.2, w * 0.5, h * 0.18, '#2a2a2a');
      g.fillStyle = '#f0f0e0';
      for (let k = 0; k < 5; k++) g.fillRect(x + w * 0.13, y + h * (0.23 + k * 0.03), w * 0.3 * rng.range(0.5, 1), 2);
      rect(g, x, y + h * 0.55, w, h * 0.06, '#d8d8d8');
      rect(g, x, y + h * 0.61, w, h * 0.12, '#b02a2a');
      for (let k = x + 12; k < x + w - 8; k += 22) {
        rect(g, k + 3, y + h * 0.74, 3, h * 0.08, '#c0c0c0');
        rect(g, k - 2, y + h * 0.72, 13, 5, '#d02a2a');
      }
      break;
    case 2: // bar: bottles backlit on a mirror, a dark counter
      rect(g, x, y + h * 0.18, w, h * 0.36, '#e8a040');
      for (let s = 0; s < 2; s++) {
        for (let k = x + 4; k < x + w - 4; k += 5) {
          const bh = rng.range(10, 18);
          rect(g, k, y + h * (0.32 + s * 0.2) - bh, 3, bh, rng.pick(['#6a2a10', '#2a6a2a', '#a8781a', '#e8e0c0', '#5a1a3a']));
        }
        rect(g, x, y + h * (0.32 + s * 0.2), w, 2, '#3a2010');
      }
      rect(g, x, y + h * 0.6, w, h * 0.22, '#2a160c');
      rect(g, x, y + h * 0.6, w, 3, '#c89040');
      break;
    case 3: // laundromat: two rows of machines with round doors
      for (const row of [0.22, 0.56]) {
        for (let k = x + 4; k < x + w - 20; k += 26) {
          rect(g, k, y + h * row, 24, h * 0.26, '#e8ece8');
          g.fillStyle = '#5a6a70';
          g.beginPath();
          g.arc(k + 12, y + h * (row + 0.14), 8, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#a8c8d0';
          g.beginPath();
          g.arc(k + 12, y + h * (row + 0.14), 5, 0, Math.PI * 2);
          g.fill();
        }
      }
      break;
    case 4: // pawn shop: guitars, clocks, radios — and bars on the window
      for (let k = 0; k < 9; k++) {
        const ix = x + rng.range(8, w - 20);
        const iy = y + rng.range(h * 0.15, h * 0.6);
        if (rng.chance(0.4)) {
          g.fillStyle = '#8a4a1a';
          g.beginPath();
          g.ellipse(ix, iy + 14, 7, 9, 0, 0, Math.PI * 2);
          g.fill();
          rect(g, ix - 1, iy - 12, 3, 20, '#3a2010');
        } else if (rng.chance(0.5)) {
          g.fillStyle = '#e8e0c8';
          g.beginPath();
          g.arc(ix, iy, 7, 0, Math.PI * 2);
          g.fill();
        } else rect(g, ix, iy, 16, 11, rng.pick(['#3a3a3a', '#6a4a2a', '#2a3a5a']));
      }
      for (let k = x + 6; k < x + w; k += 14) rect(g, k, y, 3, h, 'rgba(20,20,20,0.85)');
      rect(g, x, y + h * 0.3, w, 3, 'rgba(20,20,20,0.85)');
      break;
    case 5: // barber: mirror, a chair
      rect(g, x + w * 0.1, y + h * 0.18, w * 0.8, h * 0.3, '#c8d8e0');
      for (let k = 0; k < 3; k++) {
        const cx = x + w * (0.22 + k * 0.28);
        rect(g, cx - 9, y + h * 0.5, 18, h * 0.2, '#8a1a1a');
        rect(g, cx - 3, y + h * 0.7, 6, h * 0.12, '#c0c0c0');
      }
      break;
    case 6: // bright shelves: pharmacy, liquor store
      for (let s = 0; s < 4; s++) {
        const sy = y + h * (0.16 + s * 0.16);
        rect(g, x, sy + 12, w, 2, '#a0a0a0');
        for (let k = x + 3; k < x + w - 3; k += 5) rect(g, k, sy + rng.range(1, 5), 4, 11, rng.pick(items));
      }
      break;
    case 7: // dim: green lamp pools over a table
      rect(g, x, y, w, h, '#1a2a1a');
      for (const cx of [0.3, 0.72]) {
        const grd = g.createRadialGradient(x + w * cx, y + h * 0.5, 2, x + w * cx, y + h * 0.5, w * 0.22);
        grd.addColorStop(0, '#c8f0a8');
        grd.addColorStop(1, 'rgba(26,42,26,0)');
        g.fillStyle = grd;
        g.fillRect(x, y, w, h);
        rect(g, x + w * (cx - 0.15), y + h * 0.6, w * 0.3, h * 0.1, '#2a6a3a');
      }
      break;
  }
}

function paintShops(day: Ctx, lit: Ctx, rng: Rng) {
  for (let i = 0; i < 8; i++) {
    const x = (i % 4) * 256;
    const y = 128 + Math.floor(i / 4) * 128;
    shopInterior(lit, x, y, 256, 128, i, new Rng(900 + i));
    // Lit at night, but not blinding: bright interiors (the laundromat, the pharmacy) most of all.
    lit.fillStyle = `rgba(0,0,0,${[0.3, 0.3, 0.2, 0.5, 0.3, 0.4, 0.5, 0.1][i]})`;
    lit.fillRect(x, y, 256, 128);
    // By day the same room, much darker behind the reflection.
    shopInterior(day, x, y, 256, 128, i, new Rng(900 + i));
    day.fillStyle = 'rgba(28,34,44,0.72)';
    day.fillRect(x, y, 256, 128);
    glassDayStreak(day, x, y, 256, 128, rng);
    // Mullions and a transom bar.
    for (const g of [day, lit]) {
      const fc = g === lit ? '#000' : '#151816';
      rect(g, x, y, 256, 4, fc);
      rect(g, x, y + 124, 256, 4, fc);
      rect(g, x, y + 22, 256, 3, fc);
      for (const mx of [0, 127, 252]) rect(g, x + mx, y, 4, 128, fc);
    }
  }
}

function glassDayStreak(g: Ctx, x: number, y: number, w: number, h: number, rng: Rng) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.globalAlpha = 0.16;
  g.fillStyle = '#d0d8e4';
  const o = rng.range(0, w * 0.6);
  g.beginPath();
  g.moveTo(x + o, y + h);
  g.lineTo(x + o + 30, y + h);
  g.lineTo(x + o + 90, y);
  g.lineTo(x + o + 60, y);
  g.fill();
  g.restore();
}

/** Factory sashes: a grid of small panes; some broken, some painted over; lit ones at night. */
function paintFactory(day: Ctx, lit: Ctx, rng: Rng) {
  for (let i = 0; i < 4; i++) {
    const x = i * 256;
    const y = 384;
    rect(day, x, y, 256, 128, '#1c201e');
    rect(lit, x, y, 256, 128, '#000');
    const cols = 8;
    const rows = 4;
    const pw = 256 / cols;
    const ph = 128 / rows;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const px0 = x + c * pw + 3;
        const py0 = y + r * ph + 3;
        const k = rng.next();
        const painted = i === 3 || k < 0.12;
        const broken = !painted && k > 0.93;
        day.fillStyle = painted ? '#8a948c' : broken ? '#050606' : rng.pick(['#3a4650', '#34404a', '#2c353e', '#46525c']);
        day.fillRect(px0, py0, pw - 6, ph - 6);
        const on = i === 1 ? '#ffcf80' : i === 2 ? '#d8f4e0' : i === 3 ? '#8aa08c' : '#000';
        lit.fillStyle = broken ? '#000' : painted && i !== 3 ? '#3a4a3c' : on;
        lit.fillRect(px0, py0, pw - 6, ph - 6);
      }
    }
  }
}

/** Doors (and shutters, boards) in 64×128 cells. */
function paintDoors(day: Ctx, lit: Ctx, rng: Rng) {
  const y = 512;
  for (let i = 0; i <= DOOR.black; i++) {
    const x = i * 64;
    rect(lit, x, y, 64, 128, '#000');
    const panel = (c: string, dark: string) => {
      rect(day, x, y, 64, 128, c);
      day.strokeStyle = dark;
      day.lineWidth = 3;
      day.strokeRect(x + 9, y + 64, 46, 50);
    };
    const glassPane = (gx: number, gy: number, gw: number, gh: number, glow: string) => {
      glassDay(day, x + gx, y + gy, gw, gh, rng);
      rect(lit, x + gx, y + gy, gw, gh, glow);
    };
    switch (i) {
      case DOOR.wood:
        panel('#4a2e1c', '#2a1a10');
        glassPane(12, 12, 40, 44, '#7a5020');
        break;
      case DOOR.green:
        panel('#1e3328', '#0e1a14');
        day.strokeRect(x + 9, y + 12, 46, 46);
        break;
      case DOOR.red:
        panel('#5a1a1a', '#2a0a0a');
        day.strokeRect(x + 9, y + 12, 46, 46);
        rect(day, x + 46, y + 70, 5, 5, '#c8a040');
        break;
      case DOOR.steel:
        rect(day, x, y, 64, 128, '#4a4e52');
        rect(day, x + 6, y + 6, 52, 116, '#565a5e');
        rect(day, x + 46, y + 64, 8, 4, '#2a2a2a');
        break;
      case DOOR.shutter:
      case DOOR.shutterTag:
        for (let yy = 0; yy < 128; yy += 6) {
          rect(day, x, y + yy, 64, 4, '#6a6e70');
          rect(day, x, y + yy + 4, 64, 2, '#3a3c3e');
        }
        if (i === DOOR.shutterTag) {
          day.font = 'bold 22px Impact, "Arial Black", sans-serif';
          day.save();
          day.translate(x + 32, y + 70);
          day.rotate(-0.3);
          day.textAlign = 'center';
          day.fillStyle = rng.pick(['#c83a8a', '#3ab0c8', '#e8c030']);
          day.fillText('KRS', 0, 0);
          day.fillStyle = '#e8e8e8';
          day.font = 'bold 13px Impact, sans-serif';
          day.fillText('FOR RENT', 0, 24);
          day.restore();
        }
        break;
      case DOOR.shop:
        rect(day, x, y, 64, 128, '#1a1a1a');
        glassPane(6, 6, 52, 100, '#ffd890');
        rect(day, x + 6, y + 60, 52, 4, '#c0a060');
        break;
      case DOOR.boards:
        for (let k = 0; k < 4; k++) {
          rect(day, x, y + k * 32, 64, 30, rng.pick(['#a8855a', '#9a7a50', '#b8956a']));
          rect(day, x, y + k * 32 + 30, 64, 2, '#5a4028');
        }
        day.strokeStyle = '#8a6a40';
        day.lineWidth = 6;
        day.beginPath();
        day.moveTo(x, y + 10);
        day.lineTo(x + 64, y + 118);
        day.stroke();
        break;
      case DOOR.loading:
        for (let yy = 0; yy < 128; yy += 8) {
          rect(day, x, y + yy, 64, 6, '#5a5048');
          rect(day, x, y + yy + 6, 64, 2, '#2e2a26');
        }
        for (let k = 0; k < 8; k++) rect(day, x + k * 8, y + 118, 4, 10, k % 2 ? '#1a1a1a' : '#e8b818');
        break;
      case DOOR.double:
        panel('#3a2414', '#1a0e06');
        rect(day, x + 31, y, 2, 128, '#1a0e06');
        glassPane(8, 10, 20, 40, '#6a4018');
        glassPane(36, 10, 20, 40, '#6a4018');
        break;
      case DOOR.bright:
        rect(day, x, y, 64, 128, '#c0c4c4');
        glassPane(5, 5, 54, 110, '#a8bcb4');
        break;
      case DOOR.black:
        rect(day, x, y, 64, 128, '#0e0e12');
        rect(day, x + 6, y + 6, 52, 116, '#18181e');
        rect(day, x + 28, y + 60, 8, 8, '#d0a040');
        rect(lit, x + 28, y + 60, 8, 8, '#a07020');
        break;
      default:
        panel('#3a3a3a', '#1a1a1a');
    }
  }
}

/** Bronze-framed office sashes with a transom, half-drawn blinds and a pendant over the desk. */
function paintOffices(day: Ctx, lit: Ctx, rng: Rng) {
  const y = 512;
  for (let i = 0; i < 4; i++) {
    const x = 768 + 64 * i;
    rect(day, x, y, 64, 128, '#534e40');
    rect(lit, x, y, 64, 128, '#100f0e');
    glassDay(day, x + 4, y + 4, 56, 120, rng);
    const pool = lit.createRadialGradient(x + 32, y + 50, 3, x + 32, y + 50, 82);
    pool.addColorStop(0, i === 2 ? '#c5cabc' : '#f2ce93');
    pool.addColorStop(1, i === 2 ? '#505c59' : '#74604c');
    lit.fillStyle = pool;
    lit.fillRect(x + 4, y + 4, 56, 120);
    rect(lit, x + 32, y + 24, 2, 18, '#493e31');
    lit.fillStyle = '#fce3ae';
    lit.beginPath();
    lit.ellipse(x + 33, y + 45, 9, 5, 0, 0, 2 * Math.PI);
    lit.fill();
    rect(lit, x + 5, y + 101, 39, 5, '#4a4038');
    rect(lit, x + 9, y + 106, 3, 18, '#4a4038');
    for (const layer of [day, lit]) {
      const metal = layer === day ? '#4c504b' : '#342e28';
      rect(layer, x + 3, y + 24, 58, 4, metal);
      rect(layer, x + 29, y + 4, 4, 120, metal);
      for (let ky = 32; ky < 35 + i * 14; ky += 6) rect(layer, x + 4, y + ky, 56, 3, metal);
    }
  }
}

let atlas: { map: THREE.Texture; lit: THREE.Texture } | null = null;

export function windowAtlas() {
  if (atlas) return atlas;
  const day = canvas(A, WIN_H);
  const lit = canvas(A, WIN_H);
  const rng = new Rng(20261208);
  paintHomes(day.g, lit.g, rng);
  paintShops(day.g, lit.g, rng);
  paintFactory(day.g, lit.g, rng);
  paintDoors(day.g, lit.g, rng);
  paintOffices(day.g, lit.g, rng);
  atlas = { map: texture(day.c), lit: texture(lit.c) };
  return atlas;
}

// ------------------------------------------------------------------------------- sign atlas

/** Shops, names, neon, blades and murals fill the top; then the one-off buildings' signs, and the bills. */
const CURIO_TOP = 1152;
const BILL_TOP = CURIO_TOP + CURIO_SIGNS_H;
const SIGN_H = BILL_TOP + BILLS_H;
const BLOCK = '"Oswald", "Bebas Neue", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';

/** Shop name boards (256×64), by index in SHOPS. */
export function boardUV(i: number): UV4 {
  return px((i % 4) * 256, Math.floor(i / 4) * 64, 256, 64, SIGN_H);
}
/** Painted company names (512×64), by index in PAINTED. */
export function paintedUV(i: number): UV4 {
  return px((i % 2) * 512, 384 + Math.floor(i / 2) * 64, 512, 64, SIGN_H);
}
/** Neon words (256×64): index into NEON_WORDS. */
export function neonUV(i: number): UV4 {
  return px((i % 4) * 256, 640 + Math.floor(i / 4) * 64, 256, 64, SIGN_H);
}
/** Vertical blade signs (64×256), by index in BLADES. */
export function bladeUV(i: number): UV4 {
  return px(i * 64, 896, 64, 256, SIGN_H);
}
export function muralUV(i: number): UV4 {
  return px(muralLeft(i), MURAL_TOP, MURAL_W, MURAL_H, SIGN_H);
}
export function curioUV(key: CurioSign): UV4 {
  const [x, y, w, h] = curioCell(key);
  return px(x, CURIO_TOP + y, w, h, SIGN_H);
}
export function billUV(id: BillId): UV4 {
  const [x, y, w, h] = billCell(id);
  return px(x, BILL_TOP + y, w, h, SIGN_H);
}

/** Every distinct neon word in the shop list, plus OPEN. */
export const NEON_WORDS: { text: string; color: number }[] = [];
for (const s of SHOPS) if (s.neon && !NEON_WORDS.some((w) => w.text === s.neon!.text)) NEON_WORDS.push(s.neon);
NEON_WORDS.push({ text: 'OPEN', color: 0xff2a2a });
export const neonIndex = (text: string) => NEON_WORDS.findIndex((w) => w.text === text);

function fitText(g: Ctx, text: string, maxW: number, size: number, font: string) {
  let s = size;
  g.font = `700 ${s}px ${font}`;
  while (g.measureText(text).width > maxW && s > 8) {
    s -= 1;
    g.font = `700 ${s}px ${font}`;
  }
  return s;
}

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** Glowing tube letters: a soft halo, the coloured tube, a hot white core. */
function neonText(g: Ctx, text: string, cx: number, cy: number, maxW: number, size: number, color: number, font = BLOCK) {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  fitText(g, text, maxW, size, font);
  const c = hex(color);
  g.lineJoin = 'round';
  g.shadowColor = c;
  g.shadowBlur = 10;
  g.strokeStyle = c;
  g.lineWidth = 7;
  g.strokeText(text, cx, cy);
  g.shadowBlur = 0;
  g.strokeStyle = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.65).getStyle();
  g.lineWidth = 2.5;
  g.strokeText(text, cx, cy);
}

let signs: { map: THREE.Texture } | null = null;

export function signAtlas() {
  if (signs) return signs;
  const { c, g } = canvas(A, SIGN_H);
  const rng = new Rng(4404);
  // Name boards.
  SHOPS.forEach((s, i) => {
    const x = (i % 4) * 256;
    const y = Math.floor(i / 4) * 64;
    rect(g, x, y, 256, 64, s.board[0]);
    g.strokeStyle = s.board[1];
    g.globalAlpha = 0.6;
    g.lineWidth = 2;
    g.strokeRect(x + 5, y + 5, 246, 54);
    g.globalAlpha = 1;
    g.fillStyle = s.board[1];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, s.sign, 224, 40, BLOCK);
    g.fillText(s.sign, x + 128, y + 34);
    // Grime: darker towards the bottom, a few streaks.
    const grd = g.createLinearGradient(0, y, 0, y + 64);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = grd;
    g.fillRect(x, y, 256, 64);
    g.fillStyle = 'rgba(60,40,20,0.25)';
    for (let k = 0; k < 3; k++) g.fillRect(x + rng.range(10, 240), y + 40, 2, 24);
  });
  // Painted company names: faded letters on a faded band.
  PAINTED.forEach((name, i) => {
    const x = (i % 2) * 512;
    const y = 384 + Math.floor(i / 2) * 64;
    rect(g, x, y, 512, 64, rng.pick(['#2a2622', '#3a2a24', '#22282a']));
    g.fillStyle = rng.pick(['#d8ccb0', '#c8b890', '#e0d4bc']);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, name, 480, 44, BLOCK);
    g.fillText(name, x + 256, y + 34);
    // Weathered: speckles of the band showing through.
    g.fillStyle = 'rgba(42,38,34,0.5)';
    for (let k = 0; k < 220; k++) g.fillRect(x + rng.range(0, 512), y + rng.range(0, 64), rng.range(1, 4), rng.range(1, 3));
  });
  // Neon words (on nothing: the letters alone).
  NEON_WORDS.forEach((w, i) => {
    const x = (i % 4) * 256;
    const y = 640 + Math.floor(i / 4) * 64;
    neonText(g, w.text, x + 128, y + 33, 220, 42, w.color);
  });
  // Blade signs: a dark box with a bulb border and the word down it in neon.
  BLADES.forEach((b, i) => {
    const x = i * 64;
    const y = 896;
    rect(g, x, y, 64, 256, '#16161c');
    g.fillStyle = '#e8d8a0';
    for (let k = 6; k < 256; k += 12) {
      g.fillRect(x + 3, y + k, 3, 3);
      g.fillRect(x + 58, y + k, 3, 3);
    }
    const letters = [...b.text];
    const step = Math.min(44, 236 / letters.length);
    letters.forEach((ch, j) => neonText(g, ch, x + 32, y + 14 + step * (j + 0.5), 44, Math.min(40, step), b.color));
  });
  paintTradeMurals(g, rng);
  paintCurioSigns(g, CURIO_TOP, rng, neonText);
  paintBills(g, BILL_TOP);
  signs = { map: texture(c) };
  return signs;
}

// ------------------------------------------------------------------------------- venue names

/**
 * A venue's name in neon, in its colour (one texture per venue; the name is the player's). Script
 * for the lounge and the villa, block letters for the others.
 */
export function venueNameTexture(name: string, color: number, script: boolean): THREE.CanvasTexture {
  const { c, g } = canvas(512, 128);
  const font = script ? '"Brush Script MT", "Segoe Script", "Lucida Handwriting", cursive' : BLOCK;
  neonText(g, name, 256, 66, 470, script ? 86 : 70, color, font);
  const t = texture(c);
  t.anisotropy = 4;
  return t;
}

// ------------------------------------------------------------------------------- chain-link

let chain: THREE.Texture | null = null;

/** A chain-link fence (alpha-tested), repeating every metre. */
export function chainLink() {
  if (chain) return chain;
  const { c, g } = canvas(32, 32);
  g.strokeStyle = '#9aa0a4';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(32, 32);
  g.moveTo(32, 0);
  g.lineTo(0, 32);
  g.stroke();
  chain = new THREE.CanvasTexture(c);
  chain.wrapS = chain.wrapT = THREE.RepeatWrapping;
  chain.colorSpace = THREE.SRGBColorSpace;
  return chain;
}

// ------------------------------------------------------------------------------- lease board

let lease: THREE.Texture | null = null;

/** A plywood board wired to the fence of an empty lot: FOR LEASE, stencilled, and a phone number. */
export function leaseBoard() {
  if (lease) return lease;
  const { c, g } = canvas(256, 160);
  const rng = new Rng(77);
  rect(g, 0, 0, 256, 160, '#a8895c');
  // Plywood grain and weather stains.
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(70,48,24,${rng.range(0.05, 0.18)})`;
    g.lineWidth = rng.range(0.5, 2);
    const y = rng.range(0, 160);
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(80, y + rng.range(-6, 6), 170, y + rng.range(-6, 6), 256, y + rng.range(-4, 4));
    g.stroke();
  }
  for (let i = 0; i < 6; i++) {
    g.fillStyle = `rgba(40,30,20,${rng.range(0.06, 0.14)})`;
    g.fillRect(rng.range(0, 240), rng.range(60, 140), rng.range(4, 10), rng.range(20, 60));
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#7a1a16';
  rect(g, 0, 0, 256, 34, '#7a1a16');
  g.fillStyle = '#efe4cc';
  fitText(g, 'FOR LEASE', 236, 30, BLOCK);
  g.fillText('FOR LEASE', 128, 18);
  g.fillStyle = '#1c1a18';
  fitText(g, 'HARBOR REALTY', 230, 28, BLOCK);
  g.fillText('HARBOR REALTY', 128, 70);
  fitText(g, 'INQUIRE · KL5-0142', 220, 22, BLOCK);
  g.fillText('INQUIRE · KL5-0142', 128, 108);
  // Wire holes and a rusty nail at each corner.
  g.fillStyle = '#3a2a1a';
  for (const [x, y] of [
    [10, 44],
    [246, 44],
    [10, 150],
    [246, 150],
  ]) {
    g.beginPath();
    g.arc(x, y, 3, 0, Math.PI * 2);
    g.fill();
  }
  lease = texture(c);
  return lease;
}
