import { CUES, SOUND, type Cue, type SoundId } from '../../config/sounds';
import { Rng, fades, level, type Sig } from './dsp';
import { RECIPES } from './recipes';

/** A seed per sound and variation, so each is made the same way every time. */
function seed(id: string, variant: number): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h ^ Math.imul(variant + 1, 0x9e3779b1)) >>> 0;
}

/**
 * Makes one variation of a sound in code, at its finished level: the recipe says how loud it
 * should be in the game, and the cue's own volume and its channel's default are taken out of
 * that, so the config's `vol` keeps working as the balance control.
 */
export function render(id: SoundId, variant: number, outputRate: number): { sr: number; ch: Sig[] } {
  const rec = RECIPES[id];
  if (!rec) throw new Error(`no recipe for ${id}`);
  const cue: Cue = CUES[id];
  const sr = rec.rate ?? outputRate;
  const ch = rec.make(sr, new Rng(seed(id, variant)));
  const target = rec.level - 20 * Math.log10(cue.vol ?? 1) - 20 * Math.log10(SOUND.bus[cue.bus]);
  level(ch, sr, target, !rec.loop);
  // One-shots: never click at the ends. Loops are made seamless by their recipe.
  if (!rec.loop) fades(ch, sr, 0.0003, 0.004);
  return { sr, ch };
}
