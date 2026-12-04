import type { SoundId } from '../../config/sounds';
import { render } from './render';

/**
 * Makes sounds in code off the main thread (the engine asks for them when the audio starts), so
 * the title screen and the game never stutter while the ambience is being built.
 */

interface Request {
  key: string;
  id: SoundId;
  variant: number;
  sr: number;
}

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Request>) => void) | null;
  postMessage: (msg: unknown, transfer?: Transferable[]) => void;
};

scope.onmessage = (e) => {
  const { key, id, variant, sr } = e.data;
  try {
    const out = render(id, variant, sr);
    scope.postMessage({ key, sr: out.sr, ch: out.ch }, out.ch.map((c) => c.buffer as ArrayBuffer));
  } catch (err) {
    scope.postMessage({ key, error: String(err) });
  }
};
