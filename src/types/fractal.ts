export interface ComplexPoint {
  re: number;
  im: number;
}

export interface ViewportState {
  centerRe: number;
  centerIm: number;
  /** Half-height of the complex plane viewport */
  scale: number;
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

export type FractalMode = 'mandelbrot' | 'julia';

export interface PaletteDefinition {
  id: string;
  name: string;
  a: [number, number, number];
  b: [number, number, number];
  c: [number, number, number];
  d: [number, number, number];
}

export interface MandelbrotPreset {
  id: string;
  name: string;
  subtitle: string;
  viewport: ViewportState;
}

export interface JuliaPreset {
  id: string;
  name: string;
  subtitle: string;
  c: ComplexPoint;
}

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

export interface FavoriteSpot {
  id: string;
  name: string;
  createdAt: number;
  state: SharedFractalState;
}
