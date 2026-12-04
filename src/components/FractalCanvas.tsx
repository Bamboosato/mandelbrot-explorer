'use client';

import { AlertTriangle } from 'lucide-react';
import { useRef, type RefObject } from 'react';
import { useViewportGestures } from '@/hooks/useViewportGestures';
import { useWebGLFractal, type FractalRenderConfig } from '@/hooks/useWebGLFractal';
import type { ComplexPoint, ViewportState } from '@/types/fractal';

interface FractalCanvasProps {
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  viewportRef: RefObject<ViewportState>;
  dirtyRef: RefObject<boolean>;
  renderConfigRef: RefObject<FractalRenderConfig>;
  onViewportMutate: () => void;
  onInteractionStart?: () => void;
  onSelectPoint?: (point: ComplexPoint) => void;
  onHoverPoint?: (point: ComplexPoint) => void;
  hoverEnabledRef?: RefObject<boolean>;
  layoutTrigger?: unknown;
  cursorMode?: 'grab' | 'crosshair';
  ariaLabel?: string;
}

export default function FractalCanvas({
  canvasRef: externalCanvasRef,
  viewportRef,
  dirtyRef,
  renderConfigRef,
  onViewportMutate,
  onInteractionStart,
  onSelectPoint,
  onHoverPoint,
  hoverEnabledRef,
  layoutTrigger,
  cursorMode = 'grab',
  ariaLabel = 'Mandelbrot set fractal canvas',
}: FractalCanvasProps) {
  const internalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = externalCanvasRef ?? internalCanvasRef;

  const { webglError } = useWebGLFractal({
    canvasRef,
    viewportRef,
    dirtyRef,
    renderConfigRef,
    layoutTrigger,
  });

  useViewportGestures({
    canvasRef,
    viewportRef,
    onViewportMutate,
    onInteractionStart,
    onSelectPoint,
    onHoverPoint,
    hoverEnabledRef,
  });

  const cursorClass =
    cursorMode === 'crosshair'
      ? 'cursor-crosshair active:cursor-grabbing'
      : 'cursor-grab active:cursor-grabbing';

  return (
    <div className="relative h-full w-full overflow-hidden bg-zinc-950">
      <canvas
        ref={canvasRef}
        aria-label={ariaLabel}
        className={`block h-full w-full touch-none select-none ${cursorClass}`}
      />

      {webglError && (
        <div
          role="alert"
          className="absolute inset-0 flex items-center justify-center bg-zinc-950/95 p-6"
        >
          <div className="max-w-md rounded-xl border border-zinc-800 bg-zinc-900/90 p-6 text-center shadow-2xl backdrop-blur-md">
            <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-amber-400" />
            <h2 className="mb-2 text-base font-semibold text-zinc-100">
              WebGL 描画エラー
            </h2>
            <p className="text-sm leading-relaxed text-zinc-400">{webglError}</p>
          </div>
        </div>
      )}
    </div>
  );
}
