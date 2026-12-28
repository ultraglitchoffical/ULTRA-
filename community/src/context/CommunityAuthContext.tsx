// Standalone Community Auth Context — Account-Level Supabase Auth Only
// Intentionally excludes streaming viewing profiles, PINs, and Kids Mode.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface CommunityAuthUser {
  id: string;
  name: string;
  email: string;
  role?: 'admin' | 'user';
  emailConfirmedAt?: string | null;
  isEmailVerified?: boolean;
}

interface CommunityAuthContextValue {
  user: CommunityAuthUser | null;
  session: Session | null;
  loading: boolean;
  isKidsMode: false;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName?: string) => Promise<string>;
  signOut: () => Promise<void>;
}

const CommunityAuthContext = createContext<CommunityAuthContextValue | undefined>(undefined);

function mapUser(u: User | null | undefined): CommunityAuthUser | null {
  if (!u || !u.email) return null;
  const meta = (u.user_metadata || {}) as Record<string, unknown>;
  const name =
    typeof meta.full_name === 'string' && meta.full_name.trim()
      ? meta.full_name.trim()
      : typeof meta.name === 'string' && meta.name.trim()
      ? meta.name.trim()
      : u.email.split('@')[0];

  return {
    id: u.id,
    name,
    email: u.email,
    emailConfirmedAt: u.email_confirmed_at ?? null,
    isEmailVerified: Boolean(u.email_confirmed_at)
  };
}

export const CommunityAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession ?? null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string, displayName?: string) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: displayName?.trim() ? { data: { full_name: displayName.trim() } } : undefined
    });
    if (error) throw error;
    return data.session ? 'Account created and signed in.' : 'Account created. Check your email to confirm your address.';
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const value = useMemo<CommunityAuthContextValue>(() => ({
    user: mapUser(session?.user),
    session,
    loading,
    isKidsMode: false,
    configured: isSupabaseConfigured,
    signIn,
    signUp,
    signOut
  }), [session, loading, signIn, signUp, signOut]);

  return (
    <CommunityAuthContext.Provider value={value}>
      {children}
    </CommunityAuthContext.Provider>
  );
};

export function useAuth(): CommunityAuthContextValue {
  const ctx = useContext(CommunityAuthContext);
  if (!ctx) throw new Error('useAuth must be used within CommunityAuthProvider.');
  return ctx;
}
