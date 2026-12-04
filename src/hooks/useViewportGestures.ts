'use client';

import { useEffect, type RefObject } from 'react';
import type { ComplexPoint, ViewportState } from '@/types/fractal';
import {
  MAX_SCALE,
  MIN_SCALE,
  screenToComplex,
  zoomViewportAtPoint,
} from '@/utils/doubleSingle';

interface UseViewportGesturesOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  viewportRef: RefObject<ViewportState>;
  onViewportMutate: () => void;
  onInteractionStart?: () => void;
  onSelectPoint?: (point: ComplexPoint) => void;
  onHoverPoint?: (point: ComplexPoint) => void;
  hoverEnabledRef?: RefObject<boolean>;
  minScale?: number;
  maxScale?: number;
}

function getTouchMidpointAndDistance(
  t1: Touch,
  t2: Touch,
  rect: DOMRect,
): { x: number; y: number; dist: number } {
  const x1 = t1.clientX - rect.left;
  const y1 = t1.clientY - rect.top;
  const x2 = t2.clientX - rect.left;
  const y2 = t2.clientY - rect.top;
  return {
    x: (x1 + x2) * 0.5,
    y: (y1 + y2) * 0.5,
    dist: Math.hypot(x2 - x1, y2 - y1),
  };
}

export function useViewportGestures({
  canvasRef,
  viewportRef,
  onViewportMutate,
  onInteractionStart,
  onSelectPoint,
  onHoverPoint,
  hoverEnabledRef,
  minScale = MIN_SCALE,
  maxScale = MAX_SCALE,
}: UseViewportGesturesOptions): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    let isDragging = false;
    let didDrag = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;

    let pinchStartDist = 0;
    let pinchLastMidX = 0;
    let pinchLastMidY = 0;
    let singleTouchLastX = 0;
    let singleTouchLastY = 0;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchDidMove = false;
    let touchWasPinch = false;
    let touchMode: 'none' | 'pan' | 'pinch' = 'none';

    let animRafId = 0;

    const cancelAnimation = () => {
      if (animRafId !== 0) {
        window.cancelAnimationFrame(animRafId);
        animRafId = 0;
      }
    };

    const panByPixels = (dx: number, dy: number, rect: DOMRect) => {
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const scalePerPixel = (2.0 * viewportRef.current.scale) / rect.height;
      viewportRef.current = {
        ...viewportRef.current,
        centerRe: viewportRef.current.centerRe - dx * scalePerPixel,
        centerIm: viewportRef.current.centerIm + dy * scalePerPixel,
      };
      onViewportMutate();
    };

    const handleMouseDown = (event: MouseEvent) => {
      if (event.button !== 0) {
        return;
      }
      cancelAnimation();
      onInteractionStart?.();
      isDragging = true;
      didDrag = false;
      downX = event.clientX;
      downY = event.clientY;
      lastX = event.clientX;
      lastY = event.clientY;
    };

    const handleMouseMove = (event: MouseEvent) => {
      if (!isDragging) {
        return;
      }
      if (!didDrag && Math.hypot(event.clientX - downX, event.clientY - downY) > 5) {
        didDrag = true;
      }
      const rect = canvas.getBoundingClientRect();
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      panByPixels(dx, dy, rect);
    };

    const handleCanvasHover = (event: MouseEvent) => {
      if (isDragging || !hoverEnabledRef?.current || !onHoverPoint) {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const point = screenToComplex(
        event.clientX - rect.left,
        event.clientY - rect.top,
        rect.width,
        rect.height,
        viewportRef.current,
      );
      onHoverPoint(point);
    };

    const handleMouseUp = (event: MouseEvent) => {
      if (!isDragging) {
        return;
      }
      const wasClick = !didDrag;
      isDragging = false;
      didDrag = false;

      if (wasClick && onSelectPoint && event.button === 0) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const point = screenToComplex(
            event.clientX - rect.left,
            event.clientY - rect.top,
            rect.width,
            rect.height,
            viewportRef.current,
          );
          onSelectPoint(point);
        }
      }
    };

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      cancelAnimation();
      onInteractionStart?.();

      const rect = canvas.getBoundingClientRect();
      const xPx = event.clientX - rect.left;
      const yPx = event.clientY - rect.top;

      // Normalize deltaY across pixel, line, and page scroll modes
      let delta = event.deltaY;
      if (event.deltaMode === 1) {
        delta *= 16;
      } else if (event.deltaMode === 2) {
        delta *= rect.height;
      }

      const clampedDelta = Math.max(-240, Math.min(240, delta));
      const zoomFactor = Math.exp(clampedDelta * 0.0015);

      viewportRef.current = zoomViewportAtPoint(
        viewportRef.current,
        xPx,
        yPx,
        rect.width,
        rect.height,
        zoomFactor,
        minScale,
        maxScale,
      );
      onViewportMutate();
    };

    const handleDoubleClick = (event: MouseEvent) => {
      event.preventDefault();
      cancelAnimation();
      onInteractionStart?.();

      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }

      const xPx = event.clientX - rect.left;
      const yPx = event.clientY - rect.top;
      const startViewport = { ...viewportRef.current };
      const targetViewport = zoomViewportAtPoint(
        startViewport,
        xPx,
        yPx,
        rect.width,
        rect.height,
        1 / 3,
        minScale,
        maxScale,
      );

      const anchorComplex = screenToComplex(
        xPx,
        yPx,
        rect.width,
        rect.height,
        startViewport,
      );

      const durationMs = 280;
      const startTime = performance.now();

      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - t, 3);

        // Log-scale interpolation keeps zoom velocity perceptually uniform
        const logStart = Math.log(startViewport.scale);
        const logEnd = Math.log(targetViewport.scale);
        const nextScale = Math.exp(logStart + (logEnd - logStart) * eased);

        const tempViewport: ViewportState = {
          centerRe: startViewport.centerRe,
          centerIm: startViewport.centerIm,
          scale: nextScale,
        };
        const after = screenToComplex(xPx, yPx, rect.width, rect.height, tempViewport);

        viewportRef.current = {
          centerRe: startViewport.centerRe + (anchorComplex.re - after.re),
          centerIm: startViewport.centerIm + (anchorComplex.im - after.im),
          scale: nextScale,
        };
        onViewportMutate();

        if (t < 1) {
          animRafId = window.requestAnimationFrame(step);
        } else {
          animRafId = 0;
        }
      };

      animRafId = window.requestAnimationFrame(step);
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 0) {
        return;
      }
      event.preventDefault();
      cancelAnimation();
      onInteractionStart?.();

      const rect = canvas.getBoundingClientRect();
      if (event.touches.length === 1) {
        touchMode = 'pan';
        touchDidMove = false;
        touchWasPinch = false;
        const x = event.touches[0].clientX - rect.left;
        const y = event.touches[0].clientY - rect.top;
        singleTouchLastX = x;
        singleTouchLastY = y;
        touchStartX = x;
        touchStartY = y;
      } else {
        touchMode = 'pinch';
        touchWasPinch = true;
        const info = getTouchMidpointAndDistance(event.touches[0], event.touches[1], rect);
        pinchStartDist = Math.max(1, info.dist);
        pinchLastMidX = info.x;
        pinchLastMidY = info.y;
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length === 0) {
        return;
      }
      event.preventDefault();

      const rect = canvas.getBoundingClientRect();
      if (event.touches.length === 1 && touchMode === 'pan') {
        const curX = event.touches[0].clientX - rect.left;
        const curY = event.touches[0].clientY - rect.top;
        if (!touchDidMove && Math.hypot(curX - touchStartX, curY - touchStartY) > 6) {
          touchDidMove = true;
        }
        const dx = curX - singleTouchLastX;
        const dy = curY - singleTouchLastY;
        singleTouchLastX = curX;
        singleTouchLastY = curY;
        panByPixels(dx, dy, rect);
      } else if (event.touches.length >= 2) {
        touchWasPinch = true;
        const info = getTouchMidpointAndDistance(event.touches[0], event.touches[1], rect);
        if (touchMode !== 'pinch') {
          touchMode = 'pinch';
          pinchStartDist = Math.max(1, info.dist);
          pinchLastMidX = info.x;
          pinchLastMidY = info.y;
          return;
        }

        // First pan by midpoint movement, then zoom around current midpoint
        const dx = info.x - pinchLastMidX;
        const dy = info.y - pinchLastMidY;
        pinchLastMidX = info.x;
        pinchLastMidY = info.y;

        if (dx !== 0 || dy !== 0) {
          panByPixels(dx, dy, rect);
        }

        const safeDist = Math.max(1, info.dist);
        const factor = pinchStartDist / safeDist;
        pinchStartDist = safeDist;

        viewportRef.current = zoomViewportAtPoint(
          viewportRef.current,
          info.x,
          info.y,
          rect.width,
          rect.height,
          factor,
          minScale,
          maxScale,
        );
        onViewportMutate();
      }
    };

    const handleTouchEnd = (event: TouchEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (event.touches.length === 1) {
        touchMode = 'pan';
        singleTouchLastX = event.touches[0].clientX - rect.left;
        singleTouchLastY = event.touches[0].clientY - rect.top;
      } else if (event.touches.length === 0) {
        if (
          touchMode === 'pan' &&
          !touchDidMove &&
          !touchWasPinch &&
          onSelectPoint &&
          event.changedTouches.length > 0 &&
          rect.width > 0 &&
          rect.height > 0
        ) {
          const touch = event.changedTouches[0];
          const point = screenToComplex(
            touch.clientX - rect.left,
            touch.clientY - rect.top,
            rect.width,
            rect.height,
            viewportRef.current,
          );
          onSelectPoint(point);
        }
        touchMode = 'none';
        touchDidMove = false;
        touchWasPinch = false;
      }
    };

    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('mousemove', handleCanvasHover);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    canvas.addEventListener('dblclick', handleDoubleClick);
    canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
    canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
    canvas.addEventListener('touchend', handleTouchEnd);
    canvas.addEventListener('touchcancel', handleTouchEnd);

    return () => {
      cancelAnimation();
      canvas.removeEventListener('mousedown', handleMouseDown);
      canvas.removeEventListener('mousemove', handleCanvasHover);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('dblclick', handleDoubleClick);
      canvas.removeEventListener('touchstart', handleTouchStart);
      canvas.removeEventListener('touchmove', handleTouchMove);
      canvas.removeEventListener('touchend', handleTouchEnd);
      canvas.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [
    canvasRef,
    hoverEnabledRef,
    maxScale,
    minScale,
    onHoverPoint,
    onInteractionStart,
    onSelectPoint,
    onViewportMutate,
    viewportRef,
  ]);
}
