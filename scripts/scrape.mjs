// Scrape yokai detail pages (Simplified Chinese edition, Japanese fallback) into data/yokai.json
import fs from 'node:fs';
import path from 'node:path';
import { parseHTML, byId, findAll, find, attr, hasClass, textOf, decodeEntities, byTag } from './html.mjs';

const BASE = 'https://yokai.jp';
const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' };
const OUT_DIR = '.research/raw/zh';
fs.mkdirSync(OUT_DIR, { recursive: true });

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

const clean = (s) => decodeEntities(s || '').replace(/\u00a0/g, ' ').replace(/\s+\n/g, '\n').trim();

function firstParagraph(node, min = 12) {
  if (!node) return '';
  for (const p of findAll(node, (n) => n.tag === 'p')) {
    const t = clean(textOf(p));
    if (t.length >= min) return t;
  }
  return '';
}

function allParagraphs(node) {
  if (!node) return [];
  return findAll(node, (n) => n.tag === 'p')
    .map((p) => clean(textOf(p)))
    .filter((t) => t.length > 24);
}

function relLinks(node, self) {
  if (!node) return [];
  const out = [];
  const seen = new Set();
  for (const a of findAll(node, (n) => n.tag === 'a')) {
    const href = attr(a, 'href') || '';
    const m = href.match(/^(?:\/[a-zA-Z-]+)?\/yokai\/([a-z0-9-]+)$/);
    if (!m) continue;
    const slug = m[1];
    if (slug === self || seen.has(slug)) continue;
    seen.add(slug);
    out.push(slug);
  }
  return out;
}

function parse(slug, html, lang) {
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

  const description = clean(article.description || entity.description || firstParagraph(descNode));
  const folklore = firstParagraph(folkNode, 30) || allParagraphs(folkNode)[0] || '';
  const detail = firstParagraph(detailNode, 60) || '';

  const traits = {};
  const rows = detailNode ? findAll(detailNode, (n) => hasClass(n, 'yk-traits__row')) : [];
  for (const row of rows) {
    const dt = find(row, (n) => n.tag === 'dt');
    const dd = find(row, (n) => n.tag === 'dd');
    if (!dt || !dd) continue;
    const key = clean(textOf(dt, { inline: true })).replace(/\s+/g, '');
    const raw = clean(textOf(dd, { inline: true }));
    if (!raw) continue;
    traits[key] = raw
      .split(/[、,]\s*/)
      .map((v) => v.trim())
      .filter(Boolean);
  }

  const props = {};
  for (const p of entity.additionalProperty || []) props[p.name] = p.value;

  const splitProp = (v) => (v ? String(v).split(/[、,]\s*/).map((s) => s.trim()).filter(Boolean) : []);
  const info = {
    type: traits['妖怪类型'] || (article.genre ? [clean(article.genre)] : []),
    category: traits['类别'] || (article.articleSection ? [clean(article.articleSection)] : []),
    rarity: traits['稀有度'] || [],
    personality: splitProp(props['性格']).length ? splitProp(props['性格']) : traits['性格'] || [],
    chemistry: traits['相性'] || [],
    ability: splitProp(props['能力']).length ? splitProp(props['能力']) : traits['能力·特技'] || traits['能力'] || [],
    weakness: splitProp(props['弱点']).length ? splitProp(props['弱点']) : traits['弱点'] || [],
    habitat: splitProp(props['栖息地']).length ? splitProp(props['栖息地']) : traits['栖息地'] || [],
  };

  const image = (article.image && (article.image.url || article.image.contentUrl)) || '';
  const region = (article.contentLocation && article.contentLocation.name) || '';

  return {
    slug,
    lang,
    name: clean(article.name || entity.name || ''),
    description,
    folklore,
    detail,
    category: clean(article.articleSection || ''),
    genre: clean(article.genre || ''),
    region: clean(region),
    traits,
    props,
    info,
    image,
    published: (article.datePublished || '').slice(0, 10),
    updated: (article.dateModified || '').slice(0, 10),
    similar: relLinks(byId(root, 'yk-sec-similar'), slug),
    opposite: relLinks(byId(root, 'yk-sec-opposite'), slug),
  };
}

async function one(slug) {
  const cache = path.join(OUT_DIR, slug + '.html');
  let html;
  let lang = 'zh';
  if (fs.existsSync(cache) && fs.statSync(cache).size > 5000) {
    html = fs.readFileSync(cache, 'utf8');
    lang = /data-lang="ja"|lang="ja-JP"/.test(html) && !/zh-CN/.test(html) ? 'ja' : 'zh';
  } else {
    let r = await get(`${BASE}/zh-CN/yokai/${slug}`);
    if (r.status === 404) { lang = 'ja'; r = await get(`${BASE}/yokai/${slug}`); }
    if (!r.html) throw new Error('empty ' + slug);
    html = r.html;
    fs.writeFileSync(cache, html);
  }
  return parse(slug, html, lang);
}

const list = JSON.parse(fs.readFileSync('.research/list.json', 'utf8'));
const seen = new Set();
const slugs = [];
for (const item of list) {
  const s = item.url.split('/').pop();
  if (!seen.has(s)) { seen.add(s); slugs.push(s); }
}
const jp = new Map(list.map((i) => [i.url.split('/').pop(), i]));

const only = process.argv[2] ? process.argv[2].split(',') : null;
const targets = only ? slugs.filter((s) => only.includes(s)) : slugs;

const results = [];
let done = 0;
const t0 = Date.now();

async function worker(queue) {
  for (;;) {
    const slug = queue.shift();
    if (!slug) return;
    try {
      const rec = await one(slug);
      const base = jp.get(slug) || {};
      rec.nameJa = base.name || rec.name;
      rec.kana = base.alternateName || '';
      const colorProp = (base.additionalProperty || []).find((p) => p.name === 'テーマカラー');
      rec.color = colorProp ? colorProp.value : '';
      const versionProp = (base.additionalProperty || []).find((p) => p.name === 'バージョン');
      rec.version = versionProp ? versionProp.value : '';
      results.push(rec);
      done++;
      if (done % 20 === 0) console.log(`  ${done}/${targets.length} ${Math.round((Date.now() - t0) / 1000)}s`);
    } catch (e) {
      console.error('FAIL', slug, e.message);
    }
  }
}

const queue = [...targets];
await Promise.all(Array.from({ length: 8 }, () => worker(queue)));

results.sort((a, b) => targets.indexOf(a.slug) - targets.indexOf(b.slug));

if (only) {
  console.log(JSON.stringify(results[0], null, 1).slice(0, 4000));
} else {
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/yokai.json', JSON.stringify(results, null, 1));
  console.log('WROTE', results.length, 'records in', Math.round((Date.now() - t0) / 1000), 's');
  const missing = targets.filter((s) => !results.find((r) => r.slug === s));
  if (missing.length) console.log('MISSING', missing.length, missing.slice(0, 20));
}
