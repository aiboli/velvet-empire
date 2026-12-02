import fs from 'node:fs';
const root = 'src/i18n/locales/zh-CN';
const source = JSON.parse(fs.readFileSync('src/i18n/source.json', 'utf8'));
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const tables = fs.readdirSync(root).filter(n => n.endsWith('.json')).map(n => read(`${root}/${n}`));
for (const file of ['.zh-clients-a.json', '.zh-clients-b.json', '.zh-world.json', '.zh-extra-a.json', '.zh-extra-b.json', '.zh-extra-c.json']) {
  if (fs.existsSync(`tools/${file}`)) tables.push(read(`tools/${file}`));
}
const translated = Object.assign({}, ...tables);
const byDomain = {};
const missing = [];
for (const [key, entry] of Object.entries(source)) {
  const domain = byDomain[entry.domain] ??= {};
  if (translated[key]) domain[key] = translated[key];
  else missing.push({key, ...entry});
}
for (const [domain, table] of Object.entries(byDomain)) fs.writeFileSync(`${root}/${domain}.json`, JSON.stringify(table, null, 2) + '\n');
fs.writeFileSync('tools/.zh-missing.json', JSON.stringify(missing, null, 2) + '\n');
console.log(`Catalog keys ${Object.keys(source).length}; translated ${Object.keys(source).length - missing.length}; missing ${missing.length}.`);
