// Minimal tolerant HTML parser + DOM helpers (no dependencies).

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

const ATTR_RE = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function parseAttrs(raw) {
  const attrs = Object.create(null);
  ATTR_RE.lastIndex = 0;
  let m;
  while ((m = ATTR_RE.exec(raw))) {
    const name = m[1].toLowerCase();
    if (name === '/' || attrs[name] !== undefined) continue;
    attrs[name] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

export function parseHTML(html) {
  const root = { tag: '#root', attrs: Object.create(null), children: [], parent: null };
  let node = root;
  const re = /<!--[\s\S]*?-->|<!(?:[^>"']|"[^"]*"|'[^']*')*>|<\/([a-zA-Z][^\s>\/]*)\s*>|<([a-zA-Z][^\s>\/]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let last = 0;
  let m;

  const pushText = (text) => {
    if (!text) return;
    node.children.push({ tag: '#text', text, parent: node });
  };

  while ((m = re.exec(html))) {
    if (m.index > last) pushText(html.slice(last, m.index));
    last = re.lastIndex;

    if (m[1]) {
      // close tag
      const tag = m[1].toLowerCase();
      let cur = node;
      while (cur && cur.tag !== tag) cur = cur.parent;
      if (cur && cur.parent) node = cur.parent;
      continue;
    }
    if (m[2]) {
      const tag = m[2].toLowerCase();
      const raw = m[3] || '';
      const selfClose = /\/\s*$/.test(raw);
      const el = { tag, attrs: parseAttrs(raw), children: [], parent: node };
      node.children.push(el);
      if (!selfClose && !VOID.has(tag)) node = el;
      continue;
    }
    // comment / doctype / other: ignore
  }
  if (last < html.length) pushText(html.slice(last));
  return root;
}

export function attr(node, name) {
  return node && node.attrs ? node.attrs[name] : undefined;
}

export function classes(node) {
  const c = attr(node, 'class');
  return c ? c.split(/\s+/).filter(Boolean) : [];
}

export function hasClass(node, name) {
  return classes(node).includes(name);
}

export function* walk(node) {
  for (const child of node.children || []) {
    yield child;
    if (child.children && child.children.length) yield* walk(child);
  }
}

export function findAll(node, pred) {
  const out = [];
  for (const n of walk(node)) if (n.tag !== '#text' && pred(n)) out.push(n);
  return out;
}

export function find(node, pred) {
  for (const n of walk(node)) if (n.tag !== '#text' && pred(n)) return n;
  return null;
}

export function byId(node, id) {
  return find(node, (n) => attr(n, 'id') === id);
}

export function byTag(node, tag) {
  return findAll(node, (n) => n.tag === tag);
}

export function textOf(node, opts = {}) {
  const block = new Set(['p', 'div', 'section', 'article', 'li', 'dd', 'dt', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'br', 'tr', 'figcaption', 'blockquote', 'header', 'footer', 'nav', 'aside', 'main', 'ul', 'ol', 'dl', 'table', 'summary', 'details']);
  const parts = [];
  const visit = (n) => {
    if (n.tag === '#text') { parts.push(n.text); return; }
    if (n.tag === 'script' || n.tag === 'style') return;
    const isBlock = block.has(n.tag);
    if (isBlock) parts.push('\n');
    for (const c of n.children) visit(c);
    if (isBlock) parts.push('\n');
  };
  visit(node);
  let s = parts.join('');
  if (opts.inline) s = s.replace(/\s+/g, ' ');
  s = s.replace(/\r/g, '');
  s = s.replace(/[ \t\u00a0]+/g, ' ');
  s = s.replace(/ *\n */g, '\n');
  s = s.replace(/\n{2,}/g, '\n');
  return s.trim();
}

export function decodeEntities(s) {
  if (!s) return s;
  const map = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', middot: '·', times: '×', copy: '©', reg: '®' };
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, g) => {
    if (g[0] === '#') {
      const code = g[1].toLowerCase() === 'x' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return map[g] ?? m;
  });
}
