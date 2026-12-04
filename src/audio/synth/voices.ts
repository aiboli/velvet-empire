import { TAU, ad, env, filter, glide, mul, osc, pan, panMove, pink, place, samples, type Param, type Rng, type Sig, type St, white, brown } from './dsp';

/**
 * Instruments and noises for the sounds made in code. Each returns a fresh signal; `vel` is how
 * hard it's played (0–1).
 */

/** Below Nyquist with a margin, or not at all. */
const ok = (f: number, sr: number) => f < sr * 0.45;

/** A short felt-and-wood knock at the start of a struck note. */
function strike(sr: number, rng: Rng, n: number, cutoff: number, tau: number, g: number): Sig {
  return mul(filter(mul(white(n, rng), ad(n, sr, 0.0003, tau)), sr, 'lp', cutoff), g);
}

// ------------------------------------------------------------------ tuned percussion

export interface NoteOpts {
  dur?: number;
  vel?: number;
  /** Decay time of the main tone (to 37%). */
  tau?: number;
}

/** A soft mallet on a metal bar, vibraphone-like: VelvetOS's notification instrument. `trem`: the vibes' motor (0–1). */
export function vibes(sr: number, rng: Rng, f: number, o: NoteOpts & { trem?: number; bright?: number } = {}): Sig {
  const dur = o.dur ?? 1.2;
  const vel = o.vel ?? 1;
  const tau = o.tau ?? 0.6;
  const trem = o.trem ?? 0;
  const br = o.bright ?? 1;
  const n = samples(sr, dur);
  const x = new Float32Array(n);
  const p4 = ok(4 * f, sr) ? 0.24 * br : 0;
  const p10 = ok(9.9 * f, sr) ? 0.06 * br : 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const a = t < 0.0015 ? t / 0.0015 : 1;
    let v = Math.sin(TAU * f * t) * Math.exp(-t / tau);
    if (p4) v += p4 * Math.sin(TAU * 4 * f * t) * Math.exp(-t / (tau * 0.2));
    if (p10) v += p10 * Math.sin(TAU * 9.9 * f * t) * Math.exp(-t / 0.035);
    if (trem) v *= 1 - trem * (0.5 - 0.5 * Math.cos(TAU * 5.4 * t));
    x[i] = v * a * vel;
  }
  return place(x, strike(sr, rng, samples(sr, 0.02), 1800, 0.004, 0.12 * vel), sr, 0);
}

/** Bending modes of a free bar: glass, wood or metal depending on pitch and decay. */
const BAR = [1, 2.756, 5.404, 8.933];

/** A struck bar: glassy when high and ringing, a wooden knock when low and short. */
export function bar(sr: number, rng: Rng, f: number, o: NoteOpts & { gains?: number[]; hard?: number } = {}): Sig {
  const dur = o.dur ?? 0.6;
  const vel = o.vel ?? 1;
  const tau = o.tau ?? 0.2;
  const g = o.gains ?? [1, 0.4, 0.16, 0.06];
  const n = samples(sr, dur);
  const x = new Float32Array(n);
  const modes = BAR.map((r, k) => ({ w: TAU * f * r, g: ok(f * r, sr) ? g[k] ?? 0 : 0, tau: tau / [1, 2.2, 4.5, 9][k], ph: rng.next() * 0.2 }));
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const a = t < 0.0008 ? t / 0.0008 : 1;
    let v = 0;
    for (const m of modes) if (m.g) v += m.g * Math.sin(m.w * t + m.ph) * Math.exp(-t / m.tau);
    x[i] = v * a * vel;
  }
  return place(x, mul(filter(mul(white(samples(sr, 0.01), rng), ad(samples(sr, 0.01), sr, 0.0002, 0.0015)), sr, 'hp', 2000), (o.hard ?? 0.3) * vel), sr, 0);
}

/** A small bright bell (a shop bell, a cash register's “ching”): inharmonic, shimmering. */
export function bell(sr: number, rng: Rng, f: number, o: NoteOpts = {}): Sig {
  const dur = o.dur ?? 1.2;
  const vel = o.vel ?? 1;
  const tau = o.tau ?? 0.6;
  const n = samples(sr, dur);
  const x = new Float32Array(n);
  const parts = [
    [1, 1, 1],
    [2.0, 0.55, 0.7],
    [2.92, 0.45, 0.45],
    [4.16, 0.3, 0.3],
    [5.43, 0.18, 0.2],
  ]
    .filter(([r]) => ok(f * r, sr))
    .map(([r, g, k]) => ({ w: TAU * f * r, w2: TAU * (f * r + 0.9 + rng.next()), g, tau: tau * k }));
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const a = t < 0.0006 ? t / 0.0006 : 1;
    let v = 0;
    // Each partial beats against a slightly detuned twin: the shimmer of a real bell.
    for (const p of parts) v += p.g * (Math.sin(p.w * t) + 0.6 * Math.sin(p.w2 * t)) * Math.exp(-t / p.tau);
    x[i] = v * a * vel * 0.6;
  }
  return x;
}

/** An electric piano (Rhodes-like, two-operator FM with a tine), warm with a soft chorus. */
export function rhodes(sr: number, rng: Rng, f: number, o: NoteOpts = {}): Sig {
  const dur = o.dur ?? 1.5;
  const vel = o.vel ?? 0.8;
  const tau = o.tau ?? 1.7 * (262 / f) ** 0.35;
  const n = samples(sr, dur);
  const x = new Float32Array(n);
  const f2 = f * 1.0011;
  const ph = rng.next() * TAU;
  const tine = ok(7 * f, sr) ? 0.16 * vel : 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const a = t < 0.002 ? t / 0.002 : 1;
    const idx = (0.35 + 1.5 * vel) * Math.exp(-t / 0.22) + 0.25 * vel;
    const m1 = Math.sin(TAU * f * t);
    const m2 = Math.sin(TAU * f2 * t + ph);
    let v = Math.sin(TAU * f * t + idx * m1) + 0.55 * Math.sin(TAU * f2 * t + ph + idx * 0.8 * m2);
    if (tine) v += tine * Math.sin(TAU * 7 * f * t) * Math.exp(-t / 0.05);
    x[i] = v * a * Math.exp(-t / tau) * vel * 0.65;
  }
  return filter(x, sr, 'lp', 5200, 0.6);
}

/** A plucked upright bass (Karplus-Strong with a round body underneath). */
export function bass(sr: number, rng: Rng, f: number, o: NoteOpts = {}): Sig {
  const dur = o.dur ?? 1.2;
  const vel = o.vel ?? 0.8;
  const tau = o.tau ?? 0.8;
  const n = samples(sr, dur);
  const N = Math.max(2, Math.round(sr / f));
  // A finger, not a pick: soften the excitation.
  let line = white(N, rng);
  for (let pass = 0; pass < 3; pass++) {
    let s = 0;
    for (let i = 0; i < N; i++) line[i] = s = s * 0.55 + line[i] * 0.45;
  }
  line = mul(line, vel);
  const g = Math.exp(-1 / (tau * sr));
  const x = new Float32Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const y = line[k];
    const nx = line[(k + 1) % N];
    line[k] = g * (0.5 * (y + nx));
    x[i] = y;
    if (++k >= N) k = 0;
  }
  const out = filter(x, sr, 'lp', 900, 0.6);
  place(out, mul(osc(n, sr, f), ad(n, sr, 0.004, tau * 0.6)), sr, 0, 0.3 * vel);
  place(out, strike(sr, rng, samples(sr, 0.05), 300, 0.012, 0.35 * vel), sr, 0);
  return out;
}

/** A soft string pad: detuned saws through a moving low-pass, spread across the stereo field. */
export function pad(sr: number, rng: Rng, notes: number[], o: { dur: number; attack: number; release: number; cutoff: Param; detune?: number; vel?: number }): St {
  const n = samples(sr, o.dur);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const dt = o.detune ?? 8;
  for (const f of notes) {
    for (const v of [-1, 0, 1]) {
      const s = osc(n, sr, f * 2 ** ((v * dt) / 1200), 'saw', rng.next());
      place(L, s, sr, 0, v <= 0 ? (v ? 1 : 0.7) : 0);
      place(R, s, sr, 0, v >= 0 ? (v ? 1 : 0.7) : 0);
    }
  }
  const shape = env(n, sr, [
    [0, 0],
    [o.attack, 1],
    [Math.max(o.attack, o.dur - o.release), 0.8],
    [o.dur, 0],
  ]);
  const g = (o.vel ?? 0.3) / notes.length;
  return [mul(mul(filter(L, sr, 'lp', o.cutoff, 0.6), shape), g), mul(mul(filter(R, sr, 'lp', o.cutoff, 0.6), shape), g)];
}

/** Brushes on a snare: a tap, and/or a swish. */
export function brush(sr: number, rng: Rng, o: { dur?: number; tap?: number; swish?: number; swishLen?: number } = {}): Sig {
  const dur = o.dur ?? 0.6;
  const n = samples(sr, dur);
  const sl = o.swishLen ?? 0.4;
  const e = mul(ad(n, sr, 0.0008, 0.04), o.tap ?? 1);
  place(
    e,
    env(n, sr, [
      [0, 0],
      [sl * 0.55, 1],
      [sl, 0],
    ]),
    sr,
    0,
    0.35 * (o.swish ?? 0),
  );
  return filter(filter(mul(white(n, rng), e), sr, 'bp', 4200, 0.55), sr, 'hp', 1200);
}

// ------------------------------------------------------------------ interface sounds

export interface TickOpts {
  dur?: number;
  /** The click's noise band. */
  f?: number;
  q?: number;
  tau?: number;
  noise?: number;
  /** A short pitched ring inside the click. */
  tone?: number;
  toneF?: number;
  toneTau?: number;
  /** A low knock under it. */
  body?: number;
  bodyF?: number;
  bodyTau?: number;
}

/** A click: a burst of filtered noise, optionally with a pitched ring and a low knock. */
export function tick(sr: number, rng: Rng, o: TickOpts = {}): Sig {
  const n = samples(sr, o.dur ?? 0.05);
  const x = mul(filter(mul(white(n, rng), ad(n, sr, 0.0002, o.tau ?? 0.002)), sr, 'bp', o.f ?? 3000, o.q ?? 1), 3 * (o.noise ?? 1));
  if (o.tone) place(x, mul(osc(n, sr, o.toneF ?? 1500), ad(n, sr, 0.0004, o.toneTau ?? 0.005)), sr, 0, o.tone);
  if (o.body) {
    const bf = o.bodyF ?? 200;
    place(x, mul(osc(n, sr, glide(bf, bf * 0.75, 0.02)), ad(n, sr, 0.0008, o.bodyTau ?? 0.01)), sr, 0, o.body);
  }
  return x;
}

/** Air moving: noise through a band that slides from f0 to f1, loudest at `peak` (0–1 of the way). */
export function swish(sr: number, rng: Rng, o: { dur: number; f0: number; f1: number; q?: number; peak?: number }): Sig {
  const n = samples(sr, o.dur);
  const pk = o.peak ?? 0.5;
  const shape = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = i / n;
    shape[i] = u < pk ? Math.sin((Math.PI / 2) * (u / pk)) ** 2 : (1 - (u - pk) / (1 - pk)) ** 2;
  }
  const band = glide(o.f0, o.f1, o.dur);
  const x = filter(filter(pink(n, rng), sr, 'bp', band, o.q ?? 1.2), sr, 'lp', (t) => band(t) * 2.2);
  return mul(mul(x, shape), 4);
}

/** A soft rising bubble pop. */
export function pop(sr: number, f0: number, f1: number, o: { dur?: number; tau?: number } = {}): Sig {
  const n = samples(sr, o.dur ?? 0.06);
  return mul(osc(n, sr, glide(f0, f1, 0.025)), ad(n, sr, 0.0015, o.tau ?? 0.025));
}

/** A dull low knock (a rubber stamp landing, a drawer shutting). */
export function thud(sr: number, rng: Rng, f: number, o: { dur?: number; tau?: number; noise?: number } = {}): Sig {
  const n = samples(sr, o.dur ?? 0.2);
  const tau = o.tau ?? 0.05;
  const x = mul(osc(n, sr, glide(f, f * 0.6, 0.08)), ad(n, sr, 0.0015, tau));
  return place(x, mul(filter(mul(white(n, rng), ad(n, sr, 0.0005, tau * 0.6)), sr, 'lp', 450), o.noise ?? 0.8), sr, 0);
}

// ------------------------------------------------------------------ money and footsteps

/** One coin ringing (bending modes of a thin disc). */
export function coin(sr: number, rng: Rng, f: number, o: { vel?: number; tau?: number } = {}): Sig {
  const tau = o.tau ?? 0.09;
  const n = samples(sr, tau * 5);
  const x = new Float32Array(n);
  const modes = [
    [1, 1, 1],
    [2.41, 0.7, 0.7],
    [3.88, 0.45, 0.5],
    [5.55, 0.25, 0.35],
  ]
    .filter(([r]) => ok(f * r, sr))
    .map(([r, g, k]) => ({ w: TAU * f * r * (1 + rng.range(-0.01, 0.01)), g, tau: tau * k, ph: rng.next() * TAU }));
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let v = 0;
    for (const m of modes) v += m.g * Math.sin(m.w * t + m.ph) * Math.exp(-t / m.tau);
    x[i] = v * (t < 0.0004 ? t / 0.0004 : 1);
  }
  place(x, mul(filter(mul(white(samples(sr, 0.006), rng), ad(samples(sr, 0.006), sr, 0.0002, 0.001)), sr, 'hp', 4000), 0.6), sr, 0);
  return mul(x, (o.vel ?? 1) * 0.4);
}

/** A footstep on pavement. */
export function step(sr: number, rng: Rng, o: { vel?: number; heel?: number } = {}): Sig {
  const n = samples(sr, 0.12);
  const vel = o.vel ?? 1;
  const x = mul(filter(mul(white(n, rng), ad(n, sr, 0.002, 0.025)), sr, 'lp', 700), 1.6);
  place(x, mul(osc(n, sr, glide(110, 70, 0.04)), ad(n, sr, 0.002, 0.03)), sr, 0, 0.6);
  place(x, mul(filter(mul(white(n, rng), ad(n, sr, 0.0003, 0.004)), sr, 'hp', 2500), o.heel ?? 0.5), sr, 0);
  return mul(x, vel);
}

// ------------------------------------------------------------------ the city outside

/** A car going by: engine and tyres swelling and fading, moving across the stereo field. */
export function carPass(sr: number, rng: Rng, o: { dur: number; f?: number; dir?: number; width?: number; hiss?: number }): St {
  const n = samples(sr, o.dur);
  const f = o.f ?? 450;
  const dir = o.dir ?? 1;
  const w = o.width ?? 0.9;
  const shape = new Float32Array(n);
  for (let i = 0; i < n; i++) shape[i] = Math.sin((Math.PI * i) / n) ** 2.5;
  // The pitch falls a little as it passes (Doppler).
  const band = (t: number) => f * (1.15 - 0.3 / (1 + Math.exp(-((t / o.dur - 0.5) * 10))));
  const x = mul(filter(pink(n, rng), sr, 'bp', band, 1.1), 2.2);
  place(x, filter(brown(n, rng), sr, 'lp', 140), sr, 0, 0.9);
  place(x, filter(white(n, rng), sr, 'hp', 3000), sr, 0, 0.05 * (o.hiss ?? 1));
  return panMove(mul(x, shape), sr, (t) => dir * w * (2 * (t / o.dur) - 1));
}

/** A gull's call: a few “kyow”s. */
export function gull(sr: number, rng: Rng): Sig {
  const calls = rng.int(2, 4);
  const len = calls * 0.42 + 0.3;
  const n = samples(sr, len);
  const x = new Float32Array(n);
  let t0 = 0;
  for (let c = 0; c < calls; c++) {
    const d = rng.range(0.26, 0.38);
    const m = samples(sr, d);
    const top = rng.range(1500, 1800);
    const fr = (t: number) => {
      const u = t / d;
      return u < 0.3 ? 950 + (top - 950) * (u / 0.3) : top - (top - 1050) * ((u - 0.3) / 0.7);
    };
    const s = osc(m, sr, fr, 'saw', rng.next());
    for (let i = 0; i < m; i++) s[i] *= 1 + 0.45 * Math.sin(TAU * 36 * (i / sr));
    const v = filter(filter(s, sr, 'bp', 2300, 1.4), sr, 'lp', 4000);
    mul(v, env(m, sr, [
      [0, 0],
      [0.02, 1],
      [d * 0.6, 0.7],
      [d, 0],
    ]));
    place(x, v, sr, t0, 1 - c * 0.15);
    t0 += d + rng.range(0.05, 0.12);
  }
  return x;
}

/** A little bird's chirps. */
export function chirps(sr: number, rng: Rng): Sig {
  const k = rng.int(2, 5);
  const n = samples(sr, k * 0.2 + 0.1);
  const x = new Float32Array(n);
  const base = rng.range(2800, 4300);
  let t = 0;
  for (let i = 0; i < k; i++) {
    const d = rng.range(0.035, 0.08);
    const m = samples(sr, d);
    const up = rng.next() < 0.6;
    const f0 = up ? base : base * 1.45;
    const f1 = up ? base * rng.range(1.25, 1.6) : base * 0.95;
    const s = osc(m, sr, (tt) => glide(f0, f1, d)(tt) * (1 + 0.04 * Math.sin(TAU * 60 * tt)));
    mul(s, env(m, sr, [
      [0, 0],
      [d * 0.2, 1],
      [d, 0],
    ]));
    place(x, s, sr, t, rng.range(0.6, 1));
    t += d + rng.range(0.05, 0.14);
  }
  return x;
}

/** Water lapping at a quay. */
export function lap(sr: number, rng: Rng, o: { dur?: number; f?: number } = {}): Sig {
  const dur = o.dur ?? 0.7;
  const n = samples(sr, dur);
  const x = mul(filter(filter(pink(n, rng), sr, 'bp', glide(o.f ?? 450, (o.f ?? 450) * 1.4, dur), 1.3), sr, 'lp', 1300), 3);
  mul(x, env(n, sr, [
    [0, 0],
    [dur * 0.25, 1],
    [dur * 0.45, 0.6],
    [dur, 0],
  ]));
  return x;
}

/** A rope or mooring creaking: wood sticking and slipping. */
export function creak(sr: number, rng: Rng): Sig {
  const dur = rng.range(0.4, 0.7);
  const n = samples(sr, dur + 0.05);
  const x = new Float32Array(n);
  const rate = rng.range(28, 45);
  for (let t = 0; t < dur; t += (1 / rate) * rng.range(0.8, 1.2)) {
    const i = Math.round(t * sr);
    if (i < n) x[i] += Math.sin((Math.PI * t) / dur) * rng.range(0.6, 1);
  }
  return mul(filter(filter(x, sr, 'bp', rng.range(520, 780), 6), sr, 'bp', rng.range(1100, 1500), 3), 6);
}

export { pan };
