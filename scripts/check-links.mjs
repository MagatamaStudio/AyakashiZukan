// Validate every internal link and asset reference in the generated site.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const files = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === '.research' || entry.name === 'node_modules') continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else if (entry.name.endsWith('.html')) files.push(p);
  }
}
walk(ROOT);

let checked = 0;
const broken = [];
const seen = new Set();

for (const file of files) {
  const html = fs.readFileSync(file, 'utf8');
  const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  for (const ref of refs) {
    if (/^(https?:|mailto:|data:|#|javascript:)/.test(ref)) continue;
    const clean = ref.split('#')[0].split('?')[0];
    if (!clean) continue;
    const target = path.resolve(path.dirname(file), clean);
    const key = file + ' -> ' + ref;
    if (seen.has(key)) continue;
    seen.add(key);
    checked++;
    if (!fs.existsSync(target)) {
      broken.push(path.relative(ROOT, file) + '  ->  ' + ref);
    }
  }
}

console.log('html files:', files.length, 'refs checked:', checked, 'broken:', broken.length);
for (const b of broken.slice(0, 40)) console.log('  ' + b);
