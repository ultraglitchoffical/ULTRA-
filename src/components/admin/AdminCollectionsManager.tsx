// ULTRA+ Admin Editorial Collections Manager
// Controls visibility, featured status, ordering, card counts, priority pinning, exclusions,
// and real-time cross-rail deduplication audit metrics for all 50 curated discovery rails.

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import {
  CuratedCategoryMeta,
  CuratedCollectionCategory,
  CuratedCollectionsAuditReport,
  CuratedEditorialRef,
  PopulatedCuratedCollection
} from '../../types/curatedCollections';

function formatRefs(refs: CuratedEditorialRef[]): string {
  return (refs || []).map((r) => `${r.type}:${r.tmdbId}`).join(', ');
}

function parseRefs(input: string): CuratedEditorialRef[] {
  if (!input.trim()) return [];
  const results: CuratedEditorialRef[] = [];
  const seen = new Set<string>();
  for (const rawToken of input.split(',')) {
    const token = rawToken.trim().toLowerCase();
    if (!token) continue;
    const colonMatch = token.match(/^(movie|tv):(\d+)$/);
    if (colonMatch) {
      const type = colonMatch[1] as 'movie' | 'tv';
      const tmdbId = parseInt(colonMatch[2], 10);
      const key = `${type}:${tmdbId}`;
      if (!seen.has(key) && tmdbId > 0) {
        seen.add(key);
        results.push({ type, tmdbId });
      }
    } else if (/^\d+$/.test(token)) {
      const tmdbId = parseInt(token, 10);
      const key = `movie:${tmdbId}`;
      if (!seen.has(key) && tmdbId > 0) {
        seen.add(key);
        results.push({ type: 'movie', tmdbId });
      }
    }
  }
  return results;
}

export const AdminCollectionsManager: React.FC = () => {
  const { showToast } = useToast();
  const [collections, setCollections] = useState<PopulatedCuratedCollection[]>([]);
  const [categories, setCategories] = useState<CuratedCategoryMeta[]>([]);
  const [audit, setAudit] = useState<CuratedCollectionsAuditReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CuratedCollectionCategory>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Per-rail draft state for expanded editor
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        title: string;
        description: string;
        displayOrder: number;
        maxCardCount: number;
        priorityText: string;
        excludedText: string;
      }
    >
  >({});

  const loadCollections = async () => {
    setIsLoading(true);
    try {
      const res = await api.getAdminCuratedCollections();
      setCollections(res.collections || []);
      setCategories(res.categories || []);
      setAudit(res.audit || null);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load curated collections', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCollections();
  }, []);

  const filteredCollections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return collections.filter((c) => {
      if (categoryFilter !== 'all' && c.config.category !== categoryFilter) return false;
      if (q) {
        return (
          c.config.title.toLowerCase().includes(q) ||
          c.config.id.toLowerCase().includes(q) ||
          c.config.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [collections, searchQuery, categoryFilter]);

  const toggleExpand = (col: PopulatedCuratedCollection) => {
    const id = col.config.id;
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        title: col.config.title,
        description: col.config.description,
        displayOrder: col.config.displayOrder,
        maxCardCount: col.config.maxCardCount,
        priorityText: formatRefs(col.config.priorityIds),
        excludedText: formatRefs(col.config.excludedIds)
      }
    }));
    setExpandedId(id);
  };

  const handleQuickPatch = async (
    id: string,
    patch: { visible?: boolean; featured?: boolean; autoRefresh?: boolean }
  ) => {
    setSavingId(id);
    try {
      await api.updateAdminCuratedCollection(id, patch);
      showToast('Collection setting updated', 'success');
      await loadCollections();
    } catch (err: any) {
      showToast(err?.message || 'Failed to update collection', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveDraft = async (id: string) => {
    const d = drafts[id];
    if (!d) return;
    setSavingId(id);
    try {
      await api.updateAdminCuratedCollection(id, {
        title: d.title,
        description: d.description,
        displayOrder: Number(d.displayOrder),
        maxCardCount: Number(d.maxCardCount),
        priorityIds: parseRefs(d.priorityText),
        excludedIds: parseRefs(d.excludedText)
      });
      showToast('Editorial changes saved and caches refreshed', 'success');
      await loadCollections();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save changes', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleResetRail = async (id: string) => {
    setSavingId(id);
    try {
      await api.resetAdminCuratedCollection(id);
      showToast(id === 'all' ? 'All 50 rails reset to defaults' : 'Collection reset to default config', 'success');
      setExpandedId(null);
      await loadCollections();
    } catch (err: any) {
      showToast(err?.message || 'Failed to reset collection', 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Deduplication Audit KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
          <span className="text-[11px] font-semibold text-slate-400">New Curated Rails</span>
          <p className="text-2xl font-extrabold text-white tabular-nums">
            {audit?.totalNewRails ?? 50}
          </p>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {audit?.visibleNewRails ?? 50} Visible • {audit?.populatedRailsCount ?? 50} Populated
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
          <span className="text-[11px] font-semibold text-slate-400">Populated Slots</span>
          <p className="text-2xl font-extrabold text-white tabular-nums">
            {audit?.totalPopulatedSlots ?? '—'}
          </p>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {audit?.uniqueTitlesAcrossNewRails ?? '—'} Unique Titles
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
          <span className="text-[11px] font-semibold text-slate-400">Max Pairwise Overlap</span>
          <p className="text-2xl font-extrabold text-white tabular-nums">
            {audit ? `${audit.maxPairwiseOverlap} / 2` : '—'}
          </p>
          <span className="text-[11px] text-emerald-300 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>{audit?.pairsExceedingTwoShared?.length === 0 ? 'All pairs <= 2 shared' : 'Audit checked'}</span>
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400">Editorial Overrides</span>
            <p className="text-xs text-slate-300 mt-1">
              Pin titles (`movie:123`), hide/feature rails, or adjust Home rotation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleResetRail('all')}
            disabled={savingId === 'all' || isLoading}
            className="mt-2 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset All 50 Rails</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-1 items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search collection title or ID..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white outline-none focus:border-white/40"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as any)}
            className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white outline-none"
          >
            <option value="all">All 6 Categories ({collections.length})</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={loadCollections}
          disabled={isLoading}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Audit</span>
        </button>
      </div>

      {/* Rail List */}
      {isLoading ? (
        <div className="p-12 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-center text-slate-400 text-xs gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>Evaluating 50 curated discovery rails...</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredCollections.map((col) => {
            const cfg = col.config;
            const isExpanded = expandedId === cfg.id;
            const isBusy = savingId === cfg.id;
            const draft = drafts[cfg.id];

            return (
              <div
                key={cfg.id}
                className="rounded-2xl bg-slate-900/60 border border-slate-800 overflow-hidden"
              >
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-[11px] font-mono font-bold text-slate-400 tabular-nums">
                        #{String(cfg.railNumber).padStart(2, '0')}
                      </span>
                      <h4 className="text-sm font-extrabold text-white truncate">{cfg.title}</h4>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {cfg.categoryLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-1">{cfg.description}</p>
                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400 tabular-nums pt-0.5">
                      <span className="text-slate-200 font-semibold">{col.populatedCount} Cards</span>
                      <span>Avg Score {col.deduplicationStats.averageRelevanceScore}%</span>
                      <span>Max Pair Overlap {col.deduplicationStats.crossRailSharedPairsMax}</span>
                      <span className="truncate max-w-xs">{col.sourceSummary}</span>
                    </div>
                  </div>

                  {/* Quick Editorial Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickPatch(cfg.id, { visible: !cfg.visible })}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                        cfg.visible
                          ? 'bg-white text-black border-white'
                          : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-white'
                      }`}
                    >
                      {cfg.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{cfg.visible ? 'Visible' : 'Hidden'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickPatch(cfg.id, { featured: !cfg.featured })}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                        cfg.featured
                          ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                          : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-white'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{cfg.featured ? 'Featured' : 'Standard'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickPatch(cfg.id, { autoRefresh: !cfg.autoRefresh })}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                        cfg.autoRefresh
                          ? 'bg-white/10 text-white border-white/25'
                          : 'bg-slate-950 text-slate-400 border-slate-700'
                      }`}
                    >
                      {cfg.autoRefresh ? 'Auto-Rotate' : 'Pinned Static'}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleExpand(col)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Edit</span>
                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>
                </div>

                {/* Expanded Editor Drawer */}
                {isExpanded && draft && (
                  <div className="p-4 pt-3 border-t border-slate-800 bg-slate-950/60 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[11px] font-bold text-slate-400">Collection Title</label>
                        <input
                          type="text"
                          value={draft.title}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [cfg.id]: { ...prev[cfg.id], title: e.target.value }
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-400">Display Order</label>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={draft.displayOrder}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [cfg.id]: { ...prev[cfg.id], displayOrder: Number(e.target.value) }
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none tabular-nums"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-400">Max Card Count</label>
                        <input
                          type="number"
                          min={4}
                          max={24}
                          value={draft.maxCardCount}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [cfg.id]: { ...prev[cfg.id], maxCardCount: Number(e.target.value) }
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-400">Description</label>
                      <input
                        type="text"
                        value={draft.description}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [cfg.id]: { ...prev[cfg.id], description: e.target.value }
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-400">
                          Pinned Priority IDs (e.g. movie:27205, tv:1396)
                        </label>
                        <input
                          type="text"
                          value={draft.priorityText}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [cfg.id]: { ...prev[cfg.id], priorityText: e.target.value }
                            }))
                          }
                          placeholder="movie:27205, tv:1396"
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-400">
                          Excluded IDs (e.g. movie:550, tv:1399)
                        </label>
                        <input
                          type="text"
                          value={draft.excludedText}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [cfg.id]: { ...prev[cfg.id], excludedText: e.target.value }
                            }))
                          }
                          placeholder="movie:550"
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <p className="text-[11px] text-slate-400 truncate">
                        Active Titles: {col.items.map((i) => i.title).join(' · ')}
                      </p>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleResetRail(cfg.id)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Rail</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveDraft(cfg.id)}
                          className="px-4 py-1.5 rounded-lg bg-white hover:bg-slate-200 text-xs font-extrabold text-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isBusy ? 'Saving...' : 'Save Changes'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
