// Download primary artwork for every yokai into .research/img/<slug>.<ext>
import fs from 'node:fs';
import path from 'node:path';

const OUT = '.research/img';
fs.mkdirSync(OUT, { recursive: true });

const data = JSON.parse(fs.readFileSync('data/yokai.json', 'utf8'));
const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36' };

const queue = data.filter((x) => x.image);
const results = { ok: 0, fail: [] };
const started = Date.now();

async function worker() {
  for (;;) {
    const rec = queue.shift();
    if (!rec) return;
    const base = path.join(OUT, rec.slug);
    if (fs.existsSync(base + '.png') || fs.existsSync(base + '.jpg') || fs.existsSync(base + '.webp')) {
      results.ok++;
      continue;
    }
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25000);
      let res = await fetch(rec.image, { headers: UA, signal: ctrl.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const type = res.headers.get('content-type') || 'image/png';
      const ext = type.includes('webp') ? '.webp' : type.includes('jpeg') ? '.jpg' : '.png';
      const buf = Buffer.from(await res.arrayBuffer());
      clearTimeout(timer);
      if (buf.length < 1000) throw new Error('too small');
      fs.writeFileSync(base + ext, buf);
      results.ok++;
    } catch (e) {
      results.fail.push(rec.slug + ' ' + e.message);
    }
    if (results.ok % 50 === 0) {
      console.log(`  ${results.ok}/${data.length} ${Math.round((Date.now() - started) / 1000)}s`);
    }
  }
}

await Promise.all(Array.from({ length: 8 }, worker));
console.log('downloaded', results.ok, 'failed', results.fail.length, 'in', Math.round((Date.now() - started) / 1000), 's');
if (results.fail.length) console.log(results.fail.slice(0, 10));
