import assert from 'node:assert/strict';
import { createServer } from 'vite';
const saved = new Map();
globalThis.localStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
globalThis.navigator = { languages: ['zh-CN'], language: 'zh-CN' };
globalThis.document = { documentElement: { lang: '' } };
const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const loader = await server.ssrLoadModule('/src/i18n/loader.ts');
  const core = await server.ssrLoadModule('/src/i18n/index.ts');
  assert.equal(loader.initialLocale(), 'zh-CN', 'Completed locale should follow Chinese browser language');
  await loader.setLocale('zh-CN');
  assert.equal(document.documentElement.lang, 'zh-CN');
  assert.equal(core.t('Settings'), '设置');
  assert.equal(core.tc('real estate', 'Properties'), '房产');
  assert.equal(core.catalogSize(), 2835);
  assert.equal(JSON.parse(saved.get('velvet-empire.settings')).locale, 'zh-CN');
  await loader.setLocale('en');
  assert.equal(core.t('Settings'), 'Settings');
  assert.equal(loader.initialLocale(), 'en', 'Saved preference must take precedence');
  await loader.setLocale('zh-CN', false);
  assert.equal(core.t('Settings'), '设置');
  assert.equal(JSON.parse(saved.get('velvet-empire.settings')).locale, 'en', 'Temporary switch must not replace saved preference');
  saved.clear();
  navigator.languages = ['fr-FR'];
  assert.equal(loader.initialLocale(), 'en', 'Unsupported locale should fall back');
  console.log('PASS: Vite lazy-loads all 7 Chinese domains, detects zh-CN, sets lang, remembers preferences, switches both ways, and falls back to English.');
} finally {
  await server.close();
}
