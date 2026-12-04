import { PALETTES } from '@/constants/palettes';
import type { ComplexPoint, ViewportState } from '@/types/fractal';
import {
  clampScale,
  DEFAULT_JULIA_VIEWPORT,
  MAX_ITER_LIMIT,
  MAX_SCALE,
  MIN_SCALE,
} from '@/utils/doubleSingle';

export interface SharedFractalState {
  mandelViewport: ViewportState;
  juliaViewport: ViewportState;
  juliaC: ComplexPoint;
  juliaVisible: boolean;
  mandelbrotPalette: number;
  juliaPalette: number;
  syncPalette: boolean;
  autoIter: boolean;
  manualMaxIter: number;
}

function parseFiniteNumber(value: string | null): number | null {
  if (value === null || value.trim() === '') {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function clampPaletteIndex(index: number): number {
  return Math.max(0, Math.min(PALETTES.length - 1, Math.round(index)));
}

function clampIter(iter: number): number {
  return Math.max(100, Math.min(MAX_ITER_LIMIT, Math.round(iter)));
}

function isDefaultJuliaViewport(vp: ViewportState): boolean {
  return (
    Math.abs(vp.centerRe - DEFAULT_JULIA_VIEWPORT.centerRe) < 1e-12 &&
    Math.abs(vp.centerIm - DEFAULT_JULIA_VIEWPORT.centerIm) < 1e-12 &&
    Math.abs(vp.scale - DEFAULT_JULIA_VIEWPORT.scale) < 1e-12
  );
}

export function serializeStateToHash(state: SharedFractalState): string {
  const params = new URLSearchParams();
  params.set('re', String(state.mandelViewport.centerRe));
  params.set('im', String(state.mandelViewport.centerIm));
  params.set('scale', String(state.mandelViewport.scale));
  params.set('jre', String(state.juliaC.re));
  params.set('jim', String(state.juliaC.im));
  params.set('jv', state.juliaVisible ? '1' : '0');
  params.set('mp', String(clampPaletteIndex(state.mandelbrotPalette)));
  params.set('jp', String(clampPaletteIndex(state.juliaPalette)));
  params.set('sync', state.syncPalette ? '1' : '0');
  params.set('auto', state.autoIter ? '1' : '0');

  if (!state.autoIter) {
    params.set('iter', String(clampIter(state.manualMaxIter)));
  }

  if (!isDefaultJuliaViewport(state.juliaViewport)) {
    params.set('jcre', String(state.juliaViewport.centerRe));
    params.set('jcim', String(state.juliaViewport.centerIm));
    params.set('jscale', String(state.juliaViewport.scale));
  }

  return `#${params.toString()}`;
}

export function parseStateFromHash(hash: string): Partial<SharedFractalState> | null {
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!cleaned) {
    return null;
  }

  const params = new URLSearchParams(cleaned);
  const result: Partial<SharedFractalState> = {};
  let hasRecognized = false;

  const re = parseFiniteNumber(params.get('re'));
  const im = parseFiniteNumber(params.get('im'));
  const scale = parseFiniteNumber(params.get('scale'));
  if (re !== null && im !== null && scale !== null && scale > 0) {
    result.mandelViewport = {
      centerRe: re,
      centerIm: im,
      scale: clampScale(scale, MIN_SCALE, MAX_SCALE),
    };
    hasRecognized = true;
  }

  const jre = parseFiniteNumber(params.get('jre'));
  const jim = parseFiniteNumber(params.get('jim'));
  if (jre !== null && jim !== null) {
    result.juliaC = { re: jre, im: jim };
    hasRecognized = true;
  }

  const jcre = parseFiniteNumber(params.get('jcre'));
  const jcim = parseFiniteNumber(params.get('jcim'));
  const jscale = parseFiniteNumber(params.get('jscale'));
  if (jcre !== null && jcim !== null && jscale !== null && jscale > 0) {
    result.juliaViewport = {
      centerRe: jcre,
      centerIm: jcim,
      scale: clampScale(jscale, MIN_SCALE, MAX_SCALE),
    };
    hasRecognized = true;
  }

  const jv = params.get('jv');
  if (jv === '1' || jv === '0') {
    result.juliaVisible = jv === '1';
    hasRecognized = true;
  }

  const mp = parseFiniteNumber(params.get('mp'));
  if (mp !== null) {
    result.mandelbrotPalette = clampPaletteIndex(mp);
    hasRecognized = true;
  }

  const jp = parseFiniteNumber(params.get('jp'));
  if (jp !== null) {
    result.juliaPalette = clampPaletteIndex(jp);
    hasRecognized = true;
  }

  const sync = params.get('sync');
  if (sync === '1' || sync === '0') {
    result.syncPalette = sync === '1';
    hasRecognized = true;
  }

  const auto = params.get('auto');
  if (auto === '1' || auto === '0') {
    result.autoIter = auto === '1';
    hasRecognized = true;
  }

  const iter = parseFiniteNumber(params.get('iter'));
  if (iter !== null) {
    result.manualMaxIter = clampIter(iter);
    hasRecognized = true;
  }

  return hasRecognized ? result : null;
}
