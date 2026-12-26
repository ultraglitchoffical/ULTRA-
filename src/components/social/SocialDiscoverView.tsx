// ULTRA+ Social — Discovery & Privacy-Aware Search

import React, { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { SocialPost, SocialProfileSummary } from '../../types/social';
import { socialApi } from '../../services/socialApi';
import { useTheme } from '../../context/ThemeContext';
import { SocialPostCard } from './SocialPostCard';

interface SocialDiscoverViewProps {
  currentUserId?: string;
  canModerate?: boolean;
  onNavigate: (path: string) => void;
}

export const SocialDiscoverView: React.FC<SocialDiscoverViewProps> = ({ currentUserId, canModerate, onNavigate }) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<(SocialProfileSummary & { bio: string; viewerIsFollowing: boolean })[]>([]);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const res = await socialApi.discover(q.trim() || undefined);
      setPeople(res.people);
      setPosts(res.posts);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load discovery.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runSearch('');
  }, [runSearch]);

  const cardCls = isLight ? 'bg-white border border-black/10 text-black' : 'bg-[#0C0F15] border border-white/10 text-white';
  const mutedCls = isLight ? 'text-black/60' : 'text-zinc-400';

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => { e.preventDefault(); void runSearch(query); }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${mutedCls}`} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search members, @usernames, or movie discussions..."
            className={`w-full rounded-xl pl-10 pr-4 min-h-[44px] text-sm border ${isLight ? 'bg-white border-black/15 text-black' : 'bg-[#0C0F15] border-white/15 text-white'}`}
          />
        </div>
        <button type="submit" className={`px-5 min-h-[44px] rounded-xl text-xs font-semibold cursor-pointer ${isLight ? 'bg-black text-white' : 'bg-white text-black'}`}>
          Search
        </button>
      </form>

      {error && <p className="text-xs text-rose-400">{error}</p>}

      {loading ? (
        <p className={`text-xs ${mutedCls}`}>Searching...</p>
      ) : (
        <>
          <section className={`rounded-2xl p-5 ${cardCls}`}>
            <h3 className="text-sm font-semibold mb-3">Members</h3>
            {people.length === 0 ? (
              <p className={`text-xs ${mutedCls}`}>No discoverable members matched.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {people.map((p) => (
                  <button
                    key={p.userId}
                    type="button"
                    onClick={() => onNavigate(`/social/profile/${p.handle}`)}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${isLight ? 'border-black/10 hover:bg-black/[0.03]' : 'border-white/10 hover:bg-white/[0.04]'}`}
                  >
                    <p className="text-sm font-semibold truncate">{p.displayName}</p>
                    <p className={`text-xs truncate ${mutedCls}`}>@{p.handle}</p>
                    {p.bio && <p className={`text-xs line-clamp-2 mt-1 ${mutedCls}`}>{p.bio}</p>}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold px-1">Trending & matching posts</h3>
            {posts.length === 0 ? (
              <p className={`text-xs px-1 ${mutedCls}`}>No public posts matched.</p>
            ) : (
              posts.map((post) => (
                <SocialPostCard
                  key={post.id}
                  post={post}
                  currentUserId={currentUserId}
                  canModerate={canModerate}
                  onNavigate={onNavigate}
                  onUpdated={(u) => setPosts((prev) => prev.map((x) => (x.id === u.id ? u : x)))}
                  onDeleted={(id) => setPosts((prev) => prev.filter((x) => x.id !== id))}
                />
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
};
