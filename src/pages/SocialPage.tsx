// ULTRA+ Social Page — Main Hub Shell
// Discovered via More -> Social (desktop) and Mobile Navigation Drawer.
// Strictly preserves existing ULTRA+ design tokens, dark/light themes, and personalization isolation.

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  Bookmark,
  Compass,
  Home,
  Info,
  Lock,
  MessageSquare,
  Phone,
  RefreshCw,
  Shield,
  ShieldAlert,
  Users
} from 'lucide-react';
import { SocialPost } from '../types/social';
import { socialApi } from '../services/socialApi';
import { COMMUNITY_BRAND, mergeUniqueById } from '../config/communityBrand';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { useTheme } from '../context/ThemeContext';
import { SocialInfoSection } from '../components/social/SocialInfoSection';
import { SocialSetupCard } from '../components/social/SocialSetupCard';
import { SocialPostComposer } from '../components/social/SocialPostComposer';
import { SocialPostCard } from '../components/social/SocialPostCard';
import { SocialStoriesSection } from '../components/social/SocialStoriesSection';
import { SocialDiscoverView } from '../components/social/SocialDiscoverView';
import { SocialProfileView } from '../components/social/SocialProfileView';
import { SocialMessagesView } from '../components/social/SocialMessagesView';
import { SocialCallsView } from '../components/social/SocialCallsView';
import { SocialNotificationsView } from '../components/social/SocialNotificationsView';
import { SocialPrivacyCenter } from '../components/social/SocialPrivacyCenter';
import { SocialAdminAndModPanel } from '../components/social/SocialAdminAndModPanel';

interface SocialPageProps {
  route: string;
  onNavigate: (path: string) => void;
}

type SocialSection =
  | 'feed'
  | 'info'
  | 'discover'
  | 'messages'
  | 'calls'
  | 'notifications'
  | 'saved'
  | 'privacy'
  | 'moderation'
  | 'admin'
  | 'profile'
  | 'post';

function parseSocialRoute(route: string): { section: SocialSection; param?: string } {
  const clean = route.split('?')[0].replace(/^\/social\/?/, '');
  if (!clean) return { section: 'feed' };
  const [first, second] = clean.split('/');
  if (first === 'info') return { section: 'info' };
  if (first === 'discover') return { section: 'discover' };
  if (first === 'messages') return { section: 'messages' };
  if (first === 'calls') return { section: 'calls' };
  if (first === 'notifications') return { section: 'notifications' };
  if (first === 'saved') return { section: 'saved' };
  if (first === 'privacy') return { section: 'privacy' };
  if (first === 'moderation') return { section: 'moderation' };
  if (first === 'admin') return { section: 'admin' };
  if (first === 'profile' && second) return { section: 'profile', param: decodeURIComponent(second) };
  if (first === 'post' && second) return { section: 'post', param: decodeURIComponent(second) };
  return { section: 'feed' };
}

export const SocialPage: React.FC<SocialPageProps> = ({ route, onNavigate }) => {
  const { user, isKidsMode } = useAuth();
  const { status, profile, loading, setupError, unreadNotifications, refreshStatus, refreshProfile, setProfile } = useSocial();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const { section, param } = parseSocialRoute(route);
  const [feedTab, setFeedTab] = useState<'home' | 'following' | 'trending'>('home');
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [singlePost, setSinglePost] = useState<SocialPost | null>(null);
  const [feedLoading, setFeedLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [pendingMessageTarget, setPendingMessageTarget] = useState<string | null>(null);
  const [pendingCallTarget, setPendingCallTarget] = useState<{ userId: string; callType: 'voice' | 'video' } | null>(null);

  const canModerate = status?.userRole === 'moderator' || status?.userRole === 'admin';
  const isAdmin = status?.userRole === 'admin';
  const canAccessFull = Boolean(status?.canAccessFullSocial);

  const loadFeed = useCallback(async (cursor?: string | null) => {
    if (!canAccessFull || !profile) return;
    if (cursor) {
      setLoadingMore(true);
    } else {
      setFeedLoading(true);
    }
    try {
      const tab = section === 'saved' ? 'saved' : feedTab;
      const res = await socialApi.getFeed({ tab, before: cursor || undefined });
      setPosts((prev) => (cursor ? mergeUniqueById(prev, res.items) : res.items));
      setNextCursor(res.nextCursor);
      setFeedError(null);
    } catch (err: any) {
      setFeedError(err?.message || 'Unable to load feed.');
    } finally {
      setFeedLoading(false);
      setLoadingMore(false);
    }
  }, [canAccessFull, profile, section, feedTab]);

  useEffect(() => {
    if (section === 'feed' || section === 'saved') {
      void loadFeed();
    }
    if (section === 'post' && param) {
      void (async () => {
        try {
          setSinglePost(await socialApi.getPost(param));
          setFeedError(null);
        } catch (err: any) {
          setSinglePost(null);
          setFeedError(err?.message || 'Post unavailable.');
        }
      })();
    }
  }, [section, param, loadFeed]);

  const mutedCls = isLight ? 'text-black/60' : 'text-zinc-400';
  const navItems: { id: SocialSection; label: string; path: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'feed', label: 'Feed', path: '/social', icon: Home },
    { id: 'discover', label: 'Discover', path: '/social/discover', icon: Compass },
    { id: 'messages', label: 'Messages', path: '/social/messages', icon: MessageSquare },
    { id: 'calls', label: 'Calls', path: '/social/calls', icon: Phone },
    { id: 'notifications', label: 'Alerts', path: '/social/notifications', icon: Bell, badge: unreadNotifications },
    { id: 'saved', label: 'Saved', path: '/social/saved', icon: Bookmark },
    { id: 'privacy', label: 'Privacy', path: '/social/privacy', icon: Shield },
    { id: 'info', label: 'Release', path: '/social/info', icon: Info },
    ...(canModerate ? [{ id: 'moderation' as const, label: 'Moderation', path: '/social/moderation', icon: ShieldAlert }] : []),
    ...(isAdmin ? [{ id: 'admin' as const, label: 'Admin', path: '/social/admin', icon: Lock }] : [])
  ];

  // Kids Mode safety guard — do not expose adult social surfaces inside Kids viewing mode
  if (isKidsMode) {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-28 pb-16">
        <div className={`rounded-2xl p-8 border text-center ${isLight ? 'bg-white border-black/10 text-black' : 'bg-[#0C0F15] border-white/10 text-white'}`}>
          <Shield className="w-8 h-8 mx-auto mb-3 opacity-80" />
          <h1 className="text-xl font-bold mb-2">Social is hidden in Kids Mode</h1>
          <p className={`text-sm ${mutedCls}`}>
            Switch to an adult viewing profile to view ULTRA+ Social release information or participate in beta testing.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-28 pb-20 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            <Users className="w-4 h-4 shrink-0" />
            <span>{COMMUNITY_BRAND.name}</span>
            {(!status || status.betaActive || !status.launchApproved) && (
              <>
                <span className={mutedCls}>·</span>
                <span className={mutedCls}>BETA</span>
              </>
            )}
          </div>
          <p className={`text-xs mt-1 ${mutedCls}`}>
            {profile ? `Signed in as @${profile.handle}` : 'Separate account-level community space · Planned release 16 January 2027'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/community"
            className={`inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${isLight ? 'bg-black text-white hover:bg-neutral-800' : 'bg-white text-black hover:bg-zinc-200'}`}
          >
            <span>Open Standalone Community</span>
            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
          </a>
          {!user && (
            <button
              type="button"
              onClick={() => onNavigate('/signin')}
              className={`px-4 min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer ${isLight ? 'border-black/15 text-black hover:bg-black/5' : 'border-white/15 text-white hover:bg-white/[0.06]'}`}
            >
              Sign in
            </button>
          )}
        </div>
      </div>

      {/* Section Navigation */}
      <nav aria-label="Social navigation" className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.path)}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                active
                  ? isLight ? 'bg-black text-white border-black font-semibold' : 'bg-white text-black border-white font-semibold'
                  : isLight ? 'border-black/10 hover:bg-black/5 text-black/80' : 'border-white/10 hover:bg-white/[0.06] text-zinc-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
              {item.badge && item.badge > 0 ? <span className="tabular-nums font-bold">({item.badge})</span> : null}
            </button>
          );
        })}
      </nav>

      {/* Honest Unconfigured Backend Banner (never fakes social data) */}
      {setupError && (
        <div className={`rounded-2xl p-5 border text-xs space-y-1.5 ${isLight ? 'bg-neutral-50 border-black/15 text-black' : 'bg-[#0C0F15] border-white/15 text-zinc-200'}`}>
          <p className="font-semibold">Live Social storage is not connected yet</p>
          <p className={mutedCls}>{setupError.message}</p>
          <p className={mutedCls}>
            Apply migration <span className="font-mono">supabase/migrations/2026_ultra_social_platform.sql</span> and configure server-side <span className="font-mono">SUPABASE_SERVICE_ROLE_KEY</span> to enable live accounts, posts, Stories, messaging, calling, voting, and moderation.
          </p>
        </div>
      )}

      {/* Main Content */}
      {loading && !setupError ? (
        <p className={`text-xs ${mutedCls}`}>Loading ULTRA+ Social...</p>
      ) : section === 'info' || setupError || !user || !canAccessFull ? (
        <SocialInfoSection onNavigate={onNavigate} />
      ) : !profile ? (
        <SocialSetupCard onSaved={(p) => { setProfile(p); void refreshProfile(); }} />
      ) : section === 'discover' ? (
        <SocialDiscoverView currentUserId={profile.userId} canModerate={canModerate} onNavigate={onNavigate} />
      ) : section === 'messages' ? (
        <SocialMessagesView currentUserId={profile.userId} initialTargetUserId={pendingMessageTarget} />
      ) : section === 'calls' ? (
        <SocialCallsView currentUserId={profile.userId} callingInfra={status?.callingInfra} initialCallee={pendingCallTarget} />
      ) : section === 'notifications' ? (
        <SocialNotificationsView />
      ) : section === 'privacy' ? (
        <SocialPrivacyCenter profile={profile} onUpdated={(p) => setProfile(p)} />
      ) : section === 'moderation' ? (
        <SocialAdminAndModPanel mode="moderation" />
      ) : section === 'admin' ? (
        <SocialAdminAndModPanel mode="admin" onConfigChanged={() => void refreshStatus()} />
      ) : section === 'profile' && param ? (
        <SocialProfileView
          handle={param}
          currentUserId={profile.userId}
          canModerate={canModerate}
          onNavigate={onNavigate}
          onStartMessage={(uid) => { setPendingMessageTarget(uid); onNavigate('/social/messages'); }}
          onStartCall={(uid, callType) => { setPendingCallTarget({ userId: uid, callType }); onNavigate('/social/calls'); }}
        />
      ) : section === 'post' && param ? (
        singlePost ? (
          <SocialPostCard
            post={singlePost}
            currentUserId={profile.userId}
            canModerate={canModerate}
            onNavigate={onNavigate}
            onUpdated={setSinglePost}
            onDeleted={() => onNavigate('/social')}
          />
        ) : (
          <p className="text-sm text-rose-400">{feedError || 'Post not found.'}</p>
        )
      ) : (
        <div className="space-y-5">
          {section === 'feed' && (
            <>
              <SocialStoriesSection currentUserId={profile.userId} serverNowIso={status?.serverNow} />
              <SocialPostComposer
                defaultVisibility={profile.whoCanSeePosts}
                onCreated={(created) => setPosts((prev) => [created, ...prev])}
              />
              <div className="flex items-center justify-between gap-4 border-b border-white/10 text-xs">
                <div className="flex items-center gap-4">
                  {(['home', 'following', 'trending'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFeedTab(t)}
                      className={`pb-2.5 capitalize cursor-pointer border-b-2 transition-colors ${
                        feedTab === t
                          ? isLight ? 'border-black font-semibold text-black' : 'border-white font-semibold text-white'
                          : 'border-transparent ' + mutedCls
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void loadFeed()}
                  aria-label="Refresh feed"
                  className={`inline-flex items-center gap-1 pb-2.5 cursor-pointer ${mutedCls} hover:opacity-100`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              </div>
            </>
          )}

          {feedError && <p className="text-xs text-rose-400">{feedError}</p>}

          {feedLoading ? (
            <div className="space-y-4" aria-busy="true" aria-label="Loading posts">
              {[1, 2, 3].map((i) => (
                <div key={i} className={`h-32 rounded-2xl border animate-pulse ${isLight ? 'bg-white border-black/10' : 'bg-[#0C0F15] border-white/10'}`} />
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className={`rounded-2xl p-8 text-center border text-xs ${isLight ? 'bg-white border-black/10 text-black/65' : 'bg-[#0C0F15] border-white/10 text-zinc-400'}`}>
              {section === 'saved' ? 'No saved posts yet.' : 'No posts yet. Be the first in the beta community to share something.'}
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => (
                <SocialPostCard
                  key={post.id}
                  post={post}
                  currentUserId={profile.userId}
                  canModerate={canModerate}
                  onNavigate={onNavigate}
                  onUpdated={(u) => setPosts((prev) => prev.map((x) => (x.id === u.id ? u : x)))}
                  onDeleted={(id) => setPosts((prev) => prev.filter((x) => x.id !== id))}
                />
              ))}
              {nextCursor && section === 'feed' && (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void loadFeed(nextCursor)}
                  className={`w-full min-h-[42px] rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-50 ${
                    isLight ? 'bg-white border-black/15 text-black hover:bg-black/5' : 'bg-[#0C0F15] border-white/15 text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {loadingMore ? 'Loading more posts...' : 'Load more posts'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
