import { DEFAULT_PALETTE_INDEX, PALETTES } from '@/constants/palettes';
import type { FavoriteSpot, SharedFractalState, ViewportState } from '@/types/fractal';
import {
  clampScale,
  DEFAULT_JULIA_VIEWPORT,
  getMagnification,
  MAX_ITER_LIMIT,
  MAX_SCALE,
  MIN_SCALE,
} from '@/utils/doubleSingle';

export const FAVORITES_STORAGE_KEY = 'fractal-explorer:favorites:v1';
export const MAX_FAVORITES = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function clampPaletteIndex(index: number): number {
  return Math.max(0, Math.min(PALETTES.length - 1, Math.round(index)));
}

function clampIter(iter: number): number {
  return Math.max(100, Math.min(MAX_ITER_LIMIT, Math.round(iter)));
}

function parseViewport(raw: unknown): ViewportState | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (!isFiniteNumber(raw.centerRe) || !isFiniteNumber(raw.centerIm) || !isFiniteNumber(raw.scale)) {
    return null;
  }
  if (raw.scale <= 0) {
    return null;
  }
  return {
    centerRe: raw.centerRe,
    centerIm: raw.centerIm,
    scale: clampScale(raw.scale, MIN_SCALE, MAX_SCALE),
  };
}

function parseSharedState(raw: unknown): SharedFractalState | null {
  if (!isRecord(raw)) {
    return null;
  }

  const mandelViewport = parseViewport(raw.mandelViewport);
  if (!mandelViewport) {
    return null;
  }

  const juliaViewport = parseViewport(raw.juliaViewport) ?? { ...DEFAULT_JULIA_VIEWPORT };

  if (!isRecord(raw.juliaC) || !isFiniteNumber(raw.juliaC.re) || !isFiniteNumber(raw.juliaC.im)) {
    return null;
  }

  const mandelbrotPalette = isFiniteNumber(raw.mandelbrotPalette)
    ? clampPaletteIndex(raw.mandelbrotPalette)
    : DEFAULT_PALETTE_INDEX;
  const syncPalette = typeof raw.syncPalette === 'boolean' ? raw.syncPalette : true;
  const rawJuliaPalette = isFiniteNumber(raw.juliaPalette)
    ? clampPaletteIndex(raw.juliaPalette)
    : mandelbrotPalette;

  return {
    mandelViewport,
    juliaViewport,
    juliaC: { re: raw.juliaC.re, im: raw.juliaC.im },
    juliaVisible: typeof raw.juliaVisible === 'boolean' ? raw.juliaVisible : true,
    mandelbrotPalette,
    juliaPalette: syncPalette ? mandelbrotPalette : rawJuliaPalette,
    syncPalette,
    autoIter: typeof raw.autoIter === 'boolean' ? raw.autoIter : true,
    manualMaxIter: isFiniteNumber(raw.manualMaxIter) ? clampIter(raw.manualMaxIter) : 500,
  };
}

/**
 * Generates a unique identifier for a saved favorite spot.
 */
export function createFavoriteId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Formats magnification concisely for favorite spot labels and summaries.
 */
export function formatFavoriteMagnification(scale: number): string {
  const mag = getMagnification(scale);
  if (mag >= 1e5) {
    return `${mag.toExponential(1)}×`;
  }
  if (mag >= 100) {
    return `${Math.round(mag).toLocaleString('en-US')}×`;
  }
  return `${mag.toFixed(1)}×`;
}

/**
 * Builds a default name when the user saves a favorite without entering a title.
 */
export function buildDefaultFavoriteName(
  state: SharedFractalState,
  existingCount: number,
): string {
  return `スポット #${existingCount + 1} (${formatFavoriteMagnification(state.mandelViewport.scale)})`;
}

/**
 * Loads validated favorite spots from localStorage, skipping corrupt entries.
 */
export function loadFavorites(): FavoriteSpot[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const rawJson = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!rawJson) {
      return [];
    }
    const parsed: unknown = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const result: FavoriteSpot[] = [];
    for (const item of parsed) {
      if (!isRecord(item)) {
        continue;
      }
      if (typeof item.id !== 'string' || item.id.trim() === '') {
        continue;
      }
      if (typeof item.name !== 'string' || item.name.trim() === '') {
        continue;
      }
      if (!isFiniteNumber(item.createdAt)) {
        continue;
      }
      const state = parseSharedState(item.state);
      if (!state) {
        continue;
      }
      result.push({
        id: item.id,
        name: item.name.trim(),
        createdAt: item.createdAt,
        state,
      });
      if (result.length >= MAX_FAVORITES) {
        break;
      }
    }
    return result;
  } catch {
    return [];
  }
}

/**
 * Persists favorite spots to localStorage.
 */
export function saveFavorites(favorites: FavoriteSpot[]): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    window.localStorage.setItem(
      FAVORITES_STORAGE_KEY,
      JSON.stringify(favorites.slice(0, MAX_FAVORITES)),
    );
    return true;
  } catch {
    return false;
  }
}
