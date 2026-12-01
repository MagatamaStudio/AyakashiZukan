// Strip source-site citation markers and brand residue from the scraped data.
import fs from 'node:fs';

const files = ['data/yokai.json', 'data/yokai-ja.json'];
const FIELDS_ZH = ['description', 'folklore', 'detail', 'region'];
const FIELDS_JA = ['description', 'folklore', 'detail', 'region'];

// [1] [1,2] [1-3] [1、2] ｜［1］
const CITE = /[\[［]\s*\d+(?:\s*[,、\-–~]\s*\d+)*\s*[\]］]/g;

// handler for the few sentences that talk about the source site itself
const BRAND = [
  [/YOKAI\.JP\s*(所收录的|所收的|收录的|に収録する|が収録する)/g, ''],
  [/YOKAI\.JP/g, ''],
  [/yokai\.jp/gi, '']
];

function tidy(s) {
  return s
    // a citation glued to punctuation leaves a space behind
    .replace(/\s+([。、，．！？；：」』）])/g, '$1')
    .replace(/([「『（])\s+/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

let totalCites = 0;
let totalBrand = 0;
const samples = [];

for (const file of files) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const isJa = file.includes('-ja');
  const records = isJa ? Object.values(data) : data;

  for (const rec of records) {
    const fields = isJa ? FIELDS_JA : FIELDS_ZH;
    for (const f of fields) {
      let v = rec[f];
      if (typeof v !== 'string') continue;

      const before = v;
      const cites = (v.match(CITE) || []).length;
      if (cites) { v = v.replace(CITE, ''); totalCites += cites; }

      for (const [re, rep] of BRAND) {
        if (re.test(v)) {
          if (samples.length < 6 && /YOKAI/i.test(v)) {
            const i = v.search(/YOKAI/i);
            samples.push((rec.slug || rec.name || '?') + ' | ' + f + ' :: ' + v.slice(Math.max(0, i - 45), i + 60).replace(/\s+/g, ' '));
          }
          v = v.replace(re, rep);
          totalBrand++;
        }
      }

      if (v !== before) rec[f] = tidy(v);
    }
  }

  fs.writeFileSync(file, JSON.stringify(data, null, 1));
  console.log(file, 'written');
}

console.log('\ncitation markers removed:', totalCites);
console.log('brand occurrences rewritten:', totalBrand);
console.log('\nsamples:');
for (const s of samples) console.log('  ' + s);
