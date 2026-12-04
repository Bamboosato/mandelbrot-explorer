import type { JuliaPreset, MandelbrotPreset } from '@/types/fractal';

export const MANDELBROT_PRESETS: MandelbrotPreset[] = [
  {
    id: 'overview',
    name: '全体表示',
    subtitle: 'マンデルブロ集合の基本全景',
    viewport: {
      centerRe: -0.5,
      centerIm: 0.0,
      scale: 1.5,
    },
  },
  {
    id: 'seahorse-valley',
    name: 'シーホース・バレー',
    subtitle: 'タツノオトシゴ状の無数の螺旋群',
    viewport: {
      centerRe: -0.7436438870371587,
      centerIm: 0.13182590420531197,
      scale: 0.00025,
    },
  },
  {
    id: 'elephant-valley',
    name: 'エレファント・バレー',
    subtitle: 'カージオイド東側の象の鼻状の渦',
    viewport: {
      centerRe: 0.275,
      centerIm: 0.0065,
      scale: 0.01,
    },
  },
  {
    id: 'triple-spiral',
    name: 'トリプル・スパイラル',
    subtitle: '3方向に分岐する対称スパイラル',
    viewport: {
      centerRe: -0.088,
      centerIm: 0.654,
      scale: 0.015,
    },
  },
  {
    id: 'minibrot',
    name: 'ミニブロット',
    subtitle: '深部に潜む自己相似の極小集合',
    viewport: {
      centerRe: -1.768778833,
      centerIm: -0.001738996,
      scale: 0.000012,
    },
  },
];

export const JULIA_PRESETS: JuliaPreset[] = [
  {
    id: 'spiral',
    name: 'スパイラル',
    subtitle: '境界上の典型的な渦巻き模様',
    c: { re: -0.7269, im: 0.1889 },
  },
  {
    id: 'dendrite',
    name: 'デンドライト',
    subtitle: '樹枝状・稲妻状のフラクタル',
    c: { re: 0.0, im: 1.0 },
  },
  {
    id: 'douady-rabbit',
    name: 'ドゥアディのウサギ',
    subtitle: '3周期の耳を持つ有名な連結集合',
    c: { re: -0.123, im: 0.745 },
  },
  {
    id: 'siegel-disk',
    name: 'ジーゲル円板',
    subtitle: '黄金比回転に基づく滑らかな渦',
    c: { re: -0.391, im: -0.587 },
  },
  {
    id: 'san-marco',
    name: 'サン・マルコ広場',
    subtitle: '大聖堂のような左右対称ドーム群',
    c: { re: -0.75, im: 0.0 },
  },
];
