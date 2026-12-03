// Standalone infinite-looping cinematic movie marquee component
// Calculates optimal row count and items per row dynamically based on viewport dimensions

import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../../services/api';
import { ContentItem } from '../../types/index';

// Ultra-sleek backup pool of cinematic artwork in case TMDB is loading or offline
const FALLBACK_SHOWCASE_POOL = [
  { id: 101, title: "Dune: Part Two", posterPath: "/uhUO7vQQKvCTfQWubOt5MAKokbL.jpg" },
  { id: 102, title: "Oppenheimer", posterPath: "/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg" },
  { id: 103, title: "Interstellar", posterPath: "/gEU2QniE6E77NI6Szz4pXS8gmoo.jpg" },
  { id: 104, title: "The Dark Knight", posterPath: "/qJ2tW6WMUDux911QEWPilfR0C3g.jpg" },
  { id: 105, title: "Inception", posterPath: "/edv5CZvWj09upOsy2Y6IwDhK8bt.jpg" },
  { id: 106, title: "The Matrix", posterPath: "/f89U3wzPwMUOW67v2A0S9u9gSTg.jpg" },
  { id: 107, title: "Gladiator II", posterPath: "/vstS899nQAnp076R2bY59V5pD3e.jpg" },
  { id: 108, title: "Barbie", posterPath: "/iuFN7636g38CC0ti7gdY3uYmS36.jpg" },
  { id: 109, title: "Spider-Man: Across the Spider-Verse", posterPath: "/8vt4IK667j4Y6j8v6z68677fXvA.jpg" },
  { id: 110, title: "The Batman", posterPath: "/74xTEgt7R36P6IDBS3695viYz7d.jpg" },
  { id: 111, title: "Succession", posterPath: "/vwBa9Of9f0SAnl269v7I6g2pU6X.jpg" },
  { id: 112, title: "The Last of Us", posterPath: "/uKvLSj6oR0961j686b6v8z7y8y.jpg" },
  { id: 113, title: "Game of Thrones", posterPath: "/1JbrVqC1kC8hB7kE44k9P2w4F4v.jpg" },
  { id: 114, title: "Breaking Bad", posterPath: "/ggFHVNu6YYI5L9pCfOacjizRGt.jpg" },
  { id: 115, title: "Stranger Things", posterPath: "/uOOtwVbSr4QDjAGIifLDwpb2Pdl.jpg" },
  { id: 116, title: "Avatar: The Way of Water", posterPath: "/t68Xb7O7S8oTfXfO69ZzD2rWbH.jpg" },
  { id: 117, title: "Jurassic Park", posterPath: "/o9Of9f0SAnl269v7I6g2pU6X.jpg" }
];

export const SignInMovieMarquee: React.FC = () => {
  const [movies, setMovies] = useState<any[]>([]);
  const [viewport, setViewport] = useState({ width: 1200, height: 800 });

  // Calculate dynamic grid parameters based on actual viewport dimensions
  const gridDensity = useMemo(() => {
    const cardWidth = dimensionsToCardSize(viewport.width).width;
    const cardHeight = dimensionsToCardSize(viewport.width).height;

    // Viewport width-based row items calculation (ensure we have enough items to span 300% width for absolute seamless loop transitions)
    const itemsPerRow = Math.max(8, Math.ceil((viewport.width * 3) / cardWidth));

    // Viewport height-based row count calculation
    // More viewport height = more vertical rows needed to fully cover the backdrop container
    let rowCount = 3;
    if (viewport.height < 600) {
      rowCount = 2;
    } else if (viewport.height >= 600 && viewport.height < 950) {
      rowCount = 3;
    } else if (viewport.height >= 950 && viewport.height < 1300) {
      rowCount = 4;
    } else {
      rowCount = 5;
    }

    return { rowCount, itemsPerRow };
  }, [viewport]);

  // Track window dimensions using custom ResizeObserver/Event orchestration
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleResize = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight
      });
    };

    window.addEventListener('resize', handleResize);
    handleResize(); // Initial measurement

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Fetch real trending movie poster entries from TMDB API
  useEffect(() => {
    let active = true;

    async function fetchTrendingMarquee() {
      try {
        const [trendingWeek, popularMovies] = await Promise.all([
          api.getTrending('movie', 'week').catch(() => []),
          api.getPopular('movie').catch(() => [])
        ]);

        const merged = [...trendingWeek, ...popularMovies];
        
        // Filter out items without proper posters and deduplicate
        const unique = new Map<number, ContentItem>();
        merged.forEach((item) => {
          if (item && item.id && item.posterPath) {
            unique.set(item.id, item);
          }
        });

        const list = Array.from(unique.values()).map(m => ({
          id: m.id,
          title: m.title,
          posterPath: m.posterPath
        }));

        if (active && list.length > 5) {
          // Perform random shuffle for maximum dynamic variety on each load
          setMovies(list.sort(() => 0.5 - Math.random()));
        }
      } catch (err) {
        // Handled silently, defaults back to high-fidelity pool
      }
    }

    fetchTrendingMarquee();
    return () => {
      active = false;
    };
  }, []);

  // Helper helper to size cards according to responsive breakpoints
  function dimensionsToCardSize(width: number) {
    if (width < 640) {
      return { width: 110, height: 165 };
    } else if (width >= 640 && width < 1024) {
      return { width: 130, height: 195 };
    } else {
      return { width: 150, height: 225 };
    }
  }

  // Create infinite loops by multiplying elements to prevent visual resetting gaps
  const tracks = useMemo(() => {
    const activePool = movies.length >= 10 ? movies : FALLBACK_SHOWCASE_POOL;
    const rows: any[][] = [];

    const shuffle = (arr: any[]) => [...arr].sort(() => 0.5 - Math.random());

    for (let r = 0; r < gridDensity.rowCount; r++) {
      let rowItems = shuffle(activePool);
      
      // Pad out array to fulfill calculations for required width density
      while (rowItems.length < gridDensity.itemsPerRow) {
        rowItems = [...rowItems, ...shuffle(activePool)];
      }

      // Truncate to exact target items per row to prevent layout mismatches
      const slicedItems = rowItems.slice(0, gridDensity.itemsPerRow);

      // Repeat items 3 times to guarantee that css translateX animations (-33.333%) loop perfectly
      rows.push([...slicedItems, ...slicedItems, ...slicedItems]);
    }

    return rows;
  }, [movies, gridDensity]);

  return (
    <div id="signin-cinematic-marquee" className="absolute inset-0 z-0 overflow-hidden flex flex-col justify-between py-4 select-none opacity-40 pointer-events-none">
      <style>{`
        @keyframes marqueeLeftInfinite {
          0% { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-33.3333%, 0, 0); }
        }
        @keyframes marqueeRightInfinite {
          0% { transform: translate3d(-33.3333%, 0, 0); }
          100% { transform: translate3d(0, 0, 0); }
        }
        .animate-marquee-left-track {
          display: flex;
          width: max-content;
          animation: marqueeLeftInfinite 90s linear infinite;
        }
        .animate-marquee-right-track {
          display: flex;
          width: max-content;
          animation: marqueeRightInfinite 90s linear infinite;
        }
        .signin-marquee-track:hover .animate-marquee-left-track,
        .signin-marquee-track:hover .animate-marquee-right-track {
          animation-play-state: paused;
        }
      `}</style>

      {tracks.map((track, rowIndex) => {
        const isLeft = rowIndex % 2 === 0;
        
        return (
          <div
            key={`marquee-row-${rowIndex}`}
            className="signin-marquee-track overflow-hidden w-full py-1.5 sm:py-2.5"
          >
            <div className={isLeft ? "animate-marquee-left-track gap-4" : "animate-marquee-right-track gap-4"}>
              {track.map((movie, index) => (
                <div
                  key={`movie-${rowIndex}-${index}-${movie.id}`}
                  className="w-[110px] h-[165px] sm:w-[130px] sm:h-[195px] md:w-[150px] md:h-[225px] rounded-xl overflow-hidden border border-white/5 bg-[#0A0D14] shadow-lg relative shrink-0 transition-all duration-300 hover:border-indigo-500/35 hover:scale-105"
                >
                  <img
                    src={`https://image.tmdb.org/t/p/w342${movie.posterPath}`}
                    alt={movie.title}
                    className="w-full h-full object-cover select-none pointer-events-none"
                    referrerPolicy="no-referrer"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#04060A]/80 via-transparent to-transparent opacity-80" />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};
