// ULTRA+ Curated Discovery Collections Explorer Page (/collections, /collections/:id, /explore)
// Presents all 50 curated discovery rails with category tabs, Fero taste alignment for signed-in users,
// spotlight collection detail view, progressive rail rendering, and age-policy filtering.

import React, { useEffect, useMemo, useState, useRef } from 'react';
import {
  ArrowLeft,
  Compass,
  Layers,
  Search,
  Sparkles,
  X
} from 'lucide-react';
import { api } from '../services/api';
import { ContentItem } from '../types/index';
import {
  CuratedCategoryMeta,
  CuratedCollectionCategory,
  PopulatedCuratedCollection
} from '../types/curatedCollections';
import { ContentRow } from '../components/carousels/ContentRow';
import { ContentCard } from '../components/cards/ContentCard';
import { RowSkeleton } from '../components/ui/RatingBadge';
import { ScrollToTop } from '../components/ui/ScrollToTop';
import { useAuth } from '../context/AuthContext';
import { useUserData } from '../context/UserDataContext';
import { useTheme } from '../context/ThemeContext';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { usePageDefaultAtmosphere } from '../context/HeroAtmosphereContext';
import { ClassificationResult } from '../types/classification';
import {
  batchResolveClassifications,
  filterCatalogForPolicy
} from '../services/classification/contentPolicyEnforcer';

interface CollectionsPageProps {
  collectionId?: string;
  initialCategory?: CuratedCollectionCategory;
  onNavigate: (path: string) => void;
}

const INITIAL_VISIBLE_RAILS = 10;
const RAIL_BATCH_SIZE = 10;

export const CollectionsPage: React.FC<CollectionsPageProps> = ({
  collectionId,
  initialCategory,
  onNavigate
}) => {
  const { user, activeProfile, activeAgePolicy } = useAuth();
  const { favorites, myList, history, continueWatching, ratings, tasteProfile } = useUserData();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const [collections, setCollections] = useState<PopulatedCuratedCollection[]>([]);
  const [categories, setCategories] = useState<CuratedCategoryMeta[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<'all' | CuratedCollectionCategory>(
    initialCategory || 'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [feroAlignEnabled, setFeroAlignEnabled] = useState(true);
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_RAILS);
  const [isLoading, setIsLoading] = useState(true);
  const [spotlightCollection, setSpotlightCollection] = useState<PopulatedCuratedCollection | null>(null);
  const [classificationLookup, setClassificationLookup] = useState<Map<string, ClassificationResult>>(
    () => new Map()
  );

  const loadMoreTriggerRef = useRef<HTMLDivElement>(null);

  const hasPersonalizedSignals = useMemo(() => {
    if (tasteProfile.personalizationSettings?.enabled === false) return false;
    return (
      history.length > 0 ||
      continueWatching.length > 0 ||
      favorites.length > 0 ||
      myList.length > 0 ||
      ratings.length > 0 ||
      tasteProfile.totalSignalsCount > 0
    );
  }, [tasteProfile.personalizationSettings?.enabled, tasteProfile.totalSignalsCount, history.length, continueWatching.length, favorites.length, myList.length, ratings.length]);

  const userTasteProfileSignals = useMemo(() => {
    const topGenreIds = tasteProfile.favoriteGenres.slice(0, 6).map((g) => g.genreId);
    const dislikedGenreIds = new Set<number>([
      ...(tasteProfile.dislikedGenres || []).map((g) => g.genreId),
      ...(tasteProfile.dislikedGenreIds || [])
    ]);
    const notInterestedSet = new Set<number>(tasteProfile.notInterestedTitles || []);
    const watchedKeys = new Set<string>(tasteProfile.watchedTitleKeys || []);
    history.forEach((h) => watchedKeys.add(`${h.type}_${h.contentId}`));
    continueWatching.forEach((cw) => watchedKeys.add(`${cw.type}_${cw.tmdbId}`));

    return { topGenreIds, dislikedGenreIds, notInterestedSet, watchedKeys };
  }, [tasteProfile, history, continueWatching]);

  usePageSEO({
    title: spotlightCollection
      ? `${spotlightCollection.config.title} — Curated Collections — ULTRA+`
      : 'Curated Discovery Collections — 50 Handpicked Cinema & Series Rails — ULTRA+',
    description: spotlightCollection
      ? spotlightCollection.config.description
      : 'Explore 50 thoughtfully curated discovery collections across hidden cinema, decades, themes, television formats, and director spotlights.',
    path: collectionId ? `/collections/${collectionId}` : '/collections',
    isPrivate: false
  });

  useEffect(() => {
    let active = true;
    setIsLoading(true);

    if (collectionId) {
      Promise.all([
        api.getCuratedCollectionById(collectionId).catch(() => null),
        api.getCuratedCollections({ includeItems: false }).catch(() => null)
      ])
        .then(([detail, catalogMeta]) => {
          if (!active) return;
          setSpotlightCollection(detail);
          if (catalogMeta) setCategories(catalogMeta.categories || []);
          setIsLoading(false);
        })
        .catch(() => {
          if (active) setIsLoading(false);
        });
    } else {
      setSpotlightCollection(null);
      api
        .getCuratedCollections({ includeItems: true })
        .then((res) => {
          if (!active) return;
          setCollections(res.collections || []);
          setCategories(res.categories || []);
          setIsLoading(false);
        })
        .catch(() => {
          if (active) setIsLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [collectionId]);

  useEffect(() => {
    if (initialCategory) {
      setSelectedCategory(initialCategory);
    }
  }, [initialCategory]);

  // Reset batch window on filter changes
  useEffect(() => {
    setVisibleLimit(INITIAL_VISIBLE_RAILS);
  }, [selectedCategory, searchQuery, feroAlignEnabled]);

  // Batch-resolve classifications for age policy compliance
  useEffect(() => {
    let active = true;
    const pool: ContentItem[] = [];
    if (spotlightCollection) {
      pool.push(...spotlightCollection.items);
    } else {
      for (const col of collections) {
        pool.push(...col.items);
      }
    }
    if (pool.length === 0) return;

    batchResolveClassifications(pool, activeAgePolicy.ratingRegion)
      .then((resolved) => {
        if (active) setClassificationLookup(resolved);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [collections, spotlightCollection, activeAgePolicy.ratingRegion]);

  // Score and filter collections
  const filteredCollections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const { topGenreIds, dislikedGenreIds, notInterestedSet, watchedKeys } = userTasteProfileSignals;
    const topSet = new Set(topGenreIds);
    const shouldPersonalize = hasPersonalizedSignals && feroAlignEnabled;
    const animeAffinity = tasteProfile.formatBreakdown?.animeAffinityScore ?? 0;

    const list = collections
      .filter((col) => {
        if (!col.config.visible) return false;
        if (selectedCategory !== 'all' && col.config.category !== selectedCategory) return false;
        if (q) {
          const titleMatch = col.config.title.toLowerCase().includes(q);
          const descMatch = col.config.description.toLowerCase().includes(q);
          const catMatch = col.config.categoryLabel.toLowerCase().includes(q);
          const itemMatch = col.items.some((it) => it.title.toLowerCase().includes(q));
          if (!titleMatch && !descMatch && !catMatch && !itemMatch) return false;
        }
        return true;
      })
      .map((col) => {
        const policyItems = filterCatalogForPolicy(col.items, activeAgePolicy, classificationLookup)
          .filter((it) => !notInterestedSet.has(it.id));
        if (!shouldPersonalize) {
          return { ...col, items: policyItems, populatedCount: policyItems.length };
        }

        const unwatched = policyItems.filter(
          (it) => !watchedKeys.has(`${it.type}_${it.id}`) && !watchedKeys.has(`${it.type}:${it.id}`)
        );
        const effectiveItems = unwatched.length >= 5 ? unwatched : policyItems;

        let genreHits = 0;
        let dislikeHits = 0;
        for (const it of effectiveItems) {
          const gids = it.genreIds || [];
          if (gids.some((gid) => topSet.has(gid))) genreHits++;
          if (gids.some((gid) => dislikedGenreIds.has(gid))) dislikeHits++;
        }
        const ratio = effectiveItems.length > 0 ? genreHits / effectiveItems.length : 0;
        const penaltyRatio = effectiveItems.length > 0 ? dislikeHits / effectiveItems.length : 0;
        const animeBonus =
          animeAffinity >= 25 && col.config.title.toLowerCase().includes('anime') ? 14 : 0;
        const tasteMatchScore = Math.round(
          Math.min(
            99,
            Math.max(
              35,
              48 + ratio * 44 - penaltyRatio * 24 + animeBonus + (col.config.featured ? 5 : 0)
            )
          )
        );

        return {
          ...col,
          items: effectiveItems,
          populatedCount: effectiveItems.length,
          tasteMatchScore,
          feroHighlighted: tasteMatchScore >= 72
        };
      })
      .filter((col) => col.items.length > 0);

    if (shouldPersonalize && selectedCategory === 'all' && !q) {
      return [...list].sort(
        (a, b) =>
          (b.tasteMatchScore || 0) - (a.tasteMatchScore || 0) ||
          a.config.displayOrder - b.config.displayOrder
      );
    }

    return list;
  }, [
    collections,
    selectedCategory,
    searchQuery,
    hasPersonalizedSignals,
    feroAlignEnabled,
    userTasteProfileSignals,
    activeAgePolicy,
    classificationLookup
  ]);

  // Progressive reveal via IntersectionObserver
  useEffect(() => {
    const el = loadMoreTriggerRef.current;
    if (!el || visibleLimit >= filteredCollections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleLimit((prev) => Math.min(filteredCollections.length, prev + RAIL_BATCH_SIZE));
        }
      },
      { rootMargin: '420px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [filteredCollections.length, visibleLimit]);

  const displayedCollections = useMemo(
    () => filteredCollections.slice(0, visibleLimit),
    [filteredCollections, visibleLimit]
  );

  const leadAtmosphereItem = spotlightCollection?.items?.[0] || displayedCollections[0]?.items?.[0] || null;
  usePageDefaultAtmosphere(leadAtmosphereItem, 'collection');

  // Spotlight Collection Detail Mode (/collections/:id)
  if (collectionId) {
    const policySpotlightItems = spotlightCollection
      ? filterCatalogForPolicy(spotlightCollection.items, activeAgePolicy, classificationLookup)
      : [];

    return (
      <div className="min-h-screen pt-24 sm:pt-28 pb-24 px-4 sm:px-8 md:px-12 max-w-[1600px] mx-auto space-y-8">
        <div data-tv-zone="collections-spotlight-back">
          <button
            type="button"
            onClick={() => onNavigate('/collections')}
            className={`inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider px-3.5 py-2 rounded-lg border transition-colors cursor-pointer ${
              isLight
                ? 'border-black/15 text-black hover:bg-black/5'
                : 'border-white/15 text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Curated Collections</span>
          </button>
        </div>

        {isLoading ? (
          <div className="space-y-6">
            <div className="h-44 rounded-2xl bg-[var(--ultra-bg-secondary)] animate-pulse" />
            <RowSkeleton />
          </div>
        ) : !spotlightCollection ? (
          <div data-tv-zone="collections-spotlight-empty" className="p-10 rounded-2xl border border-white/10 text-center space-y-4">
            <h1 className="text-xl font-black">Collection Not Found</h1>
            <p className={`text-sm ${isLight ? 'text-black/70' : 'text-slate-400'}`}>
              This curated collection does not exist or may have been hidden by an administrator.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/collections')}
              className="px-4 py-2 rounded-xl bg-white text-black text-xs font-extrabold cursor-pointer"
            >
              Browse All 50 Collections
            </button>
          </div>
        ) : (
          <>
            <header
              className="relative overflow-hidden rounded-2xl border p-6 sm:p-10"
              style={{
                background: isLight
                  ? 'linear-gradient(135deg, rgba(15,23,42,0.04), rgba(15,23,42,0.09))'
                  : spotlightCollection.config.artwork.gradientCss,
                borderColor: isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)'
              }}
            >
              <div className="max-w-3xl space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold uppercase tracking-widest">
                  <span
                    className={isLight ? 'text-black/70' : 'text-slate-300'}
                  >
                    Collection #{String(spotlightCollection.config.railNumber).padStart(2, '0')}
                  </span>
                  <span className={isLight ? 'text-black/30' : 'text-white/30'}>•</span>
                  <span className={isLight ? 'text-black/80' : 'text-slate-200'}>
                    {spotlightCollection.config.categoryLabel}
                  </span>
                </div>

                <h1 className={`text-3xl sm:text-4xl font-black tracking-tight ${
                  isLight ? 'text-black' : 'text-white'
                }`}>
                  {spotlightCollection.config.title}
                </h1>

                <p className={`text-sm sm:text-base leading-relaxed ${
                  isLight ? 'text-black/80' : 'text-slate-200'
                }`}>
                  {spotlightCollection.config.description}
                </p>

                <div className={`pt-2 flex flex-wrap items-center gap-6 text-xs tabular-nums ${
                  isLight ? 'text-black/65' : 'text-slate-300'
                }`}>
                  <span>{policySpotlightItems.length} Titles Selected</span>
                  <span>Relevance Avg {spotlightCollection.deduplicationStats.averageRelevanceScore}%</span>
                  <span>{spotlightCollection.config.artwork.tagline}</span>
                </div>
              </div>
            </header>

            <section data-tv-group="grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
              {policySpotlightItems.map((item) => (
                <ContentCard
                  key={`${item.type}_${item.id}`}
                  item={item}
                  variant="poster"
                  onNavigate={onNavigate}
                />
              ))}
            </section>
          </>
        )}

        <ScrollToTop />
      </div>
    );
  }

  // Overview Mode (/collections, /explore)
  return (
    <div className="min-h-screen pt-24 sm:pt-28 pb-24 bg-transparent overflow-x-hidden">
      {/* Editorial Intro Header */}
      <section className="px-4 sm:px-8 md:px-12 max-w-[1600px] mx-auto pt-4 pb-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className={`inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] ${
              isLight ? 'text-black/65' : 'text-slate-400'
            }`}>
              <Layers className="w-3.5 h-3.5" />
              <span>ULTRA+ Editorial Discovery</span>
            </div>
            <h1 className={`text-3xl sm:text-4xl md:text-5xl font-black tracking-tight ${
              isLight ? 'text-black' : 'text-white'
            }`}>
              Curated Discovery Collections
            </h1>
            <p className={`text-sm sm:text-base leading-relaxed ${
              isLight ? 'text-black/75' : 'text-slate-300'
            }`}>
              Fifty distinct thematic collections built by era, narrative craft, television format,
              and global cinema—each populated independently to avoid repetitive feeds.
            </p>
          </div>

          {/* Search & Fero Alignment Controls */}
          <div data-tv-zone="collections-search-controls" className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <div className="relative min-w-[240px] sm:w-72">
              <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                isLight ? 'text-black/45' : 'text-slate-400'
              }`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter collections or titles..."
                aria-label="Filter curated collections or titles"
                className={`w-full pl-10 pr-9 py-2.5 rounded-xl text-xs sm:text-sm font-medium border outline-none transition-colors ${
                  isLight
                    ? 'bg-black/[0.04] border-black/15 text-black placeholder:text-black/45 focus:border-black/40'
                    : 'bg-white/[0.05] border-white/15 text-white placeholder:text-slate-400 focus:border-white/40'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {hasPersonalizedSignals && (
              <button
                type="button"
                onClick={() => setFeroAlignEnabled((prev) => !prev)}
                className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  feroAlignEnabled
                    ? isLight
                      ? 'bg-black text-white border-black'
                      : 'bg-white text-black border-white'
                    : isLight
                    ? 'bg-transparent text-black border-black/20 hover:bg-black/5'
                    : 'bg-white/5 text-slate-300 border-white/15 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{feroAlignEnabled ? 'Fero Taste Order: On' : 'Editorial Order'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Underline Category Filter Tabs (Zero-Pill Discipline) */}
        <div
          data-tv-zone="collections-category-tabs"
          role="tablist"
          aria-label="Curated collection categories"
          className={`flex items-center gap-6 overflow-x-auto no-scrollbar border-b ${
            isLight ? 'border-black/12' : 'border-white/12'
          }`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`pb-3 text-xs sm:text-sm font-bold whitespace-nowrap border-b-2 transition-colors cursor-pointer tabular-nums ${
              selectedCategory === 'all'
                ? isLight
                  ? 'border-black text-black'
                  : 'border-white text-white'
                : isLight
                ? 'border-transparent text-black/55 hover:text-black'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            All Collections ({collections.filter((c) => c.config.visible).length || 50})
          </button>

          {categories.map((cat) => {
            const isActive = selectedCategory === cat.id;
            const catCount = collections.filter((c) => c.config.visible && c.config.category === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedCategory(cat.id)}
                className={`pb-3 text-xs sm:text-sm font-bold whitespace-nowrap border-b-2 transition-colors cursor-pointer tabular-nums ${
                  isActive
                    ? isLight
                      ? 'border-black text-black'
                      : 'border-white text-white'
                    : isLight
                    ? 'border-transparent text-black/55 hover:text-black'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                {cat.label}
                {catCount > 0 ? ` (${catCount})` : ''}
              </button>
            );
          })}
        </div>
      </section>

      {/* Rail Stack */}
      {isLoading ? (
        <div className="space-y-6">
          <RowSkeleton />
          <RowSkeleton />
          <RowSkeleton />
        </div>
      ) : filteredCollections.length === 0 ? (
        <div className="px-4 sm:px-8 md:px-12 max-w-[1600px] mx-auto py-16 text-center space-y-3">
          <Compass className={`w-10 h-10 mx-auto ${isLight ? 'text-black/40' : 'text-slate-500'}`} />
          <h2 className="text-lg font-bold">No matching curated collections</h2>
          <p className={`text-sm ${isLight ? 'text-black/65' : 'text-slate-400'}`}>
            Try clearing your search filter or switching to another category tab.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {displayedCollections.map((col) => {
            const subtitlePrefix =
              col.feroHighlighted && col.tasteMatchScore
                ? `Fero ${col.tasteMatchScore}% Taste Match — `
                : '';
            return (
              <ContentRow
                key={col.config.id}
                title={col.config.title}
                subtitle={`${subtitlePrefix}${col.config.description}`}
                items={col.items}
                variant={col.config.variant}
                seeAllPath={`/collections/${col.config.id}`}
                onNavigate={onNavigate}
              />
            );
          })}

          {visibleLimit < filteredCollections.length && (
            <div ref={loadMoreTriggerRef} data-tv-zone="collections-load-more" className="py-10 flex justify-center">
              <button
                type="button"
                onClick={() =>
                  setVisibleLimit((prev) => Math.min(filteredCollections.length, prev + RAIL_BATCH_SIZE))
                }
                className={`px-6 py-2.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer tabular-nums ${
                  isLight
                    ? 'bg-black/5 border-black/15 text-black hover:bg-black/10'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
                }`}
              >
                Load More Collections ({filteredCollections.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </div>
      )}

      <ScrollToTop />
    </div>
  );
};
