'use client';

import {
  Camera,
  Columns2,
  Crosshair,
  Eye,
  EyeOff,
  Link2,
  MoreHorizontal,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';

interface TopToolbarProps {
  juliaVisible: boolean;
  juliaHoverMode: boolean;
  autoWander: boolean;
  hudVisible: boolean;
  panelOpen: boolean;
  onToggleJuliaVisible: () => void;
  onToggleHoverMode: () => void;
  onToggleAutoWander: () => void;
  onExportPng: () => void;
  onShareUrl: () => void;
  onToggleHudVisible: () => void;
  onTogglePanel: () => void;
}

export default function TopToolbar({
  juliaVisible,
  juliaHoverMode,
  autoWander,
  hudVisible,
  panelOpen,
  onToggleJuliaVisible,
  onToggleHoverMode,
  onToggleAutoWander,
  onExportPng,
  onShareUrl,
  onToggleHudVisible,
  onTogglePanel,
}: TopToolbarProps) {
  const triggerId = useId();
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const focusgroupRef = useRef<HTMLDivElement | null>(null);
  const enterOnOpenRef = useRef(false);
  const pointerOpenRef = useRef(false);
  const moreOpenRef = useRef(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const getMenuItems = useCallback((): HTMLButtonElement[] => {
    const group = focusgroupRef.current;
    if (!group) {
      return [];
    }
    return Array.from(group.querySelectorAll<HTMLButtonElement>('button')).filter(
      (item) => !item.disabled && item.getAttribute('aria-disabled') !== 'true',
    );
  }, []);

  const positionPopoverFallback = useCallback(() => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover) {
      return;
    }
    if (typeof CSS !== 'undefined' && CSS.supports('position-area', 'block-end')) {
      return;
    }

    const triggerRect = trigger.getBoundingClientRect();
    const menuRect = popover.getBoundingClientRect();
    const margin = 8;
    const menuWidth = menuRect.width || 176;
    const menuHeight = menuRect.height || 88;

    let left = triggerRect.right - menuWidth;
    left = Math.max(margin, Math.min(left, window.innerWidth - menuWidth - margin));

    let top = triggerRect.bottom + margin;
    if (top + menuHeight > window.innerHeight - margin) {
      top = Math.max(margin, triggerRect.top - menuHeight - margin);
    }

    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;
  }, []);

  const closeMenu = useCallback((restoreFocus: boolean) => {
    const popover = popoverRef.current;
    const trigger = triggerRef.current;
    if (!popover) {
      return;
    }
    if (typeof popover.hidePopover === 'function') {
      if (popover.matches(':popover-open')) {
        popover.hidePopover();
      }
    } else {
      popover.removeAttribute('data-fallback-open');
      moreOpenRef.current = false;
      setMoreOpen(false);
    }
    if (restoreFocus) {
      trigger?.focus({ preventScroll: true });
    }
  }, []);

  const openMenu = useCallback(
    (enterFirstItem: boolean) => {
      const popover = popoverRef.current;
      if (!popover) {
        return;
      }
      enterOnOpenRef.current = enterFirstItem;
      if (typeof popover.showPopover === 'function') {
        if (!popover.matches(':popover-open')) {
          popover.showPopover();
        } else if (enterFirstItem) {
          getMenuItems()[0]?.focus({ preventScroll: true });
        }
      } else {
        popover.setAttribute('data-fallback-open', 'true');
        moreOpenRef.current = true;
        setMoreOpen(true);
        positionPopoverFallback();
        if (enterFirstItem) {
          window.requestAnimationFrame(() => {
            getMenuItems()[0]?.focus({ preventScroll: true });
          });
        }
      }
    },
    [getMenuItems, positionPopoverFallback],
  );

  useEffect(() => {
    const popover = popoverRef.current;
    const group = focusgroupRef.current;
    if (!popover || !group) {
      return;
    }

    const supportsFocusgroup = 'focusGroup' in HTMLElement.prototype;
    if (!supportsFocusgroup) {
      group.setAttribute('role', 'menu');
      for (const item of getMenuItems()) {
        item.setAttribute('role', 'menuitem');
      }
    }

    const handleToggle = (event: Event) => {
      const toggleEvent = event as ToggleEvent;
      const isOpen = toggleEvent.newState === 'open';
      moreOpenRef.current = isOpen;
      setMoreOpen(isOpen);

      if (isOpen) {
        positionPopoverFallback();
        if (enterOnOpenRef.current) {
          enterOnOpenRef.current = false;
          getMenuItems()[0]?.focus({ preventScroll: true });
        } else if (pointerOpenRef.current) {
          pointerOpenRef.current = false;
        }
      } else {
        enterOnOpenRef.current = false;
        pointerOpenRef.current = false;
      }
    };

    const handleGroupKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        return;
      }
      if (event.key === 'Tab') {
        closeMenu(false);
        return;
      }
      if (supportsFocusgroup) {
        return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        return;
      }
      const items = getMenuItems();
      if (items.length === 0) {
        return;
      }
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? items.length - 1
            : (current + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
      event.preventDefault();
      event.stopPropagation();
      items[next]?.focus({ preventScroll: true });
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (!moreOpenRef.current) {
        return;
      }
      const target = event.target as Node | null;
      if (target && !popover.contains(target) && target !== triggerRef.current) {
        closeMenu(false);
      }
    };

    const handlePointerDownOutside = (event: PointerEvent) => {
      if (typeof popover.showPopover === 'function') {
        return;
      }
      if (!popover.hasAttribute('data-fallback-open')) {
        return;
      }
      const target = event.target as Node | null;
      if (target && !popover.contains(target) && !triggerRef.current?.contains(target)) {
        closeMenu(false);
      }
    };

    popover.addEventListener('toggle', handleToggle);
    group.addEventListener('keydown', handleGroupKeyDown);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('pointerdown', handlePointerDownOutside);

    return () => {
      popover.removeEventListener('toggle', handleToggle);
      group.removeEventListener('keydown', handleGroupKeyDown);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('pointerdown', handlePointerDownOutside);
    };
  }, [closeMenu, getMenuItems, positionPopoverFallback]);

  const handleTriggerPointerDown = () => {
    pointerOpenRef.current = true;
    enterOnOpenRef.current = false;
  };

  const handleTriggerClick = () => {
    const supportsInvoker = 'commandForElement' in HTMLButtonElement.prototype;
    if (supportsInvoker) {
      // Native command="toggle-popover" handles toggling; mark keyboard open if not from pointer
      if (!pointerOpenRef.current) {
        enterOnOpenRef.current = true;
      }
      return;
    }

    const popover = popoverRef.current;
    if (!popover) {
      return;
    }
    const isCurrentlyOpen =
      typeof popover.matches === 'function' && typeof popover.showPopover === 'function'
        ? popover.matches(':popover-open')
        : popover.hasAttribute('data-fallback-open');

    if (isCurrentlyOpen) {
      closeMenu(false);
    } else {
      openMenu(!pointerOpenRef.current);
    }
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openMenu(true);
    } else if (event.key === 'Enter' || event.key === ' ') {
      pointerOpenRef.current = false;
      enterOnOpenRef.current = true;
    }
  };

  const handleMenuAction = (action: () => void) => {
    closeMenu(false);
    action();
  };

  return (
    <header className="safe-toolbar relative z-20 flex shrink-0 items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-950">
      <div className="flex min-w-0 items-center gap-1.5 md:gap-2">
        <Sparkles className="h-5 w-5 shrink-0 text-sky-400 md:h-4 md:w-4" aria-hidden="true" />
        <span className="sr-only truncate whitespace-nowrap text-sm font-semibold tracking-tight text-zinc-100 md:not-sr-only md:inline">
          Fractal Explorer
        </span>
      </div>

      <nav
        aria-label="クイックアクション"
        className="flex shrink-0 items-center gap-2.5 sm:gap-3 md:gap-1"
      >
        {juliaVisible && (
          <button
            type="button"
            onClick={onToggleHoverMode}
            aria-pressed={juliaHoverMode}
            aria-label="ホバー追従"
            title="マウス移動だけでジュリア集合をリアルタイム更新"
            className={`hidden items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-xs font-medium transition md:inline-flex md:px-2.5 ${
              juliaHoverMode
                ? 'border border-amber-400/50 bg-amber-400/15 text-amber-300'
                : 'border border-transparent text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>ホバー追従</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleAutoWander}
          aria-pressed={autoWander}
          aria-label={autoWander ? '境界自動探索を停止' : '境界自動探索を開始'}
          title="マンデルブロ境界の自動探索 ON/OFF (A)"
          className={`inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition md:h-auto md:w-auto md:rounded-lg md:px-2.5 md:py-1.5 ${
            autoWander
              ? 'border border-amber-400/50 bg-amber-400/15 text-amber-300'
              : 'border border-zinc-800/70 bg-zinc-900/60 text-zinc-200 hover:bg-zinc-800/80 hover:text-zinc-100 md:border-transparent md:bg-transparent md:text-zinc-300'
          }`}
        >
          {autoWander ? (
            <Pause className="h-5 w-5 shrink-0 md:h-3.5 md:w-3.5" aria-hidden="true" />
          ) : (
            <Play className="h-5 w-5 shrink-0 md:h-3.5 md:w-3.5" aria-hidden="true" />
          )}
          <span className="hidden md:inline">{autoWander ? '探索停止' : '自動探索'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleJuliaVisible}
          aria-pressed={juliaVisible}
          aria-label="Julia 分割"
          title="ジュリア集合の分割表示切替 (J)"
          className={`inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition md:h-auto md:w-auto md:rounded-lg md:px-2.5 md:py-1.5 ${
            juliaVisible
              ? 'border border-amber-400/50 bg-amber-400/15 text-amber-300'
              : 'border border-zinc-800/70 bg-zinc-900/60 text-zinc-200 hover:bg-zinc-800/80 hover:text-zinc-100 md:border-transparent md:bg-transparent md:text-zinc-300'
          }`}
        >
          <Columns2 className="h-5 w-5 shrink-0 md:h-3.5 md:w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Julia 分割</span>
        </button>

        <button
          type="button"
          onClick={onToggleHudVisible}
          aria-pressed={hudVisible}
          aria-label="HUD表示切替"
          title="座標・情報HUDの表示切替 (H)"
          className={`inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition md:h-auto md:w-auto md:rounded-lg md:px-2.5 md:py-1.5 ${
            hudVisible
              ? 'border border-sky-400/50 bg-sky-400/15 text-sky-300'
              : 'border border-zinc-800/70 bg-zinc-900/60 text-zinc-200 hover:bg-zinc-800/80 hover:text-zinc-100 md:border-transparent md:bg-transparent md:text-zinc-300'
          }`}
        >
          {hudVisible ? (
            <Eye className="h-5 w-5 shrink-0 md:h-3.5 md:w-3.5" aria-hidden="true" />
          ) : (
            <EyeOff className="h-5 w-5 shrink-0 md:h-3.5 md:w-3.5" aria-hidden="true" />
          )}
          <span className="hidden md:inline">HUD</span>
        </button>

        <button
          type="button"
          onClick={onTogglePanel}
          aria-expanded={panelOpen}
          aria-controls="fractal-control-panel"
          aria-label="設定"
          title="探索・描画設定パネルを開閉"
          className={`inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition md:h-auto md:w-auto md:rounded-lg md:px-2.5 md:py-1.5 ${
            panelOpen
              ? 'border border-sky-400/50 bg-sky-400/15 text-sky-300'
              : 'border border-zinc-800/70 bg-zinc-900/60 text-zinc-200 hover:bg-zinc-800/80 hover:text-zinc-100 md:border-transparent md:bg-transparent md:text-zinc-300'
          }`}
        >
          <SlidersHorizontal className="h-5 w-5 shrink-0 md:h-3.5 md:w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">設定</span>
        </button>

        <button
          id={triggerId}
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={moreOpen}
          aria-label="その他アクション"
          title="PNG保存・URL共有"
          onPointerDown={handleTriggerPointerDown}
          onClick={handleTriggerClick}
          onKeyDown={handleTriggerKeyDown}
          {...({ commandfor: menuId, command: 'toggle-popover' } as Record<string, unknown>)}
          className={`inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition md:h-auto md:w-auto md:rounded-lg md:px-2.5 md:py-1.5 ${
            moreOpen
              ? 'border border-sky-400/50 bg-sky-400/15 text-sky-300'
              : 'border border-zinc-800/70 bg-zinc-900/60 text-zinc-200 hover:bg-zinc-800/80 hover:text-zinc-100 md:border-transparent md:bg-transparent md:text-zinc-300'
          }`}
        >
          <MoreHorizontal className="h-5 w-5 shrink-0 md:h-3.5 md:w-3.5" aria-hidden="true" />
        </button>

        {/* Immediately after its trigger so browsers add no implicit aria-details */}
        <div
          id={menuId}
          ref={popoverRef}
          {...({ popover: 'auto' } as Record<string, unknown>)}
          className="more-actions-popover z-30"
        >
          <div
            ref={focusgroupRef}
            {...({ focusgroup: 'menu nomemory' } as Record<string, unknown>)}
            aria-labelledby={triggerId}
            className="flex min-w-44 flex-col gap-0.5 rounded-xl border border-zinc-800/95 bg-zinc-950/95 p-1.5 text-xs text-zinc-200 shadow-2xl backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => handleMenuAction(onExportPng)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-medium text-zinc-200 transition hover:bg-zinc-800/90 hover:text-zinc-100 focus-visible:bg-zinc-800/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400/70"
            >
              <Camera className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
              <span>PNG保存</span>
              <span
                className="menu-hint rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400"
                aria-hidden="true"
              >
                S
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleMenuAction(onShareUrl)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-medium text-zinc-200 transition hover:bg-zinc-800/90 hover:text-zinc-100 focus-visible:bg-zinc-800/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400/70"
            >
              <Link2 className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
              <span>URL共有</span>
            </button>
          </div>
        </div>
      </nav>
    </header>
  );
}
