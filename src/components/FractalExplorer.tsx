'use client';

import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import ControlPanel from '@/components/ControlPanel';
import FractalCanvas from '@/components/FractalCanvas';
import JuliaPinOverlay, { type JuliaPinOverlayHandle } from '@/components/JuliaPinOverlay';
import Toast from '@/components/Toast';
import TopToolbar from '@/components/TopToolbar';
import { DEFAULT_PALETTE_INDEX } from '@/constants/palettes';
import type { FractalRenderConfig } from '@/hooks/useWebGLFractal';
import type {
  ComplexPoint,
  FavoriteSpot,
  JuliaPreset,
  MandelbrotPreset,
  SharedFractalState,
  ViewportState,
} from '@/types/fractal';
import {
  clampScale,
  computeAutoIterations,
  DEFAULT_JULIA_C,
  DEFAULT_JULIA_VIEWPORT,
  DEFAULT_MANDELBROT_VIEWPORT,
  getMagnification,
  MAX_SCALE,
  MIN_SCALE,
} from '@/utils/doubleSingle';
import {
  buildDefaultFavoriteName,
  createFavoriteId,
  loadFavorites,
  MAX_FAVORITES,
  saveFavorites,
} from '@/utils/favoritesStorage';
import { parseStateFromHash, serializeStateToHash } from '@/utils/urlHash';
import {
  type BoundaryWanderState,
  createBoundaryWanderState,
  DEFAULT_WANDER_SPEED,
  stepBoundaryWander,
} from '@/utils/boundaryWander';
import { tryMobileSharePng, tryMobileShareUrl } from '@/utils/mobileShare';

const DEFAULT_SPLIT_RATIO = 50;
const MIN_SPLIT_RATIO = 20;
const MAX_SPLIT_RATIO = 80;
const MOBILE_MIN_SPLIT_RATIO = 25;
const MOBILE_MAX_SPLIT_RATIO = 75;

interface HudState {
  mandelRe: number;
  mandelIm: number;
  mandelMag: number;
  mandelIter: number;
  juliaCRe: number;
  juliaCIm: number;
  juliaMag: number;
  juliaIter: number;
}

interface ToastState {
  message: string;
  variant: 'success' | 'error';
}

function formatCoord(value: number, magnification: number): string {
  const decimals = Math.min(
    14,
    Math.max(4, Math.ceil(Math.log10(Math.max(1, magnification))) + 4),
  );
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}`;
}

function formatJuliaC(re: number, im: number, magnification = 1): string {
  const decimals = Math.min(
    12,
    Math.max(4, Math.ceil(Math.log10(Math.max(1, magnification))) + 4),
  );
  const reStr = re >= 0 ? `+${re.toFixed(decimals)}` : re.toFixed(decimals);
  const imAbs = Math.abs(im).toFixed(decimals);
  const imSign = im >= 0 ? '+' : '-';
  return `${reStr} ${imSign} ${imAbs}i`;
}

function formatCompactJuliaC(re: number, im: number): string {
  const reStr = re.toFixed(2);
  const imAbs = Math.abs(im).toFixed(2);
  const imSign = im >= 0 ? '+' : '-';
  return `${reStr}${imSign}${imAbs}i`;
}

function formatMagnification(mag: number): string {
  if (mag >= 1e5) {
    return `${mag.toExponential(2)}×`;
  }
  if (mag >= 100) {
    return `${Math.round(mag).toLocaleString('en-US')}×`;
  }
  return `${mag.toFixed(2)}×`;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function triggerDownloadFromBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function triggerDownloadFromDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export default function FractalExplorer() {
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const splitSeparatorRef = useRef<HTMLDivElement | null>(null);
  const splitPointerIdRef = useRef<number | null>(null);
  const splitDragStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastSplitTapTimeRef = useRef<number>(0);
  const mandelContainerRef = useRef<HTMLDivElement | null>(null);
  const mandelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const juliaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pinOverlayRef = useRef<JuliaPinOverlayHandle | null>(null);

  const [splitRatio, setSplitRatio] = useState<number>(DEFAULT_SPLIT_RATIO);
  const splitRatioRef = useRef<number>(DEFAULT_SPLIT_RATIO);
  const [isResizingSplit, setIsResizingSplit] = useState(false);

  const [autoIter, setAutoIter] = useState(true);
  const [manualMaxIter, setManualMaxIter] = useState(500);
  const autoIterRef = useRef(true);
  const manualMaxIterRef = useRef(500);

  const [mandelbrotPalette, setMandelbrotPalette] = useState(DEFAULT_PALETTE_INDEX);
  const [juliaPalette, setJuliaPalette] = useState(DEFAULT_PALETTE_INDEX);
  const [syncPalette, setSyncPalette] = useState(true);
  const mandelbrotPaletteRef = useRef(DEFAULT_PALETTE_INDEX);
  const juliaPaletteRef = useRef(DEFAULT_PALETTE_INDEX);
  const syncPaletteRef = useRef(true);

  const [juliaVisible, setJuliaVisible] = useState(true);
  const juliaVisibleRef = useRef(true);
  const [juliaHoverMode, setJuliaHoverMode] = useState(false);
  const hoverEnabledRef = useRef<boolean>(false);
  const [autoWander, setAutoWander] = useState(false);
  const autoWanderRef = useRef(false);
  const [wanderSpeed, setWanderSpeed] = useState(DEFAULT_WANDER_SPEED);
  const wanderSpeedRef = useRef(DEFAULT_WANDER_SPEED);
  const wanderStateRef = useRef<BoundaryWanderState>(
    createBoundaryWanderState(DEFAULT_JULIA_C),
  );

  const [panelOpen, setPanelOpen] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const [mandelHudExpanded, setMandelHudExpanded] = useState(false);
  const [juliaHudExpanded, setJuliaHudExpanded] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [favorites, setFavorites] = useState<FavoriteSpot[]>([]);
  const [selectedMandelbrotPresetId, setSelectedMandelbrotPresetId] = useState<string>('');
  const [selectedJuliaPresetId, setSelectedJuliaPresetId] = useState<string>('');
  const [selectedFavoriteId, setSelectedFavoriteId] = useState<string>('');
  const selectedMandelbrotPresetIdRef = useRef<string>('');
  const selectedJuliaPresetIdRef = useRef<string>('');
  const selectedFavoriteIdRef = useRef<string>('');

  const mandelViewportRef = useRef<ViewportState>({ ...DEFAULT_MANDELBROT_VIEWPORT });
  const mandelDirtyRef = useRef<boolean>(true);
  const mandelConfigRef = useRef<FractalRenderConfig>({
    mode: 'mandelbrot',
    maxIter: computeAutoIterations(DEFAULT_MANDELBROT_VIEWPORT.scale),
    paletteIndex: DEFAULT_PALETTE_INDEX,
    juliaC: { ...DEFAULT_JULIA_C },
  });

  const juliaCRef = useRef<ComplexPoint>({ ...DEFAULT_JULIA_C });
  const juliaViewportRef = useRef<ViewportState>({ ...DEFAULT_JULIA_VIEWPORT });
  const juliaDirtyRef = useRef<boolean>(true);
  const juliaConfigRef = useRef<FractalRenderConfig>({
    mode: 'julia',
    maxIter: computeAutoIterations(DEFAULT_JULIA_VIEWPORT.scale),
    paletteIndex: DEFAULT_PALETTE_INDEX,
    juliaC: { ...DEFAULT_JULIA_C },
  });

  const presetAnimRafRef = useRef<number>(0);
  const hudSyncTimerRef = useRef<number | null>(null);
  const hashSyncTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const hasHydratedHashRef = useRef<boolean>(false);

  const [hud, setHud] = useState<HudState>({
    mandelRe: DEFAULT_MANDELBROT_VIEWPORT.centerRe,
    mandelIm: DEFAULT_MANDELBROT_VIEWPORT.centerIm,
    mandelMag: 1,
    mandelIter: computeAutoIterations(DEFAULT_MANDELBROT_VIEWPORT.scale),
    juliaCRe: DEFAULT_JULIA_C.re,
    juliaCIm: DEFAULT_JULIA_C.im,
    juliaMag: 1,
    juliaIter: computeAutoIterations(DEFAULT_JULIA_VIEWPORT.scale),
  });

  const showToast = useCallback(
    (message: string, variant: 'success' | 'error' = 'success') => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ message, variant });
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setToast(null);
      }, 2500);
    },
    [],
  );

  const getEffectiveIter = useCallback((scale: number): number => {
    return autoIterRef.current ? computeAutoIterations(scale) : manualMaxIterRef.current;
  }, []);

  const cancelPresetAnimation = useCallback(() => {
    if (presetAnimRafRef.current !== 0) {
      window.cancelAnimationFrame(presetAnimRafRef.current);
      presetAnimRafRef.current = 0;
    }
  }, []);

  const updateSelectedMandelbrotPresetId = useCallback((id: string) => {
    if (selectedMandelbrotPresetIdRef.current !== id) {
      selectedMandelbrotPresetIdRef.current = id;
      setSelectedMandelbrotPresetId(id);
    }
  }, []);

  const updateSelectedJuliaPresetId = useCallback((id: string) => {
    if (selectedJuliaPresetIdRef.current !== id) {
      selectedJuliaPresetIdRef.current = id;
      setSelectedJuliaPresetId(id);
    }
  }, []);

  const updateSelectedFavoriteId = useCallback((id: string) => {
    if (selectedFavoriteIdRef.current !== id) {
      selectedFavoriteIdRef.current = id;
      setSelectedFavoriteId(id);
    }
  }, []);

  const clearSelectedMandelbrotPreset = useCallback(() => {
    updateSelectedMandelbrotPresetId('');
  }, [updateSelectedMandelbrotPresetId]);

  const clearSelectedJuliaPreset = useCallback(() => {
    updateSelectedJuliaPresetId('');
  }, [updateSelectedJuliaPresetId]);

  const buildSharedState = useCallback((): SharedFractalState => {
    return {
      mandelViewport: { ...mandelViewportRef.current },
      juliaViewport: { ...juliaViewportRef.current },
      juliaC: { ...juliaCRef.current },
      juliaVisible: juliaVisibleRef.current,
      mandelbrotPalette: mandelbrotPaletteRef.current,
      juliaPalette: juliaPaletteRef.current,
      syncPalette: syncPaletteRef.current,
      autoIter: autoIterRef.current,
      manualMaxIter: manualMaxIterRef.current,
    };
  }, []);

  const syncHashNow = useCallback(() => {
    if (!hasHydratedHashRef.current) {
      return;
    }
    const nextHash = serializeStateToHash(buildSharedState());
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
  }, [buildSharedState]);

  const scheduleHashSync = useCallback(() => {
    if (!hasHydratedHashRef.current) {
      return;
    }
    if (hashSyncTimerRef.current !== null) {
      window.clearTimeout(hashSyncTimerRef.current);
    }
    hashSyncTimerRef.current = window.setTimeout(() => {
      hashSyncTimerRef.current = null;
      syncHashNow();
    }, 300);
  }, [syncHashNow]);

  const syncHudNow = useCallback(() => {
    const mv = mandelViewportRef.current;
    const jv = juliaViewportRef.current;
    const c = juliaCRef.current;
    const mIter = getEffectiveIter(mv.scale);
    const jIter = getEffectiveIter(jv.scale);
    mandelConfigRef.current.maxIter = mIter;
    juliaConfigRef.current.maxIter = jIter;

    setHud({
      mandelRe: mv.centerRe,
      mandelIm: mv.centerIm,
      mandelMag: getMagnification(mv.scale),
      mandelIter: mIter,
      juliaCRe: c.re,
      juliaCIm: c.im,
      juliaMag: getMagnification(jv.scale),
      juliaIter: jIter,
    });
  }, [getEffectiveIter]);

  const scheduleHudSync = useCallback(() => {
    if (hudSyncTimerRef.current === null) {
      hudSyncTimerRef.current = window.setTimeout(() => {
        hudSyncTimerRef.current = null;
        syncHudNow();
      }, 50);
    }
  }, [syncHudNow]);

  const applyParsedHash = useCallback(
    (hash: string) => {
      const parsed = parseStateFromHash(hash);
      if (!parsed) {
        return;
      }

      if (autoWanderRef.current) {
        autoWanderRef.current = false;
        setAutoWander(false);
      }

      if (parsed.mandelViewport) {
        mandelViewportRef.current = { ...parsed.mandelViewport };
      }
      if (parsed.juliaViewport) {
        juliaViewportRef.current = { ...parsed.juliaViewport };
      }
      if (parsed.juliaC) {
        juliaCRef.current = { ...parsed.juliaC };
        juliaConfigRef.current.juliaC = { ...parsed.juliaC };
      }
      if (typeof parsed.juliaVisible === 'boolean') {
        juliaVisibleRef.current = parsed.juliaVisible;
        setJuliaVisible(parsed.juliaVisible);
      }
      if (typeof parsed.syncPalette === 'boolean') {
        syncPaletteRef.current = parsed.syncPalette;
        setSyncPalette(parsed.syncPalette);
      }
      if (typeof parsed.mandelbrotPalette === 'number') {
        mandelbrotPaletteRef.current = parsed.mandelbrotPalette;
        mandelConfigRef.current.paletteIndex = parsed.mandelbrotPalette;
        setMandelbrotPalette(parsed.mandelbrotPalette);
      }
      if (typeof parsed.juliaPalette === 'number') {
        const nextJp = syncPaletteRef.current
          ? mandelbrotPaletteRef.current
          : parsed.juliaPalette;
        juliaPaletteRef.current = nextJp;
        juliaConfigRef.current.paletteIndex = nextJp;
        setJuliaPalette(nextJp);
      } else if (syncPaletteRef.current && typeof parsed.mandelbrotPalette === 'number') {
        juliaPaletteRef.current = parsed.mandelbrotPalette;
        juliaConfigRef.current.paletteIndex = parsed.mandelbrotPalette;
        setJuliaPalette(parsed.mandelbrotPalette);
      }
      if (typeof parsed.autoIter === 'boolean') {
        autoIterRef.current = parsed.autoIter;
        setAutoIter(parsed.autoIter);
      }
      if (typeof parsed.manualMaxIter === 'number') {
        manualMaxIterRef.current = parsed.manualMaxIter;
        setManualMaxIter(parsed.manualMaxIter);
      }

      mandelConfigRef.current.maxIter = getEffectiveIter(mandelViewportRef.current.scale);
      juliaConfigRef.current.maxIter = getEffectiveIter(juliaViewportRef.current.scale);
      mandelDirtyRef.current = true;
      juliaDirtyRef.current = true;
      clearSelectedMandelbrotPreset();
      clearSelectedJuliaPreset();
      updateSelectedFavoriteId('');
      window.requestAnimationFrame(() => {
        pinOverlayRef.current?.syncPosition();
      });
      syncHudNow();
    },
    [
      clearSelectedJuliaPreset,
      clearSelectedMandelbrotPreset,
      getEffectiveIter,
      syncHudNow,
      updateSelectedFavoriteId,
    ],
  );

  const handleMandelViewportMutate = useCallback(() => {
    clearSelectedMandelbrotPreset();
    mandelConfigRef.current.maxIter = getEffectiveIter(mandelViewportRef.current.scale);
    mandelDirtyRef.current = true;
    pinOverlayRef.current?.syncPosition();
    scheduleHudSync();
    scheduleHashSync();
  }, [clearSelectedMandelbrotPreset, getEffectiveIter, scheduleHashSync, scheduleHudSync]);

  const handleJuliaViewportMutate = useCallback(() => {
    juliaConfigRef.current.maxIter = getEffectiveIter(juliaViewportRef.current.scale);
    juliaDirtyRef.current = true;
    scheduleHudSync();
    scheduleHashSync();
  }, [getEffectiveIter, scheduleHashSync, scheduleHudSync]);

  const handleJuliaCChange = useCallback(
    (nextC: ComplexPoint) => {
      clearSelectedJuliaPreset();
      juliaCRef.current = nextC;
      juliaConfigRef.current.juliaC = nextC;
      juliaDirtyRef.current = true;
      pinOverlayRef.current?.syncPosition();
      scheduleHudSync();
      scheduleHashSync();
    },
    [clearSelectedJuliaPreset, scheduleHashSync, scheduleHudSync],
  );

  const animateMandelbrotTo = useCallback(
    (target: ViewportState, durationMs = 1000) => {
      cancelPresetAnimation();

      const start = { ...mandelViewportRef.current };
      const s0 = Math.max(start.scale, MIN_SCALE);
      const s1 = Math.max(target.scale, MIN_SCALE);
      const dist = Math.hypot(
        target.centerRe - start.centerRe,
        target.centerIm - start.centerIm,
      );
      const needsArc = dist > Math.max(s0, s1) * 1.4;
      const peakScale = Math.min(2.0, Math.max(s0, s1, dist * 0.7));
      const startTime = performance.now();

      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);

        let nextScale: number;
        let centerWeight: number;

        if (needsArc) {
          if (t < 0.5) {
            const u = easeInOutCubic(t * 2);
            nextScale = Math.exp(
              Math.log(s0) + (Math.log(peakScale) - Math.log(s0)) * u,
            );
            centerWeight = u * 0.5;
          } else {
            const u = easeInOutCubic((t - 0.5) * 2);
            nextScale = Math.exp(
              Math.log(peakScale) + (Math.log(s1) - Math.log(peakScale)) * u,
            );
            centerWeight = 0.5 + u * 0.5;
          }
        } else {
          const eased = easeInOutCubic(t);
          nextScale = Math.exp(Math.log(s0) + (Math.log(s1) - Math.log(s0)) * eased);
          centerWeight =
            Math.abs(s1 - s0) > 1e-15
              ? Math.max(0, Math.min(1, (nextScale - s0) / (s1 - s0)))
              : eased;
        }

        mandelViewportRef.current = {
          centerRe: start.centerRe + (target.centerRe - start.centerRe) * centerWeight,
          centerIm: start.centerIm + (target.centerIm - start.centerIm) * centerWeight,
          scale: nextScale,
        };
        mandelConfigRef.current.maxIter = getEffectiveIter(nextScale);
        mandelDirtyRef.current = true;
        pinOverlayRef.current?.syncPosition();

        if (t < 1) {
          scheduleHudSync();
          presetAnimRafRef.current = window.requestAnimationFrame(step);
        } else {
          mandelViewportRef.current = { ...target };
          mandelConfigRef.current.maxIter = getEffectiveIter(target.scale);
          mandelDirtyRef.current = true;
          pinOverlayRef.current?.syncPosition();
          presetAnimRafRef.current = 0;
          syncHudNow();
          scheduleHashSync();
        }
      };

      presetAnimRafRef.current = window.requestAnimationFrame(step);
    },
    [cancelPresetAnimation, getEffectiveIter, scheduleHashSync, scheduleHudSync, syncHudNow],
  );

  const handleResetMandelbrot = useCallback(() => {
    cancelPresetAnimation();
    clearSelectedMandelbrotPreset();
    mandelViewportRef.current = { ...DEFAULT_MANDELBROT_VIEWPORT };
    mandelConfigRef.current.maxIter = getEffectiveIter(DEFAULT_MANDELBROT_VIEWPORT.scale);
    mandelDirtyRef.current = true;
    pinOverlayRef.current?.syncPosition();
    syncHudNow();
    scheduleHashSync();
  }, [
    cancelPresetAnimation,
    clearSelectedMandelbrotPreset,
    getEffectiveIter,
    scheduleHashSync,
    syncHudNow,
  ]);

  const handleResetJulia = useCallback(() => {
    juliaViewportRef.current = { ...DEFAULT_JULIA_VIEWPORT };
    juliaConfigRef.current.maxIter = getEffectiveIter(DEFAULT_JULIA_VIEWPORT.scale);
    juliaDirtyRef.current = true;
    syncHudNow();
    scheduleHashSync();
  }, [getEffectiveIter, scheduleHashSync, syncHudNow]);

  const handleSelectMandelbrotPreset = useCallback(
    (preset: MandelbrotPreset) => {
      updateSelectedMandelbrotPresetId(preset.id);
      updateSelectedFavoriteId('');
      animateMandelbrotTo(preset.viewport, 1000);
    },
    [animateMandelbrotTo, updateSelectedFavoriteId, updateSelectedMandelbrotPresetId],
  );

  const handleSelectJuliaPreset = useCallback(
    (preset: JuliaPreset) => {
      if (autoWanderRef.current) {
        autoWanderRef.current = false;
        setAutoWander(false);
      }
      updateSelectedJuliaPresetId(preset.id);
      updateSelectedFavoriteId('');
      juliaCRef.current = { ...preset.c };
      juliaConfigRef.current.juliaC = { ...preset.c };
      juliaViewportRef.current = { ...DEFAULT_JULIA_VIEWPORT };
      juliaConfigRef.current.maxIter = getEffectiveIter(DEFAULT_JULIA_VIEWPORT.scale);
      juliaDirtyRef.current = true;
      juliaVisibleRef.current = true;
      setJuliaVisible(true);
      window.requestAnimationFrame(() => {
        pinOverlayRef.current?.syncPosition();
      });
      syncHudNow();
      scheduleHashSync();
    },
    [
      getEffectiveIter,
      scheduleHashSync,
      syncHudNow,
      updateSelectedFavoriteId,
      updateSelectedJuliaPresetId,
    ],
  );

  const handleSaveFavorite = useCallback(
    (rawName: string): boolean => {
      const state = buildSharedState();
      const trimmedName = rawName.trim();
      const name = trimmedName || buildDefaultFavoriteName(state, favorites.length);

      if (favorites.length >= MAX_FAVORITES) {
        showToast(`お気に入りは最大${MAX_FAVORITES}件まで保存できます`, 'error');
        return false;
      }

      const nextSpot: FavoriteSpot = {
        id: createFavoriteId(),
        name,
        createdAt: Date.now(),
        state,
      };
      const nextList = [nextSpot, ...favorites];

      if (!saveFavorites(nextList)) {
        showToast('お気に入りの保存に失敗しました', 'error');
        return false;
      }

      setFavorites(nextList);
      updateSelectedFavoriteId(nextSpot.id);
      clearSelectedMandelbrotPreset();
      clearSelectedJuliaPreset();
      showToast(`お気に入り「${nextSpot.name}」を保存しました`);
      return true;
    },
    [
      buildSharedState,
      clearSelectedJuliaPreset,
      clearSelectedMandelbrotPreset,
      favorites,
      showToast,
      updateSelectedFavoriteId,
    ],
  );

  const handleSelectFavorite = useCallback(
    (favorite: FavoriteSpot) => {
      if (autoWanderRef.current) {
        autoWanderRef.current = false;
        setAutoWander(false);
      }

      const { state } = favorite;

      juliaViewportRef.current = { ...state.juliaViewport };
      juliaCRef.current = { ...state.juliaC };
      juliaConfigRef.current.juliaC = { ...state.juliaC };

      juliaVisibleRef.current = state.juliaVisible;
      setJuliaVisible(state.juliaVisible);

      syncPaletteRef.current = state.syncPalette;
      setSyncPalette(state.syncPalette);

      mandelbrotPaletteRef.current = state.mandelbrotPalette;
      mandelConfigRef.current.paletteIndex = state.mandelbrotPalette;
      setMandelbrotPalette(state.mandelbrotPalette);

      const nextJuliaPalette = state.syncPalette ? state.mandelbrotPalette : state.juliaPalette;
      juliaPaletteRef.current = nextJuliaPalette;
      juliaConfigRef.current.paletteIndex = nextJuliaPalette;
      setJuliaPalette(nextJuliaPalette);

      autoIterRef.current = state.autoIter;
      setAutoIter(state.autoIter);

      manualMaxIterRef.current = state.manualMaxIter;
      setManualMaxIter(state.manualMaxIter);

      juliaConfigRef.current.maxIter = getEffectiveIter(juliaViewportRef.current.scale);
      mandelDirtyRef.current = true;
      juliaDirtyRef.current = true;

      updateSelectedFavoriteId(favorite.id);
      clearSelectedMandelbrotPreset();
      clearSelectedJuliaPreset();

      animateMandelbrotTo(state.mandelViewport, 900);
      window.requestAnimationFrame(() => {
        pinOverlayRef.current?.syncPosition();
      });
      syncHudNow();
      scheduleHashSync();
    },
    [
      animateMandelbrotTo,
      clearSelectedJuliaPreset,
      clearSelectedMandelbrotPreset,
      getEffectiveIter,
      scheduleHashSync,
      syncHudNow,
      updateSelectedFavoriteId,
    ],
  );

  const handleDeleteFavorite = useCallback(
    (id: string) => {
      const target = favorites.find((item) => item.id === id);
      if (!target) {
        return;
      }

      const nextList = favorites.filter((item) => item.id !== id);
      if (!saveFavorites(nextList)) {
        showToast('お気に入りの削除に失敗しました', 'error');
        return;
      }

      setFavorites(nextList);
      if (selectedFavoriteIdRef.current === id) {
        updateSelectedFavoriteId('');
      }
      showToast(`お気に入り「${target.name}」を削除しました`);
    },
    [favorites, showToast, updateSelectedFavoriteId],
  );

  const handleSelectMandelbrotPalette = useCallback(
    (index: number) => {
      mandelbrotPaletteRef.current = index;
      mandelConfigRef.current.paletteIndex = index;
      mandelDirtyRef.current = true;
      setMandelbrotPalette(index);
      if (syncPaletteRef.current) {
        juliaPaletteRef.current = index;
        juliaConfigRef.current.paletteIndex = index;
        juliaDirtyRef.current = true;
        setJuliaPalette(index);
      }
      scheduleHashSync();
    },
    [scheduleHashSync],
  );

  const handleSelectJuliaPalette = useCallback(
    (index: number) => {
      juliaPaletteRef.current = index;
      juliaConfigRef.current.paletteIndex = index;
      juliaDirtyRef.current = true;
      setJuliaPalette(index);
      scheduleHashSync();
    },
    [scheduleHashSync],
  );

  const handleToggleSyncPalette = useCallback(() => {
    setSyncPalette((prev) => {
      const next = !prev;
      syncPaletteRef.current = next;
      if (next) {
        const syncedIndex = mandelbrotPaletteRef.current;
        juliaPaletteRef.current = syncedIndex;
        juliaConfigRef.current.paletteIndex = syncedIndex;
        juliaDirtyRef.current = true;
        setJuliaPalette(syncedIndex);
      }
      scheduleHashSync();
      return next;
    });
  }, [scheduleHashSync]);

  const handleToggleAutoIter = useCallback(() => {
    setAutoIter((prev) => {
      const next = !prev;
      autoIterRef.current = next;
      mandelConfigRef.current.maxIter = getEffectiveIter(mandelViewportRef.current.scale);
      juliaConfigRef.current.maxIter = getEffectiveIter(juliaViewportRef.current.scale);
      mandelDirtyRef.current = true;
      juliaDirtyRef.current = true;
      syncHudNow();
      scheduleHashSync();
      return next;
    });
  }, [getEffectiveIter, scheduleHashSync, syncHudNow]);

  const handleChangeManualIter = useCallback(
    (value: number) => {
      autoIterRef.current = false;
      manualMaxIterRef.current = value;
      setAutoIter(false);
      setManualMaxIter(value);
      mandelConfigRef.current.maxIter = value;
      juliaConfigRef.current.maxIter = value;
      mandelDirtyRef.current = true;
      juliaDirtyRef.current = true;
      syncHudNow();
      scheduleHashSync();
    },
    [scheduleHashSync, syncHudNow],
  );

  const stopAutoWander = useCallback(
    (syncHash = true) => {
      if (!autoWanderRef.current) {
        return;
      }
      autoWanderRef.current = false;
      setAutoWander(false);
      syncHudNow();
      if (syncHash) {
        scheduleHashSync();
      }
    },
    [scheduleHashSync, syncHudNow],
  );

  const handleSelectJuliaPoint = useCallback(
    (nextC: ComplexPoint) => {
      stopAutoWander(false);
      handleJuliaCChange(nextC);
    },
    [handleJuliaCChange, stopAutoWander],
  );

  const handleNudgeJuliaC = useCallback(
    (dxPx: number, dyPx: number, fine: boolean) => {
      if (!juliaVisibleRef.current) {
        return;
      }
      const rect = mandelContainerRef.current?.getBoundingClientRect();
      const height = rect && rect.height > 0 ? rect.height : Math.max(1, window.innerHeight || 600);
      const stepPerPx = (2 * mandelViewportRef.current.scale) / height;
      const step = stepPerPx * (fine ? 0.15 : 1);
      const current = juliaCRef.current;
      const nextC: ComplexPoint = {
        re: current.re + dxPx * step,
        im: current.im + dyPx * step,
      };
      stopAutoWander(false);
      handleJuliaCChange(nextC);
    },
    [handleJuliaCChange, stopAutoWander],
  );

  const toggleAutoWander = useCallback(() => {
    if (autoWanderRef.current) {
      stopAutoWander(true);
      return;
    }

    if (!juliaVisibleRef.current) {
      juliaVisibleRef.current = true;
      setJuliaVisible(true);
    }
    if (hoverEnabledRef.current) {
      hoverEnabledRef.current = false;
      setJuliaHoverMode(false);
    }
    clearSelectedJuliaPreset();
    wanderStateRef.current = createBoundaryWanderState(juliaCRef.current);
    autoWanderRef.current = true;
    setAutoWander(true);
  }, [clearSelectedJuliaPreset, stopAutoWander]);

  const handleChangeWanderSpeed = useCallback((speed: number) => {
    wanderSpeedRef.current = speed;
    setWanderSpeed(speed);
  }, []);

  const toggleJuliaVisible = useCallback(() => {
    setJuliaVisible((prev) => {
      const next = !prev;
      juliaVisibleRef.current = next;
      if (!next && autoWanderRef.current) {
        autoWanderRef.current = false;
        setAutoWander(false);
      }
      scheduleHashSync();
      return next;
    });
  }, [scheduleHashSync]);

  const toggleHoverMode = useCallback(() => {
    setJuliaHoverMode((prev) => {
      const next = !prev;
      hoverEnabledRef.current = next;
      if (next && autoWanderRef.current) {
        autoWanderRef.current = false;
        setAutoWander(false);
        scheduleHashSync();
      }
      return next;
    });
  }, [scheduleHashSync]);

  const toggleHudVisible = useCallback(() => {
    setHudVisible((prev) => !prev);
  }, []);

  const handleZoomByFactor = useCallback(
    (factor: number) => {
      cancelPresetAnimation();
      clearSelectedMandelbrotPreset();
      const nextScale = clampScale(
        mandelViewportRef.current.scale * factor,
        MIN_SCALE,
        MAX_SCALE,
      );
      mandelViewportRef.current = {
        ...mandelViewportRef.current,
        scale: nextScale,
      };
      mandelConfigRef.current.maxIter = getEffectiveIter(nextScale);
      mandelDirtyRef.current = true;
      pinOverlayRef.current?.syncPosition();
      syncHudNow();
      scheduleHashSync();
    },
    [
      cancelPresetAnimation,
      clearSelectedMandelbrotPreset,
      getEffectiveIter,
      scheduleHashSync,
      syncHudNow,
    ],
  );

  const handleExportPng = useCallback(() => {
    const mandelCanvas = mandelCanvasRef.current;
    if (!mandelCanvas || mandelCanvas.width <= 0 || mandelCanvas.height <= 0) {
      showToast('キャンバスの書き出しに失敗しました', 'error');
      return;
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `fractal-explorer-${timestamp}.png`;

    const juliaCanvas = juliaCanvasRef.current;
    const isComposite =
      juliaVisibleRef.current &&
      juliaCanvas !== null &&
      juliaCanvas.width > 0 &&
      juliaCanvas.height > 0;

    let exportCanvas: HTMLCanvasElement = mandelCanvas;

    if (isComposite && juliaCanvas) {
      const isHorizontal = window.innerWidth >= 768;
      const dividerPx = 2;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = isHorizontal
        ? mandelCanvas.width + dividerPx + juliaCanvas.width
        : Math.max(mandelCanvas.width, juliaCanvas.width);
      outCanvas.height = isHorizontal
        ? Math.max(mandelCanvas.height, juliaCanvas.height)
        : mandelCanvas.height + dividerPx + juliaCanvas.height;

      const ctx = outCanvas.getContext('2d');
      if (!ctx) {
        showToast('画像合成コンテキストの初期化に失敗しました', 'error');
        return;
      }

      ctx.fillStyle = '#27272a';
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      ctx.drawImage(mandelCanvas, 0, 0);
      if (isHorizontal) {
        ctx.drawImage(juliaCanvas, mandelCanvas.width + dividerPx, 0);
      } else {
        ctx.drawImage(juliaCanvas, 0, mandelCanvas.height + dividerPx);
      }
      exportCanvas = outCanvas;
    }

    if (typeof exportCanvas.toBlob === 'function') {
      exportCanvas.toBlob(async (blob) => {
        if (blob) {
          const shareResult = await tryMobileSharePng(blob, filename);
          if (shareResult === 'shared') {
            showToast('PNG画像を共有しました');
            return;
          }
          if (shareResult === 'aborted') {
            return;
          }
          triggerDownloadFromBlob(blob, filename);
        } else {
          triggerDownloadFromDataUrl(exportCanvas.toDataURL('image/png'), filename);
        }
        showToast('PNG画像を保存しました');
      }, 'image/png');
    } else {
      triggerDownloadFromDataUrl(exportCanvas.toDataURL('image/png'), filename);
      showToast('PNG画像を保存しました');
    }
  }, [showToast]);

  const handleCopyShareUrl = useCallback(async () => {
    const nextHash = serializeStateToHash(buildSharedState());
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
    const shareUrl = `${window.location.origin}${window.location.pathname}${nextHash}`;

    const shareResult = await tryMobileShareUrl(shareUrl);
    if (shareResult === 'shared') {
      showToast('共有しました');
      return;
    }
    if (shareResult === 'aborted') {
      return;
    }

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      showToast('共有URLをコピーしました');
    } catch {
      try {
        const tempInput = document.createElement('textarea');
        tempInput.value = shareUrl;
        tempInput.setAttribute('readonly', '');
        tempInput.style.position = 'fixed';
        tempInput.style.opacity = '0';
        document.body.appendChild(tempInput);
        tempInput.select();
        const copied = document.execCommand('copy');
        tempInput.remove();
        if (copied) {
          showToast('共有URLをコピーしました');
        } else {
          showToast('URLをアドレスバーに反映しました（手動でコピーしてください）', 'error');
        }
      } catch {
        showToast('URLをアドレスバーに反映しました（手動でコピーしてください）', 'error');
      }
    }
  }, [buildSharedState, showToast]);

  useEffect(() => {
    if (window.innerWidth >= 1024) {
      setPanelOpen(true);
    }

    setFavorites(loadFavorites());

    if (window.location.hash) {
      applyParsedHash(window.location.hash);
    }
    hasHydratedHashRef.current = true;

    const handleHashChange = () => {
      applyParsedHash(window.location.hash);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [applyParsedHash]);

  useEffect(() => {
    hoverEnabledRef.current = juliaHoverMode;
  }, [juliaHoverMode]);

  useEffect(() => {
    if (!autoWander) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      if (!autoWanderRef.current) {
        return;
      }
      rafId = window.requestAnimationFrame(tick);

      if (document.hidden) {
        lastTime = now;
        return;
      }

      const dtSeconds = (now - lastTime) / 1000;
      lastTime = now;

      const rect = mandelContainerRef.current?.getBoundingClientRect();
      const aspect = rect && rect.height > 0 ? rect.width / rect.height : 1;
      const effectiveIter = getEffectiveIter(mandelViewportRef.current.scale);

      const nextC = stepBoundaryWander(
        wanderStateRef.current,
        juliaCRef.current,
        mandelViewportRef.current,
        aspect,
        effectiveIter,
        dtSeconds,
        wanderSpeedRef.current,
      );

      juliaCRef.current = nextC;
      juliaConfigRef.current.juliaC = nextC;
      juliaDirtyRef.current = true;
      pinOverlayRef.current?.syncPosition();
      scheduleHudSync();
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [autoWander, getEffectiveIter, scheduleHudSync]);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      mandelDirtyRef.current = true;
      juliaDirtyRef.current = true;
      pinOverlayRef.current?.syncPosition();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [juliaVisible]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            Boolean(event.target.closest('[role="separator"], [role="menu"], [focusgroup~="menu"]'))))
      ) {
        return;
      }

      if (event.key === 'a' || event.key === 'A') {
        toggleAutoWander();
      } else if (event.key === 'r' || event.key === 'R') {
        handleResetMandelbrot();
      } else if (event.key === 'j' || event.key === 'J') {
        toggleJuliaVisible();
      } else if (event.key === 's' || event.key === 'S') {
        event.preventDefault();
        handleExportPng();
      } else if (event.key === 'h' || event.key === 'H') {
        toggleHudVisible();
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        handleZoomByFactor(1 / 1.5);
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        handleZoomByFactor(1.5);
      } else if (event.key === 'ArrowRight' && juliaVisibleRef.current) {
        event.preventDefault();
        handleNudgeJuliaC(1, 0, event.shiftKey);
      } else if (event.key === 'ArrowLeft' && juliaVisibleRef.current) {
        event.preventDefault();
        handleNudgeJuliaC(-1, 0, event.shiftKey);
      } else if (event.key === 'ArrowUp' && juliaVisibleRef.current) {
        event.preventDefault();
        handleNudgeJuliaC(0, 1, event.shiftKey);
      } else if (event.key === 'ArrowDown' && juliaVisibleRef.current) {
        event.preventDefault();
        handleNudgeJuliaC(0, -1, event.shiftKey);
      } else if (event.key === 'Escape') {
        setHudVisible((prev) => (prev ? prev : true));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      cancelPresetAnimation();
      if (hudSyncTimerRef.current !== null) {
        window.clearTimeout(hudSyncTimerRef.current);
      }
      if (hashSyncTimerRef.current !== null) {
        window.clearTimeout(hashSyncTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [
    cancelPresetAnimation,
    handleExportPng,
    handleNudgeJuliaC,
    handleResetMandelbrot,
    handleZoomByFactor,
    toggleAutoWander,
    toggleHudVisible,
    toggleJuliaVisible,
  ]);

  const getSplitBounds = useCallback(() => {
    const isDesktop = typeof window === 'undefined' || window.innerWidth >= 768;
    return {
      isDesktop,
      min: isDesktop ? MIN_SPLIT_RATIO : MOBILE_MIN_SPLIT_RATIO,
      max: isDesktop ? MAX_SPLIT_RATIO : MOBILE_MAX_SPLIT_RATIO,
    };
  }, []);

  const applySplitRatioToDom = useCallback(
    (ratio: number) => {
      const { isDesktop, min, max } = getSplitBounds();
      const clamped = Math.min(max, Math.max(min, ratio));
      splitRatioRef.current = clamped;

      const container = splitContainerRef.current;
      if (container) {
        container.style.setProperty('--mandel-split', `${clamped}%`);
      }

      const separator = splitSeparatorRef.current;
      if (separator) {
        separator.setAttribute('aria-orientation', isDesktop ? 'vertical' : 'horizontal');
        separator.setAttribute('aria-valuemin', String(min));
        separator.setAttribute('aria-valuemax', String(max));
        separator.setAttribute('aria-valuenow', String(Math.round(clamped)));
      }
    },
    [getSplitBounds],
  );

  useEffect(() => {
    applySplitRatioToDom(splitRatio);
    const handleResize = () => {
      applySplitRatioToDom(splitRatioRef.current);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [applySplitRatioToDom, juliaVisible, splitRatio]);

  const updateSplitFromClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const container = splitContainerRef.current;
      if (!container) {
        return;
      }
      const rect = container.getBoundingClientRect();
      const { isDesktop, min, max } = getSplitBounds();
      const rawRatio = isDesktop
        ? rect.width > 0
          ? ((clientX - rect.left) / rect.width) * 100
          : null
        : rect.height > 0
          ? ((clientY - rect.top) / rect.height) * 100
          : null;
      if (rawRatio === null) {
        return;
      }
      const clamped = Math.min(max, Math.max(min, rawRatio));
      applySplitRatioToDom(clamped);
    },
    [applySplitRatioToDom, getSplitBounds],
  );

  const handleSplitPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    splitPointerIdRef.current = event.pointerId;
    splitDragStartRef.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsResizingSplit(true);
  }, []);

  const handleSplitPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (splitPointerIdRef.current !== event.pointerId) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      updateSplitFromClientPoint(event.clientX, event.clientY);
    },
    [updateSplitFromClientPoint],
  );

  const handleSplitPointerEnd = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (splitPointerIdRef.current !== event.pointerId) {
      return;
    }
    event.stopPropagation();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const dragStart = splitDragStartRef.current;
    const movedDist = dragStart
      ? Math.hypot(event.clientX - dragStart.x, event.clientY - dragStart.y)
      : Infinity;

    splitPointerIdRef.current = null;
    splitDragStartRef.current = null;
    setIsResizingSplit(false);

    if (event.type === 'pointerup' && movedDist < 6) {
      const now = performance.now();
      if (now - lastSplitTapTimeRef.current < 320) {
        lastSplitTapTimeRef.current = 0;
        setSplitRatio(DEFAULT_SPLIT_RATIO);
        return;
      }
      lastSplitTapTimeRef.current = now;
    }

    setSplitRatio(splitRatioRef.current);
  }, []);

  const handleSplitKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      const { min, max } = getSplitBounds();
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        setSplitRatio((prev) => Math.max(min, prev - 2));
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        event.stopPropagation();
        setSplitRatio((prev) => Math.min(max, prev + 2));
      } else if (event.key === 'Home') {
        event.preventDefault();
        event.stopPropagation();
        setSplitRatio(min);
      } else if (event.key === 'End') {
        event.preventDefault();
        event.stopPropagation();
        setSplitRatio(max);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        setSplitRatio(DEFAULT_SPLIT_RATIO);
      }
    },
    [getSplitBounds],
  );

  const layoutTrigger = `${juliaVisible}`;

  return (
    <main className="app-viewport flex flex-col bg-zinc-950">
      <TopToolbar
        juliaVisible={juliaVisible}
        juliaHoverMode={juliaHoverMode}
        autoWander={autoWander}
        hudVisible={hudVisible}
        panelOpen={panelOpen}
        onToggleJuliaVisible={toggleJuliaVisible}
        onToggleHoverMode={toggleHoverMode}
        onToggleAutoWander={toggleAutoWander}
        onExportPng={handleExportPng}
        onShareUrl={handleCopyShareUrl}
        onToggleHudVisible={toggleHudVisible}
        onTogglePanel={() => setPanelOpen((prev) => !prev)}
      />

      <ControlPanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        mandelbrotPalette={mandelbrotPalette}
        juliaPalette={juliaPalette}
        syncPalette={syncPalette}
        autoIter={autoIter}
        effectiveMandelIter={hud.mandelIter}
        manualMaxIter={manualMaxIter}
        autoWander={autoWander}
        wanderSpeed={wanderSpeed}
        favorites={favorites}
        selectedMandelbrotPresetId={selectedMandelbrotPresetId}
        selectedJuliaPresetId={selectedJuliaPresetId}
        selectedFavoriteId={selectedFavoriteId}
        onSelectMandelbrotPreset={handleSelectMandelbrotPreset}
        onSelectJuliaPreset={handleSelectJuliaPreset}
        onSaveFavorite={handleSaveFavorite}
        onSelectFavorite={handleSelectFavorite}
        onDeleteFavorite={handleDeleteFavorite}
        onToggleSyncPalette={handleToggleSyncPalette}
        onSelectMandelbrotPalette={handleSelectMandelbrotPalette}
        onSelectJuliaPalette={handleSelectJuliaPalette}
        onToggleAutoIter={handleToggleAutoIter}
        onChangeManualIter={handleChangeManualIter}
        onToggleAutoWander={toggleAutoWander}
        onChangeWanderSpeed={handleChangeWanderSpeed}
      />

      <Toast message={toast?.message ?? null} variant={toast?.variant} />

      {/* Split viewport container (side-by-side on md+, stacked on mobile) */}
      <div
        ref={splitContainerRef}
        className="flex min-h-0 w-full flex-1 flex-col md:flex-row"
      >
        {/* Mandelbrot Pane */}
        <section
          ref={mandelContainerRef}
          aria-label="マンデルブロ集合ビュー"
          className={`relative min-h-0 min-w-0 flex-1 overflow-hidden ${
            juliaVisible ? 'mandel-split-pane' : ''
          }`}
        >
          <FractalCanvas
            canvasRef={mandelCanvasRef}
            viewportRef={mandelViewportRef}
            dirtyRef={mandelDirtyRef}
            renderConfigRef={mandelConfigRef}
            onViewportMutate={handleMandelViewportMutate}
            onInteractionStart={cancelPresetAnimation}
            onSelectPoint={juliaVisible ? handleSelectJuliaPoint : undefined}
            onHoverPoint={juliaVisible ? handleJuliaCChange : undefined}
            hoverEnabledRef={hoverEnabledRef}
            layoutTrigger={layoutTrigger}
            cursorMode={juliaVisible && juliaHoverMode ? 'crosshair' : 'grab'}
            ariaLabel="マンデルブロ集合キャンバス"
          />

          {juliaVisible && (
            <JuliaPinOverlay
              ref={pinOverlayRef}
              containerRef={mandelContainerRef}
              viewportRef={mandelViewportRef}
              juliaCRef={juliaCRef}
              onJuliaCChange={handleJuliaCChange}
              hoverMode={juliaHoverMode}
              autoWander={autoWander}
              onDragStart={() => stopAutoWander(true)}
            />
          )}

          {hudVisible && (
            <aside
              aria-label="マンデルブロ座標情報"
              className={`safe-mandel-hud pointer-events-none absolute z-10 flex items-end ${
                juliaVisible ? 'safe-mandel-hud--split' : ''
              }`}
            >
              {/* Mobile compact expandable pill */}
              <div className="pointer-events-auto flex max-w-full flex-col rounded-xl border border-zinc-800/85 bg-zinc-950/75 px-2 py-1 shadow-lg backdrop-blur-md md:hidden">
                {mandelHudExpanded && (
                  <div className="mb-1.5 space-y-0.5 border-b border-zinc-800/70 pb-1.5 font-mono text-[10px] text-zinc-300">
                    <div>
                      <span className="text-zinc-500">Re </span>
                      {formatCoord(hud.mandelRe, hud.mandelMag)}
                    </div>
                    <div>
                      <span className="text-zinc-500">Im </span>
                      {formatCoord(hud.mandelIm, hud.mandelMag)}
                    </div>
                    <div className="text-zinc-400">
                      Iter <strong className="font-semibold text-zinc-200">{hud.mandelIter}</strong>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMandelHudExpanded((prev) => !prev)}
                    aria-expanded={mandelHudExpanded}
                    aria-label="マンデルブロ詳細座標を切替"
                    className="inline-flex min-w-0 items-center gap-1.5 rounded-md py-0.5 text-left transition hover:text-zinc-100"
                  >
                    <span className="rounded border border-sky-400/30 bg-sky-400/10 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-sky-400">
                      Mandelbrot
                    </span>
                    <span className="truncate font-mono text-[11px] font-semibold text-sky-400">
                      {formatMagnification(hud.mandelMag)}
                    </span>
                    {mandelHudExpanded ? (
                      <ChevronDown className="h-3 w-3 shrink-0 text-zinc-400" aria-hidden="true" />
                    ) : (
                      <ChevronUp className="h-3 w-3 shrink-0 text-zinc-400" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetMandelbrot}
                    aria-label="マンデルブロ集合をリセット"
                    title="マンデルブロ集合を全体表示にリセット (R)"
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-900/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-200 transition hover:border-sky-400/50 hover:text-sky-300 active:scale-95"
                  >
                    <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {/* Desktop full card */}
              <div className="pointer-events-auto hidden max-w-full flex-col gap-1 rounded-xl border border-zinc-800/90 bg-zinc-950/85 px-3 py-2 shadow-lg backdrop-blur-md md:flex">
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded border border-sky-400/30 bg-sky-400/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                    Mandelbrot
                  </span>
                  <button
                    type="button"
                    onClick={handleResetMandelbrot}
                    title="マンデルブロ集合を全体表示にリセット (R)"
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-900/80 px-2 py-0.5 text-[11px] font-medium text-zinc-200 transition hover:border-sky-400/50 hover:text-sky-300 active:scale-95"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Reset
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-zinc-300">
                  <span>
                    <span className="text-zinc-500">Re </span>
                    {formatCoord(hud.mandelRe, hud.mandelMag)}
                  </span>
                  <span>
                    <span className="text-zinc-500">Im </span>
                    {formatCoord(hud.mandelIm, hud.mandelMag)}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-400">
                  <span>
                    Zoom{' '}
                    <strong className="font-semibold text-sky-400">
                      {formatMagnification(hud.mandelMag)}
                    </strong>
                  </span>
                  <span>
                    Iter <strong className="font-semibold text-zinc-200">{hud.mandelIter}</strong>
                  </span>
                </div>
              </div>
            </aside>
          )}
        </section>

        {/* Responsive resizable divider handle (vertical split on mobile, horizontal split on md+) */}
        {juliaVisible && (
          <div
            ref={splitSeparatorRef}
            role="separator"
            aria-orientation="vertical"
            aria-label="マンデルブロ集合とジュリア集合の表示比率を調整"
            aria-valuenow={Math.round(splitRatio)}
            aria-valuemin={MIN_SPLIT_RATIO}
            aria-valuemax={MAX_SPLIT_RATIO}
            tabIndex={0}
            title="ドラッグで表示比率を調整（ダブルクリックで50:50に戻す）"
            onPointerDown={handleSplitPointerDown}
            onPointerMove={handleSplitPointerMove}
            onPointerUp={handleSplitPointerEnd}
            onPointerCancel={handleSplitPointerEnd}
            onDoubleClick={() => setSplitRatio(DEFAULT_SPLIT_RATIO)}
            onKeyDown={handleSplitKeyDown}
            className={`relative z-20 flex h-px w-full shrink-0 cursor-row-resize touch-none select-none items-center justify-center transition-colors focus:outline-none md:h-auto md:w-px md:cursor-col-resize ${
              isResizingSplit ? 'bg-sky-400' : 'bg-zinc-800 hover:bg-sky-400/80 focus-visible:bg-sky-400'
            }`}
          >
            <span className="group absolute left-0 right-0 -top-3 -bottom-3 flex items-center justify-center md:top-0 md:bottom-0 md:-left-1.5 md:-right-1.5">
              <span
                aria-hidden="true"
                className={`h-1 w-10 rounded-full transition-colors md:h-10 md:w-1 ${
                  isResizingSplit
                    ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]'
                    : 'bg-zinc-600/80 group-hover:bg-sky-400'
                }`}
              />
            </span>
          </div>
        )}

        {/* Julia Pane */}
        {juliaVisible && (
          <section
            aria-label="ジュリア集合ビュー"
            className="relative min-h-0 min-w-0 flex-1 overflow-hidden"
          >
            <FractalCanvas
              canvasRef={juliaCanvasRef}
              viewportRef={juliaViewportRef}
              dirtyRef={juliaDirtyRef}
              renderConfigRef={juliaConfigRef}
              onViewportMutate={handleJuliaViewportMutate}
              layoutTrigger={layoutTrigger}
              ariaLabel="ジュリア集合キャンバス"
            />

            {hudVisible && (
              <aside
                aria-label="ジュリア集合情報"
                className="safe-julia-hud pointer-events-none absolute z-10 flex items-end"
              >
                {/* Mobile compact expandable pill */}
                <div className="pointer-events-auto flex max-w-full flex-col rounded-xl border border-zinc-800/85 bg-zinc-950/75 px-2 py-1 shadow-lg backdrop-blur-md md:hidden">
                  {juliaHudExpanded && (
                    <div className="mb-1.5 space-y-0.5 border-b border-zinc-800/70 pb-1.5 font-mono text-[10px] text-zinc-300">
                      <div>
                        <span className="text-zinc-500">c = </span>
                        <span className="text-amber-300">
                          {formatJuliaC(hud.juliaCRe, hud.juliaCIm, hud.mandelMag)}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-zinc-400">
                        <span>
                          Zoom{' '}
                          <strong className="font-semibold text-amber-400">
                            {formatMagnification(hud.juliaMag)}
                          </strong>
                        </span>
                        <span>
                          Iter <strong className="font-semibold text-zinc-200">{hud.juliaIter}</strong>
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setJuliaHudExpanded((prev) => !prev)}
                      aria-expanded={juliaHudExpanded}
                      aria-label="ジュリア詳細情報を切替"
                      className="inline-flex min-w-0 items-center gap-1.5 rounded-md py-0.5 text-left transition hover:text-zinc-100"
                    >
                      <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-400">
                        Julia
                      </span>
                      <span className="truncate font-mono text-[11px] text-amber-300">
                        {formatCompactJuliaC(hud.juliaCRe, hud.juliaCIm)}
                        <span className="text-zinc-500"> · </span>
                        <strong className="font-semibold text-amber-400">
                          {formatMagnification(hud.juliaMag)}
                        </strong>
                      </span>
                      {juliaHudExpanded ? (
                        <ChevronDown className="h-3 w-3 shrink-0 text-zinc-400" aria-hidden="true" />
                      ) : (
                        <ChevronUp className="h-3 w-3 shrink-0 text-zinc-400" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetJulia}
                      aria-label="ジュリア集合をリセット"
                      title="ジュリア集合の視点をリセット"
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-900/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-300 active:scale-95"
                    >
                      <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                {/* Desktop full card */}
                <div className="pointer-events-auto hidden max-w-full flex-col gap-1 rounded-xl border border-zinc-800/90 bg-zinc-950/85 px-3 py-2 shadow-lg backdrop-blur-md md:flex">
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                      Julia Set
                    </span>
                    <button
                      type="button"
                      onClick={handleResetJulia}
                      title="ジュリア集合の視点をリセット"
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-900/80 px-2 py-0.5 text-[11px] font-medium text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-300 active:scale-95"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Reset
                    </button>
                  </div>
                  <div className="font-mono text-[11px] text-zinc-300">
                    <span className="text-zinc-500">c = </span>
                    <span className="text-amber-300">
                      {formatJuliaC(hud.juliaCRe, hud.juliaCIm, hud.mandelMag)}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-400">
                    <span>
                      Zoom{' '}
                      <strong className="font-semibold text-amber-400">
                        {formatMagnification(hud.juliaMag)}
                      </strong>
                    </span>
                    <span>
                      Iter <strong className="font-semibold text-zinc-200">{hud.juliaIter}</strong>
                    </span>
                  </div>
                </div>
              </aside>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
