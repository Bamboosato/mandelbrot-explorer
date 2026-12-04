'use client';

import {
  Camera,
  Columns2,
  Crosshair,
  EyeOff,
  Link2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';

interface TopToolbarProps {
  juliaVisible: boolean;
  juliaHoverMode: boolean;
  panelOpen: boolean;
  onToggleJuliaVisible: () => void;
  onToggleHoverMode: () => void;
  onResetMandelbrot: () => void;
  onExportPng: () => void;
  onShareUrl: () => void;
  onHideUi: () => void;
  onTogglePanel: () => void;
}

export default function TopToolbar({
  juliaVisible,
  juliaHoverMode,
  panelOpen,
  onToggleJuliaVisible,
  onToggleHoverMode,
  onResetMandelbrot,
  onExportPng,
  onShareUrl,
  onHideUi,
  onTogglePanel,
}: TopToolbarProps) {
  return (
    <header className="pointer-events-none fixed inset-x-3 top-3 z-20 flex items-center justify-between gap-1.5 sm:inset-x-4 sm:top-4 sm:gap-2">
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-zinc-800/90 bg-zinc-950/85 px-2.5 py-1.5 shadow-lg backdrop-blur-md sm:gap-2 sm:px-3">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-400 sm:h-4 sm:w-4" aria-hidden="true" />
        <span className="whitespace-nowrap text-xs font-semibold tracking-tight text-zinc-100 sm:text-sm">
          Fractal Explorer
        </span>
      </div>

      <nav
        aria-label="クイックアクション"
        className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-zinc-800/90 bg-zinc-950/85 p-1 shadow-lg backdrop-blur-md sm:gap-1"
      >
        {juliaVisible && (
          <button
            type="button"
            onClick={onToggleHoverMode}
            aria-pressed={juliaHoverMode}
            title="マウス移動だけでジュリア集合をリアルタイム更新"
            className={`inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-xs font-medium transition sm:px-2.5 ${
              juliaHoverMode
                ? 'border border-amber-400/50 bg-amber-400/15 text-amber-300'
                : 'border border-transparent text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">ホバー追従</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleJuliaVisible}
          aria-pressed={juliaVisible}
          title="ジュリア集合の分割表示切替 (J)"
          className={`inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-xs font-medium transition sm:px-2.5 ${
            juliaVisible
              ? 'border border-amber-400/50 bg-amber-400/15 text-amber-300'
              : 'border border-transparent text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100'
          }`}
        >
          <Columns2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden md:inline">Julia 分割</span>
        </button>

        <button
          type="button"
          onClick={onResetMandelbrot}
          title="マンデルブロ集合を全体表示にリセット (R)"
          className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-1.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800/80 hover:text-zinc-100 sm:px-2.5"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden xl:inline">リセット</span>
        </button>

        <button
          type="button"
          onClick={onExportPng}
          title="PNG画像を保存 (S)"
          className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-1.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800/80 hover:text-zinc-100 sm:px-2.5"
        >
          <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden lg:inline">PNG保存</span>
        </button>

        <button
          type="button"
          onClick={onShareUrl}
          title="現在の座標・設定URLをコピー"
          className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-1.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800/80 hover:text-zinc-100 sm:px-2.5"
        >
          <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden lg:inline">URL共有</span>
        </button>

        <button
          type="button"
          onClick={onHideUi}
          title="没入モード（UI非表示） (H)"
          className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-1.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800/80 hover:text-zinc-100 sm:px-2.5"
        >
          <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden xl:inline">UI非表示</span>
        </button>

        <button
          type="button"
          onClick={onTogglePanel}
          aria-expanded={panelOpen}
          aria-controls="fractal-control-panel"
          title="探索・描画設定パネルを開閉"
          className={`inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-xs font-medium transition sm:px-2.5 ${
            panelOpen
              ? 'border border-sky-400/50 bg-sky-400/15 text-sky-300'
              : 'border border-transparent text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">設定</span>
        </button>
      </nav>
    </header>
  );
}
