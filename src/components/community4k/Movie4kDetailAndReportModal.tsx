import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Flag,
  History,
  LogIn,
  MonitorPlay,
  ShieldAlert,
  Trash2,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { community4kService } from '../../services/community4kService';
import {
  buildCinesrcMovieEmbedUrl,
  buildCinezoMovieEmbedUrl,
  Community4kGenre,
  Community4kMovieDetailResponse,
  Community4kMovieSummary,
  Community4kProvider,
  Community4kReport,
  Community4kReportStatus
} from '../../types/community4k';

interface Movie4kDetailAndReportModalProps {
  movie: {
    tmdbId: number;
    title: string;
    releaseYear: number | null;
    posterPath: string | null;
    backdropPath?: string | null;
    tmdbRating: number;
    genres: Community4kGenre[];
  };
  initialProvider?: Community4kProvider;
  onClose: () => void;
  onNavigate: (path: string) => void;
  onSummaryUpdated: (summary: Community4kMovieSummary) => void;
}

const REPORT_STATUS_OPTIONS: Array<{
  value: Community4kReportStatus;
  label: string;
  helper: string;
}> = [
  {
    value: '4K Available',
    label: '4K Available',
    helper: 'A server advertises or offers a 4K stream option.'
  },
  {
    value: '4K Playback Verified',
    label: '4K Playback Verified',
    helper: 'You played the movie and visually confirmed real 4K playback.'
  },
  {
    value: 'No 4K Available',
    label: 'No 4K Available',
    helper: 'Tested available servers and only HD/SD options exist.'
  },
  {
    value: 'Playback Error',
    label: 'Playback Error',
    helper: 'Player or server failed to load or play.'
  },
  {
    value: 'Not Tested',
    label: 'Not Tested',
    helper: 'Clear/reset your prior test entry for this provider.'
  }
];

const RESOLUTION_OPTIONS = ['2160p (4K)', '1440p', '1080p', '720p', 'SD', 'Error / Unknown'];

const FLAG_REASONS = [
  'Server no longer offers 4K',
  'Resolution misreported (actually 1080p or lower)',
  'Broken stream or playback error',
  'Spam or duplicate noise'
];

export const Movie4kDetailAndReportModal: React.FC<Movie4kDetailAndReportModalProps> = ({
  movie,
  initialProvider = 'cinezo',
  onClose,
  onNavigate,
  onSummaryUpdated
}) => {
  const { user } = useAuth();
  const { themeMode } = useTheme();
  const { showToast } = useToast();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const [detail, setDetail] = useState<Community4kMovieDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeProvider, setActiveProvider] = useState<Community4kProvider>(initialProvider);
  const [showPlayerEmbed, setShowPlayerEmbed] = useState(true);

  // Report Form State
  const [status, setStatus] = useState<Community4kReportStatus>('4K Available');
  const [serverName, setServerName] = useState('');
  const [observedResolution, setObservedResolution] = useState('2160p (4K)');
  const [playbackVerified, setPlaybackVerified] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Flagging State
  const [flaggingReportId, setFlaggingReportId] = useState<string | null>(null);
  const [flagReason, setFlagReason] = useState(FLAG_REASONS[0]);
  const [flagDetails, setFlagDetails] = useState('');
  const [flagSubmitting, setFlagSubmitting] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const data = await community4kService.getMovieDetail(movie.tmdbId);
      setDetail(data);
      const effectiveDefault = data.summary?.primaryMovieProvider || activeProvider;
      if (effectiveDefault !== activeProvider) {
        setActiveProvider(effectiveDefault);
      }
      const mine = data.myReports[effectiveDefault];
      if (mine) {
        setStatus(mine.status);
        setServerName(mine.serverName || '');
        setObservedResolution(mine.observedResolution || '2160p (4K)');
        setPlaybackVerified(Boolean(mine.playbackVerified));
        setNotes(mine.notes || '');
      }
    } catch (err: any) {
      showToast(err?.message || 'Unable to load community report details.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
  }, [movie.tmdbId]);

  // Sync form fields when switching provider tabs if user already submitted for that provider
  useEffect(() => {
    if (!detail) return;
    const existing = detail.myReports[activeProvider];
    if (existing) {
      setStatus(existing.status);
      setServerName(existing.serverName || '');
      setObservedResolution(existing.observedResolution || '2160p (4K)');
      setPlaybackVerified(Boolean(existing.playbackVerified));
      setNotes(existing.notes || '');
    } else {
      setStatus('4K Available');
      setServerName('');
      setObservedResolution('2160p (4K)');
      setPlaybackVerified(false);
      setNotes('');
    }
    setFormError(null);
  }, [activeProvider, detail]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleSignInPrompt = () => {
    try {
      sessionStorage.setItem('ultra_intended_destination', '/4k-discovery');
    } catch {}
    onClose();
    onNavigate('/signin');
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!user) {
      handleSignInPrompt();
      return;
    }

    if (status === '4K Playback Verified' && !playbackVerified) {
      setFormError(
        'Please confirm that you actually played this movie and visually observed 4K playback.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await community4kService.submitReport({
        tmdbId: movie.tmdbId,
        provider: activeProvider,
        title: movie.title,
        releaseYear: movie.releaseYear,
        posterPath: movie.posterPath,
        backdropPath: movie.backdropPath,
        tmdbRating: movie.tmdbRating,
        genres: movie.genres,
        serverName,
        observedResolution:
          status === 'No 4K Available' && observedResolution === '2160p (4K)'
            ? '1080p'
            : observedResolution,
        status,
        playbackVerified: status === '4K Playback Verified' ? playbackVerified : false,
        notes
      });

      onSummaryUpdated(result.summary);
      await loadDetail();
      showToast(
        result.created
          ? `Submitted ${activeProvider.toUpperCase()} 4K report for ${movie.title}.`
          : `Updated your ${activeProvider.toUpperCase()} 4K report for ${movie.title}.`,
        'success'
      );
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save your report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteOwnReport = async () => {
    if (!user) return;
    setSubmitting(true);
    try {
      const res = await community4kService.deleteReport(activeProvider, movie.tmdbId);
      onSummaryUpdated(res.summary);
      await loadDetail();
      showToast('Your report has been removed.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Unable to remove report.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFlagSubmit = async (report: Community4kReport) => {
    if (!user) {
      handleSignInPrompt();
      return;
    }
    setFlagSubmitting(true);
    try {
      const res = await community4kService.flagReport(report.id, flagReason, flagDetails);
      showToast(
        res.alreadyFlagged
          ? 'You already flagged this report for moderation review.'
          : 'Report flagged for moderator review.',
        'info'
      );
      setFlaggingReportId(null);
      setFlagDetails('');
      await loadDetail();
    } catch (err: any) {
      showToast(err?.message || 'Unable to submit flag.', 'error');
    } finally {
      setFlagSubmitting(false);
    }
  };

  const embedUrl =
    activeProvider === 'cinezo'
      ? buildCinezoMovieEmbedUrl(movie.tmdbId)
      : buildCinesrcMovieEmbedUrl(movie.tmdbId);

  const summary = detail?.summary;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      data-tv-modal="true"
      aria-labelledby="community-4k-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-6xl max-h-[92vh] rounded-2xl border overflow-hidden flex flex-col shadow-2xl ${
          isLight
            ? 'bg-white border-black/15 text-black'
            : 'bg-[#0A0D14] border-white/15 text-white'
        }`}
      >
        {/* Header Bar */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-4 shrink-0 ${
            isLight ? 'border-black/10' : 'border-white/10'
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2
                id="community-4k-modal-title"
                className="text-lg sm:text-xl font-bold truncate"
              >
                {movie.title}
              </h2>
              <span
                className={`text-xs tabular-nums ${
                  isLight ? 'text-neutral-600' : 'text-slate-400'
                }`}
              >
                {movie.releaseYear || 'TBA'} · TMDB #{movie.tmdbId} ·{' '}
                {movie.tmdbRating > 0 ? `${movie.tmdbRating.toFixed(1)} rating` : 'NR'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            data-tv-modal-close="true"
            className={`w-10 h-10 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isLight
                ? 'border-black/15 hover:bg-black/5 text-black'
                : 'border-white/15 hover:bg-white/10 text-white'
            }`}
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Two-Column Workspace */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Playback Tester (Cinezo Primary / CineSRC Alternative) + Confidence Breakdown */}
          <div className="lg:col-span-7 space-y-5">
            {/* Provider Switcher & Direct Launch */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className={`inline-flex items-center p-1 rounded-lg border ${
                  isLight ? 'bg-neutral-100 border-black/10' : 'bg-[#121622] border-white/10'
                }`}
              >
                {(detail?.summary.primaryMovieProvider === 'cinesrc'
                  ? (['cinesrc', 'cinezo'] as Community4kProvider[])
                  : (['cinezo', 'cinesrc'] as Community4kProvider[])
                ).map((provKey) => {
                  const isPrimaryHere =
                    (detail?.summary.primaryMovieProvider || 'cinezo') === provKey;
                  const label =
                    provKey === 'cinesrc'
                      ? isPrimaryHere
                        ? 'CineSRC (Primary · 4K)'
                        : 'CineSRC (Alternative)'
                      : isPrimaryHere
                      ? 'Cinezo (Primary)'
                      : 'Cinezo (Alternative)';
                  return (
                    <button
                      key={provKey}
                      type="button"
                      onClick={() => setActiveProvider(provKey)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        activeProvider === provKey
                          ? isLight
                            ? 'bg-black text-white'
                            : 'bg-white text-black'
                          : isLight
                          ? 'text-neutral-700 hover:text-black'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate(`/4k-watch-test?tmdbId=${movie.tmdbId}&provider=${activeProvider}`);
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isLight
                      ? 'border-black/15 hover:bg-black/5'
                      : 'border-white/15 hover:bg-white/10'
                  }`}
                >
                  Open in Watch Test
                </button>

                <button
                  type="button"
                  onClick={() => setShowPlayerEmbed((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isLight
                      ? 'border-black/15 hover:bg-black/5'
                      : 'border-white/15 hover:bg-white/10'
                  }`}
                >
                  {showPlayerEmbed ? 'Hide Tester Frame' : 'Show Tester Frame'}
                </button>

                <a
                  href={buildCinezoMovieEmbedUrl(movie.tmdbId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                    isLight
                      ? 'bg-black text-white hover:bg-neutral-800'
                      : 'bg-white text-black hover:bg-neutral-200'
                  }`}
                >
                  <span>Open in Cinezo</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Sandboxed Tester Frame */}
            {showPlayerEmbed && (
              <div
                className={`rounded-xl border overflow-hidden ${
                  isLight ? 'border-black/15 bg-black' : 'border-white/15 bg-black'
                }`}
              >
                <div className="aspect-video w-full bg-black">
                  <iframe
                    key={`${activeProvider}-${movie.tmdbId}`}
                    src={embedUrl}
                    title={`${movie.title} — ${activeProvider === 'cinezo' ? 'Cinezo' : 'CineSRC'} 4K Verification Player`}
                    className="w-full h-full border-0"
                    allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="origin"
                    sandbox={
                      activeProvider === 'cinezo'
                        ? 'allow-scripts allow-same-origin allow-forms allow-presentation'
                        : undefined
                    }
                  />
                </div>
                <div
                  className={`px-3.5 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 border-t ${
                    isLight
                      ? 'bg-neutral-50 border-black/10 text-neutral-600'
                      : 'bg-[#0E121B] border-white/10 text-slate-400'
                  }`}
                >
                  <span>
                    {activeProvider === 'cinezo'
                      ? 'Cinezo runs in a protected sandboxed frame. Use Open in Cinezo to test in a full tab.'
                      : 'CineSRC alternative stream check.'}
                  </span>
                  <span className="font-mono truncate max-w-full">{embedUrl}</span>
                </div>
              </div>
            )}

            {/* Transparent Community Confidence Summary */}
            <section
              className={`rounded-xl border p-4 space-y-3 ${
                isLight ? 'bg-neutral-50 border-black/10' : 'bg-[#0E121B] border-white/10'
              }`}
              aria-label="Community confidence summary"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <MonitorPlay className="w-4 h-4" />
                  <span>Community Verification Breakdown</span>
                </h3>
                <span
                  className={`text-xs font-semibold ${
                    summary?.category === 'Community Verified 4K'
                      ? isLight
                        ? 'text-emerald-700'
                        : 'text-emerald-400'
                      : isLight
                      ? 'text-neutral-700'
                      : 'text-slate-300'
                  }`}
                >
                  {summary?.category || 'Needs Testing'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div
                  className={`p-3 rounded-lg border ${
                    isLight ? 'bg-white border-black/10' : 'bg-[#090B11] border-white/10'
                  }`}
                >
                  <p className={`text-[11px] ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                    4K Playback Verified
                  </p>
                  <p className="text-lg font-bold tabular-nums mt-0.5">
                    {summary?.verifiedPlaybackCount ?? 0}
                  </p>
                </div>
                <div
                  className={`p-3 rounded-lg border ${
                    isLight ? 'bg-white border-black/10' : 'bg-[#090B11] border-white/10'
                  }`}
                >
                  <p className={`text-[11px] ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                    4K Available
                  </p>
                  <p className="text-lg font-bold tabular-nums mt-0.5">
                    {summary?.available4kCount ?? 0}
                  </p>
                </div>
                <div
                  className={`p-3 rounded-lg border ${
                    isLight ? 'bg-white border-black/10' : 'bg-[#090B11] border-white/10'
                  }`}
                >
                  <p className={`text-[11px] ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                    No 4K Available
                  </p>
                  <p className="text-lg font-bold tabular-nums mt-0.5">
                    {summary?.no4kCount ?? 0}
                  </p>
                </div>
                <div
                  className={`p-3 rounded-lg border ${
                    isLight ? 'bg-white border-black/10' : 'bg-[#090B11] border-white/10'
                  }`}
                >
                  <p className={`text-[11px] ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                    Playback Errors
                  </p>
                  <p className="text-lg font-bold tabular-nums mt-0.5">
                    {summary?.playbackErrorCount ?? 0}
                  </p>
                </div>
              </div>

              <div
                className={`text-xs flex flex-wrap gap-x-4 gap-y-1 pt-1 tabular-nums ${
                  isLight ? 'text-neutral-600' : 'text-slate-400'
                }`}
              >
                <span>
                  Most recent result:{' '}
                  <strong className={isLight ? 'text-black' : 'text-white'}>
                    {summary?.mostRecentStatus || 'None yet'}
                  </strong>
                  {summary?.mostRecentProvider ? ` (${summary.mostRecentProvider})` : ''}
                </span>
                <span>
                  Last playback confirmation:{' '}
                  <strong className={isLight ? 'text-black' : 'text-white'}>
                    {summary?.lastVerifiedAt
                      ? new Date(summary.lastVerifiedAt).toLocaleDateString()
                      : 'Not yet confirmed'}
                  </strong>
                </span>
              </div>

              <p className={`text-[11px] leading-relaxed ${isLight ? 'text-neutral-500' : 'text-slate-400'}`}>
                A single unverified &ldquo;4K Available&rdquo; report never promotes a title to Community Verified 4K.
                Titles reach Community Verified 4K only after 2 or more members confirm real 4K playback (or moderator verification).
              </p>
            </section>

            {/* Existing Community Reports List */}
            <section className="space-y-3" aria-label="Community reports list">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">
                  Community Reports ({detail?.reports.length ?? 0})
                </h3>
                {detail?.history && detail.history.length > 0 && (
                  <span className={`text-xs inline-flex items-center gap-1 ${isLight ? 'text-neutral-500' : 'text-slate-400'}`}>
                    <History className="w-3.5 h-3.5" />
                    <span className="tabular-nums">{detail.history.length} logged events</span>
                  </span>
                )}
              </div>

              {loading ? (
                <div className="space-y-2">
                  {[1, 2].map((i) => (
                    <div
                      key={i}
                      className={`h-20 rounded-xl animate-pulse ${
                        isLight ? 'bg-neutral-100' : 'bg-white/5'
                      }`}
                    />
                  ))}
                </div>
              ) : !detail || detail.reports.length === 0 ? (
                <div
                  className={`rounded-xl border p-5 text-sm ${
                    isLight
                      ? 'border-black/10 bg-neutral-50 text-neutral-600'
                      : 'border-white/10 bg-[#0E121B] text-slate-400'
                  }`}
                >
                  No community reports have been submitted for {movie.title} yet. Test playback on Cinezo or CineSRC and log the first verified finding.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {detail.reports.map((report) => (
                    <div
                      key={report.id}
                      className={`rounded-xl border p-3.5 space-y-2 ${
                        isLight ? 'bg-white border-black/10' : 'bg-[#0E121B] border-white/10'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span>{report.userDisplayName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="uppercase font-mono text-[11px]">{report.provider}</span>
                          <span aria-hidden="true">·</span>
                          <span>{report.status}</span>
                          {report.adminOverride && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={isLight ? 'text-emerald-700' : 'text-emerald-400'}>
                                Moderator Verified
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[11px] tabular-nums ${
                              isLight ? 'text-neutral-500' : 'text-slate-400'
                            }`}
                          >
                            {new Date(report.updatedAt).toLocaleString()}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (!user) {
                                handleSignInPrompt();
                                return;
                              }
                              setFlaggingReportId(
                                flaggingReportId === report.id ? null : report.id
                              );
                            }}
                            className={`px-2 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                              isLight
                                ? 'border-black/15 text-neutral-700 hover:bg-black/5'
                                : 'border-white/15 text-slate-300 hover:bg-white/10'
                            }`}
                            title="Flag inaccurate or outdated report"
                          >
                            <Flag className="w-3 h-3" />
                            <span>Flag</span>
                          </button>
                        </div>
                      </div>

                      <p
                        className={`text-xs tabular-nums ${
                          isLight ? 'text-neutral-600' : 'text-slate-400'
                        }`}
                      >
                        Resolution: {report.observedResolution || 'Unknown'}
                        {report.serverName ? ` · Server: ${report.serverName}` : ''}
                        {report.playbackVerified ? ' · Playback confirmed' : ''}
                      </p>

                      {report.notes && (
                        <p className={`text-xs leading-relaxed ${isLight ? 'text-neutral-800' : 'text-slate-200'}`}>
                          {report.notes}
                        </p>
                      )}

                      {flaggingReportId === report.id && (
                        <div
                          className={`mt-2 pt-3 border-t space-y-2.5 ${
                            isLight ? 'border-black/10' : 'border-white/10'
                          }`}
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              value={flagReason}
                              onChange={(e) => setFlagReason(e.target.value)}
                              className={`px-2.5 py-2 rounded-lg border text-xs ${
                                isLight
                                  ? 'bg-white border-black/15 text-black'
                                  : 'bg-[#090B11] border-white/15 text-white'
                              }`}
                              aria-label="Flag reason"
                            >
                              {FLAG_REASONS.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={flagDetails}
                              onChange={(e) => setFlagDetails(e.target.value)}
                              placeholder="Optional context for moderators"
                              className={`px-2.5 py-2 rounded-lg border text-xs ${
                                isLight
                                  ? 'bg-white border-black/15 text-black placeholder:text-neutral-400'
                                  : 'bg-[#090B11] border-white/15 text-white placeholder:text-slate-500'
                              }`}
                            />
                          </div>
                          <div className="flex items-center gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setFlaggingReportId(null)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                                isLight ? 'text-neutral-600 hover:bg-black/5' : 'text-slate-400 hover:bg-white/10'
                              }`}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={flagSubmitting}
                              onClick={() => void handleFlagSubmit(report)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                isLight ? 'bg-black text-white' : 'bg-white text-black'
                              }`}
                            >
                              {flagSubmitting ? 'Submitting...' : 'Submit Flag'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Submit / Update Community 4K Report */}
          <div className="lg:col-span-5">
            <div
              className={`rounded-xl border p-4 sm:p-5 space-y-4 sticky top-0 ${
                isLight ? 'bg-neutral-50 border-black/10' : 'bg-[#0E121B] border-white/10'
              }`}
            >
              <div className="space-y-1">
                <h3 className="text-base font-bold">
                  {detail?.myReports[activeProvider]
                    ? `Update Your ${activeProvider === 'cinezo' ? 'Cinezo' : 'CineSRC'} Report`
                    : `Submit ${activeProvider === 'cinezo' ? 'Cinezo' : 'CineSRC'} 4K Report`}
                </h3>
                <p className={`text-xs leading-relaxed ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                  One report per account per provider. Re-submitting updates your existing entry instead of inflating counts.
                </p>
              </div>

              {!user ? (
                <div
                  className={`rounded-xl border p-4 space-y-3 ${
                    isLight ? 'bg-white border-black/10' : 'bg-[#090B11] border-white/10'
                  }`}
                >
                  <p className="text-sm font-semibold">Sign in required to report</p>
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                    Everyone can browse community 4K discovery results, but an ULTRA+ account is required to submit or flag reports.
                  </p>
                  <button
                    type="button"
                    onClick={handleSignInPrompt}
                    className={`w-full py-2.5 px-4 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer ${
                      isLight
                        ? 'bg-black text-white hover:bg-neutral-800'
                        : 'bg-white text-black hover:bg-neutral-200'
                    }`}
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign In to Submit Report</span>
                  </button>
                </div>
              ) : detail?.isSuspended ? (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-1.5 text-rose-200">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Reporting Access Suspended</span>
                  </div>
                  <p className="text-xs opacity-90">
                    {detail.suspensionReason || 'Your account cannot submit community reports at this time.'}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmitReport} className="space-y-4">
                  {/* Provider Tested */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold block">Provider Tested</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['cinezo', 'cinesrc'] as Community4kProvider[]).map((prov) => (
                        <button
                          key={prov}
                          type="button"
                          onClick={() => setActiveProvider(prov)}
                          className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                            activeProvider === prov
                              ? isLight
                                ? 'bg-black text-white border-black'
                                : 'bg-white text-black border-white'
                              : isLight
                              ? 'bg-white border-black/15 text-black hover:bg-black/5'
                              : 'bg-[#090B11] border-white/15 text-slate-300 hover:bg-white/5'
                          }`}
                        >
                          {prov === 'cinezo' ? 'Cinezo (Primary)' : 'CineSRC (Alt)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Report Status */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold block">Observed 4K Result</label>
                    <div className="space-y-1.5">
                      {REPORT_STATUS_OPTIONS.map((opt) => {
                        const selected = status === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setStatus(opt.value);
                              if (opt.value !== '4K Playback Verified') {
                                setPlaybackVerified(false);
                              }
                            }}
                            className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                              selected
                                ? isLight
                                  ? 'bg-black text-white border-black'
                                  : 'bg-white text-black border-white'
                                : isLight
                                ? 'bg-white border-black/10 text-black hover:border-black/25'
                                : 'bg-[#090B11] border-white/10 text-white hover:border-white/25'
                            }`}
                          >
                            <div className="text-xs font-bold flex items-center justify-between">
                              <span>{opt.label}</span>
                              {selected && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                            </div>
                            <p
                              className={`text-[11px] mt-0.5 ${
                                selected
                                  ? isLight
                                    ? 'text-white/80'
                                    : 'text-black/75'
                                  : isLight
                                  ? 'text-neutral-500'
                                  : 'text-slate-400'
                              }`}
                            >
                              {opt.helper}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Explicit Playback Confirmation Checkbox when 4K Playback Verified is selected */}
                  {status === '4K Playback Verified' && (
                    <label
                      className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer ${
                        isLight
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={playbackVerified}
                        onChange={(e) => setPlaybackVerified(e.target.checked)}
                        className="mt-0.5 w-4 h-4 shrink-0"
                      />
                      <span className="text-xs leading-relaxed font-medium">
                        I actually played this movie on {activeProvider === 'cinezo' ? 'Cinezo' : 'CineSRC'} and confirmed real 4K playback (not just a server menu label).
                      </span>
                    </label>
                  )}

                  {/* Server + Observed Resolution */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="report-server-input" className="text-xs font-semibold block">
                        Server Used
                      </label>
                      <input
                        id="report-server-input"
                        type="text"
                        value={serverName}
                        onChange={(e) => setServerName(e.target.value)}
                        placeholder="e.g. Server 2 / Alpha"
                        className={`w-full px-3 py-2 rounded-lg border text-xs ${
                          isLight
                            ? 'bg-white border-black/15 text-black placeholder:text-neutral-400'
                            : 'bg-[#090B11] border-white/15 text-white placeholder:text-slate-500'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="report-resolution-select" className="text-xs font-semibold block">
                        Observed Resolution
                      </label>
                      <select
                        id="report-resolution-select"
                        value={observedResolution}
                        onChange={(e) => setObservedResolution(e.target.value)}
                        className={`w-full px-3 py-2 rounded-lg border text-xs ${
                          isLight
                            ? 'bg-white border-black/15 text-black'
                            : 'bg-[#090B11] border-white/15 text-white'
                        }`}
                      >
                        {RESOLUTION_OPTIONS.map((resOpt) => (
                          <option key={resOpt} value={resOpt}>
                            {resOpt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Notes */}
                  <div className="space-y-1">
                    <label htmlFor="report-notes-input" className="text-xs font-semibold block">
                      Optional Notes
                    </label>
                    <textarea
                      id="report-notes-input"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Audio tracks, bitrate stability, buffering behavior, or server tip..."
                      className={`w-full px-3 py-2 rounded-lg border text-xs resize-none ${
                        isLight
                          ? 'bg-white border-black/15 text-black placeholder:text-neutral-400'
                          : 'bg-[#090B11] border-white/15 text-white placeholder:text-slate-500'
                      }`}
                    />
                  </div>

                  {formError && (
                    <div className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                        isLight
                          ? 'bg-black text-white hover:bg-neutral-800'
                          : 'bg-white text-black hover:bg-neutral-200'
                      }`}
                    >
                      {submitting
                        ? 'Saving Report...'
                        : detail?.myReports[activeProvider]
                        ? 'Update Report'
                        : 'Submit Report'}
                    </button>

                    {detail?.myReports[activeProvider] && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleDeleteOwnReport()}
                        className={`py-2.5 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                          isLight
                            ? 'border-rose-300 text-rose-700 hover:bg-rose-50'
                            : 'border-rose-500/30 text-rose-300 hover:bg-rose-500/10'
                        }`}
                        title="Delete your report"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
