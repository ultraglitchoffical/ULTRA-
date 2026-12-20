// ULTRA+ Popular Anime Characters Rail (Jikan /top/characters)
// Styled seamlessly alongside ContentRow carousels with pagination and detail modal.

import React, { useState, useRef } from 'react';
import { ChevronLeft, ChevronRight, Heart, Users, X, ExternalLink } from 'lucide-react';
import type { JikanTopCharacter } from '../../types/jikan';
import { useTheme } from '../../context/ThemeContext';
import { useArrowNavigation } from '../../hooks/useArrowNavigation';

interface JikanCharacterRailProps {
  characters: JikanTopCharacter[];
  isLoading: boolean;
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
}

export const JikanCharacterRail: React.FC<JikanCharacterRailProps> = ({
  characters,
  isLoading,
  hasMore,
  isLoadingMore,
  onLoadMore
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [selectedCharacter, setSelectedCharacter] = useState<JikanTopCharacter | null>(null);
  const trackScrollRef = useRef<HTMLDivElement | null>(null);

  const {
    containerRef,
    containerProps,
    getItemTabIndex
  } = useArrowNavigation<HTMLDivElement>({
    orientation: 'horizontal',
    itemCount: characters.length,
    rovingTabIndex: false
  });

  const setMergedRef = (el: HTMLDivElement | null) => {
    trackScrollRef.current = el;
    (containerRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
  };

  const handleScroll = (direction: 'left' | 'right') => {
    const el = trackScrollRef.current;
    if (!el) return;
    const delta = el.clientWidth * 0.75;
    el.scrollTo({
      left: direction === 'left' ? el.scrollLeft - delta : el.scrollLeft + delta,
      behavior: 'smooth'
    });
  };

  if (!isLoading && characters.length === 0) return null;

  return (
    <section
      data-tv-group="rail"
      data-tv-rail-id="anime-popular-characters"
      className="relative my-7 sm:my-9 px-4 sm:px-8 md:px-12 group/row cv-auto"
    >
      <div className="flex items-end justify-between gap-3 mb-3.5 sm:mb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`w-1.5 h-4.5 rounded-full shrink-0 ${
              isLight
                ? 'bg-black'
                : 'bg-gradient-to-b from-white to-white shadow-[0_0_8px_rgba(255,255,255,0.6)]'
            }`} />
            <h3 className={`text-lg sm:text-xl md:text-2xl font-black tracking-tight truncate ${
              isLight ? 'text-black' : 'text-white'
            }`}>
              Popular Anime Characters
            </h3>
          </div>
          <p className={`text-xs sm:text-sm mt-0.5 ml-3.5 font-normal truncate ${
            isLight ? 'text-black/75' : 'text-slate-400'
          }`}>
            Most favorited characters across MyAnimeList
          </p>
        </div>

        {hasMore && (
          <button
            type="button"
            data-tv-skip="true"
            disabled={isLoadingMore}
            onClick={onLoadMore}
            className={`text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all px-3 py-1.5 rounded-xl active:scale-[0.97] border cursor-pointer disabled:opacity-60 shrink-0 ${
              isLight
                ? 'bg-black/[0.04] hover:bg-black/[0.09] border-black/15 text-black'
                : 'text-white bg-white/10 hover:bg-white/20 border-white/20'
            }`}
          >
            {isLoadingMore ? 'Loading…' : 'Load More'}
          </button>
        )}
      </div>

      <button
        type="button"
        data-tv-skip="true"
        onClick={() => handleScroll('left')}
        aria-label="Scroll characters left"
        className={`absolute left-2 sm:left-4 top-[56%] -translate-y-1/2 z-20 w-10 h-10 rounded-full flex items-center justify-center opacity-0 group-hover/row:opacity-100 transition-all duration-300 shadow-2xl backdrop-blur-xl hidden sm:flex cursor-pointer active:scale-95 ${
          isLight
            ? 'bg-white/95 hover:bg-white border border-black/15 text-black'
            : 'glossy-button-secondary text-white'
        }`}
      >
        <ChevronLeft className={`w-5 h-5 ${isLight ? 'text-black' : 'text-slate-200'}`} />
      </button>

      <button
        type="button"
        data-tv-skip="true"
        onClick={() => handleScroll('right')}
        aria-label="Scroll characters right"
        className={`absolute right-2 sm:right-4 top-[56%] -translate-y-1/2 z-20 w-10 h-10 rounded-full flex items-center justify-center opacity-0 group-hover/row:opacity-100 transition-all duration-300 shadow-2xl backdrop-blur-xl hidden sm:flex cursor-pointer active:scale-95 ${
          isLight
            ? 'bg-white/95 hover:bg-white border border-black/15 text-black'
            : 'glossy-button-secondary text-white'
        }`}
      >
        <ChevronRight className={`w-5 h-5 ${isLight ? 'text-black' : 'text-slate-200'}`} />
      </button>

      {isLoading && characters.length === 0 ? (
        <div className="flex gap-2.5 sm:gap-4 overflow-hidden">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="shrink-0 w-[130px] sm:w-[165px] md:w-[195px] aspect-[2/3] rounded-[18px] bg-white/10 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div
          ref={setMergedRef}
          {...containerProps}
          className="flex overflow-x-auto no-scrollbar touch-scroll py-2 sm:py-3 -my-2 sm:-my-3 px-1 -mx-1 gap-2.5 sm:gap-4"
          role="region"
          aria-label="Popular Anime Characters"
        >
          {characters.map((char, index) => {
            const img = char.images?.webp?.image_url || char.images?.jpg?.image_url || '';
            return (
              <div key={`${char.mal_id}-${index}`} className="shrink-0 w-[130px] sm:w-[165px] md:w-[195px] lg:w-[210px]">
                <button
                  type="button"
                  data-arrow-item="true"
                  tabIndex={getItemTabIndex(index)}
                  onClick={() => setSelectedCharacter(char)}
                  className={`group/card relative w-full aspect-[2/3] rounded-[18px] sm:rounded-[20px] overflow-hidden border text-left cursor-pointer transition-all duration-200 hover:-translate-y-1 hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 ${
                    isLight
                      ? 'bg-white border-black/10 hover:border-black/30 focus-visible:ring-black shadow-md'
                      : 'bg-[#0A0D14] border-white/10 hover:border-white/30 focus-visible:ring-white shadow-xl'
                  }`}
                >
                  {img ? (
                    <img
                      src={img}
                      alt={char.name}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover/card:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-900">
                      <Users className="w-8 h-8 text-slate-500" />
                    </div>
                  )}

                  <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/95 via-black/75 to-transparent">
                    <p className="text-xs sm:text-sm font-extrabold text-white truncate">{char.name}</p>
                    <p className="text-[11px] font-semibold text-rose-300 flex items-center gap-1 mt-0.5">
                      <Heart className="w-3 h-3 fill-current" />
                      <span>{char.favorites.toLocaleString()}</span>
                    </p>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {selectedCharacter && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setSelectedCharacter(null)}
          role="dialog"
          aria-modal="true"
          aria-label={selectedCharacter.name}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border p-5 sm:p-6 shadow-2xl ${
              isLight ? 'bg-white text-black border-black/15' : 'bg-[#0C0F16]/95 text-white border-white/15'
            }`}
          >
            <button
              type="button"
              onClick={() => setSelectedCharacter(null)}
              aria-label="Close character profile"
              className={`absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center border cursor-pointer ${
                isLight ? 'bg-black/5 hover:bg-black/10 border-black/15' : 'bg-white/10 hover:bg-white/20 border-white/15'
              }`}
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex gap-4 items-start">
              {(selectedCharacter.images?.webp?.image_url || selectedCharacter.images?.jpg?.image_url) && (
                <img
                  src={selectedCharacter.images?.webp?.image_url || selectedCharacter.images?.jpg?.image_url || ''}
                  alt={selectedCharacter.name}
                  referrerPolicy="no-referrer"
                  className="w-24 sm:w-28 aspect-[2/3] rounded-xl object-cover border border-white/15 shrink-0"
                />
              )}
              <div className="min-w-0 pr-6 space-y-1.5">
                <h4 className="text-lg sm:text-xl font-black">{selectedCharacter.name}</h4>
                {selectedCharacter.name_kanji && (
                  <p className={`text-xs ${isLight ? 'text-black/60' : 'text-slate-400'}`}>
                    {selectedCharacter.name_kanji}
                  </p>
                )}
                <p className="text-xs font-bold text-rose-400 inline-flex items-center gap-1">
                  <Heart className="w-3.5 h-3.5 fill-current" />
                  {selectedCharacter.favorites.toLocaleString()} MyAnimeList Favorites
                </p>
                {selectedCharacter.nicknames && selectedCharacter.nicknames.length > 0 && (
                  <p className={`text-xs ${isLight ? 'text-black/75' : 'text-slate-300'}`}>
                    Also known as: {selectedCharacter.nicknames.slice(0, 4).join(', ')}
                  </p>
                )}
                <div className="pt-1">
                  <a
                    href={selectedCharacter.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1 text-xs font-semibold underline ${
                      isLight ? 'text-black' : 'text-indigo-300'
                    }`}
                  >
                    View on MyAnimeList <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>

            {selectedCharacter.about && (
              <p className={`mt-4 text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                isLight ? 'text-black/80' : 'text-slate-300'
              }`}>
                {selectedCharacter.about}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
