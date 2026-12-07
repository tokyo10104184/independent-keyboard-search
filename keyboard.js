/* 独立キーボード本体。
   OSキーボード(Gboard等)には一切依存せず、ポインタ操作だけで
   検索欄へ文字を挿入する。
   ABCレイアウトではローマ字→かな変換（ワープロローマ字入力）が可能。
   例: neko → ねこ / kyou → きょう / gakkou → がっこう */
(function () {
  'use strict';

  var handlers = {};
  var layout = 'abc'; // 既定は英語キーボード（ローマ字変換つき）
  var shiftMode = 0; // 0=小文字, 1=次だけ大文字, 2=固定
  var romajiMode = true; // ローマ字変換ON/OFF
  var romajiBuffer = ''; // 変換中のローマ字（部分一致で保留中）
  var kbEl, previewEl, helpEl, romajiToggleEl;

  var ROMAJI_PREF_KEY = 'jibunkey:romaji';

  /* ---------- ローマ字→かな変換テーブル ---------- */
  // 母音 a i u e o 順に並べる（プレビュー候補の並び用）
  var ROMAJI = {
    // 4文字・特殊
    'tchi': 'っち',
    // 3文字
    'kya': 'きゃ', 'kyi': 'きぃ', 'kyu': 'きゅ', 'kyo': 'きょ', 'kye': 'きぇ',
    'sha': 'しゃ', 'shi': 'し', 'shu': 'しゅ', 'she': 'しぇ', 'sho': 'しょ',
    'sya': 'しゃ', 'syu': 'しゅ', 'syo': 'しょ',
    'cha': 'ちゃ', 'chi': 'ち', 'chu': 'ちゅ', 'che': 'ちぇ', 'cho': 'ちょ',
    'tya': 'ちゃ', 'tyi': 'ちぃ', 'tyu': 'ちゅ', 'tyo': 'ちょ',
    'cya': 'ちゃ', 'cyu': 'ちゅ', 'cyo': 'ちょ',
    'nya': 'にゃ', 'nyu': 'にゅ', 'nyo': 'にょ',
    'hya': 'ひゃ', 'hyu': 'ひゅ', 'hyo': 'ひょ',
    'mya': 'みゃ', 'myu': 'みゅ', 'myo': 'みょ',
    'rya': 'りゃ', 'ryu': 'りゅ', 'ryo': 'りょ',
    'gya': 'ぎゃ', 'gyu': 'ぎゅ', 'gyo': 'ぎょ',
    'jya': 'じゃ', 'jyu': 'じゅ', 'jyo': 'じょ',
    'zya': 'じゃ', 'zyu': 'じゅ', 'zyo': 'じょ',
    'dya': 'ぢゃ', 'dyu': 'ぢゅ', 'dyo': 'ぢょ',
    'bya': 'びゃ', 'byu': 'びゅ', 'byo': 'びょ',
    'pya': 'ぴゃ', 'pyu': 'ぴゅ', 'pyo': 'ぴょ',
    'tsu': 'つ', 'tse': 'つぇ',
    'fwa': 'ふぁ', 'fwi': 'ふぃ', 'fwu': 'ふ', 'fwe': 'ふぇ', 'fwo': 'ふぉ',
    'lya': 'ゃ', 'lyu': 'ゅ', 'lyo': 'ょ',
    'xya': 'ゃ', 'xyu': 'ゅ', 'xyo': 'ょ',
    'ltu': 'っ', 'xtu': 'っ'
    // 2文字以下は下の表で定義
  };
  var ROMAJI2 = {
    'ka': 'か', 'ki': 'き', 'ku': 'く', 'ke': 'け', 'ko': 'こ',
    'sa': 'さ', 'si': 'し', 'su': 'す', 'se': 'せ', 'so': 'そ',
    'ta': 'た', 'ti': 'ち', 'tu': 'つ', 'te': 'て', 'to': 'と',
    'na': 'な', 'ni': 'に', 'nu': 'ぬ', 'ne': 'ね', 'no': 'の',
    'ha': 'は', 'hi': 'ひ', 'hu': 'ふ', 'he': 'へ', 'ho': 'ほ',
    'ma': 'ま', 'mi': 'み', 'mu': 'む', 'me': 'め', 'mo': 'も',
    'ya': 'や', 'yi': 'いぃ', 'yu': 'ゆ', 'ye': 'いぇ', 'yo': 'よ',
    'ra': 'ら', 'ri': 'り', 'ru': 'る', 're': 'れ', 'ro': 'ろ',
    'wa': 'わ', 'wi': 'うぃ', 'wu': 'う', 'we': 'うぇ', 'wo': 'を',
    'ga': 'が', 'gi': 'ぎ', 'gu': 'ぐ', 'ge': 'げ', 'go': 'ご',
    'za': 'ざ', 'zi': 'じ', 'zu': 'ず', 'ze': 'ぜ', 'zo': 'ぞ',
    'da': 'だ', 'di': 'ぢ', 'du': 'づ', 'de': 'で', 'do': 'ど',
    'ba': 'ば', 'bi': 'び', 'bu': 'ぶ', 'be': 'べ', 'bo': 'ぼ',
    'pa': 'ぱ', 'pi': 'ぴ', 'pu': 'ぷ', 'pe': 'ぺ', 'po': 'ぽ',
    'ja': 'じゃ', 'ji': 'じ', 'ju': 'じゅ', 'je': 'じぇ', 'jo': 'じょ',
    'fa': 'ふぁ', 'fi': 'ふぃ', 'fu': 'ふ', 'fe': 'ふぇ', 'fo': 'ふぉ',
    'va': 'ゔぁ', 'vi': 'ゔぃ', 'vu': 'ゔ', 've': 'ゔぇ', 'vo': 'ゔぉ',
    'la': 'ぁ', 'li': 'ぃ', 'lu': 'ぅ', 'le': 'ぇ', 'lo': 'ぉ',
    'xa': 'ぁ', 'xi': 'ぃ', 'xu': 'ぅ', 'xe': 'ぇ', 'xo': 'ぉ'
  };
  var ROMAJI1 = { 'a': 'あ', 'i': 'い', 'u': 'う', 'e': 'え', 'o': 'お' };
  for (var k3 in ROMAJI) { /* 3文字以上テーブル */ }
  var ROMAJI_KEYS = Object.keys(ROMAJI).concat(Object.keys(ROMAJI2));

  function isPrefixOfKey(s) {
    for (var i = 0; i < ROMAJI_KEYS.length; i++) {
      if (ROMAJI_KEYS[i].length > s.length && ROMAJI_KEYS[i].indexOf(s) === 0) return true;
    }
    return false;
  }

  /* ローマ字列をかなへ変換する。
     final=false: 途中で終わる不完全な綴りは pending に残す（変換中）。
     final=true : 残りを確定する（n→ん、変換できない文字はそのまま）。 */
  function convertRomaji(s, final) {
    var out = '';
    var i = 0;
    var CONSONANTS = 'bcdfghjklmpqrstvwxyz';
    while (i < s.length) {
      var rest = s.slice(i);

      // 「ん」の処理: n の次が子音・終端(確定時)・n のとき
      if (rest.charAt(0) === 'n') {
        if (rest.length === 1) {
          if (final) { out += 'ん'; i += 1; continue; }
          break; // な行かんか保留
        }
        var nxt = rest.charAt(1);
        if (nxt === 'n' || (CONSONANTS.indexOf(nxt) !== -1 && nxt !== 'y')) {
          out += 'ん'; i += 1; continue;
        }
        // 母音 or y の場合は na / nya 等として下で処理
      }

      // 促音「っ」: 同じ子音の重なり（kk→っk, tch→…は tchi 表で対応）
      if (rest.length >= 2 && rest.charAt(0) === rest.charAt(1) &&
          CONSONANTS.indexOf(rest.charAt(0)) !== -1 && rest.charAt(0) !== 'n') {
        out += 'っ'; i += 1; continue;
      }

      // 最長一致（4→3→2→1文字）
      var matched = null, mlen = 0;
      var lens = [3, 2, 1];
      if (rest.length >= 4 && ROMAJI[rest.slice(0, 4)]) { matched = ROMAJI[rest.slice(0, 4)]; mlen = 4; }
      if (!matched) {
        for (var li = 0; li < lens.length; li++) {
          var L = lens[li];
          if (rest.length < L) continue;
          var cand = rest.slice(0, L);
          var hit = L === 3 ? ROMAJI[cand] : (L === 2 ? ROMAJI2[cand] : ROMAJI1[cand]);
          if (hit) { matched = hit; mlen = L; break; }
        }
      }
      if (matched) { out += matched; i += mlen; continue; }

      // 変換できない残り
      if (!final && (isPrefixOfKey(rest) || rest.length === 1)) {
        break; // 次の文字で決まるので保留（k, ky, sh, n, tchi途中 など）
      }
      // 子音+子音など、ローマ字として成立しない並びは1文字ずつ素通し（英語フォールバック）
      out += rest.charAt(0);
      i += 1;
    }
    return { out: out, pending: s.slice(i) };
  }

  function romajiCandidates(pending) {
    if (!pending) return '';
    if (pending === 'n') return 'ん / な行';
    var found = [];
    var all = {};
    for (var b in ROMAJI2) all[b] = ROMAJI2[b];
    for (var a in ROMAJI) all[a] = ROMAJI[a];
    for (var key in all) {
      if (key.indexOf(pending) === 0 && key.length > pending.length) found.push(all[key]);
      if (found.length >= 4) break;
    }
    return found.join('・');
  }

  /* ---------- 濁点・小書き変換（かなレイアウト用） ---------- */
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
    kana: 'かな：五十音順のタップ入力。「゛゜」で濁点、「小」で小書き（っ・ゃ等）に変換できます。',
    abc: 'ABC・ローマ字：<strong>neko → ねこ</strong> のようにローマ字で日本語が打てます（kyou→きょう、gakkou→がっこう）。英語をそのまま打ちたいときは「ローマ字変換OFF」。<strong>↑</strong>で英大文字。',
    '123': '123・記号：数字と記号の一覧です。'
  };

  /* ---------- 基本挿入 ---------- */
  function insertChar(ch) {
    if (handlers.insert) handlers.insert(ch);
  }
  // 変換中ローマ字を確定してから挿入する版（記号・かなキー用）
  function insertWithFlush(ch) {
    flushRomaji();
    insertChar(ch);
  }

  function updatePreview() {
    if (!previewEl) return;
    if (!romajiMode || !romajiBuffer) { previewEl.hidden = true; previewEl.innerHTML = ''; return; }
    var cand = romajiCandidates(romajiBuffer);
    previewEl.innerHTML = '';
    var s1 = document.createElement('span');
    s1.textContent = '変換中：';
    var b = document.createElement('b');
    b.textContent = romajiBuffer;
    var s2 = document.createElement('span');
    s2.textContent = cand ? ' → ' + cand + ' …' : ' …';
    previewEl.appendChild(s1);
    previewEl.appendChild(b);
    previewEl.appendChild(s2);
    previewEl.hidden = false;
  }

  /* ローマ字1文字を入力する（画面キーボード・物理キーボード共通） */
  function feedRomaji(letter) {
    romajiBuffer += letter.toLowerCase();
    var r = convertRomaji(romajiBuffer, false);
    romajiBuffer = r.pending;
    if (r.out) insertChar(r.out);
    updatePreview();
  }

  /* 変換中のローマ字を確定する。n→ん、それ以外は残った綴りをそのまま入れる */
  function flushRomaji() {
    if (!romajiBuffer) return;
    var r = convertRomaji(romajiBuffer, true);
    romajiBuffer = '';
    updatePreview();
    if (r.out) insertChar(r.out);
  }

  function handleBackspace() {
    if (romajiMode && romajiBuffer) {
      romajiBuffer = romajiBuffer.slice(0, -1);
      updatePreview();
    } else if (handlers.backspace) {
      handlers.backspace();
    }
  }

  function handleSpace() {
    flushRomaji();
    insertChar(' ');
  }

  /* ---------- ローマ字変換ON/OFF ---------- */
  function applyRomajiMode(on, save) {
    if (!on) flushRomaji();
    romajiMode = on;
    if (romajiToggleEl) {
      romajiToggleEl.textContent = on ? 'あ ローマ字変換 ON' : 'ABC ローマ字変換 OFF';
      romajiToggleEl.setAttribute('aria-pressed', on ? 'true' : 'false');
      romajiToggleEl.classList.toggle('on', on);
      romajiToggleEl.setAttribute('aria-label', on ? 'ローマ字変換を切る（英語をそのまま打つ）' : 'ローマ字変換を入れる（neko→ねこ）');
    }
    updatePreview();
    if (save) {
      try { localStorage.setItem(ROMAJI_PREF_KEY, on ? '1' : '0'); } catch (e) {}
    }
  }

  /* ---------- キー生成 ---------- */
  function makeKey(label, opts) {
    opts = opts || {};
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'key' + (opts.cls ? ' ' + opts.cls : '');
    b.textContent = label;
    if (opts.aria) b.setAttribute('aria-label', opts.aria);
    if (opts.fontSize) b.style.fontSize = opts.fontSize;
    if (opts.onPress) attachPress(b, opts.onPress, opts.repeat);
    return b;
  }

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

  /* ---------- 共通下段（スペース/削除/検索） ---------- */
  function bottomRow(extraKeys) {
    var row = document.createElement('div');
    row.className = 'kb-row';
    (extraKeys || []).forEach(function (k) { row.appendChild(k); });
    row.appendChild(makeKey('␣ スペース', {
      cls: 'space', aria: 'スペース（変換中は確定してからスペース）',
      onPress: handleSpace
    }));
    row.appendChild(makeKey('⌫', {
      cls: 'action', aria: '1文字削除（変換中はローマ字を1文字削除／長押しで連続削除）',
      onPress: handleBackspace,
      repeat: true
    }));
    row.appendChild(makeKey('検索 ↵', {
      cls: 'search-key', aria: '検索する',
      onPress: function () { flushRomaji(); if (handlers.submit) handlers.submit(); }
    }));
    return row;
  }

  function punctKeys(chars) {
    return chars.map(function (c) {
      return makeKey(c, { onPress: (function (ch) { return function () { insertWithFlush(ch); }; })(c) });
    });
  }

  function dakutenKey(fontSize) {
    return makeKey('゛゜', {
      aria: '直前の文字に濁点・半濁点をつける',
      fontSize: fontSize,
      onPress: function () {
        flushRomaji();
        if (handlers.transformLast) handlers.transformLast(applyDakuten);
      }
    });
  }
  function smallKey(fontSize) {
    return makeKey('小', {
      aria: '直前の文字を小書きにする',
      fontSize: fontSize,
      onPress: function () {
        flushRomaji();
        if (handlers.transformLast) handlers.transformLast(applySmall);
      }
    });
  }

  /* ---------- レイアウト描画 ---------- */
  function renderKana() {
    KANA_ROWS.forEach(function (rowData) {
      var row = document.createElement('div');
      row.className = 'kb-row';
      rowData.forEach(function (ch) {
        if (!ch) { var sp = document.createElement('span'); sp.className = 'key'; sp.style.visibility = 'hidden'; sp.setAttribute('aria-hidden', 'true'); row.appendChild(sp); return; }
        if (ch === '゛゜S') { row.appendChild(dakutenKey('1rem')); return; }
        if (ch === '小S') { row.appendChild(smallKey('1rem')); return; }
        row.appendChild(makeKey(ch, { fontSize: '1.05rem', onPress: (function (c) { return function () { insertWithFlush(c); }; })(ch) }));
      });
      kbEl.appendChild(row);
    });
    kbEl.appendChild(bottomRow([]));
  }

  function pressLetter(ch) {
    // ch: 表示ラベル（大文字モード時は大文字）
    if (romajiMode && shiftMode === 0) {
      feedRomaji(ch);
      return;
    }
    if (romajiMode && shiftMode > 0) {
      // シフト時は英語大文字として直接入れる
      flushRomaji();
      insertChar(ch.toUpperCase());
    } else {
      insertChar(shiftMode > 0 ? ch.toUpperCase() : ch);
    }
    if (shiftMode === 1) { shiftMode = 0; render(); }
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
            flushRomaji();
            shiftMode = (shiftMode + 1) % 3;
            render();
          }
        });
        row.appendChild(shift);
      }
      rowData.forEach(function (ch) {
        var label = upper ? ch.toUpperCase() : ch;
        row.appendChild(makeKey(label, {
          aria: (romajiMode && !upper) ? ch + '（ローマ字変換）' : label,
          onPress: (function (c) { return function () { pressLetter(c); }; })(ch)
        }));
      });
      if (ri === 2) {
        row.appendChild(makeKey('？', { onPress: function () { insertWithFlush('?'); } }));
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
          onPress: (function (c) { return function () { insertWithFlush(c); }; })(ch)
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
    if (layout === 'kana') renderKana();
    else if (layout === '123') renderSymbols();
    else renderAbc();
    updatePreview();
  }

  function setLayout(next) {
    flushRomaji();
    layout = next;
    document.querySelectorAll('.layout-tabs button').forEach(function (b) {
      var on = b.getAttribute('data-layout') === next;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (helpEl && HELP_TEXTS[next]) helpEl.innerHTML = HELP_TEXTS[next];
    render();
  }

  /* ---------- 物理キーボードをローマ字変換に乗せる ---------- */
  function bindPhysicalKeyboard(inputEl) {
    if (!inputEl) return;
    inputEl.addEventListener('keydown', function (e) {
      if (!romajiMode) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        feedRomaji(e.key);
      } else if (e.key === 'Backspace') {
        if (romajiBuffer) { e.preventDefault(); handleBackspace(); }
      } else if (e.key === ' ') {
        if (romajiBuffer) { e.preventDefault(); handleSpace(); }
      } else if (e.key === 'Escape') {
        romajiBuffer = '';
        updatePreview();
      } else if (e.key.indexOf('Arrow') === 0 || e.key === 'Home' || e.key === 'End') {
        flushRomaji();
      }
    });
    // カーソル位置をタップで変えたら、変換中を確定させてから移動させる
    inputEl.addEventListener('pointerdown', function () { flushRomaji(); });
  }

  function init(h) {
    handlers = h || {};
    kbEl = document.getElementById('keyboard');
    previewEl = document.getElementById('romajiPreview');
    helpEl = document.getElementById('kbHelp');
    romajiToggleEl = document.getElementById('romajiToggle');

    var saved = null;
    try { saved = localStorage.getItem(ROMAJI_PREF_KEY); } catch (e) {}
    if (saved !== null) romajiMode = saved === '1';

    if (romajiToggleEl) {
      romajiToggleEl.addEventListener('click', function () {
        applyRomajiMode(!romajiMode, true);
        render();
      });
    }
    applyRomajiMode(romajiMode, false);

    document.querySelectorAll('.layout-tabs button').forEach(function (b) {
      b.addEventListener('click', function () { setLayout(b.getAttribute('data-layout')); });
      if (b.getAttribute('data-layout') === layout) b.classList.add('active');
    });

    bindPhysicalKeyboard(document.getElementById('q'));
    setLayout(layout);
  }

  var api = {
    init: init,
    setLayout: setLayout,
    flushRomaji: flushRomaji,
    isRomajiMode: function () { return romajiMode; },
    _convertRomaji: convertRomaji, // テスト用
    _feedSimulate: function (str) {
      var out = '', buf = '';
      for (var i = 0; i < str.length; i++) {
        buf += str[i].toLowerCase();
        var r = convertRomaji(buf, false);
        out += r.out; buf = r.pending;
      }
      var f = convertRomaji(buf, true);
      return out + f.out;
    }
  };
  if (typeof window !== 'undefined') window.JibunKeyKeyboard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
