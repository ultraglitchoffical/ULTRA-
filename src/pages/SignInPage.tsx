// ULTRA+ Two-Sided Sign-In & Authentication Experience
// Side One: Complete auth form (Sign In, Create Account, Social Providers, Password Recovery, Guest access)
// Side Two: Non-blocking Live TMDB Cinematic Content Marquee showcase

import React, { useState, useEffect } from 'react';
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  Shield,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Send,
  ArrowLeft
} from 'lucide-react';
import { UltraPlusLogo } from '../components/ui/UltraPlusLogo';
import { SignInMovieMarquee } from '../components/auth/SignInMovieMarquee';
import { useAuth, AuthModalState } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';
import { usePageSEO } from '../hooks/useDocumentTitle';

export const SignInPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Sign In to ULTRA+ — Unified Cinema, Series & Anime',
    description:
      'Sign in or create your ULTRA+ account to sync your library, watch progress, profiles, and recommendations across devices.',
    path: '/signin',
    isPrivate: false
  });

  const {
    user,
    signUpUser,
    signInUser,
    signInWithSocialProvider,
    resetPassword,
    updateUserPassword,
    resendConfirmationEmail,
    authModalState,
    setAuthModalState,
    pendingEmailForResend,
    resendCooldownSeconds
  } = useAuth();

  const { showToast } = useToast();
  const { addNotification } = useNotifications();

  const [internalView, setInternalView] = useState<'signin' | 'signup' | 'forgot' | 'reset_password'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [isKids, setIsKids] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (authModalState !== 'none') {
      if (authModalState === 'reset_password') setInternalView('reset_password');
      else if (authModalState === 'signin') setInternalView('signin');
      else if (authModalState === 'signup') setInternalView('signup');
      else if (authModalState === 'forgot') setInternalView('forgot');
    }
  }, [authModalState]);

  useEffect(() => {
    if (user) {
      onNavigate('/profiles');
    }
  }, [user, onNavigate]);

  const currentActiveView: AuthModalState = authModalState !== 'none' ? authModalState : internalView;

  const switchAuthMode = (mode: 'signin' | 'signup' | 'forgot') => {
    setFormError(null);
    setPassword('');
    setConfirmPassword('');
    setInternalView(mode);
    setAuthModalState('none');
  };

  const validateEmailFormat = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (currentActiveView !== 'reset_password' && !validateEmailFormat(email)) {
      setFormError('Please enter a valid email address.');
      return;
    }

    if (currentActiveView === 'signup') {
      if (!name.trim()) {
        setFormError('Please enter your display name.');
        return;
      }
      if (password.length < 6) {
        setFormError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match.');
        return;
      }
    }

    if (currentActiveView === 'signin' && password.length === 0) {
      setFormError('Please enter your password.');
      return;
    }

    if (currentActiveView === 'reset_password') {
      if (password.length < 6) {
        setFormError('New password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match.');
        return;
      }
    }

    setIsLoading(true);
    try {
      if (currentActiveView === 'signup') {
        const displayName = name.trim() || email.split('@')[0] || 'User';
        const res = await signUpUser(displayName, email.trim(), password);
        if (res.success) {
          if (res.requiresVerification) {
            setAuthModalState('confirm_sent');
          } else {
            showToast(`Welcome to ULTRA+, ${displayName}!`, 'success');
            addNotification({
              type: 'info',
              title: 'Welcome to ULTRA+',
              message: 'Explore cinema, series, anime, and watch parties synced across your profile.'
            });
            onNavigate('/profiles');
          }
        } else {
          setFormError('Could not create your account. Please verify your details and try again.');
        }
      } else if (currentActiveView === 'signin') {
        const res = await signInUser(email.trim(), password);
        if (res.success) {
          if (res.requiresVerification) {
            setAuthModalState('confirm_sent');
          } else {
            showToast('Welcome back to ULTRA+!', 'success');
            onNavigate('/profiles');
          }
        } else {
          setFormError('Invalid email or password. Please check your credentials and try again.');
        }
      } else if (currentActiveView === 'forgot') {
        const success = await resetPassword(email.trim());
        if (success) {
          setAuthModalState('confirm_sent');
        } else {
          setFormError('Unable to send a recovery email right now. Please try again shortly.');
        }
      } else if (currentActiveView === 'reset_password') {
        const success = await updateUserPassword(password);
        if (success) {
          showToast('Password updated. You can now sign in.', 'success');
          switchAuthMode('signin');
        } else {
          setFormError('Unable to update your password. Your recovery link may have expired.');
        }
      }
    } catch (err: any) {
      const msg = err?.message || 'Authentication failed. Please try again.';
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSocialSignIn = async (provider: 'google' | 'x' | 'discord') => {
    setFormError(null);
    setIsLoading(true);
    try {
      const success = await signInWithSocialProvider(provider);
      if (success) {
        onNavigate('/profiles');
      }
    } catch (err: any) {
      const msg = err?.message || `${provider.toUpperCase()} sign-in failed.`;
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendClick = async () => {
    const target = email || pendingEmailForResend;
    await resendConfirmationEmail(target);
  };

  const handleGuestSignIn = () => {
    showToast('Browsing ULTRA+ as Guest. Sign in anytime to sync your progress.', 'info');
    setAuthModalState('none');
    onNavigate('/');
  };

  const showAuthTabs = currentActiveView === 'signin' || currentActiveView === 'signup';

  return (
    <div
      id="standalone-signin-page"
      className="min-h-screen w-full bg-[#111318] text-white grid grid-cols-1 lg:grid-cols-12 relative overflow-x-hidden"
    >
      {/* SIDE ONE — AUTHENTICATION PANEL */}
      <section className="lg:col-span-5 relative z-20 flex flex-col justify-between bg-[#111318] lg:border-r lg:border-white/[0.08] px-6 py-6 sm:px-10 sm:py-8 lg:px-12 lg:py-10">
        {/* Mobile Showcase Header Strip */}
        <div className="lg:hidden -mx-6 -mt-6 mb-6 relative h-36 overflow-hidden border-b border-white/[0.08]">
          <SignInMovieMarquee variant="mobile-band" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-[#111318]/40 to-[#111318] pointer-events-none" />
          <div className="absolute top-4 left-6 right-6 flex items-center justify-between z-10">
            <UltraPlusLogo size="sm" />
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/55 backdrop-blur-md border border-white/15 text-xs font-semibold text-white/90 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Browse</span>
            </button>
          </div>
        </div>

        {/* Desktop Header Row */}
        <div className="hidden lg:flex items-center justify-between gap-4">
          <UltraPlusLogo size="md" />
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-semibold text-white/80 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to ULTRA+</span>
          </button>
        </div>

        {/* Main Form Column */}
        <div className="w-full max-w-md mx-auto my-auto py-4 sm:py-6 space-y-6">
          {/* Mode Switcher Tabs for Sign In / Create Account */}
          {showAuthTabs && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={currentActiveView === 'signin'}
                onClick={() => switchAuthMode('signin')}
                className={`py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  currentActiveView === 'signin'
                    ? 'bg-white text-black shadow-sm'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={currentActiveView === 'signup'}
                onClick={() => switchAuthMode('signup')}
                className={`py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  currentActiveView === 'signup'
                    ? 'bg-white text-black shadow-sm'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {/* VIEW: EMAIL CONFIRMATION SENT */}
          {currentActiveView === 'confirm_sent' && (
            <div className="space-y-5 py-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-xl bg-white/[0.06] border border-white/[0.12] text-white flex items-center justify-center">
                <Mail className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-bold text-white tracking-tight">Check your inbox</h1>
                <p className="text-sm text-white/65 leading-relaxed">
                  We sent a verification link to{' '}
                  <strong className="text-white">{email || pendingEmailForResend || 'your email'}</strong>.
                  Confirm your address to continue to ULTRA+.
                </p>
              </div>
              <div className="space-y-3 pt-2">
                <button
                  onClick={handleResendClick}
                  disabled={resendCooldownSeconds > 0}
                  type="button"
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white hover:bg-white/90 text-black font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {resendCooldownSeconds > 0
                      ? `Resend email (${resendCooldownSeconds}s)`
                      : 'Resend confirmation email'}
                  </span>
                </button>
                <button
                  onClick={() => switchAuthMode('signin')}
                  type="button"
                  className="text-xs text-white/65 hover:text-white font-semibold cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          )}

          {/* VIEW: EMAIL CONFIRMED SUCCESS */}
          {currentActiveView === 'confirm_success' && (
            <div className="space-y-5 py-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-bold text-white tracking-tight">Email Confirmed</h1>
                <p className="text-sm text-white/65 leading-relaxed">
                  Your account is verified and ready across all devices.
                </p>
              </div>
              <button
                onClick={() => {
                  setAuthModalState('none');
                  onNavigate('/profiles');
                }}
                type="button"
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white hover:bg-white/90 text-black font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>Choose Profile</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* VIEW: CONFIRM ERROR */}
          {currentActiveView === 'confirm_error' && (
            <div className="space-y-5 py-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-bold text-white tracking-tight">Verification Link Expired</h1>
                <p className="text-sm text-white/65 leading-relaxed">
                  This confirmation link is invalid or has already been used.
                </p>
              </div>
              <div className="space-y-3 pt-2">
                <button
                  onClick={() => switchAuthMode('forgot')}
                  type="button"
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Request new link</span>
                </button>
                <button
                  onClick={() => switchAuthMode('signin')}
                  type="button"
                  className="text-xs text-white/65 hover:text-white font-semibold cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          )}

          {/* VIEW: SIGN IN / CREATE ACCOUNT / FORGOT / RESET */}
          {(currentActiveView === 'signin' ||
            currentActiveView === 'signup' ||
            currentActiveView === 'forgot' ||
            currentActiveView === 'reset_password') && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  {currentActiveView === 'signin' && 'Sign in to ULTRA+'}
                  {currentActiveView === 'signup' && 'Create your account'}
                  {currentActiveView === 'forgot' && 'Reset your password'}
                  {currentActiveView === 'reset_password' && 'Set a new password'}
                </h1>
                <p className="text-sm text-white/60 leading-relaxed">
                  {currentActiveView === 'signin' &&
                    'Pick up where you left off across movies, series, and anime.'}
                  {currentActiveView === 'signup' &&
                    'Sync watchlists, history, profiles, and recommendations everywhere.'}
                  {currentActiveView === 'forgot' &&
                    'Enter the email linked to your account to receive a recovery link.'}
                  {currentActiveView === 'reset_password' &&
                    'Choose a strong password for your ULTRA+ account.'}
                </p>
              </div>

              {/* Inline validation / auth error banner */}
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-200 text-xs leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Social Sign-In Providers */}
              {showAuthTabs && (
                <div className="space-y-2.5">
                  <button
                    onClick={() => handleSocialSignIn('google')}
                    type="button"
                    disabled={isLoading}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white hover:bg-neutral-100 text-neutral-950 font-semibold text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.95H1.19v3.15C3.17 21.36 7.24 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.25c-.25-.72-.38-1.49-.38-2.25s.13-1.53.38-2.25V6.6H1.19C.43 8.13 0 9.87 0 12s.43 3.87 1.19 5.4l4.09-3.15z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.24 0 3.17 2.64 1.19 6.6l4.09 3.15c.95-2.84 3.6-4.95 6.72-4.95z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      onClick={() => handleSocialSignIn('x')}
                      type="button"
                      disabled={isLoading}
                      className="min-h-[44px] py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.1] text-white font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                      </svg>
                      <span>Continue with X</span>
                    </button>

                    <button
                      onClick={() => handleSocialSignIn('discord')}
                      type="button"
                      disabled={isLoading}
                      className="min-h-[44px] py-2.5 px-3 rounded-xl bg-[#5865F2] hover:bg-[#4E5AC4] text-white font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                      </svg>
                      <span>Discord</span>
                    </button>
                  </div>

                  <div className="relative flex items-center py-1">
                    <div className="flex-1 border-t border-white/[0.08]" />
                    <span className="px-3 text-xs text-white/45">or with email</span>
                    <div className="flex-1 border-t border-white/[0.08]" />
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {currentActiveView === 'signup' && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-name" className="block text-xs font-medium text-white/80">
                      Display Name
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                      <input
                        id="auth-name"
                        type="text"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          setFormError(null);
                        }}
                        placeholder="Alex Morgan"
                        className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/40 transition-colors"
                      />
                    </div>
                  </div>
                )}

                {currentActiveView !== 'reset_password' && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-email" className="block text-xs font-medium text-white/80">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setFormError(null);
                        }}
                        placeholder="name@example.com"
                        className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/40 transition-colors"
                      />
                    </div>
                  </div>
                )}

                {(currentActiveView === 'signin' ||
                  currentActiveView === 'signup' ||
                  currentActiveView === 'reset_password') && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="auth-password" className="block text-xs font-medium text-white/80">
                        {currentActiveView === 'reset_password' ? 'New Password' : 'Password'}
                      </label>
                      {currentActiveView === 'signin' && (
                        <button
                          type="button"
                          onClick={() => switchAuthMode('forgot')}
                          className="text-xs text-white/65 hover:text-white font-medium cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={currentActiveView === 'signin' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setFormError(null);
                        }}
                        placeholder="••••••••"
                        className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/40 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-white/45 hover:text-white p-1.5 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {(currentActiveView === 'signup' || currentActiveView === 'reset_password') && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-white/80">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                      <input
                        id="auth-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          setFormError(null);
                        }}
                        placeholder="••••••••"
                        className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/40 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-white/45 hover:text-white p-1.5 cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {currentActiveView === 'signup' && (
                  <label className="flex items-center gap-2.5 cursor-pointer pt-1 select-none">
                    <input
                      type="checkbox"
                      checked={isKids}
                      onChange={(e) => setIsKids(e.target.checked)}
                      className="w-4 h-4 rounded border-white/25 bg-white/5 accent-white cursor-pointer"
                    />
                    <span className="text-xs text-white/75">Enable Kids Safe Content Filter</span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>
                        {currentActiveView === 'signin' && 'Sign In'}
                        {currentActiveView === 'signup' && 'Create Account'}
                        {currentActiveView === 'forgot' && 'Send Recovery Link'}
                        {currentActiveView === 'reset_password' && 'Update Password'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="flex items-center justify-between gap-4 pt-1 text-xs">
                <button
                  onClick={handleGuestSignIn}
                  type="button"
                  className="text-white/60 hover:text-white font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Continue as Guest</span>
                </button>

                {currentActiveView === 'forgot' || currentActiveView === 'reset_password' ? (
                  <button
                    type="button"
                    onClick={() => switchAuthMode('signin')}
                    className="text-white/80 hover:text-white font-semibold cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchAuthMode(currentActiveView === 'signin' ? 'signup' : 'signin')}
                    className="text-white/80 hover:text-white font-semibold cursor-pointer"
                  >
                    {currentActiveView === 'signin' ? 'Create an account' : 'Sign in instead'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Legal Footer */}
        <div className="pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/45">
          <span>ULTRA+ Account Security</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/legal?tab=terms')}
              className="hover:text-white/80 cursor-pointer"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/legal?tab=privacy')}
              className="hover:text-white/80 cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/legal?tab=cookies')}
              className="hover:text-white/80 cursor-pointer"
            >
              Cookies
            </button>
          </div>
        </div>
      </section>

      {/* SIDE TWO — CINEMATIC CONTENT SHOWCASE */}
      <aside className="hidden lg:flex lg:col-span-7 relative min-h-screen overflow-hidden bg-[#0c0e12] items-center justify-center">
        <SignInMovieMarquee variant="split" />

        {/* Measured Edge Contrast Scrims (non-blocking pointer-events) */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#111318] via-transparent to-[#0c0e12]/60 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0c0e12] via-transparent to-[#0c0e12]/80 pointer-events-none" />

        <div className="relative z-10 mt-auto w-full p-12 pointer-events-none">
          <div className="max-w-lg space-y-2">
            <p className="text-xs font-medium text-white/65">
              Cinema · Television · Anime
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
              Every world you follow, synced in one library.
            </h2>
            <p className="text-sm text-white/65 leading-relaxed">
              Your watch progress, collections, history analytics, and personalized discovery travel cleanly across devices.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
};
