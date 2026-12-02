import { mapText } from './format';

/**
 * Pseudo-localization (developer tool): every translatable string comes out accented, about a
 * third longer and wrapped in [brackets]. Plain English left on screen was never wrapped in t();
 * clipped brackets show where a longer translation won't fit. Placeholders, HTML tags and entities
 * stay intact so the result still renders.
 */

const MAP: Record<string, string> = {
  a: 'á', b: 'ƀ', c: 'ç', d: 'đ', e: 'é', f: 'ƒ', g: 'ĝ', h: 'ĥ', i: 'î', j: 'ĵ', k: 'ķ', l: 'ļ', m: 'ɱ',
  n: 'ñ', o: 'ö', p: 'þ', q: 'ǫ', r: 'ŕ', s: 'š', t: 'ţ', u: 'û', v: 'ṽ', w: 'ŵ', x: 'ẋ', y: 'ý', z: 'ž',
  A: 'Å', B: 'Ɓ', C: 'Ç', D: 'Đ', E: 'É', F: 'Ƒ', G: 'Ĝ', H: 'Ĥ', I: 'Î', J: 'Ĵ', K: 'Ķ', L: 'Ļ', M: 'Ṁ',
  N: 'Ñ', O: 'Ö', P: 'Þ', Q: 'Ǫ', R: 'Ŕ', S: 'Š', T: 'Ţ', U: 'Û', V: 'Ṽ', W: 'Ŵ', X: 'Ẋ', Y: 'Ý', Z: 'Ž',
};

function accent(text: string): { out: string; letters: number } {
  let out = '';
  let letters = 0;
  let inTag = false;
  let inEntity = false;
  for (const ch of text) {
    if (ch === '<') inTag = true;
    else if (ch === '&') inEntity = true;
    if (!inTag && !inEntity && MAP[ch]) {
      out += MAP[ch];
      letters++;
    } else out += ch;
    if (ch === '>') inTag = false;
    else if (ch === ';') inEntity = false;
  }
  return { out, letters };
}

const cache = new Map<string, string>();

export function pseudoize(s: string): string {
  let hit = cache.get(s);
  if (hit !== undefined) return hit;
  let letters = 0;
  let body: string;
  try {
    body = mapText(s, (text) => {
      const r = accent(text);
      letters += r.letters;
      return r.out;
    });
  } catch {
    body = s;
  }
  hit = `[${body}${'·'.repeat(Math.max(1, Math.round(letters * 0.35)))}]`;
  cache.set(s, hit);
  return hit;
}
