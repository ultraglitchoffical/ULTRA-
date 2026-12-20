// ULTRA+ 2.71 Comprehensive Profile Customization Modal
// 8 organized tabs: Identity, Appearance, Layout, Content & Taste, Fero AI, Playback, Kids & Parental, Notifications & Accessibility

import React, { useState, useEffect } from 'react';
import { UserProfile, ContentItem, FavoritePerson } from '../../types/index';
import { useAuth } from '../../context/AuthContext';
import { useUserData } from '../../context/UserDataContext';
import { useToast } from '../../context/ToastContext';
import { ProfileAvatar } from './ProfileAvatar';
import { AvatarCropModal } from './AvatarCropModal';
import { AvatarPickerSection } from './AvatarPickerSection';
import { ParentalControlsEditor, ParentalControlsDraft } from './ParentalControlsEditor';
import { ClassificationMappingReference } from './ClassificationMappingReference';
import { profileToAgePolicy } from '../../services/classification/classificationEngine';
import {
  PRESET_AVATARS,
  PROFILE_FRAMES,
  ACCENT_COLOR_OPTIONS,
  PROFILE_BACKGROUNDS,
  APPEARANCE_PRESETS,
  validateUsername
} from '../../utils/profileCustomization';
import { api } from '../../services/api';
import {
  X,
  User,
  Palette,
  LayoutGrid,
  Sparkles,
  Shield,
  Bell,
  Check,
  Search,
  Plus,
  Trash2,
  Upload,
  RefreshCw,
  Sliders,
  Eye,
  Film,
  Tv,
  Lock,
  Play,
  Moon,
  Clock,
  RotateCcw,
  SlidersHorizontal,
  Bot,
  Volume2,
  Subtitles,
  Monitor,
  Heart
} from 'lucide-react';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'identity' | 'appearance' | 'layout' | 'taste' | 'fero' | 'playback' | 'parental' | 'notifications';
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  onClose,
  defaultTab = 'identity'
}) => {
  const { user, activeProfile, updateActiveProfile, resetActiveProfileCustomization } = useAuth();
  const { showToast } = useToast();
  const [confirmReset, setConfirmReset] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'identity' | 'appearance' | 'layout' | 'taste' | 'fero' | 'playback' | 'parental' | 'notifications'
  >(defaultTab);

  // 1. Identity State
  const [displayName, setDisplayName] = useState(activeProfile?.displayName || activeProfile?.name || '');
  const [username, setUsername] = useState(activeProfile?.username || '');
  const [bio, setBio] = useState(activeProfile?.bio || '');
  const [avatarType, setAvatarType] = useState<'initials' | 'preset' | 'custom'>(
    activeProfile?.avatarType || (activeProfile?.customAvatarUrl ? 'custom' : activeProfile?.presetAvatarId ? 'preset' : 'initials')
  );
  const [presetAvatarId, setPresetAvatarId] = useState(activeProfile?.presetAvatarId || PRESET_AVATARS[0].id);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | null>(activeProfile?.customAvatarUrl || null);
  const [profileFrame, setProfileFrame] = useState(activeProfile?.profileFrame || 'none');
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [isCropOpen, setIsCropOpen] = useState(false);

  // 2. Appearance & Presets State
  const [appearancePreset, setAppearancePreset] = useState<string>(activeProfile?.appearancePreset || 'custom');
  const [accentColor, setAccentColor] = useState(activeProfile?.accentColor || '#3B82F6');
  const [profileTheme, setProfileTheme] = useState<'dark' | 'light' | 'system'>(activeProfile?.profileTheme || 'dark');
  const [profileBackground, setProfileBackground] = useState(activeProfile?.profileBackground || 'default');
  const [customBackgroundUrl, setCustomBackgroundUrl] = useState(activeProfile?.customBackgroundUrl || '');

  // 3. Homepage Layout Preferences
  const [cardDensity, setCardDensity] = useState<'compact' | 'comfortable' | 'spacious'>(
    activeProfile?.homepagePreferences?.cardDensity || 'comfortable'
  );
  const [defaultLandingPage, setDefaultLandingPage] = useState<string>(
    activeProfile?.homepagePreferences?.defaultLandingPage || 'home'
  );
  const [hiddenSections, setHiddenSections] = useState<string[]>(
    activeProfile?.homepagePreferences?.hiddenSections || []
  );

  // 4. Content & Taste Preferences
  const [personalizationIntensity, setPersonalizationIntensity] = useState<
    'standard' | 'more_personalized' | 'light_personalization' | 'manual'
  >(activeProfile?.personalizationIntensity || 'standard');
  const [mediaTypePref, setMediaTypePref] = useState<'balanced' | 'movies_first' | 'tv_first'>(
    activeProfile?.contentPreferences?.mediaTypePreference || 'balanced'
  );
  const [preferredRuntime, setPreferredRuntime] = useState<'any' | 'under_90m' | '90m_120m' | 'over_120m'>(
    activeProfile?.contentPreferences?.preferredRuntime || 'any'
  );
  const [dislikedGenres, setDislikedGenres] = useState<number[]>(
    activeProfile?.contentPreferences?.dislikedGenres || []
  );
  const [favoriteGenres, setFavoriteGenres] = useState<number[]>(activeProfile?.favoriteGenres || []);

  // 5. Fero Intelligence Settings
  const [feroRecommendationStyle, setFeroRecommendationStyle] = useState<
    'balanced' | 'adventures' | 'critically_acclaimed' | 'hidden_gems'
  >(activeProfile?.feroPreferences?.recommendationStyle || 'balanced');
  const [feroResponseStyle, setFeroResponseStyle] = useState<'concise' | 'detailed' | 'playful'>(
    activeProfile?.feroPreferences?.responseStyle || 'detailed'
  );
  const [feroUseHistory, setFeroUseHistory] = useState(activeProfile?.feroPreferences?.enableHistoryUsage ?? true);
  const [feroUseRatings, setFeroUseRatings] = useState(activeProfile?.feroPreferences?.enableRatingsUsage ?? true);
  const [feroUseQueue, setFeroUseQueue] = useState(activeProfile?.feroPreferences?.enableQueueUsage ?? true);

  // 6. Playback & Media Settings
  const [autoPlayNext, setAutoPlayNext] = useState(activeProfile?.playbackPreferences?.autoPlayNextEpisode ?? true);
  const [autoPlayTrailers, setAutoPlayTrailers] = useState(activeProfile?.playbackPreferences?.autoPlayTrailers ?? false);
  const [skipIntro, setSkipIntro] = useState<'auto' | 'button' | 'off'>(
    activeProfile?.playbackPreferences?.skipIntroBehavior || 'button'
  );
  const [subLanguage, setSubLanguage] = useState<string>(activeProfile?.playbackPreferences?.defaultSubtitleLanguage || 'off');
  const [audioLanguage, setAudioLanguage] = useState<string>(activeProfile?.playbackPreferences?.defaultAudioLanguage || 'original');

  // 7. Kids Mode & Age Classification Policy
  const initialPolicy = profileToAgePolicy(activeProfile, false);
  const [parentalDraft, setParentalDraft] = useState<ParentalControlsDraft>({
    profileType: initialPolicy.profileType,
    isKids: initialPolicy.isKids,
    kidsModeLocked: initialPolicy.kidsModeLocked,
    age: initialPolicy.age ?? null,
    birthYear: initialPolicy.birthYear ?? null,
    maxAgeBand: initialPolicy.maxAgeBand,
    ratingRegion: initialPolicy.ratingRegion,
    unknownRatingPolicy: initialPolicy.unknownRatingPolicy,
    blockedTmdbIds: initialPolicy.blockedTmdbIds
  });
  const [parentalAuthPin, setParentalAuthPin] = useState<string | undefined>(undefined);
  const [showMappingGuide, setShowMappingGuide] = useState(false);

  // 8. Notifications & Accessibility
  const [notifEpisodes, setNotifEpisodes] = useState(activeProfile?.notifications?.newEpisodes ?? true);
  const [notifRecommendations, setNotifRecommendations] = useState(activeProfile?.notifications?.recommendations ?? true);
  const [notifWatchParty, setNotifWatchParty] = useState(activeProfile?.notifications?.watchParty ?? true);
  const [notifFero, setNotifFero] = useState(activeProfile?.notifications?.fero ?? true);
  const [reducedMotion, setReducedMotion] = useState(activeProfile?.accessibilityPreferences?.reducedMotion ?? false);
  const [contrastMode, setContrastMode] = useState<'normal' | 'high'>(
    activeProfile?.accessibilityPreferences?.contrastMode || 'normal'
  );

  // TMDB Genre list
  const [allGenres, setAllGenres] = useState<Array<{ id: number; name: string }>>([]);

  useEffect(() => {
    fetch('/api/tmdb/genres')
      .then((r) => r.json())
      .then((data) => {
        if (data?.data) setAllGenres(data.data);
      })
      .catch(() => {});
  }, []);

  if (!isOpen || !activeProfile) return null;

  const handleUsernameChange = (val: string) => {
    const formatted = val.startsWith('@') ? val : `@${val}`;
    setUsername(formatted);
    const check = validateUsername(formatted);
    setUsernameError(check.valid ? null : check.error || 'Invalid username');
  };

  const applyPreset = (presetId: 'cinema' | 'minimal' | 'neon' | 'classic' | 'custom') => {
    setAppearancePreset(presetId);
    const preset = APPEARANCE_PRESETS.find((p) => p.id === presetId);
    if (preset && presetId !== 'custom') {
      setAccentColor(preset.accentColor);
      setProfileFrame(preset.profileFrame);
      setProfileBackground(preset.profileBackground);
      setProfileTheme(preset.profileTheme);
    }
  };

  const handleSaveAll = async () => {
    if (usernameError) {
      showToast('Please fix username validation before saving.', 'error');
      return;
    }

    const updates: Partial<UserProfile> = {
      name: displayName || activeProfile.name,
      displayName: displayName || activeProfile.name,
      username: username.trim(),
      bio: bio.trim(),
      avatarType,
      presetAvatarId,
      customAvatarUrl,
      avatar: customAvatarUrl || (avatarType === 'preset' ? presetAvatarId : ''),
      profileFrame: profileFrame as any,
      accentColor,
      profileTheme,
      profileBackground: profileBackground as any,
      appearancePreset: appearancePreset as any,
      customBackgroundUrl,
      isKids: parentalDraft.isKids,
      profileType: parentalDraft.profileType,
      age: parentalDraft.age,
      birthYear: parentalDraft.birthYear,
      ageBand: parentalDraft.maxAgeBand,
      ratingRegion: parentalDraft.ratingRegion,
      unknownRatingPolicy: parentalDraft.unknownRatingPolicy,
      kidsModeLocked: parentalDraft.kidsModeLocked,
      blockedTmdbIds: parentalDraft.blockedTmdbIds,
      homepagePreferences: {
        cardDensity,
        defaultLandingPage: defaultLandingPage as any,
        hiddenSections
      },
      contentPreferences: {
        mediaTypePreference: mediaTypePref,
        preferredRuntime,
        dislikedGenres,
        preferredLanguages: ['en']
      },
      personalizationIntensity,
      feroPreferences: {
        recommendationStyle: feroRecommendationStyle,
        responseStyle: feroResponseStyle,
        enableHistoryUsage: feroUseHistory,
        enableRatingsUsage: feroUseRatings,
        enableQueueUsage: feroUseQueue
      },
      playbackPreferences: {
        autoPlayNextEpisode: autoPlayNext,
        autoPlayTrailers,
        skipIntroBehavior: skipIntro,
        defaultSubtitleLanguage: subLanguage as any,
        defaultAudioLanguage: audioLanguage as any,
        resumeBehavior: 'ask'
      },
      accessibilityPreferences: {
        reducedMotion,
        contrastMode,
        textDensity: 'standard',
        animationSpeed: 'normal'
      },
      favoriteGenres,
      notifications: {
        newEpisodes: notifEpisodes,
        recommendations: notifRecommendations,
        watchParty: notifWatchParty,
        fero: notifFero,
        systemNotices: true
      }
    };

    const success = await updateActiveProfile(updates, { parentalPin: parentalAuthPin });
    if (success) {
      onClose();
    }
  };

  const handleResetCustomization = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    await resetActiveProfileCustomization();
    setConfirmReset(false);
    onClose();
  };

  // Live preview model
  const previewProfile: UserProfile = {
    ...activeProfile,
    displayName: displayName || activeProfile.name,
    username,
    bio,
    avatarType,
    presetAvatarId,
    customAvatarUrl,
    profileFrame: profileFrame as any,
    accentColor,
    profileTheme,
    profileBackground: profileBackground as any,
    isKids: parentalDraft.isKids,
    ageBand: parentalDraft.maxAgeBand
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ULTRA+ Profile Customization Studio"
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-xl animate-in fade-in duration-200"
    >
      <div className="w-full max-w-5xl bg-[#0B0F17] border border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header Bar */}
        <div className="p-5 border-b border-white/10 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--ultra-accent,#3B82F6)]/20 border border-[var(--ultra-accent,#3B82F6)]/40 flex items-center justify-center text-[var(--ultra-accent,#3B82F6)]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">ULTRA+ Profile Customization Studio</h2>
              <p className="text-xs text-slate-400">Personalize identity, layout, AI intelligence, playback, and safety</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSaveAll}
              className="px-4 py-2 rounded-xl bg-white text-black font-extrabold text-xs hover:bg-slate-200 transition-colors shadow-lg"
            >
              Save Changes
            </button>
            <button
              type="button"
              onClick={onClose}
              data-tv-modal-close="true"
              aria-label="Close profile customization"
              className="p-2 rounded-full hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Live Preview Card */}
        <div className="px-6 py-3.5 bg-slate-900/50 border-b border-white/5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <ProfileAvatar profile={previewProfile} size="lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="text-base font-extrabold text-white truncate">{displayName || 'Your Profile Name'}</h4>
                {username && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
                    {username}
                  </span>
                )}
                {parentalDraft.isKids ? (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500 text-black uppercase">
                    Kids • {parentalDraft.maxAgeBand}
                  </span>
                ) : (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-slate-300 uppercase">
                    {parentalDraft.maxAgeBand}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 truncate mt-0.5">{bio || 'No bio set yet.'}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetCustomization}
            onMouseLeave={() => setConfirmReset(false)}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs font-bold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{confirmReset ? 'Click Again to Reset' : 'Reset Profile'}</span>
          </button>
        </div>

        {/* Modal Main Grid */}
        <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
          {/* Tabs Navigation Sidebar */}
          <div className="w-full md:w-60 p-3 border-b md:border-b-0 md:border-r border-white/10 bg-slate-950/40 flex md:flex-col gap-1 overflow-x-auto custom-scrollbar shrink-0">
            {[
              { id: 'identity', label: 'Identity & Handle', icon: User },
              { id: 'appearance', label: 'Appearance & Themes', icon: Palette },
              { id: 'layout', label: 'Homepage Layout', icon: LayoutGrid },
              { id: 'taste', label: 'Content Preferences', icon: SlidersHorizontal },
              { id: 'fero', label: 'Fero AI Engine', icon: Bot },
              { id: 'playback', label: 'Playback & Audio', icon: Play },
              { id: 'parental', label: 'Kids & Safety', icon: Shield },
              { id: 'notifications', label: 'Notifications & Accessibility', icon: Bell }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-white text-black shadow-lg shadow-white/10 font-extrabold'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Content Panels */}
          <div className="flex-1 p-5 md:p-6 overflow-y-auto custom-scrollbar space-y-6 bg-[#0B0F17]">
            {/* 1. IDENTITY TAB */}
            {activeTab === 'identity' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">Display Name *</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Marcus, CinemaNerd"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:border-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">Username Handle (@handle)</label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => handleUsernameChange(e.target.value)}
                      placeholder="e.g. @marcus_cinema"
                      className={`w-full px-4 py-2.5 rounded-xl bg-slate-900 border text-sm text-white outline-none ${
                        usernameError ? 'border-red-500' : 'border-slate-700 focus:border-white'
                      }`}
                    />
                    {usernameError && <p className="text-[10px] text-red-400 mt-1">{usernameError}</p>}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-bold text-slate-300">Profile Bio</label>
                    <span className="text-[10px] text-slate-500">{bio.length}/250</span>
                  </div>
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value.slice(0, 250))}
                    rows={2}
                    placeholder="Describe your film taste and cinephile interests..."
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:border-white outline-none resize-none"
                  />
                </div>

                {/* Avatar Picker */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Profile Avatar</label>
                  <AvatarPickerSection
                    avatarType={avatarType}
                    presetAvatarId={presetAvatarId}
                    customAvatarUrl={customAvatarUrl}
                    onSelectInitials={() => setAvatarType('initials')}
                    onSelectPreset={(id) => {
                      setPresetAvatarId(id);
                      setAvatarType('preset');
                    }}
                    onOpenUploader={() => setIsCropOpen(true)}
                    onRemoveCustomAvatar={() => {
                      setCustomAvatarUrl(null);
                      setAvatarType('preset');
                    }}
                  />
                </div>
              </div>
            )}

            {/* 2. APPEARANCE TAB */}
            {activeTab === 'appearance' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                {/* Presets */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Appearance Preset</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {APPEARANCE_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p.id)}
                        className={`p-3 rounded-2xl border text-left transition-all ${
                          appearancePreset === p.id
                            ? 'border-white bg-white/10 text-white'
                            : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="font-bold text-xs text-white">{p.name}</div>
                        <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">{p.description}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Accent Color Options */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Accent Color Theme</label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {ACCENT_COLOR_OPTIONS.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setAccentColor(acc.hex);
                          setAppearancePreset('custom');
                        }}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all ${
                          accentColor === acc.hex
                            ? 'border-white bg-white/15 text-white ring-1 ring-white'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        <span className={`w-4 h-4 rounded-full ${acc.twClass} shrink-0`} />
                        <span className="truncate">{acc.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Profile Frame Selection */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Avatar Frame</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {PROFILE_FRAMES.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setProfileFrame(f.id as any);
                          setAppearancePreset('custom');
                        }}
                        className={`p-3 rounded-xl border text-xs font-bold text-center transition-all ${
                          profileFrame === f.id
                            ? 'border-white bg-white/10 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {f.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Background Atmosphere */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Background Atmosphere</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {PROFILE_BACKGROUNDS.map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => {
                          setProfileBackground(bg.id as any);
                          setAppearancePreset('custom');
                        }}
                        className={`p-3 rounded-xl border text-xs font-bold text-left transition-all ${
                          profileBackground === bg.id
                            ? 'border-white bg-white/10 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {bg.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 3. LAYOUT TAB */}
            {activeTab === 'layout' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Card Density</label>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { id: 'compact', label: 'Compact', desc: 'More titles on screen' },
                      { id: 'comfortable', label: 'Comfortable', desc: 'Standard balanced density' },
                      { id: 'spacious', label: 'Spacious', desc: 'Large cards with descriptions' }
                    ].map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setCardDensity(d.id as any)}
                        className={`p-3.5 rounded-2xl border text-left transition-all ${
                          cardDensity === d.id
                            ? 'border-white bg-white/10 text-white'
                            : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="font-bold text-xs text-white">{d.label}</div>
                        <div className="text-[10px] text-slate-400 mt-1">{d.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Default Landing Page</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {[
                      { id: 'home', label: 'Home Page' },
                      { id: 'movies', label: 'Movies' },
                      { id: 'tv', label: 'TV Series' },
                      { id: 'queue', label: 'Watch Queue' },
                      { id: 'myList', label: 'My List' },
                      { id: 'discover', label: 'Discover Hub' }
                    ].map((lp) => (
                      <button
                        key={lp.id}
                        type="button"
                        onClick={() => setDefaultLandingPage(lp.id)}
                        className={`p-3 rounded-xl border text-xs font-bold text-center transition-all ${
                          defaultLandingPage === lp.id
                            ? 'border-white bg-white/10 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {lp.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Homepage Sections Visibility</label>
                  <div className="space-y-2">
                    {[
                      { id: 'continueWatching', label: 'Continue Watching Row' },
                      { id: 'watchQueue', label: 'Up Next Watch Queue' },
                      { id: 'myList', label: 'My Saved List' },
                      { id: 'recommendations', label: 'Fero AI Recommendations' },
                      { id: 'trending', label: 'Trending & Popular Now' }
                    ].map((sec) => {
                      const isHidden = hiddenSections.includes(sec.id);
                      return (
                        <div
                          key={sec.id}
                          className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200"
                        >
                          <span>{sec.label}</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (isHidden) {
                                setHiddenSections(hiddenSections.filter((s) => s !== sec.id));
                              } else {
                                setHiddenSections([...hiddenSections, sec.id]);
                              }
                            }}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold ${
                              isHidden ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'
                            }`}
                          >
                            {isHidden ? 'Hidden' : 'Visible'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 4. TASTE & CONTENT TAB */}
            {activeTab === 'taste' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Personalization Intensity</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { id: 'standard', title: 'Standard Balanced', desc: 'Combines history, ratings, and genre picks' },
                      { id: 'more_personalized', title: 'Deep AI Personalization', desc: 'Prioritizes hyper-specific niche tastes' },
                      { id: 'light_personalization', title: 'Light Guidance', desc: 'Focuses on trending and mainstream' },
                      { id: 'manual', title: 'Manual Mode', desc: 'Strictly explicit list selections' }
                    ].map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPersonalizationIntensity(p.id as any)}
                        className={`p-3.5 rounded-2xl border text-left transition-all ${
                          personalizationIntensity === p.id
                            ? 'border-white bg-white/10 text-white'
                            : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="font-bold text-xs text-white">{p.title}</div>
                        <div className="text-[10px] text-slate-400 mt-1">{p.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Media Format Preference</label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { id: 'balanced', label: 'Balanced' },
                      { id: 'movies_first', label: 'Movies First' },
                      { id: 'tv_first', label: 'TV Series First' }
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMediaTypePref(m.id as any)}
                        className={`p-3 rounded-xl border text-xs font-bold text-center transition-all ${
                          mediaTypePref === m.id
                            ? 'border-white bg-white/10 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Disliked Genres (Excludes from Feed)</label>
                  <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-1 custom-scrollbar">
                    {allGenres.map((g) => {
                      const isDisliked = dislikedGenres.includes(g.id);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            if (isDisliked) {
                              setDislikedGenres(dislikedGenres.filter((id) => id !== g.id));
                            } else {
                              setDislikedGenres([...dislikedGenres, g.id]);
                            }
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                            isDisliked
                              ? 'bg-red-500/20 text-red-300 border-red-500/40'
                              : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                          }`}
                        >
                          {g.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 5. FERO AI TAB */}
            {activeTab === 'fero' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Recommendation Style</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { id: 'balanced', label: 'Balanced Mix', desc: 'Mix of blockbusters, indie films, and cult hits' },
                      { id: 'adventures', label: 'High Adventure', desc: 'Thrilling, fast-paced cinematic journeys' },
                      { id: 'critically_acclaimed', label: 'Critically Acclaimed', desc: 'Award-winners & master director picks' },
                      { id: 'hidden_gems', label: 'Hidden Gems', desc: 'Underrated, lesser-known cinematic treasures' }
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setFeroRecommendationStyle(s.id as any)}
                        className={`p-3.5 rounded-2xl border text-left transition-all ${
                          feroRecommendationStyle === s.id
                            ? 'border-white bg-white/10 text-white'
                            : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="font-bold text-xs text-white">{s.label}</div>
                        <div className="text-[10px] text-slate-400 mt-1">{s.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Fero Assistant Intelligence Signals</label>
                  <div className="space-y-2">
                    {[
                      { label: 'Use Watch History for Taste Alignment', val: feroUseHistory, set: setFeroUseHistory },
                      { label: 'Use Ratings & Written Reviews', val: feroUseRatings, set: setFeroUseRatings },
                      { label: 'Use Up Next Watch Queue Priority', val: feroUseQueue, set: setFeroUseQueue }
                    ].map((sig, i) => (
                      <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200">
                        <span>{sig.label}</span>
                        <input
                          type="checkbox"
                          checked={sig.val}
                          onChange={(e) => sig.set(e.target.checked)}
                          className="w-4 h-4 accent-white rounded"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 6. PLAYBACK TAB */}
            {activeTab === 'playback' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs font-bold text-white">
                    <div>
                      <div>Auto-Play Next Episode</div>
                      <div className="text-[10px] text-slate-400 font-normal">Automatically begin next episode when credits roll</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoPlayNext}
                      onChange={(e) => setAutoPlayNext(e.target.checked)}
                      className="w-4 h-4 accent-white rounded"
                    />
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs font-bold text-white">
                    <div>
                      <div>Auto-Play Preview Trailers</div>
                      <div className="text-[10px] text-slate-400 font-normal">Play muted preview video when hovering card</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoPlayTrailers}
                      onChange={(e) => setAutoPlayTrailers(e.target.checked)}
                      className="w-4 h-4 accent-white rounded"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Skip Intro Behavior</label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { id: 'auto', label: 'Always Auto-Skip' },
                      { id: 'button', label: 'Show Skip Button' },
                      { id: 'off', label: 'Off' }
                    ].map((sk) => (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() => setSkipIntro(sk.id as any)}
                        className={`p-3 rounded-xl border text-xs font-bold text-center transition-all ${
                          skipIntro === sk.id
                            ? 'border-white bg-white/10 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {sk.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 7. KIDS & PARENTAL TAB */}
            {activeTab === 'parental' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                <ParentalControlsEditor
                  profileId={activeProfile.id}
                  isGuest={false}
                  currentPolicy={profileToAgePolicy(activeProfile, false)}
                  showSaveButton={false}
                  onChangeDraft={(nextDraft, pinVal) => {
                    setParentalDraft(nextDraft);
                    setParentalAuthPin(pinVal);
                  }}
                  onSavePolicy={async (nextDraft, auth) => {
                    return await updateActiveProfile(
                      {
                        isKids: nextDraft.isKids,
                        profileType: nextDraft.profileType,
                        age: nextDraft.age,
                        birthYear: nextDraft.birthYear,
                        ageBand: nextDraft.maxAgeBand,
                        ratingRegion: nextDraft.ratingRegion,
                        unknownRatingPolicy: nextDraft.unknownRatingPolicy,
                        kidsModeLocked: nextDraft.kidsModeLocked,
                        blockedTmdbIds: nextDraft.blockedTmdbIds
                      },
                      { parentalPin: auth.parentalPin }
                    );
                  }}
                />

                <div className="pt-4 border-t border-white/10 space-y-3">
                  <button
                    type="button"
                    onClick={() => setShowMappingGuide((prev) => !prev)}
                    className="text-xs font-bold text-slate-300 hover:text-white underline cursor-pointer"
                  >
                    {showMappingGuide ? 'Hide Regional Mapping Reference' : 'View Regional Rating Mapping Reference'}
                  </button>
                  {showMappingGuide && (
                    <ClassificationMappingReference
                      defaultRegion={parentalDraft.ratingRegion}
                      compact={true}
                    />
                  )}
                </div>
              </div>
            )}

            {/* 8. NOTIFICATIONS & ACCESSIBILITY TAB */}
            {activeTab === 'notifications' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Notification Alerts</label>
                  <div className="space-y-2">
                    {[
                      { label: 'New Episode Drops for Queue Shows', val: notifEpisodes, set: setNotifEpisodes },
                      { label: 'Fero Taste Recommendations', val: notifRecommendations, set: setNotifRecommendations },
                      { label: 'Watch Party Invites & Room Updates', val: notifWatchParty, set: setNotifWatchParty },
                      { label: 'Fero AI Interactive Responses', val: notifFero, set: setNotifFero }
                    ].map((n, i) => (
                      <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200">
                        <span>{n.label}</span>
                        <input
                          type="checkbox"
                          checked={n.val}
                          onChange={(e) => n.set(e.target.checked)}
                          className="w-4 h-4 accent-white rounded"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Accessibility Options</label>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs font-bold text-white">
                      <div>
                        <div>Reduced Motion</div>
                        <div className="text-[10px] text-slate-400 font-normal">Disables heavy ambient canvas animations and transitions</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={reducedMotion}
                        onChange={(e) => setReducedMotion(e.target.checked)}
                        className="w-4 h-4 accent-white rounded"
                      />
                    </div>

                    <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs font-bold text-white">
                      <div>
                        <div>High Contrast Mode</div>
                        <div className="text-[10px] text-slate-400 font-normal">Increases borders and text clarity</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setContrastMode(contrastMode === 'high' ? 'normal' : 'high')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold ${
                          contrastMode === 'high' ? 'bg-white text-black' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {contrastMode === 'high' ? 'High' : 'Normal'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Avatar Crop Submodal */}
      <AvatarCropModal
        isOpen={isCropOpen}
        onClose={() => setIsCropOpen(false)}
        userId={user?.id}
        profileId={activeProfile.id}
        onCropComplete={(croppedUrl) => {
          setCustomAvatarUrl(croppedUrl);
          setAvatarType('custom');
          setIsCropOpen(false);
          showToast('Custom profile avatar updated!', 'success');
        }}
      />
    </div>
  );
};
