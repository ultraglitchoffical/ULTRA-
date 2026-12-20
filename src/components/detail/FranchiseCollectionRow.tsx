// Horizontal "Part of {Collection Name}" Franchise Carousel for Movie Detail Pages
// Fetches verified TMDB collection data, sorts installments chronologically, and hides cleanly when unavailable.

import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Film } from 'lucide-react';
import { api } from '../../services/api';
import { CollectionDetails } from '../../types/index';
import { getOptimizedImageUrl, useBackdropQuality } from '../../utils/performance';
import { smartTvService } from '../../services/smartTvService';

interface FranchiseCollectionRowProps {
  collectionId?: number | null;
  type: 'movie' | 'tv';
  currentItemId: number;
  onNavigate: (path: string) => void;
}

export const FranchiseCollectionRow: React.FC<FranchiseCollectionRowProps> = ({
  collectionId,
  type,
  currentItemId,
  onNavigate
}) => {
  const [collection, setCollection] = useState<CollectionDetails | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const railRef = useRef<HTMLDivElement>(null);
  const { resolvedQuality } = useBackdropQuality();
  const isTvMode = smartTvService.isTvModeActive();

  useEffect(() => {
    if (type !== 'movie' || !collectionId) {
      setCollection(null);
      return;
    }

    let active = true;
    setIsLoading(true);
    api
      .getCollection(collectionId)
      .then((data) => {
        if (!active) return;
        if (data && data.name && Array.isArray(data.parts) && data.parts.length > 1) {
          setCollection(data);
        } else {
          setCollection(null);
        }
      })
      .catch(() => {
        if (active) setCollection(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [collectionId, type]);

  if (type !== 'movie' || !collectionId) return null;

  if (isLoading) {
    return (
      <div className="space-y-4 pt-6 border-t border-white/10">
        <div className="h-6 w-64 rounded-lg bg-white/[0.06] animate-pulse" />
        <div className="flex items-stretch gap-4 overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="w-[156px] sm:w-[178px] md:w-[196px] aspect-[2/3] rounded-xl bg-white/[0.05] animate-pulse shrink-0"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!collection || !collection.name || !collection.parts || collection.parts.length <= 1) {
    return null;
  }

  const heading = collection.name.toLowerCase().startsWith('part of ')
    ? collection.name
    : `Part of ${collection.name}`;

  const sortedParts = [...collection.parts].sort((a, b) => {
    const da = a.releaseDate || '';
    const db = b.releaseDate || '';
    if (!da && !db) return a.id - b.id;
    if (!da) return 1;
    if (!db) return -1;
    return da.localeCompare(db);
  });

  return (
    <section
      data-tv-group="rail"
      data-tv-rail-id={`detail-collection-${collection.id}`}
      className="space-y-4 pt-6 border-t border-white/10"
    >
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
          {heading}
        </h3>
        <span className="text-xs font-medium text-white/55 tabular-nums">
          {sortedParts.length} films
        </span>
      </div>

      <div className="relative group/rail">
        <button
          type="button"
          data-tv-skip="true"
          tabIndex={isTvMode ? -1 : 0}
          onClick={() => railRef.current?.scrollBy({ left: -380, behavior: 'smooth' })}
          aria-label="Scroll collection left"
          className="hidden md:flex absolute -left-3 top-[40%] -translate-y-1/2 w-9 h-9 rounded-full bg-black/80 hover:bg-black text-white border border-white/15 shadow-2xl items-center justify-center z-30 opacity-0 group-hover/rail:opacity-100 transition-opacity cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <button
          type="button"
          data-tv-skip="true"
          tabIndex={isTvMode ? -1 : 0}
          onClick={() => railRef.current?.scrollBy({ left: 380, behavior: 'smooth' })}
          aria-label="Scroll collection right"
          className="hidden md:flex absolute -right-3 top-[40%] -translate-y-1/2 w-9 h-9 rounded-full bg-black/80 hover:bg-black text-white border border-white/15 shadow-2xl items-center justify-center z-30 opacity-0 group-hover/rail:opacity-100 transition-opacity cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        <div
          ref={railRef}
          role="region"
          aria-label={heading}
          className="flex items-stretch gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2 pt-1 snap-x scroll-smooth"
        >
          {sortedParts.map((part) => {
            const isCurrent = part.id === currentItemId;
            const posterSrc = part.posterPath
              ? getOptimizedImageUrl(part.posterPath, 'poster', resolvedQuality)
              : '';
            const releaseYear = part.releaseDate ? part.releaseDate.slice(0, 4) : '';

            return (
              <button
                key={`collection-part-${part.id}`}
                type="button"
                data-tv-card="true"
                data-tv-focus-key={`collection-part-${part.id}`}
                onClick={() => onNavigate(`/movie/${part.id}`)}
                className="group w-[150px] sm:w-[176px] md:w-[192px] shrink-0 text-left snap-start cursor-pointer focus-visible:outline-none"
              >
                <div
                  className={`aspect-[2/3] w-full rounded-xl overflow-hidden bg-white/[0.04] border transition-all duration-200 relative shadow-lg ${
                    isCurrent
                      ? 'border-white ring-1 ring-white/60'
                      : 'border-white/[0.08] group-hover:border-white/30 group-hover:scale-[1.02]'
                  }`}
                >
                  {posterSrc ? (
                    <img
                      src={posterSrc}
                      alt={part.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-white/[0.05] to-black/60">
                      <Film className="w-6 h-6 text-white/30 mb-2" />
                      <span className="text-xs font-medium text-white/65 line-clamp-3">
                        {part.title}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/65 via-transparent to-transparent pointer-events-none" />
                </div>

                <div className="mt-2.5 space-y-0.5 px-0.5">
                  <p className="text-xs sm:text-sm font-semibold text-white/95 truncate group-hover:text-white">
                    {part.title}
                  </p>
                  <p className="text-[11px] text-white/50">
                    {releaseYear || 'Release TBA'}
                    {isCurrent ? ' · Viewing' : ''}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
