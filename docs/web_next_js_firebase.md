# Mandelbrot & Julia Set Explorer Webアプリケーション 要件定義・設計仕様書（Next.js App Router + Firebase Hosting版）

---

## 1. プロジェクト概要（Project Overview）

### 1.1 プロダクト名
**Fractal Explorer（マンデルブロ & ジュリア集合 インタラクティブ・ビューア）**

### 1.2 目的・背景
複素力学系の代表的なフラクタル図形である「マンデルブロ集合」と「ジュリア集合」の数学的関係性（マンデルブロ集合上の点 $c$ がジュリア集合の形状・連結性を決定すること）を、専門知識がないユーザーでも直感的な操作（タップ・ドラッグ・ズーム）で体験・鑑賞・共有できるWebアプリケーションを **Next.js (App Router)** で構築し、**Firebase Hosting** 上に静的配信する。

### 1.3 ターゲットユーザー
* 数学・フラクタル幾何学・カオス理論に興味がある学生・研究者・教育者
* ジェネレーティブアートや美しいビジュアルの探索・壁紙作成を楽しみたい一般ユーザー

### 1.4 技術選定（Next.js + Firebase 推奨スタック）
* **フレームワーク**: Next.js 14 / 15+（App Router, TypeScript, Static Export `output: 'export'`）
* **スタイリング**: Tailwind CSS + `lucide-react`
* **フォント**: `next/font/google`（`Inter`, `JetBrains_Mono`, `Noto_Sans_JP`）
* **描画エンジン**: WebGL 1.0 / 2.0（カスタムGLSLフラグメントシェーダーによるGPU並列演算）
* **状態管理**: React Hooks（`useRef` による60fps描画ループ管理 + `useState` によるUI同期）
* **ホスティング**: Firebase Hosting（静的アセット配信 / 無料の Spark プランで運用可能）

---

## 2. 機能要件（Functional Requirements）

### 2.1 コア描画機能（FR-01）
| ID | 機能名 | 詳細仕様 | 優先度 |
| :--- | :--- | :--- | :--- |
| FR-01-1 | マンデルブロ集合描画 | 漸化式 $z_{n+1} = z_n^2 + c$（初期値 $z_0 = 0$、$c$ は画面上の複素平面座標）をGPUシェーダーでリアルタイム描画する。 | 必須 |
| FR-01-2 | ジュリア集合描画 | 漸化式 $z_{n+1} = z_n^2 + c$（初期値 $z_0$ は画面上の複素平面座標、$c$ はマンデルブロ集合上で選択された定数）を描画する。 | 必須 |
| FR-01-3 | 高精度ズーム演算 | 通常の32bit浮動小数点（float）では約 $10^5$ 倍でピクセル化（精度限界）が発生するため、シェーダー内で **Double-Single（擬似64bit）演算** を実装し、約 $10^{13}$ 倍までのディープズームに対応する。 | 必須 |
| FR-01-4 | スムースカラーリング | 発散判定半径を大きく取り（例: $|z|^2 > 256.0$）、連続脱出時間アルゴリズム（$\nu = n + 1 - \log_2(\log_2|z_n|)$）を用いて等高線状の縞模様（バンディング）を除去する。 | 必須 |
| FR-01-5 | 高速化最適化 | マンデルブロ集合の主カージオイド（ハート型領域）および第2周期円板（左側の円）の内部判定をシェーダー冒頭で行い、発散しない内部ピクセルのループ計算をスキップする。 | 推奨 |

### 2.2 インタラクション・操作機能（FR-02）
| ID | 機能名 | 詳細仕様 | 優先度 |
| :--- | :--- | :--- | :--- |
| FR-02-1 | パン（移動）・ズーム | **PC**: マウスドラッグで移動、マウスホイールでカーソル位置を中心にズームイン/アウト、ダブルクリックで3倍スムーズズーム。<br>**モバイル/タブレット**: 1本指ドラッグで移動、2本指ピンチイン/アウトでズーム。 | 必須 |
| FR-02-2 | タップ/クリックによるジュリア集合連動 | マンデルブロ集合上の任意の点をクリック/タップすると、その座標を定数 $c$ としてジュリア集合を即座に更新する。 | 必須 |
| FR-02-3 | クロスヘアピンのドラッグ操作 | マンデルブロ平面上の現在選択中の $c$ 座標にマーカー（ピン）を表示し、ピンを直接ドラッグして連続的にジュリア集合をモーフィングさせる。 | 必須 |
| FR-02-4 | ホバー追従モード（ライブプレビュー） | トグルスイッチをONにすると、クリックせずマウスカーソルを動かすだけでジュリア集合がリアルタイムに追従変化する。 | 推奨 |
| FR-02-5 | ジュリア集合側の独立操作 | ジュリア集合ビュー側でも独立してドラッグ移動・ズームイン/アウト・全体表示リセットが行える。 | 必須 |

### 2.3 カスタマイズ・探索支援機能（FR-03）
| ID | 機能名 | 詳細仕様 | 優先度 |
| :--- | :--- | :--- | :--- |
| FR-03-1 | カラーパレット切替 | 6種類以上のプリセットパレット（コサイン補間ベース）を切り替え可能にする。マンデルブロ側とジュリア側のパレット同期ON/OFFにも対応する。 | 必須 |
| FR-03-2 | 反復回数（精細度）制御 | 最大反復回数（100〜2500回）のスライダー調整、および拡大倍率に応じた「自動精細度調整（Auto Iterations）」を提供する。 | 必須 |
| FR-03-3 | 名所スポットプリセット | マンデルブロ集合の代表的名所（全体表示、シーホース・バレー、エレファント・バレー、トリプル・スパイラル、ミニブロット）へイージングアニメーション付きで移動できる。 | 必須 |
| FR-03-4 | 有名ジュリア集合プリセット | 代表的なジュリア集合（デンドライト、ドゥアディのウサギ、ジーゲル円板、サン・マルコ広場）の定数 $c$ をワンクリックで呼び出せる。 | 推奨 |

### 2.4 エクスポート・共有・UX機能（FR-04）
| ID | 機能名 | 詳細仕様 | 優先度 |
| :--- | :--- | :--- | :--- |
| FR-04-1 | 高解像度PNG画像保存 | 現在の描画状態をPNG画像としてダウンロードできる。分割表示時は左右（モバイルは上下）を結合した1枚の画像として出力する。 | 必須 |
| FR-04-2 | URLハッシュによる状態共有 | 中心座標（Re, Im）、拡大倍率、ジュリア定数 $c$、パレットIDをURLハッシュ（例: `#re=-0.74&im=0.13&scale=...`）に反映し、URLコピーで同じ景色を他者と共有できる。クライアントサイドの `window.location.hash` で完結させるため、静的ホスティング環境でも完全に動作する。 | 推奨 |
| FR-04-3 | 没入モード（UI非表示） | ボタンまたはショートカットキー（`H`）で全UIオーバーレイを非表示にし、フラクタルアートのみを全画面鑑賞できる。 | 推奨 |
| FR-04-4 | キーボードショートカット | `R`（リセット）、`J`（ジュリア分割表示切替）、`S`（画像保存）、`H`（UI表示切替）、`+`/`-`（ズーム）に対応する。 | 任意 |

---

## 3. 非機能要件・Next.js固有の考慮事項（Non-Functional Requirements）

1. **SSR / Hydration 対策（Next.js App Router）**:
   * WebGLコンテキスト、`window`、`document`、および URLハッシュの読み取りはすべて `'use client'` コンポーネント内の `useEffect` で実行し、ビルド時の静的プリレンダリング（SSG）およびクライアントハイドレーション時のエラーを防ぐこと。
   * `src/app/page.tsx` は Server Component とし、メタデータ（`Metadata` API による OGP / タイトル設定）を定義した上で、クライアント側のメインビューア（`<FractalExplorer />`）をマウントする構成とする。
2. **静的エクスポート互換性（Static Export）**:
   * Firebase Hosting の無料枠（Spark プラン）で完結させるため、API Routes やサーバー専用機能（`cookies()`, `headers()` 等）は使用せず、`output: 'export'` による完全静的ビルドが可能であること。
3. **パフォーマンス**:
   * ドラッグ・ズーム・ピン移動時に **60fps** の滑らかな描画を維持すること（Reactの再レンダリングを毎フレーム発生させず、`requestAnimationFrame` と `dirty` フラグ制御でWebGL描画を行う）。
   * Retina / 高DPIディスプレイに対応しつつ、GPU負荷を抑えるため `devicePixelRatio` は最大 `2.0` にクランプする。
4. **レスポンシブデザイン**:
   * **デスクトップ（`md`以上 / 768px以上）**: マンデルブロ集合（左）とジュリア集合（右）の横並び分割レイアウト。
   * **モバイル（768px未満）**: マンデルブロ集合（上）とジュリア集合（下）の縦並び分割レイアウト、かつコントロールパネルの折りたたみ対応。
   * ブラウザ標準のピンチズームやオーバースクロール（引っ張り更新）を `touch-action: none` で抑制し、キャンバス操作と競合させないこと。
5. **WebGLフォールバック**:
   * WebGL非対応環境またはコンテキストロスト発生時に、ユーザーへ分かりやすい案内メッセージを表示すること。

---

## 4. アーキテクチャ・技術設計仕様（Next.js App Router）

### 4.1 ディレクトリ構成案

```text
.
├── firebase.json                   # Firebase Hosting 配信設定（public: "out"）
├── .firebaserc                     # Firebase プロジェクト紐付け設定
├── next.config.ts                  # Next.js 静的エクスポート設定（output: "export"）
└── src/
    ├── app/
    │   ├── layout.tsx              # ルートレイアウト（next/font設定・ダークモード指定）
    │   ├── page.tsx                # エントリーページ（Server Component・Metadata定義）
    │   └── globals.css             # Tailwind CSS設定・カスタムレンジスライダー/スクロールバー
    ├── components/
    │   ├── FractalExplorer.tsx     # 'use client' メイン統合コンテナ（状態・ショートカット管理）
    │   ├── FractalCanvas.tsx       # 'use client' WebGLキャンバス管理・シェーダー描画コンポーネント
    │   ├── JuliaPinOverlay.tsx     # 'use client' マンデルブロ平面上の定数cマーカー（ドラッグ対応）
    │   ├── TopToolbar.tsx          # 上部クイックアクションバー
    │   ├── ControlPanel.tsx        # 右側フローティング設定パネル（折りたたみ可能）
    │   └── Toast.tsx               # 通知トーストUI
    ├── shaders/
    │   └── fractalShaders.ts       # 頂点シェーダー・フラグメントシェーダー文字列定義
    ├── hooks/
    │   ├── useWebGLFractal.ts      # WebGL初期化・Uniform転送・レンダリングループ
    │   └── useViewportGestures.ts  # マウス・ホイール・タッチ（1本指/2本指ピンチ）制御
    ├── constants/
    │   ├── presets.ts              # マンデルブロ＆ジュリア集合の名所座標定義
    │   └── palettes.ts             # カラーパレット定義
    ├── utils/
    │   ├── doubleSingle.ts         # JSの64bit floatを[hi, lo]の32bitペアに分割する関数
    │   └── urlHash.ts              # URLハッシュのシリアライズ／デシリアライズ
    └── types/
        └── fractal.ts              # 座標・ビュー状態・設定の型定義
```

> **実装上の補足（シェーダー管理）**: Next.js（Turbopack / Webpack）では `.glsl` ファイルのローダー設定が環境によって異なるため、シェーダーコードは `src/shaders/fractalShaders.ts` に TypeScript のテンプレートリテラル文字列としてエクスポートする方式を推奨する。

### 4.2 データモデル（TypeScript 型定義）

```typescript
export interface ComplexPoint {
  re: number;
  im: number;
}

export interface ViewportState {
  centerRe: number;
  centerIm: number;
  scale: number; // 複素平面における画面縦幅の半分（Half-Height）
}

export interface AppSettings {
  maxIter: number;
  autoIter: boolean;
  mandelbrotPalette: number;
  juliaPalette: number;
  syncPalette: boolean;
  juliaVisible: boolean;
  juliaHoverMode: boolean;
  uiVisible: boolean;
}
```

### 4.3 座標変換アルゴリズム（スクリーン座標 $\leftrightarrow$ 複素平面）

キャンバスの幅を $W$、高さを $H$、アスペクト比を $A = W / H$ とする。

1. **スクリーン座標 $(x_{\text{px}}, y_{\text{px}})$ $\rightarrow$ 複素座標 $(c_{\text{re}}, c_{\text{im}})$**:
   $$n_x = \frac{x_{\text{px}}}{W} \times 2 - 1, \quad n_y = \left(1 - \frac{y_{\text{px}}}{H}\right) \times 2 - 1$$
   $$c_{\text{re}} = \text{centerRe} + n_x \cdot A \cdot \text{scale}$$
   $$c_{\text{im}} = \text{centerIm} + n_y \cdot \text{scale}$$

2. **カーソル位置基準のズーム補正**:
   ズーム倍率変更前のカーソル複素座標を $P_{\text{before}}$、変更後の同スクリーン座標における複素座標を $P_{\text{after}}$ としたとき、中心座標を以下のようにシフトさせることでカーソル下の点が不動となる。
   $$\text{centerRe}' = \text{centerRe} + (P_{\text{before.re}} - P_{\text{after.re}})$$
   $$\text{centerIm}' = \text{centerIm} + (P_{\text{before.im}} - P_{\text{after.im}})$$

### 4.4 Double-Single（擬似倍精度）演算仕様

JavaScriptの `number`（IEEE 754 64bit float）をWebGLへ渡す際、上位32bit（`hi`）と下位誤差32bit（`lo`）に分割して `vec2` Uniformとして渡す。

```typescript
export function splitDouble(val: number): [number, number] {
  const hi = Math.fround(val);
  const lo = Math.fround(val - hi);
  return [hi, lo];
}
```

シェーダー側では Dekker / Veltkamp の分割定数（`4097.0` $= 2^{12} + 1$）を用いたエラーフリー変換（`ds_add`, `ds_sub`, `ds_mul`, `ds_sqr`）を実装し、反復計算 $z_{n+1} = z_n^2 + c$ をすべて `vec2` ペアで行う。

---

## 5. UI/UX 画面構成仕様

* **テーマ**: ダークモード基調（背景 `#09090b` / `zinc-950`、半透明グラスモーフィズムパネル `bg-zinc-950/85 backdrop-blur-md border-zinc-800`）。フラクタルの発色を最大限に引き立てるためUIの彩度は抑える。
* **カラーアクセント**:
  * マンデルブロ集合関連バッジ・UI: スカイブルー（`sky-400`）
  * ジュリア集合関連バッジ・マーカーピン: アンバーゴールド（`amber-400`）
* **分割レイアウト仕様**:
  * `juliaVisible === true` の場合、画面を 50% : 50% に分割（PCは左右、スマホは上下）。
  * レイアウト切替直後は必ず両キャンバスの `getBoundingClientRect()` を再計測し、WebGLの `viewport` とアスペクト比を更新すること。

---

## 6. Firebase Hosting 構成・デプロイ仕様

### 6.1 `next.config.ts` 設定仕様
Next.js の `next build` 実行時に静的ファイル群を `out/` ディレクトリへ出力するため、`output: 'export'` を設定する。

```typescript
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
```

### 6.2 `firebase.json` 設定仕様
Firebase Hosting の公開ディレクトリ（`public`）を Next.js の出力先である `out` に指定し、静的アセット（`_next/static/*`）に長期キャッシュヘッダーを付与する。

```json
{
  "hosting": {
    "public": "out",
    "ignore": [
      "firebase.json",
      "**/.*",
      "**/node_modules/**"
    ],
    "cleanUrls": true,
    "headers": [
      {
        "source": "/_next/static/**",
        "headers": [
          {
            "key": "Cache-Control",
            "value": "public, max-age=31536000, immutable"
          }
        ]
      }
    ]
  }
}
```

### 6.3 ビルド・デプロイ手順

1. **Firebase CLI のインストール & ログイン（初回のみ）**:
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
2. **Firebase プロジェクトの初期化（初回のみ）**:
   * Firebase Console でプロジェクトを作成後、プロジェクトルートで以下を実行。
   * 対話プロンプトでは **Hosting** を選択し、公開ディレクトリに `out`、シングルページアプリとしてのリライト設定は `No`（Next.js が出力する `index.html` / `404.html` をそのまま利用）を選択する。
   ```bash
   firebase init hosting
   ```
3. **静的ビルド & デプロイ実行**:
   ```bash
   npm run build
   firebase deploy --only hosting
   ```
   * `package.json` の `scripts` に `"deploy": "next build && firebase deploy --only hosting"` を登録しておくと、以降は `npm run deploy` 1コマンドで更新できる。

---

## 7. 段階的実装ロードマップ（フェーズ別進行計画）

手戻りを最小限に抑え、各ステップでブラウザ上の描画と操作感を検証しながら開発を進めるため、以下の **4フェーズ** に分割して実装を行う。

### Phase 1：プロジェクト基盤 & マンデルブロ集合単体ビューア（MVP）
* **実装内容**:
  * Next.js プロジェクト初期化、`next.config.ts`（`output: 'export'`）・`firebase.json`・`lucide-react` の導入。
  * Double-Single 演算ユーティリティ（`doubleSingle.ts`）と WebGL フラグメントシェーダー（`fractalShaders.ts`）の実装。
  * 全画面キャンバスのマンデルブロ集合描画（`mode = 0`）と、マウスドラッグ移動・ホイールズーム・ダブルクリックズーム・タッチ操作（1本指パン / 2本指ピンチ）の実装。
* **Phase 1 完了時の確認チェックリスト**:
  * [ ] `npm run dev` で画面いっぱいにマンデルブロ集合が鮮明に描画されるか。
  * [ ] カーソル位置を中心に滑らか（60fps）にズームインでき、$10^6$ 倍以上に深く拡大してもブロックノイズ（32bit精度限界）が出ないか。
  * [ ] スマホ幅（DevToolsのレスポンシブモード等）でブラウザ全体のピンチ拡大や引っ張り更新が暴発しないか。

### Phase 2：ジュリア集合の分割表示 & インタラクティブ連動
* **実装内容**:
  * 分割レイアウト（PC左右 / モバイル上下）と、ジュリア集合用 WebGL キャンバス（`mode = 1`）の追加。
  * マンデルブロ集合上のタップ／クリックによる定数 $c$ の選択機能。
  * マンデルブロ平面上のドラッグ可能なクロスヘアピン（`JuliaPinOverlay`）と「ホバー追従モード」の実装。
  * ジュリア集合側の独立したパン・ズーム・全体表示リセット機能。
* **Phase 2 完了時の確認チェックリスト**:
  * [ ] マンデルブロ集合上の点をクリック／タップした瞬間、対応するジュリア集合が切り替わるか。
  * [ ] 黄色いクロスヘアピンをドラッグすると、マンデルブロ集合自体のパン操作と競合せずスムーズにジュリア集合がモーフィングするか。
  * [ ] 分割表示の ON/OFF 切替時に、両キャンバスのアスペクト比が歪まず即座に再描画されるか。

### Phase 3：コントロールパネル & 探索・カスタマイズ機能
* **実装内容**:
  * フローティング設定パネル（`ControlPanel`）と上部クイックアクションバー（`TopToolbar`）の実装。
  * マンデルブロ名所プリセット（イージングアニメーション移動付き）と有名ジュリア集合プリセットの実装。
  * 6種類のカラーパレット切替（マンデルブロ／ジュリア同期・個別設定対応）と、反復回数スライダー／自動精細度調整の実装。
  * モバイル向けのパネル折りたたみ機能と、UI非表示の没入モード（`H` キー）の実装。
* **Phase 3 完了時の確認チェックリスト**:
  * [ ] 名所プリセットを押した際、目的の座標・倍率へ滑らかにアニメーションズームするか。
  * [ ] ディープズーム時に「自動精細度調整」が働き、境界のディテールが潰れずに描画されるか。

### Phase 4：画像エクスポート・URL共有 & 静的ビルド検証
* **実装内容**:
  * PNG画像保存機能（分割表示時は2つの WebGL キャンバスをオフスクリーン Canvas で1枚に合成してダウンロード）。
  * URLハッシュ（`#re=...&im=...&scale=...&jre=...&jim=...`）による座標・設定の保存＆復元機能とコピー通知トースト。
  * キーボードショートカット（`R`, `J`, `S`, `H`, `+`, `-`）の最終調整。
* **Phase 4 完了時の確認チェックリスト**:
  * [ ] 分割表示状態でカメラボタン（`S` キー）を押したとき、左右（または上下）が結合された綺麗な1枚の PNG が保存されるか。
  * [ ] 「座標コピー」で生成されたハッシュ付きURLを別タブで開いたとき、まったく同じ座標・ジュリア定数・パレットが復元されるか。
  * [ ] `npm run build` がエラーなく完了し、`out/` ディレクトリに静的ファイル一式が出力されるか。

---

## 8. Antigravity への実装依頼プロンプト（そのままコピーして使用可能）

以下の指示文をAntigravityに入力して開発を開始してください。各フェーズの完了ごとに動作報告を求め、確認しながら進める構成になっています。

```text
添付の「マンデルブロ＆ジュリア集合 Webアプリ 要件定義・設計仕様書（Next.js App Router + Firebase Hosting版）」に基づき、インタラクティブなフラクタル探索Webアプリケーションを Next.js (App Router) + TypeScript + Tailwind CSS + lucide-react で構築してください。

【実装の重要ポイント】
1. Firebase Hosting の静的配信（output: 'export'）でそのままデプロイできるよう、next.config.ts に output: 'export' と images: { unoptimized: true } を設定し、public: "out" を指定した firebase.json および package.json の deploy スクリプトもあわせて作成してください。
2. Next.jsの静的ビルド（SSG）やハイドレーション時のエラーを防ぐため、page.tsx は Server Component としてメタデータ定義とメインコンポーネントのマウントのみを行い、WebGLキャンバス・ジェスチャー・URLハッシュ同期はすべて 'use client' 配下の useEffect 内で安全に初期化してください。
3. 追加のバンドラ設定なしで確実にビルドできるよう、GLSLシェーダーは src/shaders/fractalShaders.ts に文字列定数として定義し、Mandelbrot（u_mode=0）と Julia（u_mode=1）の両方を Double-Single（擬似64bit）演算で描画できるようにしてください。
4. 60fpsの滑らかな操作感を実現するため、ズーム・ドラッグ中の座標計算やWebGL描画ループは React の state 更新を介さず ref と requestAnimationFrame で駆動し、座標表示UIの更新のみ適切に同期させてください。
5. PCでは左右分割、モバイルでは上下分割でマンデルブロ集合とジュリア集合を並べて表示し、マンデルブロ集合上のタップ/クリック、黄色いクロスヘアピンのドラッグ、および「ホバー追従モード」でジュリア集合の定数 c がリアルタイムに更新されるようにしてください。
6. 1枚のPNG画像として保存する機能では、分割表示中の場合、マンデルブロとジュリアの2つのWebGLキャンバス（preserveDrawingBuffer: true）をオフスクリーンCanvasで1枚に合成してダウンロードできるようにしてください。

【進め方：段階的実装】
手戻りを防ぐため、仕様書「7. 段階的実装ロードマップ」に従い、以下の4フェーズに分けて1フェーズずつ実装と確認を行ってください。
- Phase 1：プロジェクト基盤（next.config.ts / firebase.json）と、マンデルブロ集合単体のリアルタイム描画・ズーム/パン操作
- Phase 2：ジュリア集合の分割表示、タップ/クリック選択、ドラッグ可能なクロスヘアピン、ホバー追従モード
- Phase 3：フローティング設定パネル、名所＆ジュリアプリセット（アニメーション移動）、カラーパレット切替、反復回数自動調整
- Phase 4：分割画面合成対応のPNG画像保存、URLハッシュによる座標共有、キーボードショートカット、および `npm run build` による静的エクスポート確認

まずは【Phase 1】のみを実装し、完了したら私に動作確認を求めてください。私の確認後、次のフェーズへ進みます。
```