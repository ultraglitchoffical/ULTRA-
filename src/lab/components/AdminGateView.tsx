import React from 'react';
import { AlertOctagon, ExternalLink, Lock, LogOut, ShieldCheck, Sparkles } from 'lucide-react';

interface AdminGateViewProps {
  authState: 'checking' | 'unauthenticated' | 'forbidden' | 'error';
  signedInEmail?: string | null;
  errorMessage?: string | null;
  isSigningIn: boolean;
  supabaseOAuthUrl?: string | null;
  onSignInSupabaseGoogle: () => void;
  onSignInFirebaseGoogle: () => void;
  onSignOut: () => void;
  onRetryCheck: () => void;
}

export const AdminGateView: React.FC<AdminGateViewProps> = ({
  authState,
  signedInEmail,
  errorMessage,
  isSigningIn,
  supabaseOAuthUrl,
  onSignInSupabaseGoogle,
  onSignInFirebaseGoogle,
  onSignOut,
  onRetryCheck
}) => {
  return (
    <div className="min-h-screen bg-[#07080D] text-zinc-100 flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden">
      {/* Subtle architectural ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[720px] h-[360px] rounded-full bg-gradient-to-r from-violet-600/18 via-blue-600/14 to-transparent blur-3xl"
      />

      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#0D0F18]/95 shadow-2xl shadow-black/70 overflow-hidden">
        <div className="h-1 w-full bg-gradient-to-r from-violet-500 via-indigo-500 to-blue-500" />

        <div className="p-7 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-violet-300">
                <Lock className="w-3.5 h-3.5 text-violet-400" />
                <span>Restricted Admin Console</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                ULTRA+ 4K Discovery Lab
              </h1>
            </div>
            <div className="w-10 h-10 rounded-xl border border-violet-500/30 bg-violet-500/10 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-violet-400" />
            </div>
          </div>

          <p className="text-sm text-zinc-400 leading-relaxed">
            Private administrator workspace for TMDB catalog discovery, sandboxed Cinezo 4K playback verification, and server-audited verification records.
          </p>

          {authState === 'checking' && (
            <div className="rounded-xl border border-white/10 bg-[#131624] p-4 flex items-center gap-3">
              <div className="w-5 h-5 rounded-full border-2 border-violet-500 border-t-transparent animate-spin shrink-0" />
              <div className="text-sm text-zinc-300">
                Verifying server-side administrator credentials...
              </div>
            </div>
          )}

          {authState === 'forbidden' && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <AlertOctagon className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-rose-200">
                    Access Denied — Administrator Role Required
                  </h2>
                  <p className="text-xs text-rose-200/80 leading-relaxed">
                    {signedInEmail
                      ? `Signed in as ${signedInEmail}, which is not authorized for administrator access.`
                      : 'This account does not have administrator permissions.'}
                  </p>
                  {errorMessage && (
                    <p className="text-xs text-rose-300/70 font-mono-code pt-1">{errorMessage}</p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-rose-400/30 bg-rose-500/15 hover:bg-rose-500/25 px-4 py-2.5 text-sm font-medium text-rose-100 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign Out & Switch Admin Account
              </button>
            </div>
          )}

          {authState === 'error' && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-3">
              <p className="text-xs text-amber-200 leading-relaxed">
                {errorMessage || 'Could not verify your session with the server.'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onRetryCheck}
                  className="flex-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 px-3 py-2 text-xs font-medium text-amber-100 transition-colors cursor-pointer"
                >
                  Retry Verification
                </button>
                {signedInEmail && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
                  >
                    Sign Out
                  </button>
                )}
              </div>
            </div>
          )}

          {(authState === 'unauthenticated' || authState === 'error') && (
            <div className="space-y-3">
              {supabaseOAuthUrl ? (
                <div className="rounded-xl border border-violet-500/35 bg-violet-500/10 p-4 space-y-3">
                  <p className="text-xs text-zinc-200 leading-relaxed">
                    Google OAuth must open outside the embedded preview frame. Complete Google sign-in in a new tab and this console will unlock automatically.
                  </p>
                  <a
                    href={supabaseOAuthUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-4 py-2.5 text-sm font-semibold text-white transition-all"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Continue to Supabase Google Sign-In
                  </a>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={onSignInSupabaseGoogle}
                  className="w-full inline-flex items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 disabled:opacity-60 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-950/50 transition-all cursor-pointer"
                >
                  {isSigningIn ? (
                    <>
                      <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                      <span>Preparing Google Sign-In...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Sign In with Google (Supabase Admin)</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                disabled={isSigningIn}
                onClick={onSignInFirebaseGoogle}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-60 px-4 py-2.5 text-xs font-medium text-zinc-300 transition-colors cursor-pointer"
              >
                Or Sign In with Firebase Google
              </button>

              {errorMessage && authState === 'unauthenticated' && (
                <p className="text-xs text-rose-300 text-center">{errorMessage}</p>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-white/10 flex items-center justify-between text-[11px] text-zinc-500">
            <span>Server-Verified Admin RBAC</span>
            <a
              href="/"
              className="text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              Return to ULTRA+
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
