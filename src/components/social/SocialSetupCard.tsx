// ULTRA+ Social — Account-Level Social Identity Setup Card
// Clearly separated from ULTRA+ household viewing profiles & Kids mode.

import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { SocialProfile } from '../../types/social';
import { normalizeHandle, validateHandle } from '../../utils/socialValidation';
import { socialApi } from '../../services/socialApi';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

interface SocialSetupCardProps {
  existingProfile?: SocialProfile | null;
  onSaved: (profile: SocialProfile) => void;
}

export const SocialSetupCard: React.FC<SocialSetupCardProps> = ({ existingProfile, onSaved }) => {
  const { user } = useAuth();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const [handle, setHandle] = useState(existingProfile?.handle || '');
  const [displayName, setDisplayName] = useState(
    existingProfile?.displayName || user?.name || user?.email?.split('@')[0] || ''
  );
  const [bio, setBio] = useState(existingProfile?.bio || '');
  const [isPrivate, setIsPrivate] = useState(existingProfile?.isPrivate ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validateHandle(handle);
    if (check.ok === false) {
      setError(check.error);
      return;
    }
    if (!displayName.trim()) {
      setError('Display name is required.');
      return;
    }
    setSaving(true);
    try {
      const saved = await socialApi.saveMe({
        handle: check.handle,
        displayName: displayName.trim(),
        bio: bio.trim(),
        isPrivate,
        whoCanFollow: isPrivate ? 'approval_required' : 'everyone',
        whoCanSeePosts: isPrivate ? 'followers' : 'public'
      });
      onSaved(saved);
    } catch (err: any) {
      setError(err?.message || 'Unable to save your Social identity.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = isLight
    ? 'w-full rounded-xl px-3.5 py-2.5 text-sm border bg-neutral-50 border-black/15 text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-black'
    : 'w-full rounded-xl px-3.5 py-2.5 text-sm border bg-white/[0.03] border-white/15 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white';

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-2xl p-6 max-w-xl mx-auto border ${
        isLight ? 'bg-white border-black/10 text-black' : 'bg-[#0C0F15] border-white/10 text-white'
      }`}
    >
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider mb-2">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>Account-Level Social Identity</span>
      </div>
      <h2 className="text-xl font-bold mb-1">
        {existingProfile ? 'Edit your Social identity' : 'Set up your Social identity'}
      </h2>
      <p className={`text-xs leading-relaxed mb-5 ${isLight ? 'text-black/65' : 'text-zinc-400'}`}>
        This identity is tied to your ULTRA+ account — separate from household viewing profiles and Kids mode. Your email is never shown publicly.
      </p>

      <div className="space-y-4">
        <div>
          <label className="block text-xs font-semibold mb-1.5" htmlFor="social-handle">Username</label>
          <div className="relative">
            <span className={`absolute left-3.5 top-1/2 -translate-y-1/2 text-sm ${isLight ? 'text-black/50' : 'text-zinc-500'}`}>@</span>
            <input
              id="social-handle"
              value={handle}
              onChange={(e) => setHandle(normalizeHandle(e.target.value))}
              maxLength={30}
              required
              placeholder="cinema_fan"
              className={`${inputCls} pl-8`}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5" htmlFor="social-display-name">Display name</label>
          <input
            id="social-display-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={60}
            required
            placeholder="Your display name"
            className={inputCls}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5" htmlFor="social-bio">Bio</label>
          <textarea
            id="social-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={300}
            rows={3}
            placeholder="Favorite genres, directors, or what you are watching..."
            className={inputCls}
          />
        </div>

        <label className="flex items-start gap-3 cursor-pointer py-1">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-white"
          />
          <div>
            <p className="text-sm font-medium">Private account</p>
            <p className={`text-xs ${isLight ? 'text-black/60' : 'text-zinc-400'}`}>
              New followers must be approved before they can view follower-only posts or Stories.
            </p>
          </div>
        </label>

        {error && <p className="text-xs text-rose-400">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className={`w-full min-h-[44px] rounded-xl text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
            isLight ? 'bg-black text-white hover:bg-neutral-800' : 'bg-white text-black hover:bg-zinc-200'
          }`}
        >
          {saving ? 'Saving...' : existingProfile ? 'Save changes' : 'Create Social Identity'}
        </button>
      </div>
    </form>
  );
};
