// ULTRA+ Social — Post Composer (10 Post Types, Polls, Optional TMDB Ref, Private Image Upload)
// Never sends content references to personalizationEngine or Recombee.

import React, { useState } from 'react';
import { BarChart3, Film, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { SOCIAL_LIMITS, SocialPost, SocialPostType, SocialVisibility } from '../../types/social';
import { socialApi } from '../../services/socialApi';
import { useTheme } from '../../context/ThemeContext';

const POST_TYPE_OPTIONS: { id: SocialPostType; label: string }[] = [
  { id: 'text', label: 'Text' },
  { id: 'discussion', label: 'Discussion' },
  { id: 'recommendation', label: 'Recommendation' },
  { id: 'question', label: 'Question' },
  { id: 'movie', label: 'Movie' },
  { id: 'tv', label: 'TV Series' },
  { id: 'anime', label: 'Anime' },
  { id: 'poll', label: 'Poll' },
  { id: 'image', label: 'Image' },
  { id: 'content_ref', label: 'Title Ref' }
];

interface SocialPostComposerProps {
  defaultVisibility?: SocialVisibility;
  onCreated: (post: SocialPost) => void;
}

export const SocialPostComposer: React.FC<SocialPostComposerProps> = ({
  defaultVisibility = 'public',
  onCreated
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const [postType, setPostType] = useState<SocialPostType>('text');
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<SocialVisibility>(defaultVisibility);
  const [showRef, setShowRef] = useState(false);
  const [refTitle, setRefTitle] = useState('');
  const [refId, setRefId] = useState('');
  const [refType, setRefType] = useState<'movie' | 'tv' | 'anime'>('movie');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [uploadedMedia, setUploadedMedia] = useState<{ storagePath: string; mimeType: string; byteSize: number; signedUrl: string; altText: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleImagePick = async (file: File | null) => {
    if (!file) return;
    setError(null);
    if (file.size > SOCIAL_LIMITS.postImageMaxBytes) {
      setError('Image exceeds the 10 MB limit.');
      return;
    }
    setUploading(true);
    try {
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const res = await socialApi.uploadMedia('social-post-media', base64, file.name);
      setUploadedMedia((prev) => [...prev.slice(0, 3), { ...res, altText: '' }]);
      if (postType === 'text') setPostType('image');
    } catch (err: any) {
      setError(err?.message || 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPosting(true);
    try {
      const payload: Record<string, unknown> = {
        postType,
        body,
        visibility,
        media: uploadedMedia.map((m) => ({
          storagePath: m.storagePath,
          mimeType: m.mimeType,
          byteSize: m.byteSize,
          altText: m.altText
        }))
      };

      if (showRef && refTitle.trim() && Number(refId) > 0) {
        payload.contentRef = {
          mediaType: refType,
          tmdbId: Number(refId),
          title: refTitle.trim()
        };
      }

      if (postType === 'poll') {
        payload.pollQuestion = body.trim();
        payload.pollOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
      }

      const created = await socialApi.createPost(payload);
      setBody('');
      setRefTitle('');
      setRefId('');
      setShowRef(false);
      setPollOptions(['', '']);
      setUploadedMedia([]);
      setPostType('text');
      onCreated(created);
    } catch (err: any) {
      setError(err?.message || 'Unable to publish post.');
    } finally {
      setPosting(false);
    }
  };

  const surfaceCls = isLight
    ? 'bg-white border border-black/10 text-black'
    : 'bg-[#0C0F15] border border-white/10 text-white';
  const fieldCls = isLight
    ? 'bg-neutral-50 border border-black/15 text-black placeholder:text-black/45'
    : 'bg-white/[0.03] border border-white/15 text-white placeholder:text-zinc-500';

  return (
    <form onSubmit={handleSubmit} className={`rounded-2xl p-4 sm:p-5 ${surfaceCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <select
          aria-label="Post type"
          value={postType}
          onChange={(e) => setPostType(e.target.value as SocialPostType)}
          className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${fieldCls}`}
        >
          {POST_TYPE_OPTIONS.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>

        <select
          aria-label="Post visibility"
          value={visibility}
          onChange={(e) => setVisibility(e.target.value as SocialVisibility)}
          className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${fieldCls}`}
        >
          <option value="public">Public</option>
          <option value="followers">Followers only</option>
          <option value="private">Private (only me)</option>
        </select>
      </div>

      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={SOCIAL_LIMITS.postBodyMax}
        rows={3}
        placeholder={postType === 'poll' ? 'Ask your poll question...' : 'Share a film thought, recommendation, or question...'}
        className={`w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus-visible:ring-2 ${fieldCls}`}
      />

      {postType === 'poll' && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Poll options (2–6)</span>
          </div>
          {pollOptions.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                value={opt}
                onChange={(e) => setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                maxLength={SOCIAL_LIMITS.pollOptionLabelMax}
                placeholder={`Option ${idx + 1}`}
                className={`flex-1 rounded-lg px-3 py-2 text-xs ${fieldCls}`}
              />
              {pollOptions.length > 2 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"
                  aria-label="Remove poll option"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
          {pollOptions.length < SOCIAL_LIMITS.pollOptionMax && (
            <button
              type="button"
              onClick={() => setPollOptions((prev) => [...prev, ''])}
              className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer ${isLight ? 'text-black/70 hover:text-black' : 'text-zinc-300 hover:text-white'}`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add option</span>
            </button>
          )}
        </div>
      )}

      {showRef && (
        <div className={`mt-3 p-3 rounded-xl border grid sm:grid-cols-3 gap-2 ${isLight ? 'border-black/10 bg-black/[0.02]' : 'border-white/10 bg-white/[0.02]'}`}>
          <select
            aria-label="Referenced media type"
            value={refType}
            onChange={(e) => setRefType(e.target.value as any)}
            className={`rounded-lg px-2.5 py-2 text-xs ${fieldCls}`}
          >
            <option value="movie">Movie</option>
            <option value="tv">TV Series</option>
            <option value="anime">Anime</option>
          </select>
          <input
            value={refTitle}
            onChange={(e) => setRefTitle(e.target.value)}
            placeholder="Title (e.g. Dune)"
            className={`rounded-lg px-2.5 py-2 text-xs ${fieldCls}`}
          />
          <input
            value={refId}
            onChange={(e) => setRefId(e.target.value.replace(/\D/g, ''))}
            placeholder="TMDB ID (optional)"
            className={`rounded-lg px-2.5 py-2 text-xs ${fieldCls}`}
          />
        </div>
      )}

      {uploadedMedia.length > 0 && (
        <div className="mt-3 space-y-2">
          {uploadedMedia.map((m, idx) => (
            <div key={m.storagePath} className="flex items-center gap-2.5">
              <div className="relative w-16 h-16 shrink-0 rounded-lg overflow-hidden border border-white/15">
                <img src={m.signedUrl} alt={m.altText || 'Uploaded media'} className="w-full h-full object-cover" />
                <button
                  type="button"
                  aria-label="Remove image"
                  onClick={() => setUploadedMedia((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              <input
                value={m.altText}
                maxLength={300}
                aria-label={`Alt text for image ${idx + 1}`}
                placeholder="Describe this image (alt text, optional)"
                onChange={(e) =>
                  setUploadedMedia((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, altText: e.target.value } : item))
                  )
                }
                className={`flex-1 rounded-lg px-3 py-2 text-xs ${fieldCls}`}
              />
            </div>
          ))}
        </div>
      )}

      {error && <p className="mt-2.5 text-xs text-rose-400">{error}</p>}

      <div className={`mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-2 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
        <div className="flex items-center gap-1.5">
          <label className={`inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg text-xs font-medium cursor-pointer ${isLight ? 'hover:bg-black/5' : 'hover:bg-white/10'}`}>
            <ImagePlus className="w-4 h-4" />
            <span>{uploading ? 'Uploading...' : 'Image'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={(e) => handleImagePick(e.target.files?.[0] || null)}
            />
          </label>
          <button
            type="button"
            onClick={() => setShowRef((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg text-xs font-medium cursor-pointer ${isLight ? 'hover:bg-black/5' : 'hover:bg-white/10'}`}
          >
            <Film className="w-4 h-4" />
            <span>Link Title</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className={`text-[11px] tabular-nums ${body.length >= SOCIAL_LIMITS.postBodyMax * 0.9 ? 'text-amber-400' : isLight ? 'text-black/50' : 'text-zinc-500'}`}>
            {body.length}/{SOCIAL_LIMITS.postBodyMax}
          </span>
          <button
            type="submit"
            disabled={posting || uploading}
            className={`px-5 min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
              isLight ? 'bg-black text-white hover:bg-neutral-800' : 'bg-white text-black hover:bg-zinc-200'
            }`}
          >
            {posting ? 'Posting...' : 'Post'}
          </button>
        </div>
      </div>
    </form>
  );
};
