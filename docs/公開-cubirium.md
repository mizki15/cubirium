# Cubirium を公開する（Cloudflare Workers）

[mizki15/cubirium](https://github.com/mizki15/cubirium) の Cubirium（`kai.html` → `src/kai/main.ts`）を、Worker `cubirium` の静的アセットとして公開する。

## 手元から公開する

1. 初めての時だけ、Cloudflare にログインする：`npx wrangler login`（ブラウザが開く）
2. `npm run deploy:cubirium`
   - `npm run build:cubirium`（型チェック → `dist-cubirium` にビルド。入口は `index.html`）の後、`wrangler.cubirium.jsonc` で公開する
   - 公開先は `https://cubirium.<アカウントのサブドメイン>.workers.dev`

公開前の確認は `npm run build` の後に `npm run preview`（http://localhost:5178/）。`build:cubirium` と `preview:cubirium` でも同じビルドとプレビューを実行できる。

## GitHub に push した時に自動で公開する（Workers Builds）

Cloudflare のダッシュボードで Worker を作り、GitHub の `mizki15/cubirium` をつなぐ。

- ビルドのコマンド：`npm run build:cubirium`
- 公開のコマンド：`npx wrangler deploy -c wrangler.cubirium.jsonc`

## 自分のドメインで出す

ダッシュボードの Worker の「設定 → ドメインとルート」でカスタムドメインを足す（例：`cubirium.example.com`）。

## メモ

- 保存（localStorage）はサイトごとに別。移行前の `/kai.html` で遊んだ箱庭は、メニューの「書き出す」で保存し、新しいサイトの「読み込む」で移せる
- サービスワーカー（`public/kai-sw.js`）はサイト全体を受け持つ
