// ULTRA+ Jikan Anime Metadata Preview Modal
// Used ONLY for MAL-sourced entries that have no verified TMDB ID yet, avoiding broken /tv/-id routes or fake streams.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Star, Film, Tv, Calendar, Sparkles, ExternalLink, Play, Users, Layers } from 'lucide-react';
import { useModal } from '../../context/ModalContext';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { jikanService } from '../../services/anime/jikanService';
import { resolveJikanItemToTmdb } from '../../services/anime/jikanTmdbMappingService';
import type { JikanAnimeFull, JikanCharacterEntry } from '../../types/jikan';
import {
  getBackdropFallbackChain,
  getOptimizedImageUrl,
  recordBackdropLoadMetric,
  useBackdropQuality
} from '../../utils/performance';

export const JikanAnimePreviewModal: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { jikanPreviewItem, closeJikanPreview, openTrailer } = useModal();
  const { themeMode } = useTheme();
  const { activeAgePolicy } = useAuth();
  const { resolvedQuality } = useBackdropQuality();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const [fullAnime, setFullAnime] = useState<JikanAnimeFull | null>(null);
  const [characters, setCharacters] = useState<JikanCharacterEntry[]>([]);
  const [resolvedTmdb, setResolvedTmdb] = useState<{ tmdbId: number; type: 'movie' | 'tv' } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [backdropIdx, setBackdropIdx] = useState(0);
  const backdropStartRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : Date.now());

  useEffect(() => {
    if (!jikanPreviewItem?.malId) {
      setFullAnime(null);
      setCharacters([]);
      setResolvedTmdb(null);
      return;
    }

    let cancelled = false;
    const malId = jikanPreviewItem.malId;
    setIsLoading(true);
    setFullAnime(null);
    setCharacters([]);
    setResolvedTmdb(
      jikanPreviewItem.tmdbId && jikanPreviewItem.tmdbId > 0
        ? { tmdbId: jikanPreviewItem.tmdbId, type: jikanPreviewItem.type }
        : null
    );

    Promise.allSettled([
      jikanService.getAnimeFullDetails(malId),
      jikanService.getAnimeCharacters(malId),
      resolveJikanItemToTmdb(jikanPreviewItem)
    ])
      .then(([fullRes, charRes, bridgeRes]) => {
        if (cancelled) return;
        if (fullRes.status === 'fulfilled' && fullRes.value?.data) {
          setFullAnime(fullRes.value.data);
        }
        if (charRes.status === 'fulfilled' && Array.isArray(charRes.value?.data)) {
          setCharacters(charRes.value.data.slice(0, 8));
        }
        if (bridgeRes.status === 'fulfilled' && bridgeRes.value) {
          setResolvedTmdb(bridgeRes.value);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [jikanPreviewItem, activeAgePolicy.ratingRegion]);

  const rawBackdrop =
    fullAnime?.trailer?.images?.maximum_image_url ||
    fullAnime?.trailer?.images?.large_image_url ||
    jikanPreviewItem?.backdropPath ||
    '';

  const backdropChain = useMemo(() => {
    if (!rawBackdrop) return [];
    return getBackdropFallbackChain(rawBackdrop, 'hero', resolvedQuality);
  }, [rawBackdrop, resolvedQuality]);

  useEffect(() => {
    setBackdropIdx(0);
    backdropStartRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }, [backdropChain, jikanPreviewItem?.malId]);

  if (!jikanPreviewItem) return null;

  const activeBackdropUrl = backdropChain[backdropIdx] || '';
  const poster = getOptimizedImageUrl(jikanPreviewItem.posterPath || '', 'poster', resolvedQuality);
  const displayTitle = fullAnime?.title_english || fullAnime?.title || jikanPreviewItem.title;
  const nativeTitle = fullAnime?.title_japanese || jikanPreviewItem.originalTitle;
  const synopsis = fullAnime?.synopsis || jikanPreviewItem.overview || 'No synopsis available on MyAnimeList.';
  const score = fullAnime?.score ?? jikanPreviewItem.malScore ?? jikanPreviewItem.rating;
  const episodes = fullAnime?.episodes ?? jikanPreviewItem.episodesCount;
  const studios = fullAnime?.studios?.map((s) => s.name) || jikanPreviewItem.studios || [];
  const genres = fullAnime?.genres?.map((g) => g.name) || jikanPreviewItem.genres.map((g) => g.name);
  const trailerKey = fullAnime?.trailer?.youtube_id || jikanPreviewItem.trailerKey;
  const streamingLinks = fullAnime?.streaming || [];
  const externalUrl = fullAnime?.url || jikanPreviewItem.malUrl;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      onClick={closeJikanPreview}
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border shadow-2xl ${
          isLight
            ? 'bg-white text-black border-black/15'
            : 'bg-[#0C0F16]/95 text-white border-white/15'
        }`}
      >
        {activeBackdropUrl && (
          <div className="relative h-36 sm:h-48 w-full overflow-hidden bg-black/40">
            <img
              key={activeBackdropUrl}
              src={activeBackdropUrl}
              alt=""
              aria-hidden="true"
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => {
                const elapsed =
                  (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
                  backdropStartRef.current;
                recordBackdropLoadMetric({ url: activeBackdropUrl, durationMs: elapsed, success: true });
              }}
              onError={() => {
                const elapsed =
                  (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
                  backdropStartRef.current;
                recordBackdropLoadMetric({ url: activeBackdropUrl, durationMs: elapsed, success: false });
                if (backdropIdx + 1 < backdropChain.length) {
                  backdropStartRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
                  setBackdropIdx((i) => i + 1);
                } else {
                  setBackdropIdx(backdropChain.length);
                }
              }}
              className="w-full h-full object-cover opacity-80"
            />
            <div
              className={`absolute inset-0 bg-gradient-to-t ${
                isLight ? 'from-white via-white/30 to-transparent' : 'from-[#0C0F16] via-[#0C0F16]/40 to-transparent'
              }`}
            />
          </div>
        )}
        <div className={activeBackdropUrl ? 'p-5 sm:p-7 -mt-10 relative z-10' : 'p-5 sm:p-7 relative'}>
        <button
          type="button"
          onClick={closeJikanPreview}
          aria-label="Close anime details"
          className={`absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center border cursor-pointer transition-colors ${
            isLight ? 'bg-black/5 hover:bg-black/10 border-black/15 text-black' : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
          }`}
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-col sm:flex-row gap-5">
          {poster && (
            <img
              src={poster}
              alt={displayTitle}
              referrerPolicy="no-referrer"
              className="w-36 sm:w-44 aspect-[2/3] object-cover rounded-xl border border-white/15 shrink-0 self-center sm:self-start"
            />
          )}

          <div className="flex-1 min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2 pr-8">
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                MAL #{jikanPreviewItem.malId}
              </span>
              {(fullAnime?.type || jikanPreviewItem.animeFormat) && (
                <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider border ${
                  isLight ? 'bg-black/5 border-black/15 text-black' : 'bg-white/10 border-white/15 text-slate-200'
                }`}>
                  {fullAnime?.type || jikanPreviewItem.animeFormat}
                </span>
              )}
              {(fullAnime?.rating || jikanPreviewItem.certification) && (
                <span className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                  isLight ? 'bg-black/5 border-black/15 text-black/80' : 'bg-white/5 border-white/15 text-slate-300'
                }`}>
                  {fullAnime?.rating || jikanPreviewItem.certification}
                </span>
              )}
            </div>

            <div>
              <h3 className="text-xl sm:text-2xl font-black tracking-tight">{displayTitle}</h3>
              {nativeTitle && nativeTitle !== displayTitle && (
                <p className={`text-xs mt-0.5 ${isLight ? 'text-black/60' : 'text-slate-400'}`}>{nativeTitle}</p>
              )}
            </div>

            <div className={`flex flex-wrap items-center gap-3 text-xs font-semibold ${isLight ? 'text-black/80' : 'text-slate-300'}`}>
              {typeof score === 'number' && score > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {score.toFixed(1)} MAL
                </span>
              )}
              {fullAnime?.rank && (
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Rank #{fullAnime.rank}
                </span>
              )}
              {episodes && (
                <span className="inline-flex items-center gap-1">
                  {jikanPreviewItem.type === 'movie' ? <Film className="w-3.5 h-3.5" /> : <Tv className="w-3.5 h-3.5" />}
                  {episodes} {episodes === 1 ? 'Episode' : 'Episodes'}
                </span>
              )}
              {(fullAnime?.aired?.string || jikanPreviewItem.year) && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {fullAnime?.aired?.string || jikanPreviewItem.year}
                </span>
              )}
            </div>

            {studios.length > 0 && (
              <p className={`text-xs ${isLight ? 'text-black/75' : 'text-slate-300'}`}>
                <span className="font-bold">Studios:</span> {studios.join(', ')}
              </p>
            )}

            {genres.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {genres.map((g) => (
                  <span
                    key={g}
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                      isLight ? 'bg-black/5 border-black/10 text-black' : 'bg-white/10 border-white/15 text-slate-200'
                    }`}
                  >
                    {g}
                  </span>
                ))}
              </div>
            )}

            <p className={`text-xs sm:text-sm leading-relaxed ${isLight ? 'text-black/80' : 'text-slate-300'}`}>
              {synopsis}
            </p>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {resolvedTmdb ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      closeJikanPreview();
                      onNavigate(
                        resolvedTmdb.type === 'tv'
                          ? `/watch/tv/${resolvedTmdb.tmdbId}/1/1`
                          : `/watch/movie/${resolvedTmdb.tmdbId}`
                      );
                    }}
                    className="px-4 py-2 rounded-xl bg-white text-black font-extrabold text-xs inline-flex items-center gap-1.5 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Stream on ULTRA+
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeJikanPreview();
                      onNavigate(`/${resolvedTmdb.type}/${resolvedTmdb.tmdbId}`);
                    }}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Open Full Page
                  </button>
                </>
              ) : (
                <div className={`px-3 py-2 rounded-xl text-xs border ${
                  isLight ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-amber-500/10 border-amber-400/25 text-amber-200'
                }`}>
                  {isLoading
                    ? 'Checking verified ULTRA+ stream catalogue…'
                    : 'MyAnimeList catalog entry — no verified TMDB stream source is matched for this release.'}
                </div>
              )}

              {trailerKey && (
                <button
                  type="button"
                  onClick={() =>
                    openTrailer(trailerKey, displayTitle, {
                      posterUrl: poster
                    })
                  }
                  className={`px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isLight ? 'bg-black/5 hover:bg-black/10 border-black/15 text-black' : 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
                  }`}
                >
                  <Play className="w-3.5 h-3.5" />
                  Watch Trailer
                </button>
              )}

              {externalUrl && (
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    isLight ? 'bg-black/5 hover:bg-black/10 border-black/15 text-black' : 'bg-white/5 hover:bg-white/15 border-white/15 text-slate-200'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  MyAnimeList
                </a>
              )}
            </div>

            {streamingLinks.length > 0 && (
              <div className="pt-2">
                <p className={`text-[11px] font-bold uppercase tracking-wider mb-1.5 ${isLight ? 'text-black/60' : 'text-slate-400'}`}>
                  Official Streaming References
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {streamingLinks.slice(0, 6).map((s) => (
                    <a
                      key={`${s.name}-${s.url}`}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        isLight ? 'bg-black/5 hover:bg-black/10 border-black/15 text-black' : 'bg-white/5 hover:bg-white/15 border-white/15 text-slate-200'
                      }`}
                    >
                      {s.name}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {characters.length > 0 && (
          <div className="mt-5 pt-4 border-t border-white/10">
            <h4 className="text-xs font-bold uppercase tracking-wider mb-3 inline-flex items-center gap-1.5 text-slate-300">
              <Users className="w-3.5 h-3.5" /> Featured Characters
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {characters.map((c) => {
                const img = c.character.images?.webp?.image_url || c.character.images?.jpg?.image_url || '';
                return (
                  <div
                    key={c.character.mal_id}
                    className={`flex items-center gap-2.5 p-2 rounded-xl border ${
                      isLight ? 'bg-black/[0.03] border-black/10' : 'bg-white/[0.04] border-white/10'
                    }`}
                  >
                    {img && (
                      <img
                        src={img}
                        alt={c.character.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-12 rounded-lg object-cover shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{c.character.name}</p>
                      <p className={`text-[10px] truncate ${isLight ? 'text-black/60' : 'text-slate-400'}`}>
                        {c.role}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
