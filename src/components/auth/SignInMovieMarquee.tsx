// Two-sided Sign-In cinematic showcase marquee
// Dynamically pulls multi-genre, multi-era TMDB movies & series (posters + backdrops)
// with independent opposite-direction speeds, zero adjacent duplicates, and reduced-motion support.

import React, { useState, useEffect, useMemo } from 'react';
import { Film } from 'lucide-react';
import { api } from '../../services/api';
import { ContentItem } from '../../types/index';

interface ShowcaseArtworkItem {
  id: number;
  mediaType: 'movie' | 'tv';
  title: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  releaseYear?: string;
}

const FALLBACK_SHOWCASE_POOL: ShowcaseArtworkItem[] = [
  { id: 693134, mediaType: 'movie', title: 'Dune: Part Two', posterPath: '/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg', backdropPath: '/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg' },
  { id: 872585, mediaType: 'movie', title: 'Oppenheimer', posterPath: '/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg', backdropPath: '/fm6KqXpk3M2HVveHwCrBSSBaO0V.jpg' },
  { id: 157336, mediaType: 'movie', title: 'Interstellar', posterPath: '/gEU2QniE6E77NI6Szz4pXS8gmoo.jpg', backdropPath: '/xJHokMbljvjADYdit5fK5VQsXEG.jpg' },
  { id: 155, mediaType: 'movie', title: 'The Dark Knight', posterPath: '/qJ2tW6WMUDux911QEWPilfR0C3g.jpg', backdropPath: '/dqK9Hag1054tghRQSqLSfrkvQnA.jpg' },
  { id: 27205, mediaType: 'movie', title: 'Inception', posterPath: '/edv5CZvWj09upOsy2Y6IwDhK8bt.jpg', backdropPath: '/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg' },
  { id: 603, mediaType: 'movie', title: 'The Matrix', posterPath: '/f89U3wzPwMUOW67v2A0S9u9gSTg.jpg', backdropPath: '/oMsxZEvz9a708d49b6UdZK1KAo5.jpg' },
  { id: 1396, mediaType: 'tv', title: 'Breaking Bad', posterPath: '/ztkUQFLlC19CCMYHW9o1zWhJRNq.jpg', backdropPath: '/9faGSFi5jam6pDWGNd0p8JcJgXQ.jpg' },
  { id: 100088, mediaType: 'tv', title: 'The Last of Us', posterPath: '/uKvLSj6oR0961j686b6v8z7y8y.jpg', backdropPath: '/uDgy6hyPd82kOHh6I95FLtLnj6p.jpg' },
  { id: 66732, mediaType: 'tv', title: 'Stranger Things', posterPath: '/uOOtwVbSr4QDjAGIifLDwpb2Pdl.jpg', backdropPath: '/56v2KjBlU4XaOv9rVYEQypROD7P.jpg' },
  { id: 76600, mediaType: 'movie', title: 'Avatar: The Way of Water', posterPath: '/t6HIqrRAclMCA60NsSmeqe9RmNV.jpg', backdropPath: '/8rpDcsfLJypbO6vREc0547VKqEv.jpg' },
  { id: 569094, mediaType: 'movie', title: 'Spider-Man: Across the Spider-Verse', posterPath: '/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg', backdropPath: '/4HodYYKEIsGOdinkGi2Ucz6X9i0.jpg' },
  { id: 414906, mediaType: 'movie', title: 'The Batman', posterPath: '/74xTEgt7R36Fpooo50r9T25onhq.jpg', backdropPath: '/b0PlSFdDwbyK0cf5RxwDpaOJQvQ.jpg' }
];

const ROW_CONFIGS = [
  { direction: 'left' as const, durationSeconds: 74, layout: 'mixed' as const },
  { direction: 'right' as const, durationSeconds: 92, layout: 'portrait' as const },
  { direction: 'left' as const, durationSeconds: 108, layout: 'mixed' as const },
  { direction: 'right' as const, durationSeconds: 82, layout: 'landscape' as const }
];

function buildDeduplicatedSequence(
  pool: ShowcaseArtworkItem[],
  targetLength: number,
  seedOffset: number
): ShowcaseArtworkItem[] {
  if (pool.length === 0) return [];
  const rotated = [
    ...pool.slice(seedOffset % pool.length),
    ...pool.slice(0, seedOffset % pool.length)
  ];

  // Ensure enough candidates cleanly ordered with different neighbors and seam
  const sequence: ShowcaseArtworkItem[] = [];
  let cursor = 0;
  let guard = 0;

  while (sequence.length < targetLength && guard < targetLength * 6) {
    guard++;
    const candidate = rotated[cursor % rotated.length];
    cursor += 1 + (guard % 3);

    const prev = sequence[sequence.length - 1];
    if (prev && prev.id === candidate.id && rotated.length > 1) {
      continue;
    }
    sequence.push(candidate);
  }

  // Fix loop seam so last item != first item
  if (sequence.length > 2 && sequence[0].id === sequence[sequence.length - 1].id) {
    const swapIdx = sequence.findIndex(
      (item, idx) =>
        idx > 0 &&
        idx < sequence.length - 1 &&
        item.id !== sequence[0].id &&
        item.id !== sequence[sequence.length - 2].id
    );
    if (swapIdx > 0) {
      const tmp = sequence[sequence.length - 1];
      sequence[sequence.length - 1] = sequence[swapIdx];
      sequence[swapIdx] = tmp;
    }
  }

  return sequence;
}

const MarqueeTile: React.FC<{
  item: ShowcaseArtworkItem;
  isLandscape: boolean;
}> = ({ item, isLandscape }) => {
  const [failed, setFailed] = useState(false);

  const imageUrl = useMemo(() => {
    if (isLandscape && item.backdropPath) {
      return item.backdropPath.startsWith('http')
        ? item.backdropPath
        : `https://image.tmdb.org/t/p/w780${item.backdropPath}`;
    }
    if (item.posterPath) {
      return item.posterPath.startsWith('http')
        ? item.posterPath
        : `https://image.tmdb.org/t/p/w342${item.posterPath}`;
    }
    if (item.backdropPath) {
      return item.backdropPath.startsWith('http')
        ? item.backdropPath
        : `https://image.tmdb.org/t/p/w780${item.backdropPath}`;
    }
    return '';
  }, [item, isLandscape]);

  const sizeClass = isLandscape
    ? 'w-[210px] h-[126px] sm:w-[250px] sm:h-[148px] xl:w-[280px] xl:h-[166px]'
    : 'w-[104px] h-[156px] sm:w-[122px] sm:h-[184px] xl:w-[138px] xl:h-[207px]';

  return (
    <div
      className={`${sizeClass} rounded-xl overflow-hidden border border-white/[0.08] bg-[#14171d] shadow-xl relative shrink-0`}
    >
      {!failed && imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover select-none pointer-events-none"
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-[#1d2129] to-[#111318] flex flex-col items-center justify-center p-3 text-center">
          <Film className="w-5 h-5 text-white/30 mb-1.5" />
          <span className="text-[11px] font-medium text-white/45 line-clamp-2">{item.title}</span>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/15" />
    </div>
  );
};

export const SignInMovieMarquee: React.FC<{ variant?: 'split' | 'mobile-band' }> = ({
  variant = 'split'
}) => {
  const [pool, setPool] = useState<ShowcaseArtworkItem[]>(FALLBACK_SHOWCASE_POOL);

  useEffect(() => {
    let active = true;

    async function loadCatalogueArtwork() {
      try {
        const [
          trendingMovies,
          trendingTv,
          popularMovies,
          popularTv,
          topRatedMovies,
          topRatedTv
        ] = await Promise.all([
          api.getTrending('movie', 'week').catch(() => [] as ContentItem[]),
          api.getTrending('tv', 'week').catch(() => [] as ContentItem[]),
          api.getPopular('movie').catch(() => [] as ContentItem[]),
          api.getPopular('tv').catch(() => [] as ContentItem[]),
          api.getTopRated('movie').catch(() => [] as ContentItem[]),
          api.getTopRated('tv').catch(() => [] as ContentItem[])
        ]);

        // Interleave across categories & media types so genres, franchises and eras stay diverse
        const buckets = [
          trendingMovies,
          trendingTv,
          topRatedMovies,
          popularTv,
          popularMovies,
          topRatedTv
        ];

        const interleaved: ContentItem[] = [];
        const maxLen = Math.max(...buckets.map((b) => b.length), 0);
        for (let i = 0; i < maxLen; i++) {
          for (const bucket of buckets) {
            if (bucket[i]) interleaved.push(bucket[i]);
          }
        }

        const deduped = new Map<string, ShowcaseArtworkItem>();
        for (const item of interleaved) {
          if (!item || !item.id) continue;
          if (!item.posterPath && !item.backdropPath) continue;
          const mediaType: 'movie' | 'tv' = item.type === 'tv' ? 'tv' : 'movie';
          const key = `${mediaType}:${item.id}`;
          if (!deduped.has(key)) {
            deduped.set(key, {
              id: item.id,
              mediaType,
              title: item.title,
              posterPath: item.posterPath,
              backdropPath: item.backdropPath,
              releaseYear: item.releaseDate?.slice(0, 4)
            });
          }
        }

        const resolved = Array.from(deduped.values());
        if (active && resolved.length >= 12) {
          setPool(resolved);
        }
      } catch {
        // Fallback showcase pool stays active seamlessly
      }
    }

    loadCatalogueArtwork();
    return () => {
      active = false;
    };
  }, []);

  const rows = useMemo(() => {
    const activeConfigs = variant === 'mobile-band' ? ROW_CONFIGS.slice(0, 2) : ROW_CONFIGS;
    const perHalfCount = variant === 'mobile-band' ? 10 : 14;

    return activeConfigs.map((cfg, rowIdx) => {
      // Shift pool per row by prime offsets so rows display staggered titles
      const halfSequence = buildDeduplicatedSequence(pool, perHalfCount, rowIdx * 7 + 3);
      // Duplicate the sequence cleanly once (-50% translate) for seamless infinite scroll
      const fullTrack = [...halfSequence, ...halfSequence];
      return {
        ...cfg,
        rowIdx,
        items: fullTrack
      };
    });
  }, [pool, variant]);

  return (
    <div
      aria-hidden="true"
      className="w-full h-full flex flex-col justify-center gap-3.5 sm:gap-4 overflow-hidden select-none pointer-events-none"
    >
      {rows.map((row) => {
        const trackClass =
          row.direction === 'left' ? 'signin-marquee-track-left' : 'signin-marquee-track-right';

        return (
          <div key={`marquee-row-${row.rowIdx}`} className="w-full overflow-hidden">
            <div
              className={`${trackClass} gap-3 sm:gap-4`}
              style={{ ['--marquee-duration' as string]: `${row.durationSeconds}s` }}
            >
              {row.items.map((item, idx) => {
                const useLandscape =
                  row.layout === 'landscape'
                    ? Boolean(item.backdropPath)
                    : row.layout === 'mixed'
                      ? idx % 3 === 0 && Boolean(item.backdropPath)
                      : false;

                return (
                  <MarqueeTile
                    key={`row-${row.rowIdx}-${idx}-${item.mediaType}-${item.id}`}
                    item={item}
                    isLandscape={useLandscape}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};
