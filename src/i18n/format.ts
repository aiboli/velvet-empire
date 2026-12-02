/**
 * A small subset of ICU MessageFormat — the syntax translators (and translation models) know:
 *
 *   Hello {name}
 *   {count, number}
 *   {count, plural, =0 {no clients} one {# client} other {# clients}}
 *   {kind, select, cop {an officer} other {a client}}
 *
 * `#` inside a plural is the number. Apostrophes are ordinary characters (no ICU quoting), so
 * literal braces can't be written — messages never need them.
 */

export type Part = string | Arg;

interface Arg {
  name: string;
  kind: 'simple' | 'number' | 'plural' | 'select';
  options?: Record<string, Part[]>;
}

export class MessageSyntaxError extends Error {}

/** Parses a message into parts. Throws MessageSyntaxError on malformed input. */
export function parse(src: string): Part[] {
  let i = 0;
  const fail = (what: string): never => {
    throw new MessageSyntaxError(`${what} at character ${i} in “${src.length > 80 ? `${src.slice(0, 77)}…` : src}”`);
  };
  const skipWs = () => {
    while (i < src.length && /\s/.test(src[i])) i++;
  };
  const ident = () => {
    const s = i;
    while (i < src.length && /[\w$]/.test(src[i])) i++;
    if (s === i) fail('Expected a name');
    return src.slice(s, i);
  };

  function parts(inPlural: boolean, nested: boolean): Part[] {
    const out: Part[] = [];
    let buf = '';
    while (i < src.length) {
      const ch = src[i];
      if (ch === '{') {
        if (buf) out.push(buf);
        buf = '';
        i++;
        out.push(arg(inPlural));
      } else if (ch === '}') {
        if (nested) break;
        fail('Unexpected }');
      } else if (ch === '#' && inPlural) {
        if (buf) out.push(buf);
        buf = '';
        out.push({ name: '#', kind: 'simple' });
        i++;
      } else {
        buf += ch;
        i++;
      }
    }
    if (buf) out.push(buf);
    return out;
  }

  function arg(inPlural: boolean): Arg {
    skipWs();
    const name = ident();
    skipWs();
    if (src[i] === '}') {
      i++;
      return { name, kind: 'simple' };
    }
    if (src[i] !== ',') fail('Expected “,” or “}”');
    i++;
    skipWs();
    const kind = ident();
    skipWs();
    if (kind === 'number') {
      if (src[i] !== '}') fail('Expected “}”');
      i++;
      return { name, kind: 'number' };
    }
    if (kind !== 'plural' && kind !== 'select') fail(`Unknown argument type “${kind}”`);
    if (src[i] !== ',') fail('Expected “,”');
    i++;
    const options: Record<string, Part[]> = {};
    for (;;) {
      skipWs();
      if (i >= src.length) fail('Unclosed argument');
      if (src[i] === '}') {
        i++;
        break;
      }
      let key: string;
      if (src[i] === '=') {
        i++;
        key = `=${ident()}`;
      } else key = ident();
      skipWs();
      if (src[i] !== '{') fail('Expected “{”');
      i++;
      options[key] = parts(inPlural || kind === 'plural', true);
      if (src[i] !== '}') fail('Unclosed option');
      i++;
    }
    if (!options.other) fail(`“${name}” needs an “other” option`);
    return { name, kind: kind as Arg['kind'], options };
  }

  return parts(false, false);
}

/** Names of the arguments a message uses (for checking translations keep the same ones). */
export function argNames(src: string): string[] {
  const names = new Set<string>();
  const walk = (ps: Part[]) => {
    for (const p of ps) {
      if (typeof p === 'string' || p.name === '#') continue;
      names.add(p.name);
      if (p.options) for (const o of Object.values(p.options)) walk(o);
    }
  };
  walk(parse(src));
  return [...names].sort();
}

/** Rewrites the literal text of a message (not its argument names or keywords) and serializes it back. */
export function mapText(src: string, fn: (text: string) => string): string {
  const ser = (ps: Part[]): string =>
    ps
      .map((p) => {
        if (typeof p === 'string') return fn(p);
        if (p.name === '#') return '#';
        if (p.kind === 'simple') return `{${p.name}}`;
        if (p.kind === 'number') return `{${p.name}, number}`;
        const opts = Object.entries(p.options!)
          .map(([k, v]) => `${k} {${ser(v)}}`)
          .join(' ');
        return `{${p.name}, ${p.kind}, ${opts}}`;
      })
      .join('');
  return ser(parse(src));
}

const cache = new Map<string, Part[]>();
const rulesCache = new Map<string, Intl.PluralRules>();
const numCache = new Map<string, Intl.NumberFormat>();

function rules(locale: string) {
  let r = rulesCache.get(locale);
  if (!r) rulesCache.set(locale, (r = new Intl.PluralRules(locale)));
  return r;
}

function numberFormat(locale: string) {
  let f = numCache.get(locale);
  if (!f) numCache.set(locale, (f = new Intl.NumberFormat(locale)));
  return f;
}

export type Value = unknown;

/**
 * Formats `pattern` with `params`. `show` turns a parameter value into text (the caller decides
 * how nested messages render). Broken patterns fall back to the raw pattern instead of throwing.
 */
export function format(pattern: string, params: Record<string, Value> | undefined, locale: string, show: (v: Value) => string): string {
  if (!pattern.includes('{')) return pattern;
  let ps = cache.get(pattern);
  if (!ps) {
    try {
      ps = parse(pattern);
    } catch {
      ps = [pattern];
    }
    cache.set(pattern, ps);
  }
  return render(ps, params ?? {}, locale, show, undefined);
}

function render(ps: Part[], params: Record<string, Value>, locale: string, show: (v: Value) => string, num: number | undefined): string {
  let out = '';
  for (const p of ps) {
    if (typeof p === 'string') {
      out += p;
      continue;
    }
    if (p.name === '#') {
      out += num === undefined ? '#' : numberFormat(locale).format(num);
      continue;
    }
    const v = params[p.name];
    if (p.kind === 'simple') out += v === undefined ? `{${p.name}}` : show(v);
    else if (p.kind === 'number') out += typeof v === 'number' ? numberFormat(locale).format(v) : show(v);
    else if (p.kind === 'plural') {
      const n = Number(v);
      const o = p.options!;
      out += render(o[`=${n}`] ?? o[rules(locale).select(n)] ?? o.other, params, locale, show, n);
    } else {
      const o = p.options!;
      out += render(o[String(v)] ?? o.other, params, locale, show, num);
    }
  }
  return out;
}
