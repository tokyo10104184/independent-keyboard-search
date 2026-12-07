# インディペンデントキーボードサーチ東京（Independent Keyboard Search Tokyo）

**インディペンデントキーボードサーチ東京**は、GboardなどのOSキーボードに頼らず、**サイト内の独立キーボードだけで入力して検索できる**検索エンジン（静的サイト）です。

🔗 デモ（GitHub Pages）: https://tokyo10104184.github.io/independent-keyboard-search/

## 特徴

### 独立キーボード（OSキーボードを呼ばない）
- 検索欄に `inputmode="none"` を指定し、スマホの仮想キーボード（Gboard等）を抑止。ページ内のキーボードがカーソル位置に直接文字を挿入します
- 端末・OS・入力アプリに依存しないので、どの環境でも同じ操作感。ホーム画面に追加（PWA manifest同梱）すればアプリとしても使えます
- 物理キーボード／Bluetoothキーボードはそのまま動作します
- 「OSキーボードを出さない」のチェックを外せば、従来どおりOSキーボードも使えます

### 3つのキーボードレイアウト
| レイアウト | 内容 |
|---|---|
| ABC・ローマ字（既定） | 英語QWERTY＋ローマ字→かな変換。`neko → ねこ`、`kyou → きょう`、`gakkou → がっこう`、`shinbun → しんぶん` のように日本語が打てます。変換中は「変換中：ky → きゃ・きゅ…」と表示され、⌫でローマ字1文字ずつ戻せます。英語をそのまま打ちたいときは「ローマ字変換OFF」（大文字は「↑」で次だけ／固定）。物理キーボードでも同じローマ字変換が効きます |
| かな | 五十音順タップ入力 |
| 123・記号 | 数字・記号・句読点 |

共通機能: カーソル位置挿入、削除（長押し連打／変換中はローマ字を削除）、゛゜（濁点・半濁点：か→が→…、は→ば→ぱ）、小（小書き変換：つ→っ、や→ゃ）、スペースで変換確定、検索キー、キーボードのサイズ（小/中/大）と開閉。

### 検索機能
- **Wikipedia日本語版 / 英語版**（MediaWiki API、`origin=*` でCORS対応）をサイト内で表示（サムネイル・概要付き）
- **DuckDuckGo Instant Answer** をカード表示
- **外部検索リンク**: DuckDuckGo / Google / Bing / Yahoo! JAPAN / Wikipedia検索 へワンクリック
- 入力中の**サジェスト**（Wikipedia OpenSearch）、最近の検索履歴（端末内 localStorage のみ）、`?q=` のURL共有対応
- APIキー不要・ビルド不要・外部ライブラリ不使用（素のHTML/CSS/JSのみ）
- 任意で **Web検索API（BYOK）** を設定可能：Exa / Google Custom Search / Brave（プロキシ経由）/ SearXNG の結果をサイト内で直接表示（下記参照）

## 使い方（ローマ字変換）
- 英語キーボードで `neko` と打つ → 「ねこ」
- `kyou` → 「きょう」、`gakkou` → 「がっこう」、`chotto` → 「ちょっと」、`sensei` → 「せんせい」
- 変換中の綴りはキーボード上に表示されます。スペース／検索／記号キーで確定し、`n` だけ残った場合は「ん」になります
- 英語の単語（Hello等）をそのまま入れたいときは「ローマ字変換OFF」に切り替え（設定は端末内に保存）

## Web検索APIで「完全独立」検索（BYOK）

GoogleやBingの公式検索APIは2026年時点で新規受付が終了しているため（Google Custom Search APIは既存顧客のみ・2027年1月終了予定、Bing Web Search APIは終了済み）、「運営者のキーを公開サイトに埋め込む」方式はできません（キーが漏れて全員分で無料枠が尽き、課金リスクも出ます）。代わりに、**利用者本人のキー・プロキシ・インスタンスを使うBYOK（Bring Your Own Key）方式**を実装しています。設定は検索パネルの「🔑 Web検索APIを設定する」から行い、キーはそのブラウザのlocalStorageにだけ保存されます（リポジトリやサーバーには送られません）。同じ検索結果は6時間キャッシュされ、無料枠を消費しません。

| プロバイダ | 無料枠（2026年12月時点） | ブラウザ直叩き | 備考 |
|---|---|---|---|
| Exa Search | Starterで月$10クレジット（検索 約$4〜7/1000件 ≒ 月1400〜2500件）、支払い方法不要 | ○（CORS対応を確認） | いちばん手軽 |
| Google Custom Search | 既存顧客のみ 無料100件/日（2027年1月終了予定） | ○ | 新規取得不可 |
| Brave Search | 月$5クレジット（$5/1000件 ≒ 1000件/月） | ×（CORSヘッダなし） | 下記のプロキシ経由で利用 |
| SearXNG | 自分のインスタンスなら無制限 | インスタンス設定次第 | `format=json`＋CORS有効化が必要 |

### Brave の完全独立検索（プロキシ / Cloudflare Worker無料枠）

Brave Search APIはCORSヘッダを返さないためブラウザから直接呼べません。同梱の [`proxy/worker.js`](proxy/worker.js) は、キーをサーバー側の秘密情報として保持して中継する小さなCloudflare Workersプロキシです（Workers無料枠で運用可能。同じ検索は6時間キャッシュ）。

1. Cloudflareダッシュボードで **Workers & Pages → Create → Worker** を作成し、`proxy/worker.js` の内容を貼り付けてデプロイ
2. **Settings → Variables and Secrets** に `BRAVE_API_KEY`（Secret）と `ALLOWED_ORIGIN`（例: `https://tokyo10104184.github.io`）を設定
3. 発行されたWorker URLを、インディペンデントキーボードサーチ東京の「Web検索APIを設定 → Brave Search（プロキシ経由）→ プロキシURL」に貼る

wranglerを使う場合: `npx wrangler secret put BRAVE_API_KEY` の後 `npx wrangler deploy proxy/worker.js`。

> プロキシのURLを公開してもキーはWorker側にしか存在しません。ただしプロキシ自体を公開すると他人の検索でBraveの無料枠（月≒1000件）を消費され得るため、個人利用では `ALLOWED_ORIGIN` を自分のサイトに限定してください。

## ローカルで動かす

静的ファイルだけなので、任意の静的サーバーで開けます。

```bash
git clone https://github.com/tokyo10104184/independent-keyboard-search.git
cd independent-keyboard-search
python3 -m http.server 8000
# http://localhost:8000 を開く
```

ビルド工程はありません。`index.html` / `style.css` / `keyboard.js` / `app.js` をそのまま配信できます。

## GitHub Pages で公開する

このリポジトリは `main` ブランチ直下が公開対象です。リポジトリの
**Settings → Pages → Source: Deploy from a branch → `main` / `(root)`** を選ぶと公開されます。

## ファイル構成

```
index.html   画面・検索欄・ヘルプ
style.css    デザイン（ダークモード対応）
keyboard.js  独立キーボード本体（ABC・ローマ字変換/かな/記号、濁点・小書き変換）
app.js       検索API・サジェスト・履歴・入力欄制御
icon.svg / manifest.webmanifest   PWA用アイコン・マニフェスト
proxy/worker.js  Brave用Cloudflare Workerプロキシ（任意・完全独立検索用）
```

## プライバシー
トラッキングなし。検索ワードは検索先APIへの問い合わせ以外に送信されず、履歴はブラウザ内（localStorage）だけに保存されます。「履歴を消す」で削除できます。

## ライセンス
MIT License（[LICENSE](LICENSE) 参照）
