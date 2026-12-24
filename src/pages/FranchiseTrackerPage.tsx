// ULTRA+ 2.0 Franchise Tracker & Universe Engine
// Chronological, release, and essentials viewing paths with TMDB collection support, poster previews, and Queue Next integration.

import React, { useState, useMemo } from 'react';
import { Compass, CheckCircle2, Play, ListOrdered, Film } from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { useToast } from '../context/ToastContext';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { SafeImage } from '../components/ui/SafeImage';
import { resolveTmdbImageUrl, getContentDetailPath, getWatchPath } from '../utils/mediaUrl';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { ContentItem } from '../types/index';

interface FranchiseTitle {
  id: number;
  title: string;
  type: 'movie' | 'tv';
  releaseYear: number;
  chronologicalOrder: number;
  isEssential: boolean;
  posterPath: string;
}

interface FranchiseUniverse {
  id: string;
  name: string;
  tagline: string;
  titles: FranchiseTitle[];
}

const FRANCHISES: FranchiseUniverse[] = [
  {
    id: 'mcu',
    name: 'Marvel Cinematic Universe',
    tagline: 'From the first Avengers assembling to the Infinity Saga climax.',
    titles: [
      { id: 1771, title: 'Captain America: The First Avenger', type: 'movie', releaseYear: 2011, chronologicalOrder: 1, isEssential: true, posterPath: '/vSNxAJTlD0r02V9sPYpqjqDIFGI.jpg' },
      { id: 1726, title: 'Iron Man', type: 'movie', releaseYear: 2008, chronologicalOrder: 2, isEssential: true, posterPath: '/78lPtwv72eTNqFW9COBYI0dWDJa.jpg' },
      { id: 10138, title: 'Iron Man 2', type: 'movie', releaseYear: 2010, chronologicalOrder: 3, isEssential: false, posterPath: '/6WBeq4jjqDCiHWLox794t7Bm63n.jpg' },
      { id: 10195, title: 'Thor', type: 'movie', releaseYear: 2011, chronologicalOrder: 4, isEssential: false, posterPath: '/prSfAi1xGrhLQNxVSUFh61xQ4Qx.jpg' },
      { id: 24428, title: 'The Avengers', type: 'movie', releaseYear: 2012, chronologicalOrder: 5, isEssential: true, posterPath: '/RYMX2wcKCBAr24UyPD7xwmjaTn.jpg' },
      { id: 299536, title: 'Avengers: Infinity War', type: 'movie', releaseYear: 2018, chronologicalOrder: 6, isEssential: true, posterPath: '/7WsyChQLEftFiDOVTGkv3hFpyyt.jpg' },
      { id: 299534, title: 'Avengers: Endgame', type: 'movie', releaseYear: 2019, chronologicalOrder: 7, isEssential: true, posterPath: '/or06FN3Dka5tukK1e9sl16pB3iy.jpg' }
    ]
  },
  {
    id: 'starwars',
    name: 'Star Wars: The Skywalker Saga',
    tagline: 'The battle for the galaxy across generations of the Force.',
    titles: [
      { id: 1893, title: 'Episode I: The Phantom Menace', type: 'movie', releaseYear: 1999, chronologicalOrder: 1, isEssential: false, posterPath: '/6wkfovpn7Eq8dYNKaG5PY3q2oq6.jpg' },
      { id: 1894, title: 'Episode II: Attack of the Clones', type: 'movie', releaseYear: 2002, chronologicalOrder: 2, isEssential: false, posterPath: '/oZNPzxqM2s5DyVWUn092e3NZqG0.jpg' },
      { id: 1895, title: 'Episode III: Revenge of the Sith', type: 'movie', releaseYear: 2005, chronologicalOrder: 3, isEssential: true, posterPath: '/xfSAoB4QEc5Egx6obVgwnma9NVH.jpg' },
      { id: 11, title: 'Episode IV: A New Hope', type: 'movie', releaseYear: 1977, chronologicalOrder: 4, isEssential: true, posterPath: '/6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg' },
      { id: 1891, title: 'Episode V: The Empire Strikes Back', type: 'movie', releaseYear: 1980, chronologicalOrder: 5, isEssential: true, posterPath: '/nNAeTmF4CtdSgMDplXTDPOpYzsX.jpg' },
      { id: 1892, title: 'Episode VI: Return of the Jedi', type: 'movie', releaseYear: 1983, chronologicalOrder: 6, isEssential: true, posterPath: '/jQYlydvHm3kUix1f8prMxrNUmdk.jpg' }
    ]
  },
  {
    id: 'dune',
    name: 'Dune: Arrakis Chronicles',
    tagline: 'Frank Herbert’s sweeping sci-fi epic directed by Denis Villeneuve.',
    titles: [
      { id: 438631, title: 'Dune: Part One', type: 'movie', releaseYear: 2021, chronologicalOrder: 1, isEssential: true, posterPath: '/d5NXSklXo0qyIYkgV94XAgMIckC.jpg' },
      { id: 693134, title: 'Dune: Part Two', type: 'movie', releaseYear: 2024, chronologicalOrder: 2, isEssential: true, posterPath: '/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg' }
    ]
  }
];

export const FranchiseTrackerPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { history, addToWatchQueue, isInWatchQueue } = useUserData();
  const { showToast } = useToast();
  const [selectedUniverse, setSelectedUniverse] = useState<string>('mcu');
  const [orderMode, setOrderMode] = useState<'chronological' | 'release' | 'essentials'>('chronological');

  const currentFranchise = FRANCHISES.find((f) => f.id === selectedUniverse) || FRANCHISES[0];

  const policyPool = useMemo<Partial<ContentItem>[]>(
    () =>
      currentFranchise.titles.map((t) => ({
        id: t.id,
        tmdbId: t.id,
        type: t.type,
        title: t.title,
        year: t.releaseYear
      })),
    [currentFranchise]
  );

  const { filteredItems: allowedFranchiseItems, isCheckingPolicy } = usePolicyFilteredItems(
    policyPool,
    policyPool.length > 0
  );

  const policyAllowedTitles = useMemo(() => {
    if (isCheckingPolicy) return [];
    const allowedSet = new Set(allowedFranchiseItems.map((i) => `${i.type}:${i.tmdbId || i.id}`));
    return currentFranchise.titles.filter((t) => allowedSet.has(`${t.type}:${t.id}`));
  }, [currentFranchise.titles, allowedFranchiseItems, isCheckingPolicy]);

  const orderedTitles = useMemo(() => {
    return [...policyAllowedTitles]
      .sort((a, b) => {
        if (orderMode === 'chronological') return a.chronologicalOrder - b.chronologicalOrder;
        if (orderMode === 'release') return a.releaseYear - b.releaseYear;
        return (b.isEssential ? 1 : 0) - (a.isEssential ? 1 : 0);
      })
      .filter((t) => (orderMode === 'essentials' ? t.isEssential : true));
  }, [policyAllowedTitles, orderMode]);

  const watchedCount = policyAllowedTitles.filter((t) =>
    history.some((h) => h && h.contentId === t.id)
  ).length;

  const progressPercent = policyAllowedTitles.length > 0
    ? Math.round((watchedCount / policyAllowedTitles.length) * 100)
    : 0;

  const nextUnwatched = orderedTitles.find((t) => !history.some((h) => h && h.contentId === t.id)) || orderedTitles[0];

  const handleQueueNextUnwatched = async () => {
    if (!nextUnwatched) return;
    if (isInWatchQueue(nextUnwatched.id, nextUnwatched.type)) {
      showToast(`"${nextUnwatched.title}" is already in your Watch Queue.`, 'info');
      return;
    }
    await addToWatchQueue({
      id: nextUnwatched.id,
      tmdbId: nextUnwatched.id,
      title: nextUnwatched.title,
      type: nextUnwatched.type,
      overview: '',
      posterPath: nextUnwatched.posterPath,
      backdropPath: null,
      releaseDate: `${nextUnwatched.releaseYear}-01-01`,
      year: nextUnwatched.releaseYear,
      rating: 0,
      voteCount: 0,
      genres: []
    });
    showToast(`Queued "${nextUnwatched.title}" as next in universe.`, 'success');
  };

  const universeTabNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'horizontal',
    itemCount: FRANCHISES.length,
    loop: true
  });

  const orderTabNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'horizontal',
    itemCount: 3,
    loop: true
  });

  const roadmapNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'vertical',
    itemCount: orderedTitles.length
  });

  return (
    <div className="min-h-screen pb-28 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[var(--ultra-border-subtle)]">
        <div>
          <div className="flex items-center gap-2 text-[var(--ultra-accent)] text-xs font-semibold mb-1.5">
            <Compass className="w-4 h-4" />
            <span>Franchise &amp; Universe Tracker</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[var(--ultra-text-primary)] tracking-tight">
            Franchise Progress
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] mt-1.5">
            Track your completion across major film universes in chronological, release, or essentials order.
          </p>
        </div>

        {/* Universe Selector */}
        <div
          ref={universeTabNav.containerRef}
          {...universeTabNav.containerProps}
          data-tv-zone="franchise-universes"
          role="tablist"
          aria-label="Franchise universe selector"
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--ultra-surface-primary)] border border-[var(--ultra-border-subtle)] self-start sm:self-auto"
        >
          {FRANCHISES.map((f, idx) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={selectedUniverse === f.id}
              {...universeTabNav.getItemProps(idx)}
              onClick={() => setSelectedUniverse(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                selectedUniverse === f.id
                  ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]'
                  : 'text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
              }`}
            >
              {f.name.split(':')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Progress & Universe Banner */}
      <div className="p-6 sm:p-8 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-3xl font-black text-[var(--ultra-text-primary)]">
              {currentFranchise.name}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] mt-1">
              {currentFranchise.tagline}
            </p>
          </div>

          <div data-tv-zone="franchise-queue-next" className="flex items-center gap-4">
            <div className="text-right tabular-nums">
              <div className="text-lg font-black text-[var(--ultra-text-primary)]">
                {watchedCount} / {policyAllowedTitles.length}
              </div>
              <div className="text-xs text-[var(--ultra-text-tertiary)]">
                {progressPercent}% Watched
              </div>
            </div>
            {nextUnwatched && (
              <button
                onClick={() => void handleQueueNextUnwatched()}
                className="px-3.5 py-2 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] text-xs font-semibold hover:bg-[var(--ultra-surface-secondary)] flex items-center gap-1.5 cursor-pointer"
              >
                <ListOrdered className="w-3.5 h-3.5 text-[var(--ultra-accent)]" />
                <span>Queue Next</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-2 rounded-full bg-[var(--ultra-bg-primary)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--ultra-accent)] transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Order Mode Selector */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--ultra-border-subtle)]">
          <span className="text-xs font-semibold text-[var(--ultra-text-tertiary)]">Viewing Order:</span>
          <div
            ref={orderTabNav.containerRef}
            {...orderTabNav.containerProps}
            data-tv-zone="franchise-order-tabs"
            role="tablist"
            aria-label="Viewing path order"
            className="flex items-center gap-1 p-1 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)]"
          >
            <button
              role="tab"
              aria-selected={orderMode === 'chronological'}
              {...orderTabNav.getItemProps(0)}
              onClick={() => setOrderMode('chronological')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                orderMode === 'chronological'
                  ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]'
                  : 'text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
              }`}
            >
              Timeline Order
            </button>
            <button
              role="tab"
              aria-selected={orderMode === 'release'}
              {...orderTabNav.getItemProps(1)}
              onClick={() => setOrderMode('release')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                orderMode === 'release'
                  ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]'
                  : 'text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
              }`}
            >
              Release Order
            </button>
            <button
              role="tab"
              aria-selected={orderMode === 'essentials'}
              {...orderTabNav.getItemProps(2)}
              onClick={() => setOrderMode('essentials')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                orderMode === 'essentials'
                  ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]'
                  : 'text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
              }`}
            >
              Essentials Only
            </button>
          </div>
        </div>
      </div>

      {/* Titles Timeline Sequence */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-[var(--ultra-text-primary)] tabular-nums">
          Universe Roadmap ({orderedTitles.length} Titles)
        </h3>

        <div
          ref={roadmapNav.containerRef}
          {...roadmapNav.containerProps}
          data-tv-zone="franchise-roadmap"
          role="list"
          aria-label="Universe roadmap"
          className="space-y-3"
        >
          {orderedTitles.map((item, index) => {
            const isWatched = history.some((h) => h && h.contentId === item.id);
            const detailPath = getContentDetailPath(item);
            const watchPath = getWatchPath(item);
            const posterSrc = resolveTmdbImageUrl(item.posterPath, 'w185');

            return (
              <div
                key={`franchise_title_${item.id}`}
                role="listitem"
                {...roadmapNav.getItemProps(index, {
                  onActivate: () => onNavigate(detailPath)
                })}
                className={`p-3.5 sm:p-4 rounded-2xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ultra-accent)] ${
                  isWatched
                    ? 'border-emerald-500/30 bg-emerald-950/10'
                    : 'border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)]'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-full bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] flex items-center justify-center font-bold text-xs text-[var(--ultra-text-primary)] shrink-0 tabular-nums">
                    {index + 1}
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate(detailPath)}
                    className="w-11 h-16 rounded-lg overflow-hidden bg-[var(--ultra-surface-secondary)] shrink-0 cursor-pointer"
                  >
                    {posterSrc ? (
                      <SafeImage src={posterSrc} alt={item.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[var(--ultra-text-tertiary)]">
                        <Film className="w-4 h-4" />
                      </div>
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onNavigate(detailPath)}
                        className="text-sm font-bold text-[var(--ultra-text-primary)] hover:text-[var(--ultra-accent)] truncate text-left cursor-pointer"
                      >
                        {item.title}
                      </button>
                      {isWatched && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Watched</span>
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--ultra-text-tertiary)] mt-0.5 tabular-nums">
                      {item.releaseYear} · Timeline #{item.chronologicalOrder}
                      {item.isEssential ? ' · Essential chapter' : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    onClick={() => onNavigate(detailPath)}
                    className="px-3.5 py-2 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] text-xs font-semibold hover:bg-[var(--ultra-surface-secondary)] cursor-pointer"
                  >
                    Details
                  </button>
                  <button
                    onClick={() => onNavigate(watchPath)}
                    className="px-4 py-2 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Watch</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
