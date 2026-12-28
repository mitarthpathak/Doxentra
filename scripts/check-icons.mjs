// Every icon the app shows must be in the subset font, or its name appears as text.
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const available = new Set(readFileSync(new URL('public/fonts/icons.txt', root), 'utf8').split('\n').filter(Boolean));
const files = readdirSync(new URL('src/', root), { recursive: true }).filter(f => /\.tsx?$/.test(f));
const missing = [];
let count = 0;
for (const file of files) {
  const source = readFileSync(new URL(`src/${file.replaceAll('\\', '/')}`, root), 'utf8');
  const used = new Set();
  // <span className="material-symbols-outlined …">name</span> or {condition ? 'name' : 'other'}
  for (const [, body] of source.matchAll(/material-symbols-outlined[^>]*>([^<]*)</g)) {
    for (const [, name] of body.includes('{')
      ? body.matchAll(/[?:|]\s*'([a-z0-9_]+)'/g)
      : body.matchAll(/^\s*([a-z0-9_]+)\s*$/g))
      used.add(name);
  }
  // icon: 'name', icon="name", <Icon name="name"
  for (const [, name] of source.matchAll(/<Icon name="([a-z0-9_]+)"/g)) used.add(name);
  for (const [, name] of source.matchAll(/\bicon(?::|=)\s*["']([a-z0-9_]+)["']/g)) used.add(name);
  for (const name of used) {
    count++;
    if (!available.has(name)) missing.push(`${file}: ${name}`);
  }
}
if (missing.length) {
  console.error(`Icons missing from the font (run: python scripts/subset_icons.py)\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
console.log(`PASS ${count} icon uses, all in the subset font (${available.size} icons)`);
