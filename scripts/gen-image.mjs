// Call the local Unsloth image endpoint (OpenAI-compatible) and save PNGs.
// usage: node scripts/gen-image.mjs "<prompt>" <count> <outPrefix>
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.IMG_BASE || 'http://192.168.10.5:8888/v1';
const KEY = process.env.IMG_KEY || 'sk-unsloth-b58b5b27def4c2f122b30a21ee4497d5';
const MODEL = process.env.IMG_MODEL || 'unsloth/Qwen-Image-2.1-Turbo-GGUF';

const prompt = process.argv[2];
const count = Number(process.argv[3] || 1);
const prefix = process.argv[4] || 'cand';
const outDir = '.research/gen';
fs.mkdirSync(outDir, { recursive: true });

if (!prompt) {
  console.error('usage: node scripts/gen-image.mjs "<prompt>" <count> <prefix>');
  process.exit(1);
}

async function generate(i) {
  const started = Date.now();
  const res = await fetch(BASE + '/images/generations', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer ' + KEY
    },
    body: JSON.stringify({
      model: MODEL,
      prompt,
      size: '1024x1024',
      response_format: 'b64_json'
    }),
    signal: AbortSignal.timeout(600000)
  });

  const text = await res.text();
  if (!res.ok) {
    console.log(`#${i} HTTP ${res.status} ${(Date.now() - started) / 1000}s: ${text.slice(0, 300)}`);
    return null;
  }

  let json;
  try { json = JSON.parse(text); } catch { console.log('#', i, 'bad json', text.slice(0, 200)); return null; }

  const item = (json.data || [])[0] || {};
  const b64 = item.b64_json;
  if (!b64) {
    console.log(`#${i} no b64; keys=${Object.keys(item).join(',')} url=${item.url || ''}`);
    return null;
  }

  const file = path.join(outDir, `${prefix}-${i}.png`);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  const kb = (fs.statSync(file).size / 1024).toFixed(0);
  console.log(`#${i} ok ${kb} KB ${(Date.now() - started) / 1000}s -> ${file}`);
  return file;
}

const results = [];
for (let i = 1; i <= count; i++) {
  const f = await generate(i);
  if (f) results.push(f);
}
console.log('\ndone:', results.length, '/', count);
