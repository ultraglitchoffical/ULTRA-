import React, { useState, useEffect, useMemo } from 'react';
import { Shuffle, Star, Flame, Compass, Play } from 'lucide-react';

export interface MarqueeMovie {
  title: string;
  year: string;
  rating: string;
  tag: string;
  posterPath: string;
  accent: string;
}

const ALL_MOVIES_POOL: MarqueeMovie[] = [
  { title: "Dune: Part Two", year: "2024", rating: "8.6", tag: "Sci-Fi", posterPath: "/uhUO7vQQKvCTfQWubOt5MAKokbL.jpg", accent: "rgba(245,158,11,0.25)" },
  { title: "Oppenheimer", year: "2023", rating: "8.9", tag: "Drama", posterPath: "/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg", accent: "rgba(249,115,22,0.25)" },
  { title: "Interstellar", year: "2014", rating: "8.7", tag: "Sci-Fi", posterPath: "/gEU2QniE6E77NI6Szz4pXS8gmoo.jpg", accent: "rgba(59,130,246,0.25)" },
  { title: "The Dark Knight", year: "2008", rating: "9.0", tag: "Action", posterPath: "/qJ2tW6WMUDux911QEWPilfR0C3g.jpg", accent: "rgba(99,102,241,0.25)" },
  { title: "Inception", year: "2010", rating: "8.8", tag: "Sci-Fi", posterPath: "/edv5CZvWj09upOsy2Y6IwDhK8bt.jpg", accent: "rgba(168,85,247,0.25)" },
  { title: "The Matrix", year: "1999", rating: "8.7", tag: "Sci-Fi", posterPath: "/f89U3wzPwMUOW67v2A0S9u9gSTg.jpg", accent: "rgba(16,185,129,0.25)" },
  { title: "Gladiator II", year: "2024", rating: "7.8", tag: "Action", posterPath: "/vstS899nQAnp076R2bY59V5pD3e.jpg", accent: "rgba(239,68,68,0.25)" },
  { title: "Barbie", year: "2023", rating: "7.2", tag: "Comedy", posterPath: "/iuFN7636g38CC0ti7gdY3uYmS36.jpg", accent: "rgba(236,72,153,0.25)" },
  { title: "Spider-Man: Across the Spider-Verse", year: "2023", rating: "8.6", tag: "Animation", posterPath: "/8vt4IK667j4Y6j8v6z68677fXvA.jpg", accent: "rgba(6,182,212,0.25)" },
  { title: "The Batman", year: "2022", rating: "7.8", tag: "Noir", posterPath: "/74xTEgt7R36P6IDBS3695viYz7d.jpg", accent: "rgba(100,116,139,0.25)" },
  { title: "Succession", year: "2018-2023", rating: "8.9", tag: "HBO Drama", posterPath: "/vwBa9Of9f0SAnl269v7I6g2pU6X.jpg", accent: "rgba(99,102,241,0.25)" },
  { title: "The Last of Us", year: "2023-", rating: "8.8", tag: "HBO Drama", posterPath: "/uKvLSj6oR0961j686b6v8z7y8y.jpg", accent: "rgba(16,185,129,0.25)" },
  { title: "Game of Thrones", year: "2011-2019", rating: "9.2", tag: "HBO Fantasy", posterPath: "/1JbrVqC1kC8hB7kE44k9P2w4F4v.jpg", accent: "rgba(245,158,11,0.25)" },
  { title: "Breaking Bad", year: "2008-2013", rating: "9.5", tag: "Crime", posterPath: "/ggFHVNu6YYI5L9pCfOacjizRGt.jpg", accent: "rgba(132,204,22,0.25)" },
  { title: "Stranger Things", year: "2016-2025", rating: "8.7", tag: "Sci-Fi", posterPath: "/uOOtwVbSr4QDjAGIifLDwpb2Pdl.jpg", accent: "rgba(239,68,68,0.25)" },
  { title: "The White Lotus", year: "2021-", rating: "8.0", tag: "HBO Comedy", posterPath: "/8378Xb7O7S8oTfXfO69ZzD2rWbH.jpg", accent: "rgba(20,184,166,0.25)" },
  { title: "House of the Dragon", year: "2022-", rating: "8.4", tag: "HBO Drama", posterPath: "/1XS0of4X6Wv6g96vD7H8gB12.jpg", accent: "rgba(239,68,68,0.25)" },
  { title: "Chernobyl", year: "2019", rating: "9.4", tag: "HBO Limited", posterPath: "/hlLXt2tW6WMUDux911QEWPilfR.jpg", accent: "rgba(234,179,8,0.25)" },
  { title: "Severance", year: "2022-", rating: "8.7", tag: "Thriller", posterPath: "/xy9Of9f0SAnl269v7I6g2pU6X.jpg", accent: "rgba(6,182,212,0.25)" },
  { title: "The Bear", year: "2022-", rating: "8.6", tag: "Comedy-Drama", posterPath: "/we9Of9f0SAnl269v7I6g2pU6X.jpg", accent: "rgba(14,165,233,0.25)" },
  { title: "The Lord of the Rings", year: "2001", rating: "8.8", tag: "Fantasy", posterPath: "/or06FN3Dka5tukK1e9sl16pB3iy.jpg", accent: "rgba(234,179,8,0.25)" },
  { title: "Titanic", year: "1997", rating: "7.9", tag: "Romance", posterPath: "/9jtS899nQAnp076R2bY59V5pD3e.jpg", accent: "rgba(59,130,246,0.25)" },
  { title: "Avatar: The Way of Water", year: "2022", rating: "7.6", tag: "Sci-Fi", posterPath: "/t68Xb7O7S8oTfXfO69ZzD2rWbH.jpg", accent: "rgba(6,182,212,0.25)" },
  { title: "Jurassic Park", year: "1993", rating: "8.2", tag: "Sci-Fi", posterPath: "/o9Of9f0SAnl269v7I6g2pU6X.jpg", accent: "rgba(16,185,129,0.25)" },
  { title: "Whiplash", year: "2014", rating: "8.5", tag: "Drama", posterPath: "/7jtS899nQAnp076R2bY59V5pD3e.jpg", accent: "rgba(168,85,247,0.25)" },
  { title: "Parasite", year: "2019", rating: "8.6", tag: "Thriller", posterPath: "/7jtS899nQAnp076R2bY59V5pD3e.jpg", accent: "rgba(239,68,68,0.25)" },
  { title: "Spirited Away", year: "2001", rating: "8.6", tag: "Anime", posterPath: "/3jtS899nQAnp076R2bY59V5pD3e.jpg", accent: "rgba(20,184,166,0.25)" },
  { title: "Avengers: Endgame", year: "2019", rating: "8.4", tag: "Action", posterPath: "/or06FN3Dka5tukK1e9sl16pB3iy.jpg", accent: "rgba(239,68,68,0.25)" },
  { title: "Django Unchained", year: "2012", rating: "8.4", tag: "Western", posterPath: "/7jtS899nQAnp076R2bY59V5pD3e.jpg", accent: "rgba(245,158,11,0.25)" },
  { title: "The Wolf of Wall Street", year: "2013", rating: "8.2", tag: "Comedy-Drama", posterPath: "/7jtS899nQAnp076R2bY59V5pD3e.jpg", accent: "rgba(132,204,22,0.25)" }
];

export const MovieMarquee: React.FC = () => {
  const [seed, setSeed] = useState<number>(0);
  const [isShuffling, setIsShuffling] = useState<boolean>(false);

  // Randomize rows with a seed that shuffles from the full pool
  const rows = useMemo(() => {
    // Generate pseudorandom selections based on our seed
    const shuffleArray = <T,>(arr: T[], offset: number): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.abs((i * 3 + offset + seed) % copy.length);
        const temp = copy[i];
        copy[i] = copy[j];
        copy[j] = temp;
      }
      return copy;
    };

    const row1 = shuffleArray(ALL_MOVIES_POOL, 11).slice(0, 10);
    const row2 = shuffleArray(ALL_MOVIES_POOL, 37).slice(0, 10);
    const row3 = shuffleArray(ALL_MOVIES_POOL, 73).slice(0, 10);

    return { row1, row2, row3 };
  }, [seed]);

  const handleShuffle = () => {
    setIsShuffling(true);
    setTimeout(() => {
      setSeed(prev => prev + 1);
      setIsShuffling(false);
    }, 500);
  };

  return (
    <div id="movie-marquee-component" className="space-y-6 relative overflow-hidden bg-gradient-to-b from-[#080B11]/90 to-[#04060A] p-6 sm:p-8 rounded-3xl border border-white/5 shadow-2xl">
      <style>{`
        @keyframes marqueeLeft {
          0% { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
        @keyframes marqueeRight {
          0% { transform: translate3d(-50%, 0, 0); }
          100% { transform: translate3d(0, 0, 0); }
        }
        .animate-marquee-left {
          display: flex;
          width: max-content;
          animation: marqueeLeft 52s linear infinite;
        }
        .animate-marquee-right {
          display: flex;
          width: max-content;
          animation: marqueeRight 52s linear infinite;
        }
        .marquee-track:hover .animate-marquee-left,
        .marquee-track:hover .animate-marquee-right {
          animation-play-state: paused;
        }
      `}</style>

      {/* Decorative glows inside the marquee box */}
      <div className="absolute top-0 left-1/4 w-80 h-80 bg-indigo-500/10 blur-3xl rounded-full pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none" />

      {/* Header and Shuffling Action controls inside the widget */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5 relative z-10">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[10px] font-black uppercase tracking-wider">
            <Flame className="w-3 h-3 animate-pulse" />
            <span>Interactive Catalog Showcase</span>
          </div>
          <h3 className="text-lg font-black text-white tracking-tight">
            Infinite Motion Wall
          </h3>
          <p className="text-xs text-slate-400">
            Hover over any title card to pause the continuous track and zoom cinematic artwork.
          </p>
        </div>

        <button
          onClick={handleShuffle}
          disabled={isShuffling}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 active:scale-95 disabled:opacity-50 text-xs font-bold text-white transition-all cursor-pointer self-start sm:self-auto shrink-0"
        >
          <Shuffle className={`w-3.5 h-3.5 text-indigo-400 ${isShuffling ? 'animate-spin' : ''}`} />
          <span>Randomize Layout</span>
        </button>
      </div>

      {/* Structured multi-row marquee displaying posters */}
      <div className="relative w-full overflow-hidden py-1 space-y-4">
        {/* Left & Right Vignette Shadows */}
        <div className="absolute top-0 bottom-0 left-0 w-20 bg-gradient-to-r from-[#080B11] via-[#080B11]/60 to-transparent z-10 pointer-events-none" />
        <div className="absolute top-0 bottom-0 right-0 w-20 bg-gradient-to-l from-[#080B11] via-[#080B11]/60 to-transparent z-10 pointer-events-none" />

        {/* Row 1: Left-Scrolling */}
        <div className="marquee-track overflow-hidden py-1">
          <div className={`animate-marquee-left gap-3.5 transition-opacity duration-300 ${isShuffling ? 'opacity-30' : 'opacity-100'}`}>
            {[...rows.row1, ...rows.row1].map((movie, idx) => (
              <div
                key={`row1-${idx}-${movie.title}`}
                className="relative group w-[110px] h-[160px] sm:w-[130px] sm:h-[190px] rounded-xl overflow-hidden border border-white/10 hover:border-white/25 transition-all duration-300 shadow-lg cursor-pointer shrink-0 mr-3"
                style={{ boxShadow: `0 8px 24px -6px ${movie.accent}` }}
              >
                <img
                  src={`https://image.tmdb.org/t/p/w342${movie.posterPath}`}
                  alt={movie.title}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent opacity-85 group-hover:opacity-95 transition-opacity duration-300" />
                
                <div className="absolute bottom-0 inset-x-0 p-2.5 z-10">
                  <span className="text-[8px] font-black tracking-widest text-indigo-400 uppercase block truncate">
                    {movie.tag}
                  </span>
                  <h4 className="text-[10px] sm:text-xs font-black text-white leading-tight line-clamp-2 mt-0.5">
                    {movie.title}
                  </h4>
                  <div className="flex items-center justify-between text-[8px] font-bold pt-1">
                    <span className="text-slate-400">{movie.year}</span>
                    <span className="text-amber-400 font-extrabold flex items-center gap-0.5">
                      <Star className="w-2 h-2 fill-amber-400 text-amber-400 inline" /> {movie.rating}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Row 2: Right-Scrolling */}
        <div className="marquee-track overflow-hidden py-1">
          <div className={`animate-marquee-right gap-3.5 transition-opacity duration-300 ${isShuffling ? 'opacity-30' : 'opacity-100'}`}>
            {[...rows.row2, ...rows.row2].map((movie, idx) => (
              <div
                key={`row2-${idx}-${movie.title}`}
                className="relative group w-[110px] h-[160px] sm:w-[130px] sm:h-[190px] rounded-xl overflow-hidden border border-white/10 hover:border-white/25 transition-all duration-300 shadow-lg cursor-pointer shrink-0 mr-3"
                style={{ boxShadow: `0 8px 24px -6px ${movie.accent}` }}
              >
                <img
                  src={`https://image.tmdb.org/t/p/w342${movie.posterPath}`}
                  alt={movie.title}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent opacity-85 group-hover:opacity-95 transition-opacity duration-300" />
                
                <div className="absolute bottom-0 inset-x-0 p-2.5 z-10">
                  <span className="text-[8px] font-black tracking-widest text-emerald-400 uppercase block truncate">
                    {movie.tag}
                  </span>
                  <h4 className="text-[10px] sm:text-xs font-black text-white leading-tight line-clamp-2 mt-0.5">
                    {movie.title}
                  </h4>
                  <div className="flex items-center justify-between text-[8px] font-bold pt-1">
                    <span className="text-slate-400">{movie.year}</span>
                    <span className="text-amber-400 font-extrabold flex items-center gap-0.5">
                      <Star className="w-2 h-2 fill-amber-400 text-amber-400 inline" /> {movie.rating}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Row 3: Left-Scrolling */}
        <div className="marquee-track overflow-hidden py-1">
          <div className={`animate-marquee-left gap-3.5 transition-opacity duration-300 ${isShuffling ? 'opacity-30' : 'opacity-100'}`}>
            {[...rows.row3, ...rows.row3].map((movie, idx) => (
              <div
                key={`row3-${idx}-${movie.title}`}
                className="relative group w-[110px] h-[160px] sm:w-[130px] sm:h-[190px] rounded-xl overflow-hidden border border-white/10 hover:border-white/25 transition-all duration-300 shadow-lg cursor-pointer shrink-0 mr-3"
                style={{ boxShadow: `0 8px 24px -6px ${movie.accent}` }}
              >
                <img
                  src={`https://image.tmdb.org/t/p/w342${movie.posterPath}`}
                  alt={movie.title}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent opacity-85 group-hover:opacity-95 transition-opacity duration-300" />
                
                <div className="absolute bottom-0 inset-x-0 p-2.5 z-10">
                  <span className="text-[8px] font-black tracking-widest text-cyan-400 uppercase block truncate">
                    {movie.tag}
                  </span>
                  <h4 className="text-[10px] sm:text-xs font-black text-white leading-tight line-clamp-2 mt-0.5">
                    {movie.title}
                  </h4>
                  <div className="flex items-center justify-between text-[8px] font-bold pt-1">
                    <span className="text-slate-400">{movie.year}</span>
                    <span className="text-amber-400 font-extrabold flex items-center gap-0.5">
                      <Star className="w-2 h-2 fill-amber-400 text-amber-400 inline" /> {movie.rating}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
