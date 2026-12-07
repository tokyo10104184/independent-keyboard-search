/* JibunKey Search - 検索本体・入力欄制御・履歴 */
(function () {
  'use strict';

  var input = document.getElementById('q');
  var form = document.getElementById('searchForm');
  var clearBtn = document.getElementById('clearBtn');
  var suggestionsEl = document.getElementById('suggestions');
  var independentToggle = document.getElementById('independentToggle');
  var externalEngineSel = document.getElementById('externalEngine');
  var resultsSection = document.getElementById('resultsSection');
  var resultsEl = document.getElementById('results');
  var webLinksEl = document.getElementById('webLinks');
  var resultsTitle = document.getElementById('resultsTitle');
  var resultsStatus = document.getElementById('resultsStatus');
  var historyRow = document.getElementById('historyRow');
  var historyChips = document.getElementById('historyChips');

  var HISTORY_KEY = 'jibunkey:history';
  var PREF_KEY = 'jibunkey:prefs';
  var currentFilter = 'all';
  var lastResults = null; // {query, wikiJa:[], wikiEn:[], ddg:{...}|null}
  var suggSeq = 0;
  var suggTimer = null;
  var suggActive = -1;

  var ENGINES = {
    duckduckgo: { name: 'DuckDuckGo', url: function (q) { return 'https://duckduckgo.com/?q=' + encodeURIComponent(q); } },
    google: { name: 'Google', url: function (q) { return 'https://www.google.com/search?q=' + encodeURIComponent(q); } },
    bing: { name: 'Bing', url: function (q) { return 'https://www.bing.com/search?q=' + encodeURIComponent(q); } },
    yahoo: { name: 'Yahoo! JAPAN', url: function (q) { return 'https://search.yahoo.co.jp/search?p=' + encodeURIComponent(q); } }
  };

  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch (e) { return {}; }
  }
  function savePrefs(p) {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (e) {}
  }
  var prefs = loadPrefs();

  /* ---------- 入力欄（カーソル位置への挿入） ---------- */
  function focusInput() {
    // preventScroll: キーボード操作で画面が飛ばないようにする
    try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
  }
  function caret() {
    return {
      start: typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length,
      end: typeof input.selectionEnd === 'number' ? input.selectionEnd : input.value.length
    };
  }
  function setValueAndCaret(value, pos) {
    input.value = value;
    try { input.setSelectionRange(pos, pos); } catch (e) {}
    onInputChanged();
    focusInput();
  }
  function insertText(text) {
    var c = caret();
    var v = input.value;
    setValueAndCaret(v.slice(0, c.start) + text + v.slice(c.end), c.start + text.length);
  }
  function backspace() {
    var c = caret();
    var v = input.value;
    if (c.start !== c.end) {
      setValueAndCaret(v.slice(0, c.start) + v.slice(c.end), c.start);
    } else if (c.start > 0) {
      setValueAndCaret(v.slice(0, c.start - 1) + v.slice(c.start), c.start - 1);
    } else {
      focusInput();
    }
  }
  function transformLast(fn) {
    var c = caret();
    var pos = c.start;
    if (pos <= 0) { focusInput(); return; }
    var ch = input.value[pos - 1];
    var next = fn(ch);
    if (!next || next === ch) {
      // 変換できない文字のときは小さく揺らして知らせる代わりにフォーカスだけ戻す
      focusInput();
      return;
    }
    var v = input.value.slice(0, pos - 1) + next + input.value.slice(pos);
    setValueAndCaret(v, pos);
  }

  /* ---------- 独立モード設定 ---------- */
  function applyIndependent(on) {
    independentToggle.checked = on;
    if (on) {
      // inputmode="none" = 仮想キーボードを出さない（物理キーボードは動作する）
      input.setAttribute('inputmode', 'none');
    } else {
      input.removeAttribute('inputmode');
    }
    prefs.independent = on;
    savePrefs(prefs);
  }
  independentToggle.addEventListener('change', function () {
    applyIndependent(independentToggle.checked);
    focusInput();
  });

  /* ---------- 履歴 ---------- */
  function getHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch (e) { return []; }
  }
  function renderHistory() {
    var hist = getHistory();
    historyRow.hidden = hist.length === 0;
    historyChips.innerHTML = '';
    hist.forEach(function (q) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = q;
      b.addEventListener('click', function () {
        input.value = q;
        onInputChanged();
        performSearch(q);
      });
      historyChips.appendChild(b);
    });
  }
  function addHistory(q) {
    var hist = getHistory().filter(function (x) { return x !== q; });
    hist.unshift(q);
    hist = hist.slice(0, 12);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(hist)); } catch (e) {}
    renderHistory();
  }
  document.getElementById('clearHistoryBtn').addEventListener('click', function () {
    try { localStorage.removeItem(HISTORY_KEY); } catch (e) {}
    renderHistory();
  });

  /* ---------- おすすめサンプル ---------- */
  document.getElementById('sampleChips').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-q]');
    if (!btn) return;
    input.value = btn.getAttribute('data-q');
    onInputChanged();
    performSearch(input.value);
  });

  /* ---------- 入力イベント / サジェスト ---------- */
  function onInputChanged() {
    clearBtn.hidden = input.value.length === 0;
  }
  clearBtn.addEventListener('click', function () {
    input.value = '';
    onInputChanged();
    hideSuggestions();
    focusInput();
  });

  function hideSuggestions() {
    suggestionsEl.hidden = true;
    suggestionsEl.innerHTML = '';
    suggActive = -1;
  }

  function showSuggestions(items) {
    suggestionsEl.innerHTML = '';
    suggActive = -1;
    if (!items.length) { hideSuggestions(); return; }
    items.forEach(function (it) {
      var li = document.createElement('li');
      li.setAttribute('role', 'option');
      var main = document.createElement('span');
      main.textContent = '🔍 ' + it.title;
      var desc = document.createElement('span');
      desc.className = 's-desc';
      desc.textContent = it.desc || '';
      var arrow = document.createElement('span');
      arrow.className = 's-arrow';
      arrow.textContent = '↵';
      li.appendChild(main);
      li.appendChild(desc);
      li.appendChild(arrow);
      li.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        input.value = it.title;
        onInputChanged();
        hideSuggestions();
        performSearch(it.title);
      });
      suggestionsEl.appendChild(li);
    });
    suggestionsEl.hidden = false;
  }

  function fetchSuggestions(q) {
    var seq = ++suggSeq;
    // 日本語WikipediaのOpenSearch（CORS対応API）
    var url = 'https://ja.wikipedia.org/w/api.php?action=opensearch&search=' + encodeURIComponent(q) +
      '&limit=8&namespace=0&format=json&origin=*';
    fetch(url).then(function (r) { return r.json(); }).then(function (data) {
      if (seq !== suggSeq) return; // 古いリクエストは捨てる
      if (!Array.isArray(data) || !Array.isArray(data[1])) { hideSuggestions(); return; }
      var items = data[1].map(function (title, i) {
        return { title: title, desc: (data[2] && data[2][i]) || '' };
      });
      showSuggestions(items);
    }).catch(function () { if (seq === suggSeq) hideSuggestions(); });
  }

  input.addEventListener('input', function () {
    onInputChanged();
    var q = input.value.trim();
    clearTimeout(suggTimer);
    if (q.length < 1) { hideSuggestions(); return; }
    suggTimer = setTimeout(function () { fetchSuggestions(q); }, 220);
  });

  input.addEventListener('keydown', function (e) {
    var items = suggestionsEl.querySelectorAll('li');
    if (!items.length || suggestionsEl.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      suggActive = e.key === 'ArrowDown'
        ? Math.min(suggActive + 1, items.length - 1)
        : Math.max(suggActive - 1, 0);
      items.forEach(function (li, i) { li.classList.toggle('active', i === suggActive); });
    } else if (e.key === 'Enter' && suggActive >= 0 && items[suggActive]) {
      e.preventDefault();
      items[suggActive].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    } else if (e.key === 'Escape') {
      hideSuggestions();
    }
  });
  document.addEventListener('pointerdown', function (e) {
    if (!suggestionsEl.contains(e.target) && e.target !== input && !e.target.closest('.keyboard-panel')) {
      hideSuggestions();
    }
  });

  /* ---------- 検索API ---------- */
  function wikiSearch(lang, q) {
    var url = 'https://' + lang + '.wikipedia.org/w/api.php?action=query&format=json&origin=*' +
      '&prop=extracts%7Cpageimages&exintro&explaintext&exsentences=2' +
      '&generator=search&gsrsearch=' + encodeURIComponent(q) +
      '&gsrlimit=12&gsrnamespace=0&piprop=thumbnail&pithumbsize=240';
    return fetch(url).then(function (r) { return r.json(); }).then(function (data) {
      var pages = (data.query && data.query.pages) || {};
      return Object.keys(pages).map(function (k) { return pages[k]; })
        .sort(function (a, b) { return (a.index || 99) - (b.index || 99); })
        .map(function (p) {
          return {
            title: p.title,
            extract: (p.extract || '').trim(),
            thumb: p.thumbnail && p.thumbnail.source ? p.thumbnail.source : '',
            url: 'https://' + lang + '.wikipedia.org/?curid=' + p.pageid,
            lang: lang
          };
        });
    });
  }

  function ddgSearch(q) {
    var url = 'https://api.duckduckgo.com/?q=' + encodeURIComponent(q) + '&format=json&no_html=1&skip_disambig=1';
    return fetch(url).then(function (r) { return r.json(); }).then(function (d) {
      var text = d.AbstractText || d.Answer || d.Definition || '';
      if (!text && !d.Heading) return null;
      return {
        title: d.Heading || q,
        extract: text,
        url: d.AbstractURL || d.DefinitionURL || ('https://duckduckgo.com/?q=' + encodeURIComponent(q)),
        source: d.AbstractSource || d.DefinitionSource || 'DuckDuckGo'
      };
    });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function resultCard(item, srcLabel, extraCls) {
    var a = el('a', 'result-card' + (extraCls ? ' ' + extraCls : ''));
    a.href = item.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (item.thumb) {
      var img = el('img');
      img.src = item.thumb;
      img.alt = '';
      img.loading = 'lazy';
      a.appendChild(img);
    }
    var body = el('div');
    body.appendChild(el('div', 'result-src', srcLabel));
    body.appendChild(el('h3', null, item.title));
    body.appendChild(el('p', null, item.extract || '（概要なし）'));
    a.appendChild(body);
    return a;
  }

  function renderWebLinks(q) {
    webLinksEl.innerHTML = '';
    if (!q) return;
    var order = [externalEngineSel.value, 'duckduckgo', 'google', 'bing', 'yahoo']
      .filter(function (v, i, arr) { return arr.indexOf(v) === i && ENGINES[v]; });
    order.forEach(function (key) {
      var a = el('a', null, ENGINES[key].name + 'で「' + q + '」を検索 ↗');
      a.href = ENGINES[key].url(q);
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      webLinksEl.appendChild(a);
    });
    var wikiJa = el('a', null, 'Wikipedia日本語版で検索 ↗');
    wikiJa.href = 'https://ja.wikipedia.org/wiki/Special:Search?search=' + encodeURIComponent(q);
    wikiJa.target = '_blank';
    wikiJa.rel = 'noopener noreferrer';
    webLinksEl.appendChild(wikiJa);
  }

  function renderResults() {
    resultsEl.innerHTML = '';
    if (!lastResults) return;
    var q = lastResults.query;
    var count = 0;

    function addWiki(list, label) {
      list.forEach(function (item) { resultsEl.appendChild(resultCard(item, label)); count++; });
    }
    function addDdg() {
      if (lastResults.ddg) {
        resultsEl.appendChild(resultCard(lastResults.ddg, 'DuckDuckGo (' + (lastResults.ddg.source || '') + ')', 'ddg-card'));
        count++;
      }
    }
    if (currentFilter === 'all') { addDdg(); addWiki(lastResults.wikiJa, 'Wikipedia 日本語版'); addWiki(lastResults.wikiEn, 'Wikipedia English'); }
    else if (currentFilter === 'wiki-ja') addWiki(lastResults.wikiJa, 'Wikipedia 日本語版');
    else if (currentFilter === 'wiki-en') addWiki(lastResults.wikiEn, 'Wikipedia English');
    else if (currentFilter === 'ddg') addDdg();

    if (currentFilter === 'web') {
      resultsStatus.textContent = '下のリンクから各検索エンジンで結果を開けます。';
      webLinksEl.hidden = false;
    } else {
      webLinksEl.hidden = currentFilter !== 'all';
      resultsStatus.textContent = count > 0
        ? '「' + q + '」の結果：' + count + '件（外部リンクは新しいタブで開きます）'
        : '「' + q + '」の結果は見つかりませんでした。下の外部検索リンクをお試しください。';
    }
    if (count === 0 && currentFilter !== 'web') {
      var empty = el('div', 'empty-box');
      empty.innerHTML = '結果が空でした。<br>言葉を変えるか、下の外部検索（Google / Bing など）で開いてみてください。';
      resultsEl.appendChild(empty);
    }
    renderWebLinks(q);
  }

  function setFilter(f) {
    currentFilter = f;
    document.querySelectorAll('.result-tabs button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-filter') === f);
    });
    if (lastResults) renderResults();
  }
  document.querySelectorAll('.result-tabs button').forEach(function (b) {
    b.addEventListener('click', function () { setFilter(b.getAttribute('data-filter')); });
  });
  externalEngineSel.addEventListener('change', function () {
    prefs.engine = externalEngineSel.value;
    savePrefs(prefs);
    if (lastResults) renderWebLinks(lastResults.query);
  });

  /* ---------- キーボード開閉 ---------- */
  var kbPanel = document.getElementById('keyboardPanel');
  var kbMiniBar = document.getElementById('kbMiniBar');
  var kbCollapseBtn = document.getElementById('kbCollapseBtn');
  function setKeyboardOpen(open) {
    kbPanel.hidden = !open;
    kbMiniBar.hidden = open;
    kbCollapseBtn.textContent = open ? '閉じる ⌄' : '開く ⌃';
    kbCollapseBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) focusInput();
  }
  kbCollapseBtn.addEventListener('click', function () { setKeyboardOpen(kbPanel.hidden); });
  document.getElementById('kbOpenBtn').addEventListener('click', function () { setKeyboardOpen(true); });

  /* ---------- 検索実行 ---------- */
  function performSearch(rawQ) {
    // 物理キーボードのEnter等で来た場合も、変換中のローマ字を先に確定させる
    if (window.JibunKeyKeyboard && window.JibunKeyKeyboard.flushRomaji) {
      window.JibunKeyKeyboard.flushRomaji();
    }
    var q = (rawQ != null ? rawQ : input.value).trim();
    if (!q) {
      resultsStatus.textContent = '検索ワードを入れてください。';
      focusInput();
      return;
    }
    input.value = q;
    onInputChanged();
    hideSuggestions();
    addHistory(q);
    setKeyboardOpen(false);

    try {
      var u = new URL(window.location.href);
      u.searchParams.set('q', q);
      window.history.pushState(null, '', u.toString());
    } catch (e) {}

    resultsSection.hidden = false;
    resultsTitle.textContent = '「' + q + '」の検索結果';
    setFilter('all');
    resultsStatus.textContent = '検索中…';
    resultsEl.innerHTML = '';
    webLinksEl.innerHTML = '';
    for (var i = 0; i < 3; i++) {
      var sk = el('div', 'skeleton');
      sk.innerHTML = '<div style="width:45%"></div><div style="width:90%"></div><div style="width:75%"></div>';
      sk.setAttribute('aria-hidden', 'true');
      resultsEl.appendChild(sk);
    }
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    Promise.allSettled([
      wikiSearch('ja', q),
      /[A-Za-z]/.test(q) ? wikiSearch('en', q) : Promise.resolve([]),
      ddgSearch(q)
    ]).then(function (settled) {
      lastResults = {
        query: q,
        wikiJa: settled[0].status === 'fulfilled' ? settled[0].value : [],
        wikiEn: settled[1].status === 'fulfilled' ? settled[1].value : [],
        ddg: settled[2].status === 'fulfilled' ? settled[2].value : null
      };
      renderResults();
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    performSearch(input.value);
  });

  /* ---------- ヘルプ / サイズ ---------- */
  var helpDialog = document.getElementById('helpDialog');
  document.getElementById('helpBtn').addEventListener('click', function () {
    if (helpDialog.showModal) helpDialog.showModal();
    else helpDialog.setAttribute('open', '');
  });

  var kbSizeSel = document.getElementById('kbSize');
  var kbWrap = document.getElementById('keyboardWrap');
  function applyKbSize(size) {
    kbSizeSel.value = size;
    kbWrap.className = 'keyboard-wrap size-' + size;
    prefs.kbSize = size;
    savePrefs(prefs);
  }
  kbSizeSel.addEventListener('change', function () { applyKbSize(kbSizeSel.value); });

  /* ---------- 初期化 ---------- */
  applyIndependent(prefs.independent !== false);
  if (prefs.engine && ENGINES[prefs.engine]) externalEngineSel.value = prefs.engine;
  applyKbSize(['s', 'm', 'l'].indexOf(prefs.kbSize) !== -1 ? prefs.kbSize : 'm');
  renderHistory();
  onInputChanged();

  window.JibunKeyKeyboard.init({
    insert: insertText,
    backspace: backspace,
    transformLast: transformLast,
    submit: function () { performSearch(input.value); }
  });

  var initQ = new URLSearchParams(window.location.search).get('q');
  if (initQ) {
    input.value = initQ;
    onInputChanged();
    performSearch(initQ);
  }
  window.addEventListener('popstate', function () {
    var q = new URLSearchParams(window.location.search).get('q') || '';
    input.value = q;
    onInputChanged();
    if (q) performSearch(q);
  });
})();
