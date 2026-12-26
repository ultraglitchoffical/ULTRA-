// ULTRA+ User State & Repository Abstraction
// In-memory + synchronized multi-profile repository

import {
  UserProfile,
  WatchProgress,
  WatchHistoryItem,
  MyListItem,
  FavoriteItem,
  UserPreferences,
  UserRating,
  NotInterestedItem,
  PersonalizationSettings,
  ImdbImportSummary
} from '../../src/types/index';

interface ProfileState {
  profile: UserProfile;
  watchProgress: Map<string, WatchProgress>; // key: `${type}_${tmdbId}_s${season}_e${episode}`
  watchHistory: WatchHistoryItem[];
  myList: MyListItem[];
  favorites: FavoriteItem[];
  ratings: UserRating[]; // Full user rating objects
  notInterested: NotInterestedItem[];
  importedImdbSummaries: ImdbImportSummary[];
  searchHistory: string[];
  preferences: UserPreferences;
  personalizationSettings: PersonalizationSettings;
}

interface AccountState {
  id: string;
  name: string;
  email: string;
  passwordHash: string; // Stored in cleartext for simplicity in this sandbox
  profiles: Map<string, ProfileState>;
  activeProfileId: string | null;
  createdAt: string;
}

class UserStore {
  private accounts = new Map<string, AccountState>(); // key: id
  private activeAccountId: string | null = null;
  private standaloneProfiles = new Map<string, ProfileState>(); // key: profileId or 'guest'

  constructor() {
    // ZERO dummy accounts - start empty for maximum authenticity
  }

  private createEmptyProfileState(profileId: string, name = 'Viewer'): ProfileState {
    const defaultPrefs: UserPreferences = {
      theme: 'dark',
      autoplayNextEpisode: true,
      autoplayPreviews: true,
      defaultAudioLanguage: 'en',
      defaultSubtitleLanguage: 'off',
      defaultPlaybackQuality: 'auto',
      reducedMotion: false,
      compactMode: false,
      highContrast: false
    };

    const initialProfile: UserProfile = {
      id: profileId,
      name,
      avatar: '',
      isKids: false,
      favoriteGenres: [],
      createdAt: new Date().toISOString()
    };

    const initialPersonalizationSettings: PersonalizationSettings = {
      enabled: true,
      useWatchHistory: true,
      useRatings: true,
      useFavorites: true,
      useImportedImdb: true,
      useSearches: true,
      useLikesDislikes: true,
      timeDecayWeight: 0.7
    };

    return {
      profile: initialProfile,
      watchProgress: new Map(),
      watchHistory: [],
      myList: [],
      favorites: [],
      ratings: [],
      notInterested: [],
      importedImdbSummaries: [],
      searchHistory: [],
      preferences: defaultPrefs,
      personalizationSettings: initialPersonalizationSettings
    };
  }

  // AUTHENTICATION OPERATIONS
  signup(name: string, email: string, passwordHash: string): { id: string; name: string; email: string } {
    const emailLower = email.toLowerCase().trim();
    for (const account of this.accounts.values()) {
      if (account.email.toLowerCase() === emailLower) {
        throw new Error('An account with this email already exists.');
      }
    }

    const accountId = `user_${Date.now()}`;
    const defaultProfileId = `profile_${Date.now()}`;

    const initialProfileState = this.createEmptyProfileState(defaultProfileId, name);

    const profilesMap = new Map<string, ProfileState>();
    profilesMap.set(defaultProfileId, initialProfileState);

    const newAccount: AccountState = {
      id: accountId,
      name,
      email: emailLower,
      passwordHash,
      profiles: profilesMap,
      activeProfileId: defaultProfileId,
      createdAt: new Date().toISOString()
    };

    this.accounts.set(accountId, newAccount);
    this.activeAccountId = accountId;

    return { id: accountId, name, email: emailLower };
  }

  signin(email: string, passwordHash: string): { id: string; name: string; email: string } {
    const emailLower = email.toLowerCase().trim();
    let matchedAccount: AccountState | null = null;

    for (const account of this.accounts.values()) {
      if (account.email.toLowerCase() === emailLower) {
        matchedAccount = account;
        break;
      }
    }

    if (!matchedAccount || matchedAccount.passwordHash !== passwordHash) {
      throw new Error('Invalid email or password.');
    }

    this.activeAccountId = matchedAccount.id;
    return { id: matchedAccount.id, name: matchedAccount.name, email: matchedAccount.email };
  }

  signout(): void {
    this.activeAccountId = null;
  }

  getMe(): { id: string; name: string; email: string } | null {
    const account = this.getActiveAccount();
    if (!account) return null;
    return { id: account.id, name: account.name, email: account.email };
  }

  private getActiveAccount(): AccountState | null {
    if (!this.activeAccountId) return null;
    return this.accounts.get(this.activeAccountId) || null;
  }

  private getProfileState(profileId?: string): ProfileState | null {
    const account = this.getActiveAccount();
    if (account) {
      const id = profileId || account.activeProfileId;
      if (!id || !account.profiles.has(id)) {
        if (profileId) {
          // Ensure requested profile gets isolated standalone bucket instead of colliding with another profile
          if (!this.standaloneProfiles.has(profileId)) {
            this.standaloneProfiles.set(profileId, this.createEmptyProfileState(profileId));
          }
          return this.standaloneProfiles.get(profileId) || null;
        }
        const firstId = Array.from(account.profiles.keys())[0];
        if (firstId) {
          account.activeProfileId = firstId;
          return account.profiles.get(firstId) || null;
        }
        return null;
      }
      return account.profiles.get(id) || null;
    }

    // Supabase / token-auth mode: maintain isolated per-profile in-memory state on Express
    const scopedId = (profileId || '').trim() || 'guest';
    if (!this.standaloneProfiles.has(scopedId)) {
      this.standaloneProfiles.set(scopedId, this.createEmptyProfileState(scopedId));
    }
    return this.standaloneProfiles.get(scopedId) || null;
  }

  // PROFILES
  getProfiles(): UserProfile[] {
    const account = this.getActiveAccount();
    if (!account) return [];
    return Array.from(account.profiles.values()).map((s) => s.profile);
  }

  getActiveProfileId(): string | null {
    const account = this.getActiveAccount();
    return account ? account.activeProfileId : null;
  }

  setActiveProfile(id: string): UserProfile | null {
    const account = this.getActiveAccount();
    if (!account) return null;

    if (account.profiles.has(id)) {
      account.activeProfileId = id;
      return account.profiles.get(id)!.profile;
    }
    return null;
  }

  createProfile(name: string, isKids = false, avatar?: string, pin?: string): UserProfile | null {
    const account = this.getActiveAccount();
    if (!account) return null;

    const id = `profile_${Date.now()}`;
    const newProfile: UserProfile = {
      id,
      name,
      avatar: avatar || '',
      isKids,
      profileType: isKids ? 'child' : 'adult',
      ageBand: isKids ? '7+' : '18+',
      ratingRegion: 'US',
      unknownRatingPolicy: isKids ? 'block' : 'conservative_13_plus',
      isLocked: Boolean(pin),
      hasPin: Boolean(pin),
      favoriteGenres: isKids ? [16, 10751] : [28, 878, 18],
      createdAt: new Date().toISOString()
    };

    account.profiles.set(id, {
      profile: newProfile,
      watchProgress: new Map(),
      watchHistory: [],
      myList: [],
      favorites: [],
      ratings: [],
      notInterested: [],
      importedImdbSummaries: [],
      searchHistory: [],
      preferences: {
        theme: 'dark',
        autoplayNextEpisode: true,
        autoplayPreviews: true,
        defaultAudioLanguage: 'en',
        defaultSubtitleLanguage: 'off',
        defaultPlaybackQuality: 'auto',
        reducedMotion: false,
        compactMode: false,
        highContrast: false
      },
      personalizationSettings: {
        enabled: true,
        useWatchHistory: true,
        useRatings: true,
        useFavorites: true,
        useImportedImdb: true,
        useSearches: true,
        useLikesDislikes: true,
        timeDecayWeight: 0.7
      }
    });

    return newProfile;
  }

  deleteProfile(id: string): boolean {
    const account = this.getActiveAccount();
    if (!account) return false;

    // Don't delete the only remaining profile
    if (account.profiles.size <= 1) return false;

    const deleted = account.profiles.delete(id);
    if (account.activeProfileId === id) {
      account.activeProfileId = Array.from(account.profiles.keys())[0] || null;
    }
    return deleted;
  }

  // WATCH PROGRESS & CONTINUE WATCHING
  saveProgress(progress: WatchProgress, profileId?: string): void {
    const state = this.getProfileState(profileId);
    if (!state) return;

    const key = progress.type === 'tv'
      ? `tv_${progress.tmdbId}_s${progress.seasonNumber || 1}_e${progress.episodeNumber || 1}`
      : `movie_${progress.tmdbId}`;

    state.watchProgress.set(key, {
      ...progress,
      updatedAt: new Date().toISOString()
    });

    // Add to watch history (distinguish movie vs tv and handle nullable episode fields)
    const existingHistIdx = state.watchHistory.findIndex((h) =>
      h.contentId === progress.tmdbId &&
      h.type === progress.type &&
      (h.seasonNumber ?? null) === (progress.seasonNumber ?? null) &&
      (h.episodeNumber ?? null) === (progress.episodeNumber ?? null)
    );

    const historyItem: WatchHistoryItem = {
      id: `hist_${progress.type}_${progress.tmdbId}_${Date.now()}`,
      contentId: progress.tmdbId,
      type: progress.type,
      title: progress.title,
      posterPath: progress.posterPath,
      backdropPath: progress.backdropPath,
      seasonNumber: progress.seasonNumber,
      episodeNumber: progress.episodeNumber,
      episodeTitle: progress.episodeTitle,
      watchedAt: new Date().toISOString(),
      progressPercentage: progress.percentage
    };

    if (existingHistIdx >= 0) {
      state.watchHistory.splice(existingHistIdx, 1);
    }
    state.watchHistory.unshift(historyItem);
    if (state.watchHistory.length > 50) {
      state.watchHistory.pop();
    }
  }

  getContinueWatching(profileId?: string): WatchProgress[] {
    const state = this.getProfileState(profileId);
    if (!state) return [];

    const items = Array.from(state.watchProgress.values())
      .filter((item) => !item.completed && item.percentage > 1 && item.percentage < 95)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return items;
  }

  getProgressForItem(tmdbId: number, type: 'movie' | 'tv', season?: number, episode?: number, profileId?: string): WatchProgress | null {
    const state = this.getProfileState(profileId);
    if (!state) return null;

    const key = type === 'tv' ? `tv_${tmdbId}_s${season || 1}_e${episode || 1}` : `movie_${tmdbId}`;
    return state.watchProgress.get(key) || null;
  }

  removeProgress(tmdbId: number, type: 'movie' | 'tv', season?: number, episode?: number, profileId?: string): boolean {
    const state = this.getProfileState(profileId);
    if (!state) return false;

    const key = type === 'tv' ? `tv_${tmdbId}_s${season || 1}_e${episode || 1}` : `movie_${tmdbId}`;
    return state.watchProgress.delete(key);
  }

  clearContinueWatching(profileId?: string): void {
    const state = this.getProfileState(profileId);
    if (state) {
      state.watchProgress.clear();
    }
  }

  // MY LIST
  getMyList(profileId?: string): MyListItem[] {
    const state = this.getProfileState(profileId);
    if (!state) return [];
    return [...state.myList];
  }

  isInMyList(contentId: number, profileId?: string, type?: 'movie' | 'tv'): boolean {
    const state = this.getProfileState(profileId);
    if (!state) return false;
    return state.myList.some((item) => item && item.contentId === contentId && (!type || item.type === type));
  }

  addToMyList(item: Omit<MyListItem, 'id' | 'addedAt'>, profileId?: string): MyListItem | null {
    const state = this.getProfileState(profileId);
    if (!state) return null;

    const existing = state.myList.find((i) => i && i.contentId === item.contentId && i.type === item.type);
    if (existing) return existing;

    const newItem: MyListItem = {
      ...item,
      id: `list_${item.type}_${item.contentId}_${Date.now()}`,
      addedAt: new Date().toISOString()
    };
    state.myList.unshift(newItem);
    return newItem;
  }

  removeFromMyList(contentId: number, profileId?: string, type?: 'movie' | 'tv'): boolean {
    const state = this.getProfileState(profileId);
    if (!state) return false;

    const initLen = state.myList.length;
    state.myList = state.myList.filter(
      (item) => item && !(item.contentId === contentId && (!type || item.type === type))
    );
    return state.myList.length < initLen;
  }

  // FAVORITES
  getFavorites(profileId?: string): FavoriteItem[] {
    const state = this.getProfileState(profileId);
    if (!state) return [];
    return [...state.favorites].filter((f) => f && f.contentId);
  }

  isFavorite(contentId: number, profileId?: string, type?: 'movie' | 'tv'): boolean {
    const state = this.getProfileState(profileId);
    if (!state) return false;
    return state.favorites.some((item) => item && item.contentId === contentId && (!type || item.type === type));
  }

  toggleFavorite(item: Omit<FavoriteItem, 'id' | 'addedAt'>, profileId?: string): { isFavorite: boolean; item?: FavoriteItem } {
    const state = this.getProfileState(profileId);
    if (!state) return { isFavorite: false };

    const idx = state.favorites.findIndex((i) => i && i.contentId === item.contentId && i.type === item.type);
    if (idx >= 0) {
      state.favorites.splice(idx, 1);
      return { isFavorite: false };
    } else {
      const fav: FavoriteItem = {
        ...item,
        id: `fav_${item.type}_${item.contentId}_${Date.now()}`,
        addedAt: new Date().toISOString()
      };
      state.favorites.unshift(fav);
      return { isFavorite: true, item: fav };
    }
  }

  // WATCH HISTORY
  getWatchHistory(profileId?: string): WatchHistoryItem[] {
    const state = this.getProfileState(profileId);
    if (!state) return [];
    return [...state.watchHistory];
  }

  clearWatchHistory(profileId?: string): void {
    const state = this.getProfileState(profileId);
    if (state) {
      state.watchHistory = [];
    }
  }

  deleteHistoryItem(id: string, profileId?: string): boolean {
    const state = this.getProfileState(profileId);
    if (!state) return false;

    const initLen = state.watchHistory.length;
    state.watchHistory = state.watchHistory.filter((item) => item.id !== id);
    return state.watchHistory.length < initLen;
  }

  // PREFERENCES
  getPreferences(profileId?: string): UserPreferences | null {
    const state = this.getProfileState(profileId);
    if (!state) return null;
    return { ...state.preferences };
  }

  updatePreferences(prefs: Partial<UserPreferences>, profileId?: string): UserPreferences | null {
    const state = this.getProfileState(profileId);
    if (!state) return null;
    state.preferences = { ...state.preferences, ...prefs };
    return { ...state.preferences };
  }

  // SEARCH HISTORY
  getSearchHistory(profileId?: string): string[] {
    const state = this.getProfileState(profileId);
    if (!state) return [];
    return [...state.searchHistory];
  }

  addSearchQuery(query: string, profileId?: string): void {
    if (!query || !query.trim()) return;
    const clean = query.trim();
    const state = this.getProfileState(profileId);
    if (!state) return;

    state.searchHistory = state.searchHistory.filter((q) => q.toLowerCase() !== clean.toLowerCase());
    state.searchHistory.unshift(clean);
    if (state.searchHistory.length > 10) state.searchHistory.pop();
  }

  clearSearchHistory(profileId?: string): void {
    const state = this.getProfileState(profileId);
    if (state) {
      state.searchHistory = [];
    }
  }

  // RATINGS OPERATIONS (1 to 10 scale or Star converted)
  getRatings(profileId?: string): UserRating[] {
    const state = this.getProfileState(profileId);
    if (!state) return [];
    return [...state.ratings];
  }

  saveRating(ratingItem: UserRating, profileId?: string): UserRating {
    const state = this.getProfileState(profileId);
    if (!state) throw new Error('No active profile found.');

    // Replace if already rated or add new
    state.ratings = state.ratings.filter(
      (r) => !(r.contentId === ratingItem.contentId && r.type === ratingItem.type)
    );
    state.ratings.unshift(ratingItem);
    return ratingItem;
  }

  deleteRating(contentId: number, profileId?: string, type?: 'movie' | 'tv'): boolean {
    const state = this.getProfileState(profileId);
    if (!state) return false;
    const initLen = state.ratings.length;
    state.ratings = state.ratings.filter(
      (r) => !(r.contentId === contentId && (!type || r.type === type))
    );
    return state.ratings.length < initLen;
  }

  // NOT INTERESTED OPERATIONS
  getNotInterested(profileId?: string): NotInterestedItem[] {
    const state = this.getProfileState(profileId);
    if (!state) return [];
    return [...state.notInterested];
  }

  addNotInterested(item: NotInterestedItem, profileId?: string): NotInterestedItem {
    const state = this.getProfileState(profileId);
    if (!state) throw new Error('No active profile found.');

    state.notInterested = state.notInterested.filter(
      (n) => !(n.contentId === item.contentId && n.type === item.type)
    );
    state.notInterested.unshift(item);
    return item;
  }

  removeNotInterested(contentId: number, profileId?: string, type?: 'movie' | 'tv'): boolean {
    const state = this.getProfileState(profileId);
    if (!state) return false;
    const initLen = state.notInterested.length;
    state.notInterested = state.notInterested.filter(
      (n) => !(n.contentId === contentId && (!type || n.type === type))
    );
    return state.notInterested.length < initLen;
  }

  // IMDB IMPORT OPERATIONS
  saveImdbImport(summary: ImdbImportSummary, profileId?: string): void {
    const state = this.getProfileState(profileId);
    if (!state) throw new Error('No active profile found.');

    state.importedImdbSummaries.unshift(summary);

    // Also ingest valid ratings
    const ratingsToIngest = summary.items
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
          releaseDate: i.matchedTmdbItem!.releaseDate,
          rating: i.userRating!,
          genres: i.matchedTmdbItem!.genres,
          ratedAt: i.dateRated || new Date().toISOString(),
          source: 'imdb_import' as const
        };
      });

    for (const r of ratingsToIngest) {
      state.ratings = state.ratings.filter(
        (existing) => !(existing.contentId === r.contentId && existing.type === r.type)
      );
      state.ratings.unshift(r);
    }
  }

  deleteImdbImports(profileId?: string): void {
    const state = this.getProfileState(profileId);
    if (!state) return;
    state.importedImdbSummaries = [];
    state.ratings = state.ratings.filter((r) => r.source !== 'imdb_import');
  }

  getImdbImportSummaries(profileId?: string): ImdbImportSummary[] {
    const state = this.getProfileState(profileId);
    if (!state) return [];
    return [...state.importedImdbSummaries];
  }

  // PERSONALIZATION SETTINGS
  getPersonalizationSettings(profileId?: string): PersonalizationSettings {
    const state = this.getProfileState(profileId);
    if (!state || !state.personalizationSettings) {
      return {
        enabled: true,
        useWatchHistory: true,
        useRatings: true,
        useFavorites: true,
        useImportedImdb: true,
        useSearches: true,
        useLikesDislikes: true,
        timeDecayWeight: 0.7
      };
    }
    return { ...state.personalizationSettings };
  }

  updatePersonalizationSettings(settings: Partial<PersonalizationSettings>, profileId?: string): PersonalizationSettings {
    const state = this.getProfileState(profileId);
    if (!state) throw new Error('No active profile found.');
    state.personalizationSettings = {
      ...(state.personalizationSettings || {
        enabled: true,
        useWatchHistory: true,
        useRatings: true,
        useFavorites: true,
        useImportedImdb: true,
        useSearches: true,
        useLikesDislikes: true,
        timeDecayWeight: 0.7
      }),
      ...settings
    };
    return { ...state.personalizationSettings };
  }

  // RESET RECOMMENDATIONS
  resetRecommendations(profileId?: string): void {
    const state = this.getProfileState(profileId);
    if (!state) return;
    // Clears ratings, not interested, and imported IMDb data without touching user account, watchlist, or watch history
    state.ratings = [];
    state.notInterested = [];
    state.importedImdbSummaries = [];
    state.searchHistory = [];
  }

  // EXPORT / IMPORT DATA
  exportData(profileId?: string) {
    const state = this.getProfileState(profileId);
    if (!state) return null;
    return {
      profile: state.profile,
      watchProgress: Array.from(state.watchProgress.values()),
      watchHistory: state.watchHistory,
      myList: state.myList,
      favorites: state.favorites,
      ratings: state.ratings,
      notInterested: state.notInterested,
      personalizationSettings: state.personalizationSettings,
      preferences: state.preferences,
      exportedAt: new Date().toISOString()
    };
  }
}

export const userStore = new UserStore();
