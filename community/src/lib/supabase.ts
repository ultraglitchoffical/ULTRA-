// Standalone Community Supabase Browser Client
// Zero streaming DDL, zero local fallback DB, zero hardcoded URLs or keys.

import { createClient, SupabaseClient } from '@supabase/supabase-js';

interface RuntimeCommunityConfig {
  supabaseUrl?: string;
  supabasePublishableKey?: string;
  apiBaseUrl?: string;
  routeBase?: string;
}

declare global {
  interface Window {
    __COMMUNITY_CONFIG__?: RuntimeCommunityConfig;
  }
}

function readViteEnv(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    const val = env?.[key];
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

function readRuntimeConfig(): RuntimeCommunityConfig {
  if (typeof window === 'undefined') return {};
  const cfg = window.__COMMUNITY_CONFIG__;
  return cfg && typeof cfg === 'object' ? cfg : {};
}

const runtimeCfg = readRuntimeConfig();
const rawUrl = readViteEnv('VITE_SUPABASE_URL') || (runtimeCfg.supabaseUrl || '').trim();
const rawKey =
  readViteEnv('VITE_SUPABASE_PUBLISHABLE_KEY') ||
  readViteEnv('VITE_SUPABASE_ANON_KEY') ||
  (runtimeCfg.supabasePublishableKey || '').trim();

export const isSupabaseConfigured = Boolean(rawUrl && rawKey);

export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(rawUrl, rawKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : (new Proxy({} as SupabaseClient, {
      get(_target, prop) {
        if (prop === 'auth') {
          return {
            getSession: async () => ({ data: { session: null }, error: null }),
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
            signInWithPassword: async () => ({ data: { session: null, user: null }, error: new Error('Supabase is not configured.') }),
            signUp: async () => ({ data: { session: null, user: null }, error: new Error('Supabase is not configured.') }),
            signOut: async () => ({ error: null })
          };
        }
        throw new Error('Supabase client is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
      }
    }) as SupabaseClient);
