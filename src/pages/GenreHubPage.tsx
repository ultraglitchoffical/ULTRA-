// ULTRA+ Genre Hub & Categories Explorer

import React, { useState, useEffect } from 'react';
import {
  Film,
  Sparkles,
  Zap,
  Flame,
  Shield,
  Heart,
  Skull,
  Ghost,
  Compass,
  Laugh,
  Search,
  ArrowRight
} from 'lucide-react';
import { Genre, ContentItem } from '../types/index';
import { api } from '../services/api';
import { ContentRow } from '../components/carousels/ContentRow';
import { CardSkeleton } from '../components/ui/RatingBadge';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';

const genreGradients: Record<number, string> = {
  28: 'from-white to-white', // Action
  12: 'from-white to-white', // Adventure
  16: 'from-white to-white', // Animation
  35: 'from-white to-white', // Comedy
  80: 'from-slate-700 to-zinc-900', // Crime
  99: 'from-white to-white', // Documentary
  18: 'from-white to-slate-900', // Drama
  10751: 'from-white to-white', // Family
  14: 'from-violet-600 to-fuchsia-900', // Fantasy
  36: 'from-white to-stone-900', // History
  27: 'from-white to-black', // Horror
  10402: 'from-white to-white', // Music
  9648: 'from-white to-slate-900', // Mystery
  10749: 'from-white to-white', // Romance
  878: 'from-white to-white', // Science Fiction
  53: 'from-white to-slate-950', // Thriller
  10752: 'from-stone-700 to-zinc-900', // War
  37: 'from-white to-white', // Western
};

export const GenreHubPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const [genres, setGenres] = useState<Genre[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<Genre | null>(null);

  usePageSEO({
    title: selectedGenre ? `${selectedGenre.name} Movies & TV Series | ULTRA+` : 'Browse Genres — Action, Sci-Fi, Drama & More | ULTRA+',
    description: `Explore the top ${selectedGenre ? selectedGenre.name : 'cinematic'} movies and series in the ULTRA+ genre collections with TMDB metadata intelligence.`,
    path: selectedGenre ? `/genres/${selectedGenre.name.toLowerCase().replace(/\s+/g, '-')}` : '/genres',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Genres', path: '/genres' },
      ...(selectedGenre ? [{ name: selectedGenre.name, path: `/genres/${selectedGenre.name.toLowerCase().replace(/\s+/g, '-')}` }] : [])
    ]
  });
  const [genreItems, setGenreItems] = useState<ContentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenreLoading, setIsGenreLoading] = useState(false);

  const { filteredItems: filteredGenreItems, isCheckingPolicy } = usePolicyFilteredItems(genreItems, !isGenreLoading);

  const genreGridNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: genres.length,
    loop: true
  });

  useEffect(() => {
    api.getGenres().then((data) => {
      setGenres(data);
      if (data.length > 0) {
        setSelectedGenre(data[0]);
      }
      setIsLoading(false);
    }).catch(() => {
      setIsLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!selectedGenre) return;
    let isMounted = true;
    setIsGenreLoading(true);
    api.discover({ genreId: selectedGenre.id, sortBy: 'popularity.desc' })
      .then((items) => {
        if (isMounted) setGenreItems(items);
      })
      .finally(() => {
        if (isMounted) setIsGenreLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedGenre?.id]);

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-6 max-w-7xl mx-auto space-y-10">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-white text-xs font-bold uppercase tracking-wider mb-1">
          <Compass className="w-4 h-4 text-white" />
          <span>Catalog Taxonomy</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          Browse by Cinematic Genre
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          Explore curated collections categorized across 18 distinct cinematic genres and television formats.
        </p>
      </div>

      {/* Genre Grid Tiles */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-slate-900/60 animate-pulse" />
          ))}
        </div>
      ) : (
        <div
          ref={genreGridNav.containerRef}
          {...genreGridNav.containerProps}
          role="listbox"
          aria-label="Cinematic genres"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3"
        >
          {genres.map((genre, index) => {
            const isSelected = selectedGenre?.id === genre.id;
            const gradient = genreGradients[genre.id] || 'from-white to-slate-900';

            return (
              <button
                key={genre.id}
                role="option"
                aria-selected={isSelected}
                {...genreGridNav.getItemProps(index)}
                onClick={() => setSelectedGenre(genre)}
                className={`relative h-28 rounded-2xl overflow-hidden p-4 flex flex-col justify-between text-left transition-all duration-200 shadow-lg hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  isSelected ? 'ring-2 ring-white scale-105 shadow-white/20' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className={`absolute inset-0 bg-gradient-to-br ${gradient}`} />
                <div className="absolute inset-0 bg-black/25" />

                <div className="relative z-10 flex items-center justify-between">
                  <Film className="w-4 h-4 text-white/80" />
                  {isSelected && (
                    <span className="w-2 h-2 rounded-full bg-white shadow-md animate-ping" />
                  )}
                </div>

                <div className="relative z-10">
                  <h3 className="text-sm font-extrabold text-white leading-tight drop-shadow">
                    {genre.name}
                  </h3>
                  <span className="text-[10px] text-white/80 font-medium">Explore &rarr;</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Curated Genre Row Section */}
      {selectedGenre && (
        <div className="space-y-4 pt-4 border-t border-slate-800">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
                <span>Featured {selectedGenre.name} Titles</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Top rated and most viewed {selectedGenre.name.toLowerCase()} releases
              </p>
            </div>

            <button
              onClick={() => onNavigate(`/discover?genreId=${selectedGenre.id}`)}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <span>View All {selectedGenre.name}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {isGenreLoading || isCheckingPolicy ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : (
            <ContentRow
              title=""
              items={filteredGenreItems}
              variant="poster"
              onNavigate={onNavigate}
            />
          )}
        </div>
      )}
    </div>
  );
};
