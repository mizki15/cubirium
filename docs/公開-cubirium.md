# Cubirium を別のサイトとして公開する（Cloudflare Workers）

今の版のサイトとは別の Worker（名前 `cubirium`）として、Cubirium（kai.html・src/kai/）だけを公開する。

## 手元から公開する

1. 初めての時だけ、Cloudflare にログインする：`npx wrangler login`（ブラウザが開く）
2. `npm run deploy:cubirium`
   - `npm run build:cubirium`（型チェック → `dist-cubirium` にビルド。入口は `index.html`）の後、`wrangler.cubirium.jsonc` で公開する
   - 公開先は `https://cubirium.<アカウントのサブドメイン>.workers.dev`

公開前の確認は `npm run build:cubirium` の後に `npm run preview:cubirium`（http://localhost:5178/）。

## GitHub に push した時に自動で公開する（Workers Builds）

Cloudflare のダッシュボードで Worker を作り、このリポジトリをつなぐ。

- ビルドのコマンド：`npm run build:cubirium`
- 公開のコマンド：`npx wrangler deploy -c wrangler.cubirium.jsonc`

## 自分のドメインで出す

ダッシュボードの Worker の「設定 → ドメインとルート」でカスタムドメインを足す（例：`cubirium.example.com`）。

## メモ

- 保存（localStorage）はサイトごとに別。今の版のサイトの /kai.html で遊んだ箱庭は、メニューの「書き出す」→ 新しいサイトで「読み込む」で移せる
- サービスワーカー（public/kai-sw.js）は、このサイトではサイト全体を受け持つ（今の版のサイトでは /kai〜 だけ）
