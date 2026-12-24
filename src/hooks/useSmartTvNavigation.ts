// ULTRA+ Universal Smart TV Spatial Remote Navigation Engine
// Netflix-Style Spatial Group Navigation & Route-Keyed Focus Memory across Tizen, webOS, Google TV, Android TV, Fire TV, and VIDAA

import { useEffect, useRef } from 'react';
import { smartTvService } from '../services/smartTvService';

const FOCUS_MEMORY_STORAGE_KEY = 'ultra_tv_focus_memory_v1';
const FOCUSABLE_INTERACTIVE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [role="button"]:not([aria-disabled="true"]), [role="tab"]:not([aria-disabled="true"]), [tabindex]:not([tabindex="-1"]), [data-tv-focusable="true"], [data-tv-card="true"], [data-tv-grid-item="true"]';

export interface TvFocusMemoryEntry {
  route: string;
  focusKey?: string;
  contentId?: string;
  contentType?: string;
  railId?: string;
  ariaLabel?: string;
  zoneName?: string;
  zoneIndex?: number;
  tvOrder?: string;
  gridIndex?: number;
  scrollY: number;
  timestamp: number;
}

const memoryStore = new Map<string, TvFocusMemoryEntry>();

export function normalizeTvRoute(route: string): string {
  if (!route) return '/';
  let cleaned = route.trim().replace(/^#/, '');
  if (!cleaned.startsWith('/')) cleaned = '/' + cleaned;
  if (cleaned.length > 1 && cleaned.endsWith('/')) {
    cleaned = cleaned.slice(0, -1);
  }
  return cleaned || '/';
}

function readPersistedMemory(): Record<string, TvFocusMemoryEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(FOCUS_MEMORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

let pendingPersistTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPersistSnapshot: Record<string, TvFocusMemoryEntry> | null = null;

function flushPersistedMemory() {
  pendingPersistTimer = null;
  if (!pendingPersistSnapshot || typeof window === 'undefined') return;
  const toSave = pendingPersistSnapshot;
  pendingPersistSnapshot = null;
  try {
    const keys = Object.keys(toSave);
    if (keys.length > 40) {
      keys
        .sort((a, b) => (toSave[a]?.timestamp || 0) - (toSave[b]?.timestamp || 0))
        .slice(0, keys.length - 40)
        .forEach((k) => delete toSave[k]);
    }
    sessionStorage.setItem(FOCUS_MEMORY_STORAGE_KEY, JSON.stringify(toSave));
  } catch {
    // Ignore storage quota errors
  }
}

function writePersistedMemory(entry: TvFocusMemoryEntry) {
  if (typeof window === 'undefined') return;
  if (!pendingPersistSnapshot) {
    pendingPersistSnapshot = readPersistedMemory();
  }
  pendingPersistSnapshot[entry.route] = entry;
  if (pendingPersistTimer !== null) return;
  pendingPersistTimer = setTimeout(flushPersistedMemory, 250);
}

export function getSavedFocusMemory(route: string): TvFocusMemoryEntry | null {
  const key = normalizeTvRoute(route);
  const inMem = memoryStore.get(key);
  if (inMem) return inMem;
  const persisted = readPersistedMemory();
  const entry = persisted[key] || null;
  if (entry) {
    memoryStore.set(key, entry);
  }
  return entry;
}

export function hasSavedFocusMemory(route: string): boolean {
  return Boolean(getSavedFocusMemory(route));
}

function getCurrentNormalizedRoute(): string {
  if (typeof window === 'undefined') return '/';
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash) return normalizeTvRoute(hash);
  return normalizeTvRoute(window.location.pathname || '/');
}

export function saveFocusMemoryForRoute(route: string, el?: HTMLElement | null): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const target = el || (document.activeElement as HTMLElement | null);
  const normalizedRoute = normalizeTvRoute(route);

  if (
    !target ||
    target === document.body ||
    target === document.documentElement ||
    target.closest('[data-tv-modal="true"], [role="dialog"], [role="menu"]')
  ) {
    return;
  }

  // Avoid overwriting a main-content card/control memory if only scrollY changed cleanly,
  // unless user deliberately focused a top-nav item
  const railEl = target.closest<HTMLElement>('[data-tv-group="rail"]');
  const zoneEl = target.closest<HTMLElement>('[data-tv-zone]');
  const gridEl = target.closest<HTMLElement>('[data-tv-group="grid"]');

  let zoneIndex: number | undefined;
  if (zoneEl) {
    const zoneItems = getZoneItems(zoneEl);
    const idx = zoneItems.indexOf(target);
    if (idx >= 0) zoneIndex = idx;
  }

  let gridIndex: number | undefined;
  if (gridEl) {
    const gridItems = Array.from(
      gridEl.querySelectorAll<HTMLElement>('[data-tv-card="true"], [data-tv-grid-item="true"]')
    ).filter(isElementVisibleAndEnabled);
    const idx = gridItems.indexOf(target);
    if (idx >= 0) gridIndex = idx;
  }

  const entry: TvFocusMemoryEntry = {
    route: normalizedRoute,
    focusKey: target.getAttribute('data-tv-focus-key') || undefined,
    contentId: target.getAttribute('data-tv-content-id') || undefined,
    contentType: target.getAttribute('data-tv-content-type') || undefined,
    railId: railEl?.getAttribute('data-tv-rail-id') || undefined,
    ariaLabel: target.getAttribute('aria-label') || undefined,
    zoneName: zoneEl?.getAttribute('data-tv-zone') || undefined,
    zoneIndex,
    tvOrder: target.getAttribute('data-tv-order') || undefined,
    gridIndex,
    scrollY: window.scrollY || 0,
    timestamp: Date.now()
  };

  memoryStore.set(normalizedRoute, entry);
  writePersistedMemory(entry);
}

function cssEscapeValue(val: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(val);
  }
  return val.replace(/["\\]/g, '\\$&');
}

function resolveMemoryTarget(entry: TvFocusMemoryEntry): HTMLElement | null {
  if (typeof document === 'undefined') return null;

  if (entry.focusKey) {
    const byKey = document.querySelector<HTMLElement>(
      `[data-tv-focus-key="${cssEscapeValue(entry.focusKey)}"]`
    );
    if (byKey && isElementVisibleAndEnabled(byKey)) return byKey;
  }

  if (entry.contentId && entry.contentType) {
    const idSel = `[data-tv-card="true"][data-tv-content-id="${cssEscapeValue(entry.contentId)}"][data-tv-content-type="${cssEscapeValue(entry.contentType)}"]`;
    if (entry.railId) {
      const rail = document.querySelector<HTMLElement>(
        `[data-tv-group="rail"][data-tv-rail-id="${cssEscapeValue(entry.railId)}"]`
      );
      const insideRail = rail?.querySelector<HTMLElement>(idSel);
      if (insideRail && isElementVisibleAndEnabled(insideRail)) return insideRail;
    }
    const anyMatch = Array.from(document.querySelectorAll<HTMLElement>(idSel)).find(
      isElementVisibleAndEnabled
    );
    if (anyMatch) return anyMatch;
  }

  if (entry.gridIndex !== undefined) {
    const gridContainers = Array.from(
      document.querySelectorAll<HTMLElement>('[data-tv-group="grid"]')
    ).filter(isElementVisibleAndEnabled);
    for (const grid of gridContainers) {
      const items = Array.from(
        grid.querySelectorAll<HTMLElement>('[data-tv-card="true"], [data-tv-grid-item="true"]')
      ).filter(isElementVisibleAndEnabled);
      if (items[entry.gridIndex]) return items[entry.gridIndex];
    }
  }

  if (entry.zoneName) {
    const zone = document.querySelector<HTMLElement>(
      `[data-tv-zone="${cssEscapeValue(entry.zoneName)}"]`
    );
    if (zone && isElementVisibleAndEnabled(zone)) {
      const items = getZoneItems(zone);
      if (entry.ariaLabel) {
        const labeled = items.find((el) => el.getAttribute('aria-label') === entry.ariaLabel);
        if (labeled) return labeled;
      }
      if (entry.zoneIndex !== undefined && items[entry.zoneIndex]) {
        return items[entry.zoneIndex];
      }
      if (items[0]) return items[0];
    }
  }

  if (entry.tvOrder) {
    const topItem = document.querySelector<HTMLElement>(
      `[data-tv-group="top-nav"][data-tv-order="${cssEscapeValue(entry.tvOrder)}"]`
    );
    if (topItem && isElementVisibleAndEnabled(topItem)) return topItem;
  }

  return null;
}

function isElementVisibleAndEnabled(el: HTMLElement): boolean {
  if (
    el.hasAttribute('disabled') ||
    el.getAttribute('aria-disabled') === 'true' ||
    el.getAttribute('data-tv-skip') === 'true' ||
    Boolean(el.closest('[data-tv-skip="true"]'))
  ) {
    return false;
  }
  // Use native checkVisibility when supported to avoid unnecessary getComputedStyle reflows
  const checkVis = (el as HTMLElement & {
    checkVisibility?: (opts?: { checkOpacity?: boolean; checkVisibilityCSS?: boolean }) => boolean;
  }).checkVisibility;
  if (typeof checkVis === 'function') {
    if (!checkVis.call(el, { checkOpacity: true, checkVisibilityCSS: true })) {
      return false;
    }
    const rects = el.getClientRects();
    return rects.length > 0 && rects[0].width > 0 && rects[0].height > 0;
  }
  const rects = el.getClientRects();
  if (rects.length === 0 || rects[0].width === 0 || rects[0].height === 0) {
    return false;
  }
  const style = window.getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
}

function getActiveModal(): HTMLElement | null {
  const modals = Array.from(
    document.querySelectorAll<HTMLElement>('[data-tv-modal="true"], [role="dialog"]')
  ).filter(isElementVisibleAndEnabled);
  return modals.length > 0 ? modals[modals.length - 1] : null;
}

function getTopNavFallback(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>('[data-tv-group="top-nav"][data-tv-active="true"]') ||
    document.querySelector<HTMLElement>('[data-tv-group="top-nav"][data-tv-order="1"]') ||
    document.querySelector<HTMLElement>('[data-tv-group="top-nav"]')
  );
}

function getCenter(rect: DOMRect) {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2
  };
}

function findClosestElementByX(elements: HTMLElement[], referenceRect: DOMRect): HTMLElement | null {
  if (elements.length === 0) return null;
  const targetCx = referenceRect.left + referenceRect.width / 2;
  let best = elements[0];
  let minDiff = Infinity;

  for (const el of elements) {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const diff = Math.abs(cx - targetCx);
    if (diff < minDiff) {
      minDiff = diff;
      best = el;
    }
  }
  return best;
}

function getZoneItems(zone: HTMLElement): HTMLElement[] {
  return Array.from(zone.querySelectorAll<HTMLElement>(FOCUSABLE_INTERACTIVE_SELECTOR)).filter(
    (el) => {
      if (!isElementVisibleAndEnabled(el)) return false;
      if (el.closest('[data-tv-modal="true"], [role="dialog"], [role="menu"]')) return false;
      const innerCard = el.closest<HTMLElement>('[data-tv-card="true"]');
      if (innerCard && innerCard !== el && zone.contains(innerCard)) return false;
      return true;
    }
  );
}

type VerticalSectionType = 'hero' | 'hero-dots' | 'rail' | 'grid' | 'zone';

interface VerticalSection {
  type: VerticalSectionType;
  container: HTMLElement;
  items: HTMLElement[];
  docTop: number;
}

function collectVerticalSections(scopeRoot: Document | HTMLElement = document): VerticalSection[] {
  const sections: VerticalSection[] = [];
  const seenContainers = new Set<HTMLElement>();

  // Helper to check if container sits inside a sidebar (handled separately from main vertical stack)
  const isInsideSidebar = (el: HTMLElement) => Boolean(el.closest('[data-tv-group="sidebar"]'));

  // If scopeRoot is document and a sidebar-panel exists, scope main vertical sections inside sidebar-panel
  const sidebarPanel =
    scopeRoot === document
      ? document.querySelector<HTMLElement>('[data-tv-group="sidebar-panel"]')
      : null;

  const effectiveRoot = sidebarPanel && isElementVisibleAndEnabled(sidebarPanel) ? sidebarPanel : scopeRoot;

  // 1. Hero Actions
  const heroGroup = effectiveRoot.querySelector<HTMLElement>('[data-tv-group="hero"]');
  if (heroGroup && isElementVisibleAndEnabled(heroGroup) && !isInsideSidebar(heroGroup)) {
    const heroItems = Array.from(
      heroGroup.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]')
    ).filter(isElementVisibleAndEnabled);
    if (heroItems.length > 0) {
      seenContainers.add(heroGroup);
      sections.push({
        type: 'hero',
        container: heroGroup,
        items: heroItems,
        docTop: heroGroup.getBoundingClientRect().top + window.scrollY
      });
    }
  }

  // 2. Content Rails ([data-tv-group="rail"])
  const rails = Array.from(effectiveRoot.querySelectorAll<HTMLElement>('[data-tv-group="rail"]'));
  for (const rail of rails) {
    if (seenContainers.has(rail) || !isElementVisibleAndEnabled(rail) || isInsideSidebar(rail)) continue;
    const cards = Array.from(rail.querySelectorAll<HTMLElement>('[data-tv-card="true"]')).filter(
      isElementVisibleAndEnabled
    );
    if (cards.length > 0) {
      seenContainers.add(rail);
      sections.push({
        type: 'rail',
        container: rail,
        items: cards,
        docTop: rail.getBoundingClientRect().top + window.scrollY
      });
    }
  }

  // 3. 2D Browsing Grids ([data-tv-group="grid"])
  const grids = Array.from(effectiveRoot.querySelectorAll<HTMLElement>('[data-tv-group="grid"]'));
  for (const grid of grids) {
    if (seenContainers.has(grid) || !isElementVisibleAndEnabled(grid) || isInsideSidebar(grid)) continue;
    const gridItems = Array.from(
      grid.querySelectorAll<HTMLElement>('[data-tv-card="true"], [data-tv-grid-item="true"]')
    ).filter(isElementVisibleAndEnabled);
    if (gridItems.length > 0) {
      seenContainers.add(grid);
      sections.push({
        type: 'grid',
        container: grid,
        items: gridItems,
        docTop: grid.getBoundingClientRect().top + window.scrollY
      });
    }
  }

  // 4. General Interactive Zones ([data-tv-zone])
  const zones = Array.from(effectiveRoot.querySelectorAll<HTMLElement>('[data-tv-zone]'));
  for (const zone of zones) {
    if (
      seenContainers.has(zone) ||
      !isElementVisibleAndEnabled(zone) ||
      isInsideSidebar(zone) ||
      zone.closest('[data-tv-modal="true"], [role="dialog"], [role="menu"]')
    ) {
      continue;
    }
    const items = getZoneItems(zone);
    if (items.length > 0) {
      seenContainers.add(zone);
      sections.push({
        type: 'zone',
        container: zone,
        items,
        docTop: zone.getBoundingClientRect().top + window.scrollY
      });
    }
  }

  sections.sort((a, b) => a.docTop - b.docTop);
  return sections;
}

function focusElement(el: HTMLElement | null | undefined, block: ScrollLogicalPosition = 'center', inline: ScrollLogicalPosition = 'nearest') {
  if (!el) return;
  el.focus();
  el.scrollIntoView({ behavior: 'smooth', block, inline });
}

function jumpToAdjacentSection(
  currentEl: HTMLElement,
  currentContainer: HTMLElement,
  direction: 'up' | 'down'
): boolean {
  const sections = collectVerticalSections(document);
  const idx = sections.findIndex((s) => s.container === currentContainer);
  const refRect = currentEl.getBoundingClientRect();

  let targetSection: VerticalSection | undefined;
  if (idx !== -1) {
    targetSection = direction === 'down' ? sections[idx + 1] : sections[idx - 1];
  } else {
    const curDocY = refRect.top + window.scrollY + refRect.height / 2;
    if (direction === 'down') {
      targetSection = sections.find((s) => s.docTop > curDocY + 12);
    } else {
      const above = sections.filter((s) => s.docTop + s.container.getBoundingClientRect().height < curDocY - 12);
      targetSection = above[above.length - 1];
    }
  }

  if (targetSection && targetSection.items.length > 0) {
    let candidateItems = targetSection.items;
    if (targetSection.type === 'grid' || targetSection.type === 'zone') {
      // Pick closest element on the entry row (top row when going down, bottom row when going up)
      const ys = candidateItems.map((c) => getCenter(c.getBoundingClientRect()).y);
      const edgeY = direction === 'down' ? Math.min(...ys) : Math.max(...ys);
      candidateItems = candidateItems.filter(
        (c) => Math.abs(getCenter(c.getBoundingClientRect()).y - edgeY) <= 45
      );
    }
    const target =
      targetSection.type === 'rail'
        ? findClosestElementByX(targetSection.items, refRect) || targetSection.items[0]
        : findClosestElementByX(candidateItems, refRect) || targetSection.items[0];
    focusElement(target, 'center', targetSection.type === 'rail' ? 'center' : 'nearest');
    return true;
  }

  if (direction === 'up') {
    const activeNav = getTopNavFallback();
    if (activeNav && isElementVisibleAndEnabled(activeNav)) {
      activeNav.focus();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    }
  }

  return false;
}

function handleGridNavigation(
  current: HTMLElement,
  gridItems: HTMLElement[],
  key: string,
  keyCode: number,
  onTopEscape?: () => boolean,
  onBottomEscape?: () => boolean
): boolean {
  const curIdx = gridItems.indexOf(current);
  if (curIdx === -1) return false;

  if (key === 'ArrowRight' || key === 'Right' || keyCode === 39) {
    if (curIdx < gridItems.length - 1) {
      focusElement(gridItems[curIdx + 1], 'nearest', 'nearest');
    }
    return true;
  }

  if (key === 'ArrowLeft' || key === 'Left' || keyCode === 37) {
    if (curIdx > 0) {
      focusElement(gridItems[curIdx - 1], 'nearest', 'nearest');
    } else {
      const sidebar = document.querySelector<HTMLElement>('[data-tv-group="sidebar"]');
      if (sidebar && isElementVisibleAndEnabled(sidebar) && current.closest('[data-tv-group="sidebar-panel"]')) {
        const sidebarTarget =
          sidebar.querySelector<HTMLElement>('[data-tv-active="true"], [aria-selected="true"], button, a') ||
          null;
        if (sidebarTarget && isElementVisibleAndEnabled(sidebarTarget)) {
          focusElement(sidebarTarget, 'center', 'nearest');
          return true;
        }
      }
    }
    return true;
  }

  if (key === 'ArrowDown' || key === 'Down' || keyCode === 40) {
    const curRect = current.getBoundingClientRect();
    const curCx = curRect.left + curRect.width / 2;
    const curCy = curRect.top + curRect.height / 2;

    const belowCandidates = gridItems.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2 > curCy + Math.max(20, curRect.height * 0.25);
    });

    if (belowCandidates.length > 0) {
      const nextRowCy = Math.min(
        ...belowCandidates.map((c) => {
          const r = c.getBoundingClientRect();
          return r.top + r.height / 2;
        })
      );
      const rowTolerance = Math.max(30, curRect.height * 0.35);
      const sameRow = belowCandidates.filter((c) => {
        const r = c.getBoundingClientRect();
        return Math.abs(r.top + r.height / 2 - nextRowCy) <= rowTolerance;
      });
      sameRow.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return (
          Math.abs(ra.left + ra.width / 2 - curCx) -
          Math.abs(rb.left + rb.width / 2 - curCx)
        );
      });
      focusElement(sameRow[0] || belowCandidates[0], 'center', 'nearest');
      return true;
    }

    if (onBottomEscape && onBottomEscape()) {
      return true;
    }
    return true;
  }

  if (key === 'ArrowUp' || key === 'Up' || keyCode === 38) {
    const curRect = current.getBoundingClientRect();
    const curCx = curRect.left + curRect.width / 2;
    const curCy = curRect.top + curRect.height / 2;

    const aboveCandidates = gridItems.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2 < curCy - Math.max(20, curRect.height * 0.25);
    });

    if (aboveCandidates.length > 0) {
      const prevRowCy = Math.max(
        ...aboveCandidates.map((c) => {
          const r = c.getBoundingClientRect();
          return r.top + r.height / 2;
        })
      );
      const rowTolerance = Math.max(30, curRect.height * 0.35);
      const sameRow = aboveCandidates.filter((c) => {
        const r = c.getBoundingClientRect();
        return Math.abs(r.top + r.height / 2 - prevRowCy) <= rowTolerance;
      });
      sameRow.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return (
          Math.abs(ra.left + ra.width / 2 - curCx) -
          Math.abs(rb.left + rb.width / 2 - curCx)
        );
      });
      focusElement(sameRow[0] || aboveCandidates[aboveCandidates.length - 1], 'center', 'nearest');
      return true;
    }

    if (onTopEscape && onTopEscape()) {
      return true;
    }

    const activeNav = getTopNavFallback();
    if (activeNav && isElementVisibleAndEnabled(activeNav)) {
      activeNav.focus();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    }
    return true;
  }

  return false;
}

function handleZoneNavigation(
  current: HTMLElement,
  zone: HTMLElement,
  key: string,
  keyCode: number
): boolean {
  const items = getZoneItems(zone);
  const curIdx = items.indexOf(current);
  if (curIdx === -1) return false;

  const curRect = current.getBoundingClientRect();
  const curCenter = getCenter(curRect);
  const rowTolerance = Math.max(22, Math.min(48, curRect.height * 0.65));

  if (key === 'ArrowRight' || key === 'Right' || keyCode === 39) {
    // Prefer element on the same horizontal row to the right
    const sameRowRight = items
      .filter((el) => {
        if (el === current) return false;
        const c = getCenter(el.getBoundingClientRect());
        return Math.abs(c.y - curCenter.y) <= rowTolerance && c.x > curCenter.x + 6;
      })
      .sort((a, b) => getCenter(a.getBoundingClientRect()).x - getCenter(b.getBoundingClientRect()).x);

    if (sameRowRight.length > 0) {
      focusElement(sameRowRight[0], 'nearest', 'nearest');
      return true;
    }

    // Fallback to next item if items wrap cleanly on the right
    if (curIdx < items.length - 1) {
      const nextEl = items[curIdx + 1];
      const nextCenter = getCenter(nextEl.getBoundingClientRect());
      if (Math.abs(nextCenter.y - curCenter.y) <= rowTolerance * 2) {
        focusElement(nextEl, 'nearest', 'nearest');
        return true;
      }
    }
    return true;
  }

  if (key === 'ArrowLeft' || key === 'Left' || keyCode === 37) {
    const sameRowLeft = items
      .filter((el) => {
        if (el === current) return false;
        const c = getCenter(el.getBoundingClientRect());
        return Math.abs(c.y - curCenter.y) <= rowTolerance && c.x < curCenter.x - 6;
      })
      .sort((a, b) => getCenter(b.getBoundingClientRect()).x - getCenter(a.getBoundingClientRect()).x);

    if (sameRowLeft.length > 0) {
      focusElement(sameRowLeft[0], 'nearest', 'nearest');
      return true;
    }

    // If inside a sidebar panel and at leftmost item, jump back to sidebar navigation
    if (current.closest('[data-tv-group="sidebar-panel"]')) {
      const sidebar = document.querySelector<HTMLElement>('[data-tv-group="sidebar"]');
      if (sidebar && isElementVisibleAndEnabled(sidebar)) {
        const sidebarTarget =
          sidebar.querySelector<HTMLElement>('[data-tv-active="true"], [aria-selected="true"]') ||
          Array.from(sidebar.querySelectorAll<HTMLElement>(FOCUSABLE_INTERACTIVE_SELECTOR)).find(
            isElementVisibleAndEnabled
          );
        if (sidebarTarget && isElementVisibleAndEnabled(sidebarTarget)) {
          focusElement(sidebarTarget, 'center', 'nearest');
          return true;
        }
      }
    }

    if (curIdx > 0) {
      const prevEl = items[curIdx - 1];
      const prevCenter = getCenter(prevEl.getBoundingClientRect());
      if (Math.abs(prevCenter.y - curCenter.y) <= rowTolerance * 2) {
        focusElement(prevEl, 'nearest', 'nearest');
        return true;
      }
    }
    return true;
  }

  if (key === 'ArrowDown' || key === 'Down' || keyCode === 40) {
    const belowCandidates = items.filter((el) => {
      if (el === current) return false;
      const c = getCenter(el.getBoundingClientRect());
      return c.y > curCenter.y + Math.max(18, curRect.height * 0.45);
    });

    if (belowCandidates.length > 0) {
      const nextRowY = Math.min(...belowCandidates.map((el) => getCenter(el.getBoundingClientRect()).y));
      const nextRow = belowCandidates.filter(
        (el) => Math.abs(getCenter(el.getBoundingClientRect()).y - nextRowY) <= rowTolerance
      );
      const target = findClosestElementByX(nextRow, curRect) || belowCandidates[0];
      focusElement(target, 'center', 'nearest');
      return true;
    }

    jumpToAdjacentSection(current, zone, 'down');
    return true;
  }

  if (key === 'ArrowUp' || key === 'Up' || keyCode === 38) {
    const aboveCandidates = items.filter((el) => {
      if (el === current) return false;
      const c = getCenter(el.getBoundingClientRect());
      return c.y < curCenter.y - Math.max(18, curRect.height * 0.45);
    });

    if (aboveCandidates.length > 0) {
      const prevRowY = Math.max(...aboveCandidates.map((el) => getCenter(el.getBoundingClientRect()).y));
      const prevRow = aboveCandidates.filter(
        (el) => Math.abs(getCenter(el.getBoundingClientRect()).y - prevRowY) <= rowTolerance
      );
      const target = findClosestElementByX(prevRow, curRect) || aboveCandidates[aboveCandidates.length - 1];
      focusElement(target, 'center', 'nearest');
      return true;
    }

    jumpToAdjacentSection(current, zone, 'up');
    return true;
  }

  return false;
}

export interface SmartTvNavigationOptions {
  onBack?: () => void;
  currentRoute?: string;
  restoreTrigger?: number;
}

export function useSmartTvNavigation(
  onBackOrOptions?: (() => void) | SmartTvNavigationOptions
) {
  const onBack =
    typeof onBackOrOptions === 'function' ? onBackOrOptions : onBackOrOptions?.onBack;
  const currentRoute =
    typeof onBackOrOptions === 'object' ? onBackOrOptions.currentRoute : undefined;
  const restoreTrigger =
    typeof onBackOrOptions === 'object' ? onBackOrOptions.restoreTrigger ?? 0 : 0;

  const lastFocusedElRef = useRef<HTMLElement | null>(null);
  const lastFocusedBeforeModalRef = useRef<HTMLElement | null>(null);
  const hadOpenModalRef = useRef<boolean>(false);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  // Restore focus memory when navigating Back to a previously visited route
  useEffect(() => {
    if (typeof window === 'undefined' || !restoreTrigger) return;
    const activeRoute = normalizeTvRoute(currentRoute || getCurrentNormalizedRoute());
    const memory = getSavedFocusMemory(activeRoute);
    if (!memory) return;

    let cancelled = false;
    let observer: MutationObserver | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const cancelOnUserAction = () => {
      cancelled = true;
      observer?.disconnect();
      if (timeoutId) clearTimeout(timeoutId);
      if (intervalId) clearInterval(intervalId);
    };

    if (memory.scrollY > 0) {
      window.scrollTo({ top: memory.scrollY, behavior: 'auto' });
    }

    const tryRestore = (): boolean => {
      if (cancelled) return true;
      const modalOpen = getActiveModal();
      if (modalOpen) return false;

      const target = resolveMemoryTarget(memory);
      if (target) {
        requestAnimationFrame(() => {
          if (cancelled) return;
          target.focus({ preventScroll: false });
          target.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'center' });
          lastFocusedElRef.current = target;
        });
        cancelOnUserAction();
        return true;
      }
      return false;
    };

    window.addEventListener('keydown', cancelOnUserAction, { once: true });
    window.addEventListener('pointerdown', cancelOnUserAction, { once: true });

    if (!tryRestore()) {
      observer = new MutationObserver(() => {
        tryRestore();
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
      intervalId = setInterval(() => {
        tryRestore();
      }, 150);
      timeoutId = setTimeout(() => {
        cancelOnUserAction();
      }, 2800);
    }

    return () => {
      window.removeEventListener('keydown', cancelOnUserAction);
      window.removeEventListener('pointerdown', cancelOnUserAction);
      cancelOnUserAction();
    };
  }, [restoreTrigger, currentRoute]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const restoreFocusAfterModalClose = () => {
      const target = lastFocusedBeforeModalRef.current;
      if (target && document.body.contains(target) && isElementVisibleAndEnabled(target)) {
        requestAnimationFrame(() => {
          target.focus();
        });
      } else {
        const fallback = getTopNavFallback();
        if (fallback && isElementVisibleAndEnabled(fallback)) {
          requestAnimationFrame(() => {
            fallback.focus();
          });
        }
      }
    };

    // Observe modal mount/unmount so closing a dialog via click or Enter restores originating focus
    const modalObserver = new MutationObserver(() => {
      if (!smartTvService.isTvModeActive()) return;
      const openModal = getActiveModal();
      if (openModal && !hadOpenModalRef.current) {
        hadOpenModalRef.current = true;
      } else if (!openModal && hadOpenModalRef.current) {
        hadOpenModalRef.current = false;
        const active = document.activeElement;
        if (!active || active === document.body || !document.body.contains(active)) {
          restoreFocusAfterModalClose();
        }
      }
    });

    modalObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role', 'data-tv-modal', 'aria-hidden', 'style', 'class']
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!smartTvService.isTvModeActive()) return;

      const key = e.key;
      const keyCode = e.keyCode || e.which;

      // Handle Back / Escape / TV Remote Return (461 on webOS/VIDAA/Tizen, 10009 on Tizen, 27 on standard)
      if (
        key === 'Escape' ||
        key === 'Backspace' ||
        key === 'GoBack' ||
        key === 'BrowserBack' ||
        keyCode === 27 ||
        keyCode === 8 ||
        keyCode === 461 ||
        keyCode === 10009
      ) {
        const activeEl = document.activeElement as HTMLElement | null;
        const activeTag = activeEl?.tagName;
        if (
          key === 'Backspace' &&
          (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeEl?.isContentEditable) &&
          (activeEl as HTMLInputElement)?.type !== 'range'
        ) {
          return;
        }

        e.preventDefault();

        // 1. Close active dropdown menu if focus is inside [role="menu"]
        const openMenu = activeEl?.closest<HTMLElement>('[role="menu"]');
        if (openMenu) {
          const trigger = openMenu.parentElement?.querySelector<HTMLElement>(
            '[aria-haspopup], [data-tv-group="top-nav"]'
          );
          document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
          if (trigger && document.body.contains(trigger)) {
            requestAnimationFrame(() => trigger.focus());
          }
          return;
        }

        // 2. Close active modal/dialog and restore focus
        const activeModal = getActiveModal();
        if (activeModal) {
          const closeBtn = activeModal.querySelector<HTMLElement>(
            '[data-tv-modal-close="true"], button[aria-label*="close" i], button[title*="close" i]'
          );
          if (closeBtn) {
            closeBtn.click();
          } else {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          }
          restoreFocusAfterModalClose();
          return;
        }

        if (onBackRef.current) {
          onBackRef.current();
        } else {
          window.history.back();
        }
        return;
      }

      const isArrowKey =
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Up', 'Down', 'Left', 'Right'].includes(
          key
        ) || [37, 38, 39, 40].includes(keyCode);

      if (!isArrowKey) {
        // OK / Enter / Select triggers focused interactive cards & role="button" controls
        if (key === 'Enter' || key === ' ' || key === 'Select' || keyCode === 13) {
          const current = document.activeElement as HTMLElement | null;
          if (current) {
            if (
              current.getAttribute('data-tv-card') === 'true' ||
              (current.getAttribute('role') === 'button' && current.tagName !== 'BUTTON')
            ) {
              e.preventDefault();
              saveFocusMemoryForRoute(getCurrentNormalizedRoute(), current);
              current.click();
            }
          }
        }
        return;
      }

      const current = document.activeElement as HTMLElement | null;

      // Preserve native Left/Right editing inside text/range controls where appropriate
      if (current) {
        const tag = current.tagName;
        if (tag === 'INPUT') {
          const input = current as HTMLInputElement;
          const inputType = (input.type || 'text').toLowerCase();
          if (inputType === 'range' && (key === 'ArrowLeft' || key === 'ArrowRight' || keyCode === 37 || keyCode === 39)) {
            return; // Let range sliders scrub natively
          }
          const isTextInput = !['range', 'checkbox', 'radio', 'button', 'submit', 'reset'].includes(inputType);
          if (isTextInput && (key === 'ArrowLeft' || key === 'ArrowRight' || keyCode === 37 || keyCode === 39)) {
            const valLen = input.value?.length ?? 0;
            const selStart = input.selectionStart ?? 0;
            const selEnd = input.selectionEnd ?? 0;
            const atLeftEdge = selStart === 0 && selEnd === 0;
            const atRightEdge = selStart === valLen && selEnd === valLen;
            if ((key === 'ArrowLeft' || keyCode === 37) && !atLeftEdge) return;
            if ((key === 'ArrowRight' || keyCode === 39) && !atRightEdge) return;
          }
        } else if (tag === 'TEXTAREA' || current.isContentEditable) {
          if (key === 'ArrowLeft' || key === 'ArrowRight' || keyCode === 37 || keyCode === 39) {
            return;
          }
          if (tag === 'TEXTAREA') {
            const ta = current as HTMLTextAreaElement;
            const selStart = ta.selectionStart ?? 0;
            if ((key === 'ArrowUp' || keyCode === 38) && selStart > 0) return;
            if ((key === 'ArrowDown' || keyCode === 40) && selStart < ta.value.length) return;
          }
        }
      }

      e.preventDefault();

      // =========================================================================
      // GROUP 0: OPEN DROPDOWN MENU ([role="menu"])
      // =========================================================================
      if (
        current &&
        current.getAttribute('aria-expanded') === 'true' &&
        current.hasAttribute('aria-haspopup') &&
        (key === 'ArrowDown' || key === 'Down' || keyCode === 40)
      ) {
        const triggerContainer = current.parentElement;
        const openedMenu = triggerContainer?.querySelector<HTMLElement>('[role="menu"]');
        if (openedMenu && isElementVisibleAndEnabled(openedMenu)) {
          const firstItem = Array.from(
            openedMenu.querySelectorAll<HTMLElement>('[role="menuitem"], button:not([disabled]), a[href]')
          ).find(isElementVisibleAndEnabled);
          if (firstItem) {
            focusElement(firstItem, 'nearest', 'nearest');
            return;
          }
        }
      }

      const activeMenu = current?.closest<HTMLElement>('[role="menu"]');
      if (activeMenu && isElementVisibleAndEnabled(activeMenu)) {
        const menuItems = Array.from(
          activeMenu.querySelectorAll<HTMLElement>('[role="menuitem"], button:not([disabled]), a[href]')
        ).filter(isElementVisibleAndEnabled);

        if (menuItems.length > 0) {
          const curIdx = current ? menuItems.indexOf(current) : -1;
          if (key === 'ArrowDown' || key === 'Down' || keyCode === 40) {
            const next = curIdx === -1 ? 0 : (curIdx + 1) % menuItems.length;
            focusElement(menuItems[next], 'nearest', 'nearest');
            return;
          }
          if (key === 'ArrowUp' || key === 'Up' || keyCode === 38) {
            const prev = curIdx <= 0 ? menuItems.length - 1 : curIdx - 1;
            focusElement(menuItems[prev], 'nearest', 'nearest');
            return;
          }
          if (key === 'ArrowLeft' || key === 'Left' || keyCode === 37) {
            const trigger = activeMenu.parentElement?.querySelector<HTMLElement>(
              '[aria-haspopup], [data-tv-group="top-nav"]'
            );
            document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
            if (trigger) requestAnimationFrame(() => trigger.focus());
            return;
          }
        }
      }

      // =========================================================================
      // MODAL & OVERLAY TRAP ([data-tv-modal="true"], [role="dialog"])
      // =========================================================================
      const activeModal = getActiveModal();
      if (activeModal) {
        if (current && current.getAttribute('data-tv-card') === 'true') {
          const modalGridCards = Array.from(
            activeModal.querySelectorAll<HTMLElement>('[data-tv-card="true"]')
          ).filter(isElementVisibleAndEnabled);

          if (modalGridCards.length > 0) {
            const handled = handleGridNavigation(current, modalGridCards, key, keyCode, () => {
              const nonCardFocusables = Array.from(
                activeModal.querySelectorAll<HTMLElement>(
                  'input:not([disabled]), button:not([disabled]), [href]'
                )
              ).filter(
                (el) =>
                  isElementVisibleAndEnabled(el) &&
                  !el.closest('[data-tv-card="true"]')
              );
              const searchInput = nonCardFocusables.find((el) => el.tagName === 'INPUT');
              const fallbackBtn = nonCardFocusables[nonCardFocusables.length - 1];
              const target = searchInput || fallbackBtn;
              if (target) {
                focusElement(target, 'nearest', 'nearest');
                return true;
              }
              return false;
            });
            if (handled) return;
          }
        }

        if (current && current.tagName === 'INPUT' && (key === 'ArrowDown' || keyCode === 40)) {
          const firstModalCard = activeModal.querySelector<HTMLElement>('[data-tv-card="true"]');
          if (firstModalCard && isElementVisibleAndEnabled(firstModalCard)) {
            focusElement(firstModalCard, 'center', 'nearest');
            return;
          }
        }

        const modalFocusables = Array.from(
          activeModal.querySelectorAll<HTMLElement>(FOCUSABLE_INTERACTIVE_SELECTOR)
        ).filter(isElementVisibleAndEnabled);

        if (modalFocusables.length === 0) return;

        const curIdx = current ? modalFocusables.indexOf(current) : -1;
        if (curIdx === -1) {
          modalFocusables[0]?.focus();
          return;
        }

        if (key === 'ArrowRight' || key === 'ArrowDown' || keyCode === 39 || keyCode === 40) {
          const nextIdx = (curIdx + 1) % modalFocusables.length;
          focusElement(modalFocusables[nextIdx], 'nearest', 'nearest');
        } else {
          const prevIdx = (curIdx - 1 + modalFocusables.length) % modalFocusables.length;
          focusElement(modalFocusables[prevIdx], 'nearest', 'nearest');
        }
        return;
      }

      // Restore focus if document.activeElement was lost to body
      if (!current || current === document.body || !document.body.contains(current)) {
        if (
          lastFocusedElRef.current &&
          document.body.contains(lastFocusedElRef.current) &&
          isElementVisibleAndEnabled(lastFocusedElRef.current)
        ) {
          lastFocusedElRef.current.focus();
          return;
        }
        const sections = collectVerticalSections(document);
        const defaultTarget =
          getTopNavFallback() ||
          sections[0]?.items[0] ||
          document.querySelector<HTMLElement>('[data-tv-card="true"]');
        defaultTarget?.focus();
        return;
      }

      // =========================================================================
      // GROUP 1: TOP NAVIGATION (Ordered by explicit data-tv-order)
      // =========================================================================
      const topNavEl =
        current.getAttribute('data-tv-group') === 'top-nav'
          ? current
          : current.closest<HTMLElement>('[data-tv-group="top-nav"]');

      if (topNavEl) {
        const navItems = Array.from(
          document.querySelectorAll<HTMLElement>('[data-tv-group="top-nav"]')
        )
          .filter(isElementVisibleAndEnabled)
          .sort((a, b) => {
            const ordA = Number(a.getAttribute('data-tv-order') ?? 999);
            const ordB = Number(b.getAttribute('data-tv-order') ?? 999);
            return ordA - ordB;
          });

        const currentIdx = navItems.indexOf(topNavEl);

        if (key === 'ArrowRight' || key === 'Right' || keyCode === 39) {
          if (currentIdx !== -1 && currentIdx < navItems.length - 1) {
            navItems[currentIdx + 1]?.focus();
          }
          return;
        }

        if (key === 'ArrowLeft' || key === 'Left' || keyCode === 37) {
          if (currentIdx > 0) {
            navItems[currentIdx - 1]?.focus();
          }
          return;
        }

        if (key === 'ArrowDown' || key === 'Down' || keyCode === 40) {
          // Enter the first visual section below top navigation, or sidebar if present
          const sidebar = document.querySelector<HTMLElement>('[data-tv-group="sidebar"]');
          const sections = collectVerticalSections(document);
          const firstSection = sections[0];

          if (sidebar && isElementVisibleAndEnabled(sidebar)) {
            const firstSidebarRect = sidebar.getBoundingClientRect();
            const firstMainTop = firstSection?.container.getBoundingClientRect().top ?? Infinity;
            if (firstSidebarRect.top <= firstMainTop + 40) {
              const sidebarTarget =
                sidebar.querySelector<HTMLElement>('[data-tv-active="true"], [aria-selected="true"]') ||
                Array.from(sidebar.querySelectorAll<HTMLElement>(FOCUSABLE_INTERACTIVE_SELECTOR)).find(
                  isElementVisibleAndEnabled
                );
              if (sidebarTarget) {
                focusElement(sidebarTarget, 'center', 'nearest');
                return;
              }
            }
          }

          if (firstSection && firstSection.items.length > 0) {
            focusElement(firstSection.items[0], 'center', 'nearest');
            return;
          }

          const firstMainFocusable = Array.from(
            document.querySelectorAll<HTMLElement>(`main ${FOCUSABLE_INTERACTIVE_SELECTOR}`)
          ).find(isElementVisibleAndEnabled);

          if (firstMainFocusable) {
            focusElement(firstMainFocusable, 'center', 'nearest');
          }
          return;
        }

        return; // ArrowUp in top-nav stays in top-nav
      }

      // =========================================================================
      // GROUP 1.5: LEFT SIDEBAR ([data-tv-group="sidebar"]) for Settings / Fero
      // =========================================================================
      const sidebarContainer = current.closest<HTMLElement>('[data-tv-group="sidebar"]');
      if (sidebarContainer) {
        const sidebarItems = Array.from(
          sidebarContainer.querySelectorAll<HTMLElement>(FOCUSABLE_INTERACTIVE_SELECTOR)
        ).filter(isElementVisibleAndEnabled);
        const curIdx = sidebarItems.indexOf(current);

        if (key === 'ArrowDown' || key === 'Down' || keyCode === 40) {
          if (curIdx !== -1 && curIdx < sidebarItems.length - 1) {
            focusElement(sidebarItems[curIdx + 1], 'nearest', 'nearest');
          }
          return;
        }

        if (key === 'ArrowUp' || key === 'Up' || keyCode === 38) {
          if (curIdx > 0) {
            focusElement(sidebarItems[curIdx - 1], 'nearest', 'nearest');
          } else {
            const activeNav = getTopNavFallback();
            if (activeNav && isElementVisibleAndEnabled(activeNav)) {
              activeNav.focus();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }
          return;
        }

        if (key === 'ArrowRight' || key === 'Right' || keyCode === 39) {
          const panel = document.querySelector<HTMLElement>('[data-tv-group="sidebar-panel"]');
          if (panel && isElementVisibleAndEnabled(panel)) {
            const panelSections = collectVerticalSections(panel);
            const target =
              panelSections[0]?.items[0] ||
              Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_INTERACTIVE_SELECTOR)).find(
                isElementVisibleAndEnabled
              );
            if (target) {
              focusElement(target, 'center', 'nearest');
              return;
            }
          }
          return;
        }

        return;
      }

      // =========================================================================
      // GROUP 2: HERO BANNER (CTAs + Prev/Next Arrows + Slide Dots)
      // =========================================================================
      const heroGroup = current.closest<HTMLElement>('[data-tv-group="hero"]');
      const heroControl = current.getAttribute('data-tv-hero-control');
      const heroDots = current.closest<HTMLElement>('[data-tv-group="hero-dots"]');

      if (heroGroup || heroControl || heroDots) {
        const heroSection = current.closest<HTMLElement>('#hero-banner-container') || document.body;
        const heroButtons = Array.from(
          heroSection.querySelectorAll<HTMLElement>('[data-tv-group="hero"] button:not([disabled]), [data-tv-group="hero"] a[href]')
        ).filter(isElementVisibleAndEnabled);
        const prevBtn = Array.from(
          heroSection.querySelectorAll<HTMLElement>('[data-tv-hero-control="prev"]')
        ).find(isElementVisibleAndEnabled);
        const nextBtn = Array.from(
          heroSection.querySelectorAll<HTMLElement>('[data-tv-hero-control="next"]')
        ).find(isElementVisibleAndEnabled);
        const dotBtns = Array.from(
          heroSection.querySelectorAll<HTMLElement>('[data-tv-group="hero-dots"] button:not([disabled])')
        ).filter(isElementVisibleAndEnabled);

        if (key === 'ArrowUp' || key === 'Up' || keyCode === 38) {
          const activeNav = getTopNavFallback();
          activeNav?.focus();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }

        if (key === 'ArrowDown' || key === 'Down' || keyCode === 40) {
          const sections = collectVerticalSections(document);
          const heroIdx = heroGroup ? sections.findIndex((s) => s.container === heroGroup) : 0;
          const nextSection = heroIdx >= 0 ? sections[heroIdx + 1] : sections[0];
          if (nextSection && nextSection.items.length > 0) {
            focusElement(nextSection.items[0], 'center', nextSection.type === 'rail' ? 'center' : 'nearest');
          }
          return;
        }

        if (heroGroup) {
          const curIdx = heroButtons.indexOf(current);
          if (key === 'ArrowRight' || key === 'Right' || keyCode === 39) {
            if (curIdx !== -1 && curIdx < heroButtons.length - 1) {
              focusElement(heroButtons[curIdx + 1], 'nearest', 'nearest');
            } else if (nextBtn) {
              focusElement(nextBtn, 'nearest', 'nearest');
            } else if (dotBtns[0]) {
              focusElement(dotBtns[0], 'nearest', 'nearest');
            }
            return;
          }
          if (key === 'ArrowLeft' || key === 'Left' || keyCode === 37) {
            if (curIdx > 0) {
              focusElement(heroButtons[curIdx - 1], 'nearest', 'nearest');
            } else if (prevBtn) {
              focusElement(prevBtn, 'nearest', 'nearest');
            }
            return;
          }
        }

        if (heroControl === 'prev') {
          if (key === 'ArrowRight' || key === 'Right' || keyCode === 39) {
            focusElement(heroButtons[0] || nextBtn || dotBtns[0], 'nearest', 'nearest');
          }
          return;
        }

        if (heroControl === 'next') {
          if (key === 'ArrowLeft' || key === 'Left' || keyCode === 37) {
            focusElement(heroButtons[heroButtons.length - 1] || prevBtn, 'nearest', 'nearest');
          } else if (key === 'ArrowRight' || key === 'Right' || keyCode === 39) {
            if (dotBtns[0]) focusElement(dotBtns[0], 'nearest', 'nearest');
          }
          return;
        }

        if (heroDots) {
          const dotIdx = dotBtns.indexOf(current);
          if (key === 'ArrowRight' || key === 'Right' || keyCode === 39) {
            if (dotIdx !== -1 && dotIdx < dotBtns.length - 1) {
              focusElement(dotBtns[dotIdx + 1], 'nearest', 'nearest');
            }
          } else if (key === 'ArrowLeft' || key === 'Left' || keyCode === 37) {
            if (dotIdx > 0) {
              focusElement(dotBtns[dotIdx - 1], 'nearest', 'nearest');
            } else {
              focusElement(nextBtn || heroButtons[heroButtons.length - 1], 'nearest', 'nearest');
            }
          }
          return;
        }
      }

      // =========================================================================
      // GROUP 3: NETFLIX-STYLE HORIZONTAL CONTENT RAILS ([data-tv-group="rail"])
      // =========================================================================
      const currentRail = current.closest<HTMLElement>('[data-tv-group="rail"]');
      const isCard = current.getAttribute('data-tv-card') === 'true';

      if (currentRail && isCard) {
        const railCards = Array.from(
          currentRail.querySelectorAll<HTMLElement>('[data-tv-card="true"]')
        ).filter(isElementVisibleAndEnabled);

        const cardIdx = railCards.indexOf(current);

        if (key === 'ArrowRight' || key === 'Right' || keyCode === 39) {
          const nextIdx = Math.min(railCards.length - 1, cardIdx + 1);
          focusElement(railCards[nextIdx], 'nearest', 'center');
          return;
        }

        if (key === 'ArrowLeft' || key === 'Left' || keyCode === 37) {
          const prevIdx = Math.max(0, cardIdx - 1);
          focusElement(railCards[prevIdx], 'nearest', 'center');
          return;
        }

        if (key === 'ArrowDown' || key === 'Down' || keyCode === 40) {
          jumpToAdjacentSection(current, currentRail, 'down');
          return;
        }

        if (key === 'ArrowUp' || key === 'Up' || keyCode === 38) {
          jumpToAdjacentSection(current, currentRail, 'up');
          return;
        }
      }

      // =========================================================================
      // GROUP 4: 2D BROWSING GRIDS ([data-tv-group="grid"])
      // =========================================================================
      const gridContainer = current.closest<HTMLElement>('[data-tv-group="grid"]');
      const isGridItem =
        current.getAttribute('data-tv-grid-item') === 'true' ||
        Boolean(gridContainer && isCard) ||
        (!currentRail && !current.closest('[data-tv-zone]') && isCard);

      if (isGridItem) {
        const scopeRoot = gridContainer || document;
        const selector = gridContainer
          ? '[data-tv-card="true"], [data-tv-grid-item="true"]'
          : '[data-tv-grid-item="true"], [data-tv-card="true"]:not([data-tv-group="rail"] [data-tv-card="true"])';

        const gridItems = Array.from(scopeRoot.querySelectorAll<HTMLElement>(selector)).filter(
          isElementVisibleAndEnabled
        );

        const handled = handleGridNavigation(
          current,
          gridItems,
          key,
          keyCode,
          () => (gridContainer ? jumpToAdjacentSection(current, gridContainer, 'up') : false),
          () => (gridContainer ? jumpToAdjacentSection(current, gridContainer, 'down') : false)
        );
        if (handled) return;
      }

      // =========================================================================
      // GROUP 5: STRUCTURED SPATIAL ZONES ([data-tv-zone])
      // =========================================================================
      const zoneContainer = current.closest<HTMLElement>('[data-tv-zone]');
      if (zoneContainer) {
        if (handleZoneNavigation(current, zoneContainer, key, keyCode)) {
          return;
        }
      }

      // =========================================================================
      // FALLBACK: GENERAL FOCUSABLE ELEMENTS
      // =========================================================================
      const focusables = Array.from(
        document.querySelectorAll<HTMLElement>(FOCUSABLE_INTERACTIVE_SELECTOR)
      ).filter(
        (el) =>
          isElementVisibleAndEnabled(el) &&
          !el.closest('[data-tv-modal="true"], [role="dialog"], [role="menu"]')
      );

      const curIdx = focusables.indexOf(current);
      if (curIdx === -1) {
        focusables[0]?.focus();
        return;
      }

      if (key === 'ArrowRight' || key === 'ArrowDown' || keyCode === 39 || keyCode === 40) {
        const next = focusables[Math.min(focusables.length - 1, curIdx + 1)];
        focusElement(next, 'center', 'nearest');
      } else {
        if ((key === 'ArrowUp' || key === 'Up' || keyCode === 38) && curIdx > 0) {
          const curRect = current.getBoundingClientRect();
          if (curRect.top < 180) {
            const activeNav = getTopNavFallback();
            if (activeNav && isElementVisibleAndEnabled(activeNav)) {
              activeNav.focus();
              window.scrollTo({ top: 0, behavior: 'smooth' });
              return;
            }
          }
        }
        const prev = focusables[Math.max(0, curIdx - 1)];
        focusElement(prev, 'center', 'nearest');
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (e.target instanceof HTMLElement) {
        lastFocusedElRef.current = e.target;
        if (!e.target.closest('[data-tv-modal="true"], [role="dialog"], [role="menu"]')) {
          lastFocusedBeforeModalRef.current = e.target;
          saveFocusMemoryForRoute(getCurrentNormalizedRoute(), e.target);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusin', handleFocusIn);

    return () => {
      modalObserver.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('focusin', handleFocusIn);
    };
  }, []);
}
