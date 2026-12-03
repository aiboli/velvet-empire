import * as THREE from 'three';
import { Rng } from '../../sim/rng';
import type { UV4 } from './geo';

/**
 * Painted canvas textures for the city-pop look: glass that reflects a deep blue sky and pink
 * clouds (with curtains and potted plants behind it), lit rooms for the night, balcony railings
 * and script hotel signs. Everything is drawn once, on first use, from a fixed seed.
 */

// ---------------------------------------------------------------------------- glass

/** World width of one window bay; the glass texture holds 4 bays side by side and repeats. */
export const BAY = 2;
const BAYS = 4;
const CELL = 256;
const ROWS = 8;

/** Glass atlas rows: each row is one storey of a facade. */
export const GLASS = {
  /** Homes and hotels: sky reflections, curtains, plants. */
  home: [0, 1, 2, 3] as const,
  /** Offices: cooler, more regular curtain wall. */
  office: [4, 5] as const,
  /** Shopfronts and cafés: warm interiors with pendant lamps. */
  shop: 6,
  /** Smoked glass for lounges and clubs. */
  tint: 7,
};

/**
 * UVs for a glass panel spanning `s0..s1` (world units along the facade) on atlas row `row`.
 * `shift` offsets the pattern so neighbouring buildings don't line up.
 */
export function glassUV(s0: number, s1: number, row: number, shift = 0): UV4 {
  const k = 1 / (BAY * BAYS);
  const pad = 3 / (CELL * ROWS);
  return [s0 * k + shift, 1 - (row + 1) / ROWS + pad, s1 * k + shift, 1 - row / ROWS - pad];
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d')! };
}

function texture(c: HTMLCanvasElement, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Soft horizontal cloud reflections — the pink and white streaks in city-pop glass. */
function cloudStreaks(g: CanvasRenderingContext2D, rng: Rng, x: number, y: number, w: number, h: number, colors: string[]) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const n = rng.int(3, 6);
  for (let i = 0; i < n; i++) {
    const cx = x + rng.range(-0.1, 1.1) * w;
    const cy = y + h * rng.range(0.35, 0.85);
    const rx = rng.range(0.12, 0.3) * w;
    const ry = rng.range(0.04, 0.09) * h;
    g.fillStyle = rng.pick(colors);
    g.globalAlpha = rng.range(0.55, 0.9);
    // A cloud is a few overlapping flat ellipses, puffier on top.
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.ellipse(cx + rng.range(-0.6, 0.6) * rx, cy - rng.range(0, 1.2) * ry, rx * rng.range(0.4, 0.75), ry * rng.range(0.9, 1.6), 0, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.ellipse(cx, cy, rx, ry * 0.7, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function curtain(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, left: boolean) {
  const grd = g.createLinearGradient(x, 0, x + w, 0);
  grd.addColorStop(0, left ? 'rgba(250,240,226,0.95)' : 'rgba(236,222,206,0.8)');
  grd.addColorStop(1, left ? 'rgba(236,222,206,0.8)' : 'rgba(250,240,226,0.95)');
  g.fillStyle = grd;
  g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(190,170,150,0.55)';
  g.lineWidth = 2;
  for (let fx = x + 7; fx < x + w; fx += 9) {
    g.beginPath();
    g.moveTo(fx, y);
    g.lineTo(fx + (left ? 2 : -2), y + h);
    g.stroke();
  }
}

/** A potted palm silhouette standing on the sill. */
function plant(g: CanvasRenderingContext2D, rng: Rng, cx: number, bottom: number, size: number) {
  g.fillStyle = '#8c5a3c';
  g.fillRect(cx - size * 0.18, bottom - size * 0.3, size * 0.36, size * 0.3);
  g.fillStyle = rng.pick(['#1d5b3c', '#24684a', '#1a4d3a']);
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.42;
    g.beginPath();
    g.ellipse(cx + Math.cos(a) * size * 0.42, bottom - size * 0.3 + Math.sin(a) * size * 0.42, size * 0.42, size * 0.09, a, 0, Math.PI * 2);
    g.fill();
  }
}

function paintGlass(rng: Rng) {
  const W = CELL * BAYS;
  const H = CELL * ROWS;
  const day = canvas(W, H);
  const lit = canvas(W, H);
  const g = day.g;
  const e = lit.g;
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);
  const frame = 7;
  const warm = ['#ffd889', '#ffc977', '#ffe4ad', '#ffb8c6', '#ffd3a0'];

  for (let r = 0; r < ROWS; r++) {
    const y = r * CELL;
    const office = (GLASS.office as readonly number[]).includes(r);
    const shop = r === GLASS.shop;
    const tint = r === GLASS.tint;

    // Sky reflection gradient across the whole storey.
    const grd = g.createLinearGradient(0, y, 0, y + CELL);
    if (tint) {
      grd.addColorStop(0, '#1d1840');
      grd.addColorStop(1, '#3b2a66');
    } else if (shop) {
      grd.addColorStop(0, '#f3dcc6');
      grd.addColorStop(0.7, '#e9c7ad');
      grd.addColorStop(1, '#a7786a');
    } else if (office) {
      grd.addColorStop(0, '#2450c4');
      grd.addColorStop(0.6, '#4f82e6');
      grd.addColorStop(1, '#8db4f4');
    } else {
      grd.addColorStop(0, '#2149c0');
      grd.addColorStop(0.55, '#4b7ee4');
      grd.addColorStop(0.85, '#9db8f2');
      grd.addColorStop(1, '#e9a9c9');
    }
    g.fillStyle = grd;
    g.fillRect(0, y, W, CELL);

    if (shop) {
      // A café inside: pendant lamps, little tables and chairs.
      for (let b = 0; b < BAYS * 2; b++) {
        const cx = b * (CELL / 2) + CELL / 4;
        g.strokeStyle = '#6b4a3a';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(cx, y);
        g.lineTo(cx, y + 50);
        g.stroke();
        g.fillStyle = '#fff1c2';
        g.beginPath();
        g.arc(cx, y + 62, 14, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#b4705c';
        g.fillRect(cx - 26, y + 178, 52, 8);
        g.fillRect(cx - 4, y + 186, 8, 40);
        g.fillStyle = '#d98f84';
        g.fillRect(cx - 52, y + 190, 18, 36);
        g.fillRect(cx + 34, y + 190, 18, 36);
        e.fillStyle = 'rgba(255,214,140,0.55)';
        e.fillRect(b * (CELL / 2), y, CELL / 2, CELL);
        e.fillStyle = '#fff4c8';
        e.beginPath();
        e.arc(cx, y + 62, 16, 0, Math.PI * 2);
        e.fill();
      }
      for (let b = 0; b < BAYS; b++) if (rng.chance(0.5)) plant(g, rng, b * CELL + rng.range(40, 210), y + CELL - 6, 70);
      // A faint reflection over the interior.
      g.fillStyle = 'rgba(160,200,255,0.22)';
      g.fillRect(0, y, W, CELL);
      g.fillStyle = 'rgba(255,255,255,0.25)';
      for (let k = 0; k < 6; k++) {
        const x0 = rng.range(0, W);
        g.beginPath();
        g.moveTo(x0, y + CELL);
        g.lineTo(x0 + 40, y + CELL);
        g.lineTo(x0 + 120, y);
        g.lineTo(x0 + 80, y);
        g.fill();
      }
    } else if (tint) {
      // Smoked glass: a soft diagonal sheen and thin neon glints, no clouds.
      g.fillStyle = 'rgba(255,255,255,0.08)';
      for (let k = 0; k < 5; k++) {
        const x0 = rng.range(-60, W);
        g.beginPath();
        g.moveTo(x0, y + CELL);
        g.lineTo(x0 + 70, y + CELL);
        g.lineTo(x0 + 170, y);
        g.lineTo(x0 + 100, y);
        g.fill();
      }
      for (let k = 0; k < 7; k++) {
        g.fillStyle = rng.pick(['rgba(255,95,183,0.55)', 'rgba(122,92,255,0.5)', 'rgba(67,211,255,0.45)']);
        g.fillRect(rng.range(0, W - 120), y + rng.range(30, CELL - 30), rng.range(40, 140), 3);
      }
      for (let b = 0; b < BAYS * 2; b++) {
        if (!rng.chance(0.45)) continue;
        e.fillStyle = rng.pick(['rgba(255,90,200,0.75)', 'rgba(140,110,255,0.7)', 'rgba(80,220,255,0.6)']);
        e.fillRect(b * (CELL / 2), y, CELL / 2, CELL);
      }
    } else {
      // Clouds drift across the storey, so they span bays like a real reflection.
      cloudStreaks(g, rng, 0, y, W, CELL, office ? ['#ffffff', '#dfe9ff', '#ffd6e6'] : ['#ffc3d8', '#ffe4ee', '#ffffff', '#f6a6c4']);
      if (office && rng.chance(0.7)) {
        // A neighbouring tower reflected in the glass.
        g.fillStyle = 'rgba(255,255,255,0.16)';
        const bx = rng.range(0, W - 200);
        g.fillRect(bx, y + 40, rng.range(90, 200), CELL - 40);
      }
      for (let b = 0; b < BAYS; b++) {
        const x = b * CELL;
        const lights = rng.chance(office ? 0.3 : 0.42);
        if (!office && rng.chance(0.55)) {
          const cw = rng.range(36, 70);
          curtain(g, x + frame, y + 10, cw, CELL - 20, true);
          if (rng.chance(0.6)) curtain(g, x + CELL - frame - cw, y + 10, cw, CELL - 20, false);
          if (lights) {
            e.fillStyle = 'rgba(255,226,170,0.9)';
            e.fillRect(x + frame, y + 10, cw, CELL - 20);
          }
        }
        if (!office && rng.chance(0.3)) plant(g, rng, x + rng.range(70, 190), y + CELL - 10, rng.range(70, 100));
        if (lights) {
          const col = office ? rng.pick(['#eaf1ff', '#fff6d8', '#d9e8ff']) : rng.pick(warm);
          const lg = e.createLinearGradient(0, y, 0, y + CELL);
          lg.addColorStop(0, col);
          lg.addColorStop(1, office ? col : '#b8743a');
          e.fillStyle = lg;
          e.globalAlpha = office ? 0.85 : 1;
          e.fillRect(x + frame, y + frame, CELL - frame * 2, CELL - frame * 2);
          e.globalAlpha = 1;
        }
      }
    }

    // Frames: mullions at every bay (and mid-bay on offices), a transom near the top.
    g.fillStyle = tint ? '#141024' : shop ? '#f7f3ee' : '#eef2fa';
    e.fillStyle = '#000';
    const step = office ? CELL / 2 : CELL;
    for (let x = 0; x <= W; x += step) {
      const fw = x % CELL === 0 ? frame : 4;
      g.fillRect(x - fw / 2, y, fw, CELL);
      e.fillRect(x - fw / 2, y, fw, CELL);
    }
    if (!shop) {
      const ty = y + (office ? CELL * 0.5 : CELL * 0.26);
      g.fillRect(0, ty - 2, W, 4);
      e.fillRect(0, ty - 2, W, 4);
    }
    g.fillRect(0, y, W, 4);
    g.fillRect(0, y + CELL - 4, W, 4);
  }
  return { map: texture(day.c, true), lit: texture(lit.c, true) };
}

// ---------------------------------------------------------------------------- railings

function paintRail() {
  const { c, g } = canvas(256, 64);
  g.fillStyle = '#ffffff';
  for (let x = 2; x < 256; x += 32) g.fillRect(x, 0, 5, 64);
  g.fillRect(0, 26, 256, 3);
  g.fillRect(0, 56, 256, 5);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** World width of one repeat of the railing texture. */
export const RAIL_REPEAT = 2;

// ---------------------------------------------------------------------------- signs

/**
 * Hotel and shop names painted in script on sign towers. These are in-world proper names, like
 * brand names in the UI, so they are not translated.
 */
export const SIGN_NAMES = [
  ['Seaside', 'Plaza'],
  ['Hotel', 'Riviera'],
  ['Coral', 'Court'],
  ['Blue', 'Lagoon'],
  ['Sunset', 'Inn'],
  ['Marina', 'Bay'],
  ['Palm', 'Terrace'],
  ['Pacific'],
];
const SIGN_INK = ['#e8457a', '#2f6fde', '#18a999', '#ff7a45', '#d94a9a', '#3a5bd9', '#f0507a', '#1b9e8f'];
const SIGN_W = 512;
const SIGN_H = 256;
const SCRIPT = '"Brush Script MT", "Segoe Script", "Snell Roundhand", "Lucida Handwriting", cursive';

function paintSigns() {
  const { c, g } = canvas(SIGN_W * 2, SIGN_H * 4);
  SIGN_NAMES.forEach((lines, i) => {
    const x = (i % 2) * SIGN_W;
    const y = Math.floor(i / 2) * SIGN_H;
    g.save();
    g.translate(x + SIGN_W / 2, y + SIGN_H / 2);
    g.rotate(-0.12);
    g.fillStyle = SIGN_INK[i % SIGN_INK.length];
    g.strokeStyle = g.fillStyle;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const size = lines.length > 1 ? 104 : 140;
    g.font = `italic 700 ${size}px ${SCRIPT}`;
    const widest = Math.max(...lines.map((l) => g.measureText(l).width));
    const k = Math.min(1, (SIGN_W * 0.86) / widest);
    g.font = `italic 700 ${Math.floor(size * k)}px ${SCRIPT}`;
    const lh = size * k * 0.92;
    lines.forEach((l, j) => g.fillText(l, (j - (lines.length - 1) / 2) * 34, (j - (lines.length - 1) / 2) * lh - 10));
    // The underline swoosh.
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-SIGN_W * 0.26, SIGN_H * 0.36);
    g.quadraticCurveTo(0, SIGN_H * 0.28, SIGN_W * 0.34, SIGN_H * 0.24);
    g.stroke();
    g.restore();
  });
  return texture(c);
}

export function signUV(i: number): UV4 {
  const col = i % 2;
  const row = Math.floor(i / 2) % 4;
  return [col / 2, 1 - (row + 1) / 4, (col + 1) / 2, 1 - row / 4];
}

// ---------------------------------------------------------------------------- access

let cache: { glass: THREE.Texture; glassLit: THREE.Texture; rail: THREE.Texture; sign: THREE.Texture } | null = null;

export function kitTextures() {
  if (!cache) {
    const glass = paintGlass(new Rng(20260702));
    cache = { glass: glass.map, glassLit: glass.lit, rail: paintRail(), sign: paintSigns() };
  }
  return cache;
}
