// ULTRA+ Social — Profile View (Follows, Requests, Block, Mute, Message, Call, Report)

import React, { useCallback, useEffect, useState } from 'react';
import { Flag, MessageSquare, Phone, ShieldBan, Video, VolumeX } from 'lucide-react';
import { SocialPost, SocialProfile } from '../../types/social';
import { socialApi } from '../../services/socialApi';
import { useTheme } from '../../context/ThemeContext';
import { SocialPostCard } from './SocialPostCard';
import { SocialReportModal } from './SocialReportModal';

interface SocialProfileViewProps {
  handle: string;
  currentUserId?: string;
  canModerate?: boolean;
  onNavigate: (path: string) => void;
  onStartMessage: (userId: string) => void;
  onStartCall: (userId: string, callType: 'voice' | 'video') => void;
}

export const SocialProfileView: React.FC<SocialProfileViewProps> = ({
  handle,
  currentUserId,
  canModerate,
  onNavigate,
  onStartMessage,
  onStartCall
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [profile, setProfile] = useState<SocialProfile | null>(null);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, feed] = await Promise.all([
        socialApi.getProfile(handle),
        socialApi.getFeed({ handle })
      ]);
      setProfile(p);
      setPosts(feed.items);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Profile unavailable.');
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [handle]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <p className={`text-xs ${isLight ? 'text-black/60' : 'text-zinc-400'}`}>Loading profile...</p>;
  if (error || !profile) return <p className="text-sm text-rose-400">{error || 'Profile not found.'}</p>;

  const isSelf = currentUserId === profile.userId;
  const mutedCls = isLight ? 'text-black/60' : 'text-zinc-400';

  const handleFollowToggle = async () => {
    try {
      if (profile.viewerIsFollowing || profile.viewerHasPendingRequest) {
        await socialApi.unfollow(profile.userId);
      } else {
        await socialApi.follow(profile.userId);
      }
      await load();
    } catch (err: any) {
      setError(err?.message || 'Unable to update follow status.');
    }
  };

  const handleBlock = async () => {
    try {
      await socialApi.blockUser(profile.userId);
      onNavigate('/social');
    } catch (err: any) {
      setError(err?.message || 'Unable to block account.');
    }
  };

  const handleMute = async () => {
    try {
      if (profile.viewerIsMuted) {
        await socialApi.unmuteUser(profile.userId);
      } else {
        await socialApi.muteUser(profile.userId);
      }
      await load();
    } catch (err: any) {
      setError(err?.message || 'Unable to update mute status.');
    }
  };

  return (
    <div className="space-y-5">
      <section className={`rounded-2xl p-6 border ${isLight ? 'bg-white border-black/10 text-black' : 'bg-[#0C0F15] border-white/10 text-white'}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className={`w-16 h-16 rounded-full shrink-0 flex items-center justify-center text-lg font-bold border overflow-hidden ${isLight ? 'bg-black/5 border-black/10' : 'bg-white/10 border-white/15'}`}>
              {profile.avatarUrl ? (
                <img src={profile.avatarUrl} alt={profile.displayName} className="w-full h-full object-cover" />
              ) : (
                profile.displayName.slice(0, 1).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-xl font-bold truncate">{profile.displayName}</h2>
              <p className={`text-xs ${mutedCls}`}>
                @{profile.handle}{profile.isPrivate ? ' · Private' : ''}
              </p>
              <p className={`text-xs mt-2 tabular-nums ${mutedCls}`}>
                {profile.followerCount ?? 0} followers · {profile.followingCount ?? 0} following · {profile.postCount ?? 0} posts
              </p>
            </div>
          </div>

          {!isSelf && currentUserId && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleFollowToggle}
                className={`px-4 min-h-[40px] rounded-xl text-xs font-semibold cursor-pointer ${
                  profile.viewerIsFollowing || profile.viewerHasPendingRequest
                    ? 'border border-white/20 hover:bg-white/10'
                    : isLight ? 'bg-black text-white' : 'bg-white text-black'
                }`}
              >
                {profile.viewerIsFollowing ? 'Following' : profile.viewerHasPendingRequest ? 'Requested' : 'Follow'}
              </button>
              <button type="button" onClick={() => onStartMessage(profile.userId)} aria-label="Message" className="p-2.5 rounded-xl border border-white/15 hover:bg-white/10 cursor-pointer">
                <MessageSquare className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => onStartCall(profile.userId, 'voice')} aria-label="Voice call" className="p-2.5 rounded-xl border border-white/15 hover:bg-white/10 cursor-pointer">
                <Phone className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => onStartCall(profile.userId, 'video')} aria-label="Video call" className="p-2.5 rounded-xl border border-white/15 hover:bg-white/10 cursor-pointer">
                <Video className="w-4 h-4" />
              </button>
              <button type="button" onClick={handleMute} aria-label={profile.viewerIsMuted ? 'Unmute' : 'Mute'} className="p-2.5 rounded-xl border border-white/15 hover:bg-white/10 cursor-pointer">
                <VolumeX className="w-4 h-4" />
              </button>
              <button type="button" onClick={handleBlock} aria-label="Block" className="p-2.5 rounded-xl border border-white/15 hover:bg-rose-500/15 text-rose-400 cursor-pointer">
                <ShieldBan className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => setReportOpen(true)} aria-label="Report" className="p-2.5 rounded-xl border border-white/15 hover:bg-white/10 cursor-pointer">
                <Flag className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {profile.bio && <p className="text-sm mt-4 whitespace-pre-wrap break-words">{profile.bio}</p>}
      </section>

      <section className="space-y-3">
        {posts.length === 0 ? (
          <p className={`text-xs px-1 ${mutedCls}`}>No visible posts yet.</p>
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

      {reportOpen && (
        <SocialReportModal
          targetType="account"
          targetId={profile.userId}
          targetLabel={`@${profile.handle}`}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
};
