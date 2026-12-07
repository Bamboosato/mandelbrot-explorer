'use client';

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import type { ComplexPoint, ViewportState } from '@/types/fractal';
import { complexToScreen, screenToComplex } from '@/utils/doubleSingle';

export interface JuliaPinOverlayHandle {
  syncPosition: () => void;
}

interface JuliaPinOverlayProps {
  containerRef: RefObject<HTMLDivElement | null>;
  viewportRef: RefObject<ViewportState>;
  juliaCRef: RefObject<ComplexPoint>;
  onJuliaCChange: (nextC: ComplexPoint) => void;
  hoverMode: boolean;
  autoWander?: boolean;
  onDragStart?: () => void;
}

const JuliaPinOverlay = forwardRef<JuliaPinOverlayHandle, JuliaPinOverlayProps>(
  function JuliaPinOverlay(
    { containerRef, viewportRef, juliaCRef, onJuliaCChange, hoverMode, autoWander = false, onDragStart },
    ref,
  ) {
    const pinRef = useRef<HTMLDivElement | null>(null);
    const draggingPointerIdRef = useRef<number | null>(null);
    const [isDragging, setIsDragging] = useState(false);

    const syncPosition = useCallback(() => {
      const container = containerRef.current;
      const pin = pinRef.current;
      if (!container || !pin) {
        return;
      }

      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        pin.style.visibility = 'hidden';
        return;
      }

      const c = juliaCRef.current;
      const { x, y } = complexToScreen(
        c.re,
        c.im,
        rect.width,
        rect.height,
        viewportRef.current,
      );

      const margin = 28;
      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        x < -margin ||
        x > rect.width + margin ||
        y < -margin ||
        y > rect.height + margin
      ) {
        pin.style.visibility = 'hidden';
        return;
      }

      pin.style.visibility = 'visible';
      pin.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }, [containerRef, juliaCRef, viewportRef]);

    useImperativeHandle(
      ref,
      () => ({
        syncPosition,
      }),
      [syncPosition],
    );

    useEffect(() => {
      syncPosition();
      const container = containerRef.current;
      if (!container) {
        return;
      }

      const resizeObserver = new ResizeObserver(() => {
        syncPosition();
      });
      resizeObserver.observe(container);

      const handleResize = () => {
        syncPosition();
      };
      window.addEventListener('resize', handleResize);

      return () => {
        resizeObserver.disconnect();
        window.removeEventListener('resize', handleResize);
      };
    }, [containerRef, syncPosition]);

    const updateFromClientPoint = (clientX: number, clientY: number) => {
      const container = containerRef.current;
      if (!container) {
        return;
      }
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const nextC = screenToComplex(
        clientX - rect.left,
        clientY - rect.top,
        rect.width,
        rect.height,
        viewportRef.current,
      );
      onJuliaCChange(nextC);
    };

    const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
      event.stopPropagation();
      event.preventDefault();
      onDragStart?.();
      draggingPointerIdRef.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      setIsDragging(true);
    };

    const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
      if (draggingPointerIdRef.current !== event.pointerId) {
        return;
      }
      event.stopPropagation();
      event.preventDefault();
      updateFromClientPoint(event.clientX, event.clientY);
    };

    const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
      if (draggingPointerIdRef.current !== event.pointerId) {
        return;
      }
      event.stopPropagation();
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      draggingPointerIdRef.current = null;
      setIsDragging(false);
    };

    return (
      <div
        ref={pinRef}
        role="slider"
        tabIndex={0}
        aria-label="ジュリア定数 c の選択ピン"
        title="ドラッグまたは矢印キーで移動（Shift+矢印で超微細調整）"
        aria-valuetext={`${juliaCRef.current.re.toFixed(4)} ${juliaCRef.current.im >= 0 ? '+' : ''}${juliaCRef.current.im.toFixed(4)}i`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className={`absolute left-0 top-0 z-10 -ml-[22px] -mt-[22px] flex h-[44px] w-[44px] touch-none select-none items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ visibility: 'hidden' }}
      >
        {/* Outer halo when dragging, auto-wandering, or hover-following */}
        <span
          className={`pointer-events-none absolute h-8 w-8 rounded-full transition-transform duration-150 ${
            isDragging
              ? 'scale-125 bg-amber-400/20 ring-1 ring-amber-400/60'
              : autoWander
                ? 'scale-115 bg-amber-400/15 ring-1 ring-amber-400/60 motion-safe:animate-pulse'
                : hoverMode
                  ? 'scale-110 bg-amber-400/10 ring-1 ring-amber-400/40'
                  : 'scale-100'
          }`}
        />

        {/* Crosshair ring */}
        <span className="pointer-events-none relative flex h-6 w-6 items-center justify-center rounded-full border-2 border-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.65)]">
          {/* Top, Bottom, Left, Right ticks */}
          <span className="absolute -top-2 left-1/2 h-1.5 w-0.5 -translate-x-1/2 bg-amber-400" />
          <span className="absolute -bottom-2 left-1/2 h-1.5 w-0.5 -translate-x-1/2 bg-amber-400" />
          <span className="absolute -left-2 top-1/2 h-0.5 w-1.5 -translate-y-1/2 bg-amber-400" />
          <span className="absolute -right-2 top-1/2 h-0.5 w-1.5 -translate-y-1/2 bg-amber-400" />
          {/* Center dot */}
          <span className="h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(252,211,77,0.9)]" />
        </span>
      </div>
    );
  },
);

export default JuliaPinOverlay;
