# JibunKey Search — 独立キーボード検索エンジン

GboardなどのOSキーボードに頼らず、**サイト内の独立キーボードだけで入力して検索できる**検索エンジン（静的サイト）です。

🔗 デモ（GitHub Pages）: https://tokyo10104184.github.io/independent-keyboard-search/

## 特徴

### 独立キーボード（OSキーボードを呼ばない）
- 検索欄に `inputmode="none"` を指定し、スマホの仮想キーボード（Gboard等）を抑止。ページ内のキーボードがカーソル位置に直接文字を挿入します
- 端末・OS・入力アプリに依存しないので、どの環境でも同じ操作感。ホーム画面に追加（PWA manifest同梱）すればアプリとしても使えます
- 物理キーボード／Bluetoothキーボードはそのまま動作します
- 「OSキーボードを出さない」のチェックを外せば、従来どおりOSキーボードも使えます

### 4つのキーボードレイアウト
| レイアウト | 内容 |
|---|---|
| フリック | タップ=真ん中／上下左右フリック／長押しで候補一覧。指を離す前に文字がプレビュー表示されます |
| かな | 五十音順タップ入力 |
| ABC | 英語QWERTY（大文字は「次だけ」と「固定」の2段） |
| 123・記号 | 数字・記号・句読点 |

共通機能: カーソル位置挿入、削除（長押し連打）、゛゜（濁点・半濁点：か→が→…、は→ば→ぱ）、小（小書き変換：つ→っ、や→ゃ）、スペース、検索キー、キーボードのサイズ（小/中/大）と開閉。

### 検索機能
- **Wikipedia日本語版 / 英語版**（MediaWiki API、`origin=*` でCORS対応）をサイト内で表示（サムネイル・概要付き）
- **DuckDuckGo Instant Answer** をカード表示
- **外部検索リンク**: DuckDuckGo / Google / Bing / Yahoo! JAPAN / Wikipedia検索 へワンクリック
- 入力中の**サジェスト**（Wikipedia OpenSearch）、最近の検索履歴（端末内 localStorage のみ）、`?q=` のURL共有対応
- APIキー不要・ビルド不要・外部ライブラリ不使用（素のHTML/CSS/JSのみ）

## 使い方（フリック）
- キーを**タップ** → 真ん中の文字（あ行なら「あ」）
- キーを**上下左右にフリック** → その方向の文字（あ→い→う→え→お）
- キーを**長押し** → 候補一覧から選ぶ（PCのマウスでも入力可能）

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
keyboard.js  独立キーボード本体（フリック/かな/ABC/記号、濁点・小書き変換）
app.js       検索API・サジェスト・履歴・入力欄制御
icon.svg / manifest.webmanifest   PWA用アイコン・マニフェスト
```

## プライバシー
トラッキングなし。検索ワードは検索先APIへの問い合わせ以外に送信されず、履歴はブラウザ内（localStorage）だけに保存されます。「履歴を消す」で削除できます。

## ライセンス
MIT License（[LICENSE](LICENSE) 参照）
