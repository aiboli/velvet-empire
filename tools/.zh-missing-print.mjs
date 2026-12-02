import fs from 'node:fs';
const rows = JSON.parse(fs.readFileSync('tools/.zh-missing.json', 'utf8'));
const [start = '0', end = '9999'] = process.argv.slice(2);
rows.slice(Number(start), Number(end)).forEach((e, i) => console.log(`${i + Number(start)} ${JSON.stringify(e.key)}`));
