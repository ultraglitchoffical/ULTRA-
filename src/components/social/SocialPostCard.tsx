// ULTRA+ Social — Post Card & Threaded Comments Drawer
// Comments are strictly isolated from ULTRA+ content_comments / TMDB reviews.

import React, { useState } from 'react';
import {
  Bookmark,
  EyeOff,
  Film,
  Flag,
  Heart,
  Link2,
  MessageSquare,
  Pencil,
  Trash2
} from 'lucide-react';
import { SocialComment, SocialPost } from '../../types/social';
import { socialApi } from '../../services/socialApi';
import { COMMUNITY_BRAND, getCommunityPostShareUrl, getContentRefDestination } from '../../config/communityBrand';
import { useTheme } from '../../context/ThemeContext';
import { SocialReportModal } from './SocialReportModal';

interface SocialPostCardProps {
  post: SocialPost;
  currentUserId?: string;
  canModerate?: boolean;
  onNavigate: (path: string) => void;
  onUpdated: (post: SocialPost) => void;
  onDeleted: (postId: string) => void;
}

export const SocialPostCard: React.FC<SocialPostCardProps> = ({
  post,
  currentUserId,
  canModerate,
  onNavigate,
  onUpdated,
  onDeleted
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const isOwner = currentUserId === post.authorId;

  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState(post.body);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<SocialComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const mutedCls = isLight ? 'text-black/60' : 'text-zinc-400';

  const handleToggleLike = async () => {
    setActionError(null);
    try {
      const res = await socialApi.togglePostLike(post.id, !post.viewerHasLiked);
      onUpdated({ ...post, likeCount: res.likeCount, viewerHasLiked: res.viewerHasLiked });
    } catch (err: any) {
      setActionError(err?.message || 'Unable to update like.');
    }
  };

  const handleToggleSave = async () => {
    setActionError(null);
    try {
      const res = await socialApi.togglePostSave(post.id, !post.viewerHasSaved);
      onUpdated({ ...post, viewerHasSaved: res.viewerHasSaved });
    } catch (err: any) {
      setActionError(err?.message || 'Unable to update bookmark.');
    }
  };

  const handleCopyLink = async () => {
    const url = getCommunityPostShareUrl(post.id, window.location.origin, COMMUNITY_BRAND);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveEdit = async () => {
    setActionError(null);
    try {
      const updated = await socialApi.editPost(post.id, { body: editBody });
      onUpdated(updated);
      setEditing(false);
    } catch (err: any) {
      setActionError(err?.message || 'Unable to edit post.');
    }
  };

  const handleDelete = async () => {
    setActionError(null);
    try {
      await socialApi.deletePost(post.id);
      onDeleted(post.id);
    } catch (err: any) {
      setActionError(err?.message || 'Unable to delete post.');
    }
  };

  const handleHide = async () => {
    try {
      await socialApi.hidePost(post.id);
      onDeleted(post.id);
    } catch {
      // ignore
    }
  };

  const handleVote = async (optionId: string) => {
    setActionError(null);
    try {
      const updated = await socialApi.votePoll(post.id, optionId);
      onUpdated(updated);
    } catch (err: any) {
      setActionError(err?.message || 'Unable to cast poll vote.');
    }
  };

  const openComments = async () => {
    const next = !showComments;
    setShowComments(next);
    if (next) {
      setLoadingComments(true);
      try {
        setComments(await socialApi.getComments(post.id));
      } catch (err: any) {
        setActionError(err?.message || 'Unable to load comments.');
      } finally {
        setLoadingComments(false);
      }
    }
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setActionError(null);
    try {
      const created = await socialApi.addComment(post.id, commentText.trim());
      setComments((prev) => [...prev, created]);
      setCommentText('');
      onUpdated({ ...post, commentCount: post.commentCount + 1 });
    } catch (err: any) {
      setActionError(err?.message || 'Unable to post comment.');
    }
  };

  const totalPollVotes = (post.pollOptions || []).reduce((acc, o) => acc + o.voteCount, 0);

  return (
    <article
      className={`rounded-2xl p-4 sm:p-5 border ${
        isLight ? 'bg-white border-black/10 text-black' : 'bg-[#0C0F15] border-white/10 text-white'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <button
          type="button"
          onClick={() => onNavigate(`/social/profile/${post.author.handle}`)}
          className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
        >
          <div className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold border overflow-hidden ${isLight ? 'bg-black/5 border-black/10' : 'bg-white/10 border-white/15'}`}>
            {post.author.avatarUrl ? (
              <img src={post.author.avatarUrl} alt={post.author.displayName} className="w-full h-full object-cover" />
            ) : (
              post.author.displayName.slice(0, 1).toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{post.author.displayName}</p>
            <p className={`text-xs truncate ${mutedCls}`}>
              @{post.author.handle} · {new Date(post.createdAt).toLocaleDateString()} · {post.visibility}{post.isEdited ? ' · edited' : ''}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {isOwner && (
            <button
              type="button"
              onClick={() => { setEditing((v) => !v); setEditBody(post.body); }}
              aria-label="Edit post"
              className={`p-2 rounded-lg cursor-pointer ${isLight ? 'hover:bg-black/5' : 'hover:bg-white/10'}`}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          {(isOwner || canModerate) && (
            <button
              type="button"
              onClick={handleDelete}
              aria-label="Delete post"
              className={`p-2 rounded-lg cursor-pointer ${isLight ? 'hover:bg-rose-500/10 text-rose-700' : 'hover:bg-rose-500/15 text-rose-400'}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          {!isOwner && currentUserId && (
            <>
              <button
                type="button"
                onClick={handleHide}
                aria-label="Hide post"
                className={`p-2 rounded-lg cursor-pointer ${isLight ? 'hover:bg-black/5' : 'hover:bg-white/10'}`}
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                aria-label="Report post"
                className={`p-2 rounded-lg cursor-pointer ${isLight ? 'hover:bg-black/5' : 'hover:bg-white/10'}`}
              >
                <Flag className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Body / Edit mode */}
      {editing ? (
        <div className="space-y-2 mb-3">
          <textarea
            value={editBody}
            onChange={(e) => setEditBody(e.target.value)}
            rows={3}
            className={`w-full rounded-xl px-3 py-2 text-sm border ${isLight ? 'bg-neutral-50 border-black/15' : 'bg-white/[0.03] border-white/15'}`}
          />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditing(false)} className="px-3 py-1.5 rounded-lg text-xs border border-white/15 cursor-pointer">Cancel</button>
            <button type="button" onClick={handleSaveEdit} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${isLight ? 'bg-black text-white' : 'bg-white text-black'}`}>Save</button>
          </div>
        </div>
      ) : (
        post.body && <p className="text-sm leading-relaxed whitespace-pre-wrap break-words mb-3">{post.body}</p>
      )}

      {/* Optional Content Reference */}
      {post.contentRef && (() => {
        const dest = getContentRefDestination(post.contentRef.mediaType, post.contentRef.tmdbId, COMMUNITY_BRAND);
        const content = (
          <>
            <Film className="w-4 h-4 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{post.contentRef.title}</p>
              <p className={`text-[11px] uppercase tracking-wider ${mutedCls}`}>
                {post.contentRef.mediaType}{post.contentRef.year ? ` · ${post.contentRef.year}` : ''}
              </p>
            </div>
          </>
        );
        const boxCls = `mb-3 w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
          isLight ? 'border-black/10 bg-black/[0.02] hover:bg-black/[0.05]' : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.05]'
        }`;
        if (!dest) {
          return <div className={boxCls}>{content}</div>;
        }
        if (dest.external) {
          return (
            <a href={dest.href} target="_blank" rel="noopener noreferrer" className={`${boxCls} cursor-pointer`}>
              {content}
            </a>
          );
        }
        return (
          <button type="button" onClick={() => onNavigate(dest.href)} className={`${boxCls} cursor-pointer`}>
            {content}
          </button>
        );
      })()}

      {/* Media */}
      {post.media.length > 0 && (
        <div className={`mb-3 grid gap-2 ${post.media.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {post.media.map((m) => (
            <img
              key={m.id}
              src={m.url}
              alt={m.altText || 'Post attachment'}
              loading="lazy"
              className="w-full max-h-[420px] object-cover rounded-xl border border-white/10"
            />
          ))}
        </div>
      )}

      {/* Poll */}
      {post.postType === 'poll' && post.pollOptions && (
        <div className="mb-3 space-y-2">
          {post.pollOptions.map((opt) => {
            const pct = totalPollVotes > 0 ? Math.round((opt.voteCount / totalPollVotes) * 100) : 0;
            const selected = post.viewerPollOptionId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleVote(opt.id)}
                className={`relative w-full text-left px-3.5 py-2.5 rounded-xl border text-xs overflow-hidden cursor-pointer ${
                  selected
                    ? isLight ? 'border-black font-semibold' : 'border-white font-semibold'
                    : isLight ? 'border-black/15' : 'border-white/15'
                }`}
              >
                <div
                  className={`absolute inset-y-0 left-0 ${isLight ? 'bg-black/10' : 'bg-white/10'}`}
                  style={{ width: `${pct}%` }}
                />
                <div className="relative flex items-center justify-between gap-2">
                  <span>{opt.label}</span>
                  <span className={`tabular-nums ${mutedCls}`}>{pct}%</span>
                </div>
              </button>
            );
          })}
          <p className={`text-[11px] tabular-nums ${mutedCls}`}>{totalPollVotes} votes</p>
        </div>
      )}

      {/* Action Bar */}
      <div className={`pt-3 border-t flex flex-wrap items-center gap-4 text-xs ${isLight ? 'border-black/10' : 'border-white/10'}`}>
        <button type="button" onClick={handleToggleLike} className={`inline-flex items-center gap-1.5 min-h-[36px] cursor-pointer ${post.viewerHasLiked ? 'text-rose-400 font-semibold' : mutedCls}`}>
          <Heart className={`w-4 h-4 ${post.viewerHasLiked ? 'fill-current' : ''}`} />
          <span className="tabular-nums">{post.likeCount}</span>
        </button>

        <button type="button" onClick={openComments} className={`inline-flex items-center gap-1.5 min-h-[36px] cursor-pointer ${mutedCls}`}>
          <MessageSquare className="w-4 h-4" />
          <span className="tabular-nums">{post.commentCount}</span>
        </button>

        <button type="button" onClick={handleToggleSave} className={`inline-flex items-center gap-1.5 min-h-[36px] cursor-pointer ${post.viewerHasSaved ? (isLight ? 'text-black font-semibold' : 'text-white font-semibold') : mutedCls}`}>
          <Bookmark className={`w-4 h-4 ${post.viewerHasSaved ? 'fill-current' : ''}`} />
          <span>{post.viewerHasSaved ? 'Saved' : 'Save'}</span>
        </button>

        <button type="button" onClick={handleCopyLink} className={`inline-flex items-center gap-1.5 min-h-[36px] cursor-pointer ${mutedCls}`}>
          <Link2 className="w-4 h-4" />
          <span>{copied ? 'Link copied' : 'Share'}</span>
        </button>
      </div>

      {actionError && <p className="mt-2 text-xs text-rose-400">{actionError}</p>}

      {/* Comments */}
      {showComments && (
        <div className={`mt-3 pt-3 border-t space-y-3 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
          {loadingComments ? (
            <p className={`text-xs ${mutedCls}`}>Loading comments...</p>
          ) : comments.length === 0 ? (
            <p className={`text-xs ${mutedCls}`}>No comments yet.</p>
          ) : (
            <div className="space-y-2.5">
              {comments.map((c) => (
                <div key={c.id} className={`text-xs rounded-xl p-3 ${isLight ? 'bg-black/[0.03]' : 'bg-white/[0.03]'}`}>
                  <p className="font-semibold mb-0.5">
                    @{c.author.handle} <span className={`font-normal ${mutedCls}`}>· {new Date(c.createdAt).toLocaleDateString()}</span>
                  </p>
                  <p className="whitespace-pre-wrap break-words">{c.body}</p>
                </div>
              ))}
            </div>
          )}

          {currentUserId && (
            <form onSubmit={submitComment} className="flex gap-2">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                maxLength={1000}
                placeholder="Write a comment..."
                className={`flex-1 rounded-xl px-3 py-2 text-xs border ${isLight ? 'bg-neutral-50 border-black/15' : 'bg-white/[0.03] border-white/15'}`}
              />
              <button
                type="submit"
                className={`px-4 min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer ${isLight ? 'bg-black text-white' : 'bg-white text-black'}`}
              >
                Reply
              </button>
            </form>
          )}
        </div>
      )}

      {reportOpen && (
        <SocialReportModal
          targetType="post"
          targetId={post.id}
          targetLabel="post"
          onClose={() => setReportOpen(false)}
        />
      )}
    </article>
  );
};
