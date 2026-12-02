import fs from 'node:fs';
const source = JSON.parse(fs.readFileSync('src/i18n/source.json', 'utf8'));
const [domain, start = '0', end = '9999'] = process.argv.slice(2);
const rows = Object.entries(source).filter(([, e]) => e.domain === domain);
console.log(`${domain}: ${rows.length} entries`);
rows.slice(Number(start), Number(end)).forEach(([key, e], i) => console.log(`${i + Number(start)} ${JSON.stringify(key)}${e.context ? ` [context ${e.context}]` : ''}`));
