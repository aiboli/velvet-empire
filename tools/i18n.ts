/**
 * Localization tool (see docs/LOCALIZATION.md).
 *
 *   npm run i18n -- extract                 find every translatable string → src/i18n/source.json
 *   npm run i18n -- check [locale]          validate translations, report coverage, update src/i18n/stats.json
 *   npm run i18n -- export <locale>         untranslated text → i18n-work/<locale>/<domain>.json (for a translator)
 *   npm run i18n -- import <locale> [dir]   translated work files → src/i18n/locales/<locale>/<domain>.json
 *   npm run i18n -- stats                   coverage per locale and domain
 *
 * Code strings are found by scanning for t('…'), tc('ctx', '…'), msg('…'), msgc('ctx', '…') and
 * N_('…') calls. Story, news, help and other data are walked through tools/i18n-data.ts.
 */
import ts from 'typescript';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { argNames, parse } from '../src/i18n/format';
import { keyOf } from '../src/i18n';
import { LOCALES, SOURCE_LOCALE } from '../src/i18n/locales';
import { DOMAINS, collectData, type Domain } from './i18n-data';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');
const SOURCE_FILE = join(SRC, 'i18n', 'source.json');
const STATS_FILE = join(SRC, 'i18n', 'stats.json');
const GLOSSARY_FILE = join(SRC, 'i18n', 'glossary.json');
const LOCALE_DIR = join(SRC, 'i18n', 'locales');
const WORK_DIR = join(ROOT, 'i18n-work');

interface Entry {
  source: string;
  context?: string;
  domain: Domain;
  /** Where it's used: file:line for code, a data path for content. */
  refs: string[];
  notes?: string[];
  /** Arguments the message uses; a translation must use exactly these. */
  args: string[];
}
type Catalog = Record<string, Entry>;

const rel = (p: string) => relative(ROOT, p).split(sep).join('/');
const readJson = <T>(p: string, fallback: T): T => (existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as T) : fallback);
const writeJson = (p: string, v: unknown) => writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`);
const translatable = () => LOCALES.filter((l) => l.code !== SOURCE_LOCALE && !l.dev);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts') && !p.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

/** Which catalog file a code string belongs in, by where it's written. */
function domainOfFile(file: string): Domain {
  const f = rel(file);
  if (f.startsWith('src/ui/help/')) return 'help';
  if (f.startsWith('src/sim/news')) return 'news';
  if (f.startsWith('src/sim/')) return 'sim';
  return 'ui';
}

// ---------------------------------------------------------------------------
// extract
// ---------------------------------------------------------------------------

const CALLS: Record<string, { ctx: boolean }> = { t: { ctx: false }, msg: { ctx: false }, N_: { ctx: false }, tc: { ctx: true }, msgc: { ctx: true } };
const NOTE = /(?:\/\/|\/\*)\s*i18n:\s*(.*?)\s*(?:\*\/)?\s*$/;

function extract(): Catalog {
  const cat: Catalog = {};
  const problems: string[] = [];
  const add = (source: string, context: string | undefined, domain: Domain, ref: string, note?: string) => {
    if (!source.trim()) return;
    let args: string[];
    try {
      args = argNames(source);
    } catch (e) {
      problems.push(`${ref}: ${(e as Error).message}`);
      return;
    }
    const key = keyOf(source, context);
    const e = (cat[key] ??= { source, context, domain, refs: [], args });
    if (!e.refs.includes(ref)) e.refs.push(ref);
    if (note && !(e.notes ??= []).includes(note)) e.notes.push(note);
  };

  for (const file of walk(SRC)) {
    if (rel(file).startsWith('src/i18n/')) continue;
    const text = readFileSync(file, 'utf8');
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
    const lines = text.split('\n');
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && CALLS[node.expression.text]) {
        const { ctx } = CALLS[node.expression.text];
        const [a0, a1] = node.arguments;
        const srcArg = ctx ? a1 : a0;
        const line = sf.getLineAndCharacterOfPosition(node.getStart()).line;
        const ref = `${rel(file)}:${line + 1}`;
        const lit = (n: ts.Node | undefined) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : undefined);
        if (srcArg && ts.isTemplateExpression(srcArg)) {
          problems.push(`${ref}: ${node.expression.text}() with \${…} inside the text — use a {placeholder} and pass params instead`);
        }
        const source = lit(srcArg);
        const context = ctx ? lit(a0) : undefined;
        if (source !== undefined && (!ctx || context !== undefined)) {
          const note = NOTE.exec(lines[line])?.[1] ?? (line > 0 ? NOTE.exec(lines[line - 1])?.[1] : undefined);
          add(source, context, domainOfFile(file), ref, note);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }

  collectData((source, domain, ref, note, context) => add(source, context, domain, ref, note));

  const sorted: Catalog = {};
  for (const key of Object.keys(cat).sort((a, b) => DOMAINS.indexOf(cat[a].domain) - DOMAINS.indexOf(cat[b].domain) || a.localeCompare(b))) sorted[key] = cat[key];
  writeJson(SOURCE_FILE, sorted);
  const byDomain = DOMAINS.map((d) => `${d} ${Object.values(sorted).filter((e) => e.domain === d).length}`).join(' · ');
  console.log(`Extracted ${Object.keys(sorted).length} strings → ${rel(SOURCE_FILE)}\n  ${byDomain}`);
  for (const p of problems) console.log(`  ⚠ ${p}`);
  return sorted;
}

// ---------------------------------------------------------------------------
// check / stats
// ---------------------------------------------------------------------------

function loadLocale(code: string): Map<string, { value: string; file: string }> {
  const out = new Map<string, { value: string; file: string }>();
  const dir = join(LOCALE_DIR, code);
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const file = join(dir, name);
    for (const [k, v] of Object.entries(readJson<Record<string, string>>(file, {}))) out.set(k, { value: v, file: rel(file) });
  }
  return out;
}

/** Problems with one translation, or [] when it's fine. */
function validate(entry: Entry, value: string): string[] {
  try {
    parse(value);
  } catch (e) {
    return [`syntax: ${(e as Error).message}`];
  }
  const got = argNames(value).join(',');
  const want = entry.args.join(',');
  return got === want ? [] : [`placeholders {${got}} should be {${want}}`];
}

function check(only?: string): boolean {
  const src = readJson<Catalog>(SOURCE_FILE, {});
  const total = Object.keys(src).length;
  if (!total) console.log('source.json is empty — run `npm run i18n -- extract` first.');
  const stats = { total, locales: {} as Record<string, { translated: number }> };
  let ok = true;
  for (const l of translatable()) {
    const tr = loadLocale(l.code);
    let translated = 0;
    const errors: string[] = [];
    const stale: string[] = [];
    const perDomain: Record<string, [number, number]> = {};
    for (const [k, e] of Object.entries(src)) {
      const d = (perDomain[e.domain] ??= [0, 0]);
      d[1]++;
      const hit = tr.get(k);
      if (!hit?.value) continue;
      const problems = validate(e, hit.value);
      if (problems.length) errors.push(`${hit.file}: “${short(k)}” — ${problems.join('; ')}`);
      else {
        translated++;
        d[0]++;
      }
    }
    for (const [k, v] of tr) if (!src[k]) stale.push(`${v.file}: “${short(k)}”`);
    stats.locales[l.code] = { translated };
    if (only && only !== l.code) continue;
    const pct = total ? Math.floor((translated / total) * 1000) / 10 : 0;
    console.log(`\n${l.code} (${l.english}): ${translated}/${total} translated (${pct}%)`);
    console.log(`  ${Object.entries(perDomain).map(([d, [a, b]]) => `${d} ${a}/${b}`).join(' · ')}`);
    if (errors.length) {
      ok = false;
      console.log(`  ${errors.length} error(s):`);
      for (const x of errors.slice(0, 50)) console.log(`    ✗ ${x}`);
    }
    if (stale.length) {
      console.log(`  ${stale.length} stale translation(s) — their English source changed or was removed (re-translate or delete):`);
      for (const x of stale.slice(0, 30)) console.log(`    • ${x}`);
    }
  }
  writeJson(STATS_FILE, stats);
  return ok;
}

const short = (s: string) => (s.length > 70 ? `${s.slice(0, 67)}…` : s).replace(/\n/g, '⏎');

// ---------------------------------------------------------------------------
// export / import — the hand-off to a translator (person or model)
// ---------------------------------------------------------------------------

const INSTRUCTIONS = [
  'Translate each "source" into the target language and write it into "translation". Leave entries you are unsure about empty.',
  'Keep every {placeholder} exactly as written (same names, same braces). They are filled in by the game: names, numbers, money, places.',
  'Plural and select messages use ICU syntax: {n, plural, one {# client} other {# clients}}. Translate only the text inside the inner braces; keep the keywords (plural, select, one, other, =0…) and #. Languages without plural forms (Chinese) may use just the "other" branch: {n, plural, other {#位客户}}.',
  'Keep HTML tags (<b>, <i>, <ul>, <li>) and entities (&amp;) around the same words. Keep emoji and symbols (★ ⚡ ♥ → ·).',
  'Never translate names of people, client handles or anything listed under "doNotTranslate". Use the glossary for recurring terms so the same word is always translated the same way.',
  '"context" and "notes" explain where the text appears; "refs" point to the code. Text with "context" is a different message from the same text without it.',
  'Tone: playful, a little wry, never explicit. Apps imitate real software, so use the wording that software uses in the target language (e.g. Gmail, Windows, iOS terms).',
];

function exportLocale(code: string) {
  if (!translatable().some((l) => l.code === code)) throw new Error(`Unknown locale “${code}”. Known: ${translatable().map((l) => l.code).join(', ')}`);
  const src = readJson<Catalog>(SOURCE_FILE, {});
  const tr = loadLocale(code);
  const glossary = readJson<Record<string, unknown>>(GLOSSARY_FILE, {});
  const dir = join(WORK_DIR, code);
  mkdirSync(dir, { recursive: true });
  let n = 0;
  for (const domain of DOMAINS) {
    const entries: Record<string, unknown> = {};
    for (const [k, e] of Object.entries(src)) {
      if (e.domain !== domain || tr.get(k)?.value) continue;
      entries[k] = { source: e.source, ...(e.context ? { context: e.context } : {}), ...(e.notes ? { notes: e.notes.join(' / ') } : {}), refs: e.refs.slice(0, 3), translation: '' };
      n++;
    }
    if (!Object.keys(entries).length) continue;
    writeJson(join(dir, `${domain}.json`), {
      locale: code,
      domain,
      instructions: INSTRUCTIONS,
      doNotTranslate: glossary.doNotTranslate ?? [],
      glossary: (glossary.terms as Record<string, unknown> | undefined)?.[code] ?? {},
      entries,
    });
  }
  console.log(`Exported ${n} untranslated strings for ${code} → ${rel(dir)}/<domain>.json`);
}

function importLocale(code: string, from = join(WORK_DIR, code)) {
  const src = readJson<Catalog>(SOURCE_FILE, {});
  const files = statSync(from).isDirectory() ? readdirSync(from).filter((n) => n.endsWith('.json')).map((n) => join(from, n)) : [from];
  const byDomain = new Map<Domain, Record<string, string>>();
  for (const d of DOMAINS) byDomain.set(d, readJson<Record<string, string>>(join(LOCALE_DIR, code, `${d}.json`), {}));
  let added = 0;
  const rejected: string[] = [];
  for (const f of files) {
    const work = readJson<{ entries?: Record<string, { translation?: string }> }>(f, {});
    for (const [k, w] of Object.entries(work.entries ?? {})) {
      const value = w.translation?.trim();
      const e = src[k];
      if (!value) continue;
      if (!e) {
        rejected.push(`“${short(k)}” — no longer in source.json`);
        continue;
      }
      const problems = validate(e, value);
      if (problems.length) {
        rejected.push(`“${short(k)}” — ${problems.join('; ')}`);
        continue;
      }
      byDomain.get(e.domain)![k] = value;
      added++;
    }
  }
  mkdirSync(join(LOCALE_DIR, code), { recursive: true });
  for (const [d, map] of byDomain) {
    const sorted = Object.fromEntries(Object.keys(map).sort().map((k) => [k, map[k]]));
    writeJson(join(LOCALE_DIR, code, `${d}.json`), sorted);
  }
  console.log(`Imported ${added} translations into ${rel(join(LOCALE_DIR, code))}`);
  for (const r of rejected) console.log(`  ✗ ${r}`);
  check(code);
}

// ---------------------------------------------------------------------------

const [cmd, a1, a2] = process.argv.slice(2);
switch (cmd) {
  case 'extract':
    extract();
    check();
    break;
  case 'check':
    if (!check(a1)) process.exitCode = 1;
    break;
  case 'stats':
    check(a1);
    break;
  case 'export':
    exportLocale(a1);
    break;
  case 'import':
    importLocale(a1, a2 ? join(ROOT, a2) : undefined);
    break;
  default:
    console.log('Usage: npm run i18n -- <extract | check [locale] | export <locale> | import <locale> [dir] | stats>');
}
