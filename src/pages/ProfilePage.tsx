// ULTRA+ Profile Identity & Entertainment Experience Page

import React, { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useUserData } from '../context/UserDataContext';
import { useToast } from '../context/ToastContext';
import { ProfileAvatar } from '../components/profile/ProfileAvatar';
import { EditProfileModal } from '../components/profile/EditProfileModal';
import { CustomListModal } from '../components/profile/CustomListModal';
import { ParentalControlsEditor } from '../components/profile/ParentalControlsEditor';
import { useModal } from '../context/ModalContext';
import { UserProfile, CustomList } from '../types/index';
import {
  Sparkles,
  Edit3,
  Plus,
  Shield,
  Lock,
  Trash2,
  Star,
  Film,
  Sliders,
  Download,
  Users,
  Settings,
  X,
  AlertCircle,
  BarChart3,
  Calendar,
  ListChecks
} from 'lucide-react';
import { resolveTmdbImageUrl } from '../utils/mediaUrl';

export const ProfilePage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const {
    profiles,
    activeProfile,
    activeAgePolicy,
    guestAgePolicy,
    updateGuestAgePolicy,
    switchProfile,
    createNewProfile,
    updateActiveProfile,
    signOutUser
  } = useAuth();
  const { openPinModal } = useModal();
  const { tasteProfile, ratings, deleteRating, preferences, personalizationSettings } = useUserData();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'overview' | 'ratings' | 'lists' | 'taste' | 'account'>('overview');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editTab, setEditTab] = useState<'identity' | 'appearance' | 'layout' | 'taste' | 'fero' | 'playback' | 'parental' | 'notifications'>('identity');

  // Custom List Modal state
  const [isListModalOpen, setIsListModalOpen] = useState(false);
  const [selectedListToEdit, setSelectedListToEdit] = useState<CustomList | null>(null);

  // Profile creation modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [isKids, setIsKids] = useState(false);
  const [pin, setPin] = useState('');
  const [isCreatingProfile, setIsCreatingProfile] = useState(false);
  const [createProfileError, setCreateProfileError] = useState<string | null>(null);
  const createLockRef = useRef(false);

  // Ratings filter & sort
  const [ratingsFilter, setRatingsFilter] = useState<'all' | 'movie' | 'tv'>('all');
  const [ratingsSort, setRatingsSort] = useState<'newest' | 'highest' | 'lowest'>('newest');

  if (!activeProfile) {
    return (
      <div className="min-h-screen pb-24 px-4 sm:px-8 pt-24 sm:pt-28 max-w-4xl mx-auto space-y-8">
        <div data-tv-zone="profile-guest-banner" className="p-6 sm:p-8 rounded-3xl bg-slate-950/80 border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="w-14 h-14 rounded-2xl bg-slate-800 flex items-center justify-center text-slate-300 shrink-0">
              <Shield className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-black text-white">Guest Viewing Profile</h2>
              <p className="text-xs text-slate-400 max-w-lg">
                Configure Kids Mode, age ratings, region preferences, and parental PIN locks for this browser, or sign in to sync across devices.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('/login')}
            className="px-6 py-3 rounded-xl bg-white text-black font-extrabold text-xs shadow-lg shadow-white/20 hover:bg-slate-100 transition-all shrink-0 cursor-pointer"
          >
            Sign In / Sign Up
          </button>
        </div>

        <div data-tv-zone="profile-guest-parental" className="p-6 sm:p-8 rounded-3xl bg-slate-950/70 border border-white/10 space-y-5">
          <h3 className="text-base font-black text-white">Guest Age Personalisation &amp; Parental Controls</h3>
          <ParentalControlsEditor
            profileId="guest"
            isGuest={true}
            currentPolicy={guestAgePolicy}
            onSavePolicy={async (next, auth) => {
              return await updateGuestAgePolicy(
                {
                  profileType: next.profileType,
                  isKids: next.isKids,
                  kidsModeLocked: next.kidsModeLocked,
                  age: next.age,
                  birthYear: next.birthYear,
                  maxAgeBand: next.maxAgeBand,
                  ratingRegion: next.ratingRegion,
                  unknownRatingPolicy: next.unknownRatingPolicy,
                  blockedTmdbIds: next.blockedTmdbIds
                },
                { parentalPin: auth.parentalPin }
              );
            }}
          />
        </div>
      </div>
    );
  }

  // Calculate profile completion percentage
  let completionScore = 40; // Base active profile
  if (activeProfile.bio) completionScore += 15;
  if (activeProfile.username) completionScore += 15;
  if (activeProfile.customAvatarUrl || activeProfile.presetAvatarId) completionScore += 10;
  if (activeProfile.favoriteMovies && activeProfile.favoriteMovies.length > 0) completionScore += 10;
  if (activeProfile.favoritePeople && activeProfile.favoritePeople.length > 0) completionScore += 10;
  completionScore = Math.min(100, completionScore);

  // Filter & sort ratings
  const filteredRatings = ratings
    .filter((r) => r && r.contentId && (ratingsFilter === 'all' ? true : r.type === ratingsFilter))
    .sort((a, b) => {
      if (ratingsSort === 'highest') return (b.rating || 0) - (a.rating || 0);
      if (ratingsSort === 'lowest') return (a.rating || 0) - (b.rating || 0);
      return new Date(b.ratedAt || 0).getTime() - new Date(a.ratedAt || 0).getTime();
    });

  const handleCreateProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createLockRef.current || isCreatingProfile) return;
    setCreateProfileError(null);

    const trimmedName = newProfileName.trim();
    if (!trimmedName) {
      const msg = 'Please enter a profile name.';
      setCreateProfileError(msg);
      showToast(msg, 'warning');
      return;
    }
    if (pin.trim() && !/^\d{4,8}$/.test(pin.trim())) {
      const msg = 'Optional PIN must be 4 to 8 numeric digits.';
      setCreateProfileError(msg);
      showToast(msg, 'error');
      return;
    }

    createLockRef.current = true;
    setIsCreatingProfile(true);
    try {
      const created = await createNewProfile(trimmedName, isKids, undefined, pin.trim() || undefined);
      if (created) {
        setShowCreateModal(false);
        setCreateProfileError(null);
        setNewProfileName('');
        setIsKids(false);
        setPin('');
      } else {
        setCreateProfileError('Unable to create profile right now. Please try again.');
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to create profile.';
      setCreateProfileError(msg);
      showToast(msg, 'error');
    } finally {
      createLockRef.current = false;
      setIsCreatingProfile(false);
    }
  };

  const handleExportJSON = () => {
    const exportObj = {
      profile: activeProfile,
      tasteProfile,
      ratings,
      preferences,
      personalizationSettings,
      exportedAt: new Date().toISOString()
    };
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportObj, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `ultra_plus_profile_${activeProfile.name.toLowerCase()}_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Exported profile data successfully', 'success');
  };

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-6xl mx-auto space-y-8 animate-in fade-in duration-300">
      {/* 1. CINEMATIC PROFILE HEADER CARD */}
      <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-slate-950/80 shadow-2xl">
        {/* Header Artwork Canvas */}
        <div className="h-44 sm:h-56 w-full relative bg-gradient-to-r from-purple-900/40 via-slate-900 to-black overflow-hidden">
          {activeProfile.customBackgroundUrl ? (
            <img src={activeProfile.customBackgroundUrl} alt="Background" className="w-full h-full object-cover opacity-50" />
          ) : (
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900/40 via-slate-950 to-black" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/20 to-transparent" />
        </div>

        {/* Profile Identity Details Overlay */}
        <div className="px-6 sm:px-8 pb-6 -mt-16 sm:-mt-20 relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-end gap-5 text-center sm:text-left">
            {/* Avatar with Frame */}
            <ProfileAvatar profile={activeProfile} size="2xl" showFrame={true} className="shadow-2xl ring-4 ring-slate-950" />

            <div className="space-y-1.5 min-w-0">
              <div data-tv-zone="profile-header-badge" className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  {activeProfile.displayName || activeProfile.name}
                </h1>
                {activeProfile.username && (
                  <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-white/10 text-slate-300 border border-white/10">
                    {activeProfile.username}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditTab('parental');
                    setIsEditModalOpen(true);
                  }}
                  className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border cursor-pointer transition-colors ${
                    activeAgePolicy.isKids
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/15'
                  }`}
                >
                  {activeAgePolicy.isKids ? 'Kids' : activeAgePolicy.profileType.toUpperCase()} • {activeAgePolicy.maxAgeBand} ({activeAgePolicy.ratingRegion})
                </button>
              </div>

              {activeProfile.bio ? (
                <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">{activeProfile.bio}</p>
              ) : (
                <p className="text-xs text-slate-500 italic">No bio written yet. Click "Edit Profile" to add one.</p>
              )}

              {/* Completion Bar */}
              <div className="pt-2 flex items-center gap-3">
                <div className="w-36 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-500"
                    style={{ width: `${completionScore}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-slate-400">{completionScore}% Profile Complete</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div data-tv-zone="profile-header-actions" className="flex flex-wrap items-center justify-center md:justify-end gap-2.5 shrink-0">
            <button
              onClick={() => onNavigate('/analytics')}
              className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-all flex items-center gap-1.5 border border-white/10"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Taste Analytics</span>
            </button>

            <button
              onClick={() => onNavigate('/year-in-review')}
              className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-all flex items-center gap-1.5 border border-white/10"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Year in Review</span>
            </button>

            <button
              onClick={() => onNavigate('/queue')}
              className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-all flex items-center gap-1.5 border border-white/10"
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>Watch Queue</span>
            </button>

            <button
              onClick={() => {
                setEditTab('identity');
                setIsEditModalOpen(true);
              }}
              className="px-5 py-2.5 rounded-xl bg-white text-black hover:bg-slate-100 text-xs font-black shadow-lg shadow-white/20 transition-all flex items-center gap-2"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Profile</span>
            </button>

            <button
              onClick={() => setActiveTab('account')}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all flex items-center gap-2 border border-white/10"
            >
              <Users className="w-4 h-4" />
              <span>Switch Profile</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. NAVIGATION TABS */}
      <div
        data-tv-zone="profile-tabs"
        role="tablist"
        aria-label="Profile sections"
        className="flex items-center gap-2 border-b border-white/10 pb-2 overflow-x-auto custom-scrollbar"
      >
        {[
          { id: 'overview', label: 'Overview', icon: Sparkles },
          { id: 'ratings', label: `My Ratings (${ratings.length})`, icon: Star },
          { id: 'lists', label: 'Custom Lists', icon: Film },
          { id: 'taste', label: 'Taste Engine', icon: Sliders },
          { id: 'account', label: 'Profiles & Account', icon: Settings }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all ${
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

      {/* 3. TAB CONTENTS */}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-8 animate-in fade-in duration-200">
          {/* Taste Summary Banner */}
          <div data-tv-zone="profile-overview-taste" className="p-6 rounded-3xl bg-slate-900/80 border border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center gap-2 text-[var(--accent)] font-extrabold text-xs tracking-wider uppercase">
                <Sparkles className="w-4 h-4" />
                <span>ULTRA+ Taste Synthesis</span>
              </div>
              <p className="text-sm font-medium text-slate-200 leading-relaxed">{tasteProfile.tasteSummaryText}</p>
            </div>
            <button
              onClick={() => {
                setEditTab('taste');
                setIsEditModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white border border-slate-700 shrink-0"
            >
              Update Favorites
            </button>
          </div>

          {/* Pinned Favorite Movies */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Film className="w-5 h-5 text-indigo-400" />
                <span>Pinned Favorite Movies</span>
              </h3>
            </div>

            {(!activeProfile.favoriteMovies || activeProfile.favoriteMovies.length === 0) ? (
              <div data-tv-zone="profile-overview-fav-movies" className="p-8 rounded-2xl border border-dashed border-slate-800 text-center space-y-3 bg-slate-900/30">
                <p className="text-xs text-slate-400">You haven't pinned any favorite movies to your profile yet.</p>
                <button
                  onClick={() => {
                    setEditTab('taste');
                    setIsEditModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-white text-black text-xs font-extrabold shadow-md"
                >
                  Pin Favorite Movies
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4">
                {activeProfile.favoriteMovies.map((movie) => (
                  <div key={movie.id || movie.tmdbId} className="aspect-[2/3] rounded-2xl overflow-hidden border border-slate-800 shadow-md bg-slate-900">
                    {movie.posterPath && (
                      <img src={resolveTmdbImageUrl(movie.posterPath, 'w500')} alt={movie.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pinned Favorite People */}
          <div className="space-y-4">
            <h3 className="text-base font-black text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-purple-400" />
              <span>Favorite Directors & Actors</span>
            </h3>

            {(!activeProfile.favoritePeople || activeProfile.favoritePeople.length === 0) ? (
              <div className="p-6 rounded-2xl border border-dashed border-slate-800 text-center text-xs text-slate-500">
                No favorite creators pinned. Add directors or actors in profile settings to refine recommendations.
              </div>
            ) : (
              <div className="flex flex-wrap gap-3">
                {activeProfile.favoritePeople.map((p) => (
                  <div key={p.id} className="px-4 py-2 rounded-2xl bg-slate-900 border border-slate-800 text-xs font-bold text-white flex items-center gap-2 shadow-sm">
                    <span className="w-2 h-2 rounded-full bg-purple-500" />
                    <span>{p.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MY RATINGS */}
      {activeTab === 'ratings' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div data-tv-zone="profile-ratings-filters" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setRatingsFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  ratingsFilter === 'all' ? 'bg-white text-black' : 'text-slate-400 hover:text-white'
                }`}
              >
                All ({ratings.length})
              </button>
              <button
                onClick={() => setRatingsFilter('movie')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  ratingsFilter === 'movie' ? 'bg-white text-black' : 'text-slate-400 hover:text-white'
                }`}
              >
                Movies Only
              </button>
              <button
                onClick={() => setRatingsFilter('tv')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  ratingsFilter === 'tv' ? 'bg-white text-black' : 'text-slate-400 hover:text-white'
                }`}
              >
                TV Shows Only
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-bold">Sort:</span>
              <select
                value={ratingsSort}
                onChange={(e) => setRatingsSort(e.target.value as any)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white outline-none"
              >
                <option value="newest">Recently Rated</option>
                <option value="highest">Highest Rating</option>
                <option value="lowest">Lowest Rating</option>
              </select>
            </div>
          </div>

          {filteredRatings.length === 0 ? (
            <div className="p-12 text-center border border-dashed border-slate-800 rounded-3xl space-y-3">
              <Star className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-300">No ratings recorded yet</p>
              <p className="text-xs text-slate-500">Rate movies and shows on their detail modal to build your personal rating history.</p>
            </div>
          ) : (
            <div data-tv-zone="profile-ratings-grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              {filteredRatings.map((item) => (
                <div key={item.id} className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 group">
                  {item.posterPath ? (
                    <img src={resolveTmdbImageUrl(item.posterPath, 'w500')} alt={item.title} referrerPolicy="no-referrer" className="w-full aspect-[2/3] object-cover" />
                  ) : (
                    <div className="w-full aspect-[2/3] bg-slate-950 flex items-center justify-center text-slate-600 text-xs font-medium px-2 text-center">
                      {item.title}
                    </div>
                  )}
                  <div className="p-3 space-y-1">
                    <p className="text-xs font-bold text-white truncate">{item.title}</p>
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black flex items-center gap-1 tabular-nums">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        <span>{item.rating}/10</span>
                      </span>
                      <button
                        onClick={() => deleteRating(item.contentId, item.type)}
                        className="text-slate-500 hover:text-red-400 p-1 transition-colors"
                        title="Delete Rating"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CUSTOM LISTS */}
      {activeTab === 'lists' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div data-tv-zone="profile-lists-header" className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-black text-white">Your Custom Lists</h3>
              <p className="text-xs text-slate-400">Curate and share custom movie and series collections</p>
            </div>
            <button
              onClick={() => {
                setSelectedListToEdit(null);
                setIsListModalOpen(true);
              }}
              className="px-4 py-2.5 rounded-xl bg-white text-black font-extrabold text-xs flex items-center gap-2 shadow-lg"
            >
              <Plus className="w-4 h-4" />
              <span>Create New List</span>
            </button>
          </div>

          {(!activeProfile.customLists || activeProfile.customLists.length === 0) ? (
            <div className="p-12 text-center border border-dashed border-slate-800 rounded-3xl space-y-3">
              <Film className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-300">No custom lists created yet</p>
              <p className="text-xs text-slate-500">Create lists like "Weekend Movies", "Best Sci-Fi", or "Comfort Shows".</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
              {activeProfile.customLists.map((list) => (
                <div key={list.id} className="p-4 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-3 group hover:border-slate-700 transition-all">
                  <div className="aspect-video rounded-2xl bg-slate-950 overflow-hidden border border-slate-800 flex items-center justify-center text-slate-600">
                    {list.titles.length > 0 ? (
                      <div className="grid grid-cols-2 w-full h-full">
                        {list.titles.slice(0, 4).map((t, idx) =>
                          t.posterPath ? (
                            <img key={idx} src={resolveTmdbImageUrl(t.posterPath, 'w342')} alt={t.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          ) : (
                            <div key={idx} className="w-full h-full bg-slate-900 flex items-center justify-center text-[10px] text-slate-500 p-1 text-center">{t.title}</div>
                          )
                        )}
                      </div>
                    ) : (
                      <Film className="w-8 h-8 opacity-40" />
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-white truncate">{list.name}</h4>
                      <span className="text-[10px] text-slate-400 uppercase font-extrabold">{list.privacy}</span>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-1">{list.description || 'No description'}</p>
                    <p className="text-[10px] text-slate-500">{list.titles.length} titles included</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TASTE ENGINE */}
      {activeTab === 'taste' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div data-tv-zone="profile-taste-card" className="p-6 rounded-3xl bg-slate-900/80 border border-white/10 space-y-4">
            <h3 className="text-base font-black text-white flex items-center gap-2">
              <Sliders className="w-5 h-5 text-[var(--accent)]" />
              <span>Personal Taste Parameters & Data Signals</span>
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">{tasteProfile.tasteSummaryText}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                <p className="text-xs font-bold text-slate-400 mb-2">Top Affinities</p>
                <div className="flex flex-wrap gap-1.5">
                  {tasteProfile.favoriteGenres.map((g) => (
                    <span key={g.genreId} className="px-2.5 py-1 rounded-full bg-white/10 text-white text-xs font-bold">
                      {g.genreName}
                    </span>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-400">Total Active Signals</p>
                  <p className="text-2xl font-black text-white">{tasteProfile.totalSignalsCount}</p>
                </div>
                <button
                  onClick={handleExportJSON}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Export JSON</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PROFILES & ACCOUNT */}
      {activeTab === 'account' && (
        <div className="space-y-8 animate-in fade-in duration-200">
          {/* Profile Switcher */}
          <div className="space-y-4">
            <div data-tv-zone="profile-account-header" className="flex items-center justify-between">
              <h3 className="text-base font-black text-white">All Account Profiles</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onNavigate('/profiles')}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs flex items-center gap-1.5 border border-white/15 transition-all"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Who's Watching</span>
                </button>
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="px-4 py-2 rounded-xl bg-white text-black font-extrabold text-xs flex items-center gap-1.5 shadow-md"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Profile</span>
                </button>
              </div>
            </div>

            <div data-tv-group="grid" className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {profiles.map((p) => {
                const isActive = p.id === activeProfile.id;
                const activateProfile = () => {
                  if (p.hasPin || p.isLocked) {
                    openPinModal({
                      targetProfileId: p.id,
                      targetProfileName: p.displayName || p.name,
                      onVerified: async (pinCode) => await switchProfile(p.id, pinCode)
                    });
                  } else {
                    void switchProfile(p.id);
                  }
                };
                return (
                  <div
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    data-tv-grid-item="true"
                    onClick={activateProfile}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        activateProfile();
                      }
                    }}
                    className={`p-4 rounded-3xl border flex flex-col items-center justify-center gap-3 cursor-pointer transition-all ${
                      isActive
                        ? 'border-white bg-white/10 shadow-xl scale-105'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <ProfileAvatar profile={p} size="lg" />
                    <div className="text-center">
                      <p className="text-xs font-bold text-white">{p.displayName || p.name}</p>
                      {isActive && <span className="text-[10px] text-emerald-400 font-extrabold">Active Now</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Account Actions */}
          <div data-tv-zone="profile-account-actions" className="p-6 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-4">
            <h4 className="text-sm font-extrabold text-white">Account Management</h4>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleExportJSON}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Export Profile Data (JSON)</span>
              </button>

              <button
                onClick={signOutUser}
                className="px-4 py-2.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 text-xs font-bold transition-colors"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}

      {/* Edit Profile Modal */}
      <EditProfileModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        defaultTab={editTab}
      />

      {/* Custom List Modal */}
      <CustomListModal
        isOpen={isListModalOpen}
        onClose={() => setIsListModalOpen(false)}
        existingList={selectedListToEdit}
        onSaveList={async (newList) => {
          const currentLists = activeProfile.customLists || [];
          const updatedLists = currentLists.some((l) => l.id === newList.id)
            ? currentLists.map((l) => (l.id === newList.id ? newList : l))
            : [...currentLists, newList];

          const saved = await updateActiveProfile({ customLists: updatedLists });
          if (saved) {
            showToast(`Custom list "${newList.name}" saved!`, 'success');
          }
        }}
      />

      {/* Create Profile Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          data-tv-modal="true"
          aria-label="Create new profile"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
        >
          <div className="w-full max-w-md bg-[#0D1117] border border-white/10 rounded-3xl p-6 space-y-6 shadow-2xl relative">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-white">Create New Profile</h3>
              <button
                type="button"
                data-tv-modal-close="true"
                disabled={isCreatingProfile}
                onClick={() => {
                  setShowCreateModal(false);
                  setCreateProfileError(null);
                }}
                className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProfileSubmit} className="space-y-4">
              {createProfileError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-medium flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{createProfileError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">Profile Name *</label>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={newProfileName}
                  onChange={(e) => {
                    setNewProfileName(e.target.value);
                    if (createProfileError) setCreateProfileError(null);
                  }}
                  placeholder="e.g. Family, Guest, Kids"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:border-white outline-none"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/60 border border-slate-800">
                <div>
                  <p className="text-xs font-bold text-white">Kids Mode Profile</p>
                  <p className="text-[10px] text-slate-400">Restricts titles to TV-PG/PG-13 and below</p>
                </div>
                <input
                  type="checkbox"
                  checked={isKids}
                  onChange={(e) => setIsKids(e.target.checked)}
                  className="w-4 h-4 accent-white cursor-pointer"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1.5">
                <label className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Optional 4–8 Digit PIN</span>
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Leave blank for open access"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono text-center tracking-widest text-xs focus:border-white outline-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={isCreatingProfile}
                  onClick={() => {
                    setShowCreateModal(false);
                    setCreateProfileError(null);
                  }}
                  className="flex-1 py-3 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingProfile}
                  className="flex-1 py-3 rounded-xl bg-white text-black text-xs font-bold shadow-lg disabled:opacity-50"
                >
                  {isCreatingProfile ? 'Creating...' : 'Create Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
