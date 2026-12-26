// ULTRA+ Social — 24-Hour Disappearing Stories Bar, Composer & Viewer
// Expiration is strictly enforced server-side (`expiresAt = createdAt + 24h`).

import React, { useCallback, useEffect, useState } from 'react';
import { Flag, Plus, Send, Trash2, VolumeX, X } from 'lucide-react';
import { SOCIAL_LIMITS, SocialStory, SocialStoryReaction, SocialVisibility } from '../../types/social';
import { formatRemainingStoryTime } from '../../utils/socialValidation';
import { socialApi } from '../../services/socialApi';
import { useTheme } from '../../context/ThemeContext';
import { SocialReportModal } from './SocialReportModal';

const REACTIONS: { id: SocialStoryReaction; label: string }[] = [
  { id: 'like', label: 'Like' },
  { id: 'love', label: 'Love' },
  { id: 'laugh', label: 'Haha' },
  { id: 'wow', label: 'Wow' },
  { id: 'fire', label: 'Fire' },
  { id: 'clap', label: 'Clap' }
];

interface SocialStoriesSectionProps {
  currentUserId?: string;
  serverNowIso?: string;
}

export const SocialStoriesSection: React.FC<SocialStoriesSectionProps> = ({ currentUserId, serverNowIso }) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [stories, setStories] = useState<SocialStory[]>([]);
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(false);
  const [activeStory, setActiveStory] = useState<SocialStory | null>(null);
  const [replyText, setReplyText] = useState('');
  const [reportTarget, setReportTarget] = useState<SocialStory | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Composer state
  const [storyType, setStoryType] = useState<'text' | 'image' | 'video'>('text');
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<SocialVisibility>('followers');
  const [bgStyle, setBgStyle] = useState<'obsidian' | 'slate' | 'midnight'>('obsidian');
  const [mediaInfo, setMediaInfo] = useState<{ storagePath: string; mimeType: string; byteSize: number; signedUrl: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const loadStories = useCallback(async () => {
    if (!currentUserId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setStories(await socialApi.getStories());
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Stories.');
    } finally {
      setLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    void loadStories();
  }, [loadStories]);

  const openStory = async (story: SocialStory) => {
    try {
      const fresh = await socialApi.viewStory(story.id);
      setActiveStory(fresh);
      setStories((prev) => prev.map((s) => (s.id === fresh.id ? fresh : s)));
    } catch (err: any) {
      setError(err?.message || 'This Story is no longer available.');
      void loadStories();
    }
  };

  const handleFilePick = async (file: File | null) => {
    if (!file) return;
    if (file.size > SOCIAL_LIMITS.storyMediaMaxBytes) {
      setError('Story media exceeds the 25 MB limit.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed reading file.'));
        reader.readAsDataURL(file);
      });
      const res = await socialApi.uploadMedia('social-story-media', base64, file.name);
      setMediaInfo(res);
      setStoryType(res.mimeType.startsWith('video/') ? 'video' : 'image');
    } catch (err: any) {
      setError(err?.message || 'Story upload failed.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await socialApi.createStory({
        storyType,
        caption,
        visibility,
        backgroundStyle: bgStyle,
        ...(mediaInfo ? { storagePath: mediaInfo.storagePath, mimeType: mediaInfo.mimeType, byteSize: mediaInfo.byteSize } : {})
      });
      setStories((prev) => [created, ...prev]);
      setComposerOpen(false);
      setCaption('');
      setMediaInfo(null);
      setStoryType('text');
    } catch (err: any) {
      setError(err?.message || 'Unable to publish Story.');
    } finally {
      setSaving(false);
    }
  };

  const handleReact = async (reaction: SocialStoryReaction) => {
    if (!activeStory) return;
    const next = activeStory.viewerReaction === reaction ? null : reaction;
    try {
      const res = await socialApi.reactToStory(activeStory.id, next);
      setActiveStory({ ...activeStory, viewerReaction: res.viewerReaction });
    } catch (err: any) {
      setError(err?.message || 'Reaction failed.');
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStory || !replyText.trim()) return;
    try {
      await socialApi.replyToStory(activeStory.id, replyText.trim());
      setReplyText('');
      setActiveStory({ ...activeStory, replyCount: activeStory.replyCount + 1 });
    } catch (err: any) {
      setError(err?.message || 'Reply failed.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await socialApi.deleteStory(id);
      setStories((prev) => prev.filter((s) => s.id !== id));
      setActiveStory(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to delete Story.');
    }
  };

  const handleMute = async (authorId: string) => {
    try {
      await socialApi.muteStory(authorId, true);
      setStories((prev) => prev.filter((s) => s.authorId !== authorId));
      setActiveStory(null);
    } catch {
      // ignore
    }
  };

  const nowMs = serverNowIso ? Date.parse(serverNowIso) : Date.now();
  const bgMap: Record<string, string> = {
    obsidian: 'bg-[#090B10]',
    slate: 'bg-slate-900',
    midnight: 'bg-zinc-900'
  };

  return (
    <div className={`rounded-2xl p-4 border ${isLight ? 'bg-white border-black/10 text-black' : 'bg-[#0C0F15] border-white/10 text-white'}`}>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-semibold">Stories</h3>
          <p className={`text-[11px] ${isLight ? 'text-black/60' : 'text-zinc-400'}`}>Disappear automatically after 24 hours</p>
        </div>
        {currentUserId && (
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer ${isLight ? 'bg-black text-white' : 'bg-white text-black'}`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Story</span>
          </button>
        )}
      </div>

      {loading ? (
        <p className={`text-xs ${isLight ? 'text-black/60' : 'text-zinc-400'}`}>Loading Stories...</p>
      ) : stories.length === 0 ? (
        <p className={`text-xs ${isLight ? 'text-black/60' : 'text-zinc-400'}`}>No active Stories right now.</p>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {stories.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => openStory(s)}
              className={`shrink-0 w-24 text-left cursor-pointer group focus:outline-none`}
            >
              <div className={`w-24 h-32 rounded-xl overflow-hidden border-2 flex items-center justify-center p-2 transition-colors ${
                s.viewerHasViewed
                  ? isLight ? 'border-black/15' : 'border-white/15'
                  : isLight ? 'border-black' : 'border-white'
              } ${bgMap[s.backgroundStyle] || 'bg-[#090B10]'} text-white`}>
                {s.mediaUrl && s.storyType === 'image' ? (
                  <img src={s.mediaUrl} alt={s.caption || 'Story'} className="w-full h-full object-cover rounded-lg" />
                ) : (
                  <span className="text-[10px] leading-snug line-clamp-4 text-center">{s.caption || 'Video Story'}</span>
                )}
              </div>
              <p className="text-[11px] font-medium truncate mt-1">@{s.author.handle}</p>
              <p className={`text-[10px] tabular-nums ${isLight ? 'text-black/55' : 'text-zinc-500'}`}>
                {formatRemainingStoryTime(s.expiresAt, nowMs)}
              </p>
            </button>
          ))}
        </div>
      )}

      {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}

      {/* Story Composer Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Create Story">
          <form
            onSubmit={handlePublish}
            className={`w-full max-w-md rounded-2xl p-5 border space-y-4 ${isLight ? 'bg-white border-black/15 text-black' : 'bg-[#0C0F15] border-white/15 text-white'}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">New 24-hour Story</h3>
              <button type="button" onClick={() => setComposerOpen(false)} aria-label="Close Story composer" className="p-2 rounded-full hover:bg-white/10 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select value={visibility} onChange={(e) => setVisibility(e.target.value as SocialVisibility)} aria-label="Story visibility" className={`rounded-lg px-3 py-2 text-xs border ${isLight ? 'bg-neutral-50 border-black/15' : 'bg-[#141821] border-white/15'}`}>
                <option value="followers">Followers</option>
                <option value="public">Public</option>
                <option value="private">Only me</option>
              </select>
              <select value={bgStyle} onChange={(e) => setBgStyle(e.target.value as any)} aria-label="Story background" className={`rounded-lg px-3 py-2 text-xs border ${isLight ? 'bg-neutral-50 border-black/15' : 'bg-[#141821] border-white/15'}`}>
                <option value="obsidian">Obsidian</option>
                <option value="slate">Slate</option>
                <option value="midnight">Midnight</option>
              </select>
            </div>

            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={SOCIAL_LIMITS.storyCaptionMax}
              rows={3}
              placeholder="Write your Story text or caption..."
              className={`w-full rounded-xl px-3.5 py-2.5 text-sm border ${isLight ? 'bg-neutral-50 border-black/15' : 'bg-white/[0.03] border-white/15'}`}
            />

            <label className={`block text-xs border border-dashed rounded-xl p-3 text-center cursor-pointer ${isLight ? 'border-black/20 hover:bg-black/[0.02]' : 'border-white/20 hover:bg-white/[0.03]'}`}>
              <span>{mediaInfo ? 'Media attached (click to replace)' : 'Attach image or video (optional, max 25 MB)'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="sr-only" onChange={(e) => handleFilePick(e.target.files?.[0] || null)} />
            </label>

            <button
              type="submit"
              disabled={saving}
              className={`w-full min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-50 ${isLight ? 'bg-black text-white' : 'bg-white text-black'}`}
            >
              {saving ? 'Publishing...' : 'Publish Story (24h)'}
            </button>
          </form>
        </div>
      )}

      {/* Story Viewer */}
      {activeStory && (
        <div className="fixed inset-0 z-50 bg-black/92 flex items-center justify-center p-4 wp-full-min-h" role="dialog" aria-modal="true" aria-label="Story viewer">
          <div className={`relative w-full max-w-md rounded-2xl overflow-hidden border border-white/15 flex flex-col max-h-[90vh] ${bgMap[activeStory.backgroundStyle] || 'bg-[#090B10]'} text-white`}>
            <div className="p-4 flex items-center justify-between border-b border-white/10">
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">@{activeStory.author.handle}</p>
                <p className="text-[11px] text-zinc-400 tabular-nums">
                  {formatRemainingStoryTime(activeStory.expiresAt)} · {activeStory.viewCount} views
                </p>
              </div>
              <div className="flex items-center gap-1">
                {activeStory.authorId === currentUserId ? (
                  <button type="button" onClick={() => handleDelete(activeStory.id)} aria-label="Delete Story" className="p-2 rounded-lg hover:bg-rose-500/20 text-rose-300 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={() => handleMute(activeStory.authorId)} aria-label="Mute user Stories" className="p-2 rounded-lg hover:bg-white/10 cursor-pointer">
                      <VolumeX className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => setReportTarget(activeStory)} aria-label="Report Story" className="p-2 rounded-lg hover:bg-white/10 cursor-pointer">
                      <Flag className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button type="button" onClick={() => setActiveStory(null)} aria-label="Close Story" className="p-2 rounded-lg hover:bg-white/10 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center p-6 text-center">
              {activeStory.mediaUrl && activeStory.storyType === 'image' && (
                <img src={activeStory.mediaUrl} alt={activeStory.caption || 'Story'} className="max-h-[380px] w-auto rounded-xl object-contain mb-4" />
              )}
              {activeStory.mediaUrl && activeStory.storyType === 'video' && (
                <video src={activeStory.mediaUrl} controls className="max-h-[380px] w-full rounded-xl mb-4" />
              )}
              {activeStory.caption && (
                <p className="text-base leading-relaxed whitespace-pre-wrap break-words">{activeStory.caption}</p>
              )}
            </div>

            <div className="p-4 border-t border-white/10 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {REACTIONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleReact(r.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer ${
                      activeStory.viewerReaction === r.id ? 'bg-white text-black border-white font-semibold' : 'border-white/20 text-zinc-200 hover:bg-white/10'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <form onSubmit={handleReply} className="flex gap-2">
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  maxLength={500}
                  placeholder="Send a reply..."
                  className="flex-1 rounded-xl px-3 py-2 text-xs bg-white/10 border border-white/15 text-white placeholder:text-zinc-400"
                />
                <button type="submit" aria-label="Send reply" className="px-3.5 min-h-[38px] rounded-xl bg-white text-black cursor-pointer">
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {reportTarget && (
        <SocialReportModal
          targetType="story"
          targetId={reportTarget.id}
          targetLabel="Story"
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
};
