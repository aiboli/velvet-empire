/**
 * Signal building blocks for the sounds made in code (audio/synth/). Plain arithmetic on
 * Float32Arrays — no Web Audio — so it runs in a worker, or in Node to inspect the results.
 * Times are in seconds, frequencies in Hz, `sr` is the sample rate.
 */

export type Sig = Float32Array;
/** Left and right. */
export type St = [Sig, Sig];
/** A number, or a value that changes over time (seconds → value). */
export type Param = number | ((t: number) => number);

export const TAU = Math.PI * 2;
const val = (p: Param, t: number) => (typeof p === 'number' ? p : p(t));
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Seeded random numbers (mulberry32), so a sound is the same every time it's made. */
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number): number {
    return Math.floor(this.range(a, b + 1));
  }
  pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.next() * xs.length)];
  }
}

/** The frequency of a MIDI note (69 = A4 = 440 Hz). */
export const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
/** Decibels to a gain. */
export const db = (d: number) => 10 ** (d / 20);
export const samples = (sr: number, sec: number) => Math.max(1, Math.round(sr * sec));
export const silence = (sr: number, sec: number): Sig => new Float32Array(samples(sr, sec));
export const stereo = (sr: number, sec: number): St => [silence(sr, sec), silence(sr, sec)];

/** An exponential glide from a to b over `dur` seconds (after `delay`), then holding b. */
export const glide =
  (a: number, b: number, dur: number, delay = 0) =>
  (t: number) =>
    a * (b / a) ** clamp01((t - delay) / dur);

// ------------------------------------------------------------------ sources

export function white(n: number, rng: Rng): Sig {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = rng.next() * 2 - 1;
  return x;
}

/** Pink noise (Paul Kellet's filter): softer and more natural than white. */
export function pink(n: number, rng: Rng): Sig {
  const x = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = rng.next() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    x[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return x;
}

/** Brown noise: a deep rumble. */
export function brown(n: number, rng: Rng): Sig {
  const x = new Float32Array(n);
  let y = 0;
  for (let i = 0; i < n; i++) {
    y = (y + 0.02 * (rng.next() * 2 - 1)) / 1.02;
    x[i] = y * 3.5;
  }
  return x;
}

const blep = (t: number, dt: number) => {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
};

export type Wave = 'sine' | 'saw' | 'square';

/** An oscillator (saw and square are band-limited, so they don't alias). */
export function osc(n: number, sr: number, freq: Param, wave: Wave = 'sine', phase = 0): Sig {
  const x = new Float32Array(n);
  let ph = phase;
  let f = val(freq, 0);
  const moving = typeof freq !== 'number';
  for (let i = 0; i < n; i++) {
    if (moving) f = (freq as (t: number) => number)(i / sr);
    const dt = f / sr;
    if (wave === 'sine') x[i] = Math.sin(TAU * ph);
    else if (wave === 'saw') x[i] = 2 * ph - 1 - blep(ph, dt);
    else x[i] = (ph < 0.5 ? 1 : -1) + blep(ph, dt) - blep((ph + 0.5) % 1, dt);
    ph += dt;
    ph -= Math.floor(ph);
  }
  return x;
}

// ------------------------------------------------------------------ envelopes

/** Rises over `attack`, then falls exponentially (`tau`: the time to drop to 37%). */
export function ad(n: number, sr: number, attack: number, tau: number): Sig {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    x[i] = t < attack ? Math.sin((Math.PI / 2) * (t / attack)) : Math.exp(-(t - attack) / tau);
  }
  return x;
}

/** Straight lines through [time, level] points (held after the last one). */
export function env(n: number, sr: number, pts: [number, number][]): Sig {
  const x = new Float32Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    while (k < pts.length - 2 && t > pts[k + 1][0]) k++;
    const [t0, v0] = pts[k];
    const [t1, v1] = pts[Math.min(k + 1, pts.length - 1)];
    x[i] = t <= t0 ? v0 : t >= t1 ? v1 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return x;
}

/**
 * A smooth random curve between `lo` and `hi`, changing about every `period` seconds, that
 * joins up with itself at the end (so loops built from it are seamless).
 */
export function wander(n: number, sr: number, rng: Rng, period: number, lo: number, hi: number): Sig {
  const knots = Math.max(2, Math.round(n / sr / period));
  const v = Array.from({ length: knots }, () => rng.range(lo, hi));
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = (i / n) * knots;
    const k = Math.floor(p);
    const u = p - k;
    const w = 0.5 - 0.5 * Math.cos(Math.PI * u);
    x[i] = v[k % knots] * (1 - w) + v[(k + 1) % knots] * w;
  }
  return x;
}

// ------------------------------------------------------------------ filters

export type FilterType = 'lp' | 'hp' | 'bp' | 'peak';

/** A biquad filter (RBJ cookbook). Frequency and Q can move over time. */
export function filter(x: Sig, sr: number, type: FilterType, freq: Param, q: Param = 0.707, gainDb = 0): Sig {
  const y = new Float32Array(x.length);
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const set = (t: number) => {
    const f = Math.min(Math.max(val(freq, t), 10), sr * 0.45);
    const Q = Math.max(0.1, val(q, t));
    const w = (TAU * f) / sr;
    const cs = Math.cos(w);
    const al = Math.sin(w) / (2 * Q);
    let c0: number, c1: number, c2: number, d0: number, d1: number, d2: number;
    if (type === 'peak') {
      const A = 10 ** (gainDb / 40);
      [c0, c1, c2, d0, d1, d2] = [1 + al * A, -2 * cs, 1 - al * A, 1 + al / A, -2 * cs, 1 - al / A];
    } else {
      [d0, d1, d2] = [1 + al, -2 * cs, 1 - al];
      if (type === 'lp') [c0, c1, c2] = [(1 - cs) / 2, 1 - cs, (1 - cs) / 2];
      else if (type === 'hp') [c0, c1, c2] = [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2];
      else [c0, c1, c2] = [al, 0, -al];
    }
    b0 = c0 / d0;
    b1 = c1 / d0;
    b2 = c2 / d0;
    a1 = d1 / d0;
    a2 = d2 / d0;
  };
  const moving = typeof freq !== 'number' || typeof q !== 'number';
  set(0);
  for (let i = 0; i < x.length; i++) {
    if (moving && (i & 31) === 0) set(i / sr);
    const xi = x[i];
    const yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = xi;
    y2 = y1;
    y1 = yi;
    y[i] = yi;
  }
  return y;
}

/** A gentle soft clip: warmth on loud parts, nothing on quiet ones. */
export function saturate(x: Sig, drive: number): Sig {
  const k = Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) / k;
  return x;
}

// ------------------------------------------------------------------ mixing

/** Multiplies in place by a gain or another signal. */
export function mul(a: Sig, b: Sig | number): Sig {
  if (typeof b === 'number') for (let i = 0; i < a.length; i++) a[i] *= b;
  else for (let i = 0; i < a.length; i++) a[i] *= i < b.length ? b[i] : 0;
  return a;
}

/** Adds `src` into `dst` starting at `at` seconds. */
export function place(dst: Sig, src: Sig, sr: number, at: number, g = 1): Sig {
  const o = Math.round(at * sr);
  const end = Math.min(src.length, dst.length - o);
  for (let i = Math.max(0, -o); i < end; i++) dst[o + i] += src[i] * g;
  return dst;
}

/** Equal-power pan of a mono signal (−1 left … 1 right). */
export function pan(x: Sig, p: number): St {
  const a = ((Math.max(-1, Math.min(1, p)) + 1) * Math.PI) / 4;
  return [mul(x.slice(), Math.cos(a) * Math.SQRT2), mul(x.slice(), Math.sin(a) * Math.SQRT2)];
}

/** Pans a mono signal while it plays (`p` over time). */
export function panMove(x: Sig, sr: number, p: (t: number) => number): St {
  const L = new Float32Array(x.length);
  const R = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const a = ((Math.max(-1, Math.min(1, p(i / sr))) + 1) * Math.PI) / 4;
    L[i] = x[i] * Math.cos(a) * Math.SQRT2;
    R[i] = x[i] * Math.sin(a) * Math.SQRT2;
  }
  return [L, R];
}

/** Adds a sound into a stereo mix at `at` seconds (a mono sound is panned to `p`). */
export function placeSt(dst: St, src: St | Sig, sr: number, at: number, g = 1, p = 0): St {
  const s = src instanceof Float32Array ? pan(src, p) : src;
  place(dst[0], s[0], sr, at, g);
  place(dst[1], s[1], sr, at, g);
  return dst;
}

export const mono = (s: St): Sig => {
  const x = new Float32Array(s[0].length);
  for (let i = 0; i < x.length; i++) x[i] = (s[0][i] + s[1][i]) * 0.5;
  return x;
};

// ------------------------------------------------------------------ space

const COMBS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const ALLPASSES = [556, 441, 341, 225];
const SPREAD = 23;

export interface ReverbOpts {
  /** 0–1: how big the room is (how long the tail). */
  room?: number;
  /** 0–1: how quickly the highs die away. */
  damp?: number;
  wet?: number;
  dry?: number;
  /** 0–1: stereo width of the tail. */
  width?: number;
  /** Seconds before the tail starts. */
  pre?: number;
}

/** Freeverb (Jezar's algorithm). Leave room after the sound for the tail. */
export function reverb(dry: St | Sig, sr: number, o: ReverbOpts = {}): St {
  const [inL, inR] = dry instanceof Float32Array ? [dry, dry] : dry;
  const fb = (o.room ?? 0.6) * 0.28 + 0.7;
  const d1 = (o.damp ?? 0.4) * 0.4;
  const wet = (o.wet ?? 0.25) * 3;
  const width = o.width ?? 1;
  const dryG = o.dry ?? 1;
  const k = sr / 44100;
  const line = (len: number) => ({ b: new Float32Array(Math.max(1, Math.round(len * k))), i: 0, s: 0 });
  const cl = COMBS.map((c) => line(c));
  const cr = COMBS.map((c) => line(c + SPREAD));
  const al = ALLPASSES.map((c) => line(c));
  const ar = ALLPASSES.map((c) => line(c + SPREAD));
  const pre = Math.round((o.pre ?? 0) * sr);
  const n = inL.length;
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const w1 = wet * (width / 2 + 0.5);
  const w2 = wet * ((1 - width) / 2);
  const comb = (c: { b: Sig; i: number; s: number }, x: number) => {
    const y = c.b[c.i];
    c.s = y * (1 - d1) + c.s * d1;
    c.b[c.i] = x + c.s * fb;
    if (++c.i >= c.b.length) c.i = 0;
    return y;
  };
  const allpass = (a: { b: Sig; i: number }, x: number) => {
    const bo = a.b[a.i];
    a.b[a.i] = x + bo * 0.5;
    if (++a.i >= a.b.length) a.i = 0;
    return bo - x;
  };
  for (let i = 0; i < n; i++) {
    const j = i - pre;
    const x = j >= 0 ? (inL[j] + inR[j]) * 0.015 : 0;
    let sl = 0;
    let sr2 = 0;
    for (const c of cl) sl += comb(c, x);
    for (const c of cr) sr2 += comb(c, x);
    for (const a of al) sl = allpass(a, sl);
    for (const a of ar) sr2 = allpass(a, sr2);
    L[i] = sl * w1 + sr2 * w2 + inL[i] * dryG;
    R[i] = sr2 * w1 + sl * w2 + inR[i] * dryG;
  }
  return [L, R];
}

// ------------------------------------------------------------------ finishing

export function peakOf(chs: Sig[]): number {
  let p = 0;
  for (const c of chs) for (let i = 0; i < c.length; i++) p = Math.max(p, Math.abs(c[i]));
  return p;
}

/** Weights a signal roughly the way the ear hears loudness (less bass, a little more presence). */
const weigh = (c: Sig, sr: number) => filter(filter(c, sr, 'hp', 90, 0.5), sr, 'peak', 3000, 0.7, 4);

/**
 * How loud a sound is, in dBFS: `short` is its loudest 100 ms (how a short sound is heard),
 * otherwise the average over the whole (for loops).
 */
export function loudness(chs: Sig[], sr: number, short: boolean): number {
  const w = chs.map((c) => weigh(c, sr));
  const n = w[0].length;
  const pow = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    let p = 0;
    for (const c of w) p += c[i] * c[i];
    pow[i + 1] = pow[i] + p / w.length;
  }
  if (!short) return 10 * Math.log10(pow[n] / n + 1e-12);
  const win = Math.round(sr * 0.1);
  const hop = Math.max(1, Math.round(sr * 0.005));
  let best = 0;
  for (let s = -win + hop; s < n; s += hop) {
    const a = Math.max(0, s);
    const b = Math.min(n, s + win);
    best = Math.max(best, (pow[b] - pow[a]) / win);
  }
  return 10 * Math.log10(best + 1e-12);
}

/** Scales to a loudness (see `loudness`), never letting peaks go over `ceiling` dBFS. */
export function level(chs: Sig[], sr: number, target: number, short: boolean, ceiling = -1): Sig[] {
  let g = db(target - loudness(chs, sr, short));
  const pk = peakOf(chs) * g;
  if (pk > db(ceiling)) g *= db(ceiling) / pk;
  for (const c of chs) mul(c, g);
  return chs;
}

/** Short fades at the ends, so nothing clicks. */
export function fades(chs: Sig[], sr: number, inSec: number, outSec: number): Sig[] {
  for (const c of chs) {
    const a = Math.min(c.length, samples(sr, inSec));
    const b = Math.min(c.length, samples(sr, outSec));
    for (let i = 0; i < a; i++) c[i] *= i / a;
    for (let i = 0; i < b; i++) c[c.length - 1 - i] *= i / b;
  }
  return chs;
}

/**
 * Makes a seamless loop of `loopSec` from a longer signal: the extra at the end is crossfaded
 * into the start.
 */
export function loopify(chs: Sig[], sr: number, loopSec: number): Sig[] {
  const L = samples(sr, loopSec);
  return chs.map((x) => {
    const X = x.length - L;
    const y = x.slice(0, L);
    for (let i = 0; i < X && i < L; i++) {
      const a = (i / X) * (Math.PI / 2);
      y[i] = x[i] * Math.sin(a) + x[L + i] * Math.cos(a);
    }
    return y;
  });
}

/** Wraps everything past `loopSec` back onto the start (events and echoes that run over the loop's end). */
export function fold(chs: Sig[], sr: number, loopSec: number): Sig[] {
  const L = samples(sr, loopSec);
  return chs.map((x) => {
    const y = x.slice(0, L);
    for (let i = L; i < x.length; i++) y[i % L] += x[i];
    return y;
  });
}

/** Adds signals of possibly different lengths (the result is as long as the first). */
export function addTo(dst: Sig[], src: Sig[], g = 1): Sig[] {
  dst.forEach((d, i) => place(d, src[i] ?? src[0], 1, 0, g));
  return dst;
}
