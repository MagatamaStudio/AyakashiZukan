// Collect candidate terms that genuinely need furigana: book titles and rare proper nouns.
import fs from 'node:fs';

const ja = JSON.parse(fs.readFileSync('data/yokai-ja.json', 'utf8'));
const values = Object.values(ja);
const body = (r) => [r.description, r.folklore, r.detail, r.region].join('');

// ---- 1. book titles in 『』 or 《》 -------------------------------------
const titles = new Map();
for (const r of values) {
  for (const m of body(r).matchAll(/[『《]([^』》]{2,24})[』》]/g)) {
    const t = m[1].trim();
    if (!/[\u4e00-\u9fff]/.test(t)) continue;
    titles.set(t, (titles.get(t) || 0) + 1);
  }
}

// ---- 2. proper nouns: 2-6 kanji runs that look like names/places -------
// candidates: kanji runs adjacent to 山/寺/神社/国/城/川/岳, or in 「」 with 4+ kanji
const proper = new Map();
const bump = (w) => {
  if (w.length < 2 || w.length > 8) return;
  if (!/^[\u4e00-\u9fff]+$/.test(w)) return;
  proper.set(w, (proper.get(w) || 0) + 1);
};

for (const r of values) {
  const text = body(r);
  // 「...」 quoted names
  for (const m of text.matchAll(/「([\u4e00-\u9fff]{2,8})」/g)) bump(m[1]);
  // place-like: <kanji>山 / <kanji>寺 / <kanji>神社 / <kanji>国
  for (const m of text.matchAll(/([\u4e00-\u9fff]{2,6})(山|寺|神社|大社|国|城|川|岳|峠|池|森|原)/g)) bump(m[1] + m[2]);
}

// ---- 3. rank: keep titles, plus proper nouns seen at least twice ------
const out = {
  titles: [...titles.entries()].sort((a, b) => b[1] - a[1]).map(([t, n]) => ({ t, n })),
  proper: [...proper.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([t, n]) => ({ t, n }))
};

fs.writeFileSync('.research/furigana-candidates.json', JSON.stringify(out, null, 1));

console.log('titles  :', out.titles.length);
console.log('proper  :', out.proper.length, '(seen >= 2x)');
console.log('\n--- titles (top 40) ---');
for (const { t, n } of out.titles.slice(0, 40)) console.log('  ' + String(n).padStart(4) + '  ' + t);
console.log('\n--- proper nouns (top 40) ---');
for (const { t, n } of out.proper.slice(0, 40)) console.log('  ' + String(n).padStart(4) + '  ' + t);
