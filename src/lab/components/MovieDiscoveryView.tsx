import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Play,
  Search,
  Star
} from 'lucide-react';
import {
  buildCinezoTestUrl,
  LabMovieItem,
  LabProviderId,
  VerificationRecord
} from '../types';
import { StatusBadge } from './StatusBadge';

export type DiscoveryFeed = 'trending' | 'popular' | 'top_rated' | 'now_playing' | 'upcoming';

interface MovieDiscoveryViewProps {
  feed: DiscoveryFeed;
  onFeedChange: (feed: DiscoveryFeed) => void;
  genres: { id: number; name: string }[];
  selectedGenreId: number | undefined;
  onGenreChange: (genreId: number | undefined) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  movies: LabMovieItem[];
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  isLoading: boolean;
  tmdbConfigured: boolean;
  recordsByMovie: Map<number, VerificationRecord[]>;
  onOpenTestModal: (movie: LabMovieItem, provider?: LabProviderId) => void;
}

const FEEDS: { id: DiscoveryFeed; label: string }[] = [
  { id: 'trending', label: 'Trending' },
  { id: 'popular', label: 'Popular' },
  { id: 'top_rated', label: 'Top Rated' },
  { id: 'now_playing', label: 'Now Playing' },
  { id: 'upcoming', label: 'Upcoming' }
];

export const MovieDiscoveryView: React.FC<MovieDiscoveryViewProps> = ({
  feed,
  onFeedChange,
  genres,
  selectedGenreId,
  onGenreChange,
  searchQuery,
  onSearchQueryChange,
  movies,
  page,
  totalPages,
  onPageChange,
  isLoading,
  tmdbConfigured,
  recordsByMovie,
  onOpenTestModal
}) => {
  return (
    <div className="space-y-5">
      {!tmdbConfigured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          TMDB credentials are not currently set in server environment variables; showing built-in fallback catalog. Configure <span className="font-mono-code">TMDB_API_KEY</span> or <span className="font-mono-code">TMDB_READ_ACCESS_TOKEN</span> on the server for live TMDB feeds.
        </div>
      )}

      {/* Feed Tabs + Search & Genre Filter */}
      <div className="rounded-xl border border-white/10 bg-[#0D0F18] p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {FEEDS.map((item) => {
              const active = feed === item.id && !searchQuery.trim();
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onFeedChange(item.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-sm'
                      : 'bg-[#141726] text-zinc-400 hover:text-zinc-200 border border-white/8'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative min-w-[230px]">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Search TMDB movie title..."
                className="w-full rounded-lg border border-white/12 bg-[#141726] pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500"
              />
            </div>

            <select
              value={selectedGenreId ?? ''}
              onChange={(e) => onGenreChange(e.target.value ? Number(e.target.value) : undefined)}
              disabled={Boolean(searchQuery.trim())}
              aria-label="Filter by movie genre"
              className="rounded-lg border border-white/12 bg-[#141726] px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500 disabled:opacity-50"
            >
              <option value="">All Genres</option>
              {genres.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Movie Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-white/8 bg-[#0D0F18] overflow-hidden animate-pulse"
            >
              <div className="aspect-[2/3] bg-white/5" />
              <div className="p-4 space-y-2.5">
                <div className="h-4 bg-white/10 rounded w-3/4" />
                <div className="h-3 bg-white/5 rounded w-1/2" />
                <div className="h-8 bg-white/8 rounded w-full mt-2" />
              </div>
            </div>
          ))}
        </div>
      ) : movies.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-[#0D0F18] p-12 text-center space-y-2">
          <Film className="w-8 h-8 text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-200">No matching movies found</p>
          <p className="text-xs text-zinc-500">
            Adjust your movie search query or clear the active genre filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
          {movies.map((movie) => {
            const tmdbId = movie.tmdbId || movie.id;
            const movieRecords = recordsByMovie.get(tmdbId) || [];
            const cinezoRecord = movieRecords.find((r) => r.provider === 'cinezo');
            const cinesrcRecord = movieRecords.find((r) => r.provider === 'cinesrc');
            const cinezoUrl = buildCinezoTestUrl(tmdbId);

            return (
              <article
                key={tmdbId}
                className="rounded-xl border border-white/10 bg-[#0D0F18] hover:border-violet-500/40 transition-colors overflow-hidden flex flex-col"
              >
                {/* Poster Header */}
                <div className="relative aspect-[2/3] bg-[#121523] overflow-hidden">
                  {movie.posterPath ? (
                    <img
                      src={movie.posterPath}
                      alt={movie.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 gap-2">
                      <Film className="w-8 h-8" />
                      <span className="text-[11px]">No Poster</span>
                    </div>
                  )}

                  <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0D0F18] via-[#0D0F18]/65 to-transparent" />

                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                    <span className="font-mono-code text-[11px] font-medium text-zinc-100 bg-black/75 backdrop-blur-sm border border-white/15 rounded px-2 py-0.5">
                      TMDB #{tmdbId}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-200 bg-black/75 backdrop-blur-sm border border-white/15 rounded px-2 py-0.5 tabular-nums">
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                      {movie.rating.toFixed(1)}
                    </span>
                  </div>
                </div>

                {/* Metadata & Actions */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-bold text-white leading-snug line-clamp-2">
                      {movie.title}
                    </h3>
                    <div className="text-xs text-zinc-400">
                      <span>{movie.year || 'N/A'}</span>
                      {movie.genres?.length > 0 && (
                        <span>
                          {' · '}
                          {movie.genres
                            .slice(0, 3)
                            .map((g) => g.name)
                            .join(', ')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Verification Status Row */}
                  <div className="space-y-2 pt-2 border-t border-white/8">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-zinc-400">Cinezo:</span>
                      <StatusBadge
                        status={cinezoRecord ? cinezoRecord.status : 'Not tested'}
                        compact
                      />
                    </div>
                    {cinesrcRecord && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-zinc-500">CineSRC:</span>
                        <StatusBadge status={cinesrcRecord.status} compact />
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenTestModal(movie, 'cinezo')}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3 py-2 text-xs font-semibold text-white transition-all cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Open in Cinezo & Verify
                    </button>

                    <a
                      href={cinezoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#141726] hover:bg-[#1B1F33] px-3 py-1.5 text-[11px] font-medium text-zinc-300 transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Launch Cinezo Direct URL
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0D0F18] px-4 py-3">
          <span className="text-xs text-zinc-400 tabular-nums">
            Page <strong className="text-white">{page}</strong> of{' '}
            <strong className="text-white">{totalPages}</strong>
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#141726] hover:bg-[#1C2035] disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages || isLoading}
              onClick={() => onPageChange(page + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#141726] hover:bg-[#1C2035] disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
