import type { PaletteDefinition } from '@/types/fractal';

/**
 * Cosine-interpolated color palettes:
 * color(t) = a + b * cos(2 * pi * (c * t + d))
 */
export const PALETTES: PaletteDefinition[] = [
  {
    id: 'cosmic-blue',
    name: 'Cosmic Blue',
    a: [0.5, 0.5, 0.5],
    b: [0.5, 0.5, 0.5],
    c: [1.0, 1.0, 1.0],
    d: [0.0, 0.1, 0.2],
  },
  {
    id: 'solar-flare',
    name: 'Solar Flare',
    a: [0.5, 0.5, 0.5],
    b: [0.5, 0.5, 0.5],
    c: [1.0, 1.0, 1.0],
    d: [0.0, 0.33, 0.67],
  },
  {
    id: 'electric-aurora',
    name: 'Electric Aurora',
    a: [0.5, 0.5, 0.5],
    b: [0.5, 0.5, 0.5],
    c: [1.0, 0.7, 0.4],
    d: [0.0, 0.15, 0.2],
  },
  {
    id: 'deep-ocean',
    name: 'Deep Ocean',
    a: [0.22, 0.45, 0.58],
    b: [0.28, 0.42, 0.42],
    c: [1.0, 1.0, 1.0],
    d: [0.55, 0.68, 0.78],
  },
  {
    id: 'neon-prism',
    name: 'Neon Prism',
    a: [0.5, 0.5, 0.5],
    b: [0.5, 0.5, 0.5],
    c: [2.0, 1.0, 0.0],
    d: [0.5, 0.2, 0.25],
  },
  {
    id: 'monochrome-silver',
    name: 'Monochrome Silver',
    a: [0.52, 0.53, 0.56],
    b: [0.48, 0.48, 0.48],
    c: [1.0, 1.0, 1.0],
    d: [0.0, 0.0, 0.02],
  },
];

export const DEFAULT_PALETTE_INDEX = 0;

/**
 * Generates a CSS linear-gradient matching the cosine-interpolated shader palette.
 */
export function getPaletteGradientCss(palette: PaletteDefinition): string {
  const stops: string[] = [];
  const sampleCount = 9;
  for (let i = 0; i < sampleCount; i++) {
    const t = i / (sampleCount - 1);
    const channels = ([0, 1, 2] as const).map((idx) => {
      const val =
        palette.a[idx] +
        palette.b[idx] * Math.cos(Math.PI * 2 * (palette.c[idx] * t + palette.d[idx]));
      const clamped = Math.max(0, Math.min(1, val));
      return Math.round(clamped * 255);
    });
    const pct = Math.round(t * 100);
    stops.push(`rgb(${channels[0]}, ${channels[1]}, ${channels[2]}) ${pct}%`);
  }
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}
