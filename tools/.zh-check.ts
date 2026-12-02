import assert from 'node:assert/strict';
import fs from 'node:fs';
import { argNames, format, parse, type Part } from '../src/i18n/format';
import { msg, t, tc, tx, useCatalog } from '../src/i18n';

const source = JSON.parse(fs.readFileSync('src/i18n/source.json', 'utf8'));
const glossary = JSON.parse(fs.readFileSync('src/i18n/glossary.json', 'utf8'));
const table: Record<string, string> = {};
const problems: string[] = [];
for (const file of fs.readdirSync('src/i18n/locales/zh-CN').filter(f => f.endsWith('.json'))) {
  const part = JSON.parse(fs.readFileSync(`src/i18n/locales/zh-CN/${file}`, 'utf8'));
  for (const [key, value] of Object.entries(part)) {
    assert(!(key in table), `Duplicate key across files: ${key}`);
    assert(source[key], `Stale translation: ${key}`);
    assert.equal(source[key].domain, file.slice(0, -5), `Wrong domain: ${key}`);
    table[key] = value as string;
  }
}
assert.deepEqual(Object.keys(table).sort(), Object.keys(source).sort(), 'Full source coverage');
const argsOf = (ps: Part[], out = new Map<string, any>()) => {
  for (const p of ps) if (typeof p !== 'string' && p.name !== '#') {
    out.set(p.name, p);
    if (p.options) for (const children of Object.values(p.options)) argsOf(children, out);
  }
  return out;
};
const tokens = (value: string, re: RegExp) => (value.match(re) ?? []).sort().join('|');
let renders = 0;
for (const [key, entry] of Object.entries(source) as [string, any][]) {
  const value = table[key];
  const fail = (why: string) => problems.push(`${why}: ${key.slice(0, 110)}`);
  assert.equal(value.trim(), value, `Outer whitespace: ${key}`);
  assert(value && !value.includes('\uFFFD'), `Empty or broken Unicode: ${key}`);
  assert.deepEqual(argNames(value), entry.args, `Placeholder names: ${key}`);
  const original = argsOf(parse(entry.source));
  const translated = argsOf(parse(value));
  for (const [name, arg] of original) {
    const tr = translated.get(name);
    if (tr.kind !== arg.kind) fail(`Argument kind ${name}`);
    if (arg.kind === 'select') assert.deepEqual(Object.keys(tr.options).sort(), Object.keys(arg.options).sort(), `Select branches: ${key}`);
    if (arg.kind === 'plural') for (const k of Object.keys(arg.options).filter(k => k.startsWith('='))) {
      assert(k in tr.options, `Exact plural branch ${k}: ${key}`);
    }
  }
  for (const brand of glossary.doNotTranslate) if (entry.source.includes(brand) && !value.includes(brand)) fail(`Brand ${brand}`);
  if (tokens(value, /\p{Extended_Pictographic}\uFE0F?/gu) !== tokens(entry.source, /\p{Extended_Pictographic}\uFE0F?/gu)) fail('Emoji');
  if (tokens(value, /&(?:\w+|#\d+|#x[\da-fA-F]+);/g) !== tokens(entry.source, /&(?:\w+|#\d+|#x[\da-fA-F]+);/g)) fail('Entities');
  if (tokens(value, /\$\d+(?:,\d{3})*(?:\.\d+)?/g) !== tokens(entry.source, /\$\d+(?:,\d{3})*(?:\.\d+)?/g)) fail('Literal dollar amounts');
  if ((value.match(/\n/g) ?? []).length !== (entry.source.match(/\n/g) ?? []).length) fail('Newlines');
  const cases: Record<string, string | number>[] = [];
  for (const n of [0, 1, 2, 8, 1234]) {
    const params: Record<string, string | number> = {};
    for (const [name, arg] of original) params[name] = arg.kind === 'plural' || arg.kind === 'number' ? n : arg.kind === 'select' ? 'other' : `参数${name}`;
    cases.push(params);
    for (const [name, arg] of original) if (arg.kind === 'select') for (const choice of Object.keys(arg.options)) cases.push({ ...params, [name]: choice });
  }
  for (const params of cases) {
    const en = format(entry.source, params, 'en-US', String);
    const zh = format(value, params, 'zh-CN', String);
    if (/[{}]|\b(?:undefined|NaN)\b/.test(zh)) fail('Unresolved output');
    if (tokens(en, /<\/?[a-z][^>]*>/gi) !== tokens(zh, /<\/?[a-z][^>]*>/gi)) fail('Rendered markup');
    renders++;
  }
}
useCatalog('zh-CN', table);
assert.equal(t('Settings'), '设置');
assert.equal(tc('real estate', 'Properties'), '房产');
assert.equal(t('Properties'), '属性');
assert.equal(tc('bank transfer', 'Delivery'), '到账方式');
assert.equal(tx(msg('{n} hours', { n: 8 })), '8小时');
const nested = tx(msg('Hi, is {time} available for {dur}?', { time: '21:00', dur: msg('two hours') }));
assert(nested.includes('21:00') && nested.includes('两小时') && !nested.includes('{'), 'Nested duration message');
console.log(`Catalogs: ${Object.keys(table).length}; rendered cases: ${renders}; issues: ${problems.length}`);
for (const p of problems) console.log(p);
if (problems.length) process.exitCode = 1;
