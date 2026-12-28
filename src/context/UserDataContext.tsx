// ULTRASTREAM User State & Taste Profile Synchronizer
// Handles Continue Watching, My List, Favorites, History, Ratings, Not Interested, Taste Profile, and Preferences

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  WatchProgress,
  MyListItem,
  FavoriteItem,
  WatchHistoryItem,
  WatchQueueItem,
  UserPreferences,
  ContentItem,
  UserRating,
  NotInterestedItem,
  TasteProfile,
  PersonalizationContext,
  PersonalizationSettings,
  ImdbImportSummary,
  PersonalizationMemory,
  PersonalizationEvent,
  RecommendationOutcome,
  PersonalizationAuditEntry,
  ProgressStorageSyncStatus,
  OnboardingSeedPreferences
} from '../types/index';
import { api } from '../services/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import {
  buildTasteProfile,
  getPersonalizationContext,
  DEFAULT_PERSONALIZATION_SETTINGS,
  dispatchMyListUpdateEvent,
  scoreContentForUser,
  buildRichRecommendationReasons
} from '../services/personalizationEngine';
import { RecommendationExposureTracker } from '../services/RecommendationExposureTracker';
import { supabase, isSupabaseConfigured, localFallbackStore } from '../lib/supabase';
import { qualityClassificationService } from '../services/playback/qualityClassificationService';
import { playbackProgressManager } from '../services/playback/PlaybackProgressManager';
import { buildProgressKey, TitleResumeAction } from '../services/playback/PlaybackProgressResolver';
import { resolveSupabaseProfileFilter, isValidUuid } from '../utils/profileIdentifier';


interface UserDataContextType {
  continueWatching: WatchProgress[];
  allProgressRecords: WatchProgress[];
  progressSyncStatus: ProgressStorageSyncStatus;
  myList: MyListItem[];
  favorites: FavoriteItem[];
  history: WatchHistoryItem[];
  watchQueue: WatchQueueItem[];
  ratings: UserRating[];
  notInterested: NotInterestedItem[];
  searchQueries: string[];
  tasteProfile: TasteProfile;
  personalizationContext: PersonalizationContext;
  personalizationSettings: PersonalizationSettings;
  personalizationMemory: PersonalizationMemory | null;
  onboardingPreferences: OnboardingSeedPreferences | null;
  auditLogs: PersonalizationAuditEntry[];
  imdbImports: ImdbImportSummary[];
  preferences: UserPreferences;
  isLoading: boolean;
  isInMyList: (contentId: number, type: 'movie' | 'tv') => boolean;
  isFavorite: (contentId: number, type: 'movie' | 'tv') => boolean;
  isNotInterested: (contentId: number, type: 'movie' | 'tv') => boolean;
  isInWatchQueue: (contentId: number, type?: 'movie' | 'tv') => boolean;
  getUserRating: (contentId: number, type: 'movie' | 'tv') => number | undefined;
  getTitleProgress: (tmdbId: number, type: 'movie' | 'tv') => TitleResumeAction;
  getEpisodeProgress: (tmdbId: number, seasonNumber: number, episodeNumber: number) => WatchProgress | null;
  addToMyList: (item: ContentItem) => Promise<void>;
  removeFromMyList: (contentId: number, type: 'movie' | 'tv') => Promise<void>;
  addToWatchQueue: (item: ContentItem) => Promise<void>;
  removeFromWatchQueue: (contentId: number, type: 'movie' | 'tv') => Promise<void>;
  reorderWatchQueue: (sourceIndex: number, destinationIndex: number) => Promise<void>;
  clearWatchQueue: () => Promise<void>;
  toggleFavorite: (item: ContentItem) => Promise<void>;
  rateContent: (item: ContentItem, rating: number) => Promise<void>;
  deleteRating: (contentId: number, type: 'movie' | 'tv') => Promise<void>;
  markNotInterested: (item: ContentItem) => Promise<void>;
  removeNotInterested: (contentId: number, type: 'movie' | 'tv') => Promise<void>;
  addSearchQuery: (query: string) => void;
  clearSearchHistory: () => void;
  saveProgress: (progress: WatchProgress) => Promise<void>;
  restartProgress: (params: {
    tmdbId: number;
    type: 'movie' | 'tv';
    title: string;
    posterPath?: string | null;
    backdropPath?: string | null;
    releaseDate?: string;
    seasonNumber?: number;
    episodeNumber?: number;
    episodeTitle?: string;
    duration?: number;
    providerId?: string;
  }) => Promise<void>;
  removeProgress: (contentId: number, type: 'movie' | 'tv', season?: number, episode?: number) => Promise<void>;
  clearContinueWatching: () => Promise<void>;
  removeHistoryItem: (historyId: string, contentId?: number, type?: 'movie' | 'tv') => Promise<void>;
  clearHistory: () => Promise<void>;
  updatePreferences: (prefs: Partial<UserPreferences>) => Promise<void>;
  updatePersonalizationSettings: (settings: Partial<PersonalizationSettings>) => Promise<void>;
  saveOnboardingPreferences: (prefs: OnboardingSeedPreferences) => Promise<void>;
  resetPersonalization: () => Promise<void>;
  submitExplicitPreference: (statement: string) => Promise<void>;
  reportRecommendationOutcome: (outcome: RecommendationOutcome) => Promise<void>;
  explainRecommendation: (item: ContentItem) => Promise<{ matchPercentage: number; headline: string; matchedSignals: string[]; sourceRationale: string }>;
  loadAuditLogs: () => Promise<void>;
  importImdbSummary: (summary: ImdbImportSummary) => Promise<void>;
  deleteImdbData: () => Promise<void>;
  reloadProgress: () => Promise<void>;
  reloadUserData: () => Promise<void>;
}

const defaultPreferences: UserPreferences = {
  theme: 'dark',
  backgroundAppearance: 'charcoal',
  customBackgroundGradient: {
    fromColor: '#1B1F2A',
    viaColor: '#13161E',
    toColor: '#0B0D12',
    angle: 145
  },
  autoplayNextEpisode: true,
  autoplayPreviews: false,
  autoFullscreenPlayback: true,
  defaultAudioLanguage: 'en',
  defaultSubtitleLanguage: 'off',
  defaultPlaybackQuality: 'auto',
  reducedMotion: false,
  compactMode: false,
  highContrast: false,
  accentPreset: 'white',
  customAccentColor: '#FFFFFF',
  accentGradientEnabled: false,
  gradientPreset: 'electric-violet',
  spoilerMode: 'off',
  savedThemes: []
};

const getSearchHistoryStorageKey = (profileId?: string | null): string =>
  profileId ? `ultrastream_search_history_v2:${profileId}` : 'ultrastream_guest_search_history';

const readScopedSearchHistory = (profileId?: string | null): string[] => {
  try {
    const raw = localStorage.getItem(getSearchHistoryStorageKey(profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 12);
  } catch {
    return [];
  }
};

const writeScopedSearchHistory = (profileId: string | null | undefined, queries: string[]): void => {
  try {
    localStorage.setItem(getSearchHistoryStorageKey(profileId), JSON.stringify(queries.slice(0, 12)));
  } catch {
    // ignore storage quota errors
  }
};

const mergeSearchHistories = (primary: string[], secondary: string[]): string[] => {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const term of [...primary, ...secondary]) {
    const clean = typeof term === 'string' ? term.trim() : '';
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(clean);
    if (merged.length >= 12) break;
  }
  return merged;
};

const UserDataContext = createContext<UserDataContextType | undefined>(undefined);

export const UserDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeProfile, user, updateActiveProfile } = useAuth();
  const { showToast } = useToast();

  const initialProgressSnapshot = playbackProgressManager.loadAllSync({
    userId: user?.id || null,
    profileId: activeProfile?.id || null
  });
  const [continueWatching, setContinueWatching] = useState<WatchProgress[]>(() => initialProgressSnapshot.continueWatching);
  const [allProgressRecords, setAllProgressRecords] = useState<WatchProgress[]>(() => initialProgressSnapshot.records);
  const [progressSyncStatus, setProgressSyncStatus] = useState<ProgressStorageSyncStatus>(() =>
    initialProgressSnapshot.syncStatus
  );
  const [myList, setMyList] = useState<MyListItem[]>([]);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [history, setHistory] = useState<WatchHistoryItem[]>([]);
  const [watchQueue, setWatchQueue] = useState<WatchQueueItem[]>([]);
  const [ratings, setRatings] = useState<UserRating[]>([]);
  const [notInterested, setNotInterested] = useState<NotInterestedItem[]>([]);
  const [personalizationMemory, setPersonalizationMemory] = useState<PersonalizationMemory | null>(null);
  const [onboardingPreferences, setOnboardingPreferences] = useState<OnboardingSeedPreferences | null>(null);
  const [auditLogs, setAuditLogs] = useState<PersonalizationAuditEntry[]>([]);
  const [imdbImports, setImdbImports] = useState<ImdbImportSummary[]>([]);
  const [personalizationSettings, setPersonalizationSettings] = useState<PersonalizationSettings>(DEFAULT_PERSONALIZATION_SETTINGS);
  const [preferences, setPreferences] = useState<UserPreferences>(defaultPreferences);
  const [searchQueries, setSearchQueries] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const profileId = activeProfile?.id;
  const activeProfileIdRef = useRef<string | null | undefined>(profileId);
  const personalizationSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return playbackProgressManager.subscribeSyncStatus(setProgressSyncStatus);
  }, []);

  // Synchronize ref and profile-scoped exposure tracking whenever profileId changes
  useEffect(() => {
    activeProfileIdRef.current = profileId;
    RecommendationExposureTracker.setActiveProfileScope(profileId || user?.id || 'guest');
  }, [profileId, user?.id]);

  const reloadProgress = useCallback(async () => {
    const scope = { userId: user?.id, profileId: profileId || null };
    const loaded = await playbackProgressManager.loadAll(scope);
    if (activeProfileIdRef.current !== profileId) return;
    setAllProgressRecords(loaded.records);
    setContinueWatching(loaded.continueWatching);
    setProgressSyncStatus(loaded.syncStatus);
  }, [user?.id, profileId]);

  const reloadUserData = useCallback(async () => {
    const currentProfileId = profileId;
    activeProfileIdRef.current = currentProfileId;

    // Immediately hydrate scoped local progress and scoped search history synchronously before any awaits
    const immediateProgress = playbackProgressManager.loadAllSync({
      userId: user?.id || null,
      profileId: currentProfileId || null
    });
    setAllProgressRecords(immediateProgress.records);
    setContinueWatching(immediateProgress.continueWatching);
    setProgressSyncStatus(immediateProgress.syncStatus);
    const immediateSearches = readScopedSearchHistory(currentProfileId || null);
    setSearchQueries(immediateSearches);

    // Hydrate remote playback config (Auto-FS global rules, provider priority, 4K records)
    await qualityClassificationService.syncRemote().catch(() => {});
    const platformDefaults = qualityClassificationService.getPlatformSettings();

    if (!currentProfileId) {
      // Guest / Logged out mode: Browser-local Continue Watching & Guest search history + public discovery!
      // Clear member-only remote states so no account data can bleed into guest mode.
      setHistory([]);
      setWatchQueue([]);
      setRatings([]);
      setNotInterested([]);
      setPersonalizationMemory(null);
      setAuditLogs([]);
      setImdbImports([]);

      const [guestProgressLoaded, guestServerSearches] = await Promise.all([
        playbackProgressManager.loadAll({ userId: null, profileId: null }),
        api.getSearchHistory('guest').catch(() => [])
      ]);
      if (activeProfileIdRef.current === currentProfileId) {
        setAllProgressRecords(guestProgressLoaded.records);
        setContinueWatching(guestProgressLoaded.continueWatching);
        setProgressSyncStatus(guestProgressLoaded.syncStatus);
        const mergedGuestSearches = mergeSearchHistories(
          readScopedSearchHistory(null),
          Array.isArray(guestServerSearches) ? guestServerSearches : []
        );
        setSearchQueries(mergedGuestSearches);
        writeScopedSearchHistory(null, mergedGuestSearches);
      }

      try {
        const localMyList = localStorage.getItem('ultrastream_guest_mylist');
        const localFavorites = localStorage.getItem('ultrastream_guest_favorites');
        const localOnboarding = localStorage.getItem('ultrastream_guest_onboarding');
        setMyList(localMyList ? JSON.parse(localMyList) : []);
        setFavorites(localFavorites ? JSON.parse(localFavorites) : []);
        setOnboardingPreferences(localOnboarding ? JSON.parse(localOnboarding) : null);
      } catch {
        setMyList([]);
        setFavorites([]);
        setOnboardingPreferences(null);
      }

      let resolvedGuestPrefs: UserPreferences = {
        ...defaultPreferences,
        autoFullscreenPlayback: platformDefaults.autoFsDefaultForNewUsers
      };
      try {
        const rawGuestPrefs = localStorage.getItem('ultrastream_guest_preferences');
        const parsedGuestPrefs = rawGuestPrefs ? JSON.parse(rawGuestPrefs) : null;
        if (parsedGuestPrefs && typeof parsedGuestPrefs === 'object') {
          resolvedGuestPrefs = { ...resolvedGuestPrefs, ...parsedGuestPrefs };
        }
        const savedAutoFs = localStorage.getItem('ultra_auto_fullscreen');
        if (
          (savedAutoFs === 'true' || savedAutoFs === 'false') &&
          typeof parsedGuestPrefs?.autoFullscreenPlayback !== 'boolean'
        ) {
          resolvedGuestPrefs.autoFullscreenPlayback = savedAutoFs === 'true';
        }
      } catch {
        // ignore storage errors
      }

      setPersonalizationSettings(DEFAULT_PERSONALIZATION_SETTINGS);
      setPreferences(resolvedGuestPrefs);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      // 1. Try to load persistent user data from Supabase normalized tables & local storage
      let dbMyList: MyListItem[] | null = null;
      let dbFavorites: FavoriteItem[] | null = null;
      let dbHistory: WatchHistoryItem[] | null = null;
      let dbQueue: WatchQueueItem[] | null = null;
      let dbRatings: UserRating[] | null = null;
      let dbNotInterested: NotInterestedItem[] | null = null;
      let dbSettings: PersonalizationSettings | null = null;
      let dbMemory: PersonalizationMemory | null = null;
      let dbOnboarding: OnboardingSeedPreferences | null = null;
      let dbPlaybackPrefs: Partial<UserPreferences> | null = null;

      if (user?.id) {
        try {
          if (isSupabaseConfigured) {
            const profileRowFilter = resolveSupabaseProfileFilter({
              profileId: currentProfileId,
              dbUuid: activeProfile?.dbUuid
            });
            const [mlRes, favRes, histRes, queueRes, rateRes, niRes, profRes, ppRes] = await Promise.all([
              supabase.from('my_list').select('*').eq('profile_id', profileId).order('added_at', { ascending: false }).limit(500),
              supabase.from('favorites').select('*').eq('profile_id', profileId).order('added_at', { ascending: false }).limit(500),
              supabase.from('watch_history').select('*').eq('profile_id', profileId).order('watched_at', { ascending: false }).limit(250),
              supabase.from('watch_queue').select('*').eq('profile_id', profileId).order('order_index', { ascending: true }).limit(250),
              supabase.from('ratings').select('*').eq('profile_id', profileId).order('rated_at', { ascending: false }).limit(500),
              supabase.from('not_interested').select('*').eq('profile_id', profileId).order('added_at', { ascending: false }).limit(500),
              profileRowFilter
                ? supabase
                    .from('profiles')
                    .select('playback_preferences')
                    .eq(profileRowFilter.column, profileRowFilter.value)
                    .eq('user_id', user.id)
                    .maybeSingle()
                : Promise.resolve({ data: null, error: null } as any),
              supabase
                .from('personalization_profiles')
                .select('settings, current_taste, long_term_taste, preference_signals, updated_at')
                .eq('profile_id', profileId)
                .maybeSingle()
            ]);

            if (!profRes.error && profRes.data?.playback_preferences && typeof profRes.data.playback_preferences === 'object') {
              dbPlaybackPrefs = profRes.data.playback_preferences as Partial<UserPreferences>;
            }
            if (!ppRes.error && ppRes.data) {
              if (ppRes.data.settings && typeof ppRes.data.settings === 'object') {
                dbSettings = { ...DEFAULT_PERSONALIZATION_SETTINGS, ...ppRes.data.settings };
              }
              if (ppRes.data.current_taste?.onboardingPreferences) {
                dbOnboarding = ppRes.data.current_taste.onboardingPreferences as OnboardingSeedPreferences;
              }
              if (ppRes.data.long_term_taste?.memory && typeof ppRes.data.long_term_taste.memory === 'object') {
                dbMemory = ppRes.data.long_term_taste.memory as PersonalizationMemory;
              }
            }

            if (!mlRes.error && mlRes.data) {
              dbMyList = mlRes.data.map((r: any) => ({
                id: r.id,
                contentId: r.content_id,
                type: r.type,
                title: r.title,
                posterPath: r.poster_path,
                backdropPath: r.backdrop_path,
                releaseDate: r.release_date,
                rating: Number(r.rating || 0),
                genres: r.genres || [],
                addedAt: r.added_at
              }));
            }
            if (!favRes.error && favRes.data) {
              dbFavorites = favRes.data.map((r: any) => ({
                id: r.id,
                contentId: r.content_id,
                type: r.type,
                title: r.title,
                posterPath: r.poster_path,
                backdropPath: r.backdrop_path,
                releaseDate: r.release_date,
                rating: Number(r.rating || 0),
                addedAt: r.added_at
              }));
            }
            if (!histRes.error && histRes.data) {
              dbHistory = histRes.data.map((r: any) => ({
                id: r.id,
                contentId: r.content_id,
                type: r.type,
                title: r.title,
                posterPath: r.poster_path,
                backdropPath: r.backdrop_path,
                seasonNumber: r.season_number,
                episodeNumber: r.episode_number,
                episodeTitle: r.episode_title,
                progressPercentage: Number(r.progress_percentage || 0),
                genres: r.genres || [],
                watchedAt: r.watched_at
              }));
            }
            if (!queueRes.error && queueRes.data) {
              dbQueue = queueRes.data.map((r: any) => ({
                id: r.id,
                contentId: r.content_id,
                type: r.type,
                title: r.title,
                posterPath: r.poster_path,
                backdropPath: r.backdrop_path,
                releaseDate: r.release_date,
                rating: Number(r.rating || 0),
                seasonNumber: r.season_number,
                episodeNumber: r.episode_number,
                episodeTitle: r.episode_title,
                source: r.source || 'manual',
                reason: r.reason,
                order: r.order_index || 0,
                addedAt: r.added_at
              }));
            }
            if (!rateRes.error && rateRes.data) {
              dbRatings = rateRes.data.map((r: any) => ({
                id: r.id,
                contentId: r.content_id,
                type: r.type,
                title: r.title,
                posterPath: r.poster_path,
                backdropPath: r.backdrop_path,
                releaseDate: r.release_date,
                rating: Number(r.rating || 0),
                genres: r.genres || [],
                ratedAt: r.rated_at,
                source: r.source || 'manual'
              }));
            }
            if (!niRes.error && niRes.data) {
              dbNotInterested = niRes.data.map((r: any) => ({
                id: r.id,
                contentId: r.content_id,
                type: r.type,
                title: r.title,
                dismissedAt: r.added_at,
                genres: []
              }));
            }
          }
        } catch (dbErr) {
          console.warn('Supabase profile data query fallback:', dbErr);
        }

        // Check fallback local store if database is not configured
        if (dbMyList === null) dbMyList = localFallbackStore.getItems<MyListItem>('my_list', profileId);
        if (dbFavorites === null) dbFavorites = localFallbackStore.getItems<FavoriteItem>('favorites', profileId);
        if (dbHistory === null) dbHistory = localFallbackStore.getItems<WatchHistoryItem>('watch_history', profileId);
        if (dbQueue === null) dbQueue = localFallbackStore.getItems<WatchQueueItem>('watch_queue', profileId);
        if (dbRatings === null) dbRatings = localFallbackStore.getItems<UserRating>('ratings', profileId);
        if (dbNotInterested === null) dbNotInterested = localFallbackStore.getItems<NotInterestedItem>('not_interested', profileId);
      }

      // Check scoped localStorage personalization snapshot fallback
      try {
        const rawSnap = localStorage.getItem(`ultrastream_personalization_snapshot_${currentProfileId}`);
        if (rawSnap) {
          const parsedSnap = JSON.parse(rawSnap);
          if (!dbSettings && parsedSnap?.settings) {
            dbSettings = { ...DEFAULT_PERSONALIZATION_SETTINGS, ...parsedSnap.settings };
          }
          if (!dbOnboarding && parsedSnap?.onboardingPreferences) {
            dbOnboarding = parsedSnap.onboardingPreferences;
          }
          if (!dbMemory && parsedSnap?.memory) {
            dbMemory = parsedSnap.memory;
          }
        }
      } catch {
        // ignore storage errors
      }

      // 2. Load from the memory-cache Express API
      const [cw, ml, favs, hist, prefs, rates, notInt, pSettings, imdbSummaries, searches, memoryRes, logsRes] = await Promise.all([
        api.getContinueWatching(profileId).catch(() => []),
        api.getMyList(profileId).catch(() => []),
        api.getFavorites(profileId).catch(() => []),
        api.getHistory(profileId).catch(() => []),
        api.getPreferences(profileId).catch(() => defaultPreferences),
        api.getRatings(profileId).catch(() => []),
        api.getNotInterested(profileId).catch(() => []),
        api.getPersonalizationSettings(profileId).catch(() => DEFAULT_PERSONALIZATION_SETTINGS),
        api.getImdbImports(profileId).catch(() => []),
        api.getSearchHistory(profileId).catch(() => []),
        api.getPersonalizationMemory(profileId).catch(() => null),
        api.getPersonalizationAuditLog(profileId).catch(() => [])
      ]);

      if (activeProfileIdRef.current !== currentProfileId) return;

      const resolvedMemory = dbMemory || memoryRes;
      if (resolvedMemory) setPersonalizationMemory(resolvedMemory);
      if (logsRes) setAuditLogs(logsRes);
      setOnboardingPreferences(dbOnboarding || null);

      // 3. Reconcile Supabase / persistent DB with API (Database holds priority)
      const finalMyList = (dbMyList && dbMyList.length > 0) ? dbMyList : ml;
      const finalFavorites = (dbFavorites && dbFavorites.length > 0) ? dbFavorites : favs;
      const finalHistory = (dbHistory && dbHistory.length > 0) ? dbHistory : hist;
      const finalQueue = (dbQueue && dbQueue.length > 0) ? dbQueue : [];
      const finalRatings = (dbRatings && dbRatings.length > 0) ? dbRatings : rates;
      const finalNotInterested = (dbNotInterested && dbNotInterested.length > 0) ? dbNotInterested : notInt;
      // Reconcile playback progress via unified localStorage-first PlaybackProgressManager (+ optional cloud)
      const cloudProgressState = await playbackProgressManager.loadAll({
        userId: user?.id,
        profileId: currentProfileId
      });
      if (activeProfileIdRef.current !== currentProfileId) return;

      // Only merge legacy Express items when local scoped storage does not already hold a record for that key
      const knownKeys = new Set(
        cloudProgressState.records.map((r) =>
          buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber)
        )
      );
      const safeFallbackCw = (cw || []).filter(
        (r) => r && r.tmdbId && !knownKeys.has(buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber))
      );

      const mergedProgressRecords = playbackProgressManager.mergeRecords(
        cloudProgressState.records,
        safeFallbackCw
      );
      const finalProgress = playbackProgressManager.resolveContinueWatching(mergedProgressRecords);
      const finalSettings = dbSettings !== null ? dbSettings : pSettings;

      if (activeProfileIdRef.current !== currentProfileId) return;

      // Reconcile preferences across Supabase profile.playback_preferences, local profile cache, Express API, and admin default for new/unconfigured users
      let localProfilePrefs: Partial<UserPreferences> | null = null;
      try {
        const rawLocalProfilePrefs = localStorage.getItem(`ultrastream_profile_prefs_${currentProfileId}`);
        if (rawLocalProfilePrefs) {
          localProfilePrefs = JSON.parse(rawLocalProfilePrefs);
        }
      } catch {
        // ignore
      }

      const hasExplicitAutoFs =
        typeof dbPlaybackPrefs?.autoFullscreenPlayback === 'boolean' ||
        typeof localProfilePrefs?.autoFullscreenPlayback === 'boolean';

      const mergedPrefs: UserPreferences = {
        ...defaultPreferences,
        autoFullscreenPlayback: platformDefaults.autoFsDefaultForNewUsers,
        ...(prefs || {}),
        ...(localProfilePrefs || {}),
        ...(dbPlaybackPrefs || {})
      };
      if (!hasExplicitAutoFs && typeof prefs?.autoFullscreenPlayback !== 'boolean') {
        mergedPrefs.autoFullscreenPlayback = platformDefaults.autoFsDefaultForNewUsers;
      }

      const scopedLocalSearches = readScopedSearchHistory(currentProfileId);
      const mergedProfileSearches = mergeSearchHistories(
        scopedLocalSearches,
        Array.isArray(searches) ? searches : []
      );
      writeScopedSearchHistory(currentProfileId, mergedProfileSearches);

      setAllProgressRecords(mergedProgressRecords);
      setContinueWatching(finalProgress || []);
      setProgressSyncStatus(cloudProgressState.syncStatus);
      setMyList(finalMyList || []);
      setFavorites(finalFavorites || []);
      setHistory(finalHistory || []);
      setWatchQueue(finalQueue || []);
      setPreferences(mergedPrefs);
      setRatings(finalRatings || []);
      setNotInterested(finalNotInterested || []);
      setPersonalizationSettings(finalSettings || DEFAULT_PERSONALIZATION_SETTINGS);
      setImdbImports(imdbSummaries || []);
      setSearchQueries(mergedProfileSearches);

      // 4. Proactively synchronize memory back to Express in parallel if Express memory was cold
      const syncTasks: Promise<any>[] = [];
      if (dbMyList !== null && ml.length === 0 && dbMyList.length > 0) {
        syncTasks.push(...dbMyList.map((item) => api.addToMyList(item, profileId).catch(() => {})));
      }
      if (dbFavorites !== null && favs.length === 0 && dbFavorites.length > 0) {
        syncTasks.push(...dbFavorites.map((item) => api.toggleFavorite(item, profileId).catch(() => {})));
      }
      if (dbRatings !== null && rates.length === 0 && dbRatings.length > 0) {
        syncTasks.push(...dbRatings.map((item) => api.saveRating(item, profileId).catch(() => {})));
      }
      if (dbNotInterested !== null && notInt.length === 0 && dbNotInterested.length > 0) {
        syncTasks.push(...dbNotInterested.map((item) => api.addNotInterested(item, profileId).catch(() => {})));
      }
      if (dbMemory && (!memoryRes || (memoryRes.positiveSignals?.length || 0) === 0)) {
        syncTasks.push(api.savePersonalizationMemory(dbMemory, profileId).catch(() => {}));
      }
      if (dbSettings) {
        syncTasks.push(api.updatePersonalizationSettings(dbSettings, profileId).catch(() => {}));
      }
      if ((!searches || searches.length === 0) && scopedLocalSearches.length > 0) {
        syncTasks.push(
          ...([...scopedLocalSearches].reverse().map((q) => api.addSearchQuery(q, currentProfileId).catch(() => {})))
        );
      }
      if (syncTasks.length > 0) {
        Promise.all(syncTasks).catch(() => {});
      }
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  }, [profileId, activeProfile?.dbUuid, user?.id]);

  useEffect(() => {
    reloadUserData();
  }, [reloadUserData]);

  // Immediately isolate user state upon logout broadcast while preserving separate guest local progress
  useEffect(() => {
    const handleLogout = () => {
      activeProfileIdRef.current = null;
      playbackProgressManager.purgeAuthenticatedSessionCaches();
      const guestSnapshot = playbackProgressManager.loadAllSync({ userId: null, profileId: null });
      setAllProgressRecords(guestSnapshot.records);
      setContinueWatching(guestSnapshot.continueWatching);
      setProgressSyncStatus(guestSnapshot.syncStatus);
      setMyList([]);
      setFavorites([]);
      setHistory([]);
      setWatchQueue([]);
      setRatings([]);
      setNotInterested([]);
      setPersonalizationMemory(null);
      setOnboardingPreferences(null);
      setAuditLogs([]);
      setImdbImports([]);
      setSearchQueries(readScopedSearchHistory(null));
      setPersonalizationSettings(DEFAULT_PERSONALIZATION_SETTINGS);
      RecommendationExposureTracker.setActiveProfileScope('guest');
      let guestPrefs: UserPreferences = {
        ...defaultPreferences,
        autoFullscreenPlayback: qualityClassificationService.getPlatformSettings().autoFsDefaultForNewUsers
      };
      try {
        const rawGuestPrefs = localStorage.getItem('ultrastream_guest_preferences');
        if (rawGuestPrefs) {
          guestPrefs = { ...guestPrefs, ...JSON.parse(rawGuestPrefs) };
        }
      } catch {
        // ignore
      }
      setPreferences(guestPrefs);
    };

    window.addEventListener('ultra:logout', handleLogout);
    return () => window.removeEventListener('ultra:logout', handleLogout);
  }, []);

  // Compute live Taste Profile from signals across Movies, TV & Anime
  const tasteProfile = useMemo(() => {
    return buildTasteProfile({
      history,
      progress: continueWatching,
      ratings,
      favorites,
      myList,
      notInterested,
      searchQueries,
      settings: personalizationSettings,
      favoriteMovies: activeProfile?.favoriteMovies,
      favoriteSeries: activeProfile?.favoriteSeries,
      favoritePeople: activeProfile?.favoritePeople,
      profileFavoriteGenreIds: activeProfile?.favoriteGenres,
      onboardingPreferences
    });
  }, [history, continueWatching, ratings, favorites, myList, notInterested, searchQueries, personalizationSettings, activeProfile, onboardingPreferences]);

  // Compact personalization context object for Homepage, Discover, Search, Profile, and Fero
  const personalizationContext = useMemo(() => {
    return getPersonalizationContext(tasteProfile);
  }, [tasteProfile]);

  // Helper to log significant personalization events cleanly to Supabase (non-blocking)
  const logPersonalizationEventToSupabase = useCallback(
    (eventType: string, contentId?: number | null, metadata?: Record<string, any>) => {
      if (!profileId || !user?.id || !isValidUuid(user.id) || !isSupabaseConfigured) return;
      Promise.resolve(
        supabase.from('personalization_events').insert({
          id: `pevt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          user_id: user.id,
          profile_id: profileId,
          event_type: eventType,
          content_id: typeof contentId === 'number' && contentId > 0 ? contentId : null,
          metadata: metadata || {},
          created_at: new Date().toISOString()
        })
      ).catch(() => {});
    },
    [profileId, user?.id]
  );

  // Persist compact Personalisation 2.0 snapshot to localStorage + Supabase personalization_profiles
  useEffect(() => {
    if (!profileId || isLoading) return;
    if (personalizationSyncTimerRef.current) {
      clearTimeout(personalizationSyncTimerRef.current);
    }

    personalizationSyncTimerRef.current = setTimeout(() => {
      try {
        localStorage.setItem(
          `ultrastream_personalization_snapshot_${profileId}`,
          JSON.stringify({
            settings: personalizationSettings,
            onboardingPreferences,
            memory: personalizationMemory,
            updatedAt: new Date().toISOString()
          })
        );
      } catch {
        // ignore quota errors
      }

      if (user?.id && isValidUuid(user.id) && isSupabaseConfigured) {
        Promise.resolve(
          supabase.from('personalization_profiles').upsert(
            {
              profile_id: profileId,
              user_id: user.id,
              settings: personalizationSettings,
              current_taste: {
                ...tasteProfile.currentTaste,
                onboardingPreferences: onboardingPreferences || undefined,
                interestClusters: (tasteProfile.interestClusters || []).slice(0, 6),
                weightedLanguages: (tasteProfile.weightedLanguages || []).slice(0, 6),
                formatBreakdown: tasteProfile.formatBreakdown || null,
                totalSignalsCount: tasteProfile.totalSignalsCount
              },
              long_term_taste: {
                ...tasteProfile.longTermInterests,
                favoriteGenres: tasteProfile.favoriteGenres.slice(0, 10),
                dislikedGenres: tasteProfile.dislikedGenres.slice(0, 8),
                memory: personalizationMemory || undefined
              },
              preference_signals: (personalizationMemory?.explicitPreferences || []).slice(0, 50),
              updated_at: new Date().toISOString()
            },
            { onConflict: 'profile_id' }
          )
        ).catch(() => {});
      }
    }, 850);

    return () => {
      if (personalizationSyncTimerRef.current) {
        clearTimeout(personalizationSyncTimerRef.current);
      }
    };
  }, [profileId, user?.id, isLoading, personalizationSettings, onboardingPreferences, personalizationMemory, tasteProfile]);

  // Document theme class (html.light / html.dark) & data-theme are managed authoritatively by ThemeContext.tsx

  // Background async dispatcher for Personalization 2.0 AI events
  const dispatchPersonalizationEvent = useCallback(
    (event: Omit<PersonalizationEvent, 'id' | 'timestamp' | 'profileId'>) => {
      const fullEvent: PersonalizationEvent = {
        id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        profileId: profileId || 'default',
        timestamp: new Date().toISOString(),
        ...event
      };
      logPersonalizationEventToSupabase(fullEvent.type, fullEvent.contentId, fullEvent.metadata);
      api
        .sendPersonalizationEvent(fullEvent)
        .then((res) => {
          if (res?.memory) {
            setPersonalizationMemory(res.memory);
          }
        })
        .catch((err) => {
          console.warn('[UserDataContext] Background personalization event error:', err);
        });
    },
    [profileId, logPersonalizationEventToSupabase]
  );

  const isInWatchQueue = useCallback(
    (contentId: number, type?: 'movie' | 'tv') =>
      watchQueue.some((i) => i && i.contentId === contentId && (!type || i.type === type)),
    [watchQueue]
  );

  const addToWatchQueue = useCallback(
    async (item: ContentItem) => {
      const tempItem: WatchQueueItem = {
        id: `queue_${item.type}_${item.id}_${Date.now()}`,
        contentId: item.id,
        type: item.type,
        title: item.title,
        posterPath: item.posterPath,
        backdropPath: item.backdropPath,
        releaseDate: item.releaseDate || '',
        rating: item.rating || 0,
        addedAt: new Date().toISOString(),
        order: watchQueue.length
      };

      let alreadyExists = false;
      setWatchQueue((prev) => {
        if (prev.some((i) => i && i.contentId === item.id && i.type === item.type)) {
          alreadyExists = true;
          return prev;
        }
        const updated = [...prev, tempItem];
        if (!profileId) {
          localStorage.setItem('ultrastream_guest_watchqueue', JSON.stringify(updated));
        } else if (user?.id) {
          localFallbackStore.setItems('watch_queue', profileId, updated);
          if (isSupabaseConfigured && isValidUuid(user.id)) {
            Promise.resolve(
              supabase.from('watch_queue').upsert(
                {
                  id: tempItem.id,
                  user_id: user.id,
                  profile_id: profileId,
                  content_id: item.id,
                  type: item.type,
                  title: item.title,
                  poster_path: item.posterPath,
                  backdrop_path: item.backdropPath,
                  release_date: item.releaseDate || null,
                  rating: item.rating || 0,
                  season_number: item.type === 'tv' ? ((item as any).seasonNumber ?? 0) : 0,
                  episode_number: item.type === 'tv' ? ((item as any).episodeNumber ?? 0) : 0,
                  episode_title: (item as any).episodeTitle || null,
                  order_index: watchQueue.length,
                  added_at: new Date().toISOString()
                },
                { onConflict: 'profile_id,content_id,type,season_number,episode_number' }
              )
            ).catch(err => console.warn('Supabase queue upsert:', err));
          }
        }
        return updated;
      });

      if (alreadyExists) {
        showToast(`"${item.title}" is already in your Watch Queue`, 'info');
        return;
      }
      showToast(`Added "${item.title}" to Watch Queue`, 'success');
    },
    [watchQueue.length, profileId, user?.id, showToast]
  );

  const removeFromWatchQueue = useCallback(
    async (contentId: number, type: 'movie' | 'tv') => {
      setWatchQueue((prev) => {
        const updated = prev.filter((i) => i && !(i.contentId === contentId && i.type === type));
        if (!profileId) {
          localStorage.setItem('ultrastream_guest_watchqueue', JSON.stringify(updated));
        } else if (user?.id) {
          localFallbackStore.setItems('watch_queue', profileId, updated);
          if (isSupabaseConfigured) {
            Promise.resolve(
              supabase.from('watch_queue').delete().match({ profile_id: profileId, content_id: contentId, type })
            ).catch(() => {});
          }
        }
        return updated;
      });
      showToast('Removed from Watch Queue', 'info');
    },
    [profileId, user?.id, showToast]
  );

  const reorderWatchQueue = useCallback(
    async (sourceIndex: number, destinationIndex: number) => {
      setWatchQueue((prev) => {
        const result = Array.from(prev);
        const [removed] = result.splice(sourceIndex, 1);
        result.splice(destinationIndex, 0, removed);
        const updated = result.map((item, idx) => ({ ...item, order: idx }));
        if (!profileId) {
          localStorage.setItem('ultrastream_guest_watchqueue', JSON.stringify(updated));
        } else if (user?.id) {
          localFallbackStore.setItems('watch_queue', profileId, updated);
        }
        return updated;
      });
    },
    [profileId, user?.id]
  );

  const clearWatchQueue = useCallback(
    async () => {
      setWatchQueue([]);
      if (!profileId) {
        localStorage.removeItem('ultrastream_guest_watchqueue');
      } else if (user?.id) {
        localFallbackStore.setItems('watch_queue', profileId, []);
        if (isSupabaseConfigured) {
          Promise.resolve(supabase.from('watch_queue').delete().eq('profile_id', profileId)).catch(() => {});
        }
      }
      showToast('Watch Queue cleared', 'info');
    },
    [profileId, user?.id, showToast]
  );

  const toContentKey = (contentId: number, type: 'movie' | 'tv') => `${type}:${contentId}`;

  const myListSet = useMemo(
    () => new Set((myList || []).filter(Boolean).map((i) => toContentKey(i.contentId, i.type))),
    [myList]
  );
  const favoritesSet = useMemo(
    () => new Set((favorites || []).filter(Boolean).map((i) => toContentKey(i.contentId, i.type))),
    [favorites]
  );
  const notInterestedSet = useMemo(
    () => new Set((notInterested || []).filter(Boolean).map((i) => toContentKey(i.contentId, i.type))),
    [notInterested]
  );
  const ratingsMap = useMemo(
    () => new Map((ratings || []).filter(Boolean).map((r) => [toContentKey(r.contentId, r.type), r.rating])),
    [ratings]
  );

  const isInMyList = useCallback(
    (contentId: number, type: 'movie' | 'tv') => myListSet.has(toContentKey(contentId, type)),
    [myListSet]
  );

  const isFavorite = useCallback(
    (contentId: number, type: 'movie' | 'tv') => favoritesSet.has(toContentKey(contentId, type)),
    [favoritesSet]
  );

  const isNotInterested = useCallback(
    (contentId: number, type: 'movie' | 'tv') => notInterestedSet.has(toContentKey(contentId, type)),
    [notInterestedSet]
  );

  const getUserRating = useCallback(
    (contentId: number, type: 'movie' | 'tv') => ratingsMap.get(toContentKey(contentId, type)),
    [ratingsMap]
  );


  const addToMyList = useCallback(async (item: ContentItem) => {
    const tempId = `temp_${item.type}_${item.id}`;
    const tempItem: MyListItem = {
      id: tempId,
      contentId: item.id,
      type: item.type,
      title: item.title,
      posterPath: item.posterPath,
      backdropPath: item.backdropPath,
      releaseDate: item.releaseDate || '',
      rating: item.rating || 0,
      genres: item.genres || [],
      addedAt: new Date().toISOString()
    };

    let alreadyExists = false;
    setMyList((prev) => {
      if (prev.some((i) => i && i.contentId === item.id && i.type === item.type)) {
        alreadyExists = true;
        return prev;
      }
      const updated = [tempItem, ...prev];
      if (!profileId) {
        localStorage.setItem('ultrastream_guest_mylist', JSON.stringify(updated));
      }
      return updated;
    });

    if (alreadyExists) return;
    showToast(`Added "${item.title}" to My List`, 'success');

    // Trigger update in Personalization Engine immediately!
    dispatchMyListUpdateEvent('add', tempItem);

    // Dispatch Personalization 2.0 AI event asynchronously
    dispatchPersonalizationEvent({
      type: 'watchlist_added',
      contentId: item.id,
      contentItem: item,
      metadata: {
        title: item.title,
        type: item.type,
        rating: item.rating,
        genres: item.genres?.map((g) => g.name)
      }
    });

    if (!profileId) {
      return;
    }

    try {
      const created = await api.addToMyList({
        contentId: item.id,
        type: item.type,
        title: item.title,
        posterPath: item.posterPath,
        backdropPath: item.backdropPath,
        releaseDate: item.releaseDate || '',
        rating: item.rating || 0,
        genres: item.genres || []
      }, profileId);

      setMyList((prev) => {
        const updated = prev.map((i) => (i.id === tempId ? created : i));
        if (user?.id) {
          localFallbackStore.setItems('my_list', profileId, updated);
          if (isSupabaseConfigured && isValidUuid(user.id)) {
            Promise.resolve(
              supabase.from('my_list').upsert(
                {
                  id: created.id || `list_${item.type}_${item.id}`,
                  user_id: user.id,
                  profile_id: profileId,
                  content_id: item.id,
                  type: item.type,
                  title: item.title,
                  poster_path: item.posterPath,
                  backdrop_path: item.backdropPath,
                  release_date: item.releaseDate || null,
                  rating: item.rating || 0,
                  genres: item.genres || [],
                  added_at: new Date().toISOString()
                },
                { onConflict: 'profile_id,content_id,type' }
              )
            ).catch(err => console.warn('Supabase my_list upsert:', err));
          }
        }
        return updated;
      });
    } catch {
      // Fallback: convert temp item to normal item and keep in state
      const fallbackItem = { ...tempItem, id: `list_${item.type}_${item.id}` };
      setMyList((prev) => {
        const updated = prev.map((i) => (i.id === tempId ? fallbackItem : i));
        if (user?.id) {
          localFallbackStore.setItems('my_list', profileId, updated);
        }
        return updated;
      });
    }
  }, [profileId, user?.id, showToast]);

  const removeFromMyList = useCallback(async (contentId: number, type: 'movie' | 'tv') => {
    let previous: MyListItem[] = [];
    setMyList((prev) => {
      previous = prev;
      const updated = prev.filter((i) => i && !(i.contentId === contentId && i.type === type));
      if (!profileId) {
        localStorage.setItem('ultrastream_guest_mylist', JSON.stringify(updated));
      } else if (user?.id) {
        localFallbackStore.setItems('my_list', profileId, updated);
      }
      return updated;
    });
    showToast('Removed from My List', 'info');

    // Trigger update in Personalization Engine immediately!
    dispatchMyListUpdateEvent('remove', { contentId });

    // Dispatch Personalization 2.0 AI event asynchronously
    dispatchPersonalizationEvent({
      type: 'watchlist_removed',
      contentId
    });

    if (!profileId) return;

    try {
      await api.removeFromMyList(contentId, profileId, type);
      if (user?.id && isSupabaseConfigured) {
        Promise.resolve(
          supabase.from('my_list').delete().match({ profile_id: profileId, content_id: contentId, type })
        ).catch(() => {});
      }
    } catch {
      setMyList(previous);
      showToast('Failed to remove item', 'error');
    }
  }, [profileId, user?.id, showToast]);

  const toggleFavorite = useCallback(async (item: ContentItem) => {
    if (!profileId) {
      showToast('Please sign in or sign up to add titles to Favorites.', 'info');
      return;
    }
    let isCurrentlyFav = false;
    let previousFavs: FavoriteItem[] = [];

    setFavorites((prev) => {
      previousFavs = prev;
      isCurrentlyFav = prev.some((f) => f && f.contentId === item.id && f.type === item.type);
      if (isCurrentlyFav) {
        const updated = prev.filter((f) => f && !(f.contentId === item.id && f.type === item.type));
        if (user?.id) {
          localFallbackStore.setItems('favorites', profileId, updated);
          if (isSupabaseConfigured) {
            Promise.resolve(
              supabase.from('favorites').delete().match({ profile_id: profileId, content_id: item.id, type: item.type })
            ).catch(() => {});
          }
        }
        return updated;
      } else {
        const tempFav: FavoriteItem = {
          id: `temp_fav_${item.type}_${item.id}`,
          contentId: item.id,
          type: item.type,
          title: item.title,
          posterPath: item.posterPath,
          backdropPath: item.backdropPath,
          releaseDate: item.releaseDate,
          rating: item.rating,
          addedAt: new Date().toISOString()
        };
        const updated = [tempFav, ...prev];
        if (user?.id) {
          localFallbackStore.setItems('favorites', profileId, updated);
          if (isSupabaseConfigured && isValidUuid(user.id)) {
            Promise.resolve(
              supabase.from('favorites').upsert(
                {
                  id: `fav_${item.type}_${item.id}`,
                  user_id: user.id,
                  profile_id: profileId,
                  content_id: item.id,
                  type: item.type,
                  title: item.title,
                  poster_path: item.posterPath,
                  backdrop_path: item.backdropPath,
                  release_date: item.releaseDate || null,
                  rating: item.rating || 0,
                  added_at: new Date().toISOString()
                },
                { onConflict: 'profile_id,content_id,type' }
              )
            ).catch(() => {});
          }
        }
        return updated;
      }
    });

    if (isCurrentlyFav) {
      showToast(`Removed "${item.title}" from Favorites`, 'info');
      dispatchPersonalizationEvent({
        type: 'favorite_removed',
        contentId: item.id,
        contentItem: item
      });
    } else {
      showToast(`Added "${item.title}" to Favorites`, 'success');
      dispatchPersonalizationEvent({
        type: 'favorite_added',
        contentId: item.id,
        contentItem: item,
        metadata: {
          title: item.title,
          type: item.type,
          rating: item.rating,
          genres: item.genres?.map((g) => g.name)
        }
      });
    }

    try {
      await api.toggleFavorite({
        contentId: item.id,
        type: item.type,
        title: item.title,
        posterPath: item.posterPath,
        backdropPath: item.backdropPath,
        releaseDate: item.releaseDate,
        rating: item.rating
      }, profileId);
    } catch {
      setFavorites(previousFavs);
      showToast('Failed to update favorites', 'error');
    }
  }, [profileId, user?.id, showToast]);

  // Rate a Content Item (1-10 or 1-5 star converted)
  const rateContent = useCallback(async (item: ContentItem, ratingVal: number) => {
    if (!profileId) {
      showToast('Please sign in to rate titles and build your Taste Profile.', 'info');
      return;
    }

    const newRating: UserRating = {
      id: `rating_${item.type}_${item.id}_${Date.now()}`,
      contentId: item.id,
      type: item.type,
      title: item.title,
      posterPath: item.posterPath,
      backdropPath: item.backdropPath,
      releaseDate: item.releaseDate,
      rating: ratingVal,
      genres: item.genres,
      ratedAt: new Date().toISOString(),
      source: 'ultra_plus'
    };

    setRatings((prev) => {
      const filtered = prev.filter((r) => r && !(r.contentId === item.id && r.type === item.type));
      const updated = [newRating, ...filtered];
      if (user?.id) {
        localFallbackStore.setItems('ratings', profileId, updated);
        if (isSupabaseConfigured && isValidUuid(user.id)) {
          Promise.resolve(
            supabase.from('ratings').upsert(
              {
                id: newRating.id,
                user_id: user.id,
                profile_id: profileId,
                content_id: item.id,
                type: item.type,
                title: item.title,
                poster_path: item.posterPath,
                backdrop_path: item.backdropPath,
                release_date: item.releaseDate || null,
                rating: ratingVal,
                genres: item.genres || [],
                source: 'ultra_plus',
                rated_at: new Date().toISOString()
              },
              { onConflict: 'profile_id,content_id,type' }
            )
          ).catch(() => {});
        }
      }
      return updated;
    });

    showToast(`Rated "${item.title}" ${ratingVal}/10. Taste profile updated!`, 'success');

    // Dispatch Personalization 2.0 AI event asynchronously
    dispatchPersonalizationEvent({
      type: ratingVal >= 8 ? 'high_rating' : ratingVal <= 4 ? 'low_rating' : 'movie_completed',
      contentId: item.id,
      contentItem: item,
      rating: ratingVal,
      metadata: {
        title: item.title,
        type: item.type,
        rating: ratingVal,
        genres: item.genres?.map((g) => g.name)
      }
    });

    try {
      await api.saveRating(newRating, profileId);
    } catch {
      showToast('Failed to save rating', 'error');
    }
  }, [profileId, user?.id, showToast, dispatchPersonalizationEvent]);

  const deleteRating = useCallback(async (contentId: number, type: 'movie' | 'tv') => {
    if (!profileId) return;
    setRatings((prev) => {
      const updated = prev.filter((r) => r && !(r.contentId === contentId && r.type === type));
      if (user?.id) {
        localFallbackStore.setItems('ratings', profileId, updated);
        if (isSupabaseConfigured) {
          Promise.resolve(
            supabase.from('ratings').delete().match({ profile_id: profileId, content_id: contentId, type })
          ).catch(() => {});
        }
      }
      return updated;
    });
    showToast('Rating removed', 'info');

    try {
      await api.deleteRating(contentId, profileId, type);
    } catch {
      showToast('Failed to delete rating', 'error');
    }
  }, [profileId, user?.id, showToast]);

  // Mark as Not Interested
  const markNotInterested = useCallback(async (item: ContentItem) => {
    if (!profileId) {
      showToast('Signed in accounts can hide titles from recommendations.', 'info');
      return;
    }

    const notIntItem: NotInterestedItem = {
      id: `not_int_${item.type}_${item.id}_${Date.now()}`,
      contentId: item.id,
      type: item.type,
      title: item.title,
      dismissedAt: new Date().toISOString(),
      genres: item.genres?.filter(Boolean).map((g) => g.id) || item.genreIds || []
    };

    setNotInterested((prev) => {
      const updated = [notIntItem, ...prev.filter((n) => n && !(n.contentId === item.id && n.type === item.type))];
      if (user?.id) {
        localFallbackStore.setItems('not_interested', profileId, updated);
        if (isValidUuid(user.id) && isSupabaseConfigured) {
          Promise.resolve(
            supabase.from('not_interested').upsert(
              {
                id: notIntItem.id,
                user_id: user.id,
                profile_id: profileId,
                content_id: item.id,
                type: item.type,
                title: item.title,
                added_at: notIntItem.dismissedAt
              },
              { onConflict: 'profile_id,content_id,type' }
            )
          ).catch(() => {});
        }
      }
      return updated;
    });
    showToast(`Marked "${item.title}" as Not Interested. We'll tune your feed.`, 'info');

    // Dispatch Personalization 2.0 AI event asynchronously
    dispatchPersonalizationEvent({
      type: 'not_interested',
      contentId: item.id,
      contentItem: item,
      metadata: {
        title: item.title,
        type: item.type,
        genres: item.genres?.map((g) => g.name)
      }
    });

    try {
      await api.addNotInterested(notIntItem, profileId);
    } catch {
      // ignore
    }
  }, [profileId, user?.id, showToast, dispatchPersonalizationEvent]);

  const removeNotInterested = useCallback(async (contentId: number, type: 'movie' | 'tv') => {
    if (!profileId) return;
    setNotInterested((prev) => {
      const updated = prev.filter((n) => n && !(n.contentId === contentId && n.type === type));
      if (user?.id) {
        localFallbackStore.setItems('not_interested', profileId, updated);
        if (isValidUuid(user.id) && isSupabaseConfigured) {
          Promise.resolve(
            supabase.from('not_interested').delete().match({ profile_id: profileId, content_id: contentId, type })
          ).catch(() => {});
        }
      }
      return updated;
    });
    try {
      await api.removeNotInterested(contentId, profileId, type);
    } catch {
      // ignore
    }
  }, [profileId, user?.id]);

  const addSearchQuery = useCallback(
    (rawQuery: string) => {
      const clean = (rawQuery || '').trim();
      if (clean.length < 2) return;
      const targetProfileId = activeProfileIdRef.current ?? profileId ?? null;
      const scopeArg = targetProfileId || 'guest';

      setSearchQueries((prev) => {
        if ((activeProfileIdRef.current ?? null) !== (targetProfileId ?? null)) return prev;
        const next = [clean, ...prev.filter((q) => q.toLowerCase() !== clean.toLowerCase())].slice(0, 12);
        writeScopedSearchHistory(targetProfileId, next);
        return next;
      });

      api.addSearchQuery(clean, scopeArg).catch(() => {});
    },
    [profileId]
  );

  const clearSearchHistory = useCallback(() => {
    const targetProfileId = activeProfileIdRef.current ?? profileId ?? null;
    const scopeArg = targetProfileId || 'guest';

    setSearchQueries([]);
    writeScopedSearchHistory(targetProfileId, []);
    api.clearSearchHistory(scopeArg).catch(() => {});
  }, [profileId]);

  const historyRef = useRef(history);
  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  const saveProgress = useCallback(async (progress: WatchProgress) => {
    const scope = { userId: user?.id || null, profileId: profileId || null };
    // Synchronous commit to scoped localStorage first so unload/pagehide/refresh never drops updates
    const syncResult = playbackProgressManager.saveProgressSync(progress, scope);
    if (!syncResult.saved) return;

    setAllProgressRecords((prev) => {
      const merged = playbackProgressManager.mergeRecords(prev, [syncResult.saved!]);
      setContinueWatching(playbackProgressManager.resolveContinueWatching(merged));
      return merged;
    });

    const result = await playbackProgressManager.saveProgress(progress, scope);
    const saved = result.saved || syncResult.saved;

    setAllProgressRecords((prev) => {
      const merged = playbackProgressManager.mergeRecords(prev, [saved]);
      setContinueWatching(playbackProgressManager.resolveContinueWatching(merged));
      return merged;
    });

    // If member is signed in and completed or high percentage, fire Personalization 2.0 event asynchronously
    if (profileId && (saved.completed || saved.percentage >= 90)) {
      const isRewatch = historyRef.current.some((h) => h.contentId === saved.contentId);
      dispatchPersonalizationEvent({
        type: isRewatch ? 'movie_rewatched' : saved.seasonNumber ? 'series_completed' : 'movie_completed',
        contentId: saved.contentId,
        metadata: {
          title: saved.title,
          percentage: saved.percentage,
          seasonNumber: saved.seasonNumber,
          episodeNumber: saved.episodeNumber
        }
      });
    }

    if (profileId) {
      api.saveProgress(saved, profileId).catch(() => {});
    }
  }, [user?.id, profileId, dispatchPersonalizationEvent]);

  const restartProgress = useCallback(async (params: {
    tmdbId: number;
    type: 'movie' | 'tv';
    title: string;
    posterPath?: string | null;
    backdropPath?: string | null;
    releaseDate?: string;
    seasonNumber?: number;
    episodeNumber?: number;
    episodeTitle?: string;
    duration?: number;
    providerId?: string;
  }) => {
    const scope = { userId: user?.id || null, profileId: profileId || null };
    const res = await playbackProgressManager.restartTitleProgress(params, scope);
    if (!res.saved) return;
    const saved = res.saved;

    setAllProgressRecords((prev) => {
      const key = buildProgressKey(saved.tmdbId, saved.type, saved.seasonNumber, saved.episodeNumber);
      const next = [
        saved,
        ...prev.filter(
          (p) => buildProgressKey(p.tmdbId, p.type, p.seasonNumber, p.episodeNumber) !== key
        )
      ];
      setContinueWatching(playbackProgressManager.resolveContinueWatching(next));
      return next;
    });

    if (profileId) {
      api.saveProgress(saved, profileId).catch(() => {});
    }
  }, [user?.id, profileId]);

  const removeProgress = useCallback(async (contentId: number, type: 'movie' | 'tv', season?: number, episode?: number) => {
    const scope = { userId: user?.id || null, profileId: profileId || null };
    const targetKey = buildProgressKey(contentId, type, season, episode);

    setAllProgressRecords((prev) => {
      const next = prev.map((p) => {
        if (buildProgressKey(p.tmdbId, p.type, p.seasonNumber, p.episodeNumber) === targetKey) {
          return { ...p, hiddenFromContinueWatching: true, updatedAt: new Date().toISOString() };
        }
        return p;
      });
      setContinueWatching(playbackProgressManager.resolveContinueWatching(next));
      return next;
    });

    await playbackProgressManager.dismissFromContinueWatching(contentId, type, season, episode, scope);
    if (profileId) {
      api.removeProgress(contentId, type, season, episode, profileId).catch(() => {});
    }
    showToast('Removed from Continue Watching', 'info');
  }, [user?.id, profileId, showToast]);

  const clearContinueWatching = useCallback(async () => {
    const scope = { userId: user?.id || null, profileId: profileId || null };
    setAllProgressRecords((prev) =>
      prev.map((p) => ({ ...p, hiddenFromContinueWatching: true }))
    );
    setContinueWatching([]);

    await playbackProgressManager.clearContinueWatching(scope);
    if (profileId) {
      api.clearContinueWatching(profileId).catch(() => {});
    }
    showToast('Continue Watching list cleared', 'info');
  }, [user?.id, profileId, showToast]);

  const getTitleProgress = useCallback(
    (tmdbId: number, contentType: 'movie' | 'tv'): TitleResumeAction => {
      return playbackProgressManager.resolveTitleAction(allProgressRecords, contentType, tmdbId);
    },
    [allProgressRecords]
  );

  const getEpisodeProgress = useCallback(
    (tmdbId: number, seasonNum: number, episodeNum: number): WatchProgress | null => {
      return playbackProgressManager.findEpisodeProgress(allProgressRecords, tmdbId, seasonNum, episodeNum);
    },
    [allProgressRecords]
  );

  const removeHistoryItem = useCallback(
    async (historyId: string, contentId?: number, type?: 'movie' | 'tv') => {
      if (!profileId) return;
      setHistory((prev) => {
        const updated = prev.filter((item) => item.id !== historyId);
        if (user?.id) {
          localFallbackStore.setItems('watch_history', profileId, updated);
        }
        return updated;
      });
      if (user?.id && isSupabaseConfigured && isValidUuid(user.id)) {
        const query = supabase.from('watch_history').delete().eq('profile_id', profileId);
        if (historyId && !historyId.startsWith('prog_') && !historyId.startsWith('hist_local_')) {
          Promise.resolve(query.eq('id', historyId)).catch(() => {});
        } else if (contentId && type) {
          Promise.resolve(query.eq('content_id', contentId).eq('type', type)).catch(() => {});
        }
      }
      try {
        await api.deleteHistoryItem(historyId, profileId);
      } catch {
        // non-blocking
      }
      showToast('Entry removed from watch history', 'info');
    },
    [profileId, user?.id, showToast]
  );

  const clearHistory = useCallback(async () => {
    if (!profileId) return;
    setHistory([]);
    if (user?.id) {
      localFallbackStore.setItems('watch_history', profileId, []);
      if (isSupabaseConfigured && isValidUuid(user.id)) {
        Promise.resolve(supabase.from('watch_history').delete().eq('profile_id', profileId)).catch(() => {});
      }
    }
    try {
      await api.clearHistory(profileId);
      showToast('Watch history cleared', 'info');
    } catch {
      showToast('Watch history cleared locally', 'info');
    }
  }, [profileId, user?.id, showToast]);

  const updatePreferences = useCallback(async (prefs: Partial<UserPreferences>) => {
    if (!profileId) {
      setPreferences((prev) => {
        const next = { ...prev, ...prefs };
        try {
          localStorage.setItem('ultrastream_guest_preferences', JSON.stringify(next));
          if (typeof prefs.autoFullscreenPlayback === 'boolean') {
            localStorage.setItem('ultra_auto_fullscreen', prefs.autoFullscreenPlayback ? 'true' : 'false');
          }
        } catch {
          // ignore
        }
        return next;
      });
      showToast('Preferences updated locally', 'success');
      return;
    }

    let nextSnapshot: UserPreferences = { ...preferences, ...prefs };
    setPreferences((prev) => {
      nextSnapshot = { ...prev, ...prefs };
      try {
        localStorage.setItem(`ultrastream_profile_prefs_${profileId}`, JSON.stringify(nextSnapshot));
        if (typeof prefs.autoFullscreenPlayback === 'boolean') {
          localStorage.setItem('ultra_auto_fullscreen', prefs.autoFullscreenPlayback ? 'true' : 'false');
        }
      } catch {
        // ignore
      }
      return nextSnapshot;
    });
    showToast('Preferences updated', 'success');

    try {
      await api.updatePreferences(prefs, profileId);
      const profileRowFilter = resolveSupabaseProfileFilter({
        profileId,
        dbUuid: activeProfile?.dbUuid
      });
      if (user?.id && isSupabaseConfigured && profileRowFilter) {
        await supabase
          .from('profiles')
          .update({
            playback_preferences: nextSnapshot,
            updated_at: new Date().toISOString()
          })
          .eq(profileRowFilter.column, profileRowFilter.value)
          .eq('user_id', user.id);
      }
    } catch {
      // rollback
      reloadUserData();
    }
  }, [profileId, activeProfile?.dbUuid, user?.id, preferences, showToast, reloadUserData]);

  const updatePersonalizationSettings = useCallback(async (settings: Partial<PersonalizationSettings>) => {
    if (!profileId) return;
    setPersonalizationSettings((prev) => ({ ...prev, ...settings }));
    showToast('Personalization preferences updated', 'success');
    logPersonalizationEventToSupabase('settings_updated', null, settings as Record<string, any>);
    try {
      await api.updatePersonalizationSettings(settings, profileId);
    } catch {
      // Snapshot effect still persists locally and to Supabase personalization_profiles
    }
  }, [profileId, showToast, logPersonalizationEventToSupabase]);

  const saveOnboardingPreferences = useCallback(async (prefs: OnboardingSeedPreferences) => {
    const isDraft = Boolean(prefs.progressStep !== undefined && !prefs.completedAt && !prefs.skippedAt);
    const cleanPrefs: OnboardingSeedPreferences = {
      version: prefs.version ?? 2,
      progressStep: prefs.progressStep,
      genreIds: Array.from(new Set(prefs.genreIds || [])).slice(0, 14),
      decades: Array.from(new Set(prefs.decades || [])).slice(0, 8),
      includeAnime: Boolean(
        prefs.includeAnime ||
          prefs.animeMovies?.length ||
          prefs.animeSeries?.length ||
          prefs.animeFranchises?.length ||
          prefs.animeGenres?.length
      ),
      animeMovies: (prefs.animeMovies || []).slice(0, 12),
      animeSeries: (prefs.animeSeries || []).slice(0, 12),
      animeFranchises: (prefs.animeFranchises || []).slice(0, 12),
      animeGenres: Array.from(new Set(prefs.animeGenres || [])).slice(0, 12),
      formatPreference: prefs.formatPreference || 'balanced',
      preferredFormats: Array.from(new Set(prefs.preferredFormats || [])),
      preferredLanguages: Array.from(new Set(prefs.preferredLanguages || [])).slice(0, 8),
      favoriteMovies: (prefs.favoriteMovies || []).slice(0, 12),
      favoriteSeries: (prefs.favoriteSeries || []).slice(0, 12),
      favoriteActors: (prefs.favoriteActors || []).slice(0, 12),
      favoriteDirectors: (prefs.favoriteDirectors || []).slice(0, 10),
      favoriteFranchises: (prefs.favoriteFranchises || []).slice(0, 12),
      contentInterests: Array.from(new Set(prefs.contentInterests || [])).slice(0, 12),
      discoveryTuners: prefs.discoveryTuners,
      skippedAt: prefs.skippedAt,
      completedAt: prefs.skippedAt
        ? prefs.completedAt
        : isDraft
        ? undefined
        : prefs.completedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    setOnboardingPreferences(cleanPrefs);

    if (!profileId) {
      try {
        localStorage.setItem('ultrastream_guest_onboarding', JSON.stringify(cleanPrefs));
      } catch {
        // ignore
      }
      if (!cleanPrefs.skippedAt && !isDraft) {
        showToast('Taste preferences calibrated! Customizing your ULTRA+ homepage.', 'success');
      }
      return;
    }

    if (updateActiveProfile && !cleanPrefs.skippedAt && !isDraft) {
      const favoritePeople = [
        ...(cleanPrefs.favoriteActors || []).map((a) => ({
          id: a.id,
          name: a.name,
          profilePath: a.profilePath || null,
          role: 'actor' as const
        })),
        ...(cleanPrefs.favoriteDirectors || []).map((d) => ({
          id: d.id,
          name: d.name,
          profilePath: d.profilePath || null,
          role: 'director' as const
        }))
      ];
      updateActiveProfile({
        ...(cleanPrefs.genreIds.length > 0 ? { favoriteGenres: cleanPrefs.genreIds } : {}),
        ...(cleanPrefs.favoriteMovies?.length ? { favoriteMovies: cleanPrefs.favoriteMovies } : {}),
        ...(cleanPrefs.favoriteSeries?.length ? { favoriteSeries: cleanPrefs.favoriteSeries } : {}),
        ...(favoritePeople.length > 0 ? { favoritePeople } : {}),
        ...(cleanPrefs.favoriteFranchises?.length ? { favoriteFranchises: cleanPrefs.favoriteFranchises } : {}),
        ...(cleanPrefs.preferredLanguages?.length ? { preferredLanguages: cleanPrefs.preferredLanguages } : {})
      }).catch(() => {});
    }

    if (!isDraft) {
      logPersonalizationEventToSupabase(
        cleanPrefs.skippedAt ? 'onboarding_skipped' : 'onboarding_completed',
        null,
        cleanPrefs
      );
      if (!cleanPrefs.skippedAt) {
        showToast('Taste preferences calibrated! Updating your ULTRA+ discovery feeds.', 'success');
      }
    }
  }, [profileId, updateActiveProfile, logPersonalizationEventToSupabase, showToast]);

  const resetPersonalization = useCallback(async () => {
    if (!profileId) return;
    setPersonalizationSettings(DEFAULT_PERSONALIZATION_SETTINGS);
    setNotInterested([]);
    setOnboardingPreferences(null);
    RecommendationExposureTracker.clearAllHistory();
    try {
      localStorage.removeItem(`ultrastream_personalization_snapshot_${profileId}`);
    } catch {
      // ignore
    }
    if (user?.id) {
      localFallbackStore.setItems('not_interested', profileId, []);
      if (isValidUuid(user.id) && isSupabaseConfigured) {
        Promise.resolve(supabase.from('not_interested').delete().eq('profile_id', profileId)).catch(() => {});
      }
    }
    logPersonalizationEventToSupabase('personalization_reset', null, {});
    showToast('Learned preference layer reset. Watch history, ratings, and saved lists remain intact.', 'info');
    try {
      await Promise.all([
        api.updatePersonalizationSettings(DEFAULT_PERSONALIZATION_SETTINGS, profileId),
        api.resetLearnedPreferences(profileId).then((res) => {
          if (res) setPersonalizationMemory(res);
        })
      ]);
    } catch {
      // ignore server transient failure when local/supabase reset succeeded
    }
  }, [profileId, user?.id, logPersonalizationEventToSupabase, showToast]);

  const submitExplicitPreference = useCallback(
    async (statement: string) => {
      if (!statement.trim()) return;
      try {
        const res = await api.submitExplicitTasteStatement(statement, profileId);
        if (res?.memory) {
          setPersonalizationMemory(res.memory);
          logPersonalizationEventToSupabase('explicit_preference', null, { statement });
          showToast('Personal taste preferences refined by AI.', 'success');
        }
      } catch {
        showToast('Could not analyze preference statement', 'error');
      }
    },
    [profileId, logPersonalizationEventToSupabase, showToast]
  );

  const reportRecommendationOutcome = useCallback(
    async (outcome: RecommendationOutcome) => {
      logPersonalizationEventToSupabase(`outcome_${outcome.action}`, outcome.contentId, {
        type: outcome.type,
        surface: outcome.surface
      });
      try {
        const res = await api.reportPersonalizationFeedback(outcome, profileId);
        if (res) {
          setPersonalizationMemory(res);
        }
      } catch {
        // ignore feedback report error
      }
    },
    [profileId, logPersonalizationEventToSupabase]
  );

  const explainRecommendation = useCallback(
    async (item: ContentItem) => {
      const clientScore = scoreContentForUser(item, tasteProfile);
      const localReasons = buildRichRecommendationReasons(item, tasteProfile, clientScore.matchScore);

      let serverResult: { matchPercentage: number; headline: string; matchedSignals: string[]; sourceRationale: string } | null = null;
      try {
        serverResult = await api.getRecommendationExplanation(item, profileId);
      } catch {
        serverResult = null;
      }

      const combinedSignals = Array.from(
        new Set([
          ...localReasons,
          ...(serverResult?.matchedSignals || []),
          ...(item.genres?.slice(0, 2).map((g) => g.name) || [])
        ])
      ).slice(0, 4);

      const hasRichLocal = localReasons.length > 0 && tasteProfile.totalSignalsCount > 0;
      const matchPercentage = hasRichLocal
        ? Math.max(clientScore.matchScore, serverResult?.matchPercentage || 0)
        : serverResult?.matchPercentage || clientScore.matchScore;

      const primaryCluster = tasteProfile.interestClusters?.[0];
      const headline = hasRichLocal
        ? localReasons[0]
        : serverResult?.headline || `Selected for your interest in ${item.genres?.[0]?.name || 'cinematic storytelling'}`;

      const sourceRationale =
        tasteProfile.totalSignalsCount > 0
          ? `Calculated from ${tasteProfile.totalSignalsCount} unified signals across movies, series, and anime${
              primaryCluster ? `, led by your "${primaryCluster.label}" taste cluster` : ''
            }.`
          : serverResult?.sourceRationale || 'Based on global acclaim and genre discovery balance.';

      return {
        matchPercentage: Math.min(99, Math.max(52, Math.round(matchPercentage))),
        headline,
        matchedSignals: combinedSignals.length > 0 ? combinedSignals : ['Audience Acclaim'],
        sourceRationale
      };
    },
    [profileId, tasteProfile]
  );

  const loadAuditLogs = useCallback(async () => {
    try {
      const logs = await api.getPersonalizationAuditLog(profileId);
      setAuditLogs(logs || []);
    } catch {
      // ignore
    }
  }, [profileId]);

  const importImdbSummary = useCallback(async (summary: ImdbImportSummary) => {
    if (!profileId) return;
    setImdbImports((prev) => [summary, ...prev]);

    // Also update ratings in local state
    const newRatings: UserRating[] = summary.items
      .filter((i) => i.userRating !== undefined && i.matchedTmdbItem)
      .map((i) => {
        const matchedType = i.matchedTmdbItem!.type || 'movie';
        return {
          id: `imdb_${i.imdbId || `${matchedType}_${i.matchedTmdbItem!.id}`}_${Date.now()}`,
          contentId: i.matchedTmdbItem!.id,
          type: matchedType,
          title: i.matchedTmdbItem!.title,
          posterPath: i.matchedTmdbItem!.posterPath,
          backdropPath: i.matchedTmdbItem!.backdropPath,
          releaseDate: i.matchedTmdbItem!.releaseDate || '',
          rating: i.userRating!,
          genres: i.matchedTmdbItem!.genres,
          ratedAt: i.dateRated || new Date().toISOString(),
          source: 'imdb_import' as const
        };
      });

    setRatings((prev) => {
      const existingKeys = new Set(newRatings.map((nr) => `${nr.type}:${nr.contentId}`));
      return [...newRatings, ...prev.filter((r) => !existingKeys.has(`${r.type}:${r.contentId}`))];
    });

    // Dispatch Personalization 2.0 AI event asynchronously
    dispatchPersonalizationEvent({
      type: 'imdb_dataset_imported',
      metadata: {
        totalImported: summary.totalImported,
        matchedCount: summary.matchedCount,
        averageRating: summary.averageRating
      }
    });

    try {
      await api.saveImdbImport(summary, profileId);
      showToast(`Successfully synced ${summary.matchedCount} IMDb titles to your Taste Profile!`, 'success');
    } catch {
      showToast('Failed to save imported IMDb data', 'error');
    }
  }, [profileId, showToast, dispatchPersonalizationEvent]);

  const deleteImdbData = useCallback(async () => {
    if (!profileId) return;
    setImdbImports([]);
    setRatings((prev) => prev.filter((r) => r.source !== 'imdb_import'));
    showToast('Imported IMDb data removed from Taste Profile.', 'info');
    try {
      await api.deleteImdbImports(profileId);
    } catch {
      showToast('Failed to clear IMDb data', 'error');
    }
  }, [profileId, showToast]);

  const contextValue = useMemo(
    () => ({
      continueWatching,
      allProgressRecords,
      progressSyncStatus,
      myList,
      favorites,
      history,
      watchQueue,
      ratings,
      notInterested,
      searchQueries,
      tasteProfile,
      personalizationContext,
      personalizationSettings,
      personalizationMemory,
      onboardingPreferences,
      auditLogs,
      imdbImports,
      preferences,
      isLoading,
      isInMyList,
      isFavorite,
      isNotInterested,
      isInWatchQueue,
      getUserRating,
      getTitleProgress,
      getEpisodeProgress,
      addToMyList,
      removeFromMyList,
      addToWatchQueue,
      removeFromWatchQueue,
      reorderWatchQueue,
      clearWatchQueue,
      toggleFavorite,
      rateContent,
      deleteRating,
      markNotInterested,
      removeNotInterested,
      addSearchQuery,
      clearSearchHistory,
      saveProgress,
      restartProgress,
      removeProgress,
      clearContinueWatching,
      removeHistoryItem,
      clearHistory,
      updatePreferences,
      updatePersonalizationSettings,
      saveOnboardingPreferences,
      resetPersonalization,
      submitExplicitPreference,
      reportRecommendationOutcome,
      explainRecommendation,
      loadAuditLogs,
      importImdbSummary,
      deleteImdbData,
      reloadProgress,
      reloadUserData
    }),
    [
      continueWatching,
      allProgressRecords,
      progressSyncStatus,
      myList,
      favorites,
      history,
      watchQueue,
      ratings,
      notInterested,
      searchQueries,
      tasteProfile,
      personalizationContext,
      personalizationSettings,
      personalizationMemory,
      onboardingPreferences,
      auditLogs,
      imdbImports,
      preferences,
      isLoading,
      isInMyList,
      isFavorite,
      isNotInterested,
      isInWatchQueue,
      getUserRating,
      getTitleProgress,
      getEpisodeProgress,
      addToMyList,
      removeFromMyList,
      addToWatchQueue,
      removeFromWatchQueue,
      reorderWatchQueue,
      clearWatchQueue,
      toggleFavorite,
      rateContent,
      deleteRating,
      markNotInterested,
      removeNotInterested,
      addSearchQuery,
      clearSearchHistory,
      saveProgress,
      restartProgress,
      removeProgress,
      clearContinueWatching,
      removeHistoryItem,
      clearHistory,
      updatePreferences,
      updatePersonalizationSettings,
      saveOnboardingPreferences,
      resetPersonalization,
      submitExplicitPreference,
      reportRecommendationOutcome,
      explainRecommendation,
      loadAuditLogs,
      importImdbSummary,
      deleteImdbData,
      reloadProgress,
      reloadUserData
    ]
  );

  return (
    <UserDataContext.Provider value={contextValue}>
      {children}
    </UserDataContext.Provider>
  );
};

export const useUserData = () => {
  const context = useContext(UserDataContext);
  if (!context) {
    throw new Error('useUserData must be used within a UserDataProvider');
  }
  return context;
};

