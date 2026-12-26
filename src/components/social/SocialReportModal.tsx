// ULTRA+ Social — Safety Report Modal (11 Categories, Reporter Identity Protected)

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { SOCIAL_REPORT_CATEGORIES, SocialReportCategory, SocialReportTargetType } from '../../types/social';
import { socialApi } from '../../services/socialApi';
import { useTheme } from '../../context/ThemeContext';

interface SocialReportModalProps {
  targetType: SocialReportTargetType;
  targetId: string;
  targetLabel?: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

export const SocialReportModal: React.FC<SocialReportModalProps> = ({
  targetType,
  targetId,
  targetLabel,
  onClose,
  onSubmitted
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [category, setCategory] = useState<SocialReportCategory>('harassment');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await socialApi.submitReport({ targetType, targetId, category, details });
      setDone(true);
      onSubmitted?.();
    } catch (err: any) {
      setError(err?.message || 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Report content"
    >
      <div
        className={`w-full max-w-md rounded-2xl p-6 border ${
          isLight ? 'bg-white border-black/15 text-black' : 'bg-[#0C0F15] border-white/15 text-white'
        }`}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold">Report {targetLabel || targetType}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="space-y-4">
            <p className="text-sm">
              Your report has been queued for human moderation review. The reported account will not see who submitted it.
            </p>
            <button
              type="button"
              onClick={onClose}
              className={`w-full min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer ${
                isLight ? 'bg-black text-white' : 'bg-white text-black'
              }`}
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className={`text-xs ${isLight ? 'text-black/65' : 'text-zinc-400'}`}>
              Reports are reviewed by human moderators. Your identity is never shared with the reported account.
            </p>

            <div>
              <label className="block text-xs font-semibold mb-1.5" htmlFor="report-category">Reason</label>
              <select
                id="report-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as SocialReportCategory)}
                className={`w-full rounded-xl px-3.5 py-2.5 text-sm border ${
                  isLight ? 'bg-neutral-50 border-black/15 text-black' : 'bg-[#141821] border-white/15 text-white'
                }`}
              >
                {SOCIAL_REPORT_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5" htmlFor="report-details">Additional context (optional)</label>
              <textarea
                id="report-details"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={3}
                maxLength={1000}
                placeholder="Share anything that helps our moderation team review this accurately."
                className={`w-full rounded-xl px-3.5 py-2.5 text-sm border ${
                  isLight ? 'bg-neutral-50 border-black/15 text-black' : 'bg-white/[0.03] border-white/15 text-white'
                }`}
              />
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`px-4 min-h-[44px] rounded-xl text-sm border cursor-pointer ${
                  isLight ? 'border-black/15 hover:bg-black/5' : 'border-white/15 hover:bg-white/10'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`px-5 min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-50 ${
                  isLight ? 'bg-black text-white' : 'bg-white text-black'
                }`}
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
