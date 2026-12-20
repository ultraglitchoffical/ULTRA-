// ULTRA+ Community Comments Section for Movie & TV Detail Pages
// Supports threaded replies, upvotes/downvotes, edit/delete, reporting, episode scoping, and guest login CTA.

import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowUp,
  ArrowDown,
  MessageSquare,
  CornerDownRight,
  Flag,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronUp,
  Send,
  X,
  Check
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ContentComment } from '../../types/index';

interface ContentCommentsSectionProps {
  contentId: number;
  contentType: 'movie' | 'tv';
  title: string;
  selectedSeasonNumber?: number;
  onNavigate: (path: string) => void;
}

const REPORT_REASONS = [
  'Spoilers without warning',
  'Spam or self-promotion',
  'Harassment or hate speech',
  'Off-topic or misleading'
];

function formatCommentDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    if (diffMs < 60_000) return 'Just now';
    if (diffMs < 3_600_000) return `${Math.floor(diffMs / 60_000)}m`;
    if (diffMs < 86_400_000) return `${Math.floor(diffMs / 3_600_000)}h`;
    return d.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {})
    });
  } catch {
    return '';
  }
}

function CommentAvatar({
  avatar,
  name,
  small = false
}: {
  avatar?: string | null;
  name: string;
  small?: boolean;
}) {
  const sizeCls = small ? 'w-7 h-7 text-xs' : 'w-9 h-9 text-sm';
  const [imgFailed, setImgFailed] = useState(false);

  if (avatar && !imgFailed) {
    return (
      <img
        src={avatar}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeCls} rounded-full object-cover bg-white/10 border border-white/15 shrink-0`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeCls} rounded-full bg-white/15 border border-white/15 text-white font-semibold flex items-center justify-center shrink-0`}
    >
      {(name || 'U').charAt(0).toUpperCase()}
    </div>
  );
}

export const ContentCommentsSection: React.FC<ContentCommentsSectionProps> = ({
  contentId,
  contentType,
  title,
  selectedSeasonNumber,
  onNavigate
}) => {
  const { user, activeProfile } = useAuth();
  const { showToast } = useToast();

  const [comments, setComments] = useState<ContentComment[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [seasonFilter, setSeasonFilter] = useState<'all' | 'season'>('all');
  const [showAllComments, setShowAllComments] = useState(false);

  const [composerText, setComposerText] = useState('');
  const [tagCurrentSeason, setTagCurrentSeason] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isReplySubmitting, setIsReplySubmitting] = useState(false);

  const [expandedReplyIds, setExpandedReplyIds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState('');
  const [reportingId, setReportingId] = useState<string | null>(null);

  const loadComments = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await api.getComments(contentType, contentId, {
        seasonNumber: seasonFilter === 'season' ? selectedSeasonNumber : undefined
      });
      setComments(Array.isArray(data.comments) ? data.comments : []);
      setTotalCount(typeof data.totalCount === 'number' ? data.totalCount : 0);
    } catch {
      setComments([]);
      setTotalCount(0);
    } finally {
      setIsLoading(false);
    }
  }, [contentType, contentId, seasonFilter, selectedSeasonNumber]);

  useEffect(() => {
    setShowAllComments(false);
    setReplyTargetId(null);
    setEditingId(null);
    setReportingId(null);
    loadComments();
  }, [loadComments]);

  const activeAuthorName =
    activeProfile?.displayName || activeProfile?.name || user?.name || 'Member';
  const activeAuthorUsername =
    activeProfile?.name || user?.email?.split('@')[0] || activeAuthorName;
  const activeAvatar = activeProfile?.avatar || null;

  const isCommentOwner = (comment: ContentComment): boolean => {
    if (!user) return false;
    if (comment.isOwner) return true;
    if (comment.userId && comment.userId === user.id) return true;
    if (activeProfile?.id && comment.profileId === activeProfile.id) return true;
    return false;
  };

  const handleCreateComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onNavigate('/signin');
      return;
    }
    const clean = composerText.trim();
    if (!clean) return;

    setIsSubmitting(true);
    try {
      await api.createComment({
        contentId,
        contentType,
        body: clean,
        profileId: activeProfile?.id || 'default',
        authorName: activeAuthorName,
        authorUsername: activeAuthorUsername,
        authorAvatar: activeAvatar,
        seasonNumber:
          contentType === 'tv' && (tagCurrentSeason || seasonFilter === 'season')
            ? selectedSeasonNumber
            : null
      });
      setComposerText('');
      await loadComments();
      showToast('Comment posted.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not post comment. Please try again.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitReply = async (parentId: string) => {
    if (!user) {
      onNavigate('/signin');
      return;
    }
    const clean = replyText.trim();
    if (!clean) return;

    setIsReplySubmitting(true);
    try {
      await api.createComment({
        contentId,
        contentType,
        parentId,
        body: clean,
        profileId: activeProfile?.id || 'default',
        authorName: activeAuthorName,
        authorUsername: activeAuthorUsername,
        authorAvatar: activeAvatar
      });
      setReplyText('');
      setReplyTargetId(null);
      setExpandedReplyIds((prev) => new Set(prev).add(parentId));
      await loadComments();
      showToast('Reply posted.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not post reply.', 'error');
    } finally {
      setIsReplySubmitting(false);
    }
  };

  const updateCommentNode = (
    list: ContentComment[],
    commentId: string,
    updater: (node: ContentComment) => ContentComment
  ): ContentComment[] => {
    return list.map((node) => {
      if (node.id === commentId) return updater(node);
      if (node.replies?.length) {
        return {
          ...node,
          replies: updateCommentNode(node.replies, commentId, updater)
        };
      }
      return node;
    });
  };

  const handleVote = async (comment: ContentComment, direction: 1 | -1) => {
    if (!user) {
      showToast('Sign in to vote on community comments.', 'info');
      onNavigate('/signin');
      return;
    }

    const nextVote: 1 | -1 | 0 = comment.viewerVote === direction ? 0 : direction;
    const scoreDelta = nextVote - comment.viewerVote;
    const prevSnapshot = comments;

    setComments((curr) =>
      updateCommentNode(curr, comment.id, (node) => ({
        ...node,
        viewerVote: nextVote,
        score: node.score + scoreDelta
      }))
    );

    try {
      const res = await api.voteComment(comment.id, direction);
      setComments((curr) =>
        updateCommentNode(curr, comment.id, (node) => ({
          ...node,
          score: res.score,
          likesCount: res.likesCount,
          dislikesCount: res.dislikesCount,
          viewerVote: res.viewerVote
        }))
      );
    } catch (err: any) {
      setComments(prevSnapshot);
      showToast(err?.message || 'Could not save vote.', 'error');
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    const clean = editingBody.trim();
    if (!clean) return;
    try {
      const updated = await api.updateComment(commentId, clean);
      setComments((curr) =>
        updateCommentNode(curr, commentId, (node) => ({
          ...node,
          body: updated.body,
          isEdited: true,
          updatedAt: updated.updatedAt
        }))
      );
      setEditingId(null);
      setEditingBody('');
      showToast('Comment updated.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not update comment.', 'error');
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await api.deleteComment(commentId);
      await loadComments();
      showToast('Comment removed.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Could not remove comment.', 'error');
    }
  };

  const handleReport = async (commentId: string, reason: string) => {
    if (!user) {
      onNavigate('/signin');
      return;
    }
    try {
      await api.reportComment(commentId, reason);
      setReportingId(null);
      showToast('Report submitted. Thank you for helping keep ULTRA+ clean.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not submit report.', 'error');
    }
  };

  const toggleReplies = (commentId: string) => {
    setExpandedReplyIds((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) next.delete(commentId);
      else next.add(commentId);
      return next;
    });
  };

  const visibleComments = showAllComments ? comments : comments.slice(0, 6);

  const renderCommentNode = (node: ContentComment, isReply = false) => {
    const owner = isCommentOwner(node);
    const isEditing = editingId === node.id;
    const replies = node.replies || [];
    const repliesExpanded = expandedReplyIds.has(node.id);
    const displayAuthor = node.authorUsername || node.authorName || 'Member';

    return (
      <div
        key={node.id}
        className={`${isReply ? 'pl-8 sm:pl-11 pt-3' : 'py-4 border-b border-white/[0.07] last:border-b-0'}`}
      >
        <div className="flex items-start gap-3">
          <CommentAvatar avatar={node.authorAvatar} name={displayAuthor} small={isReply} />

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs">
              <span className="font-semibold text-white">{displayAuthor}</span>
              <span className="text-white/45 tabular-nums">{formatCommentDate(node.createdAt)}</span>
              {node.seasonNumber ? (
                <span className="text-white/50">· Season {node.seasonNumber}</span>
              ) : null}
              {node.isEdited && <span className="text-white/40">(edited)</span>}
            </div>

            {isEditing ? (
              <div className="space-y-2 pt-1">
                <textarea
                  value={editingBody}
                  onChange={(e) => setEditingBody(e.target.value)}
                  maxLength={2000}
                  rows={2}
                  className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-white/35 resize-y"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSaveEdit(node.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white text-black text-xs font-semibold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setEditingBody('');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/[0.06] text-white/75 text-xs font-medium cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-white/85 leading-relaxed whitespace-pre-wrap break-words">
                {node.body}
              </p>
            )}

            {/* Action Bar */}
            <div className="flex items-center flex-wrap gap-3 pt-1 text-xs text-white/55">
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleVote(node, 1)}
                  aria-label="Upvote comment"
                  aria-pressed={node.viewerVote === 1}
                  className={`p-1 rounded hover:bg-white/10 transition-colors cursor-pointer ${
                    node.viewerVote === 1 ? 'text-white' : 'text-white/55 hover:text-white'
                  }`}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <span
                  className={`tabular-nums font-medium min-w-[1ch] text-center ${
                    node.viewerVote !== 0 ? 'text-white' : 'text-white/75'
                  }`}
                >
                  {node.score}
                </span>
                <button
                  type="button"
                  onClick={() => handleVote(node, -1)}
                  aria-label="Downvote comment"
                  aria-pressed={node.viewerVote === -1}
                  className={`p-1 rounded hover:bg-white/10 transition-colors cursor-pointer ${
                    node.viewerVote === -1 ? 'text-rose-400' : 'text-white/55 hover:text-white'
                  }`}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>

              {!isReply && (
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      onNavigate('/signin');
                      return;
                    }
                    setReplyTargetId((prev) => (prev === node.id ? null : node.id));
                    setReplyText('');
                  }}
                  className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Reply</span>
                </button>
              )}

              {owner && !isEditing && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(node.id);
                      setEditingBody(node.body);
                    }}
                    className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(node.id)}
                    className="inline-flex items-center gap-1 hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </>
              )}

              {!owner && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setReportingId((prev) => (prev === node.id ? null : node.id))}
                    className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                  >
                    <Flag className="w-3 h-3" />
                    <span>Report</span>
                  </button>
                  {reportingId === node.id && (
                    <div className="absolute left-0 top-full mt-1.5 z-40 w-52 rounded-xl bg-[#181a20] border border-white/15 p-1.5 shadow-2xl">
                      {REPORT_REASONS.map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => handleReport(node.id, reason)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
                        >
                          {reason}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Inline Reply Composer */}
            {replyTargetId === node.id && (
              <div className="pt-3 flex items-start gap-2.5">
                <CommentAvatar avatar={activeAvatar} name={activeAuthorUsername} small />
                <div className="flex-1 flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSubmitReply(node.id);
                      }
                    }}
                    placeholder={`Reply to ${displayAuthor}...`}
                    maxLength={2000}
                    className="flex-1 rounded-xl bg-white/[0.05] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/30"
                  />
                  <button
                    type="button"
                    disabled={isReplySubmitting || !replyText.trim()}
                    onClick={() => handleSubmitReply(node.id)}
                    className="px-3 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-neutral-200 disabled:opacity-45 cursor-pointer shrink-0"
                  >
                    Reply
                  </button>
                </div>
              </div>
            )}

            {/* Nested Replies Toggle & Thread */}
            {!isReply && replies.length > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => toggleReplies(node.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-white/60 hover:text-white cursor-pointer transition-colors"
                >
                  <CornerDownRight className="w-3.5 h-3.5" />
                  <span>
                    {repliesExpanded
                      ? `Hide ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`
                      : `Show ${replies.length} ${replies.length === 1 ? 'more reply' : 'more replies'}`}
                  </span>
                  {repliesExpanded ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>

                {repliesExpanded && (
                  <div className="mt-1 space-y-1">
                    {replies.map((reply) => renderCommentNode(reply, true))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      data-tv-zone="detail-comments"
      aria-label="Community Comments"
      className="space-y-5 pt-8 border-t border-white/10"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Comments</h3>
          <span className="text-lg font-medium text-white/45 tabular-nums">({totalCount})</span>
        </div>

        {contentType === 'tv' && typeof selectedSeasonNumber === 'number' && (
          <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setSeasonFilter('all')}
              className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                seasonFilter === 'all' ? 'bg-white text-black' : 'text-white/60 hover:text-white'
              }`}
            >
              All Comments
            </button>
            <button
              type="button"
              onClick={() => setSeasonFilter('season')}
              className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                seasonFilter === 'season' ? 'bg-white text-black' : 'text-white/60 hover:text-white'
              }`}
            >
              Season {selectedSeasonNumber}
            </button>
          </div>
        )}
      </div>

      {/* Composer / Login Prompt */}
      {!user ? (
        <button
          type="button"
          onClick={() => onNavigate('/signin')}
          className="w-full text-left px-4 py-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.09] text-sm text-white/55 hover:text-white/80 transition-colors cursor-pointer"
        >
          Login to leave a comment.
        </button>
      ) : (
        <form onSubmit={handleCreateComment} className="space-y-2.5">
          <div className="flex items-start gap-3">
            <CommentAvatar avatar={activeAvatar} name={activeAuthorUsername} />
            <div className="flex-1 rounded-2xl bg-white/[0.04] border border-white/[0.1] focus-within:border-white/30 transition-colors p-3 space-y-2">
              <textarea
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder={`Share your thoughts on ${title}...`}
                className="w-full bg-transparent text-sm text-white placeholder:text-white/40 focus:outline-none resize-none"
              />
              <div className="flex items-center justify-between gap-3 pt-1 border-t border-white/[0.06]">
                <div className="flex items-center gap-3 text-xs text-white/55">
                  {contentType === 'tv' && typeof selectedSeasonNumber === 'number' && (
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={tagCurrentSeason || seasonFilter === 'season'}
                        onChange={(e) => setTagCurrentSeason(e.target.checked)}
                        className="rounded border-white/25 bg-transparent accent-white"
                      />
                      <span>Tag Season {selectedSeasonNumber}</span>
                    </label>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting || !composerText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-white text-black hover:bg-neutral-200 disabled:opacity-45 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Posting...' : 'Comment'}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Comments Feed */}
      {isLoading ? (
        <div className="space-y-4 pt-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="flex gap-3 py-3 animate-pulse">
              <div className="w-9 h-9 rounded-full bg-white/[0.06] shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-36 rounded bg-white/[0.08]" />
                <div className="h-4 w-3/4 rounded bg-white/[0.05]" />
              </div>
            </div>
          ))}
        </div>
      ) : comments.length === 0 ? (
        <div className="py-8 text-center text-sm text-white/50">
          No comments yet for {title}. {user ? 'Be the first to start the conversation.' : 'Sign in to start the conversation.'}
        </div>
      ) : (
        <div>
          <div className="divide-y divide-white/[0.07]">
            {visibleComments.map((comment) => renderCommentNode(comment, false))}
          </div>

          {comments.length > 6 && (
            <div className="pt-4">
              <button
                type="button"
                onClick={() => setShowAllComments((prev) => !prev)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-white/85 transition-colors cursor-pointer"
              >
                <span>
                  {showAllComments ? 'Show fewer comments' : `See all ${totalCount}`}
                </span>
                {showAllComments ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
