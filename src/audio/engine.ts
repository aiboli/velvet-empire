import { BUSES, CUES, MIX, SOUND, type Bus, type Cue, type MixState, type SoundId } from '../config/sounds';
import { SYNTHS } from './synth/catalog';

/**
 * The sound effects player. One Web Audio graph for the page:
 *
 *   voice → gain → stereo pan → channel (ui · alerts · world · ambience) → master → speakers
 *
 * Code anywhere calls `sound.play('cue.id')` (one-shots) or `sound.loop('cue.id')` (continuous
 * sounds it stops later). The cues and their settings are in config/sounds.ts. A cue's sound is an
 * audio file in src/sfx/, or else one made in code (audio/synth/, built in a worker when the
 * audio starts); a cue with neither is a silent placeholder, so calls can go in before the sounds
 * exist. Encore's music player (ui/music.ts) is a plain <audio> element outside this graph;
 * it follows the master volume and the mix through `musicGain`.
 *
 * Browsers only allow sound after the player has clicked or pressed a key, so the audio starts on
 * the first input (the title screen always asks for one). Until then, calls are only noted.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Where a point in the city is heard: stereo position (−1…1) and loudness, or null when out of earshot. */
export type Spatializer = (p: Vec3) => { pan: number; gain: number } | null;

export interface PlayOpts {
  /** × the cue's own volume. */
  vol?: number;
  /** Stereo position, −1 (left) … 1 (right). */
  pan?: number;
  /** Playback speed (also raises the pitch). */
  rate?: number;
  /** A point in the city: loudness and pan then come from the camera (see `setSpatializer`). */
  at?: Vec3;
}

/** What happened to a cue call, for the developer's sound monitor. */
export type Outcome = 'file' | 'synth' | 'tone' | 'silent' | 'skip';

export interface CueNote {
  id: SoundId;
  bus: Bus;
  outcome: Outcome;
  /** Loops: started or stopped. */
  loop?: 'start' | 'stop';
}

export interface SoundPrefs {
  master: number;
  muted: boolean;
  bus: Record<Bus, number>;
  /** Silence everything while the game's tab is hidden. */
  bgMute: boolean;
  /** Development: a short test tone for cues that have no file yet. */
  tones: boolean;
  /** Development: list cues on screen as they fire. */
  monitor: boolean;
}

type Level = Bus | 'music' | 'master';

// Vite turns every audio file in src/sfx/ into a served URL. `phone.message-2.ogg` is a
// variation of the cue `phone.message`.
const FILES = import.meta.glob<string>('../sfx/*.{ogg,mp3,wav,m4a,webm}', { eager: true, query: '?url', import: 'default' });
const URLS = new Map<SoundId, string[]>();
for (const [path, url] of Object.entries(FILES)) {
  const file = path.slice(path.lastIndexOf('/') + 1);
  const id = file.replace(/\.[^.]+$/, '').replace(/-\d+$/, '');
  if (!(id in CUES)) {
    if (import.meta.env.DEV) console.warn(`[sound] src/sfx/${file}: there is no cue "${id}" in config/sounds.ts`);
    continue;
  }
  const list = URLS.get(id as SoundId) ?? [];
  list.push(url);
  URLS.set(id as SoundId, list);
}

// Where each cue's sound comes from: its files' URLs, or "synth:<id>:<n>" for the variations of
// a sound made in code. A file always wins.
const SOURCES = new Map<SoundId, string[]>(URLS);
for (const [id, n] of Object.entries(SYNTHS) as [SoundId, number][]) {
  if (!SOURCES.has(id)) SOURCES.set(id, Array.from({ length: n }, (_, i) => `synth:${id}:${i}`));
}
const isSynth = (key: string) => key.startsWith('synth:');
const outcomeOf = (id: SoundId): Outcome => {
  const src = SOURCES.get(id);
  return !src ? 'silent' : isSynth(src[0]) ? 'synth' : 'file';
};

/** How many cues have a sound: a file, or one made in code. */
export const soundCoverage = {
  cues: Object.keys(CUES).length,
  files: URLS.size,
  synth: [...SOURCES.values()].filter((s) => isSynth(s[0])).length,
};

const STORE_KEY = 'velvet-empire.sound';
const DEV = import.meta.env.DEV;

const cueOf = (id: SoundId): Cue => CUES[id];

interface Voice {
  id: SoundId;
  src: AudioBufferSourceNode;
}

/** A continuous sound. Keep the handle: change its volume, move it, and stop it when done. */
export class Loop {
  /** Volume set by the code, 0–1 (× the cue's own). */
  vol: number;
  /** Where it is in the city (kept by reference, so a moving object's position can be given once). */
  pos: Vec3 | null;
  alive = true;
  /** @internal Its file is being loaded to start it. */
  starting = false;
  /** @internal The playing nodes, once the audio is unlocked and the file loaded. */
  node: { src: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode } | null = null;

  constructor(
    private eng: SoundEngine,
    readonly id: SoundId,
    vol: number,
    pos: Vec3 | null,
  ) {
    this.vol = vol;
    this.pos = pos;
  }

  /** Slides to a new volume over `fade` seconds. */
  setVol(v: number, fade = 0.6) {
    this.vol = v;
    this.eng.refreshLoop(this, fade);
  }

  at(p: Vec3 | null) {
    this.pos = p;
  }

  /** Fades out over `fade` seconds and ends. The handle can't be restarted. */
  stop(fade = 0.6) {
    this.eng.endLoop(this, fade);
  }
}

export class SoundEngine {
  prefs: SoundPrefs = { master: SOUND.master, muted: false, bus: { ...SOUND.bus }, bgMute: false, tones: false, monitor: false };
  /** Number of `play` calls so far (the UI uses it to tell whether an action made its own sound). */
  plays = 0;

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buses = {} as Record<Bus, GainNode>;
  private mods = new Set<MixState>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private buffers = new Map<string, AudioBuffer>();
  private voices: Voice[] = [];
  private lastAt = new Map<SoundId, number>();
  private lastFile = new Map<SoundId, string>();
  private loops = new Set<Loop>();
  private spatial: Spatializer | null = null;
  private worker: Worker | null = null;
  private synthWaiting = new Map<string, (b: AudioBuffer | null) => void>();
  private music = 1;
  private mixFns = new Set<() => void>();
  private prefFns = new Set<() => void>();
  private cueFns = new Set<(n: CueNote) => void>();
  private unlock = () => this.start();

  constructor() {
    this.restore();
    this.music = this.musicTarget();
    for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, this.unlock, { capture: true });
    document.addEventListener('visibilitychange', () => this.syncBackground());
  }

  // ---------------------------------------------------------------- playing

  /**
   * Plays a one-shot cue. Returns its length in seconds, or 0 when nothing audible started (no
   * file yet, too soon after the last one, out of earshot, or the audio isn't unlocked yet).
   */
  play(id: SoundId, o: PlayOpts = {}): number {
    const cue = cueOf(id);
    this.plays++;
    if (cue.loop) {
      if (DEV) console.warn(`[sound] "${id}" is a loop: use sound.loop()`);
      return 0;
    }
    const now = performance.now();
    if (now - (this.lastAt.get(id) ?? -Infinity) < (cue.gap ?? 40)) return this.note(id, 'skip');
    this.lastAt.set(id, now);

    let pan = o.pan ?? 0;
    let gain = (cue.vol ?? 1) * (o.vol ?? 1);
    if (o.at && this.spatial) {
      const h = this.spatial(o.at);
      if (!h) return this.note(id, 'skip');
      pan = h.pan;
      gain *= h.gain;
    }
    const ctx = this.running();
    const urls = SOURCES.get(id);
    if (!urls) {
      if (!ctx || !(DEV && this.prefs.tones)) return this.note(id, 'silent');
      this.tone(ctx, id, cue.bus, gain, pan);
      return this.note(id, 'tone');
    }
    if (!ctx) return this.note(id, 'skip');
    const url = this.pick(id, urls);
    const rate = (o.rate ?? 1) * 2 ** (((cue.pitch ?? 0) * (Math.random() * 2 - 1)) / 12);
    const buf = this.buffers.get(url);
    this.note(id, outcomeOf(id));
    if (buf) return this.voice(ctx, id, cue, buf, gain, pan, rate);
    // Still loading: play it if it arrives in time, else drop it (a late sound is worse than none).
    void this.load(url).then((b) => {
      if (b && performance.now() - now < SOUND.lateMs) this.voice(ctx, id, cue, b, gain, pan, rate);
    });
    return 0;
  }

  /** Starts a continuous cue. It plays once the audio is unlocked and its file is loaded. */
  loop(id: SoundId, o: { vol?: number; at?: Vec3 } = {}): Loop {
    const l = new Loop(this, id, o.vol ?? 1, o.at ?? null);
    if (DEV && !cueOf(id).loop) console.warn(`[sound] "${id}" isn't a loop: use sound.play()`);
    this.loops.add(l);
    this.note(id, outcomeOf(id), 'start');
    this.startLoop(l);
    return l;
  }

  /** Tells the engine how to place city sounds (render/world.ts). */
  setSpatializer(fn: Spatializer | null) {
    this.spatial = fn;
  }

  /** Turns a mix situation on or off (config/sounds.ts MIX). `snap`: no fade. */
  mix(state: MixState, on: boolean, snap = false) {
    if (on === this.mods.has(state)) return;
    if (on) this.mods.add(state);
    else this.mods.delete(state);
    this.applyLevels(snap ? 0 : SOUND.mixFade);
    if (snap) this.snapMusic();
  }

  /** Every frame: moves city loops with what they follow, and slides Encore's volume with the mix. */
  update(dt: number) {
    const ctx = this.running();
    if (ctx) for (const l of this.loops) if (l.pos && l.node) this.placeLoop(ctx, l, 0.06);
    const target = this.musicTarget();
    if (target !== this.music) {
      const next = this.music + (target - this.music) * Math.min(1, dt * 6);
      this.music = Math.abs(target - next) < 0.003 ? target : next;
      for (const fn of this.mixFns) fn();
    }
  }

  /** Fades everything out (before the page goes away). */
  fadeOut(seconds: number) {
    const ctx = this.ctx;
    if (ctx && this.master) this.master.gain.setTargetAtTime(0, ctx.currentTime, Math.max(0.01, seconds / 3));
  }

  /** What Encore's player multiplies its own volume by: the master volume and the mix. */
  get musicGain(): number {
    return this.music;
  }

  // ---------------------------------------------------------------- settings

  setLevel(which: Bus | 'master', v: number) {
    const x = Math.max(0, Math.min(1, v));
    if (which === 'master') {
      this.prefs.master = x;
      if (x > 0) this.prefs.muted = false;
    } else this.prefs.bus[which] = x;
    this.changedPrefs();
  }

  toggleMute() {
    this.prefs.muted = !this.prefs.muted;
    if (!this.prefs.muted && this.prefs.master === 0) this.prefs.master = SOUND.master;
    this.changedPrefs();
  }

  setPref(key: 'bgMute' | 'tones' | 'monitor', on: boolean) {
    this.prefs[key] = on;
    this.changedPrefs();
  }

  /** The master volume as the player hears it (0 when muted). */
  get volume(): number {
    return this.prefs.muted ? 0 : this.prefs.master;
  }

  /** Encore's volume follows the mix (dialogs, the blue screen, the master volume). */
  onMix(fn: () => void): () => void {
    this.mixFns.add(fn);
    return () => this.mixFns.delete(fn);
  }

  /** The player changed a sound setting. */
  onPrefs(fn: () => void): () => void {
    this.prefFns.add(fn);
    return () => this.prefFns.delete(fn);
  }

  /** Every cue call (for the sound monitor). */
  onCue(fn: (n: CueNote) => void): () => void {
    this.cueFns.add(fn);
    return () => this.cueFns.delete(fn);
  }

  // ---------------------------------------------------------------- loops (used by Loop)

  /** @internal */
  refreshLoop(l: Loop, fade: number) {
    const ctx = this.running();
    if (ctx && l.node) this.placeLoop(ctx, l, fade / 3);
  }

  /** @internal */
  endLoop(l: Loop, fade: number) {
    if (!l.alive) return;
    l.alive = false;
    this.loops.delete(l);
    this.note(l.id, outcomeOf(l.id), 'stop');
    const n = l.node;
    const ctx = this.ctx;
    if (!n || !ctx) return;
    l.node = null;
    const now = ctx.currentTime;
    n.gain.gain.cancelScheduledValues(now);
    n.gain.gain.setTargetAtTime(0, now, Math.max(0.01, fade / 3));
    n.src.stop(now + fade + 0.05);
    n.src.onended = () => n.pan.disconnect();
  }

  // ---------------------------------------------------------------- internals

  /** The audio context, created and resumed on the player's first input. */
  private start() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext({ latencyHint: 'interactive' });
      } catch {
        // No Web Audio here: the game stays silent.
        this.dropUnlock();
        return;
      }
      const ctx = this.ctx;
      this.master = ctx.createGain();
      for (const b of BUSES) {
        this.buses[b] = ctx.createGain();
        this.buses[b].connect(this.master);
      }
      this.applyLevels(0);
      // Keep sudden pile-ups from clipping: transparent below about −3 dBFS.
      const guard = ctx.createWaveShaper();
      guard.curve = softLimit();
      guard.oversample = '2x';
      this.master.connect(guard).connect(ctx.destination);
      ctx.addEventListener('statechange', () => {
        if (ctx.state === 'running') for (const l of this.loops) this.startLoop(l);
      });
      // Get every one-shot ready now, so the first play of each is on time (loops that are
      // already wanted go first; other loops are made when they're first needed).
      for (const l of this.loops) void this.load(SOURCES.get(l.id)?.[0] ?? '');
      for (const [id, keys] of SOURCES) if (!cueOf(id).loop) for (const k of keys) void this.load(k);
    }
    const ctx = this.ctx;
    const ready = () => {
      this.dropUnlock();
      for (const l of this.loops) this.startLoop(l);
    };
    if (ctx.state === 'running') ready();
    else void ctx.resume().then(ready, () => {});
  }

  private dropUnlock() {
    for (const ev of ['pointerdown', 'keydown', 'touchend']) window.removeEventListener(ev, this.unlock, { capture: true });
  }

  private running(): AudioContext | null {
    return this.ctx?.state === 'running' ? this.ctx : null;
  }

  private load(url: string): Promise<AudioBuffer | null> {
    let p = this.loading.get(url);
    if (!p) {
      const ctx = this.ctx;
      if (!url || !ctx) return Promise.resolve(null);
      if (isSynth(url)) {
        p = this.synthesize(ctx, url).then((b) => (b && this.buffers.set(url, b), b));
        this.loading.set(url, p);
        return p;
      }
      p = ctx
        ? fetch(url)
            .then((r) => r.arrayBuffer())
            .then((data) => ctx.decodeAudioData(data))
            .then((b) => (this.buffers.set(url, b), b))
            .catch((err) => {
              if (DEV) console.warn(`[sound] couldn't load ${url}`, err);
              return null;
            })
        : Promise.resolve(null);
      if (ctx) this.loading.set(url, p);
    }
    return p;
  }

  /** A random variation, never the same one twice in a row. */
  private pick(id: SoundId, urls: string[]): string {
    if (urls.length === 1) return urls[0];
    const last = this.lastFile.get(id);
    const pool = urls.filter((u) => u !== last);
    const url = pool[Math.floor(Math.random() * pool.length)];
    this.lastFile.set(id, url);
    return url;
  }

  private voice(ctx: AudioContext, id: SoundId, cue: Cue, buf: AudioBuffer, gain: number, pan: number, rate: number): number {
    const mine = this.voices.filter((v) => v.id === id);
    if (mine.length >= (cue.voices ?? 3)) this.kill(mine[0]);
    if (this.voices.length >= SOUND.maxVoices) this.kill(this.voices[0]);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(g).connect(p).connect(this.buses[cue.bus]);
    const v: Voice = { id, src };
    this.voices.push(v);
    src.onended = () => {
      this.voices = this.voices.filter((x) => x !== v);
      p.disconnect();
    };
    src.start();
    return buf.duration / rate;
  }

  private kill(v: Voice) {
    this.voices = this.voices.filter((x) => x !== v);
    try {
      v.src.stop();
    } catch {
      // Already stopped.
    }
  }

  /** Asks the synth worker to make a sound (see audio/synth/). */
  private synthesize(ctx: AudioContext, key: string): Promise<AudioBuffer | null> {
    if (!this.worker) {
      try {
        this.worker = new Worker(new URL('./synth/worker.ts', import.meta.url), { type: 'module' });
      } catch {
        return Promise.resolve(null);
      }
      this.worker.onmessage = (e: MessageEvent<{ key: string; sr?: number; ch?: Float32Array[]; error?: string }>) => {
        const d = e.data;
        const done = this.synthWaiting.get(d.key);
        this.synthWaiting.delete(d.key);
        if (!d.ch?.length || !d.sr) {
          if (DEV) console.warn(`[sound] couldn't make ${d.key}`, d.error);
          done?.(null);
          return;
        }
        const b = ctx.createBuffer(d.ch.length, d.ch[0].length, d.sr);
        d.ch.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
        done?.(b);
      };
    }
    const [, id, v] = key.split(':');
    return new Promise((resolve) => {
      this.synthWaiting.set(key, resolve);
      this.worker!.postMessage({ key, id, variant: Number(v), sr: ctx.sampleRate });
    });
  }

  private startLoop(l: Loop) {
    const ctx = this.running();
    const url = SOURCES.get(l.id)?.[0];
    if (!ctx || !url || l.node || l.starting || !l.alive) return;
    l.starting = true;
    void this.load(url).then((buf) => {
      l.starting = false;
      if (!buf || !l.alive || l.node || ctx.state !== 'running') return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      src.connect(gain).connect(pan).connect(this.buses[cueOf(l.id).bus]);
      // Start somewhere inside the loop, so a bed never begins the same way twice.
      src.start(0, Math.random() * buf.duration);
      l.node = { src, gain, pan };
      this.placeLoop(ctx, l, 0.4);
    });
  }

  /** Sets a loop's loudness and pan from its volume and where it is. */
  private placeLoop(ctx: AudioContext, l: Loop, tau: number) {
    const n = l.node!;
    let gain = (cueOf(l.id).vol ?? 1) * l.vol;
    let pan = 0;
    if (l.pos && this.spatial) {
      const h = this.spatial(l.pos);
      gain *= h ? h.gain : 0;
      pan = h ? h.pan : 0;
    }
    const now = ctx.currentTime;
    n.gain.gain.setTargetAtTime(gain, now, Math.max(0.01, tau));
    n.pan.pan.setTargetAtTime(pan, now, Math.max(0.01, tau));
  }

  /** Development stand-in for a missing file: a short beep, its pitch picked from the cue's name. */
  private tone(ctx: AudioContext, id: SoundId, bus: Bus, gain: number, pan: number) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
    const octave = { ui: 4, alerts: 2, world: 1, ambience: 1 }[bus];
    const f = 220 * octave * 2 ** ((Math.abs(h) % 12) / 12);
    const wave: Record<Bus, OscillatorType> = { ui: 'sine', alerts: 'triangle', world: 'square', ambience: 'sawtooth' };
    const notes = bus === 'alerts' ? [f, f * 1.5] : [f];
    const len = bus === 'ui' ? 0.06 : 0.12;
    const out = ctx.createStereoPanner();
    out.pan.value = pan;
    out.connect(this.buses[bus]);
    notes.forEach((freq, i) => {
      const t0 = ctx.currentTime + i * 0.09;
      const osc = ctx.createOscillator();
      osc.type = wave[bus];
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.14 * gain), t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      osc.connect(g).connect(out);
      osc.start(t0);
      osc.stop(t0 + len + 0.02);
      if (i === notes.length - 1) osc.onended = () => out.disconnect();
    });
  }

  /** The product of every active mix situation for one channel. */
  private level(of: Level): number {
    let v = 1;
    for (const m of this.mods) v *= (MIX[m] as Partial<Record<Level, number>>)[of] ?? 1;
    return v;
  }

  private applyLevels(fade: number) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const set = (p: AudioParam, v: number) => (fade > 0 ? p.setTargetAtTime(v, now, fade / 3) : p.setValueAtTime(v, now));
    set(this.master.gain, this.volume * this.level('master'));
    for (const b of BUSES) set(this.buses[b].gain, this.prefs.bus[b] * this.level(b));
  }

  private musicTarget(): number {
    return this.volume * this.level('master') * this.level('music');
  }

  private snapMusic() {
    this.music = this.musicTarget();
    for (const fn of this.mixFns) fn();
  }

  private syncBackground() {
    this.mix('background', document.hidden && this.prefs.bgMute, true);
  }

  private note(id: SoundId, outcome: Outcome, loop?: 'start' | 'stop'): number {
    if (this.cueFns.size) {
      const n: CueNote = { id, bus: cueOf(id).bus, outcome, loop };
      for (const fn of this.cueFns) fn(n);
    }
    return 0;
  }

  private changedPrefs() {
    this.applyLevels(0.03);
    this.syncBackground();
    this.snapMusic();
    this.persist();
    for (const fn of this.prefFns) fn();
  }

  private persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.prefs));
    } catch {
      // Storage unavailable — the settings just won't persist.
    }
  }

  private restore() {
    try {
      const d = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
      if (!d || typeof d !== 'object') return;
      const unit = (v: unknown, def: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : def);
      const p = this.prefs;
      p.master = unit(d.master, p.master);
      p.muted = d.muted === true;
      for (const b of BUSES) p.bus[b] = unit(d.bus?.[b], p.bus[b]);
      p.bgMute = d.bgMute === true;
      p.tones = d.tones === true;
      p.monitor = d.monitor === true;
    } catch {
      // Unreadable settings: keep the defaults.
    }
  }
}

/** A soft-knee limiter curve: straight up to 0.7, then easing into 1. */
function softLimit(): Float32Array<ArrayBuffer> {
  const n = 2048;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    c[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3));
  }
  return c;
}

/** The page's one sound engine. */
export const sound = new SoundEngine();
