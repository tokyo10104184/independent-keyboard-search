/* インディペンデントキーボードサーチ東京 - 検索本体・入力欄制御・履歴 */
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

  /* ---------- Web検索API（BYOK: 自分のキー/URLをブラウザ内だけに保存） ---------- */
  var API_STORAGE_KEY = 'jibunkey:searchApi';
  var API_CACHE_KEY = 'jibunkey:apiCache';
  var API_CACHE_TTL = 6 * 3600 * 1000; // 同じ検索を6時間キャッシュして無料枠を節約
  var apiProviderSel = document.getElementById('apiProvider');
  var apiKeyInput = document.getElementById('apiKey');
  var apiKeyLabel = document.getElementById('apiKeyLabel');
  var apiKeyRow = document.getElementById('apiKeyRow');
  var cxInput = document.getElementById('googleCx');
  var cxRow = document.getElementById('cxRow');
  var endpointInput = document.getElementById('apiEndpoint');
  var endpointLabel = document.getElementById('endpointLabel');
  var endpointRow = document.getElementById('endpointRow');
  var apiNoteEl = document.getElementById('apiNote');
  var apiStatusEl = document.getElementById('apiStatus');
  var apiClearBtn = document.getElementById('apiClearBtn');
  var apiTabBtn = document.getElementById('apiTabBtn');

  var API_PROVIDERS = {
    exa: {
      name: 'Exa検索', keyLabel: 'Exa APIキー',
      note: 'Starterプランは月$10クレジット無料（検索 約$4〜7/1000件 ≒ 月1400〜2500件、支払い方法不要）。ブラウザから直接呼べます。同じ検索は6時間キャッシュされます。',
      link: 'https://dashboard.exa.ai/api-keys', linkText: 'ExaのAPIキーを取得'
    },
    google: {
      name: 'Google検索', keyLabel: 'Google APIキー',
      note: 'Custom Search JSON APIは新規受付終了・既存顧客のみ（無料100件/日、2027年1月終了予定）。既にAPIキーと検索エンジンID（cx）をお持ちの方だけ設定してください。',
      link: 'https://developers.google.com/custom-search/v1/overview', linkText: 'Google公式ドキュメント'
    },
    braveproxy: {
      name: 'Brave検索', endpointLabel: 'プロキシURL',
      note: 'Brave APIはブラウザ直叩き用のCORSヘッダを返さないため、同梱の proxy/worker.js を自分のCloudflare WorkerにデプロイしてそのURLを指定してください（BraveのキーはWorker側の秘密情報に保持）。',
      link: 'https://github.com/tokyo10104184/independent-keyboard-search#brave-の完全独立検索プロキシcloudflare-worker無料枠', linkText: 'プロキシのデプロイ手順（README）'
    },
    searxng: {
      name: 'SearXNG検索', endpointLabel: 'SearXNGインスタンスURL',
      note: '自分で立てたSearXNG（format=json とCORSを有効にしたもの）のURLを指定してください。キー不要で、枠の心配もありません。',
      link: '', linkText: ''
    }
  };

  function loadApiSettings() {
    try { return JSON.parse(localStorage.getItem(API_STORAGE_KEY)) || { provider: 'none' }; }
    catch (e) { return { provider: 'none' }; }
  }
  var apiSettings = loadApiSettings();

  function saveApiSettings() {
    try { localStorage.setItem(API_STORAGE_KEY, JSON.stringify(apiSettings)); } catch (e) {}
  }
  function apiConfigured() {
    var p = apiSettings.provider;
    if (p === 'exa') return !!apiSettings.key;
    if (p === 'google') return !!(apiSettings.key && apiSettings.cx);
    if (p === 'braveproxy' || p === 'searxng') return !!apiSettings.endpoint;
    return false;
  }
  function refreshApiTab() {
    if (!apiTabBtn) return;
    var on = apiConfigured();
    apiTabBtn.hidden = !on;
    if (on && API_PROVIDERS[apiSettings.provider]) {
      apiTabBtn.textContent = API_PROVIDERS[apiSettings.provider].name;
    }
  }
  function syncApiSettingsUI() {
    var p = apiSettings.provider || 'none';
    var def = API_PROVIDERS[p];
    if (apiProviderSel) apiProviderSel.value = p;
    if (apiKeyInput) apiKeyInput.value = apiSettings.key || '';
    if (cxInput) cxInput.value = apiSettings.cx || '';
    if (endpointInput) endpointInput.value = apiSettings.endpoint || '';
    if (apiKeyRow) apiKeyRow.hidden = !(p === 'exa' || p === 'google');
    if (apiKeyLabel && def) apiKeyLabel.textContent = def.keyLabel || 'APIキー';
    if (cxRow) cxRow.hidden = p !== 'google';
    if (endpointRow) endpointRow.hidden = !(p === 'braveproxy' || p === 'searxng');
    if (endpointLabel && def) endpointLabel.textContent = def.endpointLabel || 'URL';
    if (apiNoteEl) {
      apiNoteEl.innerHTML = '';
      if (def) {
        apiNoteEl.appendChild(document.createTextNode(def.note + ' '));
        if (def.link) {
          var a = document.createElement('a');
          a.href = def.link;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = def.linkText + ' ↗';
          apiNoteEl.appendChild(a);
        }
      } else {
        apiNoteEl.textContent = 'GoogleやBingの公式検索APIは新規受付が終了しているため、現在新規取得できるのはExa等です。設定しなくてもWikipedia＋DuckDuckGoで検索できます。';
      }
    }
    refreshApiTab();
  }
  function readApiFields(showStatus) {
    apiSettings = {
      provider: apiProviderSel ? apiProviderSel.value : 'none',
      key: apiKeyInput ? apiKeyInput.value.trim() : '',
      cx: cxInput ? cxInput.value.trim() : '',
      endpoint: endpointInput ? endpointInput.value.trim().replace(/\/+$/, '') : ''
    };
    saveApiSettings();
    syncApiSettingsUI();
    if (showStatus && apiStatusEl) {
      apiStatusEl.textContent = apiSettings.provider === 'none'
        ? 'API検索はOFFです（Wikipedia＋DuckDuckGo）。'
        : (apiConfigured() ? '保存しました（このブラウザ内のみ・検索は6時間キャッシュ）' : '未設定：必要な項目が揃っていません。');
    }
  }
  if (apiProviderSel) apiProviderSel.addEventListener('change', function () { readApiFields(true); });
  [apiKeyInput, cxInput, endpointInput].forEach(function (el) {
    if (el) el.addEventListener('change', function () { readApiFields(true); });
  });
  if (apiClearBtn) apiClearBtn.addEventListener('click', function () {
    apiSettings = { provider: 'none' };
    try { localStorage.removeItem(API_STORAGE_KEY); } catch (e) {}
    syncApiSettingsUI();
    if (apiStatusEl) apiStatusEl.textContent = '設定を消去しました。';
  });

  function apiCacheGet(provider, q) {
    try {
      var cache = JSON.parse(localStorage.getItem(API_CACHE_KEY)) || {};
      var entry = cache[provider + ':' + q];
      if (entry && (Date.now() - entry.ts) < API_CACHE_TTL) return entry.items;
    } catch (e) {}
    return null;
  }
  function apiCachePut(provider, q, items) {
    try {
      var cache = JSON.parse(localStorage.getItem(API_CACHE_KEY)) || {};
      cache[provider + ':' + q] = { ts: Date.now(), items: items };
      var keys = Object.keys(cache);
      if (keys.length > 60) {
        keys.sort(function (a, b) { return cache[a].ts - cache[b].ts; });
        keys.slice(0, keys.length - 60).forEach(function (k) { delete cache[k]; });
      }
      localStorage.setItem(API_CACHE_KEY, JSON.stringify(cache));
    } catch (e) {}
  }
  function stripHtml(s) {
    if (!s) return '';
    return String(s).replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
  }
  function formatApiError(err, providerName) {
    if (err && err.status === 401 || err && err.status === 403) {
      return providerName + ' API HTTP ' + err.status + '：キーや設定（ID/URL）が正しいか確認してください。';
    }
    if (err && err.status === 429) return providerName + ' API HTTP 429：無料枠の上限に達した可能性があります。';
    if (err && err.status === 402) return providerName + ' API HTTP 402：クレジット不足の可能性があります。';
    if (err && err.status) return providerName + ' API HTTP ' + err.status + ' エラー。';
    return providerName + ' APIに接続できませんでした（ネットワーク／CORS／プロキシURLを確認）。';
  }
  function apiSearchSafe(q) {
    if (!apiConfigured()) return Promise.resolve({ items: [], error: null });
    var provider = apiSettings.provider;
    var providerName = (API_PROVIDERS[provider] || { name: 'Web検索' }).name;
    var cached = apiCacheGet(provider, q);
    if (cached) return Promise.resolve({ items: cached, error: null });

    function checkOk(r) {
      if (r.ok) return r.json();
      var e = new Error('HTTP ' + r.status);
      e.status = r.status;
      throw e;
    }
    var req;
    if (provider === 'exa') {
      req = fetch('https://api.exa.ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiSettings.key },
        body: JSON.stringify({ query: q, type: 'instant', numResults: 10 })
      }).then(checkOk).then(function (d) {
        return (d.results || []).map(function (r) {
          return {
            title: r.title || r.url, url: r.url,
            extract: stripHtml(r.text || r.snippet || r.summary || (r.highlights ? r.highlights.join(' ') : '')),
            thumb: ''
          };
        });
      });
    } else if (provider === 'google') {
      var gurl = 'https://www.googleapis.com/customsearch/v1?' + new URLSearchParams({
        key: apiSettings.key, cx: apiSettings.cx, q: q, num: '10', hl: 'ja'
      }).toString();
      req = fetch(gurl).then(checkOk).then(function (d) {
        return (d.items || []).map(function (it) {
          var pm = it.pagemap || {};
          var th = (pm.cse_thumbnail && pm.cse_thumbnail[0] && pm.cse_thumbnail[0].src) ||
            (pm.thumbnail && pm.thumbnail[0] && pm.thumbnail[0].src) || '';
          return { title: it.title || it.link, url: it.link, extract: stripHtml(it.snippet || ''), thumb: th };
        });
      });
    } else if (provider === 'braveproxy') {
      req = fetch(apiSettings.endpoint + '/?q=' + encodeURIComponent(q)).then(checkOk).then(function (d) {
        var results = (d.web && d.web.results) || [];
        return results.map(function (r) {
          return {
            title: r.title || r.url, url: r.url,
            extract: stripHtml(r.description || ''),
            thumb: (r.thumbnail && r.thumbnail.src) || ''
          };
        });
      });
    } else { // searxng
      var surl = apiSettings.endpoint + '/search?q=' + encodeURIComponent(q) + '&format=json&language=ja';
      req = fetch(surl).then(checkOk).then(function (d) {
        return (d.results || []).map(function (r) {
          return {
            title: r.title || r.url, url: r.url,
            extract: stripHtml(r.content || ''),
            thumb: (r.thumbnail && r.thumbnail.indexOf('http') === 0) ? r.thumbnail : ''
          };
        });
      });
    }
    return req.then(function (items) {
      items = items.filter(function (it) { return it && it.url && it.title; });
      apiCachePut(provider, q, items);
      return { items: items, error: null };
    }).catch(function (err) {
      return { items: [], error: formatApiError(err, providerName) };
    });
  }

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
    function addApi() {
      (lastResults.api || []).forEach(function (item) {
        resultsEl.appendChild(resultCard(item, lastResults.apiName || 'Web検索API'));
        count++;
      });
    }
    if (currentFilter === 'all') { addApi(); addDdg(); addWiki(lastResults.wikiJa, 'Wikipedia 日本語版'); addWiki(lastResults.wikiEn, 'Wikipedia English'); }
    else if (currentFilter === 'wiki-ja') addWiki(lastResults.wikiJa, 'Wikipedia 日本語版');
    else if (currentFilter === 'wiki-en') addWiki(lastResults.wikiEn, 'Wikipedia English');
    else if (currentFilter === 'ddg') addDdg();
    else if (currentFilter === 'api') addApi();

    if (currentFilter === 'web') {
      resultsStatus.textContent = '下のリンクから各検索エンジンで結果を開けます。';
      webLinksEl.hidden = false;
    } else {
      webLinksEl.hidden = currentFilter !== 'all';
      resultsStatus.textContent = count > 0
        ? '「' + q + '」の結果：' + count + '件（外部リンクは新しいタブで開きます）'
        : '「' + q + '」の結果は見つかりませんでした。下の外部検索リンクをお試しください。';
      if (lastResults.apiError) {
        resultsStatus.textContent += ' ' + lastResults.apiError + ' Wikipedia等の結果を表示しています。';
      }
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
      ddgSearch(q),
      apiSearchSafe(q)
    ]).then(function (settled) {
      var apiRes = settled[3].status === 'fulfilled' ? settled[3].value : { items: [], error: null };
      lastResults = {
        query: q,
        wikiJa: settled[0].status === 'fulfilled' ? settled[0].value : [],
        wikiEn: settled[1].status === 'fulfilled' ? settled[1].value : [],
        ddg: settled[2].status === 'fulfilled' ? settled[2].value : null,
        api: apiRes.items || [],
        apiError: apiRes.error || null,
        apiName: apiConfigured() ? (API_PROVIDERS[apiSettings.provider] || {}).name : null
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
  syncApiSettingsUI();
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
