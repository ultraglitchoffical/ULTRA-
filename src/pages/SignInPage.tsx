// ULTRA+ standalone cinematic sign-in experience
// High-density, modular standalone authentication page utilizing SignInMovieMarquee background

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mail,
  Lock,
  User,
  Sparkles,
  ArrowRight,
  Shield,
  Play,
  Users,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Send,
  ArrowLeft,
  Compass
} from 'lucide-react';
import { UltraPlusLogo } from '../components/ui/UltraPlusLogo';
import { SignInMovieMarquee } from '../components/auth/SignInMovieMarquee';
import { useAuth, AuthModalState } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';
import { usePageSEO } from '../hooks/useDocumentTitle';

export const SignInPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Sign In to ULTRA+ — Cinematic Infinite Streaming',
    description: 'Sign in to your ULTRA+ premium account. Sync your cloud libraries, continuous watch history, custom profiles, and unlock personalized Fero AI recommendation streams.',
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

  // Internal view fallback if global state is none or normal
  const [internalView, setInternalView] = useState<'signin' | 'signup' | 'forgot' | 'reset_password'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [isKids, setIsKids] = useState(false);

  // UI Toggles
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Sync state transitions from redirect links (e.g. password resets from email)
  useEffect(() => {
    if (authModalState !== 'none') {
      if (authModalState === 'reset_password') {
        setInternalView('reset_password');
      } else if (authModalState === 'signin') {
        setInternalView('signin');
      } else if (authModalState === 'signup') {
        setInternalView('signup');
      } else if (authModalState === 'forgot') {
        setInternalView('forgot');
      }
    }
  }, [authModalState]);

  // If user becomes signed in, navigate to Who's Watching profile picker
  useEffect(() => {
    if (user) {
      onNavigate('/profiles');
    }
  }, [user, onNavigate]);

  const currentActiveView: AuthModalState = authModalState !== 'none' ? authModalState : internalView;

  // Form submission logic mapping to our Auth actions
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      if (currentActiveView === 'signup') {
        if (password !== confirmPassword) {
          showToast('Passwords do not match.', 'error');
          setIsLoading(false);
          return;
        }
        if (password.length < 6) {
          showToast('Password must be at least 6 characters long.', 'error');
          setIsLoading(false);
          return;
        }

        const displayName = name.trim() || email.split('@')[0] || 'User';
        const res = await signUpUser(displayName, email, password);

        if (res.success) {
          if (res.requiresVerification) {
            setAuthModalState('confirm_sent');
          } else {
            showToast(`Welcome to ULTRA+, ${displayName}! Account created.`, 'success');
            addNotification({
              type: 'info',
              title: 'Welcome to ULTRA+',
              message: 'Thanks for joining ULTRA+. Explore movies, series, watch parties, and more.'
            });
            onNavigate('/profiles');
          }
        }
      } else if (currentActiveView === 'signin') {
        const res = await signInUser(email, password);
        if (res.success) {
          if (res.requiresVerification) {
            setAuthModalState('confirm_sent');
          } else {
            showToast('Welcome back to ULTRA+!', 'success');
            onNavigate('/profiles');
          }
        }
      } else if (currentActiveView === 'forgot') {
        const success = await resetPassword(email);
        if (success) {
          setAuthModalState('confirm_sent');
        }
      } else if (currentActiveView === 'reset_password') {
        if (password !== confirmPassword) {
          showToast('Passwords do not match.', 'error');
          setIsLoading(false);
          return;
        }
        const success = await updateUserPassword(password);
        if (success) {
          setAuthModalState('signin');
          setInternalView('signin');
        }
      }
    } catch (err: any) {
      showToast(err.message || 'Authentication failed. Please try again.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSocialSignIn = async (provider: 'google' | 'x' | 'discord') => {
    setIsLoading(true);
    try {
      const success = await signInWithSocialProvider(provider);
      if (success) {
        onNavigate('/');
      }
    } catch (err: any) {
      showToast(err.message || `${provider.toUpperCase()} sign-in failed`, 'error');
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

  const resetFormState = () => {
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setName('');
  };

  return (
    <div id="standalone-signin-page" className="relative w-full h-screen overflow-hidden bg-[#04060A] text-white flex items-center justify-center font-sans">
      
      {/* New Modular Cinematic Live Poster Backdrop */}
      <SignInMovieMarquee />

      {/* Cinematic Vignette Overlay to Blend Edges and Core Dark Glow */}
      <div className="absolute inset-0 z-10 bg-gradient-to-b from-[#04060A]/90 via-[#04060A]/75 to-[#04060A]/95 pointer-events-none" />
      <div className="absolute inset-0 z-10 bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.08)_0%,transparent_70%)] pointer-events-none" />
      <div className="absolute inset-0 z-10 shadow-[inset_0_0_120px_rgba(0,0,0,0.95)] pointer-events-none" />

      {/* Top Left Navigation Back to ULTRA+ browsing */}
      <div className="absolute top-6 left-6 z-30 sm:left-12">
        <button
          onClick={() => onNavigate('/')}
          className="group inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-indigo-500/20 text-xs font-bold text-slate-300 hover:text-white transition-all cursor-pointer select-none active:scale-95"
        >
          <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to ULTRA+</span>
        </button>
      </div>

      {/* Center Layout Panel Container */}
      <div className="relative z-20 w-full max-w-5xl mx-auto px-4 md:px-10 flex items-center justify-center">
        
        {/* 2-Pane Split-Screen Layout on Desktop for Premium Corporate Brand Feeling */}
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-black/65 border border-white/10 backdrop-blur-3xl rounded-[32px] overflow-hidden p-6 sm:p-10 lg:p-12 shadow-2xl relative max-h-[92vh] overflow-y-auto">
          
          {/* Subtle Accent Glows Inside Card */}
          <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/10 blur-[100px] rounded-full pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-80 h-80 bg-purple-500/5 blur-[100px] rounded-full pointer-events-none" />

          {/* Left Column: Premium Typographic & Feature Preview Panel */}
          <div className="lg:col-span-5 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-white/10 pb-6 lg:pb-0 lg:pr-10">
            <div className="space-y-6">
              <div className="flex items-center gap-1">
                <UltraPlusLogo size="lg" animated />
              </div>
              
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[9px] font-black uppercase tracking-wider">
                  <Sparkles className="w-2.5 h-2.5 animate-pulse" />
                  <span>Cinematic Streaming 2.0</span>
                </span>
                <h3 className="text-2xl font-black tracking-tight text-white leading-tight">
                  One Account.<br/>Infinite Dimensions.
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Sign in to unify your experience across all screen sizes. Experience low-latency streaming and smart recommendations.
                </p>
              </div>

              <div className="space-y-4 pt-2">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/10 text-indigo-400 shrink-0">
                    <Play className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">Continuous Streaming Sync</h4>
                    <p className="text-[11px] text-slate-400">Save progress and pick up exactly where you left off.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/10 text-purple-400 shrink-0">
                    <Users className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">Avatar Watch Parties</h4>
                    <p className="text-[11px] text-slate-400">Sync playback instantly with friends worldwide.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-500/10 text-sky-400 shrink-0">
                    <Compass className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">Fero AI Assistant</h4>
                    <p className="text-[11px] text-slate-400">Smart language discovery engine at your fingertips.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 lg:mt-0 pt-4 flex items-center gap-2.5 text-[10px] text-slate-500">
              <Shield className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>Secured via industry standard end-to-end user tokens.</span>
            </div>
          </div>

          {/* Right Column: User Input Authentication Form */}
          <div className="lg:col-span-7 flex flex-col justify-center lg:pl-6 space-y-6">
            
            {/* VIEW: EMAIL CONFIRMATION SENT */}
            {currentActiveView === 'confirm_sent' && (
              <div className="text-center space-y-5 py-4 max-w-md mx-auto w-full">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
                  <Mail className="w-7 h-7 animate-bounce" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-white">Confirm Your Email</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    We've sent an activation link to{' '}
                    <strong className="text-white">{email || pendingEmailForResend || 'your email address'}</strong>.
                    Please check your spam or inbox and confirm to start streaming on ULTRA+.
                  </p>
                </div>

                <div className="pt-2 space-y-3">
                  <button
                    onClick={handleResendClick}
                    disabled={resendCooldownSeconds > 0}
                    type="button"
                    className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {resendCooldownSeconds > 0
                        ? `Resend Email (${resendCooldownSeconds}s)`
                        : 'Resend Confirmation Email'}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setAuthModalState('signin');
                      setInternalView('signin');
                    }}
                    type="button"
                    className="text-xs text-slate-400 hover:text-white transition-colors block mx-auto font-semibold"
                  >
                    Return to Sign In
                  </button>
                </div>
              </div>
            )}

            {/* VIEW: EMAIL CONFIRMED SUCCESS */}
            {currentActiveView === 'confirm_success' && (
              <div className="text-center space-y-5 py-4 max-w-md mx-auto w-full">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-white">Email Confirmed!</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Your email address has been successfully verified. Your account is active and primed for playback.
                  </p>
                </div>

                <button
                  onClick={() => {
                    setAuthModalState('none');
                    onNavigate('/');
                  }}
                  type="button"
                  className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-lg shadow-emerald-500/20"
                >
                  <span>Start Streaming</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* VIEW: CONFIRM ERROR OR EXPIRED LINK */}
            {currentActiveView === 'confirm_error' && (
              <div className="text-center space-y-5 py-4 max-w-md mx-auto w-full">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/20 border border-rose-500/30 text-rose-400 flex items-center justify-center">
                  <AlertCircle className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-white">Link Invalid or Expired</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    This security confirmation token is no longer valid, or has already been consumed.
                  </p>
                </div>

                <div className="space-y-2 pt-2">
                  <button
                    onClick={() => {
                      setAuthModalState('forgot');
                      setInternalView('forgot');
                    }}
                    type="button"
                    className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Send New Confirmation</span>
                  </button>

                  <button
                    onClick={() => {
                      setAuthModalState('signin');
                      setInternalView('signin');
                    }}
                    type="button"
                    className="text-xs text-slate-400 hover:text-white transition-colors block mx-auto"
                  >
                    Return to Sign In
                  </button>
                </div>
              </div>
            )}

            {/* VIEW: STANDARD AUTH FLOWS (SIGN IN, SIGN UP, FORGOT, RESET PASSWORD) */}
            {(currentActiveView === 'signin' ||
              currentActiveView === 'signup' ||
              currentActiveView === 'forgot' ||
              currentActiveView === 'reset_password') && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="text-2xl font-black text-white tracking-tight">
                    {currentActiveView === 'signin' && 'Welcome Back'}
                    {currentActiveView === 'signup' && 'Join ULTRA+'}
                    {currentActiveView === 'forgot' && 'Reset Password'}
                    {currentActiveView === 'reset_password' && 'Enter New Password'}
                  </h2>
                  <p className="text-xs text-slate-400 font-medium leading-relaxed">
                    {currentActiveView === 'signin' && 'Sign in to access your cloud library & watch history.'}
                    {currentActiveView === 'signup' && 'Create your permanent account to start streaming.'}
                    {currentActiveView === 'forgot' && 'Provide your email to receive a password recovery token.'}
                    {currentActiveView === 'reset_password' && 'Provide a new secure password for your profile.'}
                  </p>
                </div>

                {/* Social logins */}
                {(currentActiveView === 'signin' || currentActiveView === 'signup') && (
                  <div className="space-y-2.5">
                    <button
                      onClick={() => handleSocialSignIn('google')}
                      type="button"
                      disabled={isLoading}
                      className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-black font-extrabold text-xs flex items-center justify-center gap-3 transition-all shadow-md cursor-pointer active:scale-[0.98] disabled:opacity-50"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24">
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
                        className="py-2.5 px-3 rounded-xl bg-zinc-950 hover:bg-zinc-900 border border-white/10 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50"
                      >
                        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                        </svg>
                        <span>Continue with X</span>
                      </button>

                      <button
                        onClick={() => handleSocialSignIn('discord')}
                        type="button"
                        disabled={isLoading}
                        className="py-2.5 px-3 rounded-xl bg-[#5865F2] hover:bg-[#4E5AC4] text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50"
                      >
                        <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                          <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                      </svg>
                      <span>Discord</span>
                    </button>
                  </div>
                </div>
              )}

                {(currentActiveView === 'signin' || currentActiveView === 'signup') && (
                  <div className="relative text-center my-3.5">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-white/10"></div>
                    </div>
                    <span className="relative px-3.5 bg-[#0D121F]/20 text-[9px] font-bold text-slate-500 uppercase tracking-widest">
                      Or continue with email
                    </span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3.5">
                  {/* FULL NAME (Sign Up view) */}
                  {currentActiveView === 'signup' && (
                    <div className="space-y-1">
                      <label className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                        Full Name / Display Name
                      </label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Your name"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/60 border border-white/10 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors"
                        />
                      </div>
                    </div>
                  )}

                  {/* EMAIL ADDRESS */}
                  {currentActiveView !== 'reset_password' && (
                    <div className="space-y-1">
                      <label className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/60 border border-white/10 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors"
                        />
                      </div>
                    </div>
                  )}

                  {/* PASSWORD */}
                  {(currentActiveView === 'signin' || currentActiveView === 'signup' || currentActiveView === 'reset_password') && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                          {currentActiveView === 'reset_password' ? 'New Password' : 'Password'}
                        </label>
                        {currentActiveView === 'signin' && (
                          <button
                            type="button"
                            onClick={() => {
                              setAuthModalState('forgot');
                              setInternalView('forgot');
                            }}
                            className="text-[10px] text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer"
                          >
                            Forgot Password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-950/60 border border-white/10 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white p-1"
                        >
                          {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* CONFIRM PASSWORD */}
                  {(currentActiveView === 'signup' || currentActiveView === 'reset_password') && (
                    <div className="space-y-1">
                      <label className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                        Confirm Password
                      </label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-950/60 border border-white/10 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white p-1"
                        >
                          {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* KIDS FILTERS */}
                  {currentActiveView === 'signup' && (
                    <label className="flex items-center gap-2 cursor-pointer pt-1 select-none">
                      <input
                        type="checkbox"
                        checked={isKids}
                        onChange={(e) => setIsKids(e.target.checked)}
                        className="rounded border-slate-700 text-indigo-500 focus:ring-indigo-500 bg-slate-950"
                      />
                      <span className="text-xs text-slate-300 font-semibold">Enable Kids Safe Content Filter</span>
                    </label>
                  )}

                  {(currentActiveView === 'signin' || currentActiveView === 'signup') && (
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Review our{' '}
                      <button
                        type="button"
                        onClick={() => onNavigate('/legal?tab=terms')}
                        className="text-indigo-400 hover:underline font-semibold cursor-pointer"
                      >
                        Terms &amp; Conditions
                      </button>
                      ,{' '}
                      <button
                        type="button"
                        onClick={() => onNavigate('/legal?tab=privacy')}
                        className="text-indigo-400 hover:underline font-semibold cursor-pointer"
                      >
                        Privacy Policy
                      </button>
                      , and{' '}
                      <button
                        type="button"
                        onClick={() => onNavigate('/legal?tab=cookies')}
                        className="text-indigo-400 hover:underline font-semibold cursor-pointer"
                      >
                        Cookies Notice
                      </button>
                      . Scheduled December 2026 Terms take effect only upon commencement confirmation.
                    </p>
                  )}

                  {/* SUBMIT BUTTON */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-xs text-white flex items-center justify-center gap-2 transition-transform active:scale-[0.98] shadow-lg shadow-indigo-500/20 cursor-pointer disabled:opacity-50"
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

                {/* Switchers */}
                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    onClick={handleGuestSignIn}
                    type="button"
                    className="text-slate-400 hover:text-white font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Continue as Guest</span>
                  </button>

                  <button
                    onClick={() => {
                      resetFormState();
                      if (currentActiveView === 'signin') {
                        setInternalView('signup');
                        setAuthModalState('none');
                      } else {
                        setInternalView('signin');
                        setAuthModalState('none');
                      }
                    }}
                    type="button"
                    className="text-indigo-400 hover:text-indigo-300 font-bold transition-colors cursor-pointer"
                  >
                    {currentActiveView === 'signin'
                      ? "Don't have an account? Sign Up"
                      : 'Already have an account? Sign In'}
                  </button>
                </div>
              </div>
            )}

          </div>

        </div>

      </div>
    </div>
  );
};
