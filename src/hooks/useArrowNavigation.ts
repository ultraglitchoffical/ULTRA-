// ULTRA+ Accessible Arrow Key Navigation Hook
// Supports roving tabIndex, 1D (horizontal/vertical) lists, 2D spatial grids, menus, and card rails

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { smartTvService } from '../services/smartTvService';

export type ArrowNavigationOrientation = 'horizontal' | 'vertical' | 'grid' | 'both';

export interface UseArrowNavigationOptions {
  /** Navigation axis or 2D grid behavior. Defaults to 'vertical'. */
  orientation?: ArrowNavigationOrientation;
  /** Optional item count used to clamp activeIndex automatically when lists shrink/filter. */
  itemCount?: number;
  /** Fixed column count for grid navigation. When omitted, 2D spatial geometry via getBoundingClientRect() is used (handles responsive Tailwind grids). */
  columns?: number;
  /** Whether navigation wraps around at start/end boundaries. Defaults to false. */
  loop?: boolean;
  /** Enables WAI-ARIA roving tabIndex (only active item has tabIndex={0}, others have tabIndex={-1}). Defaults to true. */
  rovingTabIndex?: boolean;
  /** Initial active item index. Defaults to 0. */
  initialIndex?: number;
  /** CSS selector used to discover navigable items inside containerRef. Defaults to '[data-arrow-item="true"]'. */
  itemSelector?: string;
  /** Smooth or instant scroll into view when moving focus. Defaults to 'smooth'. */
  scrollBehavior?: ScrollBehavior;
  /** Temporarily disables keyboard interception. */
  disabled?: boolean;
  /** Automatically focus the active item when active/open state becomes true (ideal for dropdowns/menus). */
  autoFocus?: boolean;
  /** Reverses Left/Right direction for RTL layouts. */
  rtl?: boolean;
  /** Optional callback fired whenever the active item index changes. */
  onIndexChange?: (index: number) => void;
  /** Optional callback fired when pressing Enter or Space directly on a focused item. */
  onSelect?: (index: number, element: HTMLElement) => void;
  /** Optional callback fired when pressing Escape inside the container (after returning focus from nested controls if applicable). */
  onEscape?: () => void;
}

export interface ArrowItemOptions {
  onActivate?: () => void;
  disabled?: boolean;
}

export interface UseArrowNavigationReturn<T extends HTMLElement = HTMLDivElement> {
  containerRef: React.RefObject<T | null>;
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  focusIndex: (index: number) => void;
  containerProps: {
    onKeyDown: React.KeyboardEventHandler<T>;
    onFocusCapture: React.FocusEventHandler<T>;
    'data-arrow-container': ArrowNavigationOrientation;
  };
  getItemTabIndex: (index: number, disabled?: boolean) => number;
  getItemProps: (index: number, options?: ArrowItemOptions) => {
    'data-arrow-item': 'true';
    'data-arrow-index': number;
    tabIndex: number;
    onKeyDown: React.KeyboardEventHandler<HTMLElement>;
  };
}

const DEFAULT_SELECTOR = '[data-arrow-item="true"]';

function isElementVisibleAndEnabled(el: HTMLElement): boolean {
  if (
    el.hasAttribute('disabled') ||
    el.getAttribute('aria-disabled') === 'true' ||
    el.getAttribute('data-arrow-disabled') === 'true'
  ) {
    return false;
  }
  const rects = el.getClientRects();
  return rects.length > 0 && rects[0].width > 0 && rects[0].height > 0;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

function findSpatialVerticalNeighbor(
  items: HTMLElement[],
  currentIndex: number,
  direction: 'up' | 'down',
  loop: boolean
): number | null {
  const currentEl = items[currentIndex];
  if (!currentEl) return null;

  const currentRect = currentEl.getBoundingClientRect();
  const currentCx = currentRect.left + currentRect.width / 2;
  const currentCy = currentRect.top + currentRect.height / 2;
  const rowThreshold = Math.max(10, currentRect.height * 0.35);

  const withMetrics = items.map((el, idx) => {
    const rect = el.getBoundingClientRect();
    return {
      idx,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      height: rect.height
    };
  });

  const candidates = withMetrics.filter((item) =>
    direction === 'down'
      ? item.cy > currentCy + rowThreshold
      : item.cy < currentCy - rowThreshold
  );

  if (candidates.length > 0) {
    // Pick the nearest row vertically
    const targetRowCy =
      direction === 'down'
        ? Math.min(...candidates.map((c) => c.cy))
        : Math.max(...candidates.map((c) => c.cy));

    const rowTolerance = Math.max(12, currentRect.height * 0.45);
    const sameRow = candidates.filter(
      (c) => Math.abs(c.cy - targetRowCy) <= rowTolerance
    );

    sameRow.sort((a, b) => Math.abs(a.cx - currentCx) - Math.abs(b.cx - currentCx));
    return sameRow[0]?.idx ?? null;
  }

  if (!loop || items.length <= 1) return null;

  // Wrap to first row (when going down) or last row (when going up)
  const extremeRowCy =
    direction === 'down'
      ? Math.min(...withMetrics.map((m) => m.cy))
      : Math.max(...withMetrics.map((m) => m.cy));
  const rowTolerance = Math.max(12, currentRect.height * 0.45);
  const edgeRow = withMetrics.filter(
    (m) => Math.abs(m.cy - extremeRowCy) <= rowTolerance
  );
  edgeRow.sort((a, b) => Math.abs(a.cx - currentCx) - Math.abs(b.cx - currentCx));
  return edgeRow[0]?.idx ?? null;
}

export function useArrowNavigation<T extends HTMLElement = HTMLDivElement>(
  options: UseArrowNavigationOptions = {}
): UseArrowNavigationReturn<T> {
  const {
    orientation = 'vertical',
    itemCount,
    columns,
    loop = false,
    rovingTabIndex = true,
    initialIndex = 0,
    itemSelector = DEFAULT_SELECTOR,
    scrollBehavior = 'smooth',
    disabled = false,
    autoFocus = false,
    rtl = false,
    onIndexChange,
    onSelect,
    onEscape
  } = options;

  const containerRef = useRef<T | null>(null);
  const [activeIndex, setActiveIndexState] = useState<number>(initialIndex);
  const activeIndexRef = useRef<number>(initialIndex);

  const setActiveIndex = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, nextIndex);
      if (activeIndexRef.current !== clamped) {
        activeIndexRef.current = clamped;
        setActiveIndexState(clamped);
        onIndexChange?.(clamped);
      }
    },
    [onIndexChange]
  );

  // Clamp activeIndex if dynamic itemCount shrinks below activeIndex
  useEffect(() => {
    if (typeof itemCount === 'number') {
      if (itemCount <= 0) {
        activeIndexRef.current = 0;
        setActiveIndexState(0);
      } else if (activeIndexRef.current >= itemCount) {
        const clamped = itemCount - 1;
        activeIndexRef.current = clamped;
        setActiveIndexState(clamped);
      }
    }
  }, [itemCount]);

  const getNavigableItems = useCallback((): HTMLElement[] => {
    const container = containerRef.current;
    if (!container) return [];
    const nodes = Array.from(container.querySelectorAll<HTMLElement>(itemSelector));
    return nodes.filter(isElementVisibleAndEnabled);
  }, [itemSelector]);

  const focusElement = useCallback(
    (el: HTMLElement, index: number) => {
      setActiveIndex(index);
      el.focus({ preventScroll: true });
      el.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: scrollBehavior
      });
    },
    [scrollBehavior, setActiveIndex]
  );

  const focusIndex = useCallback(
    (index: number) => {
      const items = getNavigableItems();
      if (items.length === 0) return;
      const clamped = Math.max(0, Math.min(index, items.length - 1));
      const target = items[clamped];
      if (target) {
        focusElement(target, clamped);
      }
    },
    [focusElement, getNavigableItems]
  );

  // Auto-focus active element when opened (e.g. dropdown menus)
  useEffect(() => {
    if (!autoFocus || disabled || smartTvService.isTvModeActive()) return;
    const id = requestAnimationFrame(() => {
      const items = getNavigableItems();
      if (items.length > 0) {
        const targetIdx = Math.min(activeIndexRef.current, items.length - 1);
        items[targetIdx]?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(id);
  }, [autoFocus, disabled, getNavigableItems]);

  const handleContainerFocusCapture = useCallback(
    (e: React.FocusEvent<T>) => {
      if (disabled || !rovingTabIndex || smartTvService.isTvModeActive()) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const itemEl = target.closest<HTMLElement>(itemSelector);
      if (!itemEl || !containerRef.current?.contains(itemEl)) return;

      const items = getNavigableItems();
      const idx = items.indexOf(itemEl);
      if (idx !== -1) {
        setActiveIndex(idx);
      }
    },
    [disabled, getNavigableItems, itemSelector, rovingTabIndex, setActiveIndex]
  );

  const handleContainerKeyDown = useCallback(
    (e: React.KeyboardEvent<T>) => {
      if (disabled || smartTvService.isTvModeActive()) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      const target = e.target as HTMLElement | null;
      if (!target) return;

      const currentItemEl = target.closest<HTMLElement>(itemSelector);
      if (!currentItemEl || !containerRef.current?.contains(currentItemEl)) return;

      const isNestedControl = target !== currentItemEl;

      if (e.key === 'Escape') {
        if (isNestedControl) {
          e.preventDefault();
          e.stopPropagation();
          currentItemEl.focus({ preventScroll: true });
          return;
        }
        if (onEscape) {
          e.preventDefault();
          onEscape();
        }
        return;
      }

      // When focus is inside an inner button/link inside a card or row, keep native controls intact
      if (isNestedControl) return;

      const items = getNavigableItems();
      if (items.length === 0) return;

      const currentIndex = items.indexOf(currentItemEl);
      if (currentIndex === -1) return;

      if (e.key === 'Enter' || e.key === ' ') {
        if (onSelect) {
          e.preventDefault();
          onSelect(currentIndex, currentItemEl);
        } else if (currentItemEl.tagName !== 'BUTTON' && currentItemEl.tagName !== 'A') {
          e.preventDefault();
          currentItemEl.click();
        }
        return;
      }

      if (e.key === 'Home') {
        e.preventDefault();
        focusElement(items[0], 0);
        return;
      }

      if (e.key === 'End') {
        e.preventDefault();
        const last = items.length - 1;
        focusElement(items[last], last);
        return;
      }

      const prevHorizontalKey = rtl ? 'ArrowRight' : 'ArrowLeft';
      const nextHorizontalKey = rtl ? 'ArrowLeft' : 'ArrowRight';

      let nextIndex: number | null = null;

      if (orientation === 'horizontal') {
        if (e.key === nextHorizontalKey) {
          nextIndex = currentIndex + 1;
          if (nextIndex >= items.length) {
            nextIndex = loop ? 0 : null;
          }
        } else if (e.key === prevHorizontalKey) {
          nextIndex = currentIndex - 1;
          if (nextIndex < 0) {
            nextIndex = loop ? items.length - 1 : null;
          }
        }
      } else if (orientation === 'vertical') {
        if (e.key === 'ArrowDown') {
          nextIndex = currentIndex + 1;
          if (nextIndex >= items.length) {
            nextIndex = loop ? 0 : null;
          }
        } else if (e.key === 'ArrowUp') {
          nextIndex = currentIndex - 1;
          if (nextIndex < 0) {
            nextIndex = loop ? items.length - 1 : null;
          }
        }
      } else if (orientation === 'both') {
        if (e.key === nextHorizontalKey || e.key === 'ArrowDown') {
          nextIndex = currentIndex + 1;
          if (nextIndex >= items.length) {
            nextIndex = loop ? 0 : null;
          }
        } else if (e.key === prevHorizontalKey || e.key === 'ArrowUp') {
          nextIndex = currentIndex - 1;
          if (nextIndex < 0) {
            nextIndex = loop ? items.length - 1 : null;
          }
        }
      } else if (orientation === 'grid') {
        if (e.key === nextHorizontalKey) {
          nextIndex = currentIndex + 1;
          if (nextIndex >= items.length) {
            nextIndex = loop ? 0 : null;
          }
        } else if (e.key === prevHorizontalKey) {
          nextIndex = currentIndex - 1;
          if (nextIndex < 0) {
            nextIndex = loop ? items.length - 1 : null;
          }
        } else if (e.key === 'ArrowDown') {
          if (columns && columns > 0) {
            const candidate = currentIndex + columns;
            if (candidate < items.length) {
              nextIndex = candidate;
            } else if (loop) {
              nextIndex = currentIndex % columns;
            }
          } else {
            nextIndex = findSpatialVerticalNeighbor(items, currentIndex, 'down', loop);
          }
        } else if (e.key === 'ArrowUp') {
          if (columns && columns > 0) {
            const candidate = currentIndex - columns;
            if (candidate >= 0) {
              nextIndex = candidate;
            } else if (loop) {
              const col = currentIndex % columns;
              const lastRowStart = Math.floor((items.length - 1) / columns) * columns;
              nextIndex = Math.min(lastRowStart + col, items.length - 1);
            }
          } else {
            nextIndex = findSpatialVerticalNeighbor(items, currentIndex, 'up', loop);
          }
        }
      }

      if (nextIndex !== null && items[nextIndex]) {
        e.preventDefault();
        focusElement(items[nextIndex], nextIndex);
      }
    },
    [
      columns,
      disabled,
      focusElement,
      getNavigableItems,
      itemSelector,
      loop,
      onEscape,
      onSelect,
      orientation,
      rtl
    ]
  );

  const getItemTabIndex = useCallback(
    (index: number, itemDisabled?: boolean): number => {
      if (itemDisabled) return -1;
      if (!rovingTabIndex) return 0;
      return activeIndex === index ? 0 : -1;
    },
    [activeIndex, rovingTabIndex]
  );

  const getItemProps = useCallback(
    (index: number, itemOptions?: ArrowItemOptions) => ({
      'data-arrow-item': 'true' as const,
      'data-arrow-index': index,
      tabIndex: getItemTabIndex(index, itemOptions?.disabled),
      onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
        if (
          itemOptions?.onActivate &&
          e.target === e.currentTarget &&
          (e.key === 'Enter' || e.key === ' ')
        ) {
          e.preventDefault();
          itemOptions.onActivate();
        }
      }
    }),
    [getItemTabIndex]
  );

  return {
    containerRef,
    activeIndex,
    setActiveIndex,
    focusIndex,
    containerProps: {
      onKeyDown: handleContainerKeyDown,
      onFocusCapture: handleContainerFocusCapture,
      'data-arrow-container': orientation
    },
    getItemTabIndex,
    getItemProps
  };
}
