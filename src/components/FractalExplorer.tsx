'use client';

import { Eye, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import ControlPanel from '@/components/ControlPanel';
import FractalCanvas from '@/components/FractalCanvas';
import JuliaPinOverlay, { type JuliaPinOverlayHandle } from '@/components/JuliaPinOverlay';
import Toast from '@/components/Toast';
import TopToolbar from '@/components/TopToolbar';
import { DEFAULT_PALETTE_INDEX } from '@/constants/palettes';
import type { FractalRenderConfig } from '@/hooks/useWebGLFractal';
import type {
  ComplexPoint,
  JuliaPreset,
  MandelbrotPreset,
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
  parseStateFromHash,
  serializeStateToHash,
  type SharedFractalState,
} from '@/utils/urlHash';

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

function formatJuliaC(re: number, im: number): string {
  const reStr = re >= 0 ? `+${re.toFixed(4)}` : re.toFixed(4);
  const imAbs = Math.abs(im).toFixed(4);
  const imSign = im >= 0 ? '+' : '-';
  return `${reStr} ${imSign} ${imAbs}i`;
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
  const mandelContainerRef = useRef<HTMLDivElement | null>(null);
  const mandelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const juliaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pinOverlayRef = useRef<JuliaPinOverlayHandle | null>(null);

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

  const [panelOpen, setPanelOpen] = useState(false);
  const [uiVisible, setUiVisible] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);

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
      window.requestAnimationFrame(() => {
        pinOverlayRef.current?.syncPosition();
      });
      syncHudNow();
    },
    [getEffectiveIter, syncHudNow],
  );

  const handleMandelViewportMutate = useCallback(() => {
    mandelConfigRef.current.maxIter = getEffectiveIter(mandelViewportRef.current.scale);
    mandelDirtyRef.current = true;
    pinOverlayRef.current?.syncPosition();
    scheduleHudSync();
    scheduleHashSync();
  }, [getEffectiveIter, scheduleHashSync, scheduleHudSync]);

  const handleJuliaViewportMutate = useCallback(() => {
    juliaConfigRef.current.maxIter = getEffectiveIter(juliaViewportRef.current.scale);
    juliaDirtyRef.current = true;
    scheduleHudSync();
    scheduleHashSync();
  }, [getEffectiveIter, scheduleHashSync, scheduleHudSync]);

  const handleJuliaCChange = useCallback(
    (nextC: ComplexPoint) => {
      juliaCRef.current = nextC;
      juliaConfigRef.current.juliaC = nextC;
      juliaDirtyRef.current = true;
      pinOverlayRef.current?.syncPosition();
      scheduleHudSync();
      scheduleHashSync();
    },
    [scheduleHashSync, scheduleHudSync],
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
    mandelViewportRef.current = { ...DEFAULT_MANDELBROT_VIEWPORT };
    mandelConfigRef.current.maxIter = getEffectiveIter(DEFAULT_MANDELBROT_VIEWPORT.scale);
    mandelDirtyRef.current = true;
    pinOverlayRef.current?.syncPosition();
    syncHudNow();
    scheduleHashSync();
  }, [cancelPresetAnimation, getEffectiveIter, scheduleHashSync, syncHudNow]);

  const handleResetJulia = useCallback(() => {
    juliaViewportRef.current = { ...DEFAULT_JULIA_VIEWPORT };
    juliaConfigRef.current.maxIter = getEffectiveIter(DEFAULT_JULIA_VIEWPORT.scale);
    juliaDirtyRef.current = true;
    syncHudNow();
    scheduleHashSync();
  }, [getEffectiveIter, scheduleHashSync, syncHudNow]);

  const handleSelectMandelbrotPreset = useCallback(
    (preset: MandelbrotPreset) => {
      animateMandelbrotTo(preset.viewport, 1000);
    },
    [animateMandelbrotTo],
  );

  const handleSelectJuliaPreset = useCallback(
    (preset: JuliaPreset) => {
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
    [getEffectiveIter, scheduleHashSync, syncHudNow],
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

  const toggleJuliaVisible = useCallback(() => {
    setJuliaVisible((prev) => {
      const next = !prev;
      juliaVisibleRef.current = next;
      scheduleHashSync();
      return next;
    });
  }, [scheduleHashSync]);

  const toggleHoverMode = useCallback(() => {
    setJuliaHoverMode((prev) => {
      const next = !prev;
      hoverEnabledRef.current = next;
      return next;
    });
  }, []);

  const toggleUiVisible = useCallback(() => {
    setUiVisible((prev) => !prev);
  }, []);

  const handleZoomByFactor = useCallback(
    (factor: number) => {
      cancelPresetAnimation();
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
    [cancelPresetAnimation, getEffectiveIter, scheduleHashSync, syncHudNow],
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
      exportCanvas.toBlob((blob) => {
        if (blob) {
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
        event.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (event.key === 'r' || event.key === 'R') {
        handleResetMandelbrot();
      } else if (event.key === 'j' || event.key === 'J') {
        toggleJuliaVisible();
      } else if (event.key === 's' || event.key === 'S') {
        event.preventDefault();
        handleExportPng();
      } else if (event.key === 'h' || event.key === 'H') {
        toggleUiVisible();
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        handleZoomByFactor(1 / 1.5);
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        handleZoomByFactor(1.5);
      } else if (event.key === 'Escape') {
        setUiVisible((prev) => (prev ? prev : true));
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
    handleResetMandelbrot,
    handleZoomByFactor,
    toggleJuliaVisible,
    toggleUiVisible,
  ]);

  return (
    <main className="relative h-dvh w-dvw overflow-hidden bg-zinc-950">
      {uiVisible ? (
        <>
          <TopToolbar
            juliaVisible={juliaVisible}
            juliaHoverMode={juliaHoverMode}
            panelOpen={panelOpen}
            onToggleJuliaVisible={toggleJuliaVisible}
            onToggleHoverMode={toggleHoverMode}
            onResetMandelbrot={handleResetMandelbrot}
            onExportPng={handleExportPng}
            onShareUrl={handleCopyShareUrl}
            onHideUi={() => setUiVisible(false)}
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
            onSelectMandelbrotPreset={handleSelectMandelbrotPreset}
            onSelectJuliaPreset={handleSelectJuliaPreset}
            onToggleSyncPalette={handleToggleSyncPalette}
            onSelectMandelbrotPalette={handleSelectMandelbrotPalette}
            onSelectJuliaPalette={handleSelectJuliaPalette}
            onToggleAutoIter={handleToggleAutoIter}
            onChangeManualIter={handleChangeManualIter}
          />
        </>
      ) : (
        <button
          type="button"
          onClick={() => setUiVisible(true)}
          title="UIを表示 (H)"
          className="fixed right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-xl border border-zinc-800/80 bg-zinc-950/75 px-3 py-1.5 text-xs font-medium text-zinc-200 opacity-45 shadow-lg backdrop-blur-md transition hover:opacity-100 focus-visible:opacity-100 sm:right-4 sm:top-4"
        >
          <Eye className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          <span>UI表示 (H)</span>
        </button>
      )}

      <Toast message={toast?.message ?? null} variant={toast?.variant} />

      {/* Split viewport container (side-by-side on md+, stacked on mobile) */}
      <div className="flex h-full w-full flex-col md:flex-row">
        {/* Mandelbrot Pane */}
        <section
          ref={mandelContainerRef}
          aria-label="マンデルブロ集合ビュー"
          className={`relative min-h-0 min-w-0 flex-1 overflow-hidden ${
            juliaVisible ? 'border-b border-zinc-800 md:border-b-0 md:border-r' : ''
          }`}
        >
          <FractalCanvas
            canvasRef={mandelCanvasRef}
            viewportRef={mandelViewportRef}
            dirtyRef={mandelDirtyRef}
            renderConfigRef={mandelConfigRef}
            onViewportMutate={handleMandelViewportMutate}
            onInteractionStart={cancelPresetAnimation}
            onSelectPoint={juliaVisible ? handleJuliaCChange : undefined}
            onHoverPoint={juliaVisible ? handleJuliaCChange : undefined}
            hoverEnabledRef={hoverEnabledRef}
            layoutTrigger={juliaVisible}
            cursorMode={juliaVisible && juliaHoverMode ? 'crosshair' : 'grab'}
            ariaLabel="マンデルブロ集合キャンバス"
          />

          {juliaVisible && uiVisible && (
            <JuliaPinOverlay
              ref={pinOverlayRef}
              containerRef={mandelContainerRef}
              viewportRef={mandelViewportRef}
              juliaCRef={juliaCRef}
              onJuliaCChange={handleJuliaCChange}
              hoverMode={juliaHoverMode}
            />
          )}

          {uiVisible && (
            <aside
              aria-label="マンデルブロ座標情報"
              className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-10 flex items-end sm:bottom-3.5 sm:left-3.5 sm:right-auto"
            >
              <div className="pointer-events-auto flex max-w-full flex-col gap-1 rounded-xl border border-zinc-800/90 bg-zinc-950/85 px-3 py-2 shadow-lg backdrop-blur-md">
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
              layoutTrigger={juliaVisible}
              ariaLabel="ジュリア集合キャンバス"
            />

            {uiVisible && (
              <aside
                aria-label="ジュリア集合情報"
                className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-10 flex items-end sm:bottom-3.5 sm:left-3.5 sm:right-auto"
              >
                <div className="pointer-events-auto flex max-w-full flex-col gap-1 rounded-xl border border-zinc-800/90 bg-zinc-950/85 px-3 py-2 shadow-lg backdrop-blur-md">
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
                      {formatJuliaC(hud.juliaCRe, hud.juliaCIm)}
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
