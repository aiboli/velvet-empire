import * as THREE from 'three';
import { sound } from '../audio/engine';

/**
 * Painted textures for the title room: the laptop's screen, the poster, the city outside the
 * window, the floorboards and the keyboard. Everything is drawn in code, like the rest of the game,
 * and none of it has words on it, so nothing here needs translating.
 */

type G = CanvasRenderingContext2D;

function canvas(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function toTexture(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A seeded random stream, so the room looks the same every time. */
export function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** The VelvetOS rose (the same shapes as the logo icon), centred on (cx, cy), `size` across. */
export function drawRose(g: G, cx: number, cy: number, size: number) {
  const k = size / 24;
  const at = (x: number, y: number): [number, number] => [cx + (x - 12) * k, cy + (y - 12) * k];
  const petal = (x: number, y: number, rx: number, ry: number, fill: string) => {
    const [px, py] = at(x, y);
    g.beginPath();
    g.ellipse(px, py, rx * k, ry * k, 0, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  petal(12, 6.7, 3.7, 5, '#ff5c93');
  petal(17.3, 12, 5, 3.7, '#ff8ab4');
  petal(12, 17.3, 3.7, 5, '#e23a73');
  petal(6.7, 12, 5, 3.7, '#ffb0cd');
  petal(12, 12, 2.5, 2.5, '#fff5f9');
}

/** The boot screen's look, shared with the page that takes over from it (see TitleScreen). */
export const BOOT = {
  bg: '#0a0b20',
  glow: 'rgba(255, 92, 147, 0.16)',
  /** Logo size and glow radius as a fraction of the screen's height. */
  logo: 0.24,
  glowR: 0.5,
};

/**
 * The laptop's screen. Idle, it shows a VelvetOS desktop with a window, a blinking cursor and
 * now and then a notification sliding in; when the game starts it fades to the boot logo.
 */
export class ScreenTexture {
  readonly tex: THREE.CanvasTexture;
  static readonly W = 1024;
  static readonly H = 636;
  private g: G;
  private c: HTMLCanvasElement;
  private time = 0;
  /** 0 = desktop, 1 = boot screen. */
  private boot = 0;
  private bootTarget = 0;
  private toast = { t: -1, next: 3.5 };
  private blinkOn = true;
  private dirty = true;

  constructor() {
    [this.c, this.g] = canvas(ScreenTexture.W, ScreenTexture.H);
    this.tex = toTexture(this.c);
    this.draw();
  }

  /** Fades to the boot logo. */
  startBoot() {
    this.bootTarget = 1;
  }

  update(dt: number) {
    this.time += dt;
    if (this.boot !== this.bootTarget) {
      this.boot = Math.min(1, this.boot + dt / 0.45);
      this.dirty = true;
    }
    if (this.boot < 1) {
      const blink = Math.floor(this.time / 0.55) % 2 === 0;
      if (blink !== this.blinkOn) {
        this.blinkOn = blink;
        this.dirty = true;
      }
      const tt = this.toast;
      if (tt.t < 0) {
        tt.next -= dt;
        if (tt.next <= 0) {
          tt.t = 0;
          // Heard from across the room (the laptop is right of centre).
          sound.play('title.laptop', { pan: 0.3 });
        }
      } else {
        tt.t += dt;
        this.dirty = true;
        if (tt.t > 4.2) {
          tt.t = -1;
          tt.next = 8 + Math.random() * 6;
        }
      }
    }
    if (this.dirty) this.draw();
  }

  private draw() {
    this.dirty = false;
    const g = this.g;
    const W = ScreenTexture.W;
    const H = ScreenTexture.H;
    if (this.boot < 1) this.drawDesktop(g, W, H);
    if (this.boot > 0) {
      g.globalAlpha = this.boot * this.boot * (3 - 2 * this.boot);
      drawBoot(g, W, H);
      g.globalAlpha = 1;
    }
    this.tex.needsUpdate = true;
  }

  private drawDesktop(g: G, W: number, H: number) {
    // Wallpaper: dusk blue with the faint skyline the real desktop has.
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1d2a78');
    sky.addColorStop(0.65, '#4b63c6');
    sky.addColorStop(1, '#7f86d8');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    const r = rand(7);
    g.fillStyle = 'rgba(20, 24, 70, 0.55)';
    for (let x = 0; x < W; ) {
      const w = 30 + r() * 60;
      const h = 60 + r() * 150;
      g.fillRect(x, H - 40 - h, w, h + 40);
      x += w + r() * 8;
    }

    // Desktop icons down the left.
    const tints = ['#ff8ab4', '#7fb2ff', '#8be0b0', '#ffd27a'];
    for (let i = 0; i < 4; i++) {
      roundRect(g, 26, 26 + i * 76, 48, 48, 10);
      g.fillStyle = 'rgba(232, 238, 255, 0.9)';
      g.fill();
      roundRect(g, 38, 38 + i * 76, 24, 24, 5);
      g.fillStyle = tints[i];
      g.fill();
    }

    // A window behind, then the one in front.
    const win = (x: number, y: number, w: number, h: number, body: string, bar: string) => {
      g.save();
      g.shadowColor = 'rgba(8, 10, 40, 0.45)';
      g.shadowBlur = 24;
      g.shadowOffsetY = 8;
      roundRect(g, x, y, w, h, 10);
      g.fillStyle = body;
      g.fill();
      g.restore();
      g.save();
      roundRect(g, x, y, w, h, 10);
      g.clip();
      g.fillStyle = bar;
      g.fillRect(x, y, w, 30);
      g.restore();
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.arc(x + w - 20 - i * 20, y + 15, 5, 0, Math.PI * 2);
        g.fillStyle = 'rgba(90, 100, 150, 0.45)';
        g.fill();
      }
    };
    win(250, 70, 470, 300, '#c3cdf0', '#d6ddf7');
    const x0 = 330;
    const y0 = 128;
    win(x0, y0, 540, 340, '#eef1fc', '#f8f9ff');
    g.fillStyle = '#dfe5f8';
    g.fillRect(x0, y0 + 30, 130, 310);
    g.fillStyle = '#c4cbe6';
    for (let i = 0; i < 6; i++) g.fillRect(x0 + 18, y0 + 52 + i * 30, 70 + ((i * 37) % 30), 10);
    const lines = [300, 340, 260, 320, 180];
    g.fillStyle = '#b5bedf';
    lines.forEach((len, i) => g.fillRect(x0 + 160, y0 + 58 + i * 34, len, 12));
    if (this.blinkOn) {
      g.fillStyle = '#3a4580';
      g.fillRect(x0 + 160 + lines[4] + 6, y0 + 58 + 4 * 34 - 4, 3, 20);
    }

    // Taskbar.
    g.fillStyle = 'rgba(12, 16, 52, 0.88)';
    g.fillRect(0, H - 44, W, 44);
    drawRose(g, 26, H - 22, 26);
    for (let i = 0; i < 7; i++) {
      roundRect(g, W / 2 - 112 + i * 34, H - 34, 24, 24, 6);
      g.fillStyle = i === 2 ? 'rgba(255, 138, 180, 0.9)' : 'rgba(200, 210, 255, 0.55)';
      g.fill();
    }
    g.fillStyle = 'rgba(200, 210, 255, 0.6)';
    g.fillRect(W - 70, H - 30, 46, 8);
    g.fillRect(W - 62, H - 18, 38, 6);

    // A notification sliding in from the right.
    const t = this.toast.t;
    if (t >= 0) {
      const ease = (k: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
      const k = t < 3.6 ? ease(t / 0.45) : 1 - ease((t - 3.6) / 0.45);
      const w = 270;
      const x = W - 16 - w * k;
      const y = H - 44 - 96;
      g.save();
      g.shadowColor = 'rgba(8, 10, 40, 0.5)';
      g.shadowBlur = 20;
      roundRect(g, x, y, w, 82, 12);
      g.fillStyle = '#f5f7ff';
      g.fill();
      g.restore();
      g.beginPath();
      g.arc(x + 38, y + 41, 20, 0, Math.PI * 2);
      g.fillStyle = '#ff8ab4';
      g.fill();
      g.fillStyle = '#4a5280';
      g.fillRect(x + 72, y + 24, 90, 11);
      g.fillStyle = '#a9b1d3';
      g.fillRect(x + 72, y + 46, 160, 9);
    }
  }
}

/** The boot screen: the rose on deep blue. The page copies this exactly when the camera arrives. */
function drawBoot(g: G, W: number, H: number) {
  g.fillStyle = BOOT.bg;
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, H * BOOT.glowR);
  glow.addColorStop(0, BOOT.glow);
  glow.addColorStop(1, 'rgba(255, 92, 147, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  drawRose(g, W / 2, H / 2, H * BOOT.logo);
}

/** Film-noir poster: a man in a fedora against a skyline, in dark reds. */
export function posterTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 680;
  const [c, g] = canvas(W, H);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#6a2630');
  bg.addColorStop(0.55, '#4a1a24');
  bg.addColorStop(1, '#2a0e16');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // Skyline.
  const r = rand(21);
  g.fillStyle = '#2a0c14';
  for (let x = 10; x < W - 10; ) {
    const w = 22 + r() * 40;
    const h = 120 + r() * 220 + (x > 60 && x < 140 ? 120 : 0);
    g.fillRect(x, H - 60 - h, w, h);
    if (r() < 0.3) g.fillRect(x + w / 2 - 2, H - 60 - h - 30, 4, 30);
    x += w;
  }
  g.fillRect(0, H - 70, W, 70);
  // The man: coat, collar, head, hat.
  g.fillStyle = '#180609';
  g.beginPath();
  g.moveTo(170, H);
  g.lineTo(205, 420);
  g.quadraticCurveTo(250, 360, 320, 352);
  g.lineTo(355, 352);
  g.quadraticCurveTo(450, 368, 500, 450);
  g.lineTo(512, H);
  g.closePath();
  g.fill();
  g.beginPath(); // turned-up collar
  g.moveTo(286, 300);
  g.lineTo(262, 395);
  g.lineTo(330, 350);
  g.lineTo(372, 395);
  g.lineTo(372, 300);
  g.closePath();
  g.fill();
  g.beginPath(); // head
  g.ellipse(334, 262, 44, 58, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath(); // nose and chin in profile
  g.moveTo(292, 248);
  g.lineTo(276, 276);
  g.lineTo(296, 282);
  g.lineTo(300, 306);
  g.lineTo(318, 318);
  g.closePath();
  g.fill();
  g.save(); // hat
  g.translate(336, 214);
  g.rotate(-0.08);
  g.beginPath();
  g.ellipse(0, 0, 108, 15, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(-58, 2);
  g.lineTo(-48, -62);
  g.quadraticCurveTo(0, -78, 50, -60);
  g.lineTo(62, 2);
  g.closePath();
  g.fill();
  g.fillStyle = '#5a1c26';
  g.fillRect(-56, -16, 116, 9);
  g.restore();
  // Border and a little wear.
  g.strokeStyle = 'rgba(255, 200, 190, 0.18)';
  g.lineWidth = 6;
  g.strokeRect(18, 18, W - 36, H - 36);
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = `rgba(0, 0, 0, ${r() * 0.12})`;
    g.fillRect(r() * W, r() * H, 2, 2);
  }
  return toTexture(c);
}

/** The city at dusk outside the window, with lit windows that come and go. */
export class CityTexture {
  readonly tex: THREE.CanvasTexture;
  private g: G;
  private wins: { x: number; y: number; w: number; h: number; on: boolean; color: string }[] = [];
  private acc = 0;
  private r = rand(99);

  constructor() {
    const W = 2048;
    const H = 768;
    const [c, g] = canvas(W, H);
    this.g = g;
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1a0c26');
    sky.addColorStop(0.35, '#4a173a');
    sky.addColorStop(0.62, '#b8405a');
    sky.addColorStop(0.72, '#e2706a');
    sky.addColorStop(1, '#3a1222');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    const sun = g.createRadialGradient(W * 0.38, H * 0.7, 0, W * 0.38, H * 0.7, H * 0.5);
    sun.addColorStop(0, 'rgba(255, 170, 130, 0.55)');
    sun.addColorStop(1, 'rgba(255, 120, 110, 0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, W, H);

    const r = this.r;
    const layer = (base: number, minH: number, maxH: number, color: string, winColor: string, lit: number, cell: number) => {
      for (let x = -20; x < W; ) {
        const w = cell * (3 + Math.floor(r() * 5));
        const h = minH + r() * (maxH - minH);
        const top = base - h;
        g.fillStyle = color;
        g.fillRect(x, top, w, H - top);
        if (r() < 0.25) g.fillRect(x + w * 0.4, top - 26, 6, 26);
        for (let wy = top + cell; wy < base - cell; wy += cell * 1.6) {
          for (let wx = x + cell * 0.6; wx < x + w - cell; wx += cell * 1.3) {
            const on = r() < lit;
            const win = { x: wx, y: wy, w: cell * 0.55, h: cell * 0.7, on, color: r() < 0.8 ? winColor : '#ffb48a' };
            this.wins.push(win);
            this.paint(win, color);
          }
        }
        x += w + r() * cell;
      }
    };
    layer(H * 0.78, 90, 260, '#4a1d3a', '#f0b070', 0.22, 12);
    layer(H * 0.92, 140, 380, '#24101e', '#ffd08a', 0.3, 18);
    // Two neon signs.
    g.fillStyle = '#ff3b6a';
    g.fillRect(W * 0.55, H * 0.6, 60, 14);
    g.fillStyle = '#5ad1ff';
    g.fillRect(W * 0.22, H * 0.66, 40, 10);
    this.tex = toTexture(c);
  }

  private paint(win: { x: number; y: number; w: number; h: number; on: boolean; color: string }, off = '#2a1222') {
    this.g.fillStyle = win.on ? win.color : off;
    this.g.fillRect(win.x, win.y, win.w, win.h);
  }

  update(dt: number) {
    this.acc += dt;
    if (this.acc < 1.1) return;
    this.acc = 0;
    for (let i = 0; i < 3; i++) {
      const w = this.wins[Math.floor(this.r() * this.wins.length)];
      w.on = !w.on;
      this.paint(w, '#2c1424');
    }
    this.tex.needsUpdate = true;
  }
}

/** Dark floorboards running away from the camera. */
export function floorTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const [c, g] = canvas(W, H);
  const r = rand(5);
  const boards = 6;
  const bw = W / boards;
  for (let i = 0; i < boards; i++) {
    let y = -r() * 400;
    while (y < H) {
      const len = 300 + r() * 500;
      const l = 22 + r() * 6;
      g.fillStyle = `hsl(${345 + r() * 10}, ${14 + r() * 6}%, ${l}%)`;
      g.fillRect(i * bw, y, bw, len);
      g.fillStyle = 'rgba(0, 0, 0, 0.45)';
      g.fillRect(i * bw, y, bw, 2);
      y += len;
    }
    g.fillStyle = 'rgba(0, 0, 0, 0.5)';
    g.fillRect(i * bw, 0, 2, H);
  }
  const tex = toTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** The laptop's deck: keys and a trackpad. */
export function keyboardTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 352;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#3b4058';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#1c1f2e';
  const kx = 40;
  const ky = 26;
  const kw = (W - 80) / 14;
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 14; i++) {
      if (row === 4 && i > 3 && i < 10) continue;
      roundRect(g, kx + i * kw + 2, ky + row * 34 + 2, kw - 4, 28, 4);
      g.fill();
    }
  }
  roundRect(g, kx + 4 * kw + 2, ky + 4 * 34 + 2, 6 * kw - 4, 28, 4);
  g.fill();
  roundRect(g, W / 2 - 90, 214, 180, 112, 8);
  g.fillStyle = '#343850';
  g.fill();
  return toTexture(c);
}
