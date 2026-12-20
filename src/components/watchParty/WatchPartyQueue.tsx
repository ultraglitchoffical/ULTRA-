// ULTRA+ Shared Watch Party Queue & Fero Suggestions

import React, { useState, useEffect } from 'react';
import { Search, Plus, Play, ThumbsUp, Trash2, Sparkles, Loader2 } from 'lucide-react';
import { WatchPartyQueueItem } from '../../types/watchParty';
import { ContentItem } from '../../types';
import { api } from '../../services/api';
import { watchPartyService } from '../../services/watchPartyService';
import { useToast } from '../../context/ToastContext';

interface WatchPartyQueueProps {
  partyId: string;
  currentTitle: string;
  currentUserId: string;
  isHost: boolean;
  queue: WatchPartyQueueItem[];
}

export const WatchPartyQueue: React.FC<WatchPartyQueueProps> = ({
  partyId,
  currentTitle,
  currentUserId,
  isHost,
  queue
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ContentItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isFeroSuggesting, setIsFeroSuggesting] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await api.searchContent(searchQuery);
        setSearchResults(res.slice(0, 5));
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleAddTitle = async (item: ContentItem) => {
    const res = await watchPartyService.addToQueue(partyId, item);
    if (!res.ok) {
      showToast(res.error || 'Could not add title to queue.', 'error');
      return;
    }
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleVote = async (queueItemId: string) => {
    await watchPartyService.voteQueueItem(partyId, queueItemId);
  };

  const handlePlayNext = async (queueItemId: string) => {
    if (!isHost) return;
    await watchPartyService.playQueueItem(partyId, queueItemId);
  };

  const handleRemove = async (queueItemId: string) => {
    await watchPartyService.removeFromQueue(partyId, queueItemId);
  };

  const handleAskFero = async () => {
    setIsFeroSuggesting(true);
    const ok = await watchPartyService.askFeroQueueSuggestion(partyId, currentTitle);
    if (!ok) {
      showToast('Could not fetch a trending recommendation right now.', 'error');
    }
    setIsFeroSuggesting(false);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#080A0F] p-3.5 space-y-3">
      <div data-tv-zone="wp-queue-search" className="relative shrink-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search catalog to queue next..."
          className="w-full min-h-[38px] bg-[#0C0F16] border border-white/10 rounded-lg py-2 pl-9 pr-4 text-xs text-white focus:outline-none focus:border-white/30 placeholder:text-slate-500"
        />

        {(isSearching || searchResults.length > 0) && (
          <div className="absolute left-0 right-0 top-full mt-1.5 bg-[#0C0F16] border border-white/15 rounded-xl overflow-hidden z-30 shadow-2xl p-1 space-y-1">
            {isSearching ? (
              <div className="p-3 text-xs text-slate-400">Searching...</div>
            ) : (
              searchResults.map((item) => (
                <button
                  key={`${item.type}-${item.id}`}
                  type="button"
                  onClick={() => handleAddTitle(item)}
                  className="w-full text-left p-2 hover:bg-white/10 rounded-lg flex items-center justify-between gap-2.5 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.posterPath && (
                      <img
                        src={item.posterPath}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-8 h-11 object-cover rounded bg-slate-800 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                      <p className="text-[10px] text-slate-400">{item.year} · {item.type === 'movie' ? 'Movie' : 'Series'}</p>
                    </div>
                  </div>
                  <Plus className="w-4 h-4 text-emerald-400 shrink-0" />
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div data-tv-zone="wp-queue-suggest" className="shrink-0">
        <button
          type="button"
          onClick={handleAskFero}
          disabled={isFeroSuggesting}
          className="w-full min-h-[38px] py-2 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isFeroSuggesting ? (
            <Loader2 className="w-4 h-4 animate-spin text-slate-300" />
          ) : (
            <Sparkles className="w-4 h-4 text-amber-300" />
          )}
          <span>Suggest Next Title</span>
        </button>
      </div>

      <div data-tv-zone="wp-queue-list" className="flex-1 min-h-0 overflow-y-auto space-y-2 custom-scrollbar pr-1">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 tabular-nums">
          Up Next Queue ({queue.length})
        </h4>

        {queue.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-xs">
            Queue is empty. Search above to line up movies or shows.
          </div>
        ) : (
          queue.map((item, idx) => {
            const votes = Array.isArray(item.votes) ? item.votes : [];
            const hasVoted = votes.includes(currentUserId);
            return (
              <div
                key={item.id}
                className="bg-[#0C0F16] border border-white/10 rounded-xl p-2.5 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-bold text-slate-500 w-4 text-center tabular-nums shrink-0">
                    {idx + 1}
                  </span>
                  {item.posterPath && (
                    <img
                      src={item.posterPath}
                      alt={item.title || 'Queued title'}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-9 h-12 object-cover rounded bg-slate-800 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{item.title || 'Untitled'}</p>
                    <p className="text-[10px] text-slate-400 truncate">
                      Added by {item.suggestedBy || 'Viewer'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleVote(item.id)}
                    className={`px-2 py-1.5 rounded-md border text-[11px] font-semibold flex items-center gap-1 cursor-pointer tabular-nums ${
                      hasVoted
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <ThumbsUp className="w-3 h-3" />
                    <span>{votes.length}</span>
                  </button>

                  {isHost && (
                    <button
                      type="button"
                      onClick={() => handlePlayNext(item.id)}
                      className="p-1.5 rounded-md bg-white text-black hover:bg-slate-200 cursor-pointer"
                      title="Load in room"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                  )}

                  {(item.suggestedById === currentUserId || isHost) && (
                    <button
                      type="button"
                      onClick={() => handleRemove(item.id)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-white/5 cursor-pointer"
                      title="Remove from queue"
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
