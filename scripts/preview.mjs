// Tiny static preview server (dev only).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PORT = Number(process.env.PORT || 8123);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.xml': 'application/xml'
};

http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  let file = path.join(ROOT, p);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end('no'); return; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    const alt = path.join(ROOT, p, 'index.html');
    if (fs.existsSync(alt)) file = alt;
    else { res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }).end(fs.readFileSync('404.html')); return; }
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  let body = fs.createReadStream(file);
  if (String(req.url).includes('debug=title') && file.endsWith('.html')) {
    let html = fs.readFileSync(file, 'utf8');
    const probe = `<pre id="probe" style="white-space:pre-wrap"></pre><script>
window.addEventListener('load', function () {
  setTimeout(function () {
    function info(sel) {
      var el = document.querySelector(sel);
      if (!el) return sel + ': MISSING';
      var cs = getComputedStyle(el);
      var r = el.getBoundingClientRect();
      return sel + ': wm=' + cs.writingMode + ' disp=' + cs.display + ' w=' + Math.round(r.width) + ' h=' + Math.round(r.height) + ' cls=' + el.className;
    }
    document.getElementById('probe').textContent = [
      info('.leaf__name'),
      info('.leaf__kana'),
      info('.leaf__title-line'),
      info('.spread__name'),
      info('.spread__kana')
    ].join('\\n');
  }, 400);
});
</script>`;
    html = html.replace('</body>', probe + '</body>');
    res.end(html);
    return;
  }
  if (String(req.url).includes('debug=selftest') && file.endsWith('.html')) {
    let html = fs.readFileSync(file, 'utf8');
    const probe = `<pre id="probe" style="white-space:pre-wrap"></pre><script>
(function () {
  var out = [];
  function log(name, ok, extra) { out.push((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : '')); }
  function vis(el) { return !!(el && el.getClientRects().length); }
  function flush() { document.getElementById('probe').textContent = out.join('\\n'); }

  window.addEventListener('load', function () {
    setTimeout(function () {
      var root = document.documentElement;
      var initialHadLang = /[?&]lang=/.test(location.search);

      // 1. language switch
      var jaBtn = document.querySelector('[data-lang-btn="ja"]');
      var before = document.title;
      if (jaBtn) jaBtn.click();
      log('lang.attr', root.getAttribute('data-lang') === 'ja', root.getAttribute('data-lang'));
      log('lang.title', initialHadLang || document.title !== before, document.title);
      log('lang.htmlLang', root.getAttribute('lang') === 'ja', root.getAttribute('lang'));
      var zhNode = document.querySelector('[data-l="zh"]');
      var jaNode = document.querySelector('[data-l="ja"]');
      log('lang.hideZh', zhNode ? !vis(zhNode) : true);
      log('lang.showJa', jaNode ? vis(jaNode) : true);
      var opt = document.querySelector('[data-filter-cat-select] option[data-t-ja]');
      log('lang.optionText', !opt || opt.textContent === opt.getAttribute('data-t-ja'), opt ? opt.textContent : 'n/a');

      var dm = document.querySelector('meta[name="description"]');
      log('lang.metaDesc', !dm || !dm.getAttribute('data-desc-ja') || dm.getAttribute('content') === dm.getAttribute('data-desc-ja'));
      log('lang.canonic', !!document.querySelector('link[rel="canonical"]'), (document.querySelector('link[rel="canonical"]') || {}).href || 'none');

      // 2. search in JA
      var openBtn = document.querySelector('[data-search-open]');
      if (openBtn) {
        openBtn.click();
        var input = document.querySelector('.search-panel input');
        if (input) {
          input.value = 'か';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }

      setTimeout(function () {
        var rows = document.querySelectorAll('.search-row');
        log('search.rows', rows.length > 0, rows.length + ' rows');
        var first = rows[0];
        log('search.jaName', !!first && /[\\u3040-\\u30ff\\u4e00-\\u9fff]/.test(first.querySelector('.search-row__name').textContent));
        var esc = document.querySelector('[data-search-close]') || document.querySelector('.search-overlay');
        if (esc) esc.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        document.body.style.overflow = '';

        // 3. ledger exists?
        var ledger = document.querySelector('[data-ledger]');
        if (!ledger) { flush(); return; }
        var items = Array.prototype.slice.call(ledger.querySelectorAll('.item'));
        var visible = items.filter(vis);
        log('ledger.items', items.length > 0, items.length + ' items, ' + visible.length + ' visible');

        // 4. select filter
        var sel = document.querySelector('[data-filter-cat-select]');
        if (sel) {
          sel.value = 'oni';
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        setTimeout(function () {
          var visNow = Array.prototype.slice.call(ledger.querySelectorAll('.item')).filter(vis);
          var count = parseInt(document.querySelector('[data-result-count]').textContent, 10);
          log('filter.count', count === visNow.length, 'count=' + count + ' visible=' + visNow.length);
          log('filter.allOni', visNow.every(function (el) { return el.getAttribute('data-cat') === 'oni'; }));

          // 5. index view + spread
          var idxBtn = document.querySelector('[data-view-btn="index"]');
          if (idxBtn) idxBtn.click();
          var spread = document.querySelector('.item--spread');
          var spreadPages = document.querySelector('.spread-pages');
          log('view.class', ledger.classList.contains('ledger--index'), ledger.className);
          log('view.spreadHidden', !spreadPages || !vis(spreadPages));

          // 6. back to plates, reset, load more
          var plateBtn = document.querySelector('[data-view-btn="plates"]');
          if (plateBtn) plateBtn.click();
          var reset = document.querySelector('[data-reset]');
          if (reset) reset.click();
          setTimeout(function () {
            var all = Array.prototype.slice.call(ledger.querySelectorAll('.item'));
            var v1 = all.filter(vis).length;
            var more = document.querySelector('[data-load-more]');
            if (more && vis(more)) { more.click(); }
            var v2 = Array.prototype.slice.call(ledger.querySelectorAll('.item')).filter(vis).length;
            log('more.expand', v2 > v1, v1 + ' -> ' + v2);
            var spreadNow = document.querySelector('.item--spread');
            log('plates.spreadVisible', !spreadNow || vis(spreadNow), spreadNow ? 'yes' : 'no spread');

            // 7. sort round-trip: random then back to default
            var sortSel = document.querySelector('[data-filter-sort]');
            var firstNo = function () {
              var first = Array.prototype.slice.call(ledger.querySelectorAll('.item')).filter(vis)[0];
              return first ? first.querySelector('.item__no').textContent : 'none';
            };
            var noDefault = firstNo();
            if (sortSel) { sortSel.value = 'random'; sortSel.dispatchEvent(new Event('change', { bubbles: true })); }
            var noRandom = firstNo();
            if (sortSel) { sortSel.value = 'default'; sortSel.dispatchEvent(new Event('change', { bubbles: true })); }
            var noBack = firstNo();
            log('sort.randomChanged', noRandom !== noDefault, noDefault + ' -> ' + noRandom);
            log('sort.defaultRestores', noBack === noDefault, 'back=' + noBack + ' expect=' + noDefault);

            // 8. empty state
            var si = document.querySelector('[data-filter-search]');
            if (si) { si.value = 'zzzzzz'; si.dispatchEvent(new Event('input', { bubbles: true })); }
            setTimeout(function () {
              var emptyEl = document.querySelector('[data-empty]');
              var cnt = document.querySelector('[data-result-count]').textContent;
              log('empty.visible', !emptyEl || vis(emptyEl), 'count=' + cnt);
              var rl = document.querySelector('[data-reset]');
              log('reset.visible', !rl || vis(rl));
              if (rl) rl.click();
              setTimeout(function () {
                log('reset.restores', document.querySelector('[data-result-count]').textContent === '575',
                  document.querySelector('[data-result-count]').textContent);
                if (initialHadLang) log('url.langKept', location.search.indexOf('lang=') !== -1, location.search || '(empty)');
                else log('url.langKept', true, 'skipped (no lang in entry URL)');
                flush();
              }, 150);
            }, 260);
          }, 120);
        }, 120);
      }, 260);
    }, 350);
  });
})();
</script>`;
    html = html.replace('</body>', probe + '</body>');
    res.end(html);
    return;
  }
  if (String(req.url).includes('debug=search') && file.endsWith('.html')) {
    let html = fs.readFileSync(file, 'utf8');
    const probe = `<script>
window.addEventListener('load', function () {
  setTimeout(function () {
    var b = document.querySelector('[data-search-open]');
    if (b) b.click();
    setTimeout(function () {
      var i = document.querySelector('.search-panel input');
      if (i) { i.value = '鬼'; i.dispatchEvent(new Event('input', { bubbles: true })); }
    }, 400);
  }, 300);
});
</script>`;
    html = html.replace('</body>', probe + '</body>');
    res.end(html);
    return;
  }
  if (String(req.url).includes('debug=cover') && file.endsWith('.html')) {
    let html = fs.readFileSync(file, 'utf8');
    const script = `<pre id="probe"></pre><script>
window.addEventListener('load', function () {
  setTimeout(function () {
    function box(sel) {
      var el = document.querySelector(sel);
      if (!el) return sel + ': MISSING';
      var r = el.getBoundingClientRect();
      var cs = getComputedStyle(el);
      return sel + ' x=' + Math.round(r.x) + ' w=' + Math.round(r.width) + ' flex=' + cs.flex + ' maxw=' + cs.maxWidth + ' disp=' + cs.display;
    }
    document.getElementById('probe').textContent = [
      'VW=' + window.innerWidth,
      box('.sheet'),
      box('.cover__lead'),
      box('.cover__lead p'),
      box('.cover__lead > .link-rule')
    ].join('\\n');
    document.body.innerHTML = document.getElementById('probe').outerHTML;
  }, 500);
});
</script>`;
    html = html.replace('</body>', script + '</body>');
    res.end(html);
    return;
  }
  if (String(req.url).includes('debug=layout') && file.endsWith('.html')) {
    let html = fs.readFileSync(file, 'utf8');
    const probe = `<script>
window.addEventListener('load', function () {
  setTimeout(function () {
    function r(sel) {
      var e = document.querySelector(sel);
      if (!e) return sel + ': MISSING';
      var b = e.getBoundingClientRect();
      var cs = getComputedStyle(e);
      return sel + ': x=' + Math.round(b.x) + ' y=' + Math.round(b.y) + ' w=' + Math.round(b.width) + ' h=' + Math.round(b.height) + ' display=' + cs.display + ' vis=' + cs.visibility;
    }
    var out = [r('.brand'), r('.header-tools'), r('.menu-toggle'), r('.nav'), r('.icon-btn:last-child')].join('\\n');
    document.body.innerHTML = '<pre id="probe">' + out + '\\nVW=' + window.innerWidth + ' SW=' + document.documentElement.scrollWidth + '</pre>';
  }, 600);
});
</script>`;
    html = html.replace('</body>', probe + '</body>');
    res.end(html);
    return;
  }
  body.pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log('preview http://127.0.0.1:' + PORT));
