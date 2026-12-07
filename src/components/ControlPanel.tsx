'use client';

import {
  Compass,
  Keyboard,
  Layers,
  LocateFixed,
  Orbit,
  Palette,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getPaletteGradientCss, PALETTES } from '@/constants/palettes';
import { JULIA_PRESETS, MANDELBROT_PRESETS } from '@/constants/presets';
import type { FavoriteSpot, JuliaPreset, MandelbrotPreset } from '@/types/fractal';
import { MAX_WANDER_SPEED, MIN_WANDER_SPEED } from '@/utils/boundaryWander';
import { formatFavoriteMagnification } from '@/utils/favoritesStorage';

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
  favorites: FavoriteSpot[];
  selectedMandelbrotPresetId: string;
  selectedJuliaPresetId: string;
  selectedFavoriteId: string;
  onSelectMandelbrotPreset: (preset: MandelbrotPreset) => void;
  onSelectJuliaPreset: (preset: JuliaPreset) => void;
  onSaveFavorite: (name: string) => boolean;
  onSelectFavorite: (favorite: FavoriteSpot) => void;
  onDeleteFavorite: (id: string) => void;
  onToggleSyncPalette: () => void;
  onSelectMandelbrotPalette: (index: number) => void;
  onSelectJuliaPalette: (index: number) => void;
  onToggleAutoIter: () => void;
  onChangeManualIter: (value: number) => void;
  onToggleAutoWander: () => void;
  onChangeWanderSpeed: (speed: number) => void;
}

function formatJuliaSummary(re: number, im: number): string {
  const sign = im >= 0 ? '+' : '-';
  return `${re.toFixed(3)} ${sign} ${Math.abs(im).toFixed(3)}i`;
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
  favorites,
  selectedMandelbrotPresetId,
  selectedJuliaPresetId,
  selectedFavoriteId,
  onSelectMandelbrotPreset,
  onSelectJuliaPreset,
  onSaveFavorite,
  onSelectFavorite,
  onDeleteFavorite,
  onToggleSyncPalette,
  onSelectMandelbrotPalette,
  onSelectJuliaPalette,
  onToggleAutoIter,
  onChangeManualIter,
  onToggleAutoWander,
  onChangeWanderSpeed,
}: ControlPanelProps) {
  const [paletteTarget, setPaletteTarget] = useState<'mandelbrot' | 'julia'>('mandelbrot');
  const [isAddingFavorite, setIsAddingFavorite] = useState(false);
  const [draftFavoriteName, setDraftFavoriteName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const favoriteInputRef = useRef<HTMLInputElement | null>(null);
  const confirmDeleteTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isAddingFavorite) {
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      favoriteInputRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isAddingFavorite]);

  useEffect(() => {
    if (confirmDeleteTimerRef.current !== null) {
      window.clearTimeout(confirmDeleteTimerRef.current);
      confirmDeleteTimerRef.current = null;
    }
    setConfirmDeleteId(null);
  }, [selectedFavoriteId]);

  useEffect(() => {
    return () => {
      if (confirmDeleteTimerRef.current !== null) {
        window.clearTimeout(confirmDeleteTimerRef.current);
      }
    };
  }, []);

  if (!open) {
    return null;
  }

  const selectedMandelbrotPreset = MANDELBROT_PRESETS.find(
    (preset) => preset.id === selectedMandelbrotPresetId,
  );
  const selectedJuliaPreset = JULIA_PRESETS.find(
    (preset) => preset.id === selectedJuliaPresetId,
  );
  const selectedFavorite = favorites.find((fav) => fav.id === selectedFavoriteId) ?? null;

  const handleSubmitFavorite = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (onSaveFavorite(draftFavoriteName)) {
      setDraftFavoriteName('');
      setIsAddingFavorite(false);
    }
  };

  const handleDeleteClick = () => {
    if (!selectedFavorite) {
      return;
    }
    if (confirmDeleteId === selectedFavorite.id) {
      if (confirmDeleteTimerRef.current !== null) {
        window.clearTimeout(confirmDeleteTimerRef.current);
        confirmDeleteTimerRef.current = null;
      }
      setConfirmDeleteId(null);
      onDeleteFavorite(selectedFavorite.id);
      return;
    }

    setConfirmDeleteId(selectedFavorite.id);
    if (confirmDeleteTimerRef.current !== null) {
      window.clearTimeout(confirmDeleteTimerRef.current);
    }
    confirmDeleteTimerRef.current = window.setTimeout(() => {
      confirmDeleteTimerRef.current = null;
      setConfirmDeleteId(null);
    }, 3000);
  };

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
          <div className="mb-1.5 flex items-center gap-1.5">
            <Compass className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <label
              id="section-mandelbrot-presets"
              htmlFor="mandelbrot-preset-select"
              className="text-xs font-semibold text-zinc-200"
            >
              名所スポット
            </label>
            <span className="ml-auto rounded border border-sky-400/30 bg-sky-400/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-400">
              Mandelbrot
            </span>
          </div>
          <select
            id="mandelbrot-preset-select"
            name="mandelbrotPreset"
            value={selectedMandelbrotPresetId}
            onChange={(event) => {
              const preset = MANDELBROT_PRESETS.find((item) => item.id === event.target.value);
              if (preset) {
                onSelectMandelbrotPreset(preset);
              }
            }}
            className="fractal-select fractal-select--mandelbrot"
          >
            <option value="">スポットを選択...</option>
            {MANDELBROT_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
          {selectedMandelbrotPreset && (
            <p className="mt-1 truncate text-[11px] text-zinc-400">
              {selectedMandelbrotPreset.subtitle}
            </p>
          )}
        </section>

        {/* Famous Julia Presets */}
        <section aria-labelledby="section-julia-presets">
          <div className="mb-1.5 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <label
              id="section-julia-presets"
              htmlFor="julia-preset-select"
              className="text-xs font-semibold text-zinc-200"
            >
              有名ジュリア集合
            </label>
            <span className="ml-auto rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">
              Julia
            </span>
          </div>
          <select
            id="julia-preset-select"
            name="juliaPreset"
            value={selectedJuliaPresetId}
            onChange={(event) => {
              const preset = JULIA_PRESETS.find((item) => item.id === event.target.value);
              if (preset) {
                onSelectJuliaPreset(preset);
              }
            }}
            className="fractal-select fractal-select--julia"
          >
            <option value="">ジュリア集合を選択...</option>
            {JULIA_PRESETS.map((preset) => {
              const sign = preset.c.im >= 0 ? '+' : '-';
              const cLabel = `${preset.c.re} ${sign} ${Math.abs(preset.c.im)}i`;
              return (
                <option key={preset.id} value={preset.id}>
                  {preset.name} ({cLabel})
                </option>
              );
            })}
          </select>
          {selectedJuliaPreset && (
            <p className="mt-1 truncate text-[11px] text-zinc-400">
              {selectedJuliaPreset.subtitle}
            </p>
          )}
        </section>

        {/* Favorite Spots */}
        <section aria-labelledby="section-favorite-spots">
          <div className="mb-1.5 flex items-center gap-1.5">
            <Star className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <label
              id="section-favorite-spots"
              htmlFor="favorite-spot-select"
              className="text-xs font-semibold text-zinc-200"
            >
              お気に入り
            </label>
            <span className="rounded border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
              {favorites.length}件
            </span>
            <button
              type="button"
              onClick={() => {
                setIsAddingFavorite((prev) => !prev);
                setDraftFavoriteName('');
              }}
              aria-expanded={isAddingFavorite}
              aria-label="現在の表示をお気に入りに保存"
              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-400/20 active:scale-[0.98]"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              <span>保存</span>
            </button>
          </div>

          {isAddingFavorite && (
            <form
              onSubmit={handleSubmitFavorite}
              className="mb-2 flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-zinc-900/80 p-1.5"
            >
              <input
                ref={favoriteInputRef}
                type="text"
                maxLength={40}
                value={draftFavoriteName}
                onChange={(event) => setDraftFavoriteName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.stopPropagation();
                    setIsAddingFavorite(false);
                    setDraftFavoriteName('');
                  }
                }}
                aria-label="お気に入りスポット名"
                placeholder="スポット名（空欄で自動命名）"
                className="min-w-0 flex-1 rounded-lg border border-zinc-700/80 bg-zinc-950/90 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400/60 focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98]"
              >
                保存
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAddingFavorite(false);
                  setDraftFavoriteName('');
                }}
                aria-label="保存フォームを閉じる"
                className="shrink-0 rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          )}

          <div className="flex items-center gap-1.5">
            <select
              id="favorite-spot-select"
              name="favoriteSpot"
              value={selectedFavoriteId}
              disabled={favorites.length === 0}
              onChange={(event) => {
                const favorite = favorites.find((item) => item.id === event.target.value);
                if (favorite) {
                  onSelectFavorite(favorite);
                }
              }}
              className="fractal-select fractal-select--favorites flex-1"
            >
              {favorites.length === 0 ? (
                <option value="">保存されたスポットはありません</option>
              ) : (
                <>
                  <option value="">お気に入りを選択...</option>
                  {favorites.map((favorite) => (
                    <option key={favorite.id} value={favorite.id}>
                      {favorite.name}
                    </option>
                  ))}
                </>
              )}
            </select>

            {selectedFavorite && (
              <>
                <button
                  type="button"
                  onClick={() => onSelectFavorite(selectedFavorite)}
                  aria-label="選択中のお気に入りへ移動"
                  title="選択中のお気に入りへ移動"
                  className="shrink-0 rounded-xl border border-zinc-800/90 bg-zinc-900/80 p-2 text-emerald-300 transition hover:border-emerald-400/50 hover:bg-zinc-800 active:scale-95"
                >
                  <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteClick}
                  aria-label={
                    confirmDeleteId === selectedFavorite.id
                      ? 'クリックして削除を確定'
                      : '選択中のお気に入りを削除'
                  }
                  title={
                    confirmDeleteId === selectedFavorite.id
                      ? 'もう一度押すと削除します'
                      : '選択中のお気に入りを削除'
                  }
                  className={`shrink-0 inline-flex items-center gap-1 rounded-xl border p-2 text-[11px] font-medium transition active:scale-95 ${
                    confirmDeleteId === selectedFavorite.id
                      ? 'border-rose-500/70 bg-rose-500/20 px-2.5 text-rose-300 hover:bg-rose-500/30'
                      : 'border-zinc-800/90 bg-zinc-900/80 text-zinc-400 hover:border-rose-400/50 hover:text-rose-300'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {confirmDeleteId === selectedFavorite.id && <span>削除?</span>}
                </button>
              </>
            )}
          </div>

          {selectedFavorite && (
            <p className="mt-1 truncate font-mono text-[10px] text-zinc-400">
              Zoom {formatFavoriteMagnification(selectedFavorite.state.mandelViewport.scale)} · c ={' '}
              {formatJuliaSummary(
                selectedFavorite.state.juliaC.re,
                selectedFavorite.state.juliaC.im,
              )}
            </p>
          )}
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
              <span>HUD切替</span>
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
            <div className="col-span-2 flex items-center justify-between gap-2">
              <span>ピン微調整</span>
              <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                ↑↓←→
              </kbd>
            </div>
            <div className="col-span-2 flex items-center justify-between gap-2">
              <span>超微細調整</span>
              <span className="flex items-center gap-1">
                <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                  Shift
                </kbd>
                <span>+</span>
                <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                  ↑↓←→
                </kbd>
              </span>
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
}
