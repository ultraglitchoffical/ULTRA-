// ULTRA+ AFK Mode — Full-Viewport Overlay & Preview Host
// Renders Movie & TV Carousel, ULTRA+ Originals, Clock presets, approved Community screensavers,
// and personal IndexedDB backdrops with shuffle rotation, transitions, and effortless exit.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X, Shuffle } from 'lucide-react';
import { useAfk } from '../../context/AfkContext';
import { useUserData } from '../../context/UserDataContext';
import {
  afkCommunityApi,
  isClockScreensaverId
} from '../../services/afk/afkCatalog';
import { getPersonalScreensaverBlobUrl } from '../../services/afk/afkStorageService';
import type { CommunityScreensaver } from '../../types/afk';
import { AfkMovieCarousel } from './AfkMovieCarousel';
import { AfkOriginalRenderer } from './AfkOriginalRenderer';
import { AfkClockDisplay } from './AfkClockDisplay';

interface AfkOverlayProps {
  onNavigate: (path: string) => void;
  forceActive?: boolean;
  onForceExit?: () => void;
}

const CommunityOrPersonalBackdrop: React.FC<{
  id: string;
  communityItems: CommunityScreensaver[];
}> = ({ id, communityItems }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const isPersonal = id.startsWith('pers_');
  const community = !isPersonal ? communityItems.find((c) => c.id === id) : undefined;

  useEffect(() => {
    if (!isPersonal) {
      setBlobUrl(null);
      return;
    }
    let active = true;
    let allocatedUrl: string | null = null;
    getPersonalScreensaverBlobUrl(id).then((url) => {
      if (!active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      allocatedUrl = url;
      setBlobUrl(url);
    });
    return () => {
      active = false;
      if (allocatedUrl) URL.revokeObjectURL(allocatedUrl);
    };
  }, [id, isPersonal]);

  if (isPersonal) {
    return (
      <div className="w-full h-full bg-[#060709] relative">
        {blobUrl && (
          <img
            src={blobUrl}
            alt="Personal screensaver"
            className="w-full h-full object-cover"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-black/25" />
      </div>
    );
  }

  if (community) {
    return (
      <div className="w-full h-full bg-[#060709] relative">
        {community.mediaType === 'video' ? (
          <video
            src={community.mediaUrl}
            muted
            loop
            autoPlay
            playsInline
            preload="metadata"
            className="w-full h-full object-cover"
          />
        ) : (
          <img
            src={community.mediaUrl}
            alt={community.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
        <div className="pointer-events-none fixed bottom-6 left-6 sm:bottom-10 sm:left-12 text-xs text-white/65">
          <span className="font-semibold text-white/85">{community.title}</span>
          <span className="mx-1.5">·</span>
          <span>by {community.creatorName}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-[#060709] flex items-center justify-center text-white/60 text-sm">
      Loading screensaver…
    </div>
  );
};

export const AfkOverlay: React.FC<AfkOverlayProps> = ({
  onNavigate,
  forceActive = false,
  onForceExit
}) => {
  const {
    settings,
    isAfkActive,
    isPreviewActive,
    previewScreensaverId,
    previewShuffleMode,
    exitAfk,
    closePreview
  } = useAfk();
  const { preferences } = useUserData();
  const systemReduced = useReducedMotion();
  const reducedMotion = Boolean(systemReduced || preferences.reducedMotion);

  const visible = forceActive || isAfkActive || isPreviewActive;
  const isShuffleActive =
    visible && (previewShuffleMode || (!isPreviewActive && settings.shuffleEnabled && settings.shuffleIds.length > 1));

  const [communityItems, setCommunityItems] = useState<CommunityScreensaver[]>([]);
  const [shuffleIndex, setShuffleIndex] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(false);

  const activatedAtRef = useRef<number>(Date.now());
  const startPointerRef = useRef<{ x: number; y: number } | null>(null);
  const hideControlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (forceActive && onForceExit) {
      onForceExit();
      return;
    }
    if (isPreviewActive && !isAfkActive) {
      closePreview();
      return;
    }
    exitAfk();
  }, [forceActive, onForceExit, isPreviewActive, isAfkActive, closePreview, exitAfk]);

  // Build shuffle rotation queue without repeating back-to-back
  const shuffleQueue = useMemo(() => {
    const base = settings.shuffleIds.filter(Boolean);
    if (base.length <= 1) return base.length ? base : ['movie-tv-carousel'];
    const arr = [...base];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [settings.shuffleIds, visible]);

  useEffect(() => {
    if (!visible) return;
    activatedAtRef.current = Date.now();
    startPointerRef.current = null;
    setShuffleIndex(0);
    setControlsVisible(isPreviewActive || forceActive);

    if (isShuffleActive || settings.activeScreensaverId.startsWith('css_') || (previewScreensaverId || '').startsWith('css_')) {
      afkCommunityApi
        .listApproved()
        .then((res) => setCommunityItems(res.items || []))
        .catch(() => setCommunityItems([]));
    }
  }, [visible, isPreviewActive, forceActive, isShuffleActive, settings.activeScreensaverId, previewScreensaverId]);

  // Rotate screensavers when Shuffle is enabled
  useEffect(() => {
    if (!visible || !isShuffleActive || shuffleQueue.length <= 1) return;
    const ms = Math.max(2, settings.shuffleDurationMinutes) * 60 * 1000;
    const timer = setInterval(() => {
      setShuffleIndex((prev) => (prev + 1) % shuffleQueue.length);
    }, ms);
    return () => clearInterval(timer);
  }, [visible, isShuffleActive, shuffleQueue.length, settings.shuffleDurationMinutes]);

  const currentId = isShuffleActive
    ? shuffleQueue[shuffleIndex] || 'movie-tv-carousel'
    : previewScreensaverId || settings.activeScreensaverId || 'movie-tv-carousel';

  const revealControlsBriefly = useCallback(() => {
    setControlsVisible(true);
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
    hideControlsTimerRef.current = setTimeout(() => {
      setControlsVisible(false);
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
    };
  }, []);

  // Keyboard & TV remote exit (carousel handles ArrowLeft/Right/Space inside itself)
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (Date.now() - activatedAtRef.current < 350) return;
      if (currentId === 'movie-tv-carousel' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === ' ')) {
        revealControlsBriefly();
        return;
      }
      e.preventDefault();
      dismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, currentId, dismiss, revealControlsBriefly]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (Date.now() - activatedAtRef.current < 400) return;
    if (!startPointerRef.current) {
      startPointerRef.current = { x: e.clientX, y: e.clientY };
      return;
    }
    const delta =
      Math.abs(e.clientX - startPointerRef.current.x) +
      Math.abs(e.clientY - startPointerRef.current.y);
    if (delta > 16) {
      if (isPreviewActive || forceActive) {
        revealControlsBriefly();
      } else {
        dismiss();
      }
    }
  };

  const handleBackgroundClick = () => {
    if (Date.now() - activatedAtRef.current < 350) return;
    dismiss();
  };

  const handleExploreTitle = useCallback(
    (path: string) => {
      dismiss();
      onNavigate(path);
    },
    [dismiss, onNavigate]
  );

  const clockPresetStyle = isClockScreensaverId(currentId);
  const isCommunityOrPersonal = currentId.startsWith('css_') || currentId.startsWith('pers_');
  const isOriginal = currentId.startsWith('orig-');

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="ULTRA+ AFK Screensaver"
          data-afk-overlay="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.15 : 0.45, ease: 'easeOut' }}
          onPointerMove={handlePointerMove}
          onClick={handleBackgroundClick}
          onTouchStart={() => {
            if (isPreviewActive || forceActive) {
              revealControlsBriefly();
            } else if (Date.now() - activatedAtRef.current >= 350) {
              dismiss();
            }
          }}
          className="fixed inset-0 z-[10050] bg-[#060709] text-white overflow-hidden select-none"
        >
          {/* Active Screensaver Content */}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentId}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.2 : 0.7 }}
              className="absolute inset-0"
            >
              {currentId === 'movie-tv-carousel' ? (
                <AfkMovieCarousel
                  settings={settings}
                  reducedMotion={reducedMotion}
                  controlsVisible={controlsVisible}
                  onExploreTitle={handleExploreTitle}
                  onInteraction={revealControlsBriefly}
                />
              ) : clockPresetStyle ? (
                <AfkClockDisplay
                  settings={settings.clockOverlay}
                  mode="fullscreen"
                  overrideStyle={clockPresetStyle}
                />
              ) : isOriginal ? (
                <AfkOriginalRenderer
                  id={currentId}
                  intensity={settings.animationIntensity}
                  reducedMotion={reducedMotion}
                />
              ) : isCommunityOrPersonal ? (
                <CommunityOrPersonalBackdrop id={currentId} communityItems={communityItems} />
              ) : (
                <AfkMovieCarousel
                  settings={settings}
                  reducedMotion={reducedMotion}
                  controlsVisible={controlsVisible}
                  onExploreTitle={handleExploreTitle}
                  onInteraction={revealControlsBriefly}
                />
              )}
            </motion.div>
          </AnimatePresence>

          {/* Optional Clock Overlay over ANY non-clock screensaver */}
          {!clockPresetStyle && settings.clockOverlay.enabled && (
            <AfkClockDisplay settings={settings.clockOverlay} mode="overlay" />
          )}

          {/* Subtle Top Exit / Preview Banner */}
          <div
            className={`fixed top-5 left-5 sm:top-8 sm:left-10 z-40 flex items-center gap-2 transition-opacity duration-300 ${
              isPreviewActive || forceActive || controlsVisible
                ? 'opacity-100 pointer-events-auto'
                : 'opacity-0 pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dismiss();
              }}
              aria-label="Exit AFK Mode"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-black/55 hover:bg-black/75 border border-white/15 backdrop-blur-md text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isPreviewActive ? 'Exit Preview' : 'Exit AFK Mode'}</span>
            </button>

            {isShuffleActive && (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/45 border border-white/10 backdrop-blur-md text-[11px] text-white/75">
                <Shuffle className="w-3 h-3" />
                <span>
                  Shuffle {shuffleIndex + 1}/{shuffleQueue.length}
                </span>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
