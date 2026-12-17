import { sound } from '../../audio/engine';

/**
 * Your own shoes on the pavement: a heel and then a sole, made of filtered noise, a little
 * different each time. They follow the game's volume and mute settings.
 */
export class Footsteps {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private left = false;

  /** `hard`: 0 an easy walk … 1 a run. */
  step(hard: number) {
    const volume = sound.volume;
    if (!volume) return;
    try {
      this.ctx ??= new AudioContext();
    } catch {
      return;
    }
    const ctx = this.ctx;
    if (ctx.state === 'suspended') void ctx.resume();
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    this.left = !this.left;
    const t = ctx.currentTime + 0.005, pan = ctx.createStereoPanner(), k = 0.85 + Math.random() * 0.3;
    pan.pan.value = this.left ? -0.12 : 0.12;
    pan.connect(ctx.destination);
    const tap = (at: number, pitch: number, loud: number, fade: number) => {
      const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = this.noise;
      band.type = 'bandpass';
      band.frequency.value = pitch * k;
      band.Q.value = 1.1;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(loud * volume * (0.6 + 0.6 * hard), at + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + fade);
      src.connect(band).connect(gain).connect(pan);
      src.start(at, Math.random() * 0.1, fade + 0.02);
      src.onended = () => gain.disconnect();
    };
    tap(t, 1500, 0.16, 0.035);
    tap(t, 190, 0.5, 0.075);
    tap(t + 0.085 - 0.035 * hard, 760, 0.07, 0.06);
  }
}
