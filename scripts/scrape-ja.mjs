// Scrape Japanese edition of every yokai detail page -> data/yokai-ja.json
import fs from 'node:fs';
import path from 'node:path';
import { parseHTML, byId, findAll, find, attr, hasClass, textOf, decodeEntities } from './html.mjs';

const BASE = 'https://yokai.jp';
const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' };
const OUT = '.research/ja';
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 4) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30000);
      const res = await fetch(url, { headers: UA, signal: ctrl.signal });
      clearTimeout(timer);
      if (res.status === 404) return { status: 404, html: '' };
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return { status: res.status, html: await res.text() };
    } catch (e) {
      lastErr = e;
      await sleep(700 * (i + 1));
    }
  }
  throw lastErr;
}

const clean = (s) => decodeEntities(s || '').replace(/\u00a0/g, ' ').replace(/\s+\n/g, '\n').trim();

function jsonGraph(root) {
  const scripts = findAll(root, (n) => n.tag === 'script' && attr(n, 'type') === 'application/ld+json');
  for (const s of scripts) {
    const raw = s.children.map((c) => c.text || '').join('');
    let j;
    try { j = JSON.parse(decodeEntities(raw)); } catch { continue; }
    const graph = j['@graph'] || [j];
    if (graph.length) return graph;
  }
  return null;
}

function firstParagraph(node, min = 12) {
  if (!node) return '';
  for (const p of findAll(node, (n) => n.tag === 'p')) {
    const t = clean(textOf(p));
    if (t.length >= min) return t;
  }
  return '';
}

function parse(html) {
  const root = parseHTML(html);
  const graph = jsonGraph(root) || [];
  const article = graph.find((x) => {
    const t = x['@type'];
    return Array.isArray(t) ? t.includes('Article') : t === 'Article';
  }) || {};
  const entity = article.mainEntity || {};

  const descNode = byId(root, 'yk-sec-description');
  const folkNode = byId(root, 'yk-sec-folklore');
  const detailNode = byId(root, 'yk-sec-detail');

  const traits = {};
  const rows = detailNode ? findAll(detailNode, (n) => hasClass(n, 'yk-traits__row')) : [];
  for (const row of rows) {
    const dt = find(row, (n) => n.tag === 'dt');
    const dd = find(row, (n) => n.tag === 'dd');
    if (!dt || !dd) continue;
    const key = clean(textOf(dt, { inline: true })).replace(/\s+/g, '');
    const raw = clean(textOf(dd, { inline: true }));
    if (!raw) continue;
    traits[key] = raw.split(/[、,]\s*/).map((v) => v.trim()).filter(Boolean);
  }

  const props = {};
  for (const p of entity.additionalProperty || []) props[p.name] = p.value;

  return {
    name: clean(article.name || entity.name || ''),
    kana: '',
    category: clean(article.articleSection || ''),
    genre: clean(article.genre || ''),
    region: clean((article.contentLocation && article.contentLocation.name) || ''),
    description: clean(article.description || entity.description || firstParagraph(descNode)),
    folklore: firstParagraph(folkNode, 24),
    detail: firstParagraph(detailNode, 40),
    traits,
    props
  };
}

const zh = JSON.parse(fs.readFileSync('data/yokai.json', 'utf8'));
const slugs = zh.map((r) => r.slug);

const out = {};
const missing = [];
let done = 0;
const started = Date.now();

async function worker(queue) {
  for (;;) {
    const slug = queue.shift();
    if (!slug) return;
    const cache = path.join(OUT, slug + '.html');
    try {
      let html;
      if (fs.existsSync(cache) && fs.statSync(cache).size > 5000) {
        html = fs.readFileSync(cache, 'utf8');
      } else {
        const r = await get(`${BASE}/yokai/${slug}`);
        if (!r.html) { missing.push(slug); continue; }
        html = r.html;
        fs.writeFileSync(cache, html);
      }
      out[slug] = parse(html);
      done++;
      if (done % 25 === 0) console.log(`  ${done}/${slugs.length} ${Math.round((Date.now() - started) / 1000)}s`);
    } catch (e) {
      missing.push(slug + ' ' + e.message);
    }
  }
}

const queue = [...slugs];
await Promise.all(Array.from({ length: 8 }, () => worker(queue)));

// kana comes from the Japanese list-data already stored on the Chinese records
for (const r of zh) {
  if (out[r.slug]) out[r.slug].kana = r.kana || '';
}

fs.writeFileSync('data/yokai-ja.json', JSON.stringify(out, null, 1));
console.log('wrote', Object.keys(out).length, 'records in', Math.round((Date.now() - started) / 1000), 's');
if (missing.length) console.log('missing', missing.length, missing.slice(0, 10));
