// ULTRA+ Who's Watching 2.0
// Refined profile selection, dynamic multi-profile management, categorized avatars, and custom image upload.

import React, { useState, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ProfileAvatar } from '../components/profile/ProfileAvatar';
import { AvatarCropModal } from '../components/profile/AvatarCropModal';
import { AvatarPickerSection } from '../components/profile/AvatarPickerSection';
import { UltraPlusLogo } from '../components/ui/UltraPlusLogo';
import { UserProfile, ProfileAgeType, UltraAgeBand } from '../types/index';
import { SUPPORTED_RATING_REGIONS, ULTRA_BAND_METADATA } from '../services/classification/regionMappings';
import { profileToAgePolicy } from '../services/classification/classificationEngine';
import {
  Plus,
  Pencil,
  Check,
  Lock,
  Shield,
  Trash2,
  X,
  LogOut,
  AlertCircle
} from 'lucide-react';
import { PRESET_AVATARS, ACCENT_COLOR_OPTIONS } from '../utils/profileCustomization';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { deleteProfileAvatarByUrl } from '../services/profileAvatarStorageService';

interface WhosWatchingPageProps {
  onNavigate: (path: string) => void;
}

export const WhosWatchingPage: React.FC<WhosWatchingPageProps> = ({ onNavigate }) => {
  const {
    user,
    profiles,
    activeProfile,
    selectProfileForSession,
    createNewProfile,
    updateUserProfile,
    deleteUserProfile,
    setProfileParentalPin,
    removeProfileParentalPin,
    signOutUser
  } = useAuth();
  const { showToast } = useToast();

  const [isManageMode, setIsManageMode] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [rememberProfile, setRememberProfile] = useState<boolean>(() => {
    return localStorage.getItem('ultra_remember_profile_device') === 'true';
  });

  // Edit Profile Modal State
  const [editingProfile, setEditingProfile] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editIsKids, setEditIsKids] = useState(false);
  const [editAgeBand, setEditAgeBand] = useState<UltraAgeBand>('18+');
  const [editProfileType, setEditProfileType] = useState<ProfileAgeType>('adult');
  const [editRatingRegion, setEditRatingRegion] = useState('US');
  const [editAccentColor, setEditAccentColor] = useState('#3B82F6');
  const [editAvatarType, setEditAvatarType] = useState<'initials' | 'preset' | 'custom'>('preset');
  const [editPresetAvatar, setEditPresetAvatar] = useState(PRESET_AVATARS[0].id);
  const [editCustomAvatarUrl, setEditCustomAvatarUrl] = useState<string | null>(null);
  const [editPin, setEditPin] = useState('');
  const [editCurrentPin, setEditCurrentPin] = useState('');
  const [editIsLocked, setEditIsLocked] = useState(false);
  const [confirmDeleteEdit, setConfirmDeleteEdit] = useState(false);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const editSubmitLockRef = useRef(false);
  const editSessionUploadedUrlRef = useRef<string | null>(null);

  // Create Profile Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newIsKids, setNewIsKids] = useState(false);
  const [newAgeBand, setNewAgeBand] = useState<UltraAgeBand>('18+');
  const [newRatingRegion, setNewRatingRegion] = useState('US');
  const [newAccentColor, setNewAccentColor] = useState('#3B82F6');
  const [newAvatarType, setNewAvatarType] = useState<'initials' | 'preset' | 'custom'>('preset');
  const [newPresetAvatar, setNewPresetAvatar] = useState(PRESET_AVATARS[0].id);
  const [newCustomAvatarUrl, setNewCustomAvatarUrl] = useState<string | null>(null);
  const [newPin, setNewPin] = useState('');
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const createSubmitLockRef = useRef(false);

  // Shared Crop Modal Target
  const [cropTarget, setCropTarget] = useState<'create' | 'edit' | null>(null);

  // PIN Verification Modal State
  const [pinPromptProfile, setPinPromptProfile] = useState<UserProfile | null>(null);
  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState(false);

  const shouldReduceMotion = useReducedMotion();
  const profileGridNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    loop: true,
    itemCount: profiles.length + (profiles.length < 6 ? 1 : 0),
    disabled: isTransitioning
  });

  useEffect(() => {
    document.title = "Who's Watching? — ULTRA+";
  }, []);

  useEffect(() => {
    if (!confirmSignOut) return;
    const timer = setTimeout(() => setConfirmSignOut(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmSignOut]);

  const handleProfileClick = (profile: UserProfile) => {
    if (isManageMode) {
      openEditModal(profile);
      return;
    }

    if (profile.hasPin || profile.isLocked) {
      setPinPromptProfile(profile);
      setEnteredPin('');
      setPinError(false);
      return;
    }

    void proceedWithProfile(profile);
  };

  const proceedWithProfile = async (profile: UserProfile, pin?: string): Promise<boolean> => {
    setSelectedProfileId(profile.id);
    setIsTransitioning(true);

    try {
      const success = await selectProfileForSession(profile.id, pin);
      if (success) {
        if (rememberProfile) {
          localStorage.setItem('ultra_remember_profile_device', 'true');
          localStorage.setItem('ultra_remembered_profile_id', profile.id);
        } else {
          localStorage.removeItem('ultra_remember_profile_device');
          localStorage.removeItem('ultra_remembered_profile_id');
        }

        let targetDestination = '/';
        try {
          const intended = sessionStorage.getItem('ultra_intended_destination');
          if (
            intended &&
            intended !== '/signin' &&
            intended !== '/signup' &&
            intended !== '/profiles' &&
            intended !== '/whos-watching'
          ) {
            targetDestination = intended;
            sessionStorage.removeItem('ultra_intended_destination');
          }
        } catch {}

        setTimeout(() => {
          onNavigate(targetDestination);
        }, 260);
        return true;
      } else {
        setIsTransitioning(false);
        setSelectedProfileId(null);
        return false;
      }
    } catch {
      setIsTransitioning(false);
      setSelectedProfileId(null);
      return false;
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinPromptProfile) return;

    if (!/^\d{4,8}$/.test(enteredPin.trim())) {
      setPinError(true);
      return;
    }

    const target = pinPromptProfile;
    const ok = await proceedWithProfile(target, enteredPin.trim());
    if (ok) {
      setPinPromptProfile(null);
    } else {
      setPinError(true);
    }
  };

  const setPin = (profile: UserProfile, openEdit = true) => {
    if (!openEdit) return;
    const resolvedType =
      profile.avatarType ||
      (profile.customAvatarUrl
        ? 'custom'
        : profile.presetAvatarId
        ? 'preset'
        : 'initials');
    const policy = profileToAgePolicy(profile, false);

    setEditingProfile(profile);
    setEditName(profile.displayName || profile.name || '');
    setEditIsKids(policy.isKids);
    setEditAgeBand(policy.maxAgeBand);
    setEditProfileType(policy.profileType);
    setEditRatingRegion(policy.ratingRegion);
    setEditAccentColor(profile.accentColor || '#3B82F6');
    setEditAvatarType(resolvedType);
    setEditPresetAvatar(profile.presetAvatarId || PRESET_AVATARS[0].id);
    setEditCustomAvatarUrl(profile.customAvatarUrl || null);
    setEditPin('');
    setEditCurrentPin('');
    setEditIsLocked(Boolean(profile.hasPin || profile.isLocked));
    setConfirmDeleteEdit(false);
    setEditError(null);
    editSessionUploadedUrlRef.current = null;
  };

  const openEditModal = (profile: UserProfile) => {
    setPin(profile, true);
  };

  const closeEditModal = () => {
    if (isSubmittingEdit) return;
    if (editSessionUploadedUrlRef.current && user?.id) {
      void deleteProfileAvatarByUrl(editSessionUploadedUrlRef.current, user.id);
      editSessionUploadedUrlRef.current = null;
    }
    setEditingProfile(null);
    setEditError(null);
  };

  const openCreateModal = () => {
    setNewProfileName('');
    setNewIsKids(false);
    setNewAgeBand('18+');
    setNewRatingRegion('US');
    setNewAccentColor('#3B82F6');
    setNewAvatarType('preset');
    setNewPresetAvatar(PRESET_AVATARS[profiles.length % PRESET_AVATARS.length]?.id || PRESET_AVATARS[0].id);
    setNewCustomAvatarUrl(null);
    setNewPin('');
    setCreateError(null);
    setIsCreateOpen(true);
  };

  const closeCreateModal = () => {
    if (isSubmittingCreate) return;
    if (newCustomAvatarUrl && user?.id) {
      void deleteProfileAvatarByUrl(newCustomAvatarUrl, user.id);
    }
    setIsCreateOpen(false);
    setCreateError(null);
    setNewCustomAvatarUrl(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editSubmitLockRef.current || isSubmittingEdit) return;
    setEditError(null);

    if (!editName.trim()) {
      const msg = 'Please enter a profile name.';
      setEditError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!editingProfile) return;

    const hadExistingPin = Boolean(editingProfile.hasPin || editingProfile.isLocked);
    if (editIsLocked && !hadExistingPin && !/^\d{4,8}$/.test(editPin)) {
      const msg = 'Please enter a 4 to 8 digit PIN to enable profile lock.';
      setEditError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!editIsLocked && hadExistingPin && !/^\d{4,8}$/.test(editCurrentPin)) {
      const msg = 'Enter the current PIN to disable profile lock.';
      setEditError(msg);
      showToast(msg, 'error');
      return;
    }

    editSubmitLockRef.current = true;
    setIsSubmittingEdit(true);
    try {
      const nextCustomUrl = editAvatarType === 'custom' ? editCustomAvatarUrl : null;
      const updates: Partial<UserProfile> = {
        name: editName.trim(),
        displayName: editName.trim(),
        isKids: editIsKids,
        kidsModeLocked: editIsKids,
        profileType: editProfileType,
        ageBand: editAgeBand,
        ratingRegion: editRatingRegion,
        accentColor: editAccentColor,
        avatarType: editAvatarType,
        presetAvatarId: editAvatarType === 'preset' ? editPresetAvatar : undefined,
        customAvatarUrl: nextCustomUrl,
        avatar:
          editAvatarType === 'custom'
            ? nextCustomUrl || ''
            : editAvatarType === 'preset'
            ? editPresetAvatar
            : '',
        isLocked: editIsLocked
      };

      const saved = await updateUserProfile(editingProfile.id, updates, {
        parentalPin: editCurrentPin.trim() || undefined
      });
      if (saved) {
        if (editIsLocked && /^\d{4,8}$/.test(editPin)) {
          await setProfileParentalPin({
            profileId: editingProfile.id,
            newPin: editPin,
            currentPin: editCurrentPin.trim() || undefined
          });
        } else if (!editIsLocked && hadExistingPin && /^\d{4,8}$/.test(editCurrentPin)) {
          await removeProfileParentalPin({
            profileId: editingProfile.id,
            currentPin: editCurrentPin.trim()
          });
        }

        if (editSessionUploadedUrlRef.current && editSessionUploadedUrlRef.current !== nextCustomUrl && user?.id) {
          void deleteProfileAvatarByUrl(editSessionUploadedUrlRef.current, user.id);
        }
        editSessionUploadedUrlRef.current = null;
        setEditingProfile(null);
        setEditError(null);
      } else {
        setEditError('Changes could not be saved. Verify your PIN (if loosening restrictions) and connection, then try again.');
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to update profile';
      setEditError(msg);
      showToast(msg, 'error');
    } finally {
      editSubmitLockRef.current = false;
      setIsSubmittingEdit(false);
    }
  };

  const handleDeleteProfile = async () => {
    if (!editingProfile || editSubmitLockRef.current || isSubmittingEdit) return;
    setEditError(null);

    if (profiles.length <= 1) {
      const msg = 'You must have at least one profile on your account.';
      setEditError(msg);
      showToast(msg, 'error');
      return;
    }

    if (!confirmDeleteEdit) {
      setConfirmDeleteEdit(true);
      return;
    }

    editSubmitLockRef.current = true;
    setIsSubmittingEdit(true);
    try {
      const deleted = await deleteUserProfile(editingProfile.id);
      if (deleted) {
        if (editSessionUploadedUrlRef.current && user?.id) {
          void deleteProfileAvatarByUrl(editSessionUploadedUrlRef.current, user.id);
          editSessionUploadedUrlRef.current = null;
        }
        setEditingProfile(null);
      } else {
        setEditError('Could not delete this profile. Please verify your session and try again.');
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to delete profile';
      setEditError(msg);
      showToast(msg, 'error');
    } finally {
      editSubmitLockRef.current = false;
      setIsSubmittingEdit(false);
      setConfirmDeleteEdit(false);
    }
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createSubmitLockRef.current || isSubmittingCreate) return;
    setCreateError(null);

    const trimmedName = newProfileName.trim();
    if (!trimmedName) {
      const msg = 'Please enter a profile name.';
      setCreateError(msg);
      showToast(msg, 'error');
      return;
    }

    if (profiles.length >= 6) {
      const msg = 'Maximum of 6 profiles reached for this account.';
      setCreateError(msg);
      showToast(msg, 'error');
      return;
    }

    if (newPin && !/^\d{4,8}$/.test(newPin)) {
      const msg = 'PIN must be 4 to 8 numeric digits.';
      setCreateError(msg);
      showToast(msg, 'error');
      return;
    }

    createSubmitLockRef.current = true;
    setIsSubmittingCreate(true);
    try {
      const resolvedCustom = newAvatarType === 'custom' ? newCustomAvatarUrl : null;
      const created = await createNewProfile(
        trimmedName,
        newIsKids,
        resolvedCustom || undefined,
        newPin || undefined,
        {
          avatarType: newAvatarType,
          presetAvatarId: newPresetAvatar,
          customAvatarUrl: resolvedCustom,
          accentColor: newAccentColor,
          ageBand: newAgeBand,
          ratingRegion: newRatingRegion,
          profileType: newIsKids ? 'child' : newAgeBand === '18+' ? 'adult' : 'teen'
        }
      );

      if (created) {
        if (newCustomAvatarUrl && newCustomAvatarUrl !== resolvedCustom && user?.id) {
          void deleteProfileAvatarByUrl(newCustomAvatarUrl, user.id);
        }
        setIsCreateOpen(false);
        setCreateError(null);
        setNewProfileName('');
        setNewIsKids(false);
        setNewCustomAvatarUrl(null);
        setNewPin('');
      } else {
        setCreateError('Profile could not be saved. Please try again.');
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to create profile.';
      setCreateError(msg);
      showToast(msg, 'error');
    } finally {
      createSubmitLockRef.current = false;
      setIsSubmittingCreate(false);
    }
  };


  const editPreviewProfile: UserProfile | null = editingProfile
    ? {
        ...editingProfile,
        name: editName || editingProfile.name,
        displayName: editName || editingProfile.displayName,
        accentColor: editAccentColor,
        avatarType: editAvatarType,
        presetAvatarId: editPresetAvatar,
        customAvatarUrl: editCustomAvatarUrl
      }
    : null;

  const createPreviewProfile: UserProfile = {
    id: 'preview_new',
    name: newProfileName || 'New Profile',
    displayName: newProfileName || 'New Profile',
    avatar: '',
    avatarType: newAvatarType,
    presetAvatarId: newPresetAvatar,
    customAvatarUrl: newCustomAvatarUrl,
    accentColor: newAccentColor,
    isKids: newIsKids,
    favoriteGenres: [],
    createdAt: new Date().toISOString()
  };

  return (
    <div className="min-h-screen w-full bg-[#060709] text-white flex flex-col justify-between px-4 sm:px-8 py-6 sm:py-10 select-none overflow-x-hidden">
      {/* Minimal Header — ULTRA+ Wordmark + Discreet Sign Out */}
      <header data-tv-zone="profiles-header" className="w-full max-w-6xl mx-auto flex items-center justify-between">
        <div className="flex items-center">
          <UltraPlusLogo size="md" forceMode="dark" />
        </div>

        {user && (
          <div className="flex items-center gap-2">
            {confirmSignOut ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void signOutUser();
                    onNavigate('/');
                  }}
                  className="min-h-[40px] px-3.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Confirm Sign Out
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSignOut(false)}
                  className="min-h-[40px] px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 text-xs font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSignOut(true)}
                className="min-h-[40px] px-3.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-slate-300 hover:text-white text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="w-full max-w-5xl mx-auto my-auto py-8 sm:py-12 flex flex-col items-center">
        {/* Clean Heading Block (No Nebula font here — reserved strictly for ULTRA+ wordmark) */}
        <div className="text-center space-y-2.5 mb-10 sm:mb-14">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white">
            Who&apos;s Watching?
          </h1>
          <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            {isManageMode
              ? 'Select a profile to edit its name, avatar, parental controls, or PIN.'
              : 'Select a profile to continue watching.'}
          </p>
        </div>

        {/* Stable, Uniform Profile Cards Row / Grid */}
        <div
          ref={profileGridNav.containerRef}
          {...profileGridNav.containerProps}
          data-tv-group="grid"
          className="w-full flex flex-wrap items-start justify-center gap-x-6 gap-y-8 sm:gap-x-9 sm:gap-y-10"
          role="list"
          aria-label="User profiles"
        >
          {profiles.map((profile, index) => {
            const isLaunching = selectedProfileId === profile.id;
            const isFaded = isTransitioning && !isLaunching;
            const isCurrentActive = activeProfile?.id === profile.id;
            const profileAccent = profile.accentColor || '#3B82F6';
            const canInteract = !isTransitioning;
            const itemDisabled = isTransitioning && !isLaunching;
            const { tabIndex, onKeyDown, ...arrowAttrs } = profileGridNav.getItemProps(index, {
              disabled: itemDisabled
            });

            return (
              <motion.button
                key={profile.id}
                {...arrowAttrs}
                data-tv-grid-item="true"
                tabIndex={tabIndex}
                onKeyDown={onKeyDown}
                type="button"
                onClick={() => canInteract && handleProfileClick(profile)}
                disabled={itemDisabled}
                aria-label={`${profile.displayName || profile.name}${profile.isKids ? ', Kids profile' : ''}${profile.isLocked ? ', PIN locked' : ''}`}
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={{
                  opacity: isFaded ? 0.25 : 1,
                  y: 0,
                  scale: isLaunching ? (shouldReduceMotion ? 1 : 1.04) : isFaded ? (shouldReduceMotion ? 1 : 0.96) : 1
                }}
                whileHover={
                  canInteract && !shouldReduceMotion
                    ? 'hover'
                    : undefined
                }
                whileTap={
                  canInteract && !shouldReduceMotion
                    ? { scale: 0.97 }
                    : undefined
                }
                transition={{
                  opacity: { duration: 0.25, delay: index * 0.035 },
                  y: { duration: 0.3, delay: index * 0.035, ease: [0.22, 1, 0.36, 1] },
                  scale: { type: 'spring', stiffness: 360, damping: 28 }
                }}
                className="group w-[132px] sm:w-[156px] md:w-[172px] flex flex-col items-center text-center rounded-2xl p-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 cursor-pointer"
              >
                {/* Circular Avatar Container */}
                <motion.div
                  className="relative"
                  variants={{
                    hover: {
                      y: -5,
                      scale: 1.035,
                      transition: { type: 'spring', stiffness: 380, damping: 24, mass: 0.75 }
                    }
                  }}
                >
                  {/* Subtle Ambient Accent Halo on Hover */}
                  {!isManageMode && (
                    <motion.div
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-2 rounded-full blur-xl"
                      style={{ backgroundColor: profileAccent }}
                      initial={{ opacity: 0, scale: 0.9 }}
                      variants={{
                        hover: {
                          opacity: 0.22,
                          scale: 1.04,
                          transition: { duration: 0.25, ease: 'easeOut' }
                        }
                      }}
                    />
                  )}

                  <div
                    className={`relative w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36 rounded-full p-[3px] transition-[box-shadow,border-color] duration-200 ${
                      isLaunching
                        ? 'ring-2 ring-white shadow-[0_0_24px_rgba(255,255,255,0.28)]'
                        : isManageMode
                        ? 'ring-2 ring-dashed ring-amber-400/75 group-hover:ring-amber-300'
                        : isCurrentActive
                        ? 'ring-2 ring-white/55 group-hover:ring-white group-hover:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.75)]'
                        : 'ring-1 ring-white/15 group-hover:ring-2 group-hover:ring-white/90 group-hover:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.75)]'
                    }`}
                  >
                    <ProfileAvatar
                      profile={profile}
                      size="2xl"
                      showFrame={false}
                      className="!w-full !h-full"
                    />

                    {/* Subtle Manage Overlay */}
                    {isManageMode && (
                      <div className="absolute inset-[3px] rounded-full bg-black/55 backdrop-blur-[2px] flex items-center justify-center transition-colors group-hover:bg-black/40">
                        <div className="w-10 h-10 rounded-full bg-white/15 border border-white/35 flex items-center justify-center text-white">
                          <Pencil className="w-4 h-4" />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Lock Indicator */}
                  {(profile.hasPin || profile.isLocked) && !isManageMode && (
                    <span
                      className="absolute bottom-1 right-1 w-7 h-7 rounded-full bg-[#0D1017] border border-white/20 flex items-center justify-center text-slate-300 shadow-md"
                      title="PIN locked"
                    >
                      <Lock className="w-3.5 h-3.5" />
                    </span>
                  )}
                </motion.div>

                {/* Profile Name & Subtle Indicator */}
                <motion.div
                  className="mt-3.5 w-full space-y-1"
                  variants={{
                    hover: {
                      y: -1,
                      transition: { type: 'spring', stiffness: 360, damping: 26 }
                    }
                  }}
                >
                  <span
                    className={`block text-sm sm:text-base font-semibold tracking-tight truncate transition-colors duration-200 ${
                      isLaunching
                        ? 'text-white'
                        : isManageMode
                        ? 'text-amber-300 group-hover:text-amber-200'
                        : 'text-slate-200 group-hover:text-white'
                    }`}
                  >
                    {profile.displayName || profile.name}
                  </span>

                  {/* Restrained Status Line (Kids / Band / Active / Edit) */}
                  <div className="min-h-[18px] flex items-center justify-center gap-1.5 text-[11px] font-medium">
                    {isManageMode ? (
                      <span className="text-slate-400">Edit profile</span>
                    ) : profile.isKids ? (
                      <span className="text-amber-400/90 flex items-center gap-1">
                        <Shield className="w-3 h-3" />
                        Kids • {profileToAgePolicy(profile, false).maxAgeBand}
                      </span>
                    ) : isCurrentActive ? (
                      <span className="text-slate-400 flex items-center gap-1.5">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: profileAccent }}
                        />
                        Active{profileToAgePolicy(profile, false).maxAgeBand !== '18+' ? ` • ${profileToAgePolicy(profile, false).maxAgeBand}` : ''}
                      </span>
                    ) : profileToAgePolicy(profile, false).maxAgeBand !== '18+' ? (
                      <span className="text-slate-400">
                        {profileToAgePolicy(profile, false).maxAgeBand}
                      </span>
                    ) : null}
                  </div>
                </motion.div>
              </motion.button>
            );
          })}

          {/* Add Profile Card */}
          {profiles.length < 6 && (
            <motion.button
              {...profileGridNav.getItemProps(profiles.length)}
              data-tv-grid-item="true"
              type="button"
              onClick={openCreateModal}
              aria-label="Add new profile"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={!shouldReduceMotion ? 'hover' : undefined}
              whileTap={!shouldReduceMotion ? { scale: 0.97 } : undefined}
              transition={{
                opacity: { duration: 0.25, delay: profiles.length * 0.035 },
                y: { duration: 0.3, delay: profiles.length * 0.035, ease: [0.22, 1, 0.36, 1] },
                scale: { type: 'spring', stiffness: 360, damping: 28 }
              }}
              className="group w-[132px] sm:w-[156px] md:w-[172px] flex flex-col items-center text-center rounded-2xl p-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 cursor-pointer"
            >
              <motion.div
                className="w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36 rounded-full border border-dashed border-white/20 group-hover:border-white/60 bg-[#0D1017] group-hover:bg-[#121620] flex items-center justify-center transition-colors duration-200"
                variants={{
                  hover: {
                    y: -5,
                    scale: 1.035,
                    transition: { type: 'spring', stiffness: 380, damping: 24, mass: 0.75 }
                  }
                }}
              >
                <Plus className="w-8 h-8 sm:w-9 sm:h-9 text-slate-400 group-hover:text-white transition-colors duration-200" />
              </motion.div>

              <motion.div
                className="mt-3.5 w-full space-y-1"
                variants={{
                  hover: {
                    y: -1,
                    transition: { type: 'spring', stiffness: 360, damping: 26 }
                  }
                }}
              >
                <span className="block text-sm sm:text-base font-medium text-slate-400 group-hover:text-white transition-colors duration-200">
                  Add Profile
                </span>
                <div className="min-h-[18px]" />
              </motion.div>
            </motion.button>
          )}
        </div>

        {/* Footer Controls: Manage Toggle & Remember Device */}
        <div data-tv-zone="profiles-footer" className="mt-10 sm:mt-14 flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={() => setIsManageMode((prev) => !prev)}
            className={`min-h-[44px] px-6 rounded-xl text-xs sm:text-sm font-semibold tracking-wide transition-colors cursor-pointer flex items-center gap-2 border ${
              isManageMode
                ? 'bg-white text-black border-white hover:bg-slate-200'
                : 'bg-[#0D1017] hover:bg-[#151A25] text-slate-200 border-white/15 hover:border-white/30'
            }`}
          >
            {isManageMode ? (
              <>
                <Check className="w-4 h-4" />
                <span>Done</span>
              </>
            ) : (
              <>
                <Pencil className="w-3.5 h-3.5" />
                <span>Manage Profiles</span>
              </>
            )}
          </button>

          <label className="flex items-center gap-2.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer transition-colors min-h-[36px]">
            <input
              type="checkbox"
              checked={rememberProfile}
              onChange={(e) => setRememberProfile(e.target.checked)}
              className="w-4 h-4 accent-white rounded cursor-pointer"
            />
            <span>Remember this profile on this device</span>
          </label>
        </div>
      </main>

      {/* Subtle Bottom Attribution */}
      <footer className="w-full text-center py-2 text-[11px] text-slate-500">
        <span>ULTRA+ by ULTRAGLITCH</span>
      </footer>

      {/* PIN VERIFICATION MODAL */}
      {pinPromptProfile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          data-tv-modal="true"
          aria-label="Enter profile PIN"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#0D1017] border border-white/10 p-6 sm:p-7 space-y-6 shadow-2xl relative text-center">
            <button
              type="button"
              data-tv-modal-close="true"
              onClick={() => setPinPromptProfile(null)}
              className="absolute top-3.5 right-3.5 min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close PIN prompt"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex flex-col items-center gap-3">
              <ProfileAvatar profile={pinPromptProfile} size="lg" showFrame={false} />
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-white">Profile Locked</h2>
                <p className="text-xs text-slate-400">
                  Enter 4-digit PIN for {pinPromptProfile.displayName || pinPromptProfile.name}
                </p>
              </div>
            </div>

            <form onSubmit={handlePinSubmit} className="space-y-4">
              <div>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  placeholder="••••"
                  value={enteredPin}
                  onChange={(e) => {
                    setEnteredPin(e.target.value.replace(/\D/g, ''));
                    setPinError(false);
                  }}
                  className={`w-full text-center text-2xl tracking-[0.5em] py-3 rounded-xl bg-[#07090D] border ${
                    pinError ? 'border-rose-500' : 'border-white/15 focus:border-white'
                  } text-white font-mono focus:outline-none`}
                />
                {pinError && (
                  <p className="text-xs text-rose-400 mt-1.5 font-medium">Incorrect PIN code</p>
                )}
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setPinPromptProfile(null)}
                  className="flex-1 min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 font-semibold text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-white text-black hover:bg-slate-200 font-bold text-xs cursor-pointer transition-colors"
                >
                  Unlock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PROFILE MODAL */}
      {editingProfile && editPreviewProfile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-150 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          data-tv-modal="true"
          aria-label="Edit profile"
        >
          <div className="w-full max-w-xl my-6 rounded-2xl bg-[#0D1017] border border-white/10 p-5 sm:p-7 space-y-6 shadow-2xl relative max-h-[92vh] overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h2 className="text-lg font-bold text-white">Edit Profile</h2>
              <button
                type="button"
                data-tv-modal-close="true"
                onClick={closeEditModal}
                disabled={isSubmittingEdit}
                className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                aria-label="Close edit profile"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-6">
              {editError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-medium flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              {/* Live Avatar Preview + Name */}
              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-[#07090D] border border-white/10">
                <ProfileAvatar profile={editPreviewProfile} size="xl" showFrame={false} />
                <div className="w-full flex-1 space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Profile Name</label>
                  <input
                    type="text"
                    required
                    maxLength={30}
                    value={editName}
                    onChange={(e) => {
                      setEditName(e.target.value);
                      if (editError) setEditError(null);
                    }}
                    placeholder="Profile name"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#121620] border border-white/15 focus:border-white text-white text-sm font-semibold focus:outline-none"
                  />
                </div>
              </div>

              {/* Avatar Browser & Uploader */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block">Profile Avatar</label>
                <AvatarPickerSection
                  avatarType={editAvatarType}
                  presetAvatarId={editPresetAvatar}
                  customAvatarUrl={editCustomAvatarUrl}
                  onSelectInitials={() => setEditAvatarType('initials')}
                  onSelectPreset={(presetId) => {
                    setEditPresetAvatar(presetId);
                    setEditAvatarType('preset');
                  }}
                  onOpenUploader={() => setCropTarget('edit')}
                  onRemoveCustomAvatar={() => {
                    if (editSessionUploadedUrlRef.current && user?.id) {
                      void deleteProfileAvatarByUrl(editSessionUploadedUrlRef.current, user.id);
                      editSessionUploadedUrlRef.current = null;
                    }
                    setEditCustomAvatarUrl(null);
                    setEditAvatarType('preset');
                  }}
                />
              </div>

              {/* Accent Color */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block">Accent Color</label>
                <div className="flex flex-wrap gap-2.5">
                  {ACCENT_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setEditAccentColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      className={`w-8 h-8 rounded-full transition-transform cursor-pointer ${
                        editAccentColor === c.hex
                          ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0D1017] scale-105'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                      title={c.name}
                      aria-label={`Select ${c.name} accent color`}
                    />
                  ))}
                </div>
              </div>

              {/* Controls: Kids, Age Band, Region & PIN Lock */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="p-3.5 rounded-xl bg-[#07090D] border border-white/10 flex items-center justify-between gap-3 cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <Shield className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-white">Kids Profile</div>
                      <div className="text-[11px] text-slate-400">Child-safe catalog & lock</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={editIsKids}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEditIsKids(checked);
                      if (checked) {
                        setEditProfileType('child');
                        setEditAgeBand((prev) => (prev === 'All' || prev === '7+' ? prev : '7+'));
                      } else if (editProfileType === 'child') {
                        setEditProfileType('adult');
                      }
                    }}
                    className="w-4 h-4 accent-amber-400 rounded cursor-pointer"
                  />
                </label>

                <label className="p-3.5 rounded-xl bg-[#07090D] border border-white/10 flex items-center justify-between gap-3 cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <Lock className="w-4 h-4 text-slate-300 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-white">PIN Lock</div>
                      <div className="text-[11px] text-slate-400">4–8 digit access code</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={editIsLocked}
                    onChange={(e) => setEditIsLocked(e.target.checked)}
                    className="w-4 h-4 accent-white rounded cursor-pointer"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">Max Age Band</label>
                  <select
                    value={editAgeBand}
                    onChange={(e) => setEditAgeBand(e.target.value as UltraAgeBand)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#07090D] border border-white/15 text-xs font-semibold text-white outline-none"
                  >
                    {ULTRA_BAND_METADATA.map((b) => (
                      <option key={b.band} value={b.band}>
                        {b.band} ({b.ageRangeLabel})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">Rating Region</label>
                  <select
                    value={editRatingRegion}
                    onChange={(e) => setEditRatingRegion(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#07090D] border border-white/15 text-xs font-semibold text-white outline-none"
                  >
                    {SUPPORTED_RATING_REGIONS.map((reg) => (
                      <option key={reg.code} value={reg.code}>
                        {reg.code} — {reg.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(editingProfile?.hasPin || editingProfile?.isLocked || editIsLocked) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(editingProfile?.hasPin || editingProfile?.isLocked) && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-300 block">
                        Current PIN (required to change/unlock/loosen)
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={editCurrentPin}
                        onChange={(e) => setEditCurrentPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="Current PIN"
                        className="w-full min-h-[42px] px-4 rounded-xl bg-[#07090D] border border-white/15 focus:border-white text-white font-mono text-center tracking-widest text-sm focus:outline-none"
                      />
                    </div>
                  )}
                  {editIsLocked && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-300 block">
                        {editingProfile?.hasPin ? 'New PIN (optional)' : 'Set 4–8 Digit PIN'}
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={editPin}
                        onChange={(e) => setEditPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="4–8 digits"
                        className="w-full min-h-[42px] px-4 rounded-xl bg-[#07090D] border border-white/15 focus:border-white text-white font-mono text-center tracking-widest text-sm focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Actions Footer */}
              <div className="flex flex-wrap items-center justify-between pt-4 border-t border-white/10 gap-3">
                {profiles.length > 1 ? (
                  confirmDeleteEdit ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDeleteProfile}
                        disabled={isSubmittingEdit}
                        className="min-h-[44px] px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteEdit(false)}
                        className="min-h-[44px] px-3 rounded-xl bg-white/[0.06] text-slate-300 text-xs font-medium cursor-pointer"
                      >
                        Keep
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleDeleteProfile}
                      className="min-h-[44px] px-3.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Profile</span>
                    </button>
                  )
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={closeEditModal}
                    disabled={isSubmittingEdit}
                    className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 font-semibold text-xs cursor-pointer transition-colors disabled:opacity-40"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingEdit}
                    className="min-h-[44px] px-5 rounded-xl bg-white text-black hover:bg-slate-200 font-bold text-xs disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    {isSubmittingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE PROFILE MODAL */}
      {isCreateOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-150 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          data-tv-modal="true"
          aria-label="Create new profile"
        >
          <div className="w-full max-w-xl my-6 rounded-2xl bg-[#0D1017] border border-white/10 p-5 sm:p-7 space-y-6 shadow-2xl relative max-h-[92vh] overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h2 className="text-lg font-bold text-white">Create Profile</h2>
              <button
                type="button"
                data-tv-modal-close="true"
                onClick={closeCreateModal}
                disabled={isSubmittingCreate}
                className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                aria-label="Close create profile"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProfile} className="space-y-6">
              {createError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-medium flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              {/* Live Avatar Preview + Name */}
              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-[#07090D] border border-white/10">
                <ProfileAvatar profile={createPreviewProfile} size="xl" showFrame={false} />
                <div className="w-full flex-1 space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Profile Name *</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    maxLength={30}
                    value={newProfileName}
                    onChange={(e) => {
                      setNewProfileName(e.target.value);
                      if (createError) setCreateError(null);
                    }}
                    placeholder="e.g. Jordan, Living Room"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#121620] border border-white/15 focus:border-white text-white text-sm font-semibold focus:outline-none"
                  />
                </div>
              </div>

              {/* Avatar Browser & Uploader */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block">Profile Avatar</label>
                <AvatarPickerSection
                  avatarType={newAvatarType}
                  presetAvatarId={newPresetAvatar}
                  customAvatarUrl={newCustomAvatarUrl}
                  onSelectInitials={() => setNewAvatarType('initials')}
                  onSelectPreset={(presetId) => {
                    setNewPresetAvatar(presetId);
                    setNewAvatarType('preset');
                  }}
                  onOpenUploader={() => setCropTarget('create')}
                  onRemoveCustomAvatar={() => {
                    if (newCustomAvatarUrl && user?.id) {
                      void deleteProfileAvatarByUrl(newCustomAvatarUrl, user.id);
                    }
                    setNewCustomAvatarUrl(null);
                    setNewAvatarType('preset');
                  }}
                />
              </div>

              {/* Accent Color */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block">Accent Color</label>
                <div className="flex flex-wrap gap-2.5">
                  {ACCENT_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setNewAccentColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      className={`w-8 h-8 rounded-full transition-transform cursor-pointer ${
                        newAccentColor === c.hex
                          ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0D1017] scale-105'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                      title={c.name}
                      aria-label={`Select ${c.name} accent color`}
                    />
                  ))}
                </div>
              </div>

              {/* Kids, Age Band, Region & Optional PIN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="p-3.5 rounded-xl bg-[#07090D] border border-white/10 flex items-center justify-between gap-3 cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <Shield className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-white">Kids Profile</div>
                      <div className="text-[11px] text-slate-400">Child-safe catalog (7+ max)</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={newIsKids}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setNewIsKids(checked);
                      setNewAgeBand(checked ? '7+' : '18+');
                    }}
                    className="w-4 h-4 accent-amber-400 rounded cursor-pointer"
                  />
                </label>

                <div className="p-3.5 rounded-xl bg-[#07090D] border border-white/10 space-y-1.5">
                  <label className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-300" />
                    <span>Optional 4–8 Digit PIN</span>
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Leave blank for open"
                    className="w-full px-3 py-1.5 rounded-lg bg-[#121620] border border-white/10 focus:border-white text-white font-mono text-center tracking-widest text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">Age Band Limit</label>
                  <select
                    value={newAgeBand}
                    onChange={(e) => setNewAgeBand(e.target.value as UltraAgeBand)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#07090D] border border-white/15 text-xs font-semibold text-white outline-none"
                  >
                    {ULTRA_BAND_METADATA.map((b) => (
                      <option key={b.band} value={b.band}>
                        {b.band} ({b.ageRangeLabel})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">Rating Region</label>
                  <select
                    value={newRatingRegion}
                    onChange={(e) => setNewRatingRegion(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#07090D] border border-white/15 text-xs font-semibold text-white outline-none"
                  >
                    {SUPPORTED_RATING_REGIONS.map((reg) => (
                      <option key={reg.code} value={reg.code}>
                        {reg.code} — {reg.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={closeCreateModal}
                  disabled={isSubmittingCreate}
                  className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 font-semibold text-xs cursor-pointer transition-colors disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCreate}
                  className="min-h-[44px] px-5 rounded-xl bg-white text-black hover:bg-slate-200 font-bold text-xs disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {isSubmittingCreate ? 'Creating...' : 'Create Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CUSTOM AVATAR UPLOAD & CROPPER MODAL */}
      <AvatarCropModal
        isOpen={cropTarget !== null}
        onClose={() => setCropTarget(null)}
        userId={user?.id}
        profileId={cropTarget === 'edit' ? editingProfile?.id : `new_${profiles.length + 1}`}
        onCropComplete={(uploadedUrl) => {
          if (cropTarget === 'edit') {
            if (editSessionUploadedUrlRef.current && editSessionUploadedUrlRef.current !== uploadedUrl && user?.id) {
              void deleteProfileAvatarByUrl(editSessionUploadedUrlRef.current, user.id);
            }
            editSessionUploadedUrlRef.current = uploadedUrl;
            setEditCustomAvatarUrl(uploadedUrl);
            setEditAvatarType('custom');
          } else if (cropTarget === 'create') {
            if (newCustomAvatarUrl && newCustomAvatarUrl !== uploadedUrl && user?.id) {
              void deleteProfileAvatarByUrl(newCustomAvatarUrl, user.id);
            }
            setNewCustomAvatarUrl(uploadedUrl);
            setNewAvatarType('custom');
          }
          setCropTarget(null);
        }}
      />
    </div>
  );
};
