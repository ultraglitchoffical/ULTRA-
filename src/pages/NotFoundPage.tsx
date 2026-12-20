import React from 'react';
import { motion } from 'motion/react';
import { Home, Film, Tv, Compass, Search, ArrowLeft } from 'lucide-react';
import { usePageSEO } from '../hooks/useDocumentTitle';

export const NotFoundPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: '404 — Page Not Found | ULTRA+',
    description: 'The requested page could not be found on ULTRA+. Discover movies, TV series, and trending entertainment.',
    path: '/404',
    isPrivate: true // Enforces noindex, nofollow for search engines
  });

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-xl w-full text-center space-y-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="space-y-3"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-mono tracking-wider uppercase">
            HTTP 404 • Resource Not Found
          </div>
          <h1 className="text-6xl sm:text-7xl font-extrabold tracking-tight text-white font-nebula">
            404
          </h1>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-200">
            Lost in the Cinematic Void
          </h2>
          <p className="text-sm sm:text-base text-slate-400 max-w-md mx-auto leading-relaxed">
            The page, reel, or destination you are searching for does not exist or has been moved to a new coordinate on ULTRA+.
          </p>
        </motion.div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2" data-tv-zone="notfound-actions">
          <button
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] font-bold text-sm shadow-lg hover:opacity-90 transition-all cursor-pointer"
            id="not-found-home-btn"
          >
            <Home className="w-4 h-4" />
            <span>Return to Home</span>
          </button>

          <button
            onClick={() => onNavigate('/movies')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-slate-200 text-sm font-semibold transition-all cursor-pointer"
            id="not-found-movies-btn"
          >
            <Film className="w-4 h-4 text-sky-400" />
            <span>Explore Movies</span>
          </button>

          <button
            onClick={() => onNavigate('/series')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-slate-200 text-sm font-semibold transition-all cursor-pointer"
            id="not-found-series-btn"
          >
            <Tv className="w-4 h-4 text-purple-400" />
            <span>TV Series</span>
          </button>

          <button
            onClick={() => onNavigate('/discover')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-slate-200 text-sm font-semibold transition-all cursor-pointer"
            id="not-found-discover-btn"
          >
            <Compass className="w-4 h-4 text-emerald-400" />
            <span>Discover Hub</span>
          </button>
        </div>

        <div className="pt-4 border-t border-white/5 text-xs text-slate-500">
          Looking for a specific movie or show? Use the search bar in the navigation header or press <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-slate-300 font-mono text-[10px]">/</kbd>.
        </div>
      </div>
    </div>
  );
};
