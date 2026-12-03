// Reusable Age Personalisation & Parental Controls Editor
// Works for both signed-in member profiles (server PIN + Supabase) and Guest local-browser policies.

import React, { useState, useMemo } from 'react';
import {
  ProfileAgePolicy,
  ProfileAgeType,
  UltraAgeBand,
  UnknownRatingPolicy
} from '../../types/classification';
import {
  SUPPORTED_RATING_REGIONS,
  ULTRA_BAND_METADATA,
  ULTRA_BAND_ORDER
} from '../../services/classification/regionMappings';
import {
  ageFromBirthYear,
  resolveNonLooseningAgeCeiling
} from '../../services/classification/classificationEngine';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Shield, Lock, Globe, AlertTriangle, Plus, X, KeyRound } from 'lucide-react';

export interface ParentalControlsDraft {
  profileType: ProfileAgeType;
  isKids: boolean;
  kidsModeLocked: boolean;
  age: number | null;
  birthYear: number | null;
  maxAgeBand: UltraAgeBand;
  ratingRegion: string;
  unknownRatingPolicy: UnknownRatingPolicy;
  blockedTmdbIds: number[];
}

interface ParentalControlsEditorProps {
  profileId: string;
  isGuest: boolean;
  currentPolicy: ProfileAgePolicy;
  onSavePolicy: (
    next: ParentalControlsDraft,
    auth: { parentalPin?: string }
  ) => Promise<boolean>;
  showSaveButton?: boolean;
  onChangeDraft?: (draft: ParentalControlsDraft, parentalPin?: string) => void;
}

export const ParentalControlsEditor: React.FC<ParentalControlsEditorProps> = ({
  profileId,
  isGuest,
  currentPolicy,
  onSavePolicy,
  showSaveButton = true,
  onChangeDraft
}) => {
  const { setProfileParentalPin, removeProfileParentalPin } = useAuth();
  const { showToast } = useToast();

  const [draft, setDraft] = useState<ParentalControlsDraft>(() => ({
    profileType: currentPolicy.profileType,
    isKids: currentPolicy.isKids,
    kidsModeLocked: currentPolicy.kidsModeLocked,
    age: currentPolicy.age ?? null,
    birthYear: currentPolicy.birthYear ?? null,
    maxAgeBand: currentPolicy.maxAgeBand,
    ratingRegion: currentPolicy.ratingRegion,
    unknownRatingPolicy: currentPolicy.unknownRatingPolicy,
    blockedTmdbIds: currentPolicy.blockedTmdbIds || []
  }));

  const [ageInput, setAgeInput] = useState<string>(
    typeof currentPolicy.age === 'number' ? String(currentPolicy.age) : ''
  );
  const [birthYearInput, setBirthYearInput] = useState<string>(
    typeof currentPolicy.birthYear === 'number' ? String(currentPolicy.birthYear) : ''
  );
  const [ageConstrainedNote, setAgeConstrainedNote] = useState<string | null>(null);
  const [blockIdInput, setBlockIdInput] = useState('');

  // PIN states
  const [hasPin, setHasPin] = useState<boolean>(currentPolicy.hasPin);
  const [authPinForSave, setAuthPinForSave] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [currentPinForChange, setCurrentPinForChange] = useState('');
  const [isPinBusy, setIsPinBusy] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const updateDraft = (patch: Partial<ParentalControlsDraft>, pinVal = authPinForSave) => {
    setDraft((prev) => {
      const merged = { ...prev, ...patch };
      onChangeDraft?.(merged, pinVal);
      return merged;
    });
  };

  const requiresPinToSave = useMemo(() => {
    if (!hasPin) return false;
    const isLooseningBand = ULTRA_BAND_ORDER[draft.maxAgeBand] > ULTRA_BAND_ORDER[currentPolicy.maxAgeBand];
    const isExitingKids = currentPolicy.isKids && !draft.isKids;
    const isLooseningUnknown =
      draft.unknownRatingPolicy === 'allow' && currentPolicy.unknownRatingPolicy !== 'allow';
    return isLooseningBand || isExitingKids || isLooseningUnknown;
  }, [hasPin, draft.maxAgeBand, draft.isKids, draft.unknownRatingPolicy, currentPolicy]);

  const handleProfileTypeSelect = (nextType: ProfileAgeType) => {
    if (nextType === 'child') {
      updateDraft({
        profileType: 'child',
        isKids: true,
        kidsModeLocked: true,
        maxAgeBand: ULTRA_BAND_ORDER[draft.maxAgeBand] <= ULTRA_BAND_ORDER['7+'] ? draft.maxAgeBand : '7+',
        unknownRatingPolicy: 'block'
      });
    } else if (nextType === 'teen') {
      updateDraft({
        profileType: 'teen',
        isKids: false,
        kidsModeLocked: false,
        maxAgeBand: ULTRA_BAND_ORDER[draft.maxAgeBand] <= ULTRA_BAND_ORDER['16+'] ? draft.maxAgeBand : '13+',
        unknownRatingPolicy: draft.unknownRatingPolicy === 'allow' ? 'conservative_13_plus' : draft.unknownRatingPolicy
      });
    } else if (nextType === 'adult') {
      updateDraft({
        profileType: 'adult',
        isKids: false,
        kidsModeLocked: false,
        maxAgeBand: '18+'
      });
    } else {
      updateDraft({ profileType: 'custom' });
    }
  };

  const applyAgeCalculation = (nextAgeStr: string, nextYearStr: string) => {
    const parsedAge = nextAgeStr.trim() ? parseInt(nextAgeStr.trim(), 10) : null;
    const parsedYear = nextYearStr.trim() ? parseInt(nextYearStr.trim(), 10) : null;
    const resolvedAge =
      parsedAge !== null && Number.isFinite(parsedAge) && parsedAge >= 0 && parsedAge <= 120
        ? parsedAge
        : parsedYear !== null
        ? ageFromBirthYear(parsedYear)
        : null;

    if (resolvedAge === null) {
      setAgeConstrainedNote(null);
      updateDraft({
        age: parsedAge !== null && Number.isFinite(parsedAge) ? parsedAge : null,
        birthYear: parsedYear !== null && Number.isFinite(parsedYear) ? parsedYear : null
      });
      return;
    }

    const ceiling = resolveNonLooseningAgeCeiling({
      existingMaxBand: draft.maxAgeBand,
      age: resolvedAge,
      birthYear: parsedYear,
      isKids: draft.isKids,
      hasExistingRestriction: currentPolicy.isKids || ULTRA_BAND_ORDER[draft.maxAgeBand] < ULTRA_BAND_ORDER['18+']
    });

    if (ceiling.wasConstrainedByExistingStricterLimit) {
      setAgeConstrainedNote(
        `Age ${resolvedAge} suggests ${ceiling.suggestedBand}, but your existing stricter ${ceiling.effectiveBand} limit remains intact unless loosened manually.`
      );
    } else {
      setAgeConstrainedNote(`Suggested limit for age ${resolvedAge}: ULTRA+ ${ceiling.suggestedBand}`);
    }

    updateDraft({
      age: resolvedAge,
      birthYear: parsedYear,
      maxAgeBand: ceiling.effectiveBand
    });
  };

  const handleAddBlockedId = () => {
    const numeric = parseInt(blockIdInput.trim(), 10);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      showToast('Enter a valid numeric TMDB ID.', 'warning');
      return;
    }
    if (!draft.blockedTmdbIds.includes(numeric)) {
      updateDraft({ blockedTmdbIds: [...draft.blockedTmdbIds, numeric] });
    }
    setBlockIdInput('');
  };

  const handleSetOrUpdatePin = async () => {
    if (!/^\d{4,8}$/.test(newPinInput.trim())) {
      showToast('Parental PIN must be 4 to 8 numeric digits.', 'error');
      return;
    }
    if (hasPin && !/^\d{4,8}$/.test(currentPinForChange.trim())) {
      showToast('Enter your current PIN to change it.', 'error');
      return;
    }
    setIsPinBusy(true);
    try {
      const ok = await setProfileParentalPin({
        profileId: isGuest ? 'guest' : profileId,
        newPin: newPinInput.trim(),
        currentPin: hasPin ? currentPinForChange.trim() : undefined
      });
      if (ok) {
        setHasPin(true);
        setNewPinInput('');
        setCurrentPinForChange('');
      }
    } finally {
      setIsPinBusy(false);
    }
  };

  const handleRemovePin = async () => {
    if (!/^\d{4,8}$/.test(currentPinForChange.trim())) {
      showToast('Enter your current PIN to remove PIN protection.', 'error');
      return;
    }
    setIsPinBusy(true);
    try {
      const ok = await removeProfileParentalPin({
        profileId: isGuest ? 'guest' : profileId,
        currentPin: currentPinForChange.trim()
      });
      if (ok) {
        setHasPin(false);
        setCurrentPinForChange('');
        setAuthPinForSave('');
      }
    } finally {
      setIsPinBusy(false);
    }
  };

  const handleSave = async () => {
    if (requiresPinToSave && !/^\d{4,8}$/.test(authPinForSave.trim())) {
      showToast('Enter your Parental PIN below to relax restrictions or exit Kids Mode.', 'error');
      return;
    }
    setIsSaving(true);
    try {
      await onSavePolicy(draft, {
        parentalPin: authPinForSave.trim() || undefined
      });
      setAuthPinForSave('');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {isGuest && (
        <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 text-xs text-slate-300 leading-relaxed">
          <strong className="text-white">Guest Device Policy:</strong> These age limits and Kids Mode rules are saved for this browser. Sign in to sync profiles across devices.
        </div>
      )}

      {/* Kids Mode Toggle */}
      <div className="flex items-center justify-between p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 gap-4">
        <div>
          <h4 className="text-sm font-extrabold text-amber-300 flex items-center gap-2">
            <Shield className="w-4 h-4" />
            <span>Kids Mode</span>
          </h4>
          <p className="text-xs text-amber-200/80 mt-0.5">
            Enforces child-safe catalogs, locks unrestricted discovery, and blocks unrated titles.
          </p>
        </div>
        <input
          type="checkbox"
          checked={draft.isKids}
          onChange={(e) => {
            const checked = e.target.checked;
            updateDraft({
              isKids: checked,
              kidsModeLocked: checked,
              profileType: checked ? 'child' : draft.profileType === 'child' ? 'adult' : draft.profileType,
              maxAgeBand: checked
                ? ULTRA_BAND_ORDER[draft.maxAgeBand] <= ULTRA_BAND_ORDER['7+']
                  ? draft.maxAgeBand
                  : '7+'
                : draft.maxAgeBand,
              unknownRatingPolicy: checked ? 'block' : draft.unknownRatingPolicy
            });
          }}
          className="w-5 h-5 accent-amber-500 rounded cursor-pointer shrink-0"
        />
      </div>

      {/* Profile Type */}
      <div>
        <label className="block text-xs font-bold text-slate-300 mb-2">Profile Age Tier</label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { id: 'child', label: 'Child', sub: 'All / 7+ Kids Safe' },
            { id: 'teen', label: 'Teen', sub: '13+ / 16+ Guided' },
            { id: 'adult', label: 'Adult', sub: 'All up to 18+' },
            { id: 'custom', label: 'Custom', sub: 'Manual age ceiling' }
          ].map((pt) => (
            <button
              key={pt.id}
              type="button"
              onClick={() => handleProfileTypeSelect(pt.id as ProfileAgeType)}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                draft.profileType === pt.id
                  ? 'border-white bg-white/10 text-white'
                  : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-white'
              }`}
            >
              <div className="text-xs font-bold text-white">{pt.label}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{pt.sub}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Age / Birth Year Auto-Suggestion */}
      <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="text-xs font-bold text-white">Age-Based Rating Recommendation</div>
            <div className="text-[11px] text-slate-400">
              Automatically suggests an age ceiling and never relaxes an existing stricter limit.
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Age (Years)</label>
            <input
              type="number"
              min={0}
              max={120}
              value={ageInput}
              onChange={(e) => {
                setAgeInput(e.target.value);
                applyAgeCalculation(e.target.value, birthYearInput);
              }}
              placeholder="e.g. 9"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white outline-none focus:border-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Or Birth Year</label>
            <input
              type="number"
              min={1900}
              max={new Date().getFullYear()}
              value={birthYearInput}
              onChange={(e) => {
                setBirthYearInput(e.target.value);
                applyAgeCalculation(ageInput, e.target.value);
              }}
              placeholder="e.g. 2016"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white outline-none focus:border-white"
            />
          </div>
        </div>
        {ageConstrainedNote && (
          <p className="text-[11px] text-amber-300 font-medium">{ageConstrainedNote}</p>
        )}
      </div>

      {/* ULTRA+ Max Age Band */}
      <div>
        <label className="block text-xs font-bold text-slate-300 mb-2">Maximum ULTRA+ Age Band</label>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {ULTRA_BAND_METADATA.map((b) => (
            <button
              key={b.band}
              type="button"
              onClick={() =>
                updateDraft({
                  maxAgeBand: b.band,
                  profileType:
                    b.band === 'All' || b.band === '7+'
                      ? draft.isKids
                        ? 'child'
                        : 'custom'
                      : b.band === '18+'
                      ? draft.profileType === 'child'
                        ? 'custom'
                        : 'adult'
                      : draft.profileType === 'adult'
                      ? 'teen'
                      : draft.profileType
                })
              }
              className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                draft.maxAgeBand === b.band
                  ? 'border-white bg-white text-black font-black'
                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-white/30'
              }`}
            >
              <div className="text-xs font-black">{b.band}</div>
              <div
                className={`text-[10px] mt-0.5 ${
                  draft.maxAgeBand === b.band ? 'text-slate-700' : 'text-slate-400'
                }`}
              >
                {b.ageRangeLabel}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Region & Unknown Rating Policy */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <span>Rating Region System</span>
          </label>
          <select
            value={draft.ratingRegion}
            onChange={(e) => updateDraft({ ratingRegion: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-white outline-none"
          >
            {SUPPORTED_RATING_REGIONS.map((reg) => (
              <option key={reg.code} value={reg.code}>
                {reg.code} — {reg.name} ({reg.movieBoard})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-slate-400" />
            <span>Unrated / Unknown Rating Policy</span>
          </label>
          <select
            value={draft.unknownRatingPolicy}
            onChange={(e) => updateDraft({ unknownRatingPolicy: e.target.value as UnknownRatingPolicy })}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-white outline-none"
          >
            <option value="block">Block unrated / missing ratings (Recommended for Kids)</option>
            <option value="conservative_13_plus">Treat unrated conservatively as 13+</option>
            <option value="allow" disabled={draft.isKids || draft.profileType === 'child'}>
              Allow unrated titles (Adult / Teen override only)
            </option>
          </select>
        </div>
      </div>

      {/* Blocked Titles */}
      <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-white">Blocked Title IDs (TMDB)</div>
            <div className="text-[11px] text-slate-400">
              Specifically hide individual movies or shows regardless of age rating.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={blockIdInput}
            onChange={(e) => setBlockIdInput(e.target.value.replace(/\D/g, ''))}
            placeholder="TMDB ID e.g. 550"
            className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white font-mono outline-none"
          />
          <button
            type="button"
            onClick={handleAddBlockedId}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Block ID</span>
          </button>
        </div>
        {draft.blockedTmdbIds.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {draft.blockedTmdbIds.map((id) => (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/15 border border-red-500/30 text-red-200 text-xs font-mono"
              >
                <span>#{id}</span>
                <button
                  type="button"
                  onClick={() =>
                    updateDraft({ blockedTmdbIds: draft.blockedTmdbIds.filter((item) => item !== id) })
                  }
                  className="hover:text-white cursor-pointer"
                  aria-label={`Unblock TMDB ID ${id}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Secure Parental PIN Vault */}
      <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-slate-300" />
            <div>
              <div className="text-xs font-bold text-white">
                {hasPin ? 'Parental PIN Active (Hashed Server-Side)' : 'Set Parental Control PIN'}
              </div>
              <div className="text-[11px] text-slate-400">
                Required to exit Kids Mode, raise age limits, or unlock restricted titles.
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {hasPin && (
            <input
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={currentPinForChange}
              onChange={(e) => setCurrentPinForChange(e.target.value.replace(/\D/g, ''))}
              placeholder="Current PIN"
              className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white outline-none"
            />
          )}
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            value={newPinInput}
            onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, ''))}
            placeholder={hasPin ? 'New PIN (4-8 digits)' : 'Create 4-8 digit PIN'}
            className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isPinBusy}
            onClick={handleSetOrUpdatePin}
            className="px-4 py-2 rounded-xl bg-white text-black font-bold text-xs hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{hasPin ? 'Update PIN' : 'Enable Parental PIN'}</span>
          </button>
          {hasPin && (
            <button
              type="button"
              disabled={isPinBusy}
              onClick={handleRemovePin}
              className="px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-200 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              Remove PIN
            </button>
          )}
        </div>
      </div>

      {/* Confirmation PIN prompt if loosening an active PIN-locked policy */}
      {requiresPinToSave && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-2">
          <label className="block text-xs font-bold text-rose-200">
            Parental PIN Required to Save Less Restrictive Limits
          </label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            value={authPinForSave}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/\D/g, '');
              setAuthPinForSave(cleaned);
              onChangeDraft?.(draft, cleaned);
            }}
            placeholder="Enter current Parental PIN to authorize"
            className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-rose-400/50 text-xs font-mono text-white outline-none"
          />
        </div>
      )}

      {showSaveButton && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="px-6 py-2.5 rounded-xl bg-white text-black hover:bg-slate-200 font-extrabold text-xs shadow-lg cursor-pointer disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save Parental Settings'}
          </button>
        </div>
      )}
    </div>
  );
};
