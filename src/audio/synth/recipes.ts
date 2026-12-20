import type { SoundId } from '../../config/sounds';
import {
  TAU,
  ad,
  brown,
  env,
  filter,
  fold,
  glide,
  loopify,
  midi,
  mono,
  mul,
  osc,
  pan,
  pink,
  place,
  placeSt,
  reverb,
  samples,
  saturate,
  silence,
  stereo,
  wander,
  white,
  type Rng,
  type Sig,
  type St,
} from './dsp';
import { bar, bass, bell, brush, carPass, chirps, coin, creak, gull, lap, pad, pop, rhodes, step, swish, thud, tick, vibes } from './voices';

/**
 * How each sound made in code is built (see catalog.ts for which ones, and audio/synth/dsp.ts and
 * voices.ts for the parts). The musical sounds share one palette: D minor, the motif D–A–F–E,
 * vibraphone for VelvetOS, Rhodes and upright bass for the noir side.
 */
export interface Recipe {
  /**
   * How loud it should be in the game at the default volumes (dBFS): a short sound by its
   * loudest 100 ms, a loop by its average. The file's own level is worked out from this.
   */
  level: number;
  /** Loops: their length in seconds. */
  loop?: number;
  /** Sample rate to make it at (default: the audio output's). Ambience is made at a lower rate. */
  rate?: number;
  make: (sr: number, r: Rng) => Sig[];
}

/** The game's motif and harmony. */
const MOTIF = [62, 69, 77, 76]; // D4 A4 F5 E5
const DM9 = [50, 53, 57, 60, 64]; // D3 F3 A3 C4 E4
const BBMAJ7_11 = [46, 50, 57, 64, 69]; // B♭2 D3 A3 E4 A4

const room = (x: St | Sig, sr: number, wet: number, size = 0.5, damp = 0.5) => reverb(x, sr, { room: size, damp, wet, width: 0.9 });
const tail = (x: St, sr: number, sec: number) => {
  const n = samples(sr, sec);
  for (const c of x) for (let i = 0; i < n && i < c.length; i++) c[c.length - 1 - i] *= i / n;
  return x;
};

/** A run of vibraphone notes [midi, time, velocity] into a stereo mix. */
function vibesRun(out: St, sr: number, r: Rng, notes: [number, number, number][], o: { tau?: number; trem?: number; spread?: number; dur?: number } = {}) {
  for (const [m, t, v] of notes) placeSt(out, vibes(sr, r, midi(m), { dur: o.dur ?? 1.2, vel: v, tau: o.tau ?? 0.5, trem: o.trem ?? 0 }), sr, t, 1, r.range(-1, 1) * (o.spread ?? 0.15));
  return out;
}

// ------------------------------------------------------------------ city ambience

/** The steady hum of a city: low traffic rumble and a band of distant activity, both drifting. */
function cityHum(sr: number, r: Rng, sec: number, o: { rumble: number; band: number; bandF: number }): St {
  const n = samples(sr, sec);
  return [0, 1].map(() => {
    const x = mul(mul(filter(brown(n, r), sr, 'lp', 220), wander(n, sr, r, 5, 0.65, 1)), o.rumble);
    place(x, mul(mul(filter(pink(n, r), sr, 'bp', o.bandF, 0.5), wander(n, sr, r, 7, 0.3, 0.8)), o.band), sr, 0);
    return x;
  }) as St;
}

/** A car horn somewhere down the street. */
function horn(sr: number, r: Rng): Sig {
  const d = r.range(0.2, 0.35);
  const twice = r.next() < 0.5;
  const n = samples(sr, twice ? d * 2 + 0.15 : d + 0.05);
  const x = new Float32Array(n);
  const tone = (len: number) => {
    const m = samples(sr, len);
    const s = osc(m, sr, 349, 'square');
    place(s, osc(m, sr, 440, 'square'), sr, 0, 0.8);
    return mul(
      filter(s, sr, 'lp', 1300),
      env(m, sr, [
        [0, 0],
        [0.015, 1],
        [len - 0.04, 0.9],
        [len, 0],
      ]),
    );
  };
  place(x, tone(d), sr, 0);
  if (twice) place(x, tone(d * 0.8), sr, d + 0.1);
  return x;
}

/** A siren wailing far off. */
function farSiren(sr: number, r: Rng, dur: number): Sig {
  const n = samples(sr, dur);
  const per = r.range(3, 3.8);
  const s = osc(n, sr, (t) => 700 + 280 * (0.5 - 0.5 * Math.cos((TAU * t) / per)), 'square');
  const shape = new Float32Array(n);
  for (let i = 0; i < n; i++) shape[i] = Math.sin((Math.PI * i) / n) ** 2;
  return mul(filter(filter(s, sr, 'lp', 1100), sr, 'hp', 400), shape);
}

/**
 * An old motor-driven siren: a rotor that takes its time to wind up and down, with the rasp of the
 * air it chops. Exactly `turns` rises and falls in `sec` seconds, so it can be looped.
 */
function wail(sr: number, sec: number, turns: number, lo: number, hi: number): Sig {
  const n = samples(sr, sec), per = sec / turns, x = silence(sr, sec);
  // Quicker up than down, and it hangs at the top.
  const height = (t: number) => {
    const u = (t % per) / per;
    return u < 0.42 ? Math.sin((u / 0.42) * (Math.PI / 2)) : Math.cos(((u - 0.42) / 0.58) * (Math.PI / 2)) ** 0.8;
  };
  // Whole turns of the rotor in the loop, or it would click where the ends meet.
  let mean = 0;
  for (let i = 0; i < 400; i++) mean += height(((i + 0.5) / 400) * sec) / 400;
  for (const [k, g] of [[1, 1], [1.0035, 0.55], [2, 0.16]]) {
    const f = (t: number) => (lo + (hi - lo) * height(t)) * k, fit = Math.round((lo + (hi - lo) * mean) * k * sec) / ((lo + (hi - lo) * mean) * k * sec);
    place(x, osc(n, sr, (t) => f(t) * fit, 'saw'), sr, 0, g);
  }
  const loud = new Float32Array(n);
  for (let i = 0; i < n; i++) loud[i] = 0.35 + 0.65 * height(i / sr);
  return mul(x, loud);
}

/** Muffled music from a bar down the street: a walking bass, brushes, a few Rhodes chords. Exactly `bars` of 4/4. */
function barMusic(sr: number, r: Rng, bpm: number, bars: number, total: number): St {
  const beat = 60 / bpm;
  const out = stereo(sr, total);
  const walk = [
    [38, 41, 45, 48],
    [31, 35, 38, 41],
    [36, 40, 43, 47],
    [33, 37, 40, 43],
  ];
  const comp = [
    [53, 57, 60, 64],
    [53, 59, 62, 65],
    [52, 55, 59, 62],
    [55, 58, 61, 64],
  ];
  for (let b = 0; b < bars; b++) {
    const t0 = b * 4 * beat;
    walk[b % 4].forEach((m, k) => placeSt(out, bass(sr, r, midi(m), { dur: beat * 1.3, vel: k === 0 ? 0.9 : 0.75, tau: 0.5 }), sr, t0 + k * beat, 1, -0.1));
    for (const k of [0, 2]) placeSt(out, thud(sr, r, 70, { dur: 0.3, tau: 0.1, noise: 0.3 }), sr, t0 + k * beat, 0.7);
    for (const k of [1, 3]) placeSt(out, brush(sr, r, { dur: 0.5, tap: 0.8, swish: 0.4 }), sr, t0 + k * beat, 0.5, 0.2);
    // The chord on the "and" of two, played short.
    for (const m of comp[b % 4]) placeSt(out, rhodes(sr, r, midi(m), { dur: beat * 1.4, vel: 0.45, tau: 0.5 }), sr, t0 + 1.5 * beat + r.range(0, 0.015), 0.5, 0.15);
  }
  // Through walls and across the street: only the low end gets out.
  return [filter(filter(out[0], sr, 'lp', 420, 0.7), sr, 'lp', 600), filter(filter(out[1], sr, 'lp', 420, 0.7), sr, 'lp', 600)];
}

/** Somebody talking too far off to make out: a buzz of a voice in syllables, shaped by two vowels. */
function mumble(sr: number, r: Rng, dur: number): Sig {
  const n = samples(sr, dur), f0 = r.pick([r.range(95, 135), r.range(165, 220)]), x = silence(sr, dur);
  for (let t = 0; t < dur - 0.25; ) {
    const len = r.range(0.09, 0.24), m = samples(sr, len), tone = f0 * r.range(0.88, 1.16), s = osc(m, sr, glide(tone, tone * r.range(0.85, 1.05), len), 'saw');
    place(s, pink(m, r), sr, 0, 0.5);
    const vowel = filter(s, sr, 'bp', r.range(330, 760), 3);
    place(vowel, filter(s, sr, 'bp', r.range(950, 1900), 4), sr, 0, 0.45);
    place(x, mul(vowel, env(m, sr, [[0, 0], [0.03, 1], [len * 0.6, 0.8], [len, 0]])), sr, t, r.range(0.5, 1));
    t += len * r.range(0.8, 1.1) + (r.next() < 0.14 ? r.range(0.15, 0.5) : 0);
  }
  return mul(x, env(n, sr, [[0, 0], [0.2, 1], [dur - 0.3, 1], [dur, 0]]));
}

/** Builds a loop: a steady base (crossfaded seamless) plus events that wrap around the loop's end. */
function bed(sr: number, loop: number, base: (sec: number) => St, events: (out: St) => void, space: { wet: number; room: number }): St {
  const xf = 3;
  const b = loopify(base(loop + xf), sr, loop) as St;
  const ev = stereo(sr, loop + 12);
  events(ev);
  const wetEv = fold(reverb(ev, sr, { room: space.room, damp: 0.5, wet: space.wet, width: 1 }), sr, loop) as St;
  for (let c = 0; c < 2; c++) place(b[c], wetEv[c], sr, 0);
  return [cyclic(b[0], (x) => filter(x, sr, 'hp', 28)), cyclic(b[1], (x) => filter(x, sr, 'hp', 28))];
}

/** Runs a filter over a loop as if it had been playing round already, so its start and end still meet. */
function cyclic(x: Sig, fn: (x: Sig) => Sig): Sig {
  const two = new Float32Array(x.length * 2);
  two.set(x);
  two.set(x, x.length);
  return fn(two).slice(x.length);
}

/** Evenly spread times over a loop, jittered. */
const spread = (r: Rng, count: number, loop: number, jitter = 0.35) =>
  Array.from({ length: count }, (_, i) => ((i + 0.5 + r.range(-jitter, jitter)) / count) * loop);

// ------------------------------------------------------------------ the recipes

export const RECIPES: Partial<Record<SoundId, Recipe>> = {
  // ---- interface
  'ui.click': {
    level: -33,
    make: (sr, r) => [
      filter(
        tick(sr, r, { dur: 0.05, f: r.range(2300, 3000), q: 1.1, tau: 0.0022, tone: 0.3, toneF: r.range(1150, 1350), toneTau: 0.005, body: 0.55, bodyF: r.range(190, 230), bodyTau: 0.008 }),
        sr,
        'lp',
        6500,
      ),
    ],
  },
  'ui.tab': {
    level: -34,
    make: (sr, r) => {
      const n = samples(sr, 0.08);
      const x = mul(
        filter(filter(white(n, r), sr, 'bp', glide(3600, 5200, 0.04), 0.9), sr, 'hp', 1800),
        env(n, sr, [
          [0, 0],
          [0.003, 1],
          [0.012, 0.3],
          [0.06, 0],
        ]),
      );
      return [place(x, tick(sr, r, { dur: 0.03, f: r.range(4000, 4800), q: 1.4, tau: 0.0014 }), sr, 0, 0.5)];
    },
  },
  'ui.select': {
    level: -35,
    make: (sr, r) => [tick(sr, r, { dur: 0.035, f: 3500, q: 1.3, tau: 0.0011, noise: 0.6, tone: 0.45, toneF: r.range(1900, 2200), toneTau: 0.0045 })],
  },
  'ui.toggle.on': {
    level: -32,
    make: (sr, r) => {
      const x = silence(sr, 0.13);
      place(x, tick(sr, r, { dur: 0.04, f: 2600, tau: 0.0015, tone: 0.6, toneF: 1250, toneTau: 0.007, body: 0.3, bodyF: 180, bodyTau: 0.008 }), sr, 0, 0.75);
      place(x, tick(sr, r, { dur: 0.05, f: 3300, tau: 0.0015, tone: 0.7, toneF: 1700, toneTau: 0.009, body: 0.25, bodyF: 220, bodyTau: 0.01 }), sr, 0.055);
      return [x];
    },
  },
  'ui.toggle.off': {
    level: -33,
    make: (sr, r) => {
      const x = silence(sr, 0.13);
      place(x, tick(sr, r, { dur: 0.04, f: 3100, tau: 0.0015, tone: 0.6, toneF: 1600, toneTau: 0.007, body: 0.2, bodyF: 210, bodyTau: 0.008 }), sr, 0, 0.8);
      place(x, tick(sr, r, { dur: 0.05, f: 2300, tau: 0.0018, tone: 0.6, toneF: 1150, toneTau: 0.008, body: 0.4, bodyF: 170, bodyTau: 0.012 }), sr, 0.055);
      return [x];
    },
  },
  'ui.error': {
    level: -28,
    make: (sr, r) => {
      // Two low wooden knocks, falling: “nope”.
      const x = silence(sr, 0.36);
      const wood = { dur: 0.3, gains: [1, 0.22, 0.07, 0.02], hard: 0.35 };
      place(x, bar(sr, r, midi(52), { ...wood, tau: 0.09 }), sr, 0);
      place(x, bar(sr, r, midi(48), { ...wood, tau: 0.11 }), sr, 0.085, 0.9);
      return [filter(x, sr, 'lp', 1800)];
    },
  },

  // ---- VelvetOS
  'os.boot': {
    level: -18,
    make: (sr, r) => {
      const dur = 3.4;
      const out = pad(sr, r, DM9.map(midi), { dur, attack: 0.9, release: 1.8, cutoff: glide(350, 1700, 1.2), detune: 9, vel: 0.5 });
      const pans = [-0.35, 0.35, -0.2, 0.15];
      const times = [0.12, 0.32, 0.52, 0.86];
      MOTIF.forEach((m, i) => placeSt(out, rhodes(sr, r, midi(m), { dur: dur - times[i], vel: i === 3 ? 0.62 : 0.5 }), sr, times[i], 1, pans[i]));
      // Weight as the last note lands: the bass, and a vibraphone shimmer above.
      placeSt(out, bass(sr, r, midi(38), { dur: 2.4, vel: 0.6, tau: 0.7 }), sr, 0.86, 0.55);
      placeSt(out, vibes(sr, r, midi(81), { dur: 2.4, vel: 0.22, tau: 1.1, trem: 0.35 }), sr, 0.9, 1, 0.4);
      placeSt(out, vibes(sr, r, midi(88), { dur: 2.3, vel: 0.13, tau: 0.9, trem: 0.35 }), sr, 0.96, 1, -0.4);
      return tail(reverb(out, sr, { room: 0.82, damp: 0.45, wet: 0.26 }), sr, 0.6);
    },
  },
  'os.start.open': {
    level: -32,
    make: (sr, r) => {
      const x = swish(sr, r, { dur: 0.26, f0: 650, f1: 3200, q: 1.3, peak: 0.55 });
      const n = x.length;
      place(
        x,
        mul(
          osc(n, sr, glide(1800, 2500, 0.2)),
          env(n, sr, [
            [0, 0],
            [0.13, 0.05],
            [0.25, 0],
          ]),
        ),
        sr,
        0,
      );
      return [x];
    },
  },
  'os.start.close': { level: -34, make: (sr, r) => [swish(sr, r, { dur: 0.18, f0: 2600, f1: 700, q: 1.3, peak: 0.25 })] },
  'os.flyout.open': { level: -34, make: (sr, r) => [swish(sr, r, { dur: 0.18, f0: 1300, f1: 4200, q: 1.1, peak: 0.5 })] },
  'os.flyout.close': { level: -36, make: (sr, r) => [swish(sr, r, { dur: 0.14, f0: 3600, f1: 1300, q: 1.1, peak: 0.25 })] },
  'os.window.open': {
    level: -33,
    make: (sr, r) => {
      const x = silence(sr, 0.17);
      place(x, swish(sr, r, { dur: 0.12, f0: 900, f1: 2600, q: 1.2, peak: 0.6 }), sr, 0);
      place(x, pop(sr, 520, 800, { dur: 0.08, tau: 0.028 }), sr, 0.07, 0.35);
      return [x];
    },
  },
  'os.window.close': {
    level: -34,
    make: (sr, r) => {
      const x = silence(sr, 0.14);
      place(x, swish(sr, r, { dur: 0.1, f0: 2300, f1: 850, q: 1.2, peak: 0.3 }), sr, 0);
      place(x, pop(sr, 640, 430, { dur: 0.07, tau: 0.022 }), sr, 0.045, 0.3);
      return [x];
    },
  },
  'os.dialog': {
    level: -24,
    make: (sr, r) => {
      const out = stereo(sr, 1.1);
      vibesRun(out, sr, r, [
        [74, 0, 1],
        [81, 0.012, 0.7],
      ], { tau: 0.5, dur: 1.1 });
      return tail(room(out, sr, 0.14), sr, 0.2);
    },
  },

  // ---- your actions
  'phone.send': {
    level: -28,
    make: (sr, r) => {
      const x = swish(sr, r, { dur: 0.3, f0: 450, f1: 5200, q: 1.8, peak: 0.7 });
      const n = x.length;
      place(
        x,
        mul(
          osc(n, sr, glide(380, 1500, 0.28)),
          env(n, sr, [
            [0, 0],
            [0.2, 0.12],
            [0.3, 0],
          ]),
        ),
        sr,
        0,
      );
      return [x];
    },
  },
  'phone.accept': {
    level: -24,
    make: (sr, r) => {
      // The stamp's “ka-chunk”, then a small bright confirm.
      const out = stereo(sr, 0.7);
      placeSt(out, tick(sr, r, { dur: 0.03, f: 1800, q: 0.8, tau: 0.004 }), sr, 0, 0.5);
      placeSt(out, thud(sr, r, 110, { dur: 0.2, tau: 0.05, noise: 0.8 }), sr, 0.03, 1);
      placeSt(out, vibes(sr, r, midi(88), { dur: 0.55, vel: 0.45, tau: 0.25 }), sr, 0.13, 1, 0.1);
      return tail(room(out, sr, 0.1, 0.4), sr, 0.1);
    },
  },

  // ---- notifications
  'notify.info': {
    level: -25,
    make: (sr, r) => tail(room(vibesRun(stereo(sr, 0.85), sr, r, [[81, 0, 1]], { tau: 0.38, dur: 0.85 }), sr, 0.12), sr, 0.15),
  },
  'notify.good': {
    level: -25,
    make: (sr, r) =>
      tail(
        room(
          vibesRun(stereo(sr, 0.9), sr, r, [
            [76, 0, 0.75],
            [83, 0.085, 1],
          ], { tau: 0.38, dur: 0.8 }),
          sr,
          0.12,
        ),
        sr,
        0.15,
      ),
  },
  'notify.warn': {
    level: -24,
    make: (sr, r) =>
      tail(
        room(
          vibesRun(stereo(sr, 0.95), sr, r, [
            [77, 0, 0.8],
            [83, 0.11, 1],
          ], { tau: 0.4, dur: 0.8 }),
          sr,
          0.12,
        ),
        sr,
        0.15,
      ),
  },
  'notify.bad': {
    level: -23,
    make: (sr, r) => {
      const out = stereo(sr, 1.2);
      vibesRun(out, sr, r, [
        [72, 0, 0.85],
        [69, 0.12, 1],
      ], { tau: 0.5, dur: 1.0 });
      placeSt(out, vibes(sr, r, midi(45), { dur: 1.05, vel: 0.55, tau: 0.6 }), sr, 0.12);
      return tail(room(out, sr, 0.14), sr, 0.2);
    },
  },
  'phone.message': {
    level: -21,
    make: (sr, r) => {
      const out = stereo(sr, 0.9);
      // The phone buzzing on the desk: two short pulses.
      const bz = samples(sr, 0.22);
      const buzz = osc(bz, sr, 172);
      place(buzz, osc(bz, sr, 344), sr, 0, 0.35);
      place(buzz, filter(white(bz, r), sr, 'bp', 1800, 2), sr, 0, 0.12);
      mul(
        buzz,
        env(bz, sr, [
          [0, 0],
          [0.006, 1],
          [0.08, 1],
          [0.088, 0],
          [0.12, 0],
          [0.126, 1],
          [0.2, 1],
          [0.208, 0],
        ]),
      );
      placeSt(out, buzz, sr, 0, 0.55);
      // Then the ding: a glass bar, a grace note into the main one.
      const glass = { gains: [1, 0.33, 0.1, 0.03], hard: 0.5 };
      placeSt(out, bar(sr, r, midi(81), { ...glass, dur: 0.4, tau: 0.1 }), sr, 0.25, 0.4, -0.1);
      placeSt(out, bar(sr, r, midi(86), { ...glass, dur: 0.6, tau: 0.28 }), sr, 0.31, 1, 0.1);
      return tail(room(out, sr, 0.1, 0.4), sr, 0.15);
    },
  },
  'phone.ring': {
    level: -22,
    loop: 2.6,
    make: (sr, r) => {
      // The ringtone: the glass bar playing D–A–F–A twice, then a breath. It loops.
      const out = stereo(sr, 2.6 + 1.2);
      const glass = { gains: [1, 0.3, 0.1, 0.03], hard: 0.45, dur: 0.5, tau: 0.16 };
      for (const base of [0, 0.62]) {
        [86, 81, 89, 81].forEach((m, i) => placeSt(out, bar(sr, r, midi(m), glass), sr, base + i * 0.12, i === 2 ? 1 : 0.8, i % 2 ? 0.15 : -0.15));
      }
      return fold(room(out, sr, 0.08, 0.4), sr, 2.6);
    },
  },
  'phone.pickup': {
    level: -30,
    make: (sr, r) => {
      const x = silence(sr, 0.3);
      place(x, tick(sr, r, { dur: 0.04, f: 2400, q: 1, tau: 0.002, body: 0.4, bodyF: 260, bodyTau: 0.01 }), sr, 0);
      const n = samples(sr, 0.25);
      place(x, mul(filter(pink(n, r), sr, 'bp', 900, 0.6), env(n, sr, [[0, 0], [0.04, 0.25], [0.25, 0]])), sr, 0.03);
      return [x];
    },
  },
  'phone.hangup': {
    level: -30,
    make: (sr) => {
      const x = silence(sr, 0.45);
      for (const [f, t] of [[660, 0], [494, 0.16]] as const) {
        const n = samples(sr, 0.14);
        place(x, mul(osc(n, sr, f), env(n, sr, [[0, 0], [0.008, 1], [0.1, 0.8], [0.14, 0]])), sr, t, 0.6);
      }
      return [filter(x, sr, 'lp', 3000)];
    },
  },
  'phone.banner': {
    level: -29,
    make: (sr, r) => {
      const x = pop(sr, 650, 1150, { dur: 0.09, tau: 0.024 });
      return [place(x, tick(sr, r, { dur: 0.02, f: 4000, tau: 0.0008, noise: 0.2 }), sr, 0)];
    },
  },
  'phone.wife': {
    level: -21,
    make: (sr, r) => {
      // Her own tone: a warm little falling figure on the Rhodes (C–A–F), the last note held.
      const out = stereo(sr, 1.7);
      const notes: [number, number, number, number][] = [
        [72, 0, 0.55, -0.2],
        [69, 0.14, 0.5, 0.15],
        [65, 0.28, 0.62, 0],
      ];
      for (const [m, t, v, p] of notes) placeSt(out, rhodes(sr, r, midi(m), { dur: 1.7 - t, vel: v, tau: m === 65 ? 1.1 : 0.45 }), sr, t, 1, p);
      placeSt(out, vibes(sr, r, midi(77), { dur: 1.3, vel: 0.2, tau: 0.8, trem: 0.3 }), sr, 0.29, 1, 0.3);
      return tail(room(out, sr, 0.18, 0.6), sr, 0.3);
    },
  },
  'mail.new': {
    level: -25,
    make: (sr, r) => {
      const out = stereo(sr, 0.85);
      placeSt(out, swish(sr, r, { dur: 0.16, f0: 2200, f1: 4200, q: 0.9, peak: 0.35 }), sr, 0, 0.35, -0.2);
      vibesRun(out, sr, r, [
        [67, 0.07, 0.8],
        [74, 0.075, 0.55],
      ], { tau: 0.42, dur: 0.75 });
      return tail(room(out, sr, 0.12), sr, 0.15);
    },
  },

  // ---- story and the morning report
  'story.chapter': {
    level: -17,
    make: (sr, r) => {
      const dur = 4.6;
      const out = stereo(sr, dur);
      // The hit: bass, a brush, a D minor 9 on the Rhodes.
      placeSt(out, bass(sr, r, midi(38), { dur: 1.6, vel: 0.85, tau: 0.6 }), sr, 0, 0.7);
      placeSt(out, brush(sr, r, { dur: 0.6, tap: 1, swish: 0 }), sr, 0, 0.45, 0.3);
      DM9.forEach((m, i) => placeSt(out, rhodes(sr, r, midi(m), { dur: 1.5, vel: 0.55, tau: 1.0 }), sr, 0.01 + r.range(0, 0.012), 0.55, [-0.3, 0.2, -0.1, 0.3, 0][i]));
      // The motif on the vibes, an octave up.
      vibesRun(out, sr, r, MOTIF.map((m, i) => [m + 12, [0.42, 0.62, 0.82, 1.22][i], 0.55] as [number, number, number]), { tau: 1.0, trem: 0.4, spread: 0.3, dur: 2.6 });
      // Then down to B♭, and a chord that doesn't resolve.
      placeSt(out, bass(sr, r, midi(34), { dur: 3.2, vel: 0.7, tau: 0.85 }), sr, 1.22, 0.6);
      BBMAJ7_11.forEach((m, i) => placeSt(out, rhodes(sr, r, midi(m), { dur: 3.2, vel: 0.45, tau: 1.6 }), sr, 1.23 + r.range(0, 0.02), 0.5, [-0.3, 0.2, -0.1, 0.25, 0][i]));
      placeSt(out, brush(sr, r, { dur: 1.4, tap: 0.3, swish: 1, swishLen: 1.2 }), sr, 1.0, 0.3, -0.2);
      return tail(reverb(out, sr, { room: 0.86, damp: 0.45, wet: 0.3 }), sr, 0.8);
    },
  },
  'report.open': {
    level: -26,
    make: (sr, r) => {
      const out = stereo(sr, 1.3);
      // A sheet of paper sliding across the desk, and settling.
      const n = samples(sr, 0.5);
      const slide = mul(
        filter(filter(pink(n, r), sr, 'bp', glide(1400, 2400, 0.4), 0.7), sr, 'hp', 600),
        env(n, sr, [
          [0, 0],
          [0.08, 0.6],
          [0.25, 1],
          [0.38, 0.25],
          [0.46, 0],
        ]),
      );
      const grain = wander(n, sr, r, 0.02, 0.6, 1);
      placeSt(out, mul(mul(slide, grain), 3), sr, 0, 1, -0.3);
      placeSt(out, thud(sr, r, 150, { dur: 0.12, tau: 0.02, noise: 1 }), sr, 0.4, 0.25, 0.1);
      // Far off, an early morning bell.
      placeSt(out, filter(bell(sr, r, midi(96), { dur: 1.0, tau: 0.45, vel: 0.16 }), sr, 'lp', 5000), sr, 0.28, 1, 0.4);
      return tail(reverb(out, sr, { room: 0.7, damp: 0.5, wet: 0.22 }), sr, 0.25);
    },
  },
  'report.reels': {
    level: -28,
    make: (sr, r) => {
      // The odometer's reels: their easing (cubic-bezier .15,.8,.25,1 over 1.5 s) sets the ticks.
      const dur = 1.95;
      const x = silence(sr, dur);
      const ease = bezier(0.15, 0.8, 0.25, 1);
      const steps = 26;
      let last = 0;
      for (let t = 0; t < 1.5; t += 0.001) {
        const k = Math.floor(ease(t / 1.5) * steps);
        if (k > last) {
          last = k;
          place(x, tick(sr, r, { dur: 0.02, f: r.range(2700, 3400), q: 1.6, tau: 0.0012, tone: 0.4, toneF: r.range(1500, 1700), toneTau: 0.003 }), sr, t, r.range(0.45, 0.75));
        }
      }
      // A faint whirr while they spin fast.
      const n = x.length;
      const whirr = filter(osc(n, sr, 74, 'saw'), sr, 'lp', 500);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const speed = t < 1.5 ? (ease(Math.min(1, (t + 0.01) / 1.5)) - ease(t / 1.5)) * 100 : 0;
        whirr[i] *= Math.min(1, speed) * 0.08;
      }
      place(x, whirr, sr, 0);
      // The digits landing, one after another.
      [1.5, 1.61, 1.72].forEach((t, i) => place(x, tick(sr, r, { dur: 0.05, f: 2200, q: 1, tau: 0.003, tone: 0.3, toneF: 1300, toneTau: 0.006, body: 0.5, bodyF: 280, bodyTau: 0.012 }), sr, t, 0.9 - i * 0.12));
      return [x];
    },
  },
  'report.profit': {
    level: -21,
    make: (sr, r) => {
      const out = stereo(sr, 1.5);
      // “Ka”: the drawer and the works…
      const n = samples(sr, 0.12);
      const ka = mul(filter(white(n, r), sr, 'lp', 2500), ad(n, sr, 0.0005, 0.02));
      for (const f of [1150, 2280, 3170]) place(ka, mul(osc(n, sr, f), ad(n, sr, 0.0005, 0.03)), sr, 0, 0.25);
      placeSt(out, ka, sr, 0, 0.8, -0.1);
      // …“ching”: the bell, rung twice.
      placeSt(out, bell(sr, r, midi(98), { dur: 1.4, tau: 0.5, vel: 1 }), sr, 0.05, 1, 0.1);
      placeSt(out, bell(sr, r, midi(98) * 1.004, { dur: 1.3, tau: 0.4, vel: 0.35 }), sr, 0.1, 1, 0.15);
      return tail(room(out, sr, 0.14), sr, 0.25);
    },
  },
  'report.loss': {
    level: -23,
    make: (sr, r) => {
      const out = stereo(sr, 1.35);
      placeSt(out, thud(sr, r, 90, { dur: 0.3, tau: 0.08, noise: 0.6 }), sr, 0);
      placeSt(out, tick(sr, r, { dur: 0.04, f: 1200, tau: 0.006 }), sr, 0, 0.3);
      // One coin dropping onto the desk, bouncing to a stop.
      const f = r.range(3000, 3400);
      let t = 0.24;
      let dt = 0.17;
      let v = 1;
      while (dt > 0.012) {
        placeSt(out, coin(sr, r, f, { vel: v, tau: 0.06 + 0.06 * v }), sr, t, 1, 0.2);
        t += dt;
        dt *= 0.68;
        v *= 0.72;
      }
      for (let i = 0; i < 6; i++) placeSt(out, coin(sr, r, f * r.range(0.98, 1.02), { vel: 0.12, tau: 0.025 }), sr, t + i * r.range(0.008, 0.014), 1, 0.2);
      return tail(room(out, sr, 0.12, 0.4), sr, 0.2);
    },
  },
  'alert.security': {
    level: -20,
    make: (sr) => {
      // An urgent two-tone alarm: B5 / F♯5, four times.
      const len = 0.18;
      const x = silence(sr, 1.55);
      for (let k = 0; k < 8; k++) {
        const m = samples(sr, len);
        const f = k % 2 === 0 ? 988 : 740;
        const s = filter(osc(m, sr, f, 'square'), sr, 'lp', 3200, 0.7);
        mul(
          s,
          env(m, sr, [
            [0, 0],
            [0.006, 1],
            [len - 0.012, 1],
            [len, 0],
          ]),
        );
        place(x, s, sr, k * len, 0.5);
        if (k % 2 === 0) place(x, mul(osc(samples(sr, 0.12), sr, 123), ad(samples(sr, 0.12), sr, 0.003, 0.06)), sr, k * len, 0.5);
      }
      saturate(x, 1.4);
      const out = room(x, sr, 0.08, 0.4);
      return tail(out, sr, 0.1);
    },
  },

  // ---- the city (mono: the game places them)
  'city.payout': {
    level: -22,
    make: (sr, r) => {
      const x = silence(sr, 0.6);
      const k = r.int(4, 7);
      for (let i = 0; i < k; i++) place(x, coin(sr, r, r.range(2600, 4200), { vel: r.range(0.45, 1), tau: r.range(0.05, 0.1) }), sr, i === 0 ? 0 : r.next() ** 1.6 * 0.32);
      // Banknotes fluttering.
      const n = samples(sr, 0.28);
      place(x, mul(mul(filter(pink(n, r), sr, 'bp', 2600, 0.8), wander(n, sr, r, 0.03, 0, 1)), env(n, sr, [[0, 0], [0.05, 1], [0.28, 0]])), sr, 0.02, 0.5);
      return [x];
    },
  },
  'city.payout.big': {
    level: -19,
    make: (sr, r) => {
      const x = silence(sr, 1.25);
      place(x, thud(sr, r, 120, { dur: 0.3, tau: 0.09, noise: 0.5 }), sr, 0, 0.5);
      const k = r.int(12, 16);
      for (let i = 0; i < k; i++) place(x, coin(sr, r, r.range(2400, 4400), { vel: r.range(0.4, 1), tau: r.range(0.05, 0.12) }), sr, r.next() ** 1.4 * 0.65);
      place(x, bell(sr, r, midi(98), { dur: 1.1, tau: 0.45, vel: 0.3 }), sr, 0.04);
      return [x];
    },
  },
  'city.door': {
    level: -24,
    make: (sr, r) => {
      const x = silence(sr, 1.0);
      place(x, step(sr, r, { vel: 0.8 }), sr, 0);
      place(x, step(sr, r, { vel: 0.95 }), sr, r.range(0.26, 0.32));
      // The door buzzer, heard from the pavement.
      const t = r.range(0.48, 0.55);
      const d = r.range(0.28, 0.38);
      const m = samples(sr, d);
      const hz = r.pick([100, 110, 120]);
      const bz = osc(m, sr, hz, 'saw');
      place(bz, osc(m, sr, hz * 2.003, 'saw'), sr, 0, 0.4);
      const buzz = mul(
        filter(filter(bz, sr, 'bp', 950, 0.8), sr, 'lp', 2500),
        env(m, sr, [
          [0, 0],
          [0.01, 1],
          [d - 0.02, 1],
          [d, 0],
        ]),
      );
      place(x, buzz, sr, t, 0.55);
      return [mono(room(x, sr, 0.12, 0.5))];
    },
  },

  // ---- ambience (made at 24 kHz; loops)
  'city.siren': {
    level: -25,
    loop: 11,
    rate: 24000,
    make: (sr, r) => [
      mono(
        bed(
          sr,
          11,
          (sec) => {
            const n = samples(sr, sec);
            return [0, 1].map(() => {
              // Two big engines, driven hard.
              const x = mul(mul(filter(brown(n, r), sr, 'lp', 150), wander(n, sr, r, 1.4, 0.6, 1)), 0.55);
              place(x, mul(filter(osc(n, sr, 62, 'saw'), sr, 'lp', 190), wander(n, sr, r, 0.9, 0.4, 0.8)), sr, 0, 0.16);
              return x;
            }) as St;
          },
          (ev) => {
            // The car in front, and the one behind it, a little lower and out of step.
            const front = cyclic(wail(sr, 11, 2, 410, 905), (x) => filter(filter(x, sr, 'lp', 2300), sr, 'hp', 320));
            const back = cyclic(wail(sr, 11, 3, 380, 820), (x) => filter(filter(x, sr, 'lp', 1300), sr, 'hp', 320));
            placeSt(ev, front, sr, 0, 0.5);
            placeSt(ev, back, sr, 0, 0.2);
          },
          { wet: 0.3, room: 0.8 },
        ),
      ),
    ],
  },
  'city.glass': {
    level: -21,
    make: (sr, r) => {
      const x = silence(sr, 1.9);
      // The brick, and the pane giving way all at once.
      place(x, thud(sr, r, 150, { dur: 0.2, tau: 0.04, noise: 0.6 }), sr, 0, 0.5);
      const n = samples(sr, 0.45);
      place(x, mul(filter(filter(white(n, r), sr, 'hp', 2400), sr, 'bp', 5200, 0.5), ad(n, sr, 0.0008, 0.07)), sr, 0.004, 1.3);
      for (let i = 0; i < 16; i++) place(x, coin(sr, r, r.range(2600, 7800), { vel: r.range(0.35, 1), tau: r.range(0.02, 0.07) }), sr, 0.004 + r.next() ** 2 * 0.16, 0.6);
      // The rest of it, landing on the pavement.
      for (let i = 0; i < 22; i++) {
        const t = 0.22 + r.next() ** 1.5 * 1.1, g = 0.5 * (1 - (t - 0.22) / 1.5);
        place(x, coin(sr, r, r.range(3200, 8800), { vel: r.range(0.3, 0.9), tau: r.range(0.012, 0.05) }), sr, t, g);
        if (r.next() < 0.3) place(x, tick(sr, r, { f: r.range(4200, 7000), tau: 0.003, noise: 0.6 }), sr, t + 0.004, g);
      }
      return [mono(tail(room(x, sr, 0.22, 0.6), sr, 0.25))];
    },
  },
  'city.flash': {
    level: -30,
    make: (sr, r) => {
      const x = silence(sr, 0.5), n = samples(sr, 0.16);
      // The bulb burns out in one go, and its glass ticks as it cools.
      place(x, mul(filter(pink(n, r), sr, 'bp', glide(2600, 900, 0.08), 0.7), ad(n, sr, 0.0012, 0.022)), sr, 0, 2.2);
      place(x, thud(sr, r, 210, { dur: 0.08, tau: 0.016, noise: 0.5 }), sr, 0, 0.35);
      for (let i = r.int(3, 6); i > 0; i--) place(x, tick(sr, r, { f: r.range(3800, 7200), tau: 0.0016, noise: 0.7 }), sr, r.range(0.04, 0.34), r.range(0.1, 0.3));
      return [mono(tail(room(x, sr, 0.12, 0.35), sr, 0.06))];
    },
  },
  'map.police': {
    level: -31,
    rate: 24000,
    make: (sr, r) => {
      // Half the town away, and through a sheet of newsprint.
      const d = 2.4, n = samples(sr, d), x = mul(filter(filter(wail(sr, d, 1, 430, 850), sr, 'lp', 620, 0.6), sr, 'lp', 900), env(n, sr, [[0, 0], [0.35, 0.8], [1.2, 1], [d, 0]]));
      place(x, mul(mul(filter(pink(n, r), sr, 'bp', 2100, 0.6), wander(n, sr, r, 0.05, 0, 1)), env(n, sr, [[0, 0], [0.05, 1], [0.3, 0.1], [0.5, 0]])), sr, 0, 0.12);
      return [mono(tail(room(x, sr, 0.35, 0.85), sr, 0.4))];
    },
  },
  'city.train': {
    level: -24,
    loop: 6,
    rate: 24000,
    make: (sr, r) => [
      mono(
        bed(
          sr,
          6,
          (sec) => {
            const n = samples(sr, sec);
            return [0, 1].map(() => {
              // Iron rolling on iron, and the weight of it in the ground.
              const x = mul(mul(filter(brown(n, r), sr, 'lp', 170), wander(n, sr, r, 0.7, 0.7, 1)), 1.2);
              place(x, mul(filter(pink(n, r), sr, 'bp', 720, 0.7), wander(n, sr, r, 0.35, 0.4, 1)), sr, 0, 0.4);
              place(x, mul(filter(white(n, r), sr, 'bp', 3100, 9), wander(n, sr, r, 0.9, 0, 1)), sr, 0, 0.12);
              return x;
            }) as St;
          },
          (ev) => {
            // Over the joints: da-dum, da-dum.
            for (let i = 0; i < 8; i++) for (const [k, v] of [[0, 1], [0.13, 0.75], [0.31, 0.9], [0.44, 0.65]] as const) {
              placeSt(ev, thud(sr, r, 115, { dur: 0.14, tau: 0.03, noise: 1 }), sr, i * 0.75 + k, v * r.range(0.8, 1) * 0.5);
              placeSt(ev, tick(sr, r, { dur: 0.05, f: 1900, q: 2, tau: 0.006, tone: 0.3, toneF: 940, toneTau: 0.014 }), sr, i * 0.75 + k, v * 0.16);
            }
          },
          { wet: 0.12, room: 0.4 },
        ),
      ),
    ],
  },
  'city.steam': {
    level: -27,
    make: (sr, r) => {
      const d = r.range(2.5, 3), n = samples(sr, d), x = mul(filter(filter(white(n, r), sr, 'bp', glide(4200, 2500, d), 0.6), sr, 'hp', 900), env(n, sr, [[0, 0], [0.03, 1], [0.5, 0.75], [1.2, 0.35], [d, 0]]));
      place(x, mul(filter(pink(n, r), sr, 'lp', 420), env(n, sr, [[0, 0], [0.05, 1], [0.6, 0.3], [d, 0]])), sr, 0, 0.7);
      mul(x, wander(n, sr, r, 0.12, 0.8, 1));
      return [mono(tail(room(x, sr, 0.15, 0.5), sr, 0.2))];
    },
  },
  'city.chuff': {
    level: -26,
    make: (sr, r) => {
      const d = 0.42, n = samples(sr, d), x = mul(filter(pink(n, r), sr, 'bp', glide(r.range(820, 980), 330, d), 0.7), env(n, sr, [[0, 0], [0.018, 1], [0.12, 0.5], [d, 0]]));
      place(x, mul(filter(white(n, r), sr, 'hp', 2400), ad(n, sr, 0.004, 0.05)), sr, 0, 0.12);
      place(x, thud(sr, r, 78, { dur: 0.25, tau: 0.06, noise: 0.4 }), sr, 0, 0.35);
      return [x];
    },
  },
  'city.whistle': {
    level: -25,
    make: (sr, r) => {
      const x = silence(sr, 3.4);
      const blow = (t: number, dur: number) => {
        const n = samples(sr, dur), shape = env(n, sr, [[0, 0], [0.07, 0.8], [0.2, 1], [dur - 0.16, 0.95], [dur, 0]]);
        // It takes a moment to come up to pitch, and sags as the cord's let go.
        for (const [m, g] of [[65, 1], [69, 0.8], [72, 0.75], [77, 0.25]] as const) {
          const f = midi(m) * r.range(0.997, 1.003), at = (s: number) => f * (1 - 0.05 * Math.exp(-s / 0.05) - 0.035 * Math.max(0, (s - dur + 0.22) / 0.22));
          const v = osc(n, sr, at);
          place(v, osc(n, sr, (s) => at(s) * 2), sr, 0, 0.35);
          place(v, osc(n, sr, (s) => at(s) * 3), sr, 0, 0.12);
          place(x, mul(v, shape), sr, t, g * 0.3);
        }
        place(x, mul(filter(white(n, r), sr, 'bp', 2100, 0.8), shape), sr, t, 0.16);
      };
      blow(0, 1.25);
      blow(1.5, 0.42);
      return [mono(tail(room(x, sr, 0.4, 0.9, 0.4), sr, 0.1))];
    },
  },
  'city.station': {
    level: -33,
    loop: 32,
    rate: 24000,
    make: (sr, r) => [
      mono(
        bed(
          sr,
          32,
          (sec) => {
            const n = samples(sr, sec);
            return [0, 1].map(() => {
              const x = mul(mul(filter(pink(n, r), sr, 'bp', 520, 0.6), wander(n, sr, r, 3, 0.55, 1)), 0.35);
              place(x, mul(filter(brown(n, r), sr, 'lp', 140), wander(n, sr, r, 6, 0.5, 1)), sr, 0, 0.35);
              return x;
            }) as St;
          },
          (ev) => {
            for (let i = 0; i < 74; i++) placeSt(ev, mumble(sr, r, r.range(1.6, 4.2)), sr, r.range(0, 32), r.range(0.1, 0.34), r.range(-0.8, 0.8));
            // Heels crossing the marble.
            for (let i = 0; i < 17; i++) {
              const t = r.range(0, 30), gap = r.range(0.42, 0.58), v = r.range(0.06, 0.2);
              for (let k = 0; k < r.int(5, 12); k++) placeSt(ev, step(sr, r, { vel: r.range(0.7, 1), heel: 0.7 }), sr, t + k * gap * r.range(0.96, 1.04), v);
            }
            for (const t of spread(r, 4, 32)) placeSt(ev, thud(sr, r, r.range(90, 140), { dur: 0.25, tau: 0.05, noise: 1 }), sr, t, 0.3);
            // Two strokes of a bell, and the loudspeaker tells everyone something important.
            for (const [t, m] of [[4, 74], [4.55, 69], [20, 74], [20.55, 69]] as const) placeSt(ev, bell(sr, r, midi(m), { dur: 1.8, tau: 0.7, vel: 0.5 }), sr, t, 0.2);
            for (const t of [5.6, 21.6]) placeSt(ev, saturate(filter(filter(mumble(sr, r, r.range(4.2, 5.4)), sr, 'hp', 520), sr, 'peak', 1400, 1.5, 9), 2.5), sr, t, 0.3);
          },
          { wet: 0.45, room: 0.85 },
        ),
      ),
    ],
  },
  'amb.room': {
    level: -34,
    loop: 40,
    rate: 24000,
    make: (sr, r) =>
      bed(
        sr,
        40,
        (sec) => {
          const n = samples(sr, sec);
          const base = [0, 1].map((c) => {
            // Room tone, and the city through the window (on the left).
            const x = mul(filter(pink(n, r), sr, 'lp', 350), 0.25);
            place(x, mul(filter(brown(n, r), sr, 'lp', 160), wander(n, sr, r, 6, 0.6, 1)), sr, 0, c === 0 ? 1 : 0.6);
            return x;
          }) as St;
          // The neon sign's hum, outside on the left.
          const hum = new Float32Array(n);
          for (let i = 0; i < n; i++) {
            const t = i / sr;
            hum[i] = Math.sin(TAU * 120 * t) + 0.45 * Math.sin(TAU * 240 * t) + 0.2 * Math.sin(TAU * 360 * t) + 0.08 * Math.sin(TAU * 480 * t);
          }
          place(hum, filter(osc(n, sr, 120, 'saw'), sr, 'bp', 2400, 2), sr, 0, 0.12);
          mul(hum, wander(n, sr, r, 2, 0.75, 1));
          placeSt(base, hum, sr, 0, 0.05, -0.6);
          return base;
        },
        (ev) => {
          // A clock: tick, tock, every second.
          for (let s = 0; s < 40; s++) {
            const tk = tick(sr, r, { dur: 0.04, f: s % 2 ? 2300 : 2700, q: 2, tau: 0.002, tone: 0.5, toneF: s % 2 ? 1500 : 1800, toneTau: 0.008, body: 0.2, bodyF: 400, bodyTau: 0.006 });
            placeSt(ev, tk, sr, s, 0.022, 0.45);
          }
          // Now and then a car goes by in the street below.
          for (const t of spread(r, 3, 40)) placeSt(ev, carPass(sr, r, { dur: r.range(4, 6), f: 330, dir: r.pick([1, -1]), width: 0.4, hiss: 0.3 }).map((c) => filter(c, sr, 'lp', 500)) as St, sr, t, 0.5);
        },
        { wet: 0.18, room: 0.5 },
      ),
  },
  'amb.day': {
    level: -34,
    loop: 40,
    rate: 24000,
    make: (sr, r) =>
      bed(
        sr,
        40,
        (sec) => cityHum(sr, r, sec, { rumble: 1, band: 0.35, bandF: 700 }),
        (ev) => {
          for (const t of spread(r, 9, 40)) placeSt(ev, carPass(sr, r, { dur: r.range(3, 6), f: r.range(380, 620), dir: r.pick([1, -1]) }), sr, t, r.range(0.25, 0.65));
          for (const t of spread(r, 2, 40, 0.4)) placeSt(ev, horn(sr, r), sr, t, 0.06, r.range(-0.8, 0.8));
          for (const t of spread(r, 8, 40, 0.45)) placeSt(ev, chirps(sr, r), sr, t, 0.035, r.range(-0.9, 0.9));
        },
        { wet: 0.3, room: 0.75 },
      ),
  },
  'amb.night': {
    level: -35,
    loop: 48,
    rate: 24000,
    make: (sr, r) =>
      bed(
        sr,
        48,
        (sec) => {
          const base = cityHum(sr, r, sec, { rumble: 0.75, band: 0.15, bandF: 500 });
          return base.map((c) => filter(c, sr, 'lp', 1800)) as St;
        },
        (ev) => {
          for (const t of spread(r, 4, 48)) placeSt(ev, carPass(sr, r, { dur: r.range(4, 7), f: r.range(320, 480), dir: r.pick([1, -1]) }), sr, t, r.range(0.2, 0.45));
          // A bar down the street: exactly 16 bars at 80 bpm, so it loops; louder when its door opens.
          const music = barMusic(sr, r, 80, 16, 48 + 3);
          const L = samples(sr, 48);
          const door = wander(L, sr, r, 9, 0.2, 1);
          for (const c of music) for (let i = 0; i < c.length; i++) c[i] *= door[i % L];
          placeSt(ev, music, sr, 0, 0.35);
          placeSt(ev, farSiren(sr, r, 7), sr, r.range(5, 40), 0.03, 0.6);
        },
        { wet: 0.3, room: 0.8 },
      ),
  },
  'amb.harbor': {
    level: -36,
    loop: 40,
    rate: 24000,
    make: (sr, r) =>
      bed(
        sr,
        40,
        (sec) => {
          const n = samples(sr, sec);
          return [0, 1].map(() => {
            // The wash of the water, and a slow swell under it.
            const x = mul(mul(filter(pink(n, r), sr, 'lp', 650), wander(n, sr, r, 7, 0.35, 1)), 0.7);
            place(x, mul(filter(brown(n, r), sr, 'lp', 150), wander(n, sr, r, 11, 0.5, 1)), sr, 0, 0.5);
            return x;
          }) as St;
        },
        (ev) => {
          for (let i = 0; i < 46; i++) placeSt(ev, lap(sr, r, { dur: r.range(0.4, 1.0), f: r.range(260, 700) }), sr, r.range(0, 40), r.range(0.12, 0.35), r.range(-0.7, 0.7));
          for (const t of spread(r, 3, 40, 0.4)) placeSt(ev, gull(sr, r), sr, t, 0.05, r.range(-0.8, 0.8));
          for (const t of spread(r, 2, 40, 0.4)) placeSt(ev, creak(sr, r), sr, t, 0.06, r.range(-0.5, 0.5));
        },
        { wet: 0.28, room: 0.7 },
      ),
  },

  // ---- title screen
  'title.hover': {
    level: -38,
    make: (sr, r) => [tick(sr, r, { dur: 0.03, f: r.range(3200, 3800), q: 1.5, tau: 0.0008, noise: 0.7, tone: 0.25, toneF: r.range(2400, 2700), toneTau: 0.0025, body: 0.2, bodyF: 400, bodyTau: 0.004 })],
  },
  'title.select': {
    level: -27,
    make: (sr, r) => {
      // A typewriter key going down, and coming back up.
      const x = silence(sr, 0.4);
      place(x, tick(sr, r, { dur: 0.08, f: 2200, q: 0.9, tau: 0.005, tone: 0.3, toneF: 3100, toneTau: 0.02, body: 0.6, bodyF: 170, bodyTau: 0.02 }), sr, 0);
      const n = samples(sr, 0.15);
      for (const f of [3150, 4720]) place(x, mul(osc(n, sr, f), ad(n, sr, 0.0005, 0.04)), sr, 0, 0.06);
      place(x, tick(sr, r, { dur: 0.03, f: 2800, tau: 0.002, noise: 0.5 }), sr, 0.075, 0.6);
      return tail(room(x, sr, 0.12, 0.4), sr, 0.1);
    },
  },
  'title.dive': {
    level: -18,
    make: (sr, r) => {
      const dur = 3.1;
      const arrive = 2.32;
      const n = samples(sr, dur);
      const out = stereo(sr, dur);
      // The whoosh: a band of air rising from the floor to the screen's hiss, swelling, then cut.
      const band = glide(160, 5200, arrive);
      const swell = (t: number) => (t < arrive ? (t / arrive) ** 2.6 : Math.exp(-(t - arrive) / 0.06));
      for (let c = 0; c < 2; c++) {
        const w = filter(filter(pink(n, r), sr, 'bp', band, (t) => 0.8 + 2.2 * Math.min(1, t / arrive)), sr, 'lp', (t) => band(t) * 2.5);
        for (let i = 0; i < n; i++) w[i] *= swell(i / sr) * 5;
        place(out[c], w, sr, 0);
      }
      // A riser under it, D2 up to D5.
      const pitch = glide(midi(38), midi(74), arrive);
      const riser = osc(n, sr, pitch, 'saw');
      place(riser, osc(n, sr, (t) => pitch(t) * 1.006, 'saw'), sr, 0);
      const rf = filter(riser, sr, 'lp', (t) => pitch(t) * 2.2, 0.8);
      for (let i = 0; i < n; i++) rf[i] *= swell(i / sr) * 0.12;
      placeSt(out, rf, sr, 0);
      // The room falling away.
      const roomTone = filter(brown(n, r), sr, 'lp', 200);
      for (let i = 0; i < n; i++) roomTone[i] *= Math.max(0, 1 - i / sr / arrive) ** 1.5 * 0.3;
      placeSt(out, roomTone, sr, 0);
      // Arriving inside the screen: a soft glassy chord.
      placeSt(out, vibes(sr, r, midi(86), { dur: dur - arrive, vel: 0.4, tau: 0.6, trem: 0.3 }), sr, arrive, 1, -0.25);
      placeSt(out, vibes(sr, r, midi(93), { dur: dur - arrive, vel: 0.25, tau: 0.5, trem: 0.3 }), sr, arrive + 0.02, 1, 0.25);
      placeSt(out, rhodes(sr, r, midi(74), { dur: dur - arrive, vel: 0.35 }), sr, arrive, 0.8);
      return tail(reverb(out, sr, { room: 0.8, damp: 0.4, wet: 0.2 }), sr, 0.35);
    },
  },
};

/** A CSS cubic-bezier timing function. */
function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, (lo + hi) / 2);
  };
}

export { pan };
