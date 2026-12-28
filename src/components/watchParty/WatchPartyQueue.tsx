// ULTRA+ Shared Watch Party Queue with Age-Policy Filtering & Error Handling

import React, { useState, useEffect, useRef } from 'react';
import { Search, Plus, Play, ThumbsUp, Trash2, Sparkles, Loader2, Film, Tv, X } from 'lucide-react';
import { WatchPartyQueueItem } from '../../types/watchParty';
import { ContentItem } from '../../types';
import { ProfileAgePolicy } from '../../types/classification';
import { evaluateItemAccess, isPolicyRestricted } from '../../services/classification/contentPolicyEnforcer';
import { resolveTmdbImageUrl } from '../../utils/mediaUrl';
import { api } from '../../services/api';
import { watchPartyService } from '../../services/watchPartyService';
import { useToast } from '../../context/ToastContext';

interface WatchPartyQueueProps {
  partyId: string;
  currentTitle: string;
  currentUserId: string;
  isHost: boolean;
  queue: WatchPartyQueueItem[];
  roomPolicy?: ProfileAgePolicy;
}

export const WatchPartyQueue: React.FC<WatchPartyQueueProps> = ({
  partyId,
  currentTitle,
  currentUserId,
  isHost,
  queue,
  roomPolicy
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ContentItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [brokenPosters, setBrokenPosters] = useState<Record<string, boolean>>({});
  const searchRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setIsDropdownOpen(false);
      return;
    }

    let cancelled = false;
    setIsDropdownOpen(true);
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const res = await api.searchContent(q);
        if (cancelled) return;
        const filtered =
          roomPolicy && isPolicyRestricted(roomPolicy)
            ? res.filter((item) => evaluateItemAccess(item, roomPolicy).allowed)
            : res;
        setSearchResults(filtered.slice(0, 6));
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, roomPolicy]);

  useEffect(() => {
    if (!isDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDropdownOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isDropdownOpen]);

  const handleAddTitle = async (item: ContentItem) => {
    const res = await watchPartyService.addToQueue(partyId, item);
    if (!res.ok) {
      showToast(res.error || 'Could not add title to queue.', 'error');
      return;
    }
    showToast(`Added ${item.title} to queue.`, 'success');
    setSearchQuery('');
    setSearchResults([]);
    setIsDropdownOpen(false);
  };

  const handleVote = async (queueItemId: string) => {
    const ok = await watchPartyService.voteQueueItem(partyId, queueItemId);
    if (!ok) showToast('Could not record your vote.', 'error');
  };

  const handlePlayNext = async (queueItemId: string, title?: string) => {
    if (!isHost) return;
    const ok = await watchPartyService.playQueueItem(partyId, queueItemId);
    if (ok) {
      showToast(title ? `Loading ${title}...` : 'Loading next title...', 'info');
    } else {
      showToast('Could not load that title in the room.', 'error');
    }
  };

  const handleRemove = async (queueItemId: string) => {
    const ok = await watchPartyService.removeFromQueue(partyId, queueItemId);
    if (!ok) showToast('Could not remove item from queue.', 'error');
  };

  const handleSuggestTrending = async () => {
    setIsSuggesting(true);
    try {
      const ok = await watchPartyService.askFeroQueueSuggestion(partyId, currentTitle);
      if (!ok) {
        showToast('Could not add a trending title right now.', 'error');
      }
    } finally {
      setIsSuggesting(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-transparent p-3.5 sm:p-4 space-y-3">
      <div ref={searchRef} data-tv-zone="wp-queue-search" className="relative shrink-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onFocus={() => {
            if (searchQuery.trim()) setIsDropdownOpen(true);
          }}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search movies or series to queue..."
          className="w-full min-h-[40px] bg-white/[0.06] border border-white/[0.12] rounded-2xl py-2 pl-9 pr-9 text-xs text-white focus:outline-none focus:border-white/35 placeholder:text-slate-400"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="Clear queue search"
            onClick={() => {
              setSearchQuery('');
              setSearchResults([]);
              setIsDropdownOpen(false);
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {isDropdownOpen && searchQuery.trim() && (
          <div className="wp-glass-elevated absolute left-0 right-0 top-full mt-1.5 rounded-2xl overflow-hidden z-30 p-1.5 max-h-[280px] overflow-y-auto">
            {isSearching ? (
              <div className="p-3 text-xs text-slate-300">Searching...</div>
            ) : searchResults.length === 0 ? (
              <div className="p-3 text-xs text-slate-400">No matching titles found.</div>
            ) : (
              searchResults.map((item) => {
                const key = `search-${item.type}-${item.id}`;
                const poster = item.posterPath ? resolveTmdbImageUrl(item.posterPath, 'w92') : '';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleAddTitle(item)}
                    className="w-full text-left p-2 hover:bg-white/[0.1] rounded-xl flex items-center justify-between gap-2.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {poster && !brokenPosters[key] ? (
                        <img
                          src={poster}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenPosters((p) => ({ ...p, [key]: true }))}
                          className="w-8 h-11 object-cover rounded-lg bg-neutral-900 shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-11 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0 text-slate-400">
                          {item.type === 'tv' ? <Tv className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5" />}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">{item.title}</p>
                        <p className="text-[11px] text-slate-400">
                          {item.year ? `${item.year} · ` : ''}
                          {item.type === 'movie' ? 'Movie' : 'Series'}
                        </p>
                      </div>
                    </div>
                    <Plus className="w-4 h-4 text-white shrink-0" />
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        data-tv-zone="wp-queue-suggest"
        onClick={handleSuggestTrending}
        disabled={isSuggesting}
        className="w-full min-h-[40px] py-2 px-3 rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.1] text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
      >
        {isSuggesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-sky-300" />}
        <span>Add Trending Pick</span>
      </button>

      <div data-tv-zone="wp-queue-list" className="flex-1 min-h-0 overflow-y-auto space-y-2 custom-scrollbar">
        <h4 className="text-xs font-semibold text-slate-300 tabular-nums pt-1">
          Up Next · {queue.length}
        </h4>

        {queue.length === 0 ? (
          <div className="text-center py-10 text-slate-400 text-xs">
            Queue is empty. Add a movie or show to watch next.
          </div>
        ) : (
          queue.map((item, idx) => {
            const votes = Array.isArray(item.votes) ? item.votes : [];
            const hasVoted = votes.includes(currentUserId);
            const poster = item.posterPath ? resolveTmdbImageUrl(item.posterPath, 'w92') : '';
            const key = `q-${item.id}`;
            return (
              <div
                key={item.id}
                className="bg-white/[0.05] hover:bg-white/[0.08] border border-white/[0.08] rounded-2xl p-2.5 flex items-center justify-between gap-2.5 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-medium text-slate-600 w-4 text-center tabular-nums shrink-0">
                    {idx + 1}
                  </span>
                  {poster && !brokenPosters[key] ? (
                    <img
                      src={poster}
                      alt={item.title || 'Queued title'}
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenPosters((p) => ({ ...p, [key]: true }))}
                      className="w-9 h-12 object-cover rounded bg-neutral-900 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-12 rounded bg-white/[0.05] flex items-center justify-center shrink-0 text-slate-600">
                      {item.type === 'tv' ? <Tv className="w-4 h-4" /> : <Film className="w-4 h-4" />}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{item.title || 'Untitled'}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {item.suggestedBy || 'Viewer'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleVote(item.id)}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer tabular-nums transition-colors ${
                      hasVoted
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.1]'
                    }`}
                  >
                    <ThumbsUp className="w-3 h-3" />
                    <span>{votes.length}</span>
                  </button>

                  {isHost && (
                    <button
                      type="button"
                      onClick={() => handlePlayNext(item.id, item.title)}
                      className="p-1.5 rounded-lg bg-white text-black hover:bg-neutral-200 cursor-pointer"
                      title="Load in room"
                      aria-label={`Play ${item.title || 'item'} now`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                  )}

                  {(item.suggestedById === currentUserId || isHost) && (
                    <button
                      type="button"
                      onClick={() => handleRemove(item.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-white/[0.06] cursor-pointer"
                      title="Remove from queue"
                      aria-label={`Remove ${item.title || 'item'}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
