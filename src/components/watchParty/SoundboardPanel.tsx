import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Square,
  Search,
  Plus,
  Upload,
  Heart,
  Flag,
  Trash2,
  Loader2,
  Music2,
  AlertCircle,
  X,
  ShieldAlert
} from 'lucide-react';
import { SoundboardRecord, SoundboardSoundItem, WatchPartySoundboardPermission } from '../../types/watchParty';
import { soundboardAudioManager, soundboardService } from '../../services/soundboardService';

const SOUND_CATEGORIES = ['All', 'Reactions', 'Laughter', 'Dramatic', 'Cinema', 'Meme', 'SFX'];

type SoundTabId = 'community' | 'mine' | 'favorites' | 'recent';

interface SoundboardPanelProps {
  roomId: string;
  isAuthenticated: boolean;
  isHost: boolean;
  isCoHost: boolean;
  currentUserName?: string;
  currentProfileId?: string;
  soundboardsEnabled: boolean;
  soundboardPermission: WatchPartySoundboardPermission;
  cooldownSeconds: number;
  volume: number;
  muted: boolean;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onPlaySound: (sound: SoundboardSoundItem) => Promise<{ ok: boolean; error?: string }>;
}

export const SoundboardPanel: React.FC<SoundboardPanelProps> = ({
  isAuthenticated,
  isHost,
  isCoHost,
  currentUserName,
  currentProfileId,
  soundboardsEnabled,
  soundboardPermission,
  cooldownSeconds,
  volume,
  muted,
  onVolumeChange,
  onToggleMute,
  onPlaySound
}) => {
  const [tab, setTab] = useState<SoundTabId>('community');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');

  const [available, setAvailable] = useState<boolean | null>(null);
  const [myBoards, setMyBoards] = useState<SoundboardRecord[]>([]);
  const [publicBoards, setPublicBoards] = useState<SoundboardRecord[]>([]);
  const [recentSounds, setRecentSounds] = useState<SoundboardSoundItem[]>(() =>
    soundboardService.getRecentSounds()
  );
  const [loading, setLoading] = useState(false);
  const [activeSoundId, setActiveSoundId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success' | 'info'; text: string } | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);

  // Create Board form
  const [showCreateBoard, setShowCreateBoard] = useState(false);
  const [boardName, setBoardName] = useState('');
  const [boardDesc, setBoardDesc] = useState('');
  const [boardVisibility, setBoardVisibility] = useState<'private' | 'public'>('private');
  const [creatingBoard, setCreatingBoard] = useState(false);

  // Upload Sound form
  const [uploadBoardId, setUploadBoardId] = useState<string | null>(null);
  const [soundName, setSoundName] = useState('');
  const [soundCategory, setSoundCategory] = useState('Reactions');
  const [soundFile, setSoundFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const audioInputRef = useRef<HTMLInputElement>(null);

  // Report state
  const [reportingBoardId, setReportingBoardId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Inappropriate or loud audio');
  const [submittingReport, setSubmittingReport] = useState(false);

  const canPlayInRoom =
    soundboardsEnabled &&
    soundboardPermission !== 'disabled' &&
    (soundboardPermission === 'everyone' || isHost || isCoHost);

  useEffect(() => {
    return soundboardAudioManager.subscribe(setActiveSoundId);
  }, []);

  const loadBoards = async () => {
    setLoading(true);
    const res = await soundboardService.listBoards({ search });
    setAvailable(res.available);
    setMyBoards(res.myBoards);
    setPublicBoards(res.publicBoards);
    if (!res.available && res.error) {
      setFeedback({ type: 'info', text: res.error });
    }
    setLoading(false);
  };

  useEffect(() => {
    const t = setTimeout(() => void loadBoards(), 180);
    return () => clearTimeout(t);
  }, [search]);

  const handleTriggerSound = async (sound: SoundboardSoundItem) => {
    setFeedback(null);
    if (!canPlayInRoom) {
      setFeedback({
        type: 'error',
        text:
          !soundboardsEnabled || soundboardPermission === 'disabled'
            ? 'Soundboards are turned off by the host.'
            : 'Only hosts and co-hosts can trigger sounds in this room.'
      });
      return;
    }

    if (!isHost && Date.now() < cooldownUntil) {
      const wait = Math.ceil((cooldownUntil - Date.now()) / 1000);
      setFeedback({ type: 'info', text: `Cooldown active (${wait}s remaining).` });
      return;
    }

    const res = await onPlaySound(sound);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Could not play sound.' });
      return;
    }

    soundboardService.recordRecentSound(sound);
    setRecentSounds(soundboardService.getRecentSounds());
    if (!isHost) {
      setCooldownUntil(Date.now() + cooldownSeconds * 1000);
    }
  };

  const handleCreateBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setCreatingBoard(true);
    try {
      const created = await soundboardService.createSoundboard({
        name: boardName,
        description: boardDesc,
        visibility: boardVisibility,
        status: boardVisibility === 'public' ? 'published' : 'draft',
        ownerName: currentUserName,
        profileId: currentProfileId
      });
      setMyBoards((prev) => [created, ...prev]);
      setBoardName('');
      setBoardDesc('');
      setShowCreateBoard(false);
      setUploadBoardId(created.id);
      setFeedback({ type: 'success', text: `Created soundboard "${created.name}".` });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not create soundboard.' });
    } finally {
      setCreatingBoard(false);
    }
  };

  const handleUploadSound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadBoardId || !soundFile) {
      setFeedback({ type: 'error', text: 'Select an MP3, WAV, OGG, WebM, or M4A clip first.' });
      return;
    }
    setFeedback(null);
    setUploading(true);
    try {
      const created = await soundboardService.uploadSound({
        soundboardId: uploadBoardId,
        file: soundFile,
        name: soundName,
        category: soundCategory
      });
      setMyBoards((prev) =>
        prev.map((b) => (b.id === uploadBoardId ? { ...b, sounds: [...b.sounds, created] } : b))
      );
      setSoundFile(null);
      setSoundName('');
      if (audioInputRef.current) audioInputRef.current.value = '';
      setFeedback({ type: 'success', text: `Uploaded "${created.name}".` });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Sound upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  const handleToggleFavorite = async (board: SoundboardRecord) => {
    try {
      const next = await soundboardService.toggleFavorite(board.id, Boolean(board.isFavorited));
      const patch = (list: SoundboardRecord[]) =>
        list.map((b) =>
          b.id === board.id
            ? { ...b, isFavorited: next, favoritesCount: Math.max(0, b.favoritesCount + (next ? 1 : -1)) }
            : b
        );
      setPublicBoards(patch);
      setMyBoards(patch);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not update favourite.' });
    }
  };

  const handleTogglePublish = async (board: SoundboardRecord) => {
    const makePublic = board.visibility !== 'public' || board.status !== 'published';
    try {
      await soundboardService.updateSoundboard(board.id, {
        visibility: makePublic ? 'public' : 'private',
        status: makePublic ? 'published' : 'draft'
      });
      setMyBoards((prev) =>
        prev.map((b) =>
          b.id === board.id
            ? { ...b, visibility: makePublic ? 'public' : 'private', status: makePublic ? 'published' : 'draft' }
            : b
        )
      );
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not update soundboard visibility.' });
    }
  };

  const handleDeleteSound = async (boardId: string, sound: SoundboardSoundItem) => {
    try {
      await soundboardService.deleteSound(sound);
      setMyBoards((prev) =>
        prev.map((b) => (b.id === boardId ? { ...b, sounds: b.sounds.filter((s) => s.id !== sound.id) } : b))
      );
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not delete sound.' });
    }
  };

  const handleSubmitReport = async (boardId: string) => {
    setSubmittingReport(true);
    try {
      await soundboardService.reportSoundboard({ soundboardId: boardId, reason: reportReason });
      setReportingBoardId(null);
      setFeedback({ type: 'success', text: 'Report submitted for moderation review.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not submit report.' });
    } finally {
      setSubmittingReport(false);
    }
  };

  const displayedBoards = useMemo(() => {
    const base =
      tab === 'mine'
        ? myBoards
        : tab === 'favorites'
        ? publicBoards.filter((b) => b.isFavorited)
        : publicBoards;
    if (category === 'All') return base;
    return base
      .map((b) => ({
        ...b,
        sounds: b.sounds.filter((s) => s.category.toLowerCase() === category.toLowerCase())
      }))
      .filter((b) => b.sounds.length > 0 || tab === 'mine');
  }, [tab, myBoards, publicBoards, category]);

  return (
    <div className="flex flex-col h-full min-h-0 text-white">
      {/* Audio Volume & Safety Controls */}
      <div className="p-3.5 border-b border-white/[0.08] space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Music2 className="w-4 h-4 text-sky-300 shrink-0" />
            <span className="text-xs font-semibold tracking-tight truncate">Room Soundboard</span>
          </div>
          <div className="flex items-center gap-1.5">
            {activeSoundId && (
              <button
                type="button"
                onClick={() => soundboardAudioManager.stop()}
                className="h-7 px-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop
              </button>
            )}
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Unmute room soundboard for me' : 'Mute room soundboard for me'}
              className={`h-7 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                muted
                  ? 'bg-rose-500/20 border-rose-500/35 text-rose-200'
                  : 'bg-white/[0.06] border-white/[0.1] text-slate-200 hover:bg-white/[0.12]'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {muted ? 'Muted' : `${Math.round(volume * 100)}%`}
            </button>
          </div>
        </div>

        {/* Safe Volume Slider */}
        <div className="flex items-center gap-2.5">
          <span className="text-[10px] text-slate-400 shrink-0">My volume</span>
          <input
            type="range"
            min={0}
            max={100}
            value={muted ? 0 : Math.round(volume * 100)}
            onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
            aria-label="Personal soundboard volume"
            className="flex-1 h-1.5 rounded-full accent-white bg-white/15 cursor-pointer"
          />
        </div>

        {!canPlayInRoom && (
          <div className="px-2.5 py-1.5 rounded-xl bg-amber-500/12 border border-amber-500/25 flex items-center gap-2 text-[11px] text-amber-100">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-amber-300" />
            <span>
              {!soundboardsEnabled || soundboardPermission === 'disabled'
                ? 'Soundboards are disabled by the room host.'
                : 'Host-only mode: only hosts & co-hosts can trigger clips.'}
            </span>
          </div>
        )}

        {/* Search & Tabs */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search soundboards..."
            className="w-full h-8 pl-8 pr-3 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white placeholder-slate-400 focus:outline-none focus:border-white/30"
          />
        </div>

        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'community', label: 'Community' },
              { id: 'mine', label: 'My Boards' },
              { id: 'favorites', label: 'Favourites' },
              { id: 'recent', label: 'Recent' }
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setFeedback(null);
              }}
              className={`h-8 rounded-xl text-[10px] font-semibold transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-white text-black'
                  : 'bg-white/[0.05] hover:bg-white/[0.11] text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab !== 'recent' && (
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none">
            {SOUND_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-medium shrink-0 cursor-pointer transition-colors ${
                  category === cat
                    ? 'bg-white/20 text-white'
                    : 'bg-white/[0.04] text-slate-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`mx-3 mt-2.5 px-2.5 py-1.5 rounded-xl text-[11px] flex items-start gap-1.5 border ${
            feedback.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
              : feedback.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
              : 'bg-sky-500/15 border-sky-500/30 text-sky-200'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span className="flex-1 leading-snug">{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 scrollbar-thin">
        {tab === 'mine' && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              My Soundboards ({myBoards.length})
            </span>
            {isAuthenticated && available !== false && (
              <button
                type="button"
                onClick={() => setShowCreateBoard((v) => !v)}
                className="h-7 px-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                New Board
              </button>
            )}
          </div>
        )}

        {tab === 'mine' && showCreateBoard && (
          <form
            onSubmit={handleCreateBoard}
            className="p-3 rounded-2xl bg-white/[0.05] border border-white/[0.1] space-y-2"
          >
            <input
              type="text"
              required
              value={boardName}
              onChange={(e) => setBoardName(e.target.value)}
              placeholder="Soundboard name"
              maxLength={60}
              className="w-full h-8 px-2.5 rounded-xl bg-black/35 border border-white/[0.12] text-xs text-white placeholder-slate-400"
            />
            <input
              type="text"
              value={boardDesc}
              onChange={(e) => setBoardDesc(e.target.value)}
              placeholder="Description (optional)"
              maxLength={200}
              className="w-full h-8 px-2.5 rounded-xl bg-black/35 border border-white/[0.12] text-xs text-white placeholder-slate-400"
            />
            <div className="flex items-center justify-between gap-2">
              <select
                value={boardVisibility}
                onChange={(e) => setBoardVisibility(e.target.value as 'private' | 'public')}
                className="h-8 px-2 rounded-xl bg-black/40 border border-white/[0.12] text-[11px] text-white"
              >
                <option value="private">Private</option>
                <option value="public">Public (community)</option>
              </select>
              <button
                type="submit"
                disabled={creatingBoard}
                className="h-8 px-3 rounded-xl bg-white text-black text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
              >
                {creatingBoard ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        )}

        {tab === 'recent' ? (
          recentSounds.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              No recently played soundboard clips yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {recentSounds.map((sound) => {
                const playing = activeSoundId === sound.id;
                return (
                  <button
                    key={sound.id}
                    type="button"
                    onClick={() => handleTriggerSound(sound)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer min-h-[56px] ${
                      playing
                        ? 'bg-sky-500/20 border-sky-400/50 text-white'
                        : 'bg-white/[0.05] hover:bg-white/[0.11] border-white/[0.08] text-slate-100'
                    }`}
                  >
                    <p className="text-xs font-semibold truncate">{sound.name}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {sound.category} · {Math.max(1, Math.round(sound.durationMs / 1000))}s
                    </p>
                  </button>
                );
              })}
            </div>
          )
        ) : loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading soundboards...
          </div>
        ) : available === false ? (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-100 space-y-1">
            <p className="font-semibold">Soundboard database not applied yet</p>
            <p className="text-[11px] text-amber-200/80 leading-relaxed">
              Apply the Watch Party 2.0 Supabase migration to enable personal soundboards, audio uploads, and community discovery.
            </p>
          </div>
        ) : tab === 'mine' && !isAuthenticated ? (
          <div className="py-8 text-center space-y-1">
            <Music2 className="w-6 h-6 text-slate-500 mx-auto" />
            <p className="text-xs font-medium text-slate-200">Sign in to build soundboards</p>
            <p className="text-[11px] text-slate-400">
              Upload MP3, WAV, OGG, WebM, or M4A clips (≤2 MB, ≤15s).
            </p>
          </div>
        ) : displayedBoards.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">
            {tab === 'mine'
              ? 'You haven’t created any soundboards yet.'
              : tab === 'favorites'
              ? 'No favourited soundboards yet.'
              : 'No published community soundboards match your search yet.'}
          </p>
        ) : (
          displayedBoards.map((board) => (
            <div
              key={board.id}
              className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.09] space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{board.name}</p>
                  <p className="text-[10px] text-slate-400 truncate">
                    {board.ownerName || 'Creator'} · {board.sounds.length} clips · {board.favoritesCount} favs
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {tab === 'mine' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleTogglePublish(board)}
                        className="px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.15] text-[10px] font-medium text-slate-200 cursor-pointer"
                      >
                        {board.visibility === 'public' ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setUploadBoardId(uploadBoardId === board.id ? null : board.id)}
                        title="Upload audio clip"
                        className="w-7 h-7 rounded-lg bg-white/[0.08] hover:bg-white/[0.18] flex items-center justify-center cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(board)}
                        title="Favourite soundboard"
                        className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                          board.isFavorited
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'
                        }`}
                      >
                        <Heart className="w-3.5 h-3.5" fill={board.isFavorited ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportingBoardId(reportingBoardId === board.id ? null : board.id)}
                        title="Report soundboard"
                        className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {tab === 'mine' && uploadBoardId === board.id && (
                <form
                  onSubmit={handleUploadSound}
                  className="p-2.5 rounded-xl bg-black/35 border border-white/[0.08] space-y-2"
                >
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/ogg,audio/webm,audio/mp4"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setSoundFile(f);
                      if (f && !soundName) setSoundName(f.name.replace(/\.[^/.]+$/, '').slice(0, 32));
                    }}
                    className="w-full text-[10px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-white/15 file:text-white file:text-[10px]"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      required
                      value={soundName}
                      onChange={(e) => setSoundName(e.target.value)}
                      placeholder="Clip label"
                      maxLength={48}
                      className="h-7 px-2 rounded-lg bg-white/[0.06] border border-white/[0.1] text-[11px] text-white"
                    />
                    <select
                      value={soundCategory}
                      onChange={(e) => setSoundCategory(e.target.value)}
                      className="h-7 px-2 rounded-lg bg-black/40 border border-white/[0.1] text-[11px] text-white"
                    >
                      {SOUND_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400">MP3/WAV/OGG/WebM/M4A · ≤2MB · ≤15s</span>
                    <button
                      type="submit"
                      disabled={uploading || !soundFile}
                      className="h-7 px-2.5 rounded-lg bg-white text-black text-[10px] font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      {uploading ? 'Uploading...' : 'Upload'}
                    </button>
                  </div>
                </form>
              )}

              {board.sounds.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5">
                  {board.sounds.map((sound) => {
                    const playing = activeSoundId === sound.id;
                    return (
                      <div key={sound.id} className="relative group">
                        <button
                          type="button"
                          onClick={() => handleTriggerSound(sound)}
                          disabled={!canPlayInRoom}
                          className={`w-full p-2.5 rounded-xl border text-left transition-all min-h-[52px] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            playing
                              ? 'bg-sky-500/20 border-sky-400/55 text-white'
                              : 'bg-white/[0.05] hover:bg-white/[0.12] border-white/[0.08] text-slate-100'
                          }`}
                        >
                          <p className="text-[11px] font-semibold truncate">{sound.name}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {sound.category} · {Math.max(1, Math.round(sound.durationMs / 1000))}s
                          </p>
                        </button>
                        {tab === 'mine' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSound(board.id, sound)}
                            title="Delete clip"
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white hidden group-hover:flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {reportingBoardId === board.id && (
                <div className="pt-2 border-t border-white/[0.08] flex items-center gap-1.5">
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="flex-1 h-7 px-2 rounded-lg bg-black/40 border border-white/[0.1] text-[10px] text-white"
                  >
                    <option>Inappropriate or loud audio</option>
                    <option>Copyright / unauthorized clip</option>
                    <option>Spam or harassment</option>
                  </select>
                  <button
                    type="button"
                    disabled={submittingReport}
                    onClick={() => handleSubmitReport(board.id)}
                    className="h-7 px-2.5 rounded-lg bg-rose-500 text-white text-[10px] font-semibold cursor-pointer"
                  >
                    {submittingReport ? '...' : 'Send'}
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
