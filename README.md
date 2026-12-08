# Fractal Explorer

WebGL と Double-Single（擬似 64bit / 約 48bit 仮数部）演算により、**マンデルブロ集合**と**ジュリア集合**をリアルタイム・ディープズームで探索できるインタラクティブな Web アプリケーションです。

- **公開 URL**: https://mandelbrot-explorer-b7701.web.app

---

## 主な機能

- **WebGL + Double-Single ディープズーム描画**
  - 32bit float 2 本を組み合わせた Double-Single 演算により、ズーム倍率に応じた高精度なリアルタイム描画を実現（`scale` 下限 `1e-13`）。
  - 最大反復回数 `2500` まで対応し、拡大率に応じた自動調整（Auto）とスライダーによる手動設定を切り替え可能。
- **マンデルブロ × ジュリア分割ビュー**
  - PC では横分割、モバイルでは縦分割で両集合を並べて表示。
  - 中央のディバイダーをドラッグして表示比率を自由に調整でき、ダブルクリックで `50:50` にリセット可能。
- **直感的な探索・ピン微調整**
  - ドラッグで視点移動、ホイール／ピンチ操作でカーソル位置を基準にズーム。
  - マンデルブロ上のクリック、十字ピンのドラッグ、または「ホバー追従」モードでジュリア定数 `c` をリアルタイム更新。
  - キーボードの矢印キーで現在の拡大率に連動した繊細な `c` 微調整に対応（`Shift + 矢印` でさらに細かい超微細調整）。
- **境界自動探索（Auto-Wander）**
  - 現在表示中のマンデルブロ集合の境界に沿って、ジュリア定数 `c` を自動で辿りながら変化を鑑賞可能（速度調整スライダー付き）。
- **プリセット & お気に入り保存**
  - **名所スポット（5 種）**・**有名ジュリア集合（5 種）**をプルダウンからワンクリックで遷移（滑らかなズームアニメーション付き）。
  - **お気に入り（最大 50 件）**をブラウザの `localStorage` に保存し、座標・倍率・ジュリア定数 `c`・カラーパレット・反復設定を丸ごと復元可能（名前未入力時の自動命名、再移動ボタン、2 段階確認付き削除に対応）。
- **カラーパレット**
  - コサイン補間による 6 種類のパレット（Cosmic Blue / Solar Flare / Electric Aurora / Deep Ocean / Neon Prism / Monochrome Silver）を搭載。Mandelbrot と Julia の同期・個別設定が可能。
- **書き出し・共有・PWA 対応**
  - 現在の描画を PNG 画像として保存（分割表示時は合成出力、モバイルでは Web Share API 共有にも対応）。
  - URL ハッシュ（`#re=...&im=...`）による状態共有と、Service Worker によるオフラインキャッシュ／ホーム画面追加（PWA）に対応。

---

## 操作方法・キーボードショートカット

### マウス / タッチ操作

| 操作 | 動作 |
| --- | --- |
| ドラッグ | マンデルブロ / ジュリアビューの平行移動 |
| ホイール / ピンチ | カーソル／ピンチ中心を基準に拡大・縮小 |
| マンデルブロ上をクリック / タップ | ジュリア定数 `c` を選択（分割表示時） |
| 十字ピンをドラッグ | ジュリア定数 `c` を連続変更 |
| 分割線をドラッグ / ダブルクリック | 分割比率の変更 / `50:50` リセット |

### キーボードショートカット

| キー | 動作 |
| --- | --- |
| `A` | 境界自動探索の ON / OFF |
| `R` | マンデルブロ集合の視点を初期状態にリセット |
| `J` | Julia 分割表示の ON / OFF |
| `S` | PNG 画像の保存 |
| `H` | 座標・情報 HUD の表示切替 |
| `+` / `-` | マンデルブロ集合の拡大 / 縮小 |
| `↑` `↓` `←` `→` | 十字ピン（`c`）の微調整（画面上 約 `1px` 相当） |
| `Shift` + `↑` `↓` `←` `→` | 十字ピン（`c`）の超微細調整（画面上 約 `0.15px` 相当） |
| `Esc` | 非表示中の HUD を再表示 |

---

## 技術スタック

- **フレームワーク**: Next.js 15（Static Export `output: 'export'`）, React 19, TypeScript 5
- **スタイリング / UI**: Tailwind CSS v4, Lucide React
- **グラフィックス**: WebGL（カスタム GLSL フラグメントシェーダー + Double-Single 演算）
- **PWA / ホスティング**: Custom Service Worker（`scripts/generate-sw.mjs`）, Web App Manifest, Firebase Hosting

---

## プロジェクト構成

```text
.
├── public/                     # PWA マニフェスト・ファビコン・各種アイコン
├── scripts/
│   ├── generate-icons.mjs      # アプリアイコン生成スクリプト
│   └── generate-sw.mjs         # ビルド出力から Service Worker (out/sw.js) を生成
├── src/
│   ├── app/                    # Next.js App Router (layout, page, globals.css)
│   ├── components/             # UI コンポーネント (FractalExplorer, ControlPanel, TopToolbar など)
│   ├── constants/              # カラーパレット定義・プリセット座標定義
│   ├── hooks/                  # WebGL 描画ループ・マウス/タッチジェスチャー制御
│   ├── shaders/                # GLSL 頂点・フラグメントシェーダー
│   ├── types/                  # TypeScript 型定義
│   └── utils/                  # Double-Single 変換, 境界自動探索, URL ハッシュ, localStorage 保存
├── firebase.json               # Firebase Hosting 設定 (out/ を公開)
└── next.config.ts              # Next.js 静的エクスポート設定
```

---

## 開発・ビルド・デプロイ

```bash
# 依存関係のインストール
npm install

# 開発サーバーの起動
npm run dev

# 型チェック
npm run typecheck

# 本番ビルド（out/ 静的出力 + Service Worker 生成）
npm run build

# Firebase Hosting への本番デプロイ
npm run deploy

# PWA アイコンの再生成
npm run icons
```
