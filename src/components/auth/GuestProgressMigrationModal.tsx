import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CloudUpload,
  CheckCircle2,
  Trash2,
  X,
  Film,
  Tv,
  AlertCircle,
  Loader2,
  UserCheck
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUserData } from '../../context/UserDataContext';
import { useToast } from '../../context/ToastContext';
import { guestProgressMigrationService } from '../../services/playback/GuestProgressMigrationService';
import { formatPlaybackTime } from '../../services/playback/PlaybackProgressResolver';
import { GuestMigrationSummary } from '../../types/index';

export const GuestProgressMigrationModal: React.FC = () => {
  const { user, activeProfile, profiles, isProfileSelected } = useAuth();
  const { reloadProgress } = useUserData();
  const { showToast } = useToast();

  const [summary, setSummary] = useState<GuestMigrationSummary | null>(null);
  const [targetProfileId, setTargetProfileId] = useState<string>('');
  const [isMigrating, setIsMigrating] = useState(false);

  useEffect(() => {
    if (!user?.id || !isProfileSelected || !activeProfile?.id) {
      setSummary(null);
      return;
    }

    const candidate = guestProgressMigrationService.getGuestMigrationSummary();
    if (candidate && candidate.items.length > 0) {
      setSummary(candidate);
      setTargetProfileId(activeProfile.id);
    } else {
      setSummary(null);
    }
  }, [user?.id, isProfileSelected, activeProfile?.id]);

  if (!summary || !user?.id || !isProfileSelected) return null;

  const chosenProfileId = targetProfileId || activeProfile?.id || profiles[0]?.id || '';

  const handleMerge = async () => {
    if (!chosenProfileId || isMigrating) return;
    setIsMigrating(true);
    try {
      const res = await guestProgressMigrationService.migrateGuestProgressToAccount(
        user.id,
        chosenProfileId
      );
      await reloadProgress();
      setSummary(null);

      if (res.cloudFailures > 0 && res.remainingLocalCount > 0) {
        showToast(
          `Saved ${res.migratedCount} title(s) to profile storage. ${res.remainingLocalCount} item(s) kept in guest storage.`,
          'info'
        );
      } else {
        showToast(
          `Merged ${res.migratedCount} guest watch progress ${res.migratedCount === 1 ? 'record' : 'records'} into your profile.`,
          'success'
        );
      }
    } catch {
      showToast('Could not complete cloud sync right now. Your guest progress remains safe locally.', 'error');
    } finally {
      setIsMigrating(false);
    }
  };

  const handleKeepSeparate = () => {
    guestProgressMigrationService.skipMigrationForSession();
    setSummary(null);
    showToast('Kept guest progress separate on this browser.', 'info');
  };

  const handleDiscardLocal = () => {
    guestProgressMigrationService.discardGuestProgress();
    setSummary(null);
    showToast('Local guest watch progress cleared.', 'info');
  };

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sync Guest Watch Progress"
        data-tv-modal="true"
        className="fixed inset-0 z-[10050] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          className="relative w-full max-w-lg rounded-3xl bg-[#0D1017] border border-white/15 shadow-2xl p-6 space-y-5 text-white"
        >
          <button
            type="button"
            onClick={handleKeepSeparate}
            data-tv-modal-close="true"
            aria-label="Close migration prompt"
            className="absolute top-4 right-4 p-2 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-3.5 pr-8">
            <div className="p-3 rounded-2xl bg-white/10 border border-white/15 text-white shrink-0">
              <CloudUpload className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black tracking-tight text-white">
                Sync Guest Watch Progress?
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                Found {summary.items.length} saved playback {summary.items.length === 1 ? 'position' : 'positions'} on this browser
                {summary.moviesCount > 0 ? ` (${summary.moviesCount} movie${summary.moviesCount === 1 ? '' : 's'}` : ''}
                {summary.tvEpisodesCount > 0
                  ? `${summary.moviesCount > 0 ? ', ' : ' ('}${summary.tvEpisodesCount} TV episode${summary.tvEpisodesCount === 1 ? '' : 's'})`
                  : summary.moviesCount > 0
                  ? ')'
                  : ''}. Merge into your account without overwriting newer cloud progress.
              </p>
            </div>
          </div>

          {/* Target profile picker */}
          {profiles.length > 0 && (
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Target ULTRA+ Profile</span>
              </label>
              <select
                value={chosenProfileId}
                onChange={(e) => setTargetProfileId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/15 text-sm font-semibold text-white focus:outline-none focus:border-white/40 cursor-pointer"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.displayName || p.name}{p.id === activeProfile?.id ? ' (Active)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Compact preview of top items */}
          <div className="max-h-40 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
            {summary.items.slice(0, 6).map((item) => (
              <div
                key={`${item.type}_${item.tmdbId}_${item.seasonNumber || 0}_${item.episodeNumber || 0}`}
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.type === 'tv' ? (
                    <Tv className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  ) : (
                    <Film className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  )}
                  <span className="font-bold text-white truncate">
                    {item.title}
                    {item.type === 'tv' && item.seasonNumber && item.episodeNumber
                      ? ` • S${item.seasonNumber}:E${item.episodeNumber}`
                      : ''}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-300 shrink-0">
                  {item.completed
                    ? 'Completed'
                    : `${formatPlaybackTime(item.currentTime)} (${Math.round(item.percentage)}%)`}
                </span>
              </div>
            ))}
            {summary.items.length > 6 && (
              <p className="text-[11px] text-slate-400 text-center">
                +{summary.items.length - 6} more saved items
              </p>
            )}
          </div>

          <div className="flex items-start gap-2 text-[11px] text-slate-400 bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2">
            <AlertCircle className="w-3.5 h-3.5 text-slate-300 shrink-0 mt-0.5" />
            <span>
              Newer timestamps already saved to your cloud profile will always be preserved.
            </span>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDiscardLocal}
              disabled={isMigrating}
              className="px-3.5 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Discard Local</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleKeepSeparate}
                disabled={isMigrating}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                Keep Separate
              </button>
              <button
                type="button"
                onClick={handleMerge}
                disabled={isMigrating}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-200 text-black text-xs font-black flex items-center justify-center gap-1.5 transition-colors shadow-lg cursor-pointer disabled:opacity-60"
              >
                {isMigrating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>{isMigrating ? 'Syncing...' : 'Merge & Sync'}</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
