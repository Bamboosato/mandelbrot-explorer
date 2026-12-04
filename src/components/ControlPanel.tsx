'use client';

import { Compass, Keyboard, Layers, Orbit, Palette, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { getPaletteGradientCss, PALETTES } from '@/constants/palettes';
import { JULIA_PRESETS, MANDELBROT_PRESETS } from '@/constants/presets';
import type { JuliaPreset, MandelbrotPreset } from '@/types/fractal';
import { MAX_WANDER_SPEED, MIN_WANDER_SPEED } from '@/utils/boundaryWander';

interface ControlPanelProps {
  open: boolean;
  onClose: () => void;
  mandelbrotPalette: number;
  juliaPalette: number;
  syncPalette: boolean;
  autoIter: boolean;
  effectiveMandelIter: number;
  manualMaxIter: number;
  autoWander: boolean;
  wanderSpeed: number;
  onSelectMandelbrotPreset: (preset: MandelbrotPreset) => void;
  onSelectJuliaPreset: (preset: JuliaPreset) => void;
  onToggleSyncPalette: () => void;
  onSelectMandelbrotPalette: (index: number) => void;
  onSelectJuliaPalette: (index: number) => void;
  onToggleAutoIter: () => void;
  onChangeManualIter: (value: number) => void;
  onToggleAutoWander: () => void;
  onChangeWanderSpeed: (speed: number) => void;
}

export default function ControlPanel({
  open,
  onClose,
  mandelbrotPalette,
  juliaPalette,
  syncPalette,
  autoIter,
  effectiveMandelIter,
  manualMaxIter,
  autoWander,
  wanderSpeed,
  onSelectMandelbrotPreset,
  onSelectJuliaPreset,
  onToggleSyncPalette,
  onSelectMandelbrotPalette,
  onSelectJuliaPalette,
  onToggleAutoIter,
  onChangeManualIter,
  onToggleAutoWander,
  onChangeWanderSpeed,
}: ControlPanelProps) {
  const [paletteTarget, setPaletteTarget] = useState<'mandelbrot' | 'julia'>('mandelbrot');

  if (!open) {
    return null;
  }

  const activePaletteIndex = syncPalette
    ? mandelbrotPalette
    : paletteTarget === 'mandelbrot'
      ? mandelbrotPalette
      : juliaPalette;

  const handleSelectPalette = (index: number) => {
    if (syncPalette || paletteTarget === 'mandelbrot') {
      onSelectMandelbrotPalette(index);
    } else {
      onSelectJuliaPalette(index);
    }
  };

  const sliderValue = autoIter ? effectiveMandelIter : manualMaxIter;

  return (
    <aside
      id="fractal-control-panel"
      aria-label="探索・描画設定パネル"
      className="safe-control-panel fixed z-20 flex flex-col overflow-hidden rounded-2xl border border-zinc-800/90 bg-zinc-950/85 shadow-2xl backdrop-blur-md md:w-80"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3">
        <span className="text-xs font-semibold tracking-wide text-zinc-200">
          探索・描画設定
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="設定パネルを閉じる"
          className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable body */}
      <div className="fractal-scroll flex-1 space-y-5 overflow-y-auto p-4">
        {/* Mandelbrot Landmark Presets */}
        <section aria-labelledby="section-mandelbrot-presets">
          <div className="mb-2 flex items-center gap-1.5">
            <Compass className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <h2
              id="section-mandelbrot-presets"
              className="text-xs font-semibold text-zinc-200"
            >
              名所スポット
            </h2>
            <span className="ml-auto rounded border border-sky-400/30 bg-sky-400/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-400">
              Mandelbrot
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {MANDELBROT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectMandelbrotPreset(preset)}
                className="flex flex-col items-start rounded-xl border border-zinc-800/80 bg-zinc-900/60 px-3 py-2 text-left transition hover:border-sky-400/40 hover:bg-zinc-800/70 active:scale-[0.99]"
              >
                <span className="text-xs font-medium text-zinc-100">{preset.name}</span>
                <span className="text-[11px] text-zinc-400">{preset.subtitle}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Famous Julia Presets */}
        <section aria-labelledby="section-julia-presets">
          <div className="mb-2 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <h2 id="section-julia-presets" className="text-xs font-semibold text-zinc-200">
              有名ジュリア集合
            </h2>
            <span className="ml-auto rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">
              Julia
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {JULIA_PRESETS.map((preset) => {
              const sign = preset.c.im >= 0 ? '+' : '-';
              const cLabel = `${preset.c.re} ${sign} ${Math.abs(preset.c.im)}i`;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectJuliaPreset(preset)}
                  className="flex flex-col items-start rounded-xl border border-zinc-800/80 bg-zinc-900/60 px-3 py-2 text-left transition hover:border-amber-400/40 hover:bg-zinc-800/70 active:scale-[0.99]"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-100">{preset.name}</span>
                    <span className="font-mono text-[10px] text-amber-300/90">{cLabel}</span>
                  </div>
                  <span className="text-[11px] text-zinc-400">{preset.subtitle}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Color Palettes */}
        <section aria-labelledby="section-palettes">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <h2 id="section-palettes" className="text-xs font-semibold text-zinc-200">
                カラーパレット
              </h2>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={syncPalette}
              onClick={onToggleSyncPalette}
              className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300"
            >
              <span>同期</span>
              <span
                className={`relative inline-flex h-4 w-7 items-center rounded-full transition ${
                  syncPalette ? 'bg-sky-500' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white transition ${
                    syncPalette ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>
          </div>

          {!syncPalette && (
            <div className="mb-2 grid grid-cols-2 gap-1 rounded-lg border border-zinc-800 bg-zinc-900/70 p-0.5">
              <button
                type="button"
                onClick={() => setPaletteTarget('mandelbrot')}
                className={`rounded-md py-1 text-[11px] font-medium transition ${
                  paletteTarget === 'mandelbrot'
                    ? 'bg-sky-400/20 text-sky-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Mandelbrot
              </button>
              <button
                type="button"
                onClick={() => setPaletteTarget('julia')}
                className={`rounded-md py-1 text-[11px] font-medium transition ${
                  paletteTarget === 'julia'
                    ? 'bg-amber-400/20 text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Julia
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            {PALETTES.map((palette, index) => {
              const selected = index === activePaletteIndex;
              const activeBorder =
                !syncPalette && paletteTarget === 'julia'
                  ? 'border-amber-400 ring-1 ring-amber-400/40'
                  : 'border-sky-400 ring-1 ring-sky-400/40';
              return (
                <button
                  key={palette.id}
                  type="button"
                  onClick={() => handleSelectPalette(index)}
                  aria-pressed={selected}
                  className={`flex flex-col gap-1.5 rounded-xl border bg-zinc-900/60 p-2 text-left transition ${
                    selected ? activeBorder : 'border-zinc-800/80 hover:border-zinc-700'
                  }`}
                >
                  <span
                    className="block h-3 w-full rounded-md"
                    style={{ background: getPaletteGradientCss(palette) }}
                  />
                  <span className="truncate text-[11px] font-medium text-zinc-200">
                    {palette.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Iteration Count & Auto Iterations */}
        <section aria-labelledby="section-iterations">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <h2 id="section-iterations" className="text-xs font-semibold text-zinc-200">
                精細度（反復回数）
              </h2>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={autoIter}
              onClick={onToggleAutoIter}
              className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300"
            >
              <span>自動</span>
              <span
                className={`relative inline-flex h-4 w-7 items-center rounded-full transition ${
                  autoIter ? 'bg-sky-500' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white transition ${
                    autoIter ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <label htmlFor="max-iter-slider" className="text-zinc-400">
                最大反復回数
              </label>
              <span className="font-mono font-semibold text-zinc-100">
                {sliderValue}
                <span className="ml-1 text-[10px] font-normal text-zinc-400">
                  {autoIter ? '(Auto)' : '(Manual)'}
                </span>
              </span>
            </div>
            <input
              id="max-iter-slider"
              type="range"
              min={100}
              max={2500}
              step={10}
              value={sliderValue}
              onChange={(e) => onChangeManualIter(Number(e.target.value))}
              className="fractal-range w-full"
            />
            <div className="mt-1 flex justify-between font-mono text-[10px] text-zinc-500">
              <span>100</span>
              <span>2500</span>
            </div>
          </div>
        </section>

        {/* Boundary Auto-Wander */}
        <section aria-labelledby="section-auto-wander">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Orbit className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <h2 id="section-auto-wander" className="text-xs font-semibold text-zinc-200">
                境界自動探索
              </h2>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={autoWander}
              onClick={onToggleAutoWander}
              className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300"
            >
              <span>{autoWander ? 'ON' : 'OFF'}</span>
              <span
                className={`relative inline-flex h-4 w-7 items-center rounded-full transition ${
                  autoWander ? 'bg-amber-500' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white transition ${
                    autoWander ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <label htmlFor="wander-speed-slider" className="text-zinc-400">
                移動速度
              </label>
              <span className="font-mono font-semibold text-amber-300">
                {wanderSpeed.toFixed(2)}×
              </span>
            </div>
            <input
              id="wander-speed-slider"
              type="range"
              min={MIN_WANDER_SPEED}
              max={MAX_WANDER_SPEED}
              step={0.05}
              value={wanderSpeed}
              onChange={(e) => onChangeWanderSpeed(Number(e.target.value))}
              className="fractal-range w-full"
            />
            <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
              <span>ゆっくり</span>
              <span>標準</span>
              <span>速め</span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
              現在見えているマンデルブロ境界を自動追跡します
            </p>
          </div>
        </section>

        {/* Keyboard Shortcuts */}
        <section aria-labelledby="section-shortcuts">
          <div className="mb-2 flex items-center gap-1.5">
            <Keyboard className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            <h2 id="section-shortcuts" className="text-xs font-semibold text-zinc-300">
              キーボードショートカット
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-3 text-[11px] text-zinc-400">
            <div className="flex items-center justify-between gap-2">
              <span>自動探索</span>
              <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                A
              </kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>リセット</span>
              <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                R
              </kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Julia分割</span>
              <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                J
              </kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>PNG保存</span>
              <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                S
              </kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>UI非表示</span>
              <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                H
              </kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>拡大 / 縮小</span>
              <span className="flex items-center gap-1">
                <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                  +
                </kbd>
                <span>/</span>
                <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                  -
                </kbd>
              </span>
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
}
