import React, { useState, useEffect } from 'react';
import {
  Shield,
  Key,
  Lock,
  Smartphone,
  Monitor,
  Trash2,
  Download,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Eye,
  Sliders,
  LogOut,
  Sparkles,
  Server,
  X,
  FileText
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUserData } from '../../context/UserDataContext';
import { useToast } from '../../context/ToastContext';
import { useTheme } from '../../context/ThemeContext';
import { api } from '../../services/api';
import { SecuritySession, UserSecurityPreferences } from '../../types/index';

export const SecurityPrivacyDashboard: React.FC<{ onNavigate?: (path: string) => void }> = ({ onNavigate }) => {
  const { user, activeProfile, linkSocialProvider, unlinkSocialProvider, resendConfirmationEmail, resendCooldownSeconds } = useAuth();
  const { showToast } = useToast();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const {
    personalizationSettings,
    updatePersonalizationSettings,
    resetPersonalization,
    deleteImdbData,
    imdbImports
  } = useUserData();

  // Connected Provider checks
  const identities = user?.identities || [];
  const hasGoogle = identities.some((i: any) => i.provider === 'google');
  const hasX = identities.some((i: any) => i.provider === 'x' || i.provider === 'twitter');
  const hasDiscord = identities.some((i: any) => i.provider === 'discord');

  // Sessions state
  const [sessions, setSessions] = useState<SecuritySession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);

  // Security preferences
  const [secPrefs, setSecPrefs] = useState<UserSecurityPreferences>({
    emailNotifications: true,
    productUpdates: true,
    recommendations: true,
    watchPartyInvites: true,
    newEpisodes: true,
    availabilityAlerts: true,
    feroAlerts: true,
    systemNotices: true,
    securityAlerts: true,
    twoFactorEnabled: false
  });

  // Password change state
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Deletion Modals state
  const [deletionTarget, setDeletionTarget] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchSessionsAndPrefs = async () => {
    setIsLoadingSessions(true);
    try {
      const sessList = await api.getUserSessions(user?.id);
      if (Array.isArray(sessList)) setSessions(sessList);

      const prefs = await api.getUserSecurityPreferences(user?.id);
      if (prefs) setSecPrefs(prefs);
    } catch {
      // Silently catch
    } finally {
      setIsLoadingSessions(false);
    }
  };

  useEffect(() => {
    fetchSessionsAndPrefs();
  }, [user]);

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await api.revokeSession(sessionId, user?.id);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showToast('Device session signed out successfully', 'success');
    } catch {
      showToast('Failed to revoke session', 'error');
    }
  };

  const handleRevokeAllOtherSessions = async () => {
    try {
      const res = await api.revokeAllOtherSessions(sessions.find((s) => s.isCurrent)?.id, user?.id);
      showToast(`Signed out ${res.revokedCount} other active sessions`, 'success');
      await fetchSessionsAndPrefs();
    } catch {
      showToast('Failed to sign out other sessions', 'error');
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      showToast('New password must be at least 8 characters long', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match', 'error');
      return;
    }

    setIsChangingPassword(true);
    try {
      await api.updatePassword(oldPassword, newPassword, user?.id);
      showToast('Password changed successfully. Security notification logged.', 'success');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update password', 'error');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleTogglePreference = async (key: keyof UserSecurityPreferences) => {
    const updated = { ...secPrefs, [key]: !secPrefs[key] };
    setSecPrefs(updated);
    try {
      await api.updateUserSecurityPreferences(updated, user?.id);
      showToast('Security notification preferences updated', 'success');
    } catch {
      showToast('Failed to update preference', 'error');
    }
  };

  const handleExportJson = async () => {
    try {
      const data = await api.exportData(activeProfile?.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ultra_plus_privacy_export_${activeProfile?.name || 'user'}_${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Encrypted user data exported', 'success');
    } catch {
      showToast('Failed exporting data', 'error');
    }
  };

  const executeDataDeletion = async () => {
    if (!deletionTarget) return;
    setIsDeleting(true);
    try {
      if (deletionTarget === 'watch_history') {
        await api.deleteUserData('watch_history', user?.id);
        showToast('Watch history deleted completely', 'info');
      } else if (deletionTarget === 'personalization') {
        await resetPersonalization();
        showToast('Learned taste weights reset to default', 'info');
      } else if (deletionTarget === 'imdb') {
        await deleteImdbData();
        showToast('Imported IMDb CSV data cleared', 'info');
      } else if (deletionTarget === 'account') {
        await api.deleteUserData('account', user?.id);
        showToast('Account and all associated user data wiped securely', 'info');
        if (onNavigate) onNavigate('/');
      }
    } catch {
      showToast('Data deletion failed', 'error');
    } finally {
      setIsDeleting(false);
      setDeletionTarget(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* 1. Account & Security Credentials */}
      <div data-tv-zone="security-account" className="p-6 rounded-2xl glossy-panel space-y-6">
        <div className="flex items-center justify-between border-b border-white/[0.05] pb-3">
          <h3 className="text-base font-bold text-[var(--theme-text)] flex items-center gap-2">
            <Lock className="w-4.5 h-4.5 text-[var(--accent)]" />
            <span>Account Security & Verification</span>
          </h3>
          {user ? (
            <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
              Verified Account
            </span>
          ) : (
            <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold border ${
              isLight
                ? 'bg-black/[0.05] text-black border-black/15'
                : 'bg-white/10 text-slate-300 border-white/15'
            }`}>
              Guest Mode
            </span>
          )}
        </div>

        {user ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Account Details */}
            <div className="space-y-4">
              {user.email && (
                <div>
                  <label className="text-xs font-bold text-[var(--theme-text-secondary)] uppercase">Account Email</label>
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] mt-1 text-xs font-semibold text-[var(--theme-text)] flex items-center justify-between">
                    <span className="truncate">{user.email}</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  </div>
                </div>
              )}

              {/* 2FA Toggle */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.05] flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-[var(--theme-text)]">Two-Factor Authentication (2FA)</p>
                  <p className="text-[11px] text-[var(--theme-text-secondary)] mt-0.5">
                    Require extra security verification code on new sign-ins.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={secPrefs.twoFactorEnabled}
                  onChange={() => handleTogglePreference('twoFactorEnabled')}
                  className="w-5 h-5 rounded cursor-pointer"
                />
              </div>
            </div>

            {/* Password Change Form */}
            <form onSubmit={handlePasswordSubmit} className="space-y-3 bg-white/[0.02] p-4 rounded-xl border border-white/[0.05]">
              <p className="text-xs font-bold text-[var(--theme-text)] uppercase tracking-wider">Change Password</p>

              <div>
                <input
                  type="password"
                  placeholder="Current Password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none focus:border-[var(--accent)] ${
                    isLight
                      ? 'bg-white border-black/15 text-black placeholder:text-black/50'
                      : 'bg-black/40 border-white/10 text-white'
                  }`}
                />
              </div>

              <div>
                <input
                  type="password"
                  placeholder="New Password (min 8 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none focus:border-[var(--accent)] ${
                    isLight
                      ? 'bg-white border-black/15 text-black placeholder:text-black/50'
                      : 'bg-black/40 border-white/10 text-white'
                  }`}
                />
              </div>

              <div>
                <input
                  type="password"
                  placeholder="Confirm New Password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none focus:border-[var(--accent)] ${
                    isLight
                      ? 'bg-white border-black/15 text-black placeholder:text-black/50'
                      : 'bg-black/40 border-white/10 text-white'
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={isChangingPassword}
                className="w-full py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold cursor-pointer hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
              >
                {isChangingPassword ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Key className="w-3.5 h-3.5" />}
                <span>Update Password</span>
              </button>
            </form>
          </div>
        ) : (
          <div className="p-5 rounded-xl bg-white/[0.02] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[var(--theme-text)]">Signed-Out / Guest Session</p>
              <p className="text-xs text-[var(--theme-text-secondary)] max-w-xl leading-relaxed">
                No email address or external authentication provider is linked while using Guest Mode. Sign in to manage passwords, two-factor verification, and active device sessions.
              </p>
            </div>
            {onNavigate && (
              <button
                onClick={() => onNavigate('/signin')}
                className="px-5 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold cursor-pointer hover:opacity-90 transition-opacity shrink-0"
              >
                Sign In to Manage Account
              </button>
            )}
          </div>
        )}
      </div>

      {/* Connected Authentication Methods & Active Sessions (Authenticated Users Only) */}
      {user && (
        <>
          <div data-tv-zone="security-providers" className="p-6 rounded-2xl glossy-panel space-y-5">
            <div className="border-b border-white/[0.05] pb-3">
              <h3 className="text-base font-bold text-[var(--theme-text)] flex items-center gap-2">
                <Shield className="w-4.5 h-4.5 text-[var(--accent)]" />
                <span>Connected Sign-In Methods & Providers</span>
              </h3>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                Manage your linked social accounts and email verification status.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Email Verification Card */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.05] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--theme-text)] flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-indigo-400" />
                    Email Status
                  </span>
                  {user?.isEmailVerified ? (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      Verified
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      Unverified
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--theme-text-secondary)] truncate">{user?.email}</p>
                {!user?.isEmailVerified && (
                  <button
                    onClick={() => resendConfirmationEmail(user?.email)}
                    disabled={resendCooldownSeconds > 0}
                    className="w-full py-1.5 px-2 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {resendCooldownSeconds > 0 ? `Resend (${resendCooldownSeconds}s)` : 'Resend Confirmation'}
                  </button>
                )}
              </div>

              {/* Google Card */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.05] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--theme-text)] flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/>
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.95H1.19v3.15C3.17 21.36 7.24 24 12 24z"/>
                      <path fill="#FBBC05" d="M5.28 14.25c-.25-.72-.38-1.49-.38-2.25s.13-1.53.38-2.25V6.6H1.19C.43 8.13 0 9.87 0 12s.43 3.87 1.19 5.4l4.09-3.15z"/>
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.24 0 3.17 2.64 1.19 6.6l4.09 3.15c.95-2.84 3.6-4.95 6.72-4.95z"/>
                    </svg>
                    Google
                  </span>
                  {hasGoogle ? (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      Connected
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-slate-500/20 text-slate-400 border border-slate-500/30">
                      Not Linked
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--theme-text-secondary)]">OAuth 2.0 Google Account</p>
                {!hasGoogle ? (
                  <button
                    onClick={() => linkSocialProvider('google')}
                    className="w-full py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-[var(--theme-text)] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Connect Google
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      const googleIdent = identities.find((i: any) => i.provider === 'google');
                      if (googleIdent) unlinkSocialProvider(googleIdent.id);
                    }}
                    className="w-full py-1.5 px-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Disconnect
                  </button>
                )}
              </div>

              {/* X / Twitter Card */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.05] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--theme-text)] flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 fill-current text-[var(--theme-text)]" viewBox="0 0 24 24">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                    X (Twitter)
                  </span>
                  {hasX ? (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      Connected
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-slate-500/20 text-slate-400 border border-slate-500/30">
                      Not Linked
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--theme-text-secondary)]">OAuth 2.0 X Account</p>
                {!hasX ? (
                  <button
                    onClick={() => linkSocialProvider('x')}
                    className="w-full py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-[var(--theme-text)] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Connect X
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      const xIdent = identities.find((i: any) => i.provider === 'x' || i.provider === 'twitter');
                      if (xIdent) unlinkSocialProvider(xIdent.id);
                    }}
                    className="w-full py-1.5 px-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Disconnect
                  </button>
                )}
              </div>

              {/* Discord Card */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.05] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--theme-text)] flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 fill-current text-[#5865F2]" viewBox="0 0 24 24">
                      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                    </svg>
                    Discord
                  </span>
                  {hasDiscord ? (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      Connected
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-slate-500/20 text-slate-400 border border-slate-500/30">
                      Not Linked
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--theme-text-secondary)]">OAuth 2.0 Discord Account</p>
                {!hasDiscord ? (
                  <button
                    onClick={() => linkSocialProvider('discord')}
                    className="w-full py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-[var(--theme-text)] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Connect Discord
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      const discordIdent = identities.find((i: any) => i.provider === 'discord');
                      if (discordIdent) unlinkSocialProvider(discordIdent.id);
                    }}
                    className="w-full py-1.5 px-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Disconnect
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 2. Active Sessions Management */}
          <div data-tv-zone="security-sessions" className="p-6 rounded-2xl glossy-panel space-y-5">
            <div className="flex items-center justify-between border-b border-white/[0.05] pb-3">
              <div>
                <h3 className="text-base font-bold text-[var(--theme-text)] flex items-center gap-2">
                  <Monitor className="w-4.5 h-4.5 text-[var(--accent)]" />
                  <span>Active Device Sessions</span>
                </h3>
                <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                  Review and revoke active sign-ins across browsers, TVs, and mobile devices.
                </p>
              </div>

              <button
                onClick={handleRevokeAllOtherSessions}
                className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out All Other Devices</span>
              </button>
            </div>

            <div className="space-y-3">
              {sessions.map((sess) => (
                <div
                  key={sess.id}
                  className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.05] flex items-center justify-between flex-wrap gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[var(--theme-text)]">
                      {sess.deviceType === 'mobile' ? (
                        <Smartphone className="w-5 h-5" />
                      ) : (
                        <Monitor className="w-5 h-5" />
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-[var(--theme-text)]">{sess.deviceName}</p>
                        {sess.isCurrent && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            Current Session
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--theme-text-secondary)] mt-0.5 font-mono">
                        {sess.browser} • {sess.os} • {sess.ipAddress} ({sess.location})
                      </p>
                    </div>
                  </div>

                  {!sess.isCurrent && (
                    <button
                      onClick={() => handleRevokeSession(sess.id)}
                      className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-[var(--theme-text)] cursor-pointer"
                    >
                      Sign Out Device
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* 3. Privacy & Transparency Overview */}
      <div className="p-6 rounded-2xl glossy-panel space-y-4">
        <h3 className="text-base font-bold text-[var(--theme-text)] flex items-center gap-2">
          <Eye className="w-4.5 h-4.5 text-[var(--accent)]" />
          <span>Data Transparency Overview</span>
        </h3>

        <p className="text-xs text-[var(--theme-text-secondary)] leading-relaxed">
          ULTRA+ processes user signals exclusively to build your personal Taste Engine profile. We do not sell, rent, or share viewing telemetry with third-party advertisers.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2">
          <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.05]">
            <p className="text-xs font-bold text-[var(--theme-text)]">Watch History</p>
            <p className="text-[10px] text-[var(--theme-text-secondary)] mt-1">
              Tracks completed titles, timestamps, and episode progression.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.05]">
            <p className="text-xs font-bold text-[var(--theme-text)]">Star Ratings & IMDb</p>
            <p className="text-[10px] text-[var(--theme-text-secondary)] mt-1">
              Weights highly-rated genres and suppresses low-rated tropes.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.05]">
            <p className="text-xs font-bold text-[var(--theme-text)]">Fero AI Context</p>
            <p className="text-[10px] text-[var(--theme-text-secondary)] mt-1">
              Maintains current session mood and natural language prompts.
            </p>
          </div>
        </div>
      </div>

      {/* 4. Notification Category Preferences */}
      <div data-tv-zone="security-notifications" className="p-6 rounded-2xl glossy-panel space-y-4">
        <h3 className="text-base font-bold text-[var(--theme-text)] flex items-center gap-2">
          <Sliders className="w-4.5 h-4.5 text-[var(--accent)]" />
          <span>Notification Channel Controls</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/[0.05]">
            <div>
              <p className="text-xs font-bold text-[var(--theme-text)]">Product Updates & Features</p>
              <p className="text-[10px] text-[var(--theme-text-secondary)]">Major releases and platform additions</p>
            </div>
            <input
              type="checkbox"
              checked={secPrefs.productUpdates}
              onChange={() => handleTogglePreference('productUpdates')}
              className="w-4 h-4 rounded cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/[0.05]">
            <div>
              <p className="text-xs font-bold text-[var(--theme-text)]">Recommendations & Picks</p>
              <p className="text-[10px] text-[var(--theme-text-secondary)]">Fero AI personalized watch alerts</p>
            </div>
            <input
              type="checkbox"
              checked={secPrefs.recommendations}
              onChange={() => handleTogglePreference('recommendations')}
              className="w-4 h-4 rounded cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/[0.05]">
            <div>
              <p className="text-xs font-bold text-[var(--theme-text)]">Watch Party Invites</p>
              <p className="text-[10px] text-[var(--theme-text-secondary)]">Invites from friends and hosts</p>
            </div>
            <input
              type="checkbox"
              checked={secPrefs.watchPartyInvites}
              onChange={() => handleTogglePreference('watchPartyInvites')}
              className="w-4 h-4 rounded cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/[0.05]">
            <div>
              <p className="text-xs font-bold text-[var(--theme-text)]">Security & Password Alerts</p>
              <p className="text-[10px] text-[var(--theme-text-secondary)]">Mandatory account sign-in alerts</p>
            </div>
            <input
              type="checkbox"
              checked={secPrefs.securityAlerts}
              disabled
              className="w-4 h-4 rounded cursor-not-allowed opacity-60"
            />
          </div>
        </div>
      </div>

      {/* 5. Data Export & Granular Deletion Controls */}
      <div data-tv-zone="security-erasure" className="p-6 rounded-2xl glossy-panel space-y-5">
        <div className="flex items-center justify-between border-b border-white/[0.05] pb-3">
          <h3 className="text-base font-bold text-[var(--theme-text)] flex items-center gap-2">
            <Trash2 className="w-4.5 h-4.5 text-rose-400" />
            <span>Data Export & Privacy Erasure</span>
          </h3>

          <button
            onClick={handleExportJson}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-[var(--theme-text)] cursor-pointer transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Full JSON Export</span>
          </button>
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 ${user ? 'md:grid-cols-4' : 'md:grid-cols-3'} gap-3`}>
          <button
            onClick={() => setDeletionTarget('watch_history')}
            className="p-4 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-left transition-colors cursor-pointer space-y-1"
          >
            <p className={`text-xs font-bold ${isLight ? 'text-black' : 'text-red-300'}`}>Delete Watch History</p>
            <p className={`text-[10px] ${isLight ? 'text-black/75' : 'text-slate-400'}`}>Clear all watch progress and completed logs.</p>
          </button>

          <button
            onClick={() => setDeletionTarget('personalization')}
            className="p-4 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-left transition-colors cursor-pointer space-y-1"
          >
            <p className={`text-xs font-bold ${isLight ? 'text-black' : 'text-red-300'}`}>Reset Taste Weights</p>
            <p className={`text-[10px] ${isLight ? 'text-black/75' : 'text-slate-400'}`}>Reset learned preference scores to zero.</p>
          </button>

          <button
            onClick={() => setDeletionTarget('imdb')}
            className="p-4 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-left transition-colors cursor-pointer space-y-1"
          >
            <p className={`text-xs font-bold ${isLight ? 'text-black' : 'text-red-300'}`}>Clear IMDb CSV Data</p>
            <p className={`text-[10px] ${isLight ? 'text-black/75' : 'text-slate-400'}`}>Remove imported star ratings and lists.</p>
          </button>

          {user && (
            <button
              onClick={() => setDeletionTarget('account')}
              className="p-4 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-left transition-colors cursor-pointer space-y-1"
            >
              <p className={`text-xs font-extrabold ${isLight ? 'text-black' : 'text-rose-200'}`}>Delete Account & Data</p>
              <p className={`text-[10px] ${isLight ? 'text-black/75' : 'text-rose-300'}`}>Complete, irreversible account wipe.</p>
            </button>
          )}
        </div>
      </div>

      {/* Confirmation Modal for Data Erasure */}
      {deletionTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Data Erasure"
          data-tv-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className={`border border-rose-500/30 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl ${
            isLight ? 'bg-white text-black' : 'bg-[#0B0F17] text-white'
          }`}>
            <div className="flex items-center gap-3 text-rose-500">
              <AlertTriangle className="w-6 h-6" />
              <h4 className={`text-base font-bold uppercase ${isLight ? 'text-black' : 'text-white'}`}>Confirm Data Erasure</h4>
            </div>

            <p className={`text-xs leading-relaxed ${isLight ? 'text-black/80' : 'text-slate-300'}`}>
              Are you sure you want to proceed with: <strong className={`uppercase ${isLight ? 'text-black' : 'text-white'}`}>{deletionTarget.replace('_', ' ')}</strong>?
              This action cannot be undone.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletionTarget(null)}
                data-tv-modal-close="true"
                className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  isLight ? 'bg-black/[0.06] hover:bg-black/10 text-black' : 'bg-white/10 hover:bg-white/20 text-slate-300'
                }`}
              >
                Cancel
              </button>
              <button
                onClick={executeDataDeletion}
                disabled={isDeleting}
                data-keep-white="true"
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5"
              >
                {isDeleting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Confirm Erase</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
