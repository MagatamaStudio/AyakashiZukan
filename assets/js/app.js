/* AyakashiZukan — 和装本 interactions */
(function () {
  'use strict';

  var BASE = window.__BASE__ || '';
  var doc = document;
  var root = doc.documentElement;

  /* --------------------------------------------------------------- lang */
  var LANG_KEY = 'ayakashi-lang';
  var LANG_ATTR = { zh: 'zh-CN', ja: 'ja' };

  function setUrlParam(key, value) {
    try {
      var u = new URLSearchParams(location.search);
      if (!u.has(key)) return;
      u.set(key, value);
      var qs = u.toString();
      history.replaceState(null, '', qs ? '?' + qs : location.pathname);
    } catch (e) { /* ignore */ }
  }

  function applyLang(lang, persist) {
    if (lang !== 'ja') lang = 'zh';
    root.setAttribute('data-lang', lang);
    root.setAttribute('lang', LANG_ATTR[lang]);

    var tz = root.getAttribute('data-title-zh');
    var tj = root.getAttribute('data-title-ja');
    if (tz && tj) document.title = lang === 'ja' ? tj : tz;

    var descMeta = doc.querySelector('meta[name="description"]');
    if (descMeta) {
      if (lang === 'ja') {
        if (!descMeta.getAttribute('data-desc-zh')) descMeta.setAttribute('data-desc-zh', descMeta.getAttribute('content') || '');
        var jaDesc = descMeta.getAttribute('data-desc-ja');
        if (jaDesc) descMeta.setAttribute('content', jaDesc);
      } else {
        var zhDesc = descMeta.getAttribute('data-desc-zh');
        if (zhDesc) descMeta.setAttribute('content', zhDesc);
      }
    }

    Array.prototype.forEach.call(doc.querySelectorAll('[data-og-zh]'), function (el) {
      var v = lang === 'ja' ? el.getAttribute('data-og-ja') : el.getAttribute('data-og-zh');
      if (v) el.setAttribute('content', v);
    });

    Array.prototype.forEach.call(doc.querySelectorAll('[data-lang-btn]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-lang-btn') === lang ? 'true' : 'false');
    });

    Array.prototype.forEach.call(doc.querySelectorAll('[data-ph-zh]'), function (el) {
      var v = lang === 'ja' ? el.getAttribute('data-ph-ja') : el.getAttribute('data-ph-zh');
      if (v) el.setAttribute('placeholder', v);
    });

    Array.prototype.forEach.call(doc.querySelectorAll('option[data-t-zh]'), function (opt) {
      var v = lang === 'ja' ? opt.getAttribute('data-t-ja') : opt.getAttribute('data-t-zh');
      if (v) opt.textContent = v;
    });

    if (persist) {
      try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* ignore */ }
      setUrlParam('lang', lang);
    }
    doc.dispatchEvent(new CustomEvent('langchange', { detail: { lang: lang } }));
  }

  var savedLang = null;
  try { savedLang = localStorage.getItem(LANG_KEY); } catch (e) { /* ignore */ }
  var urlLang = null;
  try { urlLang = new URLSearchParams(location.search).get('lang'); } catch (e) { /* ignore */ }
  applyLang(urlLang || savedLang || 'zh', false);

  doc.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-lang-btn]');
    if (!btn) return;
    applyLang(btn.getAttribute('data-lang-btn'), true);
  });

  /* ---------------------------------------------------------------- theme */
  var THEME_KEY = 'ayakashi-theme';

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    var btn = doc.querySelector('[data-theme-toggle]');
    if (btn) {
      var light = theme === 'light';
      btn.setAttribute('aria-label', light ? '切替为夜色' : '切替为纸色');
      btn.innerHTML = light
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M20.5 14.3A8.7 8.7 0 0 1 9.7 3.5a8.7 8.7 0 1 0 10.8 10.8Z" stroke-linejoin="round"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="12" cy="12" r="4"/><path d="M12 2.8v1.9M12 19.3v1.9M2.8 12h1.9M19.3 12h1.9M5.4 5.4l1.3 1.3M17.3 17.3l1.3 1.3M18.6 5.4l-1.3 1.3M6.7 17.3l-1.3 1.3" stroke-linecap="round"/></svg>';
    }
    var meta = doc.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f2ecdf' : '#131210');
  }

  var saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) { /* ignore */ }
  var urlTheme = null;
  try { urlTheme = new URLSearchParams(location.search).get('theme'); } catch (e) { /* ignore */ }
  applyTheme(urlTheme === 'light' || urlTheme === 'dark' ? urlTheme : (saved === 'dark' ? 'dark' : 'light'));

  doc.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-theme-toggle]');
    if (!btn) return;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* ignore */ }
    setUrlParam('theme', next);
  });

  /* --------------------------------------------------------------- drawer */
  var drawer = doc.querySelector('.drawer');
  function toggleDrawer(open) {
    if (!drawer) return;
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    doc.body.style.overflow = open ? 'hidden' : '';
  }
  doc.addEventListener('click', function (ev) {
    if (ev.target.closest('[data-drawer-open]')) { toggleDrawer(true); return; }
    if (ev.target.closest('[data-drawer-close]') || ev.target === drawer) toggleDrawer(false);
  });

  /* --------------------------------------------------------- search index */
  var searchIndex = null;
  var searchPromise = null;

  function loadIndex() {
    if (searchPromise) return searchPromise;

    // 1. already embedded (data/search.js)
    if (window.__SEARCH__ && window.__SEARCH__.length) {
      searchIndex = window.__SEARCH__;
      searchPromise = Promise.resolve(searchIndex);
      return searchPromise;
    }

    // 2. fetch() for http(s); 3. <script> fallback so file:// also works
    searchPromise = fetch(BASE + 'data/search.json', { cache: 'force-cache' })
      .then(function (r) { if (!r.ok) throw new Error('index'); return r.json(); })
      .then(function (d) { searchIndex = d; return d; })
      .catch(function () {
        return new Promise(function (resolve) {
          var s = document.createElement('script');
          s.src = BASE + 'data/search.js';
          s.onload = function () {
            var d = window.__SEARCH__ || [];
            searchIndex = d;
            resolve(d);
          };
          s.onerror = function () { searchPromise = null; resolve([]); };
          document.head.appendChild(s);
        });
      });
    return searchPromise;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderHits(hits, box) {
    var lang = root.getAttribute('data-lang') === 'ja' ? 'ja' : 'zh';
    if (!hits.length) {
      box.innerHTML = '<div class="search-empty">' + (lang === 'ja' ? '見あたらず　—　語を変えてみよ' : '未找到　—　换个词试试') + '</div>';
      return;
    }
    box.innerHTML = hits.map(function (h, i) {
      var thumb = BASE + 'assets/img/yokai/' + h.slug + '-sm.webp';
      var name = lang === 'ja' ? (h.nameJa || h.name) : h.name;
      var sub = lang === 'ja' ? (h.name || '') : (h.nameJa || '');
      var cat = lang === 'ja' ? (h.categoryJa || h.category || '') : (h.category || '');
      return '<a class="search-row' + (i === 0 ? ' is-active' : '') + '" href="' + BASE + 'yokai/' + h.slug + '/">' +
        '<img src="' + thumb + '" alt="" loading="lazy" width="26" height="26">' +
        '<span class="search-row__name">' + escapeHtml(name) + '</span>' +
        '<span class="search-row__kana">' + escapeHtml(sub) + '</span>' +
        '<span class="search-row__leader"></span>' +
        '<span class="search-row__cat">' + escapeHtml(cat) + '</span>' +
        '</a>';
    }).join('');
  }

  doc.addEventListener('langchange', function () {
    if (overlay && overlay.classList.contains('is-open') && overlayList) {
      var q = overlayInput ? overlayInput.value.trim() : '';
      loadIndex().then(function (all) {
        if (!q) { renderHits(all.slice(0, 8), overlayList); return; }
        var terms = q.toLowerCase().split(/\s+/);
        renderHits(all.filter(function (h) {
          var hay = (h.name + ' ' + (h.nameJa || '') + ' ' + (h.kana || '') + ' ' + (h.romaji || '') + ' ' + (h.romajiAlt || '') + ' ' + (h.category || '') + ' ' + (h.categoryJa || '')).toLowerCase();
          return terms.every(function (t) { return hay.indexOf(t) !== -1; });
        }).slice(0, 30), overlayList);
      });
    }
  });

  var overlay = doc.querySelector('.search-overlay');
  var overlayInput = overlay ? overlay.querySelector('input') : null;
  var overlayList = overlay ? overlay.querySelector('.search-list') : null;

  function openSearch() {
    if (!overlay) return;
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    doc.body.style.overflow = 'hidden';
    window.setTimeout(function () { if (overlayInput) overlayInput.focus(); }, 50);
    loadIndex().then(function () {
      if (overlayInput && !overlayInput.value) renderHits(searchIndex.slice(0, 8), overlayList);
    });
  }

  function closeSearch() {
    if (!overlay) return;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    doc.body.style.overflow = '';
  }

  doc.addEventListener('click', function (ev) {
    if (ev.target.closest('[data-search-open]')) { ev.preventDefault(); openSearch(); return; }
    if (ev.target.closest('[data-search-close]') || ev.target === overlay) closeSearch();
  });

  doc.addEventListener('keydown', function (ev) {
    if ((ev.key === 'k' || ev.key === 'K') && (ev.metaKey || ev.ctrlKey)) {
      ev.preventDefault(); openSearch(); return;
    }
    if (ev.key === 'Escape') {
      if (overlay && overlay.classList.contains('is-open')) closeSearch();
      if (drawer && drawer.classList.contains('is-open')) toggleDrawer(false);
    }
    if (!overlay || !overlay.classList.contains('is-open') || !overlayList) return;
    var rows = Array.prototype.slice.call(overlayList.querySelectorAll('.search-row'));
    if (!rows.length) return;
    var idx = rows.indexOf(overlayList.querySelector('.search-row.is-active'));
    if (ev.key === 'ArrowDown') { ev.preventDefault(); idx = (idx + 1) % rows.length; }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); idx = (idx - 1 + rows.length) % rows.length; }
    else if (ev.key === 'Enter' && rows[idx]) { ev.preventDefault(); rows[idx].click(); return; }
    else return;
    rows.forEach(function (r) { r.classList.remove('is-active'); });
    rows[idx].classList.add('is-active');
    rows[idx].scrollIntoView({ block: 'nearest' });
  });

  if (overlayInput) {
    var t;
    overlayInput.addEventListener('input', function () {
      var q = overlayInput.value.trim().toLowerCase();
      window.clearTimeout(t);
      t = window.setTimeout(function () {
        loadIndex().then(function (all) {
          if (!q) { renderHits(all.slice(0, 8), overlayList); return; }
          var terms = q.split(/\s+/);
          var hits = all.filter(function (h) {
            var hay = (h.name + ' ' + (h.nameJa || '') + ' ' + (h.kana || '') + ' ' + (h.romaji || '') + ' ' + (h.romajiAlt || '') + ' ' + (h.category || '') + ' ' + (h.region || '')).toLowerCase();
            return terms.every(function (x) { return hay.indexOf(x) !== -1; });
          }).slice(0, 30);
          renderHits(hits, overlayList);
        });
      }, 90);
    });
  }

  /* --------------------------------------------------------- random yokai */
  doc.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-random]');
    if (!btn) return;
    ev.preventDefault();
    loadIndex().then(function (all) {
      if (!all.length) return;
      var pick = all[Math.floor(Math.random() * all.length)];
      window.location.href = BASE + 'yokai/' + pick.slug + '/';
    });
  });

  /* ------------------------------------------------------- ledger filters */
  var ledger = doc.querySelector('[data-ledger]');
  if (ledger) {
    var items = Array.prototype.slice.call(ledger.querySelectorAll('.item'));
    var searchInput = doc.querySelector('[data-filter-search]');
    var catSel = doc.querySelector('[data-filter-cat-select]');
    var genreSel = doc.querySelector('[data-filter-genre]');
    var raritySel = doc.querySelector('[data-filter-rarity]');
    var sortSel = doc.querySelector('[data-filter-sort]');
    var countEl = doc.querySelector('[data-result-count]');
    var resetEl = doc.querySelector('[data-reset]');
    var emptyEl = doc.querySelector('[data-empty]');
    var moreWrap = doc.querySelector('[data-load-more-wrap]');
    var moreBtn = doc.querySelector('[data-load-more]');
    var tabs = Array.prototype.slice.call(doc.querySelectorAll('[data-filter-row]'));
    var viewBtns = Array.prototype.slice.call(doc.querySelectorAll('[data-view-btn]'));

    var CHUNK = 84;
    var shown = 0;
    var state = { q: '', cat: 'all', genre: 'all', rarity: 'all', row: 'all', sort: 'default', view: 'plates' };

    function matches(el) {
      if (state.cat !== 'all' && el.getAttribute('data-cat') !== state.cat) return false;
      if (state.genre !== 'all' && el.getAttribute('data-genre') !== state.genre) return false;
      if (state.rarity !== 'all' && el.getAttribute('data-rarity') !== state.rarity) return false;
      if (state.row !== 'all' && el.getAttribute('data-row') !== state.row) return false;
      if (state.q) {
        var hay = (el.getAttribute('data-search') || '').toLowerCase();
        var terms = state.q.split(/\s+/);
        for (var i = 0; i < terms.length; i++) if (hay.indexOf(terms[i]) === -1) return false;
      }
      return true;
    }

    function ordered(list) {
      if (state.sort === 'default') return list;
      var lang = root.getAttribute('data-lang') === 'ja' ? 'ja' : 'zh';
      var copy = list.slice();
      if (state.sort === 'name') {
        copy.sort(function (a, b) {
          var av = (lang === 'ja' ? a.dataset.nameJa : a.dataset.name) || a.dataset.name || '';
          var bv = (lang === 'ja' ? b.dataset.nameJa : b.dataset.name) || b.dataset.name || '';
          return av.localeCompare(bv, lang === 'ja' ? 'ja' : 'zh-Hans-CN');
        });
      } else if (state.sort === 'new') {
        copy.sort(function (a, b) { return (b.dataset.date || '').localeCompare(a.dataset.date || ''); });
      } else {
        for (var i = copy.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var t = copy[i]; copy[i] = copy[j]; copy[j] = t;
        }
      }
      return copy;
    }

    function setView(view, push) {
      state.view = view;
      ledger.classList.toggle('ledger--plates', view === 'plates');
      ledger.classList.toggle('ledger--index', view === 'index');
      viewBtns.forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-view-btn') === view ? 'true' : 'false');
      });
      if (push) syncUrl();
    }

    function syncUrl() {
      var p = new URLSearchParams();
      var current = new URLSearchParams(location.search);
      ['lang', 'theme'].forEach(function (k) {
        var v = current.get(k);
        if (v) p.set(k, v);
      });
      if (state.view !== 'plates') p.set('view', state.view);
      if (state.q) p.set('q', state.q);
      if (state.cat !== 'all') p.set('cat', state.cat);
      if (state.genre !== 'all') p.set('genre', state.genre);
      if (state.rarity !== 'all') p.set('rarity', state.rarity);
      if (state.row !== 'all') p.set('row', state.row);
      if (state.sort !== 'default') p.set('sort', state.sort);
      var qs = p.toString();
      history.replaceState(null, '', qs ? '?' + qs : location.pathname);
    }

    function apply(push) {
      var visible = items.filter(matches);
      var list = ordered(visible);
      var keep = new Set(list);
      // always re-apply DOM order so that switching back to 図版順 restores the original sequence
      list.forEach(function (el) { el.parentElement.appendChild(el); });      shown = Math.min(CHUNK, list.length);
      list.forEach(function (el, i) {
        el.classList.toggle('is-hidden', !keep.has(el) || i >= shown);
      });
      items.forEach(function (el) { if (!keep.has(el)) el.classList.add('is-hidden'); });
      if (countEl) countEl.textContent = String(visible.length);
      if (emptyEl) emptyEl.classList.toggle('is-on', visible.length === 0);
      if (moreWrap) {
        var hasMore = list.length > shown;
        moreWrap.classList.toggle('is-on', hasMore);
        if (moreBtn) moreBtn.textContent = '続きを繰る　残 ' + Math.max(0, list.length - shown) + ' 体';
      }
      if (resetEl) {
        var dirty = state.q || state.cat !== 'all' || state.genre !== 'all' || state.rarity !== 'all' || state.row !== 'all';
        resetEl.classList.toggle('is-on', !!dirty);
      }
      if (push) syncUrl();
    }

    if (searchInput) {
      var st;
      searchInput.addEventListener('input', function () {
        window.clearTimeout(st);
        st = window.setTimeout(function () {
          state.q = searchInput.value.trim().toLowerCase();
          apply(true);
        }, 120);
      });
    }

    if (catSel) catSel.addEventListener('change', function () { state.cat = catSel.value; apply(true); });
    if (genreSel) genreSel.addEventListener('change', function () { state.genre = genreSel.value; apply(true); });
    if (raritySel) raritySel.addEventListener('change', function () { state.rarity = raritySel.value; apply(true); });
    if (sortSel) sortSel.addEventListener('change', function () { state.sort = sortSel.value; apply(true); });

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        state.row = tab.getAttribute('data-filter-row');
        tabs.forEach(function (x) { x.setAttribute('aria-pressed', x === tab ? 'true' : 'false'); });
        apply(true);
      });
    });

    viewBtns.forEach(function (b) {
      b.addEventListener('click', function () { setView(b.getAttribute('data-view-btn'), true); });
    });

    if (moreBtn) {
      moreBtn.addEventListener('click', function () {
        var list = ordered(items.filter(matches));
        var next = Math.min(shown + CHUNK, list.length);
        for (var i = shown; i < next; i++) list[i].classList.remove('is-hidden');
        shown = next;
        if (moreWrap) moreWrap.classList.toggle('is-on', list.length > shown);
        moreBtn.textContent = '続きを繰る　残 ' + Math.max(0, list.length - shown) + ' 体';
      });
    }

    if (resetEl) {
      resetEl.addEventListener('click', function (ev) {
        ev.preventDefault();
        state.q = ''; state.cat = 'all'; state.genre = 'all'; state.rarity = 'all'; state.row = 'all'; state.sort = 'default';
        if (searchInput) searchInput.value = '';
        if (catSel) catSel.value = 'all';
        if (genreSel) genreSel.value = 'all';
        if (raritySel) raritySel.value = 'all';
        if (sortSel) sortSel.value = 'default';
        tabs.forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-filter-row') === 'all' ? 'true' : 'false'); });
        apply(true);
      });
    }

    /* initial state */
    var params = new URLSearchParams(location.search);
    if (params.get('view') === 'index') state.view = 'index';
    if (params.get('q') && searchInput) { searchInput.value = params.get('q'); state.q = params.get('q').trim().toLowerCase(); }
    if (params.get('cat') && catSel) { state.cat = params.get('cat'); catSel.value = state.cat; }
    if (params.get('genre') && genreSel) { state.genre = params.get('genre'); genreSel.value = state.genre; }
    if (params.get('rarity') && raritySel) { state.rarity = params.get('rarity'); raritySel.value = state.rarity; }
    if (params.get('row')) {
      state.row = params.get('row');
      tabs.forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-filter-row') === state.row ? 'true' : 'false'); });
    }
    if (params.get('sort') && sortSel) { state.sort = params.get('sort'); sortSel.value = state.sort; }

    setView(state.view, false);
    apply(false);

    doc.addEventListener('langchange', function () {
      if (state.sort === 'name') apply(false);
    });

    (function revealTab() {
      var active = tabs.filter(function (x) { return x.getAttribute('aria-pressed') === 'true'; })[0];
      if (!active || active.getAttribute('data-filter-row') === 'all') return;
      var box = active.parentElement;
      if (box) box.scrollLeft = Math.max(0, active.offsetLeft - box.clientWidth / 2 + active.offsetWidth / 2);
    })();
  }

  /* ---------------------------------------------------------------- year */
  var yearEl = doc.querySelector('[data-year]');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
})();
