import type { ComplexPoint, ViewportState } from '@/types/fractal';

export const DEFAULT_MANDELBROT_VIEWPORT: ViewportState = {
  centerRe: -0.5,
  centerIm: 0.0,
  scale: 1.5,
};

export const DEFAULT_JULIA_VIEWPORT: ViewportState = {
  centerRe: 0.0,
  centerIm: 0.0,
  scale: 1.5,
};

export const DEFAULT_JULIA_C: ComplexPoint = {
  re: -0.7269,
  im: 0.1889,
};

export const MIN_SCALE = 1e-13;
export const MAX_SCALE = 4.0;
export const MAX_ITER_LIMIT = 2500;

/**
 * Splits a 64-bit IEEE 754 float into a Double-Single pair [hi, lo] of 32-bit floats
 * so WebGL shaders can perform emulated ~48-bit significand arithmetic.
 */
export function splitDouble(val: number): [number, number] {
  const hi = Math.fround(val);
  const lo = Math.fround(val - hi);
  return [hi, lo];
}

/**
 * Converts CSS pixel coordinates on a canvas to complex plane coordinates.
 */
export function screenToComplex(
  xPx: number,
  yPx: number,
  width: number,
  height: number,
  viewport: ViewportState,
): ComplexPoint {
  if (width <= 0 || height <= 0) {
    return { re: viewport.centerRe, im: viewport.centerIm };
  }
  const aspect = width / height;
  const nx = (xPx / width) * 2 - 1;
  const ny = (1 - yPx / height) * 2 - 1;
  return {
    re: viewport.centerRe + nx * aspect * viewport.scale,
    im: viewport.centerIm + ny * viewport.scale,
  };
}

/**
 * Converts complex plane coordinates to CSS pixel coordinates on a canvas.
 */
export function complexToScreen(
  re: number,
  im: number,
  width: number,
  height: number,
  viewport: ViewportState,
): { x: number; y: number } {
  if (width <= 0 || height <= 0 || viewport.scale <= 0) {
    return { x: 0, y: 0 };
  }
  const aspect = width / height;
  const nx = (re - viewport.centerRe) / (aspect * viewport.scale);
  const ny = (im - viewport.centerIm) / viewport.scale;
  return {
    x: ((nx + 1) / 2) * width,
    y: (1 - (ny + 1) / 2) * height,
  };
}

/**
 * Clamps a viewport scale to supported Double-Single zoom bounds.
 */
export function clampScale(
  scale: number,
  minScale: number = MIN_SCALE,
  maxScale: number = MAX_SCALE,
): number {
  return Math.min(maxScale, Math.max(minScale, scale));
}

/**
 * Zooms the viewport by `factor` (< 1 zooms in, > 1 zooms out) while keeping
 * the complex coordinate under `(xPx, yPx)` fixed.
 */
export function zoomViewportAtPoint(
  viewport: ViewportState,
  xPx: number,
  yPx: number,
  width: number,
  height: number,
  factor: number,
  minScale: number = MIN_SCALE,
  maxScale: number = MAX_SCALE,
): ViewportState {
  if (width <= 0 || height <= 0) {
    return viewport;
  }
  const before = screenToComplex(xPx, yPx, width, height, viewport);
  const nextScale = clampScale(viewport.scale * factor, minScale, maxScale);
  const scaledViewport: ViewportState = {
    centerRe: viewport.centerRe,
    centerIm: viewport.centerIm,
    scale: nextScale,
  };
  const after = screenToComplex(xPx, yPx, width, height, scaledViewport);
  return {
    centerRe: viewport.centerRe + (before.re - after.re),
    centerIm: viewport.centerIm + (before.im - after.im),
    scale: nextScale,
  };
}

/**
 * Computes an appropriate iteration budget based on current viewport scale.
 */
export function computeAutoIterations(scale: number): number {
  const safeScale = Math.max(scale, MIN_SCALE);
  const zoomDepth = Math.max(0, Math.log10(DEFAULT_MANDELBROT_VIEWPORT.scale / safeScale));
  return Math.min(MAX_ITER_LIMIT, Math.max(200, Math.round(220 + zoomDepth * 170)));
}

/**
 * Computes magnification relative to the default Mandelbrot viewport.
 */
export function getMagnification(scale: number): number {
  return DEFAULT_MANDELBROT_VIEWPORT.scale / Math.max(scale, MIN_SCALE);
}
