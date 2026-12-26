// ULTRA+ Social — Release Overview & Community Feedback (Like / Not Like)
// Displays planned 16 January 2027 date formatted from server UTC timestamp,
// clear planned-vs-confirmed disclaimer, and privacy-preserving voting.

import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Info, ShieldCheck, ThumbsDown, ThumbsUp, Users } from 'lucide-react';
import { SOCIAL_DEFAULT_LAUNCH_UTC, SocialFeedbackSummary, SocialFeedbackVote } from '../../types/social';
import { formatLaunchDateForDisplay } from '../../utils/socialValidation';
import { socialApi } from '../../services/socialApi';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { useTheme } from '../../context/ThemeContext';

interface SocialInfoSectionProps {
  onNavigate: (path: string) => void;
}

export const SocialInfoSection: React.FC<SocialInfoSectionProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const { status, setupError, plannedLaunchUtc } = useSocial();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const [feedback, setFeedback] = useState<SocialFeedbackSummary | null>(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFeedback = useCallback(async () => {
    if (setupError) return;
    try {
      const data = await socialApi.getFeedback();
      setFeedback(data);
      if (data.viewerComment) setComment(data.viewerComment);
    } catch {
      // keep silent if unconfigured
    }
  }, [setupError]);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback, user]);

  const handleVote = async (vote: SocialFeedbackVote) => {
    if (!user) {
      onNavigate('/signin');
      return;
    }
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await socialApi.submitFeedback(vote, comment.trim() || undefined);
      setFeedback(updated);
      setMessage(
        vote === 'like'
          ? 'Your vote has been recorded as Like. You can update it while voting remains open.'
          : 'Your vote has been recorded as Not Like. You can update it while voting remains open.'
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to save your vote.');
    } finally {
      setSubmitting(false);
    }
  };

  const launchIso = status?.scheduledLaunchAt || plannedLaunchUtc || SOCIAL_DEFAULT_LAUNCH_UTC;
  const formattedLocalDate = formatLaunchDateForDisplay(launchIso);
  const formattedUtcDate = formatLaunchDateForDisplay(launchIso, 'UTC');
  const cardCls = isLight
    ? 'bg-white border border-black/10 text-black'
    : 'bg-[#0C0F15] border border-white/10 text-white';
  const mutedCls = isLight ? 'text-black/65' : 'text-zinc-400';

  const stateLabel =
    status?.effectiveState === 'live' ? 'Live' :
    status?.effectiveState === 'scheduled' ? 'Approved & Scheduled' :
    status?.effectiveState === 'delayed' ? 'Delayed' :
    status?.effectiveState === 'paused' ? 'Paused' :
    status?.effectiveState === 'cancelled' ? 'Cancelled' :
    status?.effectiveState === 'beta' ? 'Controlled Beta' :
    'Planned';

  return (
    <div className="space-y-6">
      <section className={`rounded-2xl p-6 sm:p-8 ${cardCls}`}>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider mb-3">
          <Users className="w-4 h-4 shrink-0" />
          <span>ULTRA+ Social</span>
          <span className={mutedCls}>·</span>
          <span className={mutedCls}>{stateLabel}</span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mb-3">
          Connect around movies, TV, and anime
        </h1>

        <p className={`text-sm sm:text-base leading-relaxed max-w-2xl mb-6 ${mutedCls}`}>
          ULTRA+ Social is a community space designed to sit alongside your streaming experience — featuring posts, polls, 24-hour disappearing Stories, private 1:1 messaging, optional voice and video calling, and human moderation.
        </p>

        <div className={`grid sm:grid-cols-2 gap-4 pt-5 border-t ${isLight ? 'border-black/10' : 'border-white/10'}`}>
          <div className="flex items-start gap-3">
            <Calendar className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider mb-1">Planned release date</p>
              <p className="text-sm font-semibold tabular-nums">16 January 2027</p>
              <p className={`text-xs mt-0.5 tabular-nums ${mutedCls}`}>
                Local: {formattedLocalDate} · UTC: {formattedUtcDate}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider mb-1">Release & privacy policy</p>
              <p className={`text-xs leading-relaxed ${mutedCls}`}>
                This date is planned and subject to approval, testing, delay, or cancellation. Social activity is strictly separated from your viewing profile, watch history, and recommendations.
              </p>
            </div>
          </div>
        </div>

        {(status?.delayReason || status?.decisionNote) && (
          <div className={`mt-5 pt-4 border-t text-xs flex items-start gap-2.5 ${isLight ? 'border-black/10 text-black/80' : 'border-white/10 text-zinc-300'}`}>
            <Info className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="space-y-1">
              {status.delayReason && <p><span className="font-semibold">Schedule note:</span> {status.delayReason}</p>}
              {status.decisionNote && <p><span className="font-semibold">Release update:</span> {status.decisionNote}</p>}
            </div>
          </div>
        )}
      </section>

      <section className={`rounded-2xl p-6 ${cardCls}`}>
        <h2 className="text-base font-semibold mb-3">What is included</h2>
        <div className={`grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 text-sm ${mutedCls}`}>
          <div>
            <p className={`font-medium mb-0.5 ${isLight ? 'text-black' : 'text-white'}`}>Posts, polls & title links</p>
            <p className="text-xs leading-relaxed">Share thoughts, questions, recommendations, images, polls, and movie/TV/anime references.</p>
          </div>
          <div>
            <p className={`font-medium mb-0.5 ${isLight ? 'text-black' : 'text-white'}`}>24-hour Stories</p>
            <p className="text-xs leading-relaxed">Short updates enforced server-side to expire exactly 24 hours after posting.</p>
          </div>
          <div>
            <p className={`font-medium mb-0.5 ${isLight ? 'text-black' : 'text-white'}`}>Private messaging</p>
            <p className="text-xs leading-relaxed">1:1 conversations with message requests, read receipts, and blocking controls.</p>
          </div>
          <div>
            <p className={`font-medium mb-0.5 ${isLight ? 'text-black' : 'text-white'}`}>Voice & video calling</p>
            <p className="text-xs leading-relaxed">Optional 1:1 WebRTC calls with explicit media permission prompts and participant privacy checks.</p>
          </div>
          <div>
            <p className={`font-medium mb-0.5 ${isLight ? 'text-black' : 'text-white'}`}>Account-level identity</p>
            <p className="text-xs leading-relaxed">Choose a unique @username separate from household viewing profiles or Kids mode.</p>
          </div>
          <div>
            <p className={`font-medium mb-0.5 ${isLight ? 'text-black' : 'text-white'}`}>Human moderation</p>
            <p className="text-xs leading-relaxed">Report harassment, spam, impersonation, or abuse. Every review is handled by people, never an AI moderator.</p>
          </div>
        </div>
      </section>

      {/* Community Like / Not Like Release Feedback */}
      <section className={`rounded-2xl p-6 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <h2 className="text-base font-semibold">Should ULTRA+ launch Social?</h2>
          {feedback && (
            <span className={`text-xs ${mutedCls}`}>
              {feedback.feedbackOpen ? 'Voting open' : 'Voting closed'}
            </span>
          )}
        </div>
        <p className={`text-xs leading-relaxed mb-4 ${mutedCls}`}>
          Share your preference with one vote per eligible account. Individual voter identities are kept private. Community feedback informs the release decision and does not automatically cancel the project.
        </p>

        {!setupError && (
          <>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={400}
              rows={2}
              placeholder="Optional note for the ULTRA+ team (max 400 characters)"
              className={`w-full rounded-xl px-3.5 py-2.5 text-sm border focus:outline-none focus-visible:ring-2 mb-3 ${
                isLight
                  ? 'bg-neutral-50 border-black/15 text-black placeholder:text-black/45 focus-visible:ring-black'
                  : 'bg-white/[0.03] border-white/15 text-white placeholder:text-zinc-500 focus-visible:ring-white'
              }`}
            />

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={submitting || (feedback ? !feedback.feedbackOpen : false)}
                onClick={() => handleVote('like')}
                className={`inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl text-sm font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                  feedback?.viewerVote === 'like'
                    ? isLight ? 'bg-black text-white border-black' : 'bg-white text-black border-white'
                    : isLight ? 'bg-white text-black border-black/15 hover:bg-black/5' : 'bg-white/[0.04] text-white border-white/15 hover:bg-white/10'
                }`}
              >
                <ThumbsUp className="w-4 h-4" />
                <span>Like</span>
              </button>

              <button
                type="button"
                disabled={submitting || (feedback ? !feedback.feedbackOpen : false)}
                onClick={() => handleVote('not_like')}
                className={`inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl text-sm font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                  feedback?.viewerVote === 'not_like'
                    ? isLight ? 'bg-black text-white border-black' : 'bg-white text-black border-white'
                    : isLight ? 'bg-white text-black border-black/15 hover:bg-black/5' : 'bg-white/[0.04] text-white border-white/15 hover:bg-white/10'
                }`}
              >
                <ThumbsDown className="w-4 h-4" />
                <span>Not Like</span>
              </button>

              {!user && (
                <span className={`text-xs ${mutedCls}`}>Sign in required to cast a vote.</span>
              )}
            </div>

            {message && (
              <p className="mt-3 text-xs flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{message}</span>
              </p>
            )}
            {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}

            {feedback?.totalsVisible && feedback.totalCount !== null && (
              <div className={`mt-5 pt-4 border-t grid grid-cols-3 gap-4 text-xs tabular-nums ${isLight ? 'border-black/10' : 'border-white/10'}`}>
                <div>
                  <p className={mutedCls}>Like</p>
                  <p className="text-base font-bold mt-0.5">{feedback.likeCount} ({feedback.likePercent}%)</p>
                </div>
                <div>
                  <p className={mutedCls}>Not Like</p>
                  <p className="text-base font-bold mt-0.5">{feedback.notLikeCount} ({feedback.notLikePercent}%)</p>
                </div>
                <div>
                  <p className={mutedCls}>Total votes</p>
                  <p className="text-base font-bold mt-0.5">{feedback.totalCount}</p>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
