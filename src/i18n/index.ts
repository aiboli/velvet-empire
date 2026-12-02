import { format } from './format';
import { localeInfo, type LocaleCode } from './locales';

/**
 * Localization core — works in the browser and in Node tools (no DOM, no bundler features).
 *
 * English is the source language and is written in place: `t('Accept & book')`. The English text
 * is the message id, so code stays readable and `npm run i18n -- extract` finds every string.
 * Translations are JSON maps from that English text to the translation (see src/i18n/locales/).
 * Anything missing falls back to English. See docs/LOCALIZATION.md for the rules.
 */

export type { LocaleCode } from './locales';

/** A message to translate when it's shown: English source text, optional context and params. */
export interface Msg {
  m: string;
  c?: string;
  p?: Params;
}

/** Text kept in game state: a translatable message, or a plain string shown as it is (names, old saves). */
export type Text = string | Msg;

export type ParamValue = string | number | Msg;
export type Params = Record<string, ParamValue>;

let active: LocaleCode = 'en';
let table: Record<string, string> = {};
let transform: ((s: string) => string) | null = null;
const listeners = new Set<(code: LocaleCode) => void>();

/** Catalog key: the English text, prefixed by its context when two meanings share one word. */
export const keyOf = (source: string, context?: string) => (context ? `${context}|${source}` : source);

const show = (v: unknown): string => (typeof v === 'object' && v !== null ? tx(v as Msg) : String(v));

function render(source: string, context: string | undefined, params: Params | undefined): string {
  let pattern = table[keyOf(source, context)] || source;
  if (transform) pattern = transform(pattern);
  return format(pattern, params, localeInfo(active).intl, show);
}

/** Translate English UI text now: `t('{n, plural, one {# client} other {# clients}}', { n })`. */
export function t(source: string, params?: Params): string {
  return render(source, undefined, params);
}

/** Like t(), with a context for words that translate differently in different places: tc('verb', 'Book'). */
export function tc(context: string, source: string, params?: Params): string {
  return render(source, context, params);
}

/** Marks English text for translation without translating it yet (labels in tables, data). Translate with t() when shown. */
export const N_ = (source: string): string => source;

/** A message to keep (in game state, events…) and translate when it's shown with tx(). */
export function msg(source: string, params?: Params): Msg {
  return params ? { m: source, p: params } : { m: source };
}

export function msgc(context: string, source: string, params?: Params): Msg {
  return params ? { m: source, c: context, p: params } : { m: source, c: context };
}

/** Text for display in the current language. */
export function tx(text: Text | null | undefined): string {
  if (text == null) return '';
  if (typeof text === 'string') return text;
  return render(text.m, text.c, text.p);
}

/** The English text of a message, for logic that looks at wording (routing, search). Never shown. */
export function enText(text: Text | null | undefined): string {
  if (text == null) return '';
  if (typeof text === 'string') return text;
  return format(text.m, text.p, 'en-US', (v) => (typeof v === 'object' && v !== null ? enText(v as Msg) : String(v)));
}

export const isMsg = (v: unknown): v is Msg => typeof v === 'object' && v !== null && typeof (v as Msg).m === 'string';

// ---------------------------------------------------------------------------
// Active locale
// ---------------------------------------------------------------------------

export const getLocale = (): LocaleCode => active;

/** Switches language. The browser loader (i18n/loader.ts) fetches the catalog and calls this. */
export function useCatalog(code: LocaleCode, catalog: Record<string, string>, pseudo: ((s: string) => string) | null = null) {
  active = code;
  table = catalog;
  transform = pseudo;
  for (const fn of listeners) fn(code);
}

export function onLocaleChange(fn: (code: LocaleCode) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** How many entries the active catalog has (for the settings page). */
export const catalogSize = () => Object.keys(table).length;
