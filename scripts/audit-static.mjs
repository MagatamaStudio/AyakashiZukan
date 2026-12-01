// Static audit: duplicate ids, missing alt, empty strings, leaked undefined, i18n pairing, data fallbacks
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.git', '.research', 'node_modules'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) files.push(p);
  }
})(ROOT);

const issues = {
  dupIds: [],
  noAlt: [],
  undefLeak: [],
  emptyHref: [],
  langMismatch: [],
  emptyText: [],
  brokenImgAttr: []
};

const zhMin = (s) => (s || '').replace(/<[^>]*>/g, '').trim();

for (const f of files) {
  const rel = path.relative(ROOT, f);
  const html = fs.readFileSync(f, 'utf8');

  // duplicate ids
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const seen = new Set(), dup = new Set();
  for (const id of ids) { if (seen.has(id)) dup.add(id); seen.add(id); }
  if (dup.size) issues.dupIds.push(rel + ' -> ' + [...dup].join(','));

  // img without alt
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/\salt=/.test(m[0])) issues.noAlt.push(rel + ' -> ' + m[0].slice(0, 80));
    if (!/\ssrc="[^"]+"/.test(m[0])) issues.brokenImgAttr.push(rel + ' -> ' + m[0].slice(0, 80));
  }

  // leaked undefined / NaN / null in visible text
  const bodyOnly = html.replace(/<script[\s\S]*?<\/script>/g, '');
  for (const bad of ['undefined', 'NaN', '[object Object]']) {
    if (bodyOnly.includes(bad)) {
      const i = bodyOnly.indexOf(bad);
      issues.undefLeak.push(rel + ' -> ' + bodyOnly.slice(Math.max(0, i - 40), i + 20).replace(/\s+/g, ' '));
    }
  }

  // empty href
  for (const m of html.matchAll(/href=""/g)) issues.emptyHref.push(rel);
}

// data fallbacks
const zh = JSON.parse(fs.readFileSync('data/yokai.json', 'utf8'));
const ja = JSON.parse(fs.readFileSync('data/yokai-ja.json', 'utf8'));
const noJa = zh.filter((r) => !ja[r.slug]).map((r) => r.slug);
const jaEmpty = Object.entries(ja).filter(([, v]) => !v.description || !v.folklore || !v.detail).map(([k]) => k);
const jaShortDetail = Object.entries(ja).filter(([, v]) => (v.detail || '').length < 40).map(([k]) => k);
const jaShortFolk = Object.entries(ja).filter(([, v]) => (v.folklore || '').length < 24).map(([k]) => k);
const noImgFull = zh.filter((r) => !fs.existsSync(path.join('assets/img/yokai', r.slug + '.webp'))).map((r) => r.slug);
const noImgSm = zh.filter((r) => !fs.existsSync(path.join('assets/img/yokai', r.slug + '-sm.webp'))).map((r) => r.slug);
const danglingRel = [];
const slugs = new Set(zh.map((r) => r.slug));
for (const r of zh) {
  for (const s of [...(r.similar || []), ...(r.opposite || [])]) if (!slugs.has(s)) danglingRel.push(r.slug + '->' + s);
}
const sameName = zh.filter((r) => r.name === r.nameJa).length;

console.log('=== files ===', files.length);
console.log('dupIds       ', issues.dupIds.length, issues.dupIds.slice(0, 5));
console.log('img no alt   ', issues.noAlt.length, issues.noAlt.slice(0, 5));
console.log('undefined    ', issues.undefLeak.length, issues.undefLeak.slice(0, 5));
console.log('empty href   ', issues.emptyHref.length);
console.log('img no src   ', issues.brokenImgAttr.length, issues.brokenImgAttr.slice(0, 3));
console.log('');
console.log('=== data ===');
console.log('no ja record ', noJa.length, noJa);
console.log('ja empty     ', jaEmpty.length, jaEmpty.slice(0, 8));
console.log('ja detail<40 ', jaShortDetail.length, jaShortDetail.slice(0, 8));
console.log('ja folk<24   ', jaShortFolk.length, jaShortFolk.slice(0, 8));
console.log('no full img  ', noImgFull.length, noImgFull);
console.log('no small img ', noImgSm.length, noImgSm);
console.log('dangling rel ', danglingRel.length, danglingRel.slice(0, 8));
console.log('name==nameJa ', sameName + '/' + zh.length);
