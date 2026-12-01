// Measure how much of the body text would actually need furigana.
import fs from 'node:fs';

const zh = JSON.parse(fs.readFileSync('data/yokai.json', 'utf8'));
const ja = JSON.parse(fs.readFileSync('data/yokai-ja.json', 'utf8'));

// rare kanji: off the joyo-ish common set, approximated by low frequency in this corpus
const corpus = Object.values(ja).map((r) => [r.description, r.folklore, r.detail].join('')).join('');
const freq = new Map();
for (const ch of corpus) if (/[\u4e00-\u9fff]/.test(ch)) freq.set(ch, (freq.get(ch) || 0) + 1);

// 1. titles in 『』 — book names, almost always need furigana
const titles = new Map();
for (const r of Object.values(ja)) {
  for (const m of (r.description + r.folklore + r.detail).matchAll(/『([^』]{2,20})』/g)) {
    titles.set(m[1], (titles.get(m[1]) || 0) + 1);
  }
}

// 2. rare characters: appear 1–3 times in the whole corpus
const rareChars = [...freq.entries()].filter(([, n]) => n <= 3).map(([c, n]) => c + ':' + n);

// 3. total body length in Japanese
const jaLen = Object.values(ja).reduce((a, r) => a + (r.description || '').length + (r.folklore || '').length + (r.detail || '').length, 0);

console.log('ja body chars total :', jaLen);
console.log('distinct kanji      :', freq.size);
console.log('rare kanji (<=3x)   :', rareChars.length);
console.log('distinct 『titles』  :', titles.size);
console.log('\ntop titles:');
for (const [t, n] of [...titles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18)) console.log('  ', n + 'x', t);
console.log('\nrare kanji sample  :', rareChars.slice(0, 40).join(' '));
