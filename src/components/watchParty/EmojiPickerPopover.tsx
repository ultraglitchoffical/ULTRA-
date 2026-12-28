import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Smile,
  Clock,
  Sparkles,
  Plus,
  Heart,
  Download,
  Flag,
  Trash2,
  X,
  Upload,
  Check,
  AlertCircle,
  Loader2,
  Package
} from 'lucide-react';
import { CustomEmojiItem, EmojiPackRecord } from '../../types/watchParty';
import {
  customEmojiService,
  EmojiSortOption,
  normalizeShortcode,
  RecentEmojiEntry
} from '../../services/customEmojiService';

const STANDARD_EMOJIS: { group: string; items: string[] }[] = [
  {
    group: 'Cinema Reactions',
    items: ['🔥', '😂', '😱', '😍', '👏', '🤯', '😭', '❤️', '💯', '🍿', '🎬', '✨', '😎', '🫡', '🥹', '😤']
  },
  {
    group: 'Expressions',
    items: ['😀', '😄', '😁', '🤣', '😊', '😇', '🙂', '😉', '😌', '😘', '😋', '😜', '🤔', '🤨', '😐', '🙄', '😏', '😒', '😔', '😴', '🤤', '🥳', '🤩', '🥺', '😬', '😮', '😲', '😳', '🫠', '💀', '👻', '🤡']
  },
  {
    group: 'Gestures & Vibes',
    items: ['👍', '👎', '🙌', '🙏', '🤝', '🫶', '💪', '👀', '🧠', '🎉', '🎊', '⭐', '🌟', '⚡', '💥', '🌙', '🌈', '🎶', '☕', '🍕', '🥤', '🚀', '🏆', '💎']
  }
];

type TabId = 'recent' | 'standard' | 'mine' | 'installed' | 'discover';

interface EmojiPickerPopoverProps {
  onSelectUnicode: (emoji: string) => void;
  onSelectCustom: (emoji: CustomEmojiItem) => void;
  onClose: () => void;
  isAuthenticated: boolean;
  currentUserName?: string;
  currentProfileId?: string;
  reducedMotion?: boolean;
}

export const EmojiPickerPopover: React.FC<EmojiPickerPopoverProps> = ({
  onSelectUnicode,
  onSelectCustom,
  onClose,
  isAuthenticated,
  currentUserName,
  currentProfileId,
  reducedMotion = false
}) => {
  const [tab, setTab] = useState<TabId>('standard');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<EmojiSortOption>('popular');

  const [recentEntries, setRecentEntries] = useState<RecentEmojiEntry[]>(() =>
    customEmojiService.getRecentEmojis()
  );
  const [favUnicode, setFavUnicode] = useState<string[]>(() =>
    customEmojiService.getFavoriteUnicodeEmojis()
  );

  const [libraryAvailable, setLibraryAvailable] = useState<boolean | null>(null);
  const [myPacks, setMyPacks] = useState<EmojiPackRecord[]>([]);
  const [installedPacks, setInstalledPacks] = useState<EmojiPackRecord[]>([]);
  const [discoverPacks, setDiscoverPacks] = useState<EmojiPackRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'info' | 'success'; text: string } | null>(null);

  // Create Pack form
  const [showCreatePack, setShowCreatePack] = useState(false);
  const [packName, setPackName] = useState('');
  const [packDesc, setPackDesc] = useState('');
  const [packVisibility, setPackVisibility] = useState<'private' | 'public'>('private');
  const [creatingPack, setCreatingPack] = useState(false);

  // Upload Emoji form
  const [uploadPackId, setUploadPackId] = useState<string | null>(null);
  const [uploadName, setUploadName] = useState('');
  const [uploadShortcode, setUploadShortcode] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Report pack inline state
  const [reportingPackId, setReportingPackId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Inappropriate content');
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadLibrary = async () => {
    setLoading(true);
    const res = await customEmojiService.listLibrary();
    setLibraryAvailable(res.available);
    setMyPacks(res.myPacks);
    setInstalledPacks(res.installedPacks);
    if (!res.available && res.error) {
      setFeedback({ type: 'info', text: res.error });
    }
    setLoading(false);
  };

  const loadDiscover = async () => {
    setLoading(true);
    const res = await customEmojiService.listPublicPacks({ search, sort });
    setLibraryAvailable(res.available);
    setDiscoverPacks(res.packs);
    if (!res.available && res.error) {
      setFeedback({ type: 'info', text: res.error });
    }
    setLoading(false);
  };

  useEffect(() => {
    if (tab === 'mine' || tab === 'installed') {
      void loadLibrary();
    } else if (tab === 'discover') {
      const t = setTimeout(() => void loadDiscover(), 180);
      return () => clearTimeout(t);
    }
  }, [tab, sort, search]);

  const handlePickUnicode = (emoji: string) => {
    const entry: RecentEmojiEntry = { kind: 'unicode', value: emoji };
    customEmojiService.recordRecentEmoji(entry);
    setRecentEntries(customEmojiService.getRecentEmojis());
    onSelectUnicode(emoji);
  };

  const handlePickCustom = (emoji: CustomEmojiItem) => {
    const entry: RecentEmojiEntry = {
      kind: 'custom',
      value: emoji.shortcode,
      id: emoji.id,
      name: emoji.name,
      url: emoji.assetUrl,
      isAnimated: emoji.isAnimated
    };
    customEmojiService.recordRecentEmoji(entry);
    setRecentEntries(customEmojiService.getRecentEmojis());
    onSelectCustom(emoji);
  };

  const handleCreatePack = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setCreatingPack(true);
    try {
      const created = await customEmojiService.createPack({
        name: packName,
        description: packDesc,
        visibility: packVisibility,
        status: packVisibility === 'public' ? 'published' : 'draft',
        ownerName: currentUserName,
        profileId: currentProfileId
      });
      setMyPacks((prev) => [created, ...prev]);
      setPackName('');
      setPackDesc('');
      setShowCreatePack(false);
      setUploadPackId(created.id);
      setFeedback({ type: 'success', text: `Created pack "${created.name}".` });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not create pack.' });
    } finally {
      setCreatingPack(false);
    }
  };

  const handleUploadEmoji = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadPackId || !uploadFile) {
      setFeedback({ type: 'error', text: 'Select a PNG, WebP, or GIF image first.' });
      return;
    }
    setFeedback(null);
    setUploading(true);
    try {
      const created = await customEmojiService.uploadEmoji({
        packId: uploadPackId,
        file: uploadFile,
        name: uploadName || uploadShortcode,
        shortcode: uploadShortcode || uploadName
      });
      setMyPacks((prev) =>
        prev.map((p) => (p.id === uploadPackId ? { ...p, emojis: [...p.emojis, created] } : p))
      );
      setUploadFile(null);
      setUploadName('');
      setUploadShortcode('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedback({ type: 'success', text: `Added :${created.shortcode}:` });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Emoji upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  const handleToggleInstall = async (pack: EmojiPackRecord) => {
    setFeedback(null);
    try {
      const installed = await customEmojiService.toggleInstallPack(pack.id, Boolean(pack.isInstalled));
      setDiscoverPacks((prev) =>
        prev.map((p) =>
          p.id === pack.id
            ? {
                ...p,
                isInstalled: installed,
                installsCount: Math.max(0, p.installsCount + (installed ? 1 : -1))
              }
            : p
        )
      );
      if (tab === 'installed') void loadLibrary();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not update pack install status.' });
    }
  };

  const handleToggleFavoritePack = async (pack: EmojiPackRecord) => {
    setFeedback(null);
    try {
      const fav = await customEmojiService.toggleFavoritePack(pack.id, Boolean(pack.isFavorited));
      setDiscoverPacks((prev) =>
        prev.map((p) =>
          p.id === pack.id
            ? {
                ...p,
                isFavorited: fav,
                favoritesCount: Math.max(0, p.favoritesCount + (fav ? 1 : -1))
              }
            : p
        )
      );
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not update favourite.' });
    }
  };

  const handleTogglePublish = async (pack: EmojiPackRecord) => {
    setFeedback(null);
    const makePublic = pack.visibility !== 'public' || pack.status !== 'published';
    try {
      await customEmojiService.updatePack(pack.id, {
        visibility: makePublic ? 'public' : 'private',
        status: makePublic ? 'published' : 'draft'
      });
      setMyPacks((prev) =>
        prev.map((p) =>
          p.id === pack.id
            ? {
                ...p,
                visibility: makePublic ? 'public' : 'private',
                status: makePublic ? 'published' : 'draft'
              }
            : p
        )
      );
      setFeedback({
        type: 'success',
        text: makePublic ? 'Pack published to community discovery.' : 'Pack set to private draft.'
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not update pack visibility.' });
    }
  };

  const handleDeleteEmoji = async (packId: string, emoji: CustomEmojiItem) => {
    try {
      await customEmojiService.deleteEmoji(emoji);
      setMyPacks((prev) =>
        prev.map((p) =>
          p.id === packId ? { ...p, emojis: p.emojis.filter((e) => e.id !== emoji.id) } : p
        )
      );
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to delete emoji.' });
    }
  };

  const handleSubmitReport = async (packId: string) => {
    setSubmittingReport(true);
    try {
      await customEmojiService.reportPack({ packId, reason: reportReason });
      setReportingPackId(null);
      setFeedback({ type: 'success', text: 'Report submitted for review.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not submit report.' });
    } finally {
      setSubmittingReport(false);
    }
  };

  const filteredStandardGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return STANDARD_EMOJIS;
    return STANDARD_EMOJIS.filter((g) => g.group.toLowerCase().includes(q));
  }, [search]);

  return (
    <div
      className="wp-glass-elevated rounded-3xl w-full max-w-[360px] max-h-[430px] flex flex-col overflow-hidden text-white"
      role="dialog"
      aria-label="Emoji Picker"
    >
      {/* Top Bar */}
      <div className="px-3 pt-3 pb-2 border-b border-white/[0.08] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold tracking-tight text-white">
            <Smile className="w-4 h-4 text-sky-300" />
            <span>Emojis</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close emoji picker"
            className="w-7 h-7 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === 'discover' ? 'Search community packs...' : 'Filter emojis...'}
            className="w-full h-8 pl-8 pr-3 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white placeholder-slate-400 focus:outline-none focus:border-white/30"
          />
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-5 gap-1">
          {[
            { id: 'recent', icon: Clock, label: 'Recent' },
            { id: 'standard', icon: Smile, label: 'Emoji' },
            { id: 'mine', icon: Package, label: 'Mine' },
            { id: 'installed', icon: Download, label: 'Saved' },
            { id: 'discover', icon: Sparkles, label: 'Explore' }
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id as TabId);
                  setFeedback(null);
                }}
                className={`h-8 rounded-xl flex items-center justify-center gap-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-black'
                    : 'bg-white/[0.04] hover:bg-white/[0.1] text-slate-300'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`mx-3 mt-2 px-2.5 py-1.5 rounded-xl text-[11px] flex items-start gap-1.5 border ${
            feedback.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
              : feedback.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
              : 'bg-sky-500/15 border-sky-500/30 text-sky-200'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span className="leading-snug flex-1">{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 scrollbar-thin">
        {tab === 'recent' && (
          <div className="space-y-3">
            {favUnicode.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Favourites
                </p>
                <div className="grid grid-cols-8 gap-1">
                  {favUnicode.map((emoji) => (
                    <button
                      key={`fav-${emoji}`}
                      type="button"
                      onClick={() => handlePickUnicode(emoji)}
                      className="h-9 rounded-xl hover:bg-white/[0.12] flex items-center justify-center text-lg transition-colors cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Recently Used
              </p>
              {recentEntries.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No recent emojis yet. Pick one from the standard or custom tabs.
                </p>
              ) : (
                <div className="grid grid-cols-8 gap-1">
                  {recentEntries.map((entry, idx) =>
                    entry.kind === 'custom' && entry.url ? (
                      <button
                        key={`rec-${entry.id || entry.value}-${idx}`}
                        type="button"
                        title={`:${entry.value}:`}
                        onClick={() =>
                          handlePickCustom({
                            id: entry.id || entry.value,
                            packId: '',
                            ownerId: '',
                            shortcode: entry.value,
                            name: entry.name || entry.value,
                            storagePath: '',
                            assetUrl: entry.url!,
                            mimeType: 'image/png',
                            width: 64,
                            height: 64,
                            fileSizeBytes: 0,
                            isAnimated: Boolean(entry.isAnimated),
                            sortOrder: 0,
                            createdAt: ''
                          })
                        }
                        className="h-9 rounded-xl hover:bg-white/[0.12] flex items-center justify-center p-1 cursor-pointer"
                      >
                        <img
                          src={entry.url}
                          alt={entry.value}
                          className={`w-6 h-6 object-contain ${reducedMotion ? 'opacity-90' : ''}`}
                        />
                      </button>
                    ) : (
                      <button
                        key={`rec-u-${entry.value}-${idx}`}
                        type="button"
                        onClick={() => handlePickUnicode(entry.value)}
                        className="h-9 rounded-xl hover:bg-white/[0.12] flex items-center justify-center text-lg cursor-pointer"
                      >
                        {entry.value}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'standard' && (
          <div className="space-y-3">
            {filteredStandardGroups.map((group) => (
              <div key={group.group}>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  {group.group}
                </p>
                <div className="grid grid-cols-8 gap-1">
                  {group.items.map((emoji) => (
                    <button
                      key={`${group.group}-${emoji}`}
                      type="button"
                      onClick={() => handlePickUnicode(emoji)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setFavUnicode(customEmojiService.toggleFavoriteUnicodeEmoji(emoji));
                      }}
                      title="Click to insert · Right-click to favourite"
                      className="h-9 rounded-xl hover:bg-white/[0.12] flex items-center justify-center text-lg transition-transform active:scale-95 cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'mine' && (
          <div className="space-y-3">
            {!isAuthenticated ? (
              <div className="py-6 text-center space-y-1">
                <Package className="w-6 h-6 text-slate-500 mx-auto" />
                <p className="text-xs font-medium text-slate-200">Sign in to manage custom emojis</p>
                <p className="text-[11px] text-slate-400">
                  Create personal packs, upload PNG/WebP/GIF emojis, and share them with rooms.
                </p>
              </div>
            ) : loading ? (
              <div className="py-8 flex items-center justify-center text-slate-400 gap-2 text-xs">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading your emoji packs...
              </div>
            ) : libraryAvailable === false ? (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-100 space-y-1">
                <p className="font-semibold">Custom emoji database not applied yet</p>
                <p className="text-amber-200/80">
                  Apply the Watch Party 2.0 Supabase migration to enable personal emoji packs and uploads.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    My Packs ({myPacks.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCreatePack((v) => !v)}
                    className="px-2.5 py-1 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    New Pack
                  </button>
                </div>

                {showCreatePack && (
                  <form
                    onSubmit={handleCreatePack}
                    className="p-3 rounded-2xl bg-white/[0.05] border border-white/[0.1] space-y-2"
                  >
                    <input
                      type="text"
                      required
                      value={packName}
                      onChange={(e) => setPackName(e.target.value)}
                      placeholder="Pack name (e.g. Friday Night Reactions)"
                      maxLength={60}
                      className="w-full h-8 px-2.5 rounded-xl bg-black/30 border border-white/[0.12] text-xs text-white placeholder-slate-400 focus:outline-none focus:border-white/35"
                    />
                    <input
                      type="text"
                      value={packDesc}
                      onChange={(e) => setPackDesc(e.target.value)}
                      placeholder="Short description (optional)"
                      maxLength={200}
                      className="w-full h-8 px-2.5 rounded-xl bg-black/30 border border-white/[0.12] text-xs text-white placeholder-slate-400 focus:outline-none focus:border-white/35"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={packVisibility}
                        onChange={(e) => setPackVisibility(e.target.value as 'private' | 'public')}
                        className="h-8 px-2 rounded-xl bg-black/40 border border-white/[0.12] text-[11px] text-white"
                      >
                        <option value="private">Private (only me)</option>
                        <option value="public">Public (community)</option>
                      </select>
                      <button
                        type="submit"
                        disabled={creatingPack}
                        className="h-8 px-3 rounded-xl bg-white text-black text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {creatingPack ? 'Creating...' : 'Create'}
                      </button>
                    </div>
                  </form>
                )}

                {myPacks.length === 0 && !showCreatePack && (
                  <p className="text-xs text-slate-400 text-center py-4">
                    You haven&apos;t created any emoji packs yet.
                  </p>
                )}

                {myPacks.map((pack) => (
                  <div
                    key={pack.id}
                    className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{pack.name}</p>
                        <p className="text-[10px] text-slate-400">
                          {pack.visibility === 'public' ? 'Public' : 'Private'} · {pack.emojis.length} emojis
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(pack)}
                          className="px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-[10px] font-medium text-slate-200 cursor-pointer"
                        >
                          {pack.visibility === 'public' ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setUploadPackId(uploadPackId === pack.id ? null : pack.id)}
                          title="Upload emoji"
                          className="w-6 h-6 rounded-lg bg-white/[0.08] hover:bg-white/[0.18] flex items-center justify-center text-white cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {uploadPackId === pack.id && (
                      <form
                        onSubmit={handleUploadEmoji}
                        className="p-2 rounded-xl bg-black/30 border border-white/[0.08] space-y-1.5"
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/webp,image/gif"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            setUploadFile(f);
                            if (f && !uploadName) {
                              const base = f.name.replace(/\.[^/.]+$/, '');
                              setUploadName(base.slice(0, 32));
                              setUploadShortcode(normalizeShortcode(base));
                            }
                          }}
                          className="w-full text-[10px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-white/15 file:text-white file:text-[10px]"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={uploadName}
                            onChange={(e) => setUploadName(e.target.value)}
                            placeholder="Display name"
                            className="h-7 px-2 rounded-lg bg-white/[0.06] border border-white/[0.1] text-[11px] text-white"
                          />
                          <input
                            type="text"
                            value={uploadShortcode}
                            onChange={(e) => setUploadShortcode(normalizeShortcode(e.target.value))}
                            placeholder="shortcode"
                            className="h-7 px-2 rounded-lg bg-white/[0.06] border border-white/[0.1] text-[11px] text-white"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-slate-400">PNG/WebP/GIF · ≤256px</span>
                          <button
                            type="submit"
                            disabled={uploading || !uploadFile}
                            className="h-7 px-2.5 rounded-lg bg-white text-black text-[10px] font-semibold disabled:opacity-40 cursor-pointer"
                          >
                            {uploading ? 'Uploading...' : 'Add'}
                          </button>
                        </div>
                      </form>
                    )}

                    {pack.emojis.length > 0 && (
                      <div className="grid grid-cols-6 gap-1">
                        {pack.emojis.map((emoji) => (
                          <div key={emoji.id} className="group relative">
                            <button
                              type="button"
                              title={`:${emoji.shortcode}:`}
                              onClick={() => handlePickCustom(emoji)}
                              className="w-full h-10 rounded-xl bg-white/[0.04] hover:bg-white/[0.14] flex items-center justify-center p-1.5 cursor-pointer"
                            >
                              <img
                                src={emoji.assetUrl}
                                alt={emoji.name}
                                className="w-7 h-7 object-contain"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEmoji(pack.id, emoji)}
                              title="Remove emoji"
                              className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white hidden group-hover:flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {tab === 'installed' && (
          <div className="space-y-3">
            {loading ? (
              <div className="py-8 flex items-center justify-center text-slate-400 gap-2 text-xs">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading installed packs...
              </div>
            ) : installedPacks.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                No installed community packs yet. Browse the Explore tab to add packs.
              </p>
            ) : (
              installedPacks.map((pack) => (
                <div
                  key={pack.id}
                  className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-white">{pack.name}</p>
                      <p className="text-[10px] text-slate-400">
                        {pack.ownerName || 'Community'} · {pack.emojis.length} emojis
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {pack.emojis.map((emoji) => (
                      <button
                        key={emoji.id}
                        type="button"
                        title={`:${emoji.shortcode}:`}
                        onClick={() => handlePickCustom(emoji)}
                        className="h-10 rounded-xl bg-white/[0.04] hover:bg-white/[0.14] flex items-center justify-center p-1.5 cursor-pointer"
                      >
                        <img
                          src={emoji.assetUrl}
                          alt={emoji.name}
                          className="w-7 h-7 object-contain"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'discover' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Community Packs
              </span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as EmojiSortOption)}
                className="h-7 px-2 rounded-lg bg-white/[0.06] border border-white/[0.1] text-[10px] text-slate-200"
              >
                <option value="popular">Popular</option>
                <option value="recent">Recent</option>
                <option value="trending">Trending</option>
                <option value="favorites">Most Favourited</option>
                <option value="recommended">Recommended</option>
              </select>
            </div>

            {loading ? (
              <div className="py-8 flex items-center justify-center text-slate-400 gap-2 text-xs">
                <Loader2 className="w-4 h-4 animate-spin" />
                Searching community packs...
              </div>
            ) : libraryAvailable === false ? (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-100">
                Community emoji discovery requires the Watch Party 2.0 Supabase migration to be applied.
              </div>
            ) : discoverPacks.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                No published community emoji packs match your search yet.
              </p>
            ) : (
              discoverPacks.map((pack) => (
                <div
                  key={pack.id}
                  className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{pack.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {pack.ownerName || 'Creator'} · {pack.installsCount} installs · {pack.favoritesCount} favs
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleFavoritePack(pack)}
                        title="Favourite pack"
                        className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                          pack.isFavorited
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'
                        }`}
                      >
                        <Heart className="w-3 h-3" fill={pack.isFavorited ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleInstall(pack)}
                        className={`h-7 px-2 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          pack.isInstalled
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-white text-black hover:bg-slate-200'
                        }`}
                      >
                        {pack.isInstalled ? <Check className="w-3 h-3" /> : <Download className="w-3 h-3" />}
                        {pack.isInstalled ? 'Saved' : 'Add'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportingPackId(reportingPackId === pack.id ? null : pack.id)}
                        title="Report pack"
                        className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                      >
                        <Flag className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {pack.emojis.length > 0 && (
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      {pack.emojis.slice(0, 8).map((emoji) => (
                        <button
                          key={emoji.id}
                          type="button"
                          onClick={() => handlePickCustom(emoji)}
                          title={`:${emoji.shortcode}:`}
                          className="w-8 h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.14] flex items-center justify-center p-1 shrink-0 cursor-pointer"
                        >
                          <img src={emoji.assetUrl} alt={emoji.name} className="w-6 h-6 object-contain" />
                        </button>
                      ))}
                    </div>
                  )}

                  {reportingPackId === pack.id && (
                    <div className="pt-1 border-t border-white/[0.08] flex items-center gap-1.5">
                      <select
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                        className="flex-1 h-7 px-2 rounded-lg bg-black/40 border border-white/[0.1] text-[10px] text-white"
                      >
                        <option>Inappropriate content</option>
                        <option>Copyright / unauthorized asset</option>
                        <option>Spam or misleading</option>
                        <option>Harassment</option>
                      </select>
                      <button
                        type="button"
                        disabled={submittingReport}
                        onClick={() => handleSubmitReport(pack.id)}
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
        )}
      </div>
    </div>
  );
};
