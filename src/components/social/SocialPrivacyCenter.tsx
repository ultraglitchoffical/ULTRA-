// ULTRA+ Social — Privacy Center, Follow Requests, Blocked & Muted Accounts

import React, { useCallback, useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { SocialAudienceOption, SocialFollowOption, SocialProfile, SocialProfileSummary, SocialVisibility } from '../../types/social';
import { socialApi } from '../../services/socialApi';
import { useTheme } from '../../context/ThemeContext';

interface SocialPrivacyCenterProps {
  profile: SocialProfile;
  onUpdated: (profile: SocialProfile) => void;
}

export const SocialPrivacyCenter: React.FC<SocialPrivacyCenterProps> = ({ profile, onUpdated }) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const [isPrivate, setIsPrivate] = useState(profile.isPrivate);
  const [whoCanFollow, setWhoCanFollow] = useState<SocialFollowOption>(profile.whoCanFollow);
  const [whoCanMessage, setWhoCanMessage] = useState<SocialAudienceOption>(profile.whoCanMessage);
  const [whoCanCall, setWhoCanCall] = useState<SocialAudienceOption>(profile.whoCanCall);
  const [whoCanSeePosts, setWhoCanSeePosts] = useState<SocialVisibility>(profile.whoCanSeePosts);
  const [whoCanSeeStories, setWhoCanSeeStories] = useState<SocialVisibility>(profile.whoCanSeeStories);
  const [whoCanMention, setWhoCanMention] = useState<SocialAudienceOption>(profile.whoCanMention);
  const [whoCanFind, setWhoCanFind] = useState<SocialAudienceOption>(profile.whoCanFind);
  const [discoverable, setDiscoverable] = useState(profile.discoverable);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [requests, setRequests] = useState<{ id: string; requester: SocialProfileSummary; createdAt: string }[]>([]);
  const [blocked, setBlocked] = useState<SocialProfileSummary[]>([]);
  const [muted, setMuted] = useState<SocialProfileSummary[]>([]);

  const loadLists = useCallback(async () => {
    try {
      const [reqs, blks, mts] = await Promise.all([
        socialApi.getFollowRequests(),
        socialApi.getBlocks(),
        socialApi.getMutes()
      ]);
      setRequests(reqs);
      setBlocked(blks);
      setMuted(mts);
    } catch {
      // non-blocking
    }
  }, []);

  useEffect(() => {
    void loadLists();
  }, [loadLists]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const updated = await socialApi.saveMe({
        isPrivate,
        whoCanFollow,
        whoCanMessage,
        whoCanCall,
        whoCanSeePosts,
        whoCanSeeStories,
        whoCanMention,
        whoCanFind,
        discoverable
      });
      onUpdated(updated);
      setSavedMsg('Privacy settings saved.');
    } catch (err: any) {
      setError(err?.message || 'Unable to save privacy settings.');
    } finally {
      setSaving(false);
    }
  };

  const cardCls = isLight ? 'bg-white border border-black/10 text-black' : 'bg-[#0C0F15] border border-white/10 text-white';
  const selectCls = isLight
    ? 'rounded-xl px-3 py-2 text-xs border bg-neutral-50 border-black/15 text-black'
    : 'rounded-xl px-3 py-2 text-xs border bg-[#141821] border-white/15 text-white';
  const mutedCls = isLight ? 'text-black/60' : 'text-zinc-400';

  return (
    <div className="space-y-5">
      <form onSubmit={handleSave} className={`rounded-2xl p-6 space-y-4 ${cardCls}`}>
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4" />
          <h3 className="text-sm font-semibold">Privacy & Safety Controls</h3>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <label className="space-y-1.5">
            <span className="font-semibold">Who can follow you</span>
            <select value={whoCanFollow} onChange={(e) => setWhoCanFollow(e.target.value as SocialFollowOption)} className={`w-full ${selectCls}`}>
              <option value="everyone">Everyone</option>
              <option value="approval_required">Approval required</option>
              <option value="nobody">Nobody</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="font-semibold">Who can message you</span>
            <select value={whoCanMessage} onChange={(e) => setWhoCanMessage(e.target.value as SocialAudienceOption)} className={`w-full ${selectCls}`}>
              <option value="everyone">Everyone</option>
              <option value="followers">People you follow</option>
              <option value="nobody">Nobody</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="font-semibold">Who can call you</span>
            <select value={whoCanCall} onChange={(e) => setWhoCanCall(e.target.value as SocialAudienceOption)} className={`w-full ${selectCls}`}>
              <option value="everyone">Everyone</option>
              <option value="followers">People you follow</option>
              <option value="nobody">Nobody</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="font-semibold">Default post visibility</span>
            <select value={whoCanSeePosts} onChange={(e) => setWhoCanSeePosts(e.target.value as SocialVisibility)} className={`w-full ${selectCls}`}>
              <option value="public">Public</option>
              <option value="followers">Followers</option>
              <option value="private">Private</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="font-semibold">Default Story visibility</span>
            <select value={whoCanSeeStories} onChange={(e) => setWhoCanSeeStories(e.target.value as SocialVisibility)} className={`w-full ${selectCls}`}>
              <option value="public">Public</option>
              <option value="followers">Followers</option>
              <option value="private">Private</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="font-semibold">Who can mention you</span>
            <select value={whoCanMention} onChange={(e) => setWhoCanMention(e.target.value as SocialAudienceOption)} className={`w-full ${selectCls}`}>
              <option value="everyone">Everyone</option>
              <option value="followers">People you follow</option>
              <option value="nobody">Nobody</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="font-semibold">Who can find you in search</span>
            <select value={whoCanFind} onChange={(e) => setWhoCanFind(e.target.value as SocialAudienceOption)} className={`w-full ${selectCls}`}>
              <option value="everyone">Everyone</option>
              <option value="followers">People you follow</option>
              <option value="nobody">Nobody</option>
            </select>
          </label>
        </div>

        <div className="space-y-2 pt-2">
          <label className="flex items-center gap-2.5 text-xs cursor-pointer">
            <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} className="w-4 h-4 accent-white" />
            <span>Private account (require approval for new followers)</span>
          </label>
          <label className="flex items-center gap-2.5 text-xs cursor-pointer">
            <input type="checkbox" checked={discoverable} onChange={(e) => setDiscoverable(e.target.checked)} className="w-4 h-4 accent-white" />
            <span>Allow my account to appear in Discover suggestions</span>
          </label>
        </div>

        {savedMsg && <p className="text-xs text-emerald-400">{savedMsg}</p>}
        {error && <p className="text-xs text-rose-400">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className={`px-5 min-h-[42px] rounded-xl text-xs font-semibold cursor-pointer ${isLight ? 'bg-black text-white' : 'bg-white text-black'}`}
        >
          {saving ? 'Saving...' : 'Save Privacy Settings'}
        </button>
      </form>

      <div className="grid md:grid-cols-3 gap-4">
        <section className={`rounded-2xl p-4 ${cardCls}`}>
          <h4 className="text-xs font-semibold uppercase tracking-wider mb-3">Follow requests ({requests.length})</h4>
          {requests.length === 0 ? (
            <p className={`text-xs ${mutedCls}`}>None pending.</p>
          ) : (
            <div className="space-y-2">
              {requests.map((r) => (
                <div key={r.id} className="text-xs flex items-center justify-between gap-2">
                  <span className="truncate">@{r.requester.handle}</span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={async () => { await socialApi.respondFollowRequest(r.id, 'accept'); void loadLists(); }} className="underline cursor-pointer">Accept</button>
                    <button type="button" onClick={async () => { await socialApi.respondFollowRequest(r.id, 'reject'); void loadLists(); }} className={`underline cursor-pointer ${mutedCls}`}>Decline</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={`rounded-2xl p-4 ${cardCls}`}>
          <h4 className="text-xs font-semibold uppercase tracking-wider mb-3">Blocked ({blocked.length})</h4>
          {blocked.length === 0 ? (
            <p className={`text-xs ${mutedCls}`}>No blocked accounts.</p>
          ) : (
            <div className="space-y-2">
              {blocked.map((b) => (
                <div key={b.userId} className="text-xs flex items-center justify-between gap-2">
                  <span className="truncate">@{b.handle}</span>
                  <button type="button" onClick={async () => { await socialApi.unblockUser(b.userId); void loadLists(); }} className="underline cursor-pointer">Unblock</button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={`rounded-2xl p-4 ${cardCls}`}>
          <h4 className="text-xs font-semibold uppercase tracking-wider mb-3">Muted ({muted.length})</h4>
          {muted.length === 0 ? (
            <p className={`text-xs ${mutedCls}`}>No muted accounts.</p>
          ) : (
            <div className="space-y-2">
              {muted.map((m) => (
                <div key={m.userId} className="text-xs flex items-center justify-between gap-2">
                  <span className="truncate">@{m.handle}</span>
                  <button type="button" onClick={async () => { await socialApi.unmuteUser(m.userId); void loadLists(); }} className="underline cursor-pointer">Unmute</button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
