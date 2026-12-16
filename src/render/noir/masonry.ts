import type { Geo, UV4, V3 } from '../kit/geo';
import { shade } from './dockGear';
import { tags, type LightTag } from './light';
import { beam, Face, para, type NoirParts } from './parts';
import type { ScrapId } from './scrapArt';
import { SURF } from './surface';
import { factoryUV, homeUV } from './textures';

/**
 * The stonemason's and the ironmonger's yard for the buildings of which there is only one
 * (station, hotel, city hall, café): arched windows, columns, balustrades, domes, mansards,
 * globe lamps, flagpoles. Local space as everywhere: ground at y = 0, the front faces +z.
 */

export const IRON = 0x232b2f, BRASS = 0xb8935a, COPPER = 0x4f7d6b, LAMPLIGHT = 0xffc27a;

/** A shade over a lamp: as a flat thing it glows this much less than a bare bulb, or the whole front washes out. */
const SHADED = 0.42;

type Box = readonly [x0: number, z0: number, x1: number, z1: number];

// ------------------------------------------------------------------------------- openings

/** An arch on a face: a band `t` wide round a half-ellipse, standing `out` from it. */
export function arch(g: Geo, f: Face, cx: number, y: number, rx: number, ry: number, t: number, out: number, color: number, n = 10, from = 0) {
  const at = (a: number, k: number, o: number) => f.at(cx + f.right * Math.cos(a) * (rx + k), y + Math.sin(a) * (ry + k), o);
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (1 - i / n), b = Math.PI * (1 - (i + 1) / n);
    g.quad(at(a, 0, out), at(b, 0, out), at(b, t, out), at(a, t, out), color);
    g.quad(at(a, t, out), at(b, t, out), at(b, t, from), at(a, t, from), color);
    g.quad(at(a, 0, from), at(b, 0, from), at(b, 0, out), at(a, 0, out), color);
  }
}

/** The glass in an arch: a half-ellipse cut from one cell of the window atlas. */
export function fan(p: NoirParts, f: Face, cx: number, y: number, rx: number, ry: number, out: number, uv: UV4, tag: LightTag, n = 10) {
  const [u0, v0, u1, v1] = uv;
  const at = (a: number) => f.at(cx + f.right * Math.cos(a) * rx, y + Math.sin(a) * ry, out);
  const t = (a: number): [number, number] => [(u0 + u1) / 2 + (Math.cos(a) * (u1 - u0)) / 2, v0 + Math.sin(a) * (v1 - v0)];
  p.win.light(tag);
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * i) / n, b = (Math.PI * (i + 1)) / n;
    p.win.tri(f.at(cx, y, out), at(a), at(b), 0xffffff, [(u0 + u1) / 2, v0], t(a), t(b));
  }
}

/** A tall window under a round arch: `h` up to the spring of the arch, which adds half its width again. */
export function archWindow(p: NoirParts, f: Face, cx: number, y: number, w: number, h: number, tag: LightTag, stone: number, { bar = IRON, uv = homeUV(0), key = true, t = 0.2 } = {}) {
  const g = p.solid, r = w / 2;
  p.pane(f.side, cx - r, cx + r, y, y + h, f.plane + f.sign * 0.03, uv, tag);
  const [u0, v0, u1, v1] = uv;
  fan(p, f, cx, y + h, r, r, 0.03, [u0, v0 + (v1 - v0) * 0.55, u1, v1 - (v1 - v0) * 0.06], tag, 8);
  g.surf(SURF.plain);
  f.box(g, cx - 0.03, cx + 0.03, y, y + h + r * 0.96, 0.03, 0.08, bar);
  f.box(g, cx - r, cx + r, y + h - 0.04, y + h + 0.04, 0.03, 0.09, bar);
  f.box(g, cx - r, cx + r, y + h * 0.5 - 0.025, y + h * 0.5 + 0.025, 0.03, 0.08, bar);
  g.surf(SURF.stone);
  for (const s of [-1, 1]) f.box(g, cx + s * r, cx + s * (r + t), y, y + h, 0, 0.12, stone);
  arch(g, f, cx, y + h, r, r, t, 0.12, stone, 8);
  f.box(g, cx - r - t - 0.06, cx + r + t + 0.06, y - 0.16, y, 0, 0.2, stone, true);
  if (key) f.box(g, cx - 0.11, cx + 0.11, y + h + r - 0.02, y + h + r + t + 0.1, 0, 0.18, stone, true);
  g.surf(SURF.plain);
}

/** A sash window in a stone surround; `head` adds a hood over it, a pediment or a flat one. */
export function sash(p: NoirParts, f: Face, cx: number, y: number, w: number, h: number, room: number, tag: LightTag, stone: number, head: 'flat' | 'gable' | 'none' = 'flat', frame: 0 | 1 = 1) {
  const g = p.solid, r = w / 2;
  p.pane(f.side, cx - r, cx + r, y, y + h, f.plane + f.sign * 0.025, homeUV(frame * 8 + (room % 8)), tag);
  g.surf(SURF.stone);
  for (const s of [-1, 1]) f.box(g, cx + s * r, cx + s * (r + 0.11), y, y + h, 0, 0.08, stone);
  f.box(g, cx - r - 0.17, cx + r + 0.17, y - 0.12, y, 0, 0.18, stone, true);
  f.box(g, cx - r - 0.11, cx + r + 0.11, y + h, y + h + 0.16, 0, 0.1, stone, true);
  if (head !== 'none') f.box(g, cx - r - 0.2, cx + r + 0.2, y + h + 0.16, y + h + 0.24, 0, 0.22, stone, true);
  if (head === 'gable') {
    const k = r + 0.2, at = (s: number, yy: number, o: number) => f.at(cx + f.right * s, y + h + 0.24 + yy, o);
    g.tri(at(-k, 0, 0.16), at(k, 0, 0.16), at(0, 0.34, 0.16), stone);
    g.quad(at(k, 0, 0.16), at(k, 0, 0), at(0, 0.34, 0), at(0, 0.34, 0.16), stone);
    g.quad(at(-k, 0, 0), at(-k, 0, 0.16), at(0, 0.34, 0.16), at(0, 0.34, 0), stone);
  }
  g.surf(SURF.plain);
}

/** A round clock face with its ring and hour marks. The hands are moved by noir/clocks.ts. */
export function clockFace(p: NoirParts, f: Face, s: number, y: number, r: number, tag: LightTag, rim = BRASS) {
  const g = p.solid.surf(SURF.plain), n = 20, at = (a: number, k: number, o: number) => f.at(s + f.right * Math.cos(a) * k, y + Math.sin(a) * k, o);
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n, b = (2 * Math.PI * (i + 1)) / n;
    p.glow.light(tag).tri(f.at(s, y, 0.06), at(a, r, 0.06), at(b, r, 0.06), 0xf0cf92);
    g.quad(at(a, r, 0.1), at(a, r * 1.14, 0.1), at(b, r * 1.14, 0.1), at(b, r, 0.1), rim);
    g.quad(at(a, r * 1.14, 0.1), at(a, r * 1.14, 0), at(b, r * 1.14, 0), at(b, r * 1.14, 0.1), rim);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6, long = i % 3 ? 0.1 : 0.2, wide = (i % 3 ? 0.03 : 0.05) * r;
    const c = Math.cos(a), d = Math.sin(a), q = (k: number, w: number) => f.at(s + f.right * (c * k - d * w), y + d * k + c * w, 0.072);
    g.quad(q(r * (0.94 - long), -wide), q(r * 0.94, -wide), q(r * 0.94, wide), q(r * (0.94 - long), wide), 0x1c2022);
  }
  p.dial(f.side, s, y, f.plane + f.sign * 0.06, r);
}

// ------------------------------------------------------------------------------- orders

/** A column on a square plinth, with a ring of acanthus standing in for its capital. */
export function column(g: Geo, x: number, z: number, y0: number, y1: number, r: number, color: number, n = 12) {
  const cap = Math.min(0.6, (y1 - y0) * 0.12);
  g.surf(SURF.stone).box(x - r * 1.45, y0, z - r * 1.45, x + r * 1.45, y0 + cap * 0.4, z + r * 1.45, color);
  g.prism(x, z, y0 + cap * 0.4, y0 + cap * 0.75, r * 1.22, n, color);
  g.prism(x, z, y0 + cap * 0.75, y1 - cap, r, n, color, 0, Math.PI * 2, false);
  g.prism(x, z, y1 - cap, y1 - cap * 0.82, r * 1.14, n, color);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, c = Math.cos(a), s = Math.sin(a);
    beam(g, [x + c * r * 0.95, y1 - cap * 0.85, z + s * r * 0.95], [x + c * r * 1.35, y1 - cap * 0.28, z + s * r * 1.35], r * 0.32, shade(color, 0.94));
  }
  g.prism(x, z, y1 - cap * 0.8, y1 - cap * 0.25, r * 1.05, 8, color);
  g.box(x - r * 1.5, y1 - cap * 0.25, z - r * 1.5, x + r * 1.5, y1, z + r * 1.5, color, true);
  g.surf(SURF.plain);
}

/** A cornice round a box: three steps outwards, and dentils under the lowest. */
export function cornice(g: Geo, [x0, z0, x1, z1]: Box, y: number, h: number, out: number, color: number, dentils = 0.42) {
  g.surf(SURF.stone);
  const step = (k: number, a: number, b: number) => g.box(x0 - out * k, y + h * a, z0 - out * k, x1 + out * k, y + h * b, z1 + out * k, color, true);
  step(0.3, 0, 0.34);
  step(0.72, 0.5, 0.72);
  step(1, 0.72, 1);
  if (!dentils) return void g.surf(SURF.plain);
  const teeth = (f: Face, s0: number, s1: number) => {
    const n = Math.max(1, Math.round((s1 - s0) / dentils));
    for (let i = 0; i < n; i++) {
      const s = s0 + ((s1 - s0) * (i + 0.5)) / n;
      f.box(g, s - dentils * 0.24, s + dentils * 0.24, y + h * 0.34, y + h * 0.5, 0, out * 0.62, color, true);
    }
  };
  teeth(new Face('+z', z1), x0, x1);
  teeth(new Face('-z', z0), x0, x1);
  teeth(new Face('+x', x1), z0, z1);
  teeth(new Face('-x', x0), z0, z1);
  g.surf(SURF.plain);
}

/** Squared corner stones, long and short, up the four corners of a box. */
export function quoins(g: Geo, [x0, z0, x1, z1]: Box, y0: number, y1: number, color: number, size = 0.42) {
  g.surf(SURF.stone);
  const n = Math.round((y1 - y0) / size);
  for (let i = 0; i < n; i++) {
    const a = y0 + ((y1 - y0) * i) / n + 0.02, b = y0 + ((y1 - y0) * (i + 1)) / n - 0.02, l = i % 2 ? 0.34 : 0.6, m = i % 2 ? 0.6 : 0.34;
    for (const [x, sx] of [[x0, 1], [x1, -1]] as const) for (const [z, sz] of [[z0, 1], [z1, -1]] as const) g.box(x - sx * 0.05, a, z - sz * 0.05, x + sx * l, b, z + sz * m, color);
  }
  g.surf(SURF.plain);
}

/** A stone balustrade from a to b: posts, little turned balusters and a rail. */
export function balustrade(g: Geo, a: readonly [number, number], b: readonly [number, number], y: number, h: number, color: number, gap = 0.34, urns = false) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], at = (s: number): [number, number] => [a[0] + u[0] * s, a[1] + u[1] * s];
  const bays = Math.max(1, Math.round(long / 2.4));
  g.surf(SURF.stone);
  beam(g, [a[0], y + h - 0.06, a[1]], [b[0], y + h - 0.06, b[1]], 0.15, color);
  beam(g, [a[0], y + 0.06, a[1]], [b[0], y + 0.06, b[1]], 0.14, color);
  for (let i = 0; i <= bays; i++) {
    const [x, z] = at((long * i) / bays);
    g.box(x - 0.15, y, z - 0.15, x + 0.15, y + h + 0.08, z + 0.15, color);
    if (urns) {
      g.cone(x, z, y + h + 0.28, -0.22, 0.17, 7, color);
      g.prism(x, z, y + h + 0.26, y + h + 0.4, 0.19, 7, color);
    }
    if (i === bays) break;
    const n = Math.max(1, Math.round(long / bays / gap));
    for (let k = 1; k < n; k++) {
      const [bx, bz] = at((long * (i + k / n)) / bays);
      g.prism(bx, bz, y + 0.1, y + h * 0.5, 0.07, 5, color, 0, Math.PI * 2, false);
      g.prism(bx, bz, y + h * 0.5, y + h - 0.1, 0.045, 5, color, 0, Math.PI * 2, false);
    }
  }
  g.surf(SURF.plain);
}

/** A flight of steps down towards the front of a face, full width, from height `y` to the ground. */
export function steps(g: Geo, f: Face, s0: number, s1: number, y: number, out: number, depth: number, n: number, color: number) {
  g.surf(SURF.stone);
  for (let i = 0; i < n; i++) f.box(g, s0, s1, 0, y - (y * i) / n - (i ? 0 : 0.001), out + (depth * i) / n - (i ? 0.02 : 0), out + (depth * (i + 1)) / n, i % 2 ? shade(color, 0.95) : color);
  g.surf(SURF.plain);
}

// ------------------------------------------------------------------------------- roofs

/** A ribbed dome over (cx, cz): a half-ellipsoid `r` wide and `h` tall. */
export function dome(g: Geo, cx: number, cz: number, y: number, r: number, h: number, color: number, n = 16, rib: number | null = null, rows = 6, top = 1) {
  const at = (i: number, j: number, k = 1): V3 => {
    const t = ((Math.PI / 2) * top * j) / rows, a = (2 * Math.PI * i) / n;
    return [cx + Math.cos(a) * Math.cos(t) * r * k, y + Math.sin(t) * h * (1 + (k - 1) * 1.2), cz + Math.sin(a) * Math.cos(t) * r * k];
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) g.quad(at(i + 1, j), at(i, j), at(i, j + 1), at(i + 1, j + 1), (i + j) % 2 ? color : shade(color, 0.93));
  if (rib !== null) for (let i = 0; i < n; i += 2) for (let j = 0; j < rows; j++) beam(g, at(i, j, 1.01), at(i, j + 1, 1.01), 0.11, rib);
}

/** A mansard: four steep sides drawn in by `inset`, and a flat deck behind a ridge rail. */
export function mansard(g: Geo, [x0, z0, x1, z1]: Box, y: number, h: number, inset: number, color: number, ridge: number) {
  const a: V3[] = [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]];
  const b: V3[] = [[x0 + inset, y + h, z1 - inset], [x1 - inset, y + h, z1 - inset], [x1 - inset, y + h, z0 + inset], [x0 + inset, y + h, z0 + inset]];
  g.surf(SURF.slate);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    // A slight kick at the eaves, as the copper runs out over the gutter.
    const mid = (p: V3, q: V3): V3 => [p[0] + (q[0] - p[0]) * 0.62, y + h * 0.4, p[2] + (q[2] - p[2]) * 0.62];
    const mi = mid(a[i], b[i]), mj = mid(a[j], b[j]);
    g.quad(a[i], a[j], mj, mi, color);
    g.quad(mi, mj, b[j], b[i], shade(color, 1.08));
  }
  g.surf(SURF.tar).quad(b[0], b[1], b[2], b[3], 0x2b2f33);
  g.surf(SURF.plain);
  for (let i = 0; i < 4; i++) {
    beam(g, b[i], b[(i + 1) % 4], 0.2, ridge);
    beam(g, a[i], b[i], 0.16, ridge);
  }
}

/** Iron cresting along a ridge: little spikes with a rail through them. */
export function cresting(g: Geo, a: V3, b: V3, h: number, color: number, gap = 0.5) {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / gap));
  const at = (t: number, y: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + y, a[2] + (b[2] - a[2]) * t];
  beam(g, at(0, h * 0.5), at(1, h * 0.5), 0.045, color);
  for (let i = 0; i <= n; i++) {
    const [x, y, z] = at(i / n, 0);
    g.cone(x, z, y, i % 4 ? h : h * 1.5, 0.07, 4, color);
  }
}

// ------------------------------------------------------------------------------- ironwork

/** A cast-iron lamp standard with one, two or three globes. */
export function globeLamp(p: NoirParts, x: number, z: number, h: number, globes: 1 | 2 | 3 | 5, seed: number, { y = 0, color = LAMPLIGHT, pool = 5, power = 0.26, iron = IRON } = {}) {
  const g = p.solid.surf(SURF.plain), tag = tags.lamp(seed), globe = tags.underLamp(seed, SHADED);
  g.prism(x, z, y, y + 0.16, 0.27, 8, iron);
  g.prism(x, z, y + 0.16, y + 0.62, 0.17, 8, iron);
  g.prism(x, z, y + 0.62, y + 0.7, 0.2, 8, iron);
  g.prism(x, z, y + 0.7, y + h, 0.07, 8, iron);
  g.prism(x, z, y + h * 0.62, y + h * 0.62 + 0.07, 0.12, 8, iron);
  const ball = (bx: number, by: number, bz: number, r: number) => {
    g.prism(bx, bz, by - r * 1.3, by - r * 0.75, r * 0.6, 7, iron);
    const s = p.glow.light(globe);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) {
      const q = (a: number, b: number): V3 => {
        const t = -Math.PI / 2 + (Math.PI * b) / 4, u = (Math.PI * a) / 4;
        return [bx + Math.cos(u) * Math.cos(t) * r, by + Math.sin(t) * r, bz + Math.sin(u) * Math.cos(t) * r];
      };
      s.quad(q(i + 1, j), q(i, j), q(i, j + 1), q(i + 1, j + 1), color);
    }
    g.cone(bx, bz, by + r * 0.9, 0.12, 0.07, 6, iron);
  };
  if (globes !== 2) ball(x, y + h + 0.3, z, 0.25);
  if (globes > 1) {
    const arms = globes === 5 ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 0], [-1, 0]];
    for (const [a, b] of arms) {
      const e: V3 = [x + a * 0.52, y + h - 0.16, z + b * 0.52];
      beam(g, [x, y + h - 0.5, z], [x + a * 0.34, y + h - 0.44, z + b * 0.34], 0.06, iron);
      beam(g, [x + a * 0.34, y + h - 0.44, z + b * 0.34], e, 0.06, iron);
      ball(e[0], e[1] + 0.24, e[2], 0.2);
    }
  }
  p.emit(x, y + h, z, { color, tag, pool, power, halo: 1.5 });
}

/** A lantern on a bracket beside a door. */
export function lantern(p: NoirParts, f: Face, s: number, y: number, seed: number, { color = LAMPLIGHT, pool = 3, power = 0.24, size = 0.13 } = {}) {
  const g = p.solid.surf(SURF.plain), tag = tags.lamp(seed), [x, , z] = f.at(s, y, 0.3);
  f.box(g, s - 0.03, s + 0.03, y + size * 2, y + size * 2 + 0.05, 0, 0.32, IRON);
  f.box(g, s - 0.06, s + 0.06, y - 0.1, y + size * 2 + 0.16, 0, 0.04, IRON);
  g.cone(x, z, y + size * 1.3, size, size * 1.5, 6, IRON);
  p.lit(x - size, y - size, z - size, x + size, y + size * 1.3, z + size, color, tags.underLamp(seed, 0.6));
  g.box(x - size * 1.1, y - size * 1.3, z - size * 1.1, x + size * 1.1, y - size, z + size * 1.1, IRON, true);
  p.emit(x, y, z, { color, tag, pool, power, halo: 0.8 });
}

/** A flagpole with its flag hanging out on what wind there is, towards `dir` (a unit vector on the level). */
export function flagpole(p: NoirParts, x: number, y: number, z: number, h: number, flag: ScrapId, size: number, dir: readonly [number, number] = [1, 0], r = 0.05) {
  const g = p.solid.surf(SURF.plain);
  g.prism(x, z, y, y + h, r, 7, 0xb9b3a2, 0, Math.PI * 2, false);
  g.prism(x, z, y + h, y + h + r * 3.2, r * 1.8, 7, BRASS);
  const top = y + h - 0.1, at = (s: number, d: number): V3 => [x + dir[0] * s, top - d, z + dir[1] * s];
  p.scrap.hang(flag, at(r, 0), at(r + size, size * 0.14), size * 0.66, { swing: 0.2, cols: 6, rows: 3, fold: size * 0.1, both: true });
}

/** An awning of striped cloth between s0 and s1, dropping `fall` over `out` metres, with a scalloped edge. */
export function awning(g: Geo, f: Face, s0: number, s1: number, y: number, out: number, fall: number, a: number, b: number, stripe = 0.34) {
  const n = Math.max(2, Math.round((s1 - s0) / stripe));
  for (let i = 0; i < n; i++) {
    const p = s0 + ((s1 - s0) * i) / n, q = s0 + ((s1 - s0) * (i + 1)) / n, c = i % 2 ? b : a, [l, r] = f.right > 0 ? [p, q] : [q, p];
    g.quad(f.at(l, y - fall, out), f.at(r, y - fall, out), f.at(r, y, 0.02), f.at(l, y, 0.02), c);
    g.quad(f.at(r, y - fall - 0.02, out), f.at(l, y - fall - 0.02, out), f.at(l, y - 0.02, 0.02), f.at(r, y - 0.02, 0.02), shade(c, 0.6));
    g.quad(f.at(l, y - fall - 0.2, out), f.at(r, y - fall - 0.2, out), f.at(r, y - fall, out), f.at(l, y - fall, out), c);
    g.tri(f.at(l, y - fall - 0.2, out), f.at((l + r) / 2, y - fall - 0.3, out), f.at(r, y - fall - 0.2, out), c);
  }
  for (const s of [s0, s1]) beam(g, f.at(s, y - fall - 0.04, 0.02), f.at(s, y - fall, out), 0.035, IRON);
}

/** A clipped bay tree in a tub. */
export function topiary(g: Geo, x: number, z: number, y = 0, tub = 0x7a2a26, balls = 2) {
  g.surf(SURF.plain).prism(x, z, y, y + 0.42, 0.26, 8, tub);
  g.prism(x, z, y + 0.36, y + 0.44, 0.29, 8, BRASS);
  g.prism(x, z, y + 0.42, y + 1.2, 0.035, 5, 0x4c3a2a);
  for (let i = 0; i < balls; i++) {
    const r = 0.34 - i * 0.09, c = y + 0.86 + i * 0.52;
    dome(g, x, z, c, r, r, 0x3f5a38, 8, null, 3);
    dome(g, x, z, c, r, -r * 0.8, 0x2f452b, 8, null, 2);
  }
}

/** A square stone tub with a low hedge in it, and a bench's height of rim. */
export function planter(g: Geo, x0: number, z0: number, x1: number, z1: number, stone: number) {
  g.surf(SURF.stone).box(x0, 0, z0, x1, 0.46, z1, stone);
  g.box(x0 - 0.07, 0.46, z0 - 0.07, x1 + 0.07, 0.54, z1 + 0.07, shade(stone, 1.1), true);
  g.surf(SURF.grass).box(x0 + 0.12, 0.5, z0 + 0.12, x1 - 0.12, 0.86, z1 - 0.12, 0x3c5535);
  g.surf(SURF.plain);
}

/** A glass-and-iron canopy on chains over a door: s0..s1 wide, `out` deep, bulbs chasing along its edge. */
export function marquee(p: NoirParts, f: Face, s0: number, s1: number, y: number, out: number, { glass = 0x5f7d7a, trim = BRASS, bulbs = true, wall = 1.5, drop = 0.34 } = {}) {
  const g = p.solid.surf(SURF.plain), tag = tags.lamp(0.22), n = Math.max(2, Math.round((s1 - s0) / 0.9));
  f.box(g, s0, s1, y - 0.04, y, 0, out, glass, true);
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    f.box(g, s - 0.03, s + 0.03, y, y + 0.06, 0, out, IRON);
  }
  // The soffit is all frosted glass with lamps behind it.
  f.quadOn(g, s0, s1, y - 0.04, y - 0.04, 0, glass);
  const m = f.at((s0 + s1) / 2, 0, out * 0.55), under = (a: number, b: number, o0: number, o1: number) => {
    const c = f.at(a, y - 0.1, o0), d = f.at(b, y - 0.06, o1);
    p.lit(Math.min(c[0], d[0]), y - 0.1, Math.min(c[2], d[2]), Math.max(c[0], d[0]), y - 0.06, Math.max(c[2], d[2]), 0xffcf90, tags.underLamp(0.22, 0.5));
  };
  for (let i = 0; i < n; i++) under(s0 + ((s1 - s0) * (i + 0.2)) / n, s0 + ((s1 - s0) * (i + 0.8)) / n, out * 0.25, out * 0.8);
  f.box(g, s0 - 0.06, s1 + 0.06, y - drop, y + 0.12, out - 0.02, out + 0.08, trim, true);
  for (const s of [s0, s1]) f.box(g, s - 0.05, s + 0.05, y - drop, y + 0.12, 0, out, trim, true);
  if (bulbs) {
    const k = Math.round((s1 - s0) / 0.3);
    for (let i = 0; i <= k; i++) for (const yy of [y - drop + 0.04, y + 0.08]) {
      const [x, , z] = f.at(s0 + ((s1 - s0) * i) / k, 0, out + 0.11);
      p.lit(x - 0.035, yy - 0.035, z - 0.035, x + 0.035, yy + 0.035, z + 0.035, 0xffe0a0, tags.chase(i));
    }
  }
  for (const s of [s0 + 0.25, s1 - 0.25]) beam(g, f.at(s, y + 0.1, out - 0.1), f.at(s, y + wall, 0.04), 0.045, IRON);
  p.emit(m[0], 0.3, m[2], { color: 0xffdca4, tag, pool: Math.max(4, (s1 - s0) * 0.7), power: 0.34, halo: 1.2 });
}

/** Two brass posts and a velvet rope between them. */
export function rope(g: Geo, x0: number, z0: number, x1: number, z1: number, color = 0x8c2430, y = 0) {
  for (const [x, z] of [[x0, z0], [x1, z1]]) {
    g.prism(x, z, y, y + 0.05, 0.15, 8, BRASS);
    g.prism(x, z, y, y + 0.92, 0.03, 6, BRASS);
    g.prism(x, z, y + 0.92, y + 1.0, 0.055, 6, BRASS);
  }
  const at = (t: number): V3 => [x0 + (x1 - x0) * t, y + 0.86 - Math.sin(Math.PI * t) * 0.24, z0 + (z1 - z0) * t];
  for (let i = 0; i < 6; i++) beam(g, at(i / 6), at((i + 1) / 6), 0.05, color);
}

/** Suitcases, hat boxes and a trunk, stacked however they came off the train. */
export function luggage(g: Geo, x: number, z: number, y: number, pick: number) {
  const hides = [0x7d4b2c, 0x5b3626, 0x8c6a3f, 0x3f4a52, 0x6e2d28, 0x9a7d55];
  const c = (i: number) => hides[(pick + i) % hides.length];
  const bag = (x0: number, y0: number, z0: number, w: number, h: number, d: number, color: number) => {
    g.box(x0 - w / 2, y0, z0 - d / 2, x0 + w / 2, y0 + h, z0 + d / 2, color, true);
    for (const e of [-0.28, 0.28]) g.box(x0 + e * w - 0.02, y0 - 0.005, z0 - d / 2 - 0.01, x0 + e * w + 0.02, y0 + h + 0.012, z0 + d / 2 + 0.01, shade(color, 0.55));
    g.box(x0 - 0.07, y0 + h, z0 - 0.02, x0 + 0.07, y0 + h + 0.05, z0 + 0.02, 0x2a211c);
  };
  bag(x, y, z, 0.86, 0.4, 0.5, c(0));
  if (pick % 3) bag(x + 0.04, y + 0.45, z - 0.02, 0.62, 0.22, 0.42, c(1));
  else {
    g.prism(x - 0.12, z, y + 0.42, y + 0.68, 0.21, 10, c(2));
    g.prism(x - 0.12, z, y + 0.66, y + 0.72, 0.225, 10, shade(c(2), 1.25));
  }
  if (pick % 2) bag(x + 0.66, y, z + 0.1, 0.2, 0.46, 0.6, c(3));
}

/** A railway barrow, its platform loaded, its handle towards +x. */
export function barrow(g: Geo, x: number, z: number, y: number, pick: number, color = 0x2f4a42) {
  for (const a of [-0.55, 0.55]) for (const b of [-0.3, 0.3]) tyre(g, x + a, y + 0.16, z + b, 0.16);
  g.surf(SURF.wood).box(x - 0.9, y + 0.3, z - 0.4, x + 0.9, y + 0.38, z + 0.4, 0x8b6a45, true);
  g.surf(SURF.plain).box(x - 0.92, y + 0.26, z - 0.42, x + 0.92, y + 0.31, z + 0.42, color, true);
  for (const b of [-0.34, 0.34]) beam(g, [x + 0.88, y + 0.34, z + b], [x + 1.06, y + 1.02, z + b], 0.045, color);
  beam(g, [x + 1.06, y + 1.02, z - 0.34], [x + 1.06, y + 1.02, z + 0.34], 0.045, color);
  luggage(g, x - 0.42, z, y + 0.38, pick);
  luggage(g, x + 0.42, z - 0.04, y + 0.38, pick + 4);
}

/** A little wheel with its axle along z. */
export function tyre(g: Geo, x: number, y: number, z: number, r: number, color = 0x1a1b1d, w = 0.08) {
  const n = 9, at = (a: number, zz: number): V3 => [x + Math.cos(a) * r, y + Math.sin(a) * r, zz];
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n, b = (2 * Math.PI * (i + 1)) / n;
    g.quad(at(b, z + w / 2), at(a, z + w / 2), at(a, z - w / 2), at(b, z - w / 2), color);
    g.tri([x, y, z + w / 2], at(a, z + w / 2), at(b, z + w / 2), color);
    g.tri([x, y, z - w / 2], at(b, z - w / 2), at(a, z - w / 2), color);
  }
}

/** Spear-topped railings from a to b on a stone kerb. */
export function railings(g: Geo, a: readonly [number, number], b: readonly [number, number], h = 1.1, color = IRON, gap = 0.2) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(long / gap));
  const at = (t: number, y: number): V3 => [a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t];
  beam(g, at(0, 0.05), at(1, 0.05), 0.14, 0x7a766c);
  for (const y of [0.2, h - 0.14]) beam(g, at(0, y), at(1, y), 0.045, color);
  for (let i = 0; i <= n; i++) {
    const [x, , z] = at(i / n, 0), post = i % 12 === 0 || i === n;
    const r = post ? 0.045 : 0.018;
    g.box(x - r, 0.1, z - r, x + r, post ? h + 0.06 : h, z + r, color);
    g.cone(x, z, post ? h + 0.06 : h, post ? 0.16 : 0.1, r * 2, 4, post ? BRASS : color);
  }
}

/** A short round bollard. */
export function bollard(g: Geo, x: number, z: number, color = IRON) {
  g.prism(x, z, 0, 0.1, 0.17, 8, color);
  g.prism(x, z, 0.1, 0.72, 0.11, 8, color);
  g.prism(x, z, 0.6, 0.66, 0.14, 8, color);
  g.cone(x, z, 0.72, 0.1, 0.12, 8, color);
}

/** A café table with a cloth and two or three bentwood chairs. */
export function table(g: Geo, x: number, z: number, y: number, seats: number, turn: number, cloth = 0xe8dcc0, chair = 0x5c3a26) {
  g.prism(x, z, y, y + 0.04, 0.22, 8, IRON);
  g.prism(x, z, y, y + 0.7, 0.035, 6, IRON);
  g.prism(x, z, y + 0.7, y + 0.75, 0.42, 10, cloth);
  g.prism(x, z, y + 0.58, y + 0.7, 0.425, 10, shade(cloth, 0.9), 0, Math.PI * 2, false);
  g.prism(x + 0.12, z - 0.08, y + 0.75, y + 0.84, 0.05, 6, 0x2f4f7a);
  g.prism(x - 0.14, z + 0.1, y + 0.75, y + 0.83, 0.05, 6, 0xf2ead6);
  for (let i = 0; i < seats; i++) {
    const a = turn + (2 * Math.PI * i) / seats, c = Math.cos(a), s = Math.sin(a), cx = x + c * 0.82, cz = z + s * 0.82;
    g.prism(cx, cz, y + 0.42, y + 0.47, 0.2, 8, chair);
    for (const [p, q] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) beam(g, [cx + p, y, cz + q], [cx + p * 0.8, y + 0.43, cz + q * 0.8], 0.03, chair);
    const b: V3 = [cx + c * 0.19 - s * 0.16, y + 0.45, cz + s * 0.19 + c * 0.16], d: V3 = [cx + c * 0.19 + s * 0.16, y + 0.45, cz + s * 0.19 - c * 0.16];
    const up = (v: V3, h: number): V3 => [v[0] + c * 0.06, v[1] + h, v[2] + s * 0.06];
    beam(g, b, up(b, 0.42), 0.032, chair);
    beam(g, d, up(d, 0.42), 0.032, chair);
    beam(g, up(b, 0.42), up(d, 0.42), 0.05, chair);
    beam(g, up(b, 0.22), up(d, 0.22), 0.03, chair);
  }
}

/** Pigeons about their business: a few small grey bodies on a spot of ground or a ledge. */
export function pigeons(g: Geo, spots: readonly (readonly [x: number, y: number, z: number, turn: number])[]) {
  for (const [x, y, z, turn] of spots) {
    const c = Math.cos(turn), s = Math.sin(turn), at = (a: number, b: number, h: number): V3 => [x + c * a - s * b, y + h, z + s * a + c * b];
    const grey = (Math.abs(x * 7 + z * 13) | 0) % 3 ? 0x7c8490 : 0xa7a39a;
    beam(g, at(-0.1, 0, 0.1), at(0.07, 0, 0.12), 0.1, grey);
    beam(g, at(-0.19, 0, 0.1), at(-0.08, 0, 0.1), 0.05, 0x4d5560);
    beam(g, at(0.08, 0, 0.14), at(0.12, 0, 0.21), 0.055, 0x4f6a6a);
    beam(g, at(0.13, 0, 0.2), at(0.17, 0, 0.19), 0.02, 0xc08a50);
    beam(g, at(0, 0.02, 0), at(0, 0.02, 0.08), 0.015, 0xa05a4a);
  }
}

/** A barrel-vaulted skylight along z: glass between iron ribs, from x0 to x1, rising `h`. */
export function vault(p: NoirParts, [x0, z0, x1, z1]: Box, y: number, h: number, glass: number, seed: number, bays = 6, n = 10) {
  const g = p.solid.surf(SURF.plain), cx = (x0 + x1) / 2, r = (x1 - x0) / 2, uv = factoryUV(0);
  const at = (i: number, z: number, k = 1): V3 => [cx - Math.cos((Math.PI * i) / n) * r * k, y + Math.sin((Math.PI * i) / n) * h * k, z];
  for (let b = 0; b < bays; b++) {
    const a = z0 + ((z1 - z0) * b) / bays, c = z0 + ((z1 - z0) * (b + 1)) / bays;
    for (let i = 0; i < n; i++) {
      const lit = i > 1 && i < n - 2;
      if (lit) p.win.light(tags.window((seed + b * 0.31 + i * 0.17) % 0.4, 1.4)).quad(at(i, c), at(i + 1, c), at(i + 1, a), at(i, a), 0xffffff, uv);
      else g.surf(SURF.slate).quad(at(i, c), at(i + 1, c), at(i + 1, a), at(i, a), glass);
    }
  }
  g.surf(SURF.plain);
  for (let b = 0; b <= bays; b++) for (let i = 0; i < n; i++) beam(g, at(i, z0 + ((z1 - z0) * b) / bays, 1.01), at(i + 1, z0 + ((z1 - z0) * b) / bays, 1.01), 0.1, IRON);
  for (const i of [2, n / 2, n - 2]) beam(g, at(i, z0, 1.012), at(i, z1, 1.012), 0.09, IRON);
}

export { beam, para, shade };
