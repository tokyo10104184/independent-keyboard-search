/* 独立キーボード本体。
   OSキーボード(Gboard等)には一切依存せず、ポインタ操作だけで
   検索欄へ文字を挿入する。ハンドラ経由で app.js と連携する。 */
(function () {
  'use strict';

  var handlers = {};
  var layout = 'flick';
  var shiftMode = 0; // 0=小文字, 1=次だけ大文字, 2=固定
  var kbEl, wrapEl, previewEl, chooserEl, helpEl;

  /* ---------- 濁点・小書き変換 ---------- */
  var VOICE_CYCLES = [
    ['か', 'が'], ['き', 'ぎ'], ['く', 'ぐ'], ['け', 'げ'], ['こ', 'ご'],
    ['さ', 'ざ'], ['し', 'じ'], ['す', 'ず'], ['せ', 'ぜ'], ['そ', 'ぞ'],
    ['た', 'だ'], ['ち', 'ぢ'], ['つ', 'づ'], ['て', 'で'], ['と', 'ど'],
    ['は', 'ば', 'ぱ'], ['ひ', 'び', 'ぴ'], ['ふ', 'ぶ', 'ぷ'], ['へ', 'べ', 'ぺ'], ['ほ', 'ぼ', 'ぽ'],
    ['う', 'ゔ'],
    ['カ', 'ガ'], ['キ', 'ギ'], ['ク', 'グ'], ['ケ', 'ゲ'], ['コ', 'ゴ'],
    ['サ', 'ザ'], ['シ', 'ジ'], ['ス', 'ズ'], ['セ', 'ゼ'], ['ソ', 'ゾ'],
    ['タ', 'ダ'], ['チ', 'ヂ'], ['ツ', 'ヅ'], ['テ', 'デ'], ['ト', 'ド'],
    ['ハ', 'バ', 'パ'], ['ヒ', 'ビ', 'ピ'], ['フ', 'ブ', 'プ'], ['ヘ', 'ベ', 'ペ'], ['ホ', 'ボ', 'ポ'],
    ['ウ', 'ヴ']
  ];
  var SMALL_MAP = {
    'あ': 'ぁ', 'い': 'ぃ', 'う': 'ぅ', 'え': 'ぇ', 'お': 'ぉ',
    'や': 'ゃ', 'ゆ': 'ゅ', 'よ': 'ょ', 'つ': 'っ', 'わ': 'ゎ',
    'ア': 'ァ', 'イ': 'ィ', 'ウ': 'ゥ', 'エ': 'ェ', 'オ': 'ォ',
    'ヤ': 'ャ', 'ユ': 'ュ', 'ヨ': 'ョ', 'ツ': 'ッ', 'ワ': 'ヮ'
  };

  function applyDakuten(ch) {
    for (var i = 0; i < VOICE_CYCLES.length; i++) {
      var idx = VOICE_CYCLES[i].indexOf(ch);
      if (idx !== -1) return VOICE_CYCLES[i][(idx + 1) % VOICE_CYCLES[i].length];
    }
    return null;
  }
  function applySmall(ch) {
    if (SMALL_MAP[ch]) return SMALL_MAP[ch];
    for (var k in SMALL_MAP) if (SMALL_MAP[k] === ch) return k;
    return null;
  }

  /* ---------- レイアウト定義 ---------- */
  // フリック: center=タップ, up/right/down/left=フリック方向
  var FLICK_ROWS = [
    [
      { main: 'あ', v: { up: 'い', right: 'う', down: 'え', left: 'お' } },
      { main: 'か', v: { up: 'き', right: 'く', down: 'け', left: 'こ' } },
      { main: 'さ', v: { up: 'し', right: 'す', down: 'せ', left: 'そ' } }
    ],
    [
      { main: 'た', v: { up: 'ち', right: 'つ', down: 'て', left: 'と' } },
      { main: 'な', v: { up: 'に', right: 'ぬ', down: 'ね', left: 'の' } },
      { main: 'は', v: { up: 'ひ', right: 'ふ', down: 'へ', left: 'ほ' } }
    ],
    [
      { main: 'ま', v: { up: 'み', right: 'む', down: 'め', left: 'も' } },
      { main: 'や', v: { up: 'ゆ', right: 'よ' } },
      { main: 'ら', v: { up: 'り', right: 'る', down: 'れ', left: 'ろ' } }
    ],
    [
      { main: 'わ', v: { up: 'を', right: 'ん', down: 'ー' } },
      { special: 'dakuten', label: '゛゜' },
      { special: 'small', label: '小' }
    ]
  ];

  // かな: 五十音順
  var KANA_ROWS = [
    ['あ', 'か', 'さ', 'た', 'な', 'は', 'ま', 'や', 'ら', 'わ'],
    ['い', 'き', 'し', 'ち', 'に', 'ひ', 'み', 'り', 'ゐ', ''],
    ['う', 'く', 'す', 'つ', 'ぬ', 'ふ', 'む', 'ゆ', 'る', ''],
    ['え', 'け', 'せ', 'て', 'ね', 'へ', 'め', 'れ', 'ゑ', ''],
    ['お', 'こ', 'そ', 'と', 'の', 'ほ', 'も', 'よ', 'ろ', 'を'],
    ['ん', 'ー', '、', '。', '？', '！', '‥', '゛゜S', '小S', '']
  ];

  var ABC_ROWS = [
    'qwertyuiop'.split(''),
    'asdfghjkl'.split(''),
    ['z', 'x', 'c', 'v', 'b', 'n', 'm']
  ];

  var SYMBOL_ROWS = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['-', '/', ':', ';', '(', ')', '@', '#', '&', '*'],
    ['%', '+', '=', '<', '>', '[', ']', '{', '}', '|', '~'],
    ['、', '。', '？', '！', '・', '‥', '¥', '\\', '^', '_']
  ];

  var HELP_TEXTS = {
    flick: 'フリック：<strong>タップ＝真ん中</strong> / <strong>上下左右にフリック</strong>＝その方向の文字 / <strong>長押し</strong>＝候補一覧',
    kana: 'かな：五十音順のタップ入力。「゛゜」で濁点、「小」で小書き（っ・ゃ等）に変換できます。',
    abc: 'ABC：英語QWERTY。「↑」で次だけ大文字、もう一度で大文字固定です。',
    '123': '123・記号：数字と記号の一覧です。'
  };

  /* ---------- キー生成 ---------- */
  function makeKey(label, opts) {
    opts = opts || {};
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'key' + (opts.cls ? ' ' + opts.cls : '');
    b.textContent = label;
    if (opts.aria) b.setAttribute('aria-label', opts.aria);
    if (opts.fontSize) b.style.fontSize = opts.fontSize;
    if (opts.flick) attachFlick(b, opts.flick);
    else if (opts.onPress) attachPress(b, opts.onPress, opts.repeat);
    return b;
  }

  // 通常キー: pointerdownですぐ打つ（連打も速い）。キーボード操作(detail=0)のEnterでも打てる。
  function attachPress(el, fn, repeat) {
    var timer = null, interval = null;
    function stop() { clearTimeout(timer); clearInterval(interval); timer = interval = null; }
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      el.classList.add('pressed');
      fn();
      if (repeat) {
        timer = setTimeout(function () { interval = setInterval(fn, 70); }, 420);
      }
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      el.addEventListener(ev, function () { el.classList.remove('pressed'); stop(); });
    });
    el.addEventListener('click', function (e) { if (e.detail === 0) fn(); });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function insertChar(ch) {
    if (handlers.insert) handlers.insert(ch);
  }

  /* ---------- フリック ---------- */
  function flickHintSpans(keyData) {
    var frag = document.createDocumentFragment();
    var arrows = { up: '↑', right: '→', down: '↓', left: '←' };
    ['up', 'right', 'down', 'left'].forEach(function (dir) {
      var ch = keyData.v && keyData.v[dir];
      if (!ch) return;
      var s = document.createElement('span');
      s.className = 'dir ' + dir;
      s.textContent = arrows[dir] + ch;
      frag.appendChild(s);
    });
    return frag;
  }

  function showPreview(keyEl, ch, dx, dy) {
    if (!previewEl || !wrapEl) return;
    var kr = keyEl.getBoundingClientRect();
    var wr = wrapEl.getBoundingClientRect();
    previewEl.textContent = ch;
    previewEl.style.left = (kr.left - wr.left + kr.width / 2 + (dx || 0) * 0.35) + 'px';
    previewEl.style.top = (kr.top - wr.top + (dy || 0) * 0.35) + 'px';
    previewEl.hidden = false;
  }
  function hidePreview() { if (previewEl) previewEl.hidden = true; }

  function openChooser(keyData, keyEl) {
    if (!chooserEl) return;
    chooserEl.innerHTML = '';
    var label = document.createElement('div');
    label.className = 'fc-label';
    label.textContent = '選ぶ（タップで入力）';
    chooserEl.appendChild(label);
    var items = [['', keyData.main, '真ん中']];
    var dirs = [['up', '上'], ['right', '右'], ['down', '下'], ['left', '左']];
    dirs.forEach(function (d) {
      var ch = keyData.v && keyData.v[d[0]];
      if (ch) items.push([d[0], ch, d[1]]);
    });
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = it[1];
      b.setAttribute('aria-label', it[2] + 'の「' + it[1] + '」');
      b.addEventListener('click', function () {
        chooserEl.hidden = true;
        insertChar(it[1]);
      });
      chooserEl.appendChild(b);
    });
    chooserEl.hidden = false;
    var closeOnOutside = function (e) {
      if (!chooserEl.contains(e.target) && e.target !== keyEl) {
        chooserEl.hidden = true;
        document.removeEventListener('pointerdown', closeOnOutside, true);
      }
    };
    setTimeout(function () { document.addEventListener('pointerdown', closeOnOutside, true); }, 350);
  }

  function attachFlick(el, keyData) {
    el.classList.add('flick');
    el.appendChild(flickHintSpans(keyData));
    var sx = 0, sy = 0, longTimer = null, longFired = false, curDir = null, activeId = null;

    function dirChar(dir) {
      if (!dir) return keyData.main;
      return (keyData.v && keyData.v[dir]) || keyData.main;
    }
    function clearLong() { if (longTimer) { clearTimeout(longTimer); longTimer = null; } }

    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      activeId = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      sx = e.clientX; sy = e.clientY; curDir = null; longFired = false;
      el.classList.add('pressed');
      showPreview(el, keyData.main, 0, 0);
      clearLong();
      longTimer = setTimeout(function () {
        longFired = true;
        hidePreview();
        el.classList.remove('pressed');
        openChooser(keyData, el);
      }, 480);
    });
    el.addEventListener('pointermove', function (e) {
      if (e.pointerId !== activeId || longFired) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.hypot(dx, dy) < 22) { curDir = null; showPreview(el, keyData.main, 0, 0); return; }
      curDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      el.classList.remove('pressed');
      showPreview(el, dirChar(curDir), dx, dy);
    });
    function finish(e, cancel) {
      if (e.pointerId !== activeId) return;
      activeId = null;
      clearLong();
      el.classList.remove('pressed');
      hidePreview();
      if (cancel || longFired) return;
      insertChar(dirChar(curDir));
    }
    el.addEventListener('pointerup', function (e) { finish(e, false); });
    el.addEventListener('pointercancel', function (e) { finish(e, true); });
    el.addEventListener('click', function (e) { if (e.detail === 0) insertChar(keyData.main); });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ---------- 共通下段（スペース/削除/検索） ---------- */
  function bottomRow(extraKeys) {
    var row = document.createElement('div');
    row.className = 'kb-row';
    (extraKeys || []).forEach(function (k) { row.appendChild(k); });
    row.appendChild(makeKey('␣ スペース', {
      cls: 'space', aria: 'スペース',
      onPress: function () { insertChar(' '); }
    }));
    row.appendChild(makeKey('⌫', {
      cls: 'action', aria: '1文字削除（長押しで連続削除）',
      onPress: function () { if (handlers.backspace) handlers.backspace(); },
      repeat: true
    }));
    row.appendChild(makeKey('検索 ↵', {
      cls: 'search-key', aria: '検索する',
      onPress: function () { if (handlers.submit) handlers.submit(); }
    }));
    return row;
  }

  function punctKeys(chars) {
    return chars.map(function (c) {
      return makeKey(c, { onPress: function () { insertChar(c); } });
    });
  }

  function dakutenKey(fontSize) {
    return makeKey('゛゜', {
      aria: '直前の文字に濁点・半濁点をつける',
      fontSize: fontSize,
      onPress: function () {
        if (handlers.transformLast) handlers.transformLast(applyDakuten);
      }
    });
  }
  function smallKey(fontSize) {
    return makeKey('小', {
      aria: '直前の文字を小書きにする',
      fontSize: fontSize,
      onPress: function () {
        if (handlers.transformLast) handlers.transformLast(applySmall);
      }
    });
  }

  /* ---------- レイアウト描画 ---------- */
  function renderFlick() {
    FLICK_ROWS.forEach(function (rowData) {
      var row = document.createElement('div');
      row.className = 'kb-row';
      rowData.forEach(function (k) {
        if (k.special === 'dakuten') row.appendChild(dakutenKey());
        else if (k.special === 'small') row.appendChild(smallKey());
        else {
          var key = makeKey(k.main, { flick: k, aria: k.main + '行（フリック入力）' });
          row.appendChild(key);
        }
      });
      kbEl.appendChild(row);
    });
    kbEl.appendChild(bottomRow(punctKeys(['、', '。'])));
  }

  function renderKana() {
    KANA_ROWS.forEach(function (rowData) {
      var row = document.createElement('div');
      row.className = 'kb-row';
      rowData.forEach(function (ch) {
        if (!ch) { var sp = document.createElement('span'); sp.className = 'key'; sp.style.visibility = 'hidden'; sp.setAttribute('aria-hidden', 'true'); row.appendChild(sp); return; }
        if (ch === '゛゜S') { row.appendChild(dakutenKey('1rem')); return; }
        if (ch === '小S') { row.appendChild(smallKey('1rem')); return; }
        row.appendChild(makeKey(ch, { fontSize: '1.05rem', onPress: (function (c) { return function () { insertChar(c); }; })(ch) }));
      });
      kbEl.appendChild(row);
    });
    kbEl.appendChild(bottomRow([]));
  }

  function renderAbc() {
    var upper = shiftMode > 0;
    ABC_ROWS.forEach(function (rowData, ri) {
      var row = document.createElement('div');
      row.className = 'kb-row';
      if (ri === 2) {
        var shift = makeKey(shiftMode === 2 ? '⬆' : '↑', {
          cls: 'action' + (shiftMode ? ' shift-on' : ''),
          aria: shiftMode === 2 ? '大文字固定を解除' : (shiftMode === 1 ? '大文字（次で解除）' : '大文字にする'),
          onPress: function () {
            shiftMode = (shiftMode + 1) % 3;
            render();
          }
        });
        row.appendChild(shift);
      }
      rowData.forEach(function (ch) {
        var label = upper ? ch.toUpperCase() : ch;
        row.appendChild(makeKey(label, {
          aria: label,
          onPress: (function (c) {
            return function () {
              insertChar(c);
              if (shiftMode === 1) { shiftMode = 0; render(); }
            };
          })(label)
        }));
      });
      if (ri === 2) {
        row.appendChild(makeKey('？', { onPress: function () { insertChar('?'); } }));
      }
      kbEl.appendChild(row);
    });
    kbEl.appendChild(bottomRow(punctKeys(['.', ','])));
  }

  function renderSymbols() {
    SYMBOL_ROWS.forEach(function (rowData) {
      var row = document.createElement('div');
      row.className = 'kb-row';
      rowData.forEach(function (ch) {
        row.appendChild(makeKey(ch, {
          fontSize: '1.05rem',
          onPress: (function (c) { return function () { insertChar(c); }; })(ch)
        }));
      });
      kbEl.appendChild(row);
    });
    var extra = punctKeys(['、', '。']);
    extra.push(dakutenKey('1rem'));
    extra.push(smallKey('1rem'));
    kbEl.appendChild(bottomRow(extra));
  }

  function render() {
    if (!kbEl) return;
    kbEl.innerHTML = '';
    hidePreview();
    if (chooserEl) chooserEl.hidden = true;
    if (layout === 'flick') renderFlick();
    else if (layout === 'kana') renderKana();
    else if (layout === 'abc') renderAbc();
    else renderSymbols();
  }

  function setLayout(next) {
    layout = next;
    document.querySelectorAll('.layout-tabs button').forEach(function (b) {
      var on = b.getAttribute('data-layout') === next;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (helpEl && HELP_TEXTS[next]) helpEl.innerHTML = HELP_TEXTS[next];
    render();
  }

  function init(h) {
    handlers = h || {};
    kbEl = document.getElementById('keyboard');
    wrapEl = document.getElementById('keyboardWrap');
    previewEl = document.getElementById('flickPreview');
    chooserEl = document.getElementById('flickChooser');
    helpEl = document.getElementById('kbHelp');
    document.querySelectorAll('.layout-tabs button').forEach(function (b) {
      b.addEventListener('click', function () { setLayout(b.getAttribute('data-layout')); });
      if (b.getAttribute('data-layout') === layout) b.classList.add('active');
    });
    setLayout(layout);
  }

  window.JibunKeyKeyboard = { init: init, setLayout: setLayout };
})();
