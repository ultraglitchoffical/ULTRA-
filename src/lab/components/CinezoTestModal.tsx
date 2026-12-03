import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  History,
  MonitorPlay,
  RefreshCw,
  Save,
  Shield,
  X
} from 'lucide-react';
import {
  buildCineSrcTestUrl,
  buildCinezoTestUrl,
  LabMovieItem,
  LabProviderId,
  OBSERVED_RESOLUTIONS,
  VERIFICATION_STATUSES,
  VerificationRecord,
  VerificationStatus
} from '../types';
import { StatusBadge } from './StatusBadge';

interface CinezoTestModalProps {
  movie: LabMovieItem | null;
  initialProvider?: LabProviderId;
  existingRecords: VerificationRecord[];
  onClose: () => void;
  onSave: (payload: {
    tmdbId: number;
    title: string;
    releaseYear: number | null;
    posterPath: string | null;
    rating: number;
    genres: string[];
    provider: LabProviderId;
    serverUsed: string;
    observedResolution: string;
    status: VerificationStatus;
    notes: string;
  }) => Promise<void>;
}

const SERVER_PRESETS = ['Auto / Default', 'Server 1', 'Server 2', 'VIP', 'Cloud 4K', 'Alpha'];

export const CinezoTestModal: React.FC<CinezoTestModalProps> = ({
  movie,
  initialProvider = 'cinezo',
  existingRecords,
  onClose,
  onSave
}) => {
  const [provider, setProvider] = useState<LabProviderId>(initialProvider);
  const [serverUsed, setServerUsed] = useState('');
  const [observedResolution, setObservedResolution] = useState<string>('2160p (4K UHD)');
  const [status, setStatus] = useState<VerificationStatus>('Not tested');
  const [notes, setNotes] = useState('');
  const [showPlayer, setShowPlayer] = useState(true);
  const [playerKey, setPlayerKey] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const tmdbId = movie ? (movie.tmdbId || movie.id) : 0;

  const currentRecord = existingRecords.find(
    (r) => r.tmdbId === tmdbId && r.provider === provider
  );

  useEffect(() => {
    setProvider(initialProvider);
    setShowPlayer(true);
    setSaveFeedback(null);
    setErrorText(null);
  }, [movie?.id, initialProvider]);

  useEffect(() => {
    if (!movie) return;
    if (currentRecord) {
      setServerUsed(currentRecord.serverUsed || '');
      setObservedResolution(currentRecord.observedResolution || 'Unknown');
      setStatus(currentRecord.status);
      setNotes(currentRecord.notes || '');
    } else {
      setServerUsed(provider === 'cinezo' ? 'Auto / Default' : 'CineSRC Default');
      setObservedResolution('Unknown');
      setStatus('Not tested');
      setNotes('');
    }
    setSaveFeedback(null);
    setErrorText(null);
  }, [movie?.id, provider, currentRecord?.updatedAt]);

  if (!movie) return null;

  const cinezoUrl = buildCinezoTestUrl(tmdbId);
  const cinesrcUrl = buildCineSrcTestUrl(tmdbId);
  const activeEmbedUrl = provider === 'cinezo' ? cinezoUrl : cinesrcUrl;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorText(null);
    setSaveFeedback(null);

    try {
      await onSave({
        tmdbId,
        title: movie.title,
        releaseYear: movie.year || (movie.releaseDate ? Number(movie.releaseDate.slice(0, 4)) || null : null),
        posterPath: movie.posterPath,
        rating: movie.rating,
        genres: (movie.genres || []).map((g) => g.name),
        provider,
        serverUsed: serverUsed.trim(),
        observedResolution: observedResolution.trim(),
        status,
        notes: notes.trim()
      });
      setSaveFeedback(`Saved ${provider.toUpperCase()} verification record.`);
    } catch (err: any) {
      setErrorText(err?.message || 'Failed to save verification record.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cinezo-test-modal-title"
    >
      <div className="w-full max-w-6xl rounded-2xl border border-white/12 bg-[#0B0D14] shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Top Modal Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-[#0F121D] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {movie.posterPath && (
              <img
                src={movie.posterPath}
                alt={movie.title}
                className="w-10 h-14 object-cover rounded-md border border-white/10 shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="cinezo-test-modal-title" className="text-base sm:text-lg font-bold text-white truncate">
                  {movie.title}
                </h2>
                {movie.year && (
                  <span className="text-xs font-mono-code text-zinc-400">({movie.year})</span>
                )}
                <span className="text-xs font-mono-code text-violet-300 bg-violet-500/12 border border-violet-500/30 rounded px-1.5 py-0.5">
                  TMDB #{tmdbId}
                </span>
              </div>
              <p className="text-xs text-zinc-400 truncate mt-0.5">
                {(movie.genres || []).map((g) => g.name).join(' · ') || 'Feature Film'} · Rating {movie.rating.toFixed(1)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={cinezoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/35 bg-blue-500/15 hover:bg-blue-500/25 px-3 py-1.5 text-xs font-semibold text-blue-200 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Cinezo Tab
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close test modal"
              className="rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 p-2 text-zinc-300 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Split Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto flex-1">
          {/* Left: Sandboxed Provider Playback */}
          <div className="lg:col-span-7 p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col gap-4 bg-[#07080D]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-white/10 bg-[#10131F] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setProvider('cinezo');
                    setPlayerKey((k) => k + 1);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    provider === 'cinezo'
                      ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Cinezo (Primary)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProvider('cinesrc');
                    setPlayerKey((k) => k + 1);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    provider === 'cinesrc'
                      ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  CineSRC (Alternative)
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlayerKey((k) => k + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121523] hover:bg-[#191D30] px-2.5 py-1.5 text-xs text-zinc-300 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reload Player
                </button>
                <button
                  type="button"
                  onClick={() => setShowPlayer((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121523] hover:bg-[#191D30] px-2.5 py-1.5 text-xs text-zinc-300 transition-colors cursor-pointer"
                >
                  <MonitorPlay className="w-3.5 h-3.5" />
                  {showPlayer ? 'Hide Embed' : 'Load Embed'}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black overflow-hidden aspect-video relative">
              {showPlayer ? (
                <iframe
                  key={`${provider}-${tmdbId}-${playerKey}`}
                  src={activeEmbedUrl}
                  title={`${movie.title} — ${provider} verification player`}
                  className="w-full h-full border-0"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <MonitorPlay className="w-9 h-9 text-zinc-600" />
                  <p className="text-xs text-zinc-400 max-w-sm">
                    Player embed hidden. Click &ldquo;Load Embed&rdquo; or use &ldquo;Open Cinezo Tab&rdquo; above to inspect available servers and stream resolution.
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/8 bg-[#0E111B] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 text-zinc-300">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  Sandboxed Verification Embed ({provider === 'cinezo' ? 'Cinezo Primary' : 'CineSRC Alt'})
                </span>
                <span className="text-[11px] text-zinc-500">Popups & top navigation blocked</span>
              </div>
              <div className="font-mono-code text-[11px] text-zinc-400 break-all bg-black/40 rounded-md px-2.5 py-1.5 border border-white/5">
                {activeEmbedUrl}
              </div>
            </div>
          </div>

          {/* Right: Verification Form & Record History */}
          <div className="lg:col-span-5 p-4 sm:p-5 space-y-5 bg-[#0D0F18]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Record {provider === 'cinezo' ? 'Cinezo' : 'CineSRC'} Result
              </h3>
              {currentRecord && <StatusBadge status={currentRecord.status} compact />}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Verification Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as VerificationStatus)}
                  className="w-full rounded-lg border border-white/12 bg-[#141726] px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                >
                  {VERIFICATION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Observed Resolution
                  </label>
                  <select
                    value={observedResolution}
                    onChange={(e) => setObservedResolution(e.target.value)}
                    className="w-full rounded-lg border border-white/12 bg-[#141726] px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                  >
                    {OBSERVED_RESOLUTIONS.map((resOpt) => (
                      <option key={resOpt} value={resOpt}>
                        {resOpt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Server Used
                  </label>
                  <input
                    type="text"
                    value={serverUsed}
                    onChange={(e) => setServerUsed(e.target.value)}
                    maxLength={120}
                    placeholder="e.g. Server 1 (4K)"
                    className="w-full rounded-lg border border-white/12 bg-[#141726] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SERVER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setServerUsed(preset)}
                    className="rounded border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] px-2 py-1 text-[11px] text-zinc-300 transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Testing Notes
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Record audio tracks, HDR/DV flags, buffering, subtitle behavior, or fallback server notes..."
                  className="w-full rounded-lg border border-white/12 bg-[#141726] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500 resize-y"
                />
              </div>

              <p className="text-[11px] text-zinc-500 leading-relaxed">
                Manual verification only: 4K status is never assumed from TMDB metadata and requires explicit admin confirmation. Saving updates the single record for ({provider.toUpperCase()}, TMDB #{tmdbId}) without creating duplicates.
              </p>

              {errorText && (
                <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {errorText}
                </div>
              )}

              {saveFeedback && (
                <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{saveFeedback}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSaving}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition-all cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {isSaving
                  ? 'Saving Verification...'
                  : currentRecord
                    ? 'Update Verification Record'
                    : 'Save Verification Record'}
              </button>
            </form>

            {/* Verification Change History */}
            <div className="pt-4 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-violet-400" />
                  Verification History ({currentRecord?.history?.length || 0})
                </h4>
              </div>

              {!currentRecord || currentRecord.history.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No verification history recorded yet for {provider.toUpperCase()} on this title.
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {currentRecord.history.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-lg border border-white/8 bg-[#121523] p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-zinc-200">
                          {entry.previousStatus ? `${entry.previousStatus} → ` : ''}
                          <span className="text-violet-300">{entry.newStatus}</span>
                        </span>
                        <span className="font-mono-code text-[10px] text-zinc-500">
                          {new Date(entry.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-400 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>Admin: {entry.adminEmail}</span>
                        {entry.observedResolution && <span>Res: {entry.observedResolution}</span>}
                        {entry.serverUsed && <span>Server: {entry.serverUsed}</span>}
                      </div>
                      {entry.notes && (
                        <p className="text-[11px] text-zinc-300/85 pt-0.5">{entry.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
