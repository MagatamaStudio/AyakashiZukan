// Validate every internal link and asset reference in the generated site.
// Handles both document-relative hrefs and the absolute "/AyakashiZukan/..." form used by 404.html.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SITE_BASE = '/AyakashiZukan/';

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

    let target;
    if (clean.startsWith(SITE_BASE)) {
      // site-absolute: resolve against the repo root
      target = path.join(ROOT, clean.slice(SITE_BASE.length));
    } else if (clean.startsWith('/')) {
      // unknown absolute path: flag it, we do not know the deployment root
      broken.push(path.relative(ROOT, file) + '  ->  ' + ref + '  (absolute path outside ' + SITE_BASE + ')');
      continue;
    } else {
      target = path.resolve(path.dirname(file), clean);
    }

    const key = file + ' -> ' + ref;
    if (seen.has(key)) continue;
    seen.add(key);
    checked++;

    let ok = fs.existsSync(target);
    if (!ok && fs.existsSync(target + '.html')) ok = true;
    if (!ok && fs.existsSync(path.join(target, 'index.html'))) ok = true;
    if (!ok) broken.push(path.relative(ROOT, file) + '  ->  ' + ref);
  }
}

console.log('html files:', files.length, 'refs checked:', checked, 'broken:', broken.length);
for (const b of broken.slice(0, 40)) console.log('  ' + b);
