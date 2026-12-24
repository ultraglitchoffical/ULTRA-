// ULTRA+ Intelligent, Isolated, Non-Intrusive Advertisement Slot
// - Selects the single best fixed-dimension unit (728x90, 300x250, or 320x50) from actual container width
// - Enforces at most ONE active ad slot per route view
// - Reserves exact dimensions before lazy load to prevent layout shifts (zero scaling/distortion)
// - Loads third-party scripts strictly inside a sandboxed, opaque-origin iframe served by /api/ads/sandbox/:unitId
//   (no allow-same-origin, no allow-top-navigation, no allow-popups, per-request CSP nonce)
// - Gracefully collapses on failure, block, holiday exclusion, compliance hold, or campaign end

import React, { useEffect, useMemo, useState } from 'react';
import { Info, Shield } from 'lucide-react';
import {
  TEMPORARY_AD_PLACEMENTS,
  TEMPORARY_AD_SCHEDULE,
  TemporaryAdPlacementId,
  TemporaryAdUnitId,
  getAdUnitById,
  isBlockedAdRoute,
  selectAdUnitForWidth
} from '../../config/temporaryAdCampaign';
import {
  useTemporaryAdCampaign,
  openTemporaryAdAnnouncement
} from '../../hooks/useTemporaryAdCampaign';
import { useTheme } from '../../context/ThemeContext';
import { SafeBoundary } from '../maintenance/SafeBoundary';

interface TemporaryAdSlotProps {
  placement: TemporaryAdPlacementId;
  className?: string;
  /** Static exact-dimension layout preview used inside the Admin Dashboard (zero external scripts loaded) */
  forceAdminPreview?: boolean;
  /** Optional explicit unit override for static Admin Dashboard size previews */
  previewUnitId?: TemporaryAdUnitId;
}

// Route-scoped guard ensuring at most one live advertisement slot claims a page view
const claimedRouteSlots = new Map<string, string>();

function claimRouteSlot(routeKey: string, placementId: string): boolean {
  const existing = claimedRouteSlots.get(routeKey);
  if (existing && existing !== placementId) return false;
  claimedRouteSlots.set(routeKey, placementId);
  return true;
}

function releaseRouteSlot(routeKey: string, placementId: string): void {
  if (claimedRouteSlots.get(routeKey) === placementId) {
    claimedRouteSlots.delete(routeKey);
  }
}

const TemporaryAdSlotInner: React.FC<TemporaryAdSlotProps> = ({
  placement,
  className = '',
  forceAdminPreview = false,
  previewUnitId
}) => {
  const { evaluation, isAdmin } = useTemporaryAdCampaign();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const [containerEl, setContainerEl] = useState<HTMLElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [isNearViewport, setIsNearViewport] = useState<boolean>(forceAdminPreview);
  const [iframeFailed, setIframeFailed] = useState<boolean>(false);
  const [iframeLoaded, setIframeLoaded] = useState<boolean>(false);
  const [slotClaimed, setSlotClaimed] = useState<boolean>(forceAdminPreview);

  const currentHashPath =
    typeof window !== 'undefined'
      ? (window.location.hash.replace(/^#/, '') || '/').split('?')[0]
      : '/';

  const blockedRoute = !forceAdminPreview && isBlockedAdRoute(currentHashPath);

  // One-ad-per-page-view claim guard (ignored for inline Admin Dashboard static previews)
  useEffect(() => {
    if (forceAdminPreview || blockedRoute) {
      setSlotClaimed(forceAdminPreview);
      return;
    }
    const ok = claimRouteSlot(currentHashPath, placement);
    setSlotClaimed(ok);
    return () => {
      releaseRouteSlot(currentHashPath, placement);
    };
  }, [currentHashPath, placement, forceAdminPreview, blockedRoute]);

  // Measure actual available width cleanly once <aside> mounts (zero distortion, zero horizontal overflow)
  useEffect(() => {
    if (forceAdminPreview && previewUnitId) return;
    if (!containerEl) return;

    const updateWidth = () => {
      const next = Math.floor(containerEl.getBoundingClientRect().width);
      if (next > 0) setContainerWidth(next);
    };

    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(containerEl);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [containerEl, forceAdminPreview, previewUnitId]);

  const showStaticPreview =
    forceAdminPreview ||
    (isAdmin && evaluation.shouldShowInternalPreview && !evaluation.canServeLiveUnits);

  const showLiveSandbox =
    !forceAdminPreview &&
    !blockedRoute &&
    !evaluation.complianceSuspended &&
    !evaluation.isEnded &&
    !evaluation.isHolidayPaused &&
    evaluation.canServeLiveUnits &&
    slotClaimed &&
    !iframeFailed;

  const selectedUnit = useMemo(() => {
    if (forceAdminPreview && previewUnitId) {
      return getAdUnitById(previewUnitId);
    }
    // Use viewport fallback before first ResizeObserver tick only for static preview framing
    const effectiveWidth =
      containerWidth > 0
        ? containerWidth
        : forceAdminPreview && typeof window !== 'undefined'
          ? Math.max(320, window.innerWidth - 96)
          : 0;
    return selectAdUnitForWidth(effectiveWidth, placement, evaluation.enabledUnits);
  }, [containerWidth, placement, evaluation.enabledUnits, forceAdminPreview, previewUnitId]);

  // Lazy-load only when slot approaches the viewport (re-attaches once container mounts and unit resolves)
  useEffect(() => {
    if (forceAdminPreview || isNearViewport || !containerEl || !selectedUnit) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '240px 0px' }
    );
    observer.observe(containerEl);
    return () => observer.disconnect();
  }, [containerEl, selectedUnit, forceAdminPreview, isNearViewport]);

  // Reset load/error flags only when the chosen live unit itself changes
  const activeLiveUnitId = showLiveSandbox && selectedUnit ? selectedUnit.id : null;
  useEffect(() => {
    setIframeLoaded(false);
    setIframeFailed(false);
  }, [activeLiveUnitId]);

  // Collapse cleanly if a live ad iframe never finishes loading (e.g., blocked by content blocker)
  useEffect(() => {
    if (!activeLiveUnitId || !isNearViewport || iframeLoaded || iframeFailed) return;
    const watchdog = window.setTimeout(() => {
      setIframeFailed(true);
    }, 8000);
    return () => window.clearTimeout(watchdog);
  }, [activeLiveUnitId, isNearViewport, iframeLoaded, iframeFailed]);

  if (blockedRoute) return null;
  if (!forceAdminPreview && (evaluation.isEnded || evaluation.complianceSuspended || evaluation.isHolidayPaused)) {
    return null;
  }
  if (!showStaticPreview && !showLiveSandbox) {
    return null;
  }

  // Always keep a zero-height measurement anchor until actual container width is known
  const meta = TEMPORARY_AD_PLACEMENTS.find((p) => p.id === placement);
  const canRenderCard = Boolean(selectedUnit);
  const adStatus = showStaticPreview
    ? 'preview'
    : !selectedUnit
      ? 'pending-measure'
      : !isNearViewport
        ? 'waiting-viewport'
        : iframeLoaded
          ? 'loaded'
          : 'loading';

  const unitSizeClasses =
    selectedUnit?.id === 'leaderboard_728x90'
      ? { cardMax: 'max-w-[760px]', box: 'w-[728px] h-[90px]' }
      : selectedUnit?.id === 'rect_300x250'
        ? { cardMax: 'max-w-[344px]', box: 'w-[300px] h-[250px]' }
        : { cardMax: 'max-w-[352px]', box: 'w-[320px] h-[50px]' };

  return (
    <aside
      ref={setContainerEl}
      aria-label="Advertisement"
      data-ad-placement={placement}
      data-ad-campaign={TEMPORARY_AD_SCHEDULE.campaignId}
      data-ad-unit={selectedUnit?.id || 'pending-measure'}
      data-ad-status={adStatus}
      className={
        canRenderCard
          ? `w-full max-w-full overflow-hidden px-4 sm:px-8 md:px-12 my-6 sm:my-8 ${className}`
          : `w-full max-w-full overflow-hidden h-0 ${className}`
      }
    >
      {selectedUnit && (
        <div
          className={`mx-auto w-full ${unitSizeClasses.cardMax} rounded-xl border px-3 sm:px-4 py-2.5 flex flex-col items-center gap-2 transition-colors ${
            isLight
              ? 'bg-neutral-100/85 border-black/10 text-neutral-800'
              : 'bg-[#0B0E14]/90 border-white/10 text-slate-200'
          }`}
        >
          {/* Clear, unobtrusive Advertisement label & info link */}
          <div className="w-full flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border text-[10px] shrink-0 ${
                  isLight
                    ? 'bg-white border-black/15 text-black/75'
                    : 'bg-white/[0.06] border-white/15 text-slate-300'
                }`}
              >
                Advertisement
              </span>
              {showStaticPreview && (
                <span
                  className={`font-semibold px-1.5 py-0.5 rounded border text-[10px] truncate ${
                    isLight
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-amber-500/12 border-amber-400/30 text-amber-200'
                  }`}
                >
                  Static Preview · {selectedUnit.shortLabel}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={openTemporaryAdAnnouncement}
              className={`inline-flex items-center gap-1 shrink-0 cursor-pointer hover:underline underline-offset-2 ${
                isLight ? 'text-neutral-600 hover:text-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Info className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">About temporary ads</span>
              <span className="sm:hidden">Info</span>
            </button>
          </div>

          {/* Exact fixed-dimension reserved frame (zero distortion, zero overflow) */}
          <div
            className={`relative overflow-hidden rounded-md flex items-center justify-center max-w-full ${unitSizeClasses.box} ${
              isLight ? 'bg-black/[0.03] border border-black/10' : 'bg-black/40 border border-white/[0.08]'
            }`}
          >
            {showStaticPreview ? (
              <div className="w-full h-full px-3 flex flex-col items-center justify-center text-center gap-1 select-none">
                <div className="flex items-center gap-1.5 text-slate-300">
                  <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className={`text-xs font-bold ${isLight ? 'text-black' : 'text-white'}`}>
                    {selectedUnit.width} × {selectedUnit.height}
                  </span>
                </div>
                {selectedUnit.height >= 90 && (
                  <p className={`text-[10px] leading-tight truncate max-w-full ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                    {meta?.label || placement} · Sandboxed iframe (no script loaded)
                  </p>
                )}
                {selectedUnit.height >= 200 && (
                  <p className="text-[10px] font-mono text-slate-500 break-all px-2">
                    key: {selectedUnit.key}
                  </p>
                )}
              </div>
            ) : isNearViewport ? (
              <iframe
                title={`Advertisement ${selectedUnit.shortLabel}`}
                src={`/api/ads/sandbox/${encodeURIComponent(selectedUnit.id)}`}
                width={selectedUnit.width}
                height={selectedUnit.height}
                scrolling="no"
                loading="lazy"
                referrerPolicy="strict-origin"
                sandbox="allow-scripts"
                onLoad={() => setIframeLoaded(true)}
                onError={() => setIframeFailed(true)}
                className={`block border-0 bg-transparent ${unitSizeClasses.box}`}
              />
            ) : null}
          </div>
        </div>
      )}
    </aside>
  );
};

export const TemporaryAdSlot: React.FC<TemporaryAdSlotProps> = (props) => (
  <SafeBoundary isolateOnly componentName={`TemporaryAdSlot:${props.placement}`}>
    <TemporaryAdSlotInner {...props} />
  </SafeBoundary>
);
