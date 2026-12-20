// ULTRA+ 2.0 TV Idle Mode & Discovery Screensaver
// High-definition artwork showcase, ambient discovery, clock, keyboard navigation, and direct playback.

import React, { useState, useEffect, useCallback } from 'react';
import { Play, X, Star, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { api } from '../services/api';
import { ContentItem } from '../types';
import { getWatchPath, getContentDetailPath } from '../utils/mediaUrl';
import { getOptimizedImageUrl, useBackdropQuality } from '../utils/performance';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';

export const ScreensaverPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { resolvedQuality } = useBackdropQuality();
  const [rawItems, setRawItems] = useState<ContentItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [time, setTime] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  const { filteredItems: items, isCheckingPolicy } = usePolicyFilteredItems(rawItems, rawItems.length > 0);

  useEffect(() => {
    const updateClock = () => {
      const next = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setTime((prev) => (prev === next ? prev : next));
    };
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const loadScreensaverItems = async () => {
      try {
        const data = await api.getTrending('all');
        if (!active) return;
        const valid = (Array.isArray(data) ? data : []).filter((d) => d.backdropPath);
        setRawItems(valid);
      } catch (err) {
        console.error('Failed to load screensaver content:', err);
      }
    };
    void loadScreensaverItems();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setCurrentIndex((prev) => (items.length > 0 && prev < items.length ? prev : 0));
  }, [items.length]);

  const nextSlide = useCallback(() => {
    setCurrentIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0));
  }, [items.length]);

  const prevSlide = useCallback(() => {
    setCurrentIndex((prev) => (items.length > 0 ? (prev - 1 + items.length) % items.length : 0));
  }, [items.length]);

  useEffect(() => {
    if (items.length <= 1) return;
    const interval = setInterval(nextSlide, 12000);
    return () => clearInterval(interval);
  }, [items.length, nextSlide]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onNavigate('/');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nextSlide();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prevSlide();
      } else if (e.key === 'Enter' || e.key === ' ') {
        const current = items[currentIndex];
        if (current) {
          e.preventDefault();
          onNavigate(getWatchPath(current));
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onNavigate, nextSlide, prevSlide, items, currentIndex]);

  const currentItem = !isCheckingPolicy ? items[currentIndex] : undefined;

  if (!currentItem) {
    return (
      <div className="fixed inset-0 z-[9999] bg-black flex flex-col items-center justify-center gap-4 text-xs text-white/70 font-mono">
        <div className="w-7 h-7 border-2 border-white/20 border-t-white rounded-full animate-spin" />
        <span>Loading ambient showcase...</span>
        <div data-tv-zone="screensaver-loading">
          <button
            onClick={() => onNavigate('/')}
            className="px-4 py-2 rounded-lg border border-white/20 text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            Back to Browse
          </button>
        </div>
      </div>
    );
  }

  const backdropSrc = getOptimizedImageUrl(currentItem.backdropPath, 'hero', resolvedQuality);

  return (
    <div
      onClick={() => onNavigate('/')}
      className="fixed inset-0 z-[9999] bg-black overflow-hidden flex flex-col justify-between p-6 sm:p-14 select-none cursor-pointer"
    >
      {/* Background Artwork */}
      <div className="absolute inset-0 z-0">
        {backdropSrc && (
          <img
            key={currentItem.id}
            src={backdropSrc}
            alt={currentItem.title}
            className="w-full h-full object-cover opacity-65 transition-opacity duration-1000"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/65" />
      </div>

      {/* Top Bar: Time & Controls */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="text-xs font-semibold tracking-widest text-white/70 uppercase">
          ULTRA+ Ambient Showcase
        </div>

        <div data-tv-zone="screensaver-topbar" className="flex items-center gap-4">
          <div className="text-2xl sm:text-4xl font-extrabold text-white font-mono tabular-nums tracking-tight">
            {time}
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onNavigate('/');
            }}
            className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-white transition-colors cursor-pointer"
            aria-label="Exit screensaver"
            title="Exit screensaver (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Bottom Metadata & Controls */}
      <div className="relative z-10 max-w-4xl space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-white/85">
          <span>{currentItem.type === 'movie' ? 'Feature Film' : 'TV Series'}</span>
          {currentItem.releaseDate && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{new Date(currentItem.releaseDate).getFullYear()}</span>
            </>
          )}
          {currentItem.rating > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-400 tabular-nums">
                <Star className="w-3.5 h-3.5 fill-current" />
                {currentItem.rating.toFixed(1)}
              </span>
            </>
          )}
        </div>

        <h1 className="text-3xl sm:text-6xl font-black text-white tracking-tight drop-shadow-2xl max-w-3xl">
          {currentItem.title}
        </h1>

        {currentItem.overview && (
          <p className="text-sm sm:text-base text-white/80 line-clamp-2 max-w-2xl font-normal leading-relaxed">
            {currentItem.overview}
          </p>
        )}

        <div data-tv-zone="screensaver-controls" className="pt-2 flex flex-wrap items-center gap-3">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onNavigate(getWatchPath(currentItem));
            }}
            className="px-6 py-3 rounded-xl bg-white text-black text-sm font-bold hover:bg-white/90 active:scale-95 transition-all flex items-center gap-2 shadow-xl cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play Now</span>
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              onNavigate(getContentDetailPath(currentItem));
            }}
            className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold backdrop-blur-md transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Info className="w-4 h-4" />
            <span>Details</span>
          </button>

          <div className="flex items-center gap-1 ml-auto sm:ml-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                prevSlide();
              }}
              aria-label="Previous title"
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                nextSlide();
              }}
              aria-label="Next title"
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="text-xs text-white/55 font-mono">
          Press Esc or click background to exit · Arrow keys to browse spotlight ({currentIndex + 1}/{items.length})
        </p>
      </div>
    </div>
  );
};
