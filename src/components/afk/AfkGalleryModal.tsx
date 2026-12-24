// ULTRA+ AFK Mode — Screensaver Gallery, Community Submissions, Moderation & Personal Uploads Modal

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Play,
  Heart,
  Shuffle,
  Search,
  Upload,
  Trash2,
  Star,
  Flag,
  ShieldCheck,
  Check,
  Clock,
  Sparkles,
  Film,
  Users,
  Image as ImageIcon,
  AlertCircle,
  Loader2,
  Plus
} from 'lucide-react';
import { useAfk } from '../../context/AfkContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  AFK_ORIGINAL_STYLE_LABELS,
  CLOCK_SCREENSAVER_PRESETS,
  MOVIE_TV_CAROUSEL_DEFINITION,
  ULTRA_ORIGINAL_SCREENSAVERS,
  afkCommunityApi
} from '../../services/afk/afkCatalog';
import { getPersonalScreensaverBlobUrl } from '../../services/afk/afkStorageService';
import {
  MAX_PERSONAL_IMAGE_BYTES,
  MAX_PERSONAL_STORAGE_BYTES,
  validateCommunityMediaUrl
} from '../../utils/afkValidation';
import type {
  AfkOriginalStyle,
  AfkScreensaverDefinition,
  CommunityScreensaver,
  CommunityScreensaverReport,
  PersonalScreensaverItem
} from '../../types/afk';

type GalleryTab = 'carousel' | 'originals' | 'community' | 'clocks' | 'personal';
type CommunitySort = 'popular' | 'recent' | 'rating' | 'featured';

const STYLE_KEYS = Object.keys(AFK_ORIGINAL_STYLE_LABELS) as AfkOriginalStyle[];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

const PersonalImageCard: React.FC<{
  item: PersonalScreensaverItem;
  isActive: boolean;
  isFav: boolean;
  inShuffle: boolean;
  onSelect: () => void;
  onPreview: () => void;
  onToggleFav: () => void;
  onToggleShuffle: () => void;
  onDelete: () => void;
}> = ({
  item,
  isActive,
  isFav,
  inShuffle,
  onSelect,
  onPreview,
  onToggleFav,
  onToggleShuffle,
  onDelete
}) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let allocated: string | null = null;
    getPersonalScreensaverBlobUrl(item.id).then((url) => {
      if (!active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      allocated = url;
      setThumbUrl(url);
    });
    return () => {
      active = false;
      if (allocated) URL.revokeObjectURL(allocated);
    };
  }, [item.id]);

  return (
    <div
      className={`rounded-2xl overflow-hidden border transition-all bg-white/[0.02] flex flex-col ${
        isActive ? 'border-white/70 ring-1 ring-white/40' : 'border-white/[0.08] hover:border-white/25'
      }`}
    >
      <div className="relative aspect-video bg-[#0c0d11] overflow-hidden">
        {thumbUrl ? (
          <img src={thumbUrl} alt={item.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-white/30">
            <ImageIcon className="w-6 h-6" />
          </div>
        )}
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleFav}
            aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
            className={`p-1.5 rounded-lg backdrop-blur-md border cursor-pointer transition-colors ${
              isFav
                ? 'bg-rose-500/80 border-rose-400/50 text-white'
                : 'bg-black/55 border-white/15 text-white/75 hover:text-white'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label={inShuffle ? 'Remove from shuffle' : 'Include in shuffle'}
            className={`p-1.5 rounded-lg backdrop-blur-md border cursor-pointer transition-colors ${
              inShuffle
                ? 'bg-white text-black border-white'
                : 'bg-black/55 border-white/15 text-white/75 hover:text-white'
            }`}
            title={inShuffle ? 'In shuffle queue' : 'Add to shuffle'}
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
        <div>
          <p className="text-sm font-bold text-white truncate">{item.title}</p>
          <p className="text-[11px] text-white/50 mt-0.5 tabular-nums">
            {item.width}×{item.height} · {formatBytes(item.sizeBytes)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSelect}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              isActive
                ? 'bg-white text-black'
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            {isActive ? 'Selected' : 'Use'}
          </button>
          <button
            type="button"
            onClick={onPreview}
            aria-label={`Preview ${item.title}`}
            className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/15 text-white/85 cursor-pointer transition-colors"
            title="Preview"
          >
            <Play className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${item.title}`}
            className="p-2 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 text-white/60 hover:text-rose-300 cursor-pointer transition-colors"
            title="Remove"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const AfkGalleryModal: React.FC = () => {
  const {
    settings,
    isGalleryOpen,
    closeGallery,
    updateSettings,
    toggleFavorite,
    toggleShuffleInclude,
    openPreview,
    personalItems,
    addPersonalImage,
    removePersonalImage
  } = useAfk();
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'admin';

  const [tab, setTab] = useState<GalleryTab>('carousel');
  const [originalFilter, setOriginalFilter] = useState<AfkOriginalStyle | 'all'>('all');

  // Community state
  const [communityItems, setCommunityItems] = useState<CommunityScreensaver[]>([]);
  const [mySubmissions, setMySubmissions] = useState<CommunityScreensaver[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const [communitySearch, setCommunitySearch] = useState('');
  const [communityCategory, setCommunityCategory] = useState<AfkOriginalStyle | 'all'>('all');
  const [communitySort, setCommunitySort] = useState<CommunitySort>('popular');
  const [showSubmitForm, setShowSubmitForm] = useState(false);
  const [communitySubView, setCommunitySubView] = useState<'browse' | 'mine' | 'moderation'>('browse');

  // Submit form state
  const [subTitle, setSubTitle] = useState('');
  const [subDesc, setSubDesc] = useState('');
  const [subCategory, setSubCategory] = useState<AfkOriginalStyle>('cinematic');
  const [subTags, setSubTags] = useState('');
  const [subMediaType, setSubMediaType] = useState<'image' | 'video'>('image');
  const [subMediaUrl, setSubMediaUrl] = useState('');
  const [subThumbUrl, setSubThumbUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Report modal state
  const [reportingItem, setReportingItem] = useState<CommunityScreensaver | null>(null);
  const [reportReason, setReportReason] = useState('Inappropriate content');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  // Moderation queue state
  const [modQueue, setModQueue] = useState<{
    pending: CommunityScreensaver[];
    flagged: CommunityScreensaver[];
    approved: CommunityScreensaver[];
    openReports: CommunityScreensaverReport[];
  } | null>(null);
  const [modLoading, setModLoading] = useState(false);

  // Personal upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const loadCommunity = useCallback(async () => {
    setCommunityLoading(true);
    setCommunityError(null);
    try {
      const res = await afkCommunityApi.listApproved({
        category: communityCategory,
        search: communitySearch.trim() || undefined,
        sort: communitySort
      });
      setCommunityItems(res.items || []);
    } catch (err) {
      setCommunityError(err instanceof Error ? err.message : 'Could not load community screensavers.');
    } finally {
      setCommunityLoading(false);
    }
  }, [communityCategory, communitySearch, communitySort]);

  const loadMine = useCallback(async () => {
    if (!user) {
      setMySubmissions([]);
      return;
    }
    try {
      const res = await afkCommunityApi.listMine();
      setMySubmissions(res.items || []);
    } catch {
      setMySubmissions([]);
    }
  }, [user]);

  const loadModeration = useCallback(async () => {
    if (!isAdmin) return;
    setModLoading(true);
    try {
      const data = await afkCommunityApi.getModerationQueue();
      setModQueue(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load moderation queue', 'error');
    } finally {
      setModLoading(false);
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    if (!isGalleryOpen) return;
    if (tab === 'community') {
      if (communitySubView === 'browse') void loadCommunity();
      if (communitySubView === 'mine') void loadMine();
      if (communitySubView === 'moderation') void loadModeration();
    }
  }, [isGalleryOpen, tab, communitySubView, loadCommunity, loadMine, loadModeration]);

  useEffect(() => {
    if (!isGalleryOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (reportingItem) {
          setReportingItem(null);
        } else {
          closeGallery();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isGalleryOpen, reportingItem, closeGallery]);

  const filteredOriginals = useMemo(() => {
    if (originalFilter === 'all') return ULTRA_ORIGINAL_SCREENSAVERS;
    return ULTRA_ORIGINAL_SCREENSAVERS.filter((o) => o.styleTag === originalFilter);
  }, [originalFilter]);

  const allBuiltInMap = useMemo(() => {
    const map = new Map<string, AfkScreensaverDefinition>();
    map.set(MOVIE_TV_CAROUSEL_DEFINITION.id, MOVIE_TV_CAROUSEL_DEFINITION);
    ULTRA_ORIGINAL_SCREENSAVERS.forEach((s) => map.set(s.id, s));
    CLOCK_SCREENSAVER_PRESETS.forEach((s) => map.set(s.id, s));
    return map;
  }, []);

  const favoriteDefinitions = useMemo(
    () =>
      settings.favoriteIds
        .map((id) => allBuiltInMap.get(id))
        .filter((s): s is AfkScreensaverDefinition => Boolean(s)),
    [settings.favoriteIds, allBuiltInMap]
  );

  const favoritePersonalItems = useMemo(
    () => personalItems.filter((p) => settings.favoriteIds.includes(p.id)),
    [personalItems, settings.favoriteIds]
  );

  const totalPersonalBytes = useMemo(
    () => personalItems.reduce((sum, i) => sum + (i.sizeBytes || 0), 0),
    [personalItems]
  );

  if (!isGalleryOpen) return null;

  const handleSelect = (id: string, name: string, isCommunity = false) => {
    updateSettings({ activeScreensaverId: id });
    if (isCommunity) void afkCommunityApi.recordUse(id);
    showToast(`Active screensaver set to ${name}`, 'success');
  };

  const handlePreview = (id: string) => {
    closeGallery();
    openPreview(id, false);
  };

  const handleSubmitCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setSubmitError('Please sign in to submit a community screensaver.');
      return;
    }
    setSubmitError(null);

    const urlCheck = validateCommunityMediaUrl(subMediaUrl, subMediaType);
    if (!urlCheck.valid) {
      setSubmitError(urlCheck.error || 'Please enter a valid HTTPS media URL.');
      return;
    }
    if (subThumbUrl.trim()) {
      const thumbCheck = validateCommunityMediaUrl(subThumbUrl, 'image');
      if (!thumbCheck.valid) {
        setSubmitError(thumbCheck.error || 'Invalid thumbnail URL.');
        return;
      }
    }

    setSubmitting(true);
    try {
      await afkCommunityApi.submit({
        title: subTitle.trim(),
        description: subDesc.trim(),
        category: subCategory,
        tags: subTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        mediaType: subMediaType,
        mediaUrl: subMediaUrl.trim(),
        thumbnailUrl: subThumbUrl.trim() || undefined
      });
      setSubTitle('');
      setSubDesc('');
      setSubTags('');
      setSubMediaUrl('');
      setSubThumbUrl('');
      setShowSubmitForm(false);
      showToast('Submitted! Your screensaver is pending moderator review.', 'success');
      setCommunitySubView('mine');
      await loadMine();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRate = async (item: CommunityScreensaver, rating: number) => {
    if (!user) {
      showToast('Sign in to rate community screensavers', 'info');
      return;
    }
    try {
      const res = await afkCommunityApi.rate(item.id, rating);
      setCommunityItems((prev) => prev.map((c) => (c.id === item.id ? res.item : c)));
      showToast(`Rated ${item.title} ${rating}/5`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save rating', 'error');
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingItem) return;
    if (!user) {
      showToast('Sign in to report inappropriate content', 'info');
      return;
    }
    setReportSubmitting(true);
    try {
      await afkCommunityApi.report(reportingItem.id, reportReason, reportDetails);
      showToast('Report submitted for moderation review.', 'success');
      setReportingItem(null);
      setReportDetails('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit report', 'error');
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleModerate = async (
    id: string,
    patch: { status?: 'approved' | 'rejected' | 'removed' | 'pending'; isFeatured?: boolean }
  ) => {
    try {
      await afkCommunityApi.moderate(id, patch);
      showToast('Moderation action saved.', 'success');
      await loadModeration();
      await loadCommunity();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Moderation failed', 'error');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const added = await addPersonalImage(file, uploadTitle.trim());
      setUploadTitle('');
      showToast(`Added "${added.title}" to My Screensavers`, 'success');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not add image.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const renderDefinitionCard = (def: AfkScreensaverDefinition) => {
    const isActive = settings.activeScreensaverId === def.id;
    const isFav = settings.favoriteIds.includes(def.id);
    const inShuffle = settings.shuffleIds.includes(def.id);

    return (
      <div
        key={def.id}
        className={`rounded-2xl overflow-hidden border transition-all bg-white/[0.02] flex flex-col ${
          isActive ? 'border-white/75 ring-1 ring-white/40' : 'border-white/[0.08] hover:border-white/25'
        }`}
      >
        <div
          className="relative aspect-video overflow-hidden flex items-center justify-center p-4"
          style={{ background: def.previewGradient || '#0c0d11' }}
        >
          {def.category === 'clocks' && (
            <div className="text-white/90 font-semibold tracking-tight text-2xl sm:text-3xl tabular-nums drop-shadow">
              {def.clockStyle === 'classic-clock'
                ? '◐ 10:10'
                : def.clockStyle === 'flip-clock'
                ? '10 | 42'
                : def.clockStyle === 'cinematic-clock'
                ? '10 42'
                : '10:42'}
            </div>
          )}
          {def.category === 'carousel' && (
            <div className="text-center space-y-1">
              <Film className="w-7 h-7 text-white/85 mx-auto" />
              <p className="text-[11px] uppercase tracking-[0.22em] text-white/65">Live TMDB Showcase</p>
            </div>
          )}
          {def.isDefault && (
            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-white text-black text-[10px] font-bold uppercase tracking-wider">
              Default
            </span>
          )}
          {def.category === 'originals' && def.styleTag && def.styleTag in AFK_ORIGINAL_STYLE_LABELS && (
            <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/55 border border-white/10 text-[10px] font-medium text-white/80">
              {AFK_ORIGINAL_STYLE_LABELS[def.styleTag as AfkOriginalStyle]}
            </span>
          )}

          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => toggleFavorite(def.id)}
              aria-label={isFav ? `Remove ${def.name} from favorites` : `Favorite ${def.name}`}
              className={`p-1.5 rounded-lg backdrop-blur-md border cursor-pointer transition-colors ${
                isFav
                  ? 'bg-rose-500/80 border-rose-400/50 text-white'
                  : 'bg-black/50 border-white/15 text-white/75 hover:text-white'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => toggleShuffleInclude(def.id)}
              aria-label={inShuffle ? `Remove ${def.name} from shuffle` : `Include ${def.name} in shuffle`}
              className={`p-1.5 rounded-lg backdrop-blur-md border cursor-pointer transition-colors ${
                inShuffle
                  ? 'bg-white text-black border-white'
                  : 'bg-black/50 border-white/15 text-white/75 hover:text-white'
              }`}
              title={inShuffle ? 'Included in shuffle' : 'Add to shuffle'}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-white">{def.name}</h4>
            <p className="text-xs text-white/55 mt-1 leading-relaxed line-clamp-2">{def.description}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelect(def.id, def.name)}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                isActive ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              {isActive && <Check className="w-3.5 h-3.5" />}
              <span>{isActive ? 'Selected' : 'Select'}</span>
            </button>
            <button
              type="button"
              onClick={() => handlePreview(def.id)}
              className="py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/15 text-white/90 text-xs font-semibold cursor-pointer transition-colors inline-flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  const tabs: Array<{ id: GalleryTab; label: string; icon: React.ElementType }> = [
    { id: 'carousel', label: 'Movie & TV Carousel', icon: Film },
    { id: 'originals', label: 'ULTRA+ Originals', icon: Sparkles },
    { id: 'community', label: 'Community', icon: Users },
    { id: 'clocks', label: 'Clock & Time', icon: Clock },
    { id: 'personal', label: 'My Screensavers', icon: ImageIcon }
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AFK Screensaver Gallery"
      data-tv-modal="true"
      data-afk-overlay="true"
      className="fixed inset-0 z-[10020] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
      onClick={closeGallery}
    >
      <div
        className="w-full max-w-6xl max-h-[90vh] bg-[#0b0c10] border border-white/12 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-7 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
              Screensaver Gallery
            </h2>
            <p className="text-xs text-white/55 mt-0.5">
              Choose an ambient experience, favorite designs, build a shuffle queue, or upload your own backdrop.
            </p>
          </div>
          <button
            type="button"
            onClick={closeGallery}
            aria-label="Close gallery"
            className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/15 text-white/80 hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="px-5 sm:px-7 py-3 border-b border-white/[0.06] flex items-center gap-2 overflow-x-auto no-scrollbar">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-2 cursor-pointer transition-colors border ${
                  active
                    ? 'bg-white text-black border-white'
                    : 'bg-white/[0.03] text-white/70 border-white/[0.08] hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">
          {tab === 'carousel' && (
            <div className="space-y-5">
              <div className="max-w-xl">{renderDefinitionCard(MOVIE_TV_CAROUSEL_DEFINITION)}</div>
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.07] text-xs text-white/65 leading-relaxed space-y-1.5">
                <p className="font-semibold text-white">How Movie & TV Carousel works</p>
                <p>
                  Builds a non-repeating showcase from TMDB trending releases, popular films & series, classics,
                  and your Personalization profile. Respects your active profile age policy and never auto-plays
                  trailers or movies. Adjust diversity, slide timing, and metadata visibility in AFK settings.
                </p>
              </div>
            </div>
          )}

          {tab === 'originals' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => setOriginalFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer border whitespace-nowrap ${
                    originalFilter === 'all'
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.03] text-white/70 border-white/[0.08] hover:bg-white/[0.08]'
                  }`}
                >
                  All (10)
                </button>
                {STYLE_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setOriginalFilter(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer border whitespace-nowrap ${
                      originalFilter === key
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.03] text-white/70 border-white/[0.08] hover:bg-white/[0.08]'
                    }`}
                  >
                    {AFK_ORIGINAL_STYLE_LABELS[key]}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredOriginals.map(renderDefinitionCard)}
              </div>
            </div>
          )}

          {tab === 'clocks' && (
            <div className="space-y-4">
              <p className="text-xs text-white/60">
                Choose a standalone full-screen clock screensaver, or customize the optional Clock Overlay inside
                Settings to display any of these styles over your carousel or artwork.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {CLOCK_SCREENSAVER_PRESETS.map(renderDefinitionCard)}
              </div>
            </div>
          )}

          {tab === 'community' && (
            <div className="space-y-5">
              {/* Sub-nav & Submit Button */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCommunitySubView('browse')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      communitySubView === 'browse' ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'
                    }`}
                  >
                    Approved Gallery
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommunitySubView('mine')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      communitySubView === 'mine' ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'
                    }`}
                  >
                    My Submissions
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setCommunitySubView('moderation')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
                        communitySubView === 'moderation'
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-500/30'
                          : 'text-amber-300/80 hover:text-amber-200'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Moderation Queue</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowSubmitForm((v) => !v)}
                  className="px-3.5 py-2 rounded-xl bg-white text-black text-xs font-bold hover:bg-white/90 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showSubmitForm ? 'Hide Form' : 'Submit Screensaver'}</span>
                </button>
              </div>

              {/* Submit Form */}
              {showSubmitForm && (
                <form
                  onSubmit={handleSubmitCommunity}
                  className="p-5 rounded-2xl bg-white/[0.03] border border-white/[0.1] space-y-4"
                >
                  <div>
                    <h3 className="text-sm font-bold text-white">Submit a Community Screensaver</h3>
                    <p className="text-xs text-white/55 mt-0.5">
                      Submissions enter moderator review before appearing publicly. Direct HTTPS image (JPG/PNG/WebP/AVIF)
                      or video (MP4/WebM) URLs only. Scripts, SVGs, and embeds are blocked.
                    </p>
                  </div>

                  {!user && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
                      Sign in with your ULTRA+ account to submit a screensaver for review.
                    </div>
                  )}

                  {submitError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-white/70">Title</span>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={subTitle}
                        onChange={(e) => setSubTitle(e.target.value)}
                        placeholder="e.g., Alpine Twilight Horizon"
                        className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-white/40"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-white/70">Category</span>
                      <select
                        value={subCategory}
                        onChange={(e) => setSubCategory(e.target.value as AfkOriginalStyle)}
                        className="w-full px-3 py-2 rounded-xl bg-[#111318] border border-white/15 text-xs text-white focus:outline-none focus:border-white/40"
                      >
                        {STYLE_KEYS.map((k) => (
                          <option key={k} value={k}>
                            {AFK_ORIGINAL_STYLE_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-white/70">Media Type</span>
                      <select
                        value={subMediaType}
                        onChange={(e) => setSubMediaType(e.target.value as 'image' | 'video')}
                        className="w-full px-3 py-2 rounded-xl bg-[#111318] border border-white/15 text-xs text-white focus:outline-none focus:border-white/40"
                      >
                        <option value="image">Image (JPG / PNG / WebP / AVIF)</option>
                        <option value="video">Looping Video (MP4 / WebM)</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-white/70">Tags (comma-separated)</span>
                      <input
                        type="text"
                        value={subTags}
                        onChange={(e) => setSubTags(e.target.value)}
                        placeholder="calm, twilight, mountains"
                        className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-white/40"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-white/70">HTTPS Media URL</span>
                    <input
                      type="url"
                      required
                      value={subMediaUrl}
                      onChange={(e) => setSubMediaUrl(e.target.value)}
                      placeholder={
                        subMediaType === 'video'
                          ? 'https://example.com/backdrop.mp4'
                          : 'https://example.com/backdrop.webp'
                      }
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-white/40"
                    />
                  </label>

                  {subMediaType === 'video' && (
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-white/70">Thumbnail Image URL (Optional)</span>
                      <input
                        type="url"
                        value={subThumbUrl}
                        onChange={(e) => setSubThumbUrl(e.target.value)}
                        placeholder="https://example.com/thumb.jpg"
                        className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-white/40"
                      />
                    </label>
                  )}

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-white/70">Description</span>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={subDesc}
                      onChange={(e) => setSubDesc(e.target.value)}
                      placeholder="Describe the mood, setting, or inspiration."
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-white/40 resize-none"
                    />
                  </label>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSubmitForm(false)}
                      className="px-4 py-2 rounded-xl bg-white/[0.06] text-xs font-semibold text-white/80 hover:bg-white/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || !user}
                      className="px-4 py-2 rounded-xl bg-white text-black text-xs font-bold hover:bg-white/90 disabled:opacity-45 cursor-pointer inline-flex items-center gap-1.5"
                    >
                      {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Submit for Review</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Browse Approved */}
              {communitySubView === 'browse' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={communitySearch}
                        onChange={(e) => setCommunitySearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void loadCommunity();
                        }}
                        placeholder="Search titles, creators, tags…"
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white focus:outline-none focus:border-white/30"
                      />
                    </div>
                    <select
                      value={communityCategory}
                      onChange={(e) => setCommunityCategory(e.target.value as AfkOriginalStyle | 'all')}
                      className="px-3 py-2 rounded-xl bg-[#111318] border border-white/10 text-xs text-white"
                    >
                      <option value="all">All Categories</option>
                      {STYLE_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {AFK_ORIGINAL_STYLE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                    <select
                      value={communitySort}
                      onChange={(e) => setCommunitySort(e.target.value as CommunitySort)}
                      className="px-3 py-2 rounded-xl bg-[#111318] border border-white/10 text-xs text-white"
                    >
                      <option value="popular">Popular</option>
                      <option value="recent">Recent</option>
                      <option value="rating">Highest Rated</option>
                      <option value="featured">Featured</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void loadCommunity()}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                    >
                      Refresh
                    </button>
                  </div>

                  {communityLoading ? (
                    <div className="py-12 flex items-center justify-center gap-2 text-xs text-white/60">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Loading approved screensavers…</span>
                    </div>
                  ) : communityError ? (
                    <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200">
                      {communityError}
                    </div>
                  ) : communityItems.length === 0 ? (
                    <div className="py-14 px-6 rounded-2xl bg-white/[0.02] border border-white/[0.07] text-center space-y-2">
                      <Users className="w-7 h-7 text-white/30 mx-auto" />
                      <p className="text-sm font-bold text-white">No approved community screensavers yet</p>
                      <p className="text-xs text-white/55 max-w-md mx-auto">
                        This gallery shows only real, moderator-approved creator submissions. Be the first to submit
                        an ambient image or looping video above.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {communityItems.map((item) => {
                        const isActive = settings.activeScreensaverId === item.id;
                        const isFav = settings.favoriteIds.includes(item.id);
                        const inShuffle = settings.shuffleIds.includes(item.id);
                        return (
                          <div
                            key={item.id}
                            className={`rounded-2xl overflow-hidden border bg-white/[0.02] flex flex-col ${
                              isActive ? 'border-white/75' : 'border-white/[0.08]'
                            }`}
                          >
                            <div className="relative aspect-video bg-[#0c0d11] overflow-hidden">
                              {item.mediaType === 'video' && !item.thumbnailUrl ? (
                                <video
                                  src={item.mediaUrl}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <img
                                  src={item.thumbnailUrl || item.mediaUrl}
                                  alt={item.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              )}
                              <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => toggleFavorite(item.id)}
                                  className={`p-1.5 rounded-lg border cursor-pointer ${
                                    isFav ? 'bg-rose-500/80 border-rose-400/50 text-white' : 'bg-black/55 border-white/15 text-white/80'
                                  }`}
                                >
                                  <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleShuffleInclude(item.id)}
                                  className={`p-1.5 rounded-lg border cursor-pointer ${
                                    inShuffle ? 'bg-white text-black border-white' : 'bg-black/55 border-white/15 text-white/80'
                                  }`}
                                >
                                  <Shuffle className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReportingItem(item)}
                                  title="Report screensaver"
                                  className="p-1.5 rounded-lg bg-black/55 border border-white/15 text-white/75 hover:text-rose-300 cursor-pointer"
                                >
                                  <Flag className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <h4 className="text-sm font-bold text-white truncate">{item.title}</h4>
                                  <span className="text-[11px] text-amber-300 inline-flex items-center gap-1 shrink-0 tabular-nums">
                                    <Star className="w-3 h-3 fill-current" />
                                    {item.ratingCount > 0 ? item.avgRating.toFixed(1) : '—'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-white/50 mt-0.5">
                                  by {item.creatorName} · {AFK_ORIGINAL_STYLE_LABELS[item.category]}
                                </p>
                                {item.description && (
                                  <p className="text-xs text-white/60 mt-1.5 line-clamp-2">{item.description}</p>
                                )}
                                <div className="flex items-center gap-1 mt-2">
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <button
                                      key={star}
                                      type="button"
                                      onClick={() => void handleRate(item, star)}
                                      aria-label={`Rate ${star} stars`}
                                      className={`cursor-pointer ${
                                        (item.userRating || 0) >= star
                                          ? 'text-amber-400'
                                          : 'text-white/25 hover:text-amber-300'
                                      }`}
                                    >
                                      <Star className="w-3.5 h-3.5 fill-current" />
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSelect(item.id, item.title, true)}
                                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold cursor-pointer ${
                                    isActive ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20 text-white'
                                  }`}
                                >
                                  {isActive ? 'Selected' : 'Select'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePreview(item.id)}
                                  className="py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* My Submissions */}
              {communitySubView === 'mine' && (
                <div className="space-y-3">
                  {!user ? (
                    <div className="py-10 text-center text-xs text-white/60">
                      Sign in to view and manage your community screensaver submissions.
                    </div>
                  ) : mySubmissions.length === 0 ? (
                    <div className="py-10 text-center text-xs text-white/60">
                      You have not submitted any community screensavers yet.
                    </div>
                  ) : (
                    mySubmissions.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-bold text-white truncate">{item.title}</p>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                                item.moderationStatus === 'approved'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : item.moderationStatus === 'rejected' || item.moderationStatus === 'removed'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-amber-500/20 text-amber-200'
                              }`}
                            >
                              {item.moderationStatus}
                            </span>
                          </div>
                          <p className="text-xs text-white/50 mt-0.5">
                            {AFK_ORIGINAL_STYLE_LABELS[item.category]} · {item.mediaType.toUpperCase()}
                            {item.moderationNotes ? ` · Note: ${item.moderationNotes}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await afkCommunityApi.deleteSubmission(item.id);
                              setMySubmissions((prev) => prev.filter((x) => x.id !== item.id));
                              showToast('Submission removed.', 'info');
                            } catch (err) {
                              showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
                            }
                          }}
                          className="p-2 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 text-white/60 hover:text-rose-300 cursor-pointer"
                          title="Delete submission"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Moderation Queue (Admin only — independently enforced server-side) */}
              {communitySubView === 'moderation' && isAdmin && (
                <div className="space-y-4">
                  {modLoading ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-xs text-white/60">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Loading moderation queue…</span>
                    </div>
                  ) : !modQueue ? null : (
                    <>
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-amber-200">
                          Pending & Flagged ({modQueue.pending.length + modQueue.flagged.length})
                        </h4>
                        {modQueue.pending.length + modQueue.flagged.length === 0 ? (
                          <p className="text-xs text-white/50 py-3">Queue is clear.</p>
                        ) : (
                          [...modQueue.flagged, ...modQueue.pending].map((item) => (
                            <div
                              key={item.id}
                              className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.1] flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-white">{item.title}</p>
                                <p className="text-[11px] text-white/55">
                                  by {item.creatorName} · {item.moderationStatus} · {item.mediaType}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleModerate(item.id, { status: 'approved' })}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 text-xs font-semibold cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleModerate(item.id, { status: 'rejected' })}
                                  className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-semibold cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {modQueue.openReports.length > 0 && (
                        <div className="space-y-2 pt-3 border-t border-white/[0.07]">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-rose-300">
                            Open Reports ({modQueue.openReports.length})
                          </h4>
                          {modQueue.openReports.map((r) => (
                            <div key={r.id} className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/20 text-xs">
                              <p className="font-semibold text-white">
                                {r.screensaverTitle} — {r.reason}
                              </p>
                              {r.details && <p className="text-white/60 mt-0.5">{r.details}</p>}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'personal' && (
            <div className="space-y-7">
              {/* Upload Local Image */}
              <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">Personal Backdrops</h3>
                    <p className="text-xs text-white/55 mt-0.5">
                      Stored privately in this browser ({formatBytes(totalPersonalBytes)} /{' '}
                      {formatBytes(MAX_PERSONAL_STORAGE_BYTES)} used). JPG, PNG, WebP, or AVIF up to{' '}
                      {Math.round(MAX_PERSONAL_IMAGE_BYTES / (1024 * 1024))} MB each (min 640×360px).
                    </p>
                  </div>
                </div>

                {uploadError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="text"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="Optional backdrop name…"
                    maxLength={60}
                    className="flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-white/40"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-white/90 disabled:opacity-45 cursor-pointer inline-flex items-center gap-2"
                  >
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    <span>Upload Image</span>
                  </button>
                </div>

                {personalItems.length === 0 ? (
                  <p className="text-xs text-white/45 pt-1">No personal backdrops uploaded yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
                    {personalItems.map((item) => (
                      <PersonalImageCard
                        key={item.id}
                        item={item}
                        isActive={settings.activeScreensaverId === item.id}
                        isFav={settings.favoriteIds.includes(item.id)}
                        inShuffle={settings.shuffleIds.includes(item.id)}
                        onSelect={() => handleSelect(item.id, item.title)}
                        onPreview={() => handlePreview(item.id)}
                        onToggleFav={() => toggleFavorite(item.id)}
                        onToggleShuffle={() => toggleShuffleInclude(item.id)}
                        onDelete={() => void removePersonalImage(item.id)}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Favorites */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Heart className="w-4 h-4 text-rose-400" />
                  <span>Favorites ({favoriteDefinitions.length + favoritePersonalItems.length})</span>
                </h3>
                {favoriteDefinitions.length === 0 && favoritePersonalItems.length === 0 ? (
                  <p className="text-xs text-white/50">Tap the heart icon on any screensaver to save it here.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {favoriteDefinitions.map(renderDefinitionCard)}
                    {favoritePersonalItems.map((item) => (
                      <PersonalImageCard
                        key={`fav-${item.id}`}
                        item={item}
                        isActive={settings.activeScreensaverId === item.id}
                        isFav
                        inShuffle={settings.shuffleIds.includes(item.id)}
                        onSelect={() => handleSelect(item.id, item.title)}
                        onPreview={() => handlePreview(item.id)}
                        onToggleFav={() => toggleFavorite(item.id)}
                        onToggleShuffle={() => toggleShuffleInclude(item.id)}
                        onDelete={() => void removePersonalImage(item.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Report Dialog */}
      {reportingItem && (
        <div
          className="fixed inset-0 z-[10030] bg-black/75 flex items-center justify-center p-4"
          onClick={() => setReportingItem(null)}
        >
          <form
            onSubmit={handleReportSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md p-6 rounded-2xl bg-[#101218] border border-white/15 space-y-4"
          >
            <h3 className="text-base font-bold text-white">Report "{reportingItem.title}"</h3>
            <label className="block space-y-1">
              <span className="text-xs text-white/70">Reason</span>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
              >
                <option value="Inappropriate content">Inappropriate content</option>
                <option value="Copyright concern">Copyright concern</option>
                <option value="Broken or misleading media">Broken or misleading media</option>
                <option value="Spam">Spam</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-white/70">Details (optional)</span>
              <textarea
                rows={3}
                maxLength={500}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white resize-none"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingItem(null)}
                className="px-4 py-2 rounded-xl bg-white/[0.06] text-xs font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportSubmitting}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {reportSubmitting ? 'Submitting…' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
