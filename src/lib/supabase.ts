// ULTRA+ Supabase Client & Database Architecture
// High-performance managed authentication, normalized PostgreSQL tables, and Row-Level Security

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  UserProfile,
  MyListItem,
  FavoriteItem,
  WatchHistoryItem,
  WatchQueueItem,
  UserRating,
  NotInterestedItem,
  PersonalizationSettings,
  ImdbImportSummary
} from '../types/index';

// Environment variable extraction with support for various naming standards
const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as any).env || {} : {};
const procEnv = typeof process !== 'undefined' ? process.env || {} : {};

const rawUrl =
  metaEnv.VITE_SUPABASE_URL ||
  metaEnv.SUPABASE_URL ||
  procEnv.VITE_SUPABASE_URL ||
  procEnv.SUPABASE_URL ||
  'https://xeixvjbecmtsfbhulmpt.supabase.co';

// Clean trailing /rest/v1 or trailing slashes
const SUPABASE_URL = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');

const SUPABASE_ANON_KEY =
  metaEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
  metaEnv.VITE_SUPABASE_ANON_KEY ||
  metaEnv.SUPABASE_PUBLISHABLE_KEY ||
  procEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
  procEnv.SUPABASE_PUBLISHABLE_KEY ||
  procEnv.SUPABASE_ANON_KEY ||
  'sb_publishable_kzxYJcszl6sy2nyVBT_AHw_KpujOCaD';

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL &&
  !SUPABASE_URL.includes('dummy') &&
  SUPABASE_ANON_KEY &&
  !SUPABASE_ANON_KEY.includes('dummy')
);

import { getAuthRedirectUri, getPasswordResetRedirectUri, getEmailConfirmationRedirectUri, getOAuthRedirectUri } from '../services/authRedirectService';

export { getAuthRedirectUri, getPasswordResetRedirectUri, getEmailConfirmationRedirectUri, getOAuthRedirectUri };
export const getAuthRedirectUrl = getAuthRedirectUri;

// Resilient Supabase client instance
export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: typeof window !== 'undefined' ? window.localStorage : undefined,
  },
  db: {
    schema: 'public',
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

// Normalized Table Definitions & SQL Schema DDL (For Web Dashboard Schema Inspector & 1-Click Setup)
export const SUPABASE_SCHEMA_SQL = `-- ============================================================
-- ULTRA+ ENTERPRISE POSTGRESQL / SUPABASE NORMALIZED SCHEMA
-- Managed Authentication, Profile Multi-Tenancy & RLS
-- ============================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PUBLIC PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  display_name TEXT,
  username TEXT UNIQUE,
  email TEXT,
  avatar TEXT DEFAULT '',
  avatar_type TEXT DEFAULT 'initials',
  preset_avatar_id TEXT,
  custom_avatar_url TEXT,
  bio TEXT DEFAULT '',
  profile_frame TEXT DEFAULT 'none',
  accent_color TEXT DEFAULT '#3B82F6',
  profile_theme TEXT DEFAULT 'dark',
  profile_background TEXT DEFAULT 'default',
  appearance_preset TEXT DEFAULT 'custom',
  custom_background_url TEXT,
  is_kids BOOLEAN DEFAULT FALSE,
  is_locked BOOLEAN DEFAULT FALSE,
  pin TEXT,
  pin_hash TEXT,
  pin_salt TEXT,
  profile_type TEXT DEFAULT 'adult',
  age INTEGER,
  birth_year INTEGER,
  age_band TEXT DEFAULT '18+',
  rating_region TEXT DEFAULT 'US',
  unknown_rating_policy TEXT DEFAULT 'conservative_13_plus',
  kids_mode_locked BOOLEAN DEFAULT FALSE,
  blocked_tmdb_ids JSONB DEFAULT '[]'::jsonb,
  parental_controls JSONB DEFAULT NULL,
  favorite_genres INTEGER[] DEFAULT '{}',
  favorite_movies JSONB DEFAULT '[]',
  favorite_series JSONB DEFAULT '[]',
  favorite_people JSONB DEFAULT '[]',
  favorite_franchises JSONB DEFAULT '[]',
  custom_lists JSONB DEFAULT '[]',
  notifications JSONB DEFAULT NULL,
  extended_notifications JSONB DEFAULT NULL,
  notification_preferences JSONB DEFAULT '{"newEpisodes": true, "recommendations": true, "watchParty": true, "fero": true, "systemNotices": true}',
  privacy JSONB DEFAULT NULL,
  privacy_settings JSONB DEFAULT '{"profileVisibility": "public", "showFavorites": true, "showFavoriteGenres": true, "showPublicLists": true, "showWatchPartyIdentity": true}',
  watch_party_identity JSONB DEFAULT '{"displayNameType": "profile_name", "avatarType": "profile"}',
  homepage_preferences JSONB DEFAULT NULL,
  content_preferences JSONB DEFAULT NULL,
  personalization_intensity TEXT DEFAULT 'standard',
  fero_preferences JSONB DEFAULT NULL,
  playback_preferences JSONB DEFAULT NULL,
  accessibility_preferences JSONB DEFAULT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes on user_id, profile_id, and username for high-speed multi-profile lookups
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS unq_profiles_profile_id_idx ON public.profiles(profile_id);
CREATE INDEX IF NOT EXISTS idx_profiles_username ON public.profiles(username);

-- 2. WATCHLIST / MY LIST TABLE
CREATE TABLE IF NOT EXISTS public.my_list (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  release_date TEXT,
  rating NUMERIC DEFAULT 0,
  genres JSONB DEFAULT '[]',
  added_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_my_list_profile_content UNIQUE (profile_id, content_id)
);
CREATE INDEX IF NOT EXISTS idx_my_list_lookup ON public.my_list(profile_id, added_at DESC);

-- 3. FAVORITES TABLE
CREATE TABLE IF NOT EXISTS public.favorites (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  release_date TEXT,
  rating NUMERIC DEFAULT 0,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_favorites_profile_content UNIQUE (profile_id, content_id)
);
CREATE INDEX IF NOT EXISTS idx_favorites_lookup ON public.favorites(profile_id, added_at DESC);

-- 4. WATCH HISTORY TABLE
CREATE TABLE IF NOT EXISTS public.watch_history (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  season_number INTEGER,
  episode_number INTEGER,
  episode_title TEXT,
  progress_percentage NUMERIC DEFAULT 0,
  genres JSONB DEFAULT '[]',
  watched_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_history_profile_episode UNIQUE (profile_id, content_id, season_number, episode_number)
);
CREATE INDEX IF NOT EXISTS idx_watch_history_lookup ON public.watch_history(profile_id, watched_at DESC);

-- 4B. WATCH PROGRESS TABLE (Universal Continue Watching & CineSRC Sync)
CREATE TABLE IF NOT EXISTS public.watch_progress (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  tmdb_id INTEGER NOT NULL CHECK (tmdb_id > 0),
  content_type TEXT NOT NULL CHECK (content_type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  season_number INTEGER,
  episode_number INTEGER,
  episode_title TEXT,
  position_seconds NUMERIC NOT NULL DEFAULT 0 CHECK (position_seconds >= 0),
  duration_seconds NUMERIC NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  progress_percent NUMERIC NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  hidden_from_continue BOOLEAN NOT NULL DEFAULT FALSE,
  provider_id TEXT NOT NULL DEFAULT 'cinesrc',
  last_watched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS unq_watch_progress_movie ON public.watch_progress(profile_id, tmdb_id) WHERE content_type = 'movie';
CREATE UNIQUE INDEX IF NOT EXISTS unq_watch_progress_tv_episode ON public.watch_progress(profile_id, tmdb_id, season_number, episode_number) WHERE content_type = 'tv';
CREATE INDEX IF NOT EXISTS idx_watch_progress_lookup ON public.watch_progress(user_id, profile_id, last_watched_at DESC);

-- 5. WATCH QUEUE TABLE
CREATE TABLE IF NOT EXISTS public.watch_queue (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  release_date TEXT,
  rating NUMERIC DEFAULT 0,
  season_number INTEGER,
  episode_number INTEGER,
  episode_title TEXT,
  source TEXT DEFAULT 'manual',
  reason TEXT,
  order_index INTEGER DEFAULT 0,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_watch_queue_profile_item UNIQUE (profile_id, content_id, season_number, episode_number)
);
CREATE INDEX IF NOT EXISTS idx_watch_queue_order ON public.watch_queue(profile_id, order_index ASC);

-- 6. RATINGS TABLE (1 to 10 scale & Stars)
CREATE TABLE IF NOT EXISTS public.ratings (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  release_date TEXT,
  rating NUMERIC NOT NULL,
  genres JSONB DEFAULT '[]',
  source TEXT DEFAULT 'manual',
  rated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_ratings_profile_content UNIQUE (profile_id, content_id)
);
CREATE INDEX IF NOT EXISTS idx_ratings_lookup ON public.ratings(profile_id, rated_at DESC);

-- 7. NOT INTERESTED / SUPPRESSION TABLE
CREATE TABLE IF NOT EXISTS public.not_interested (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  reason TEXT,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_not_interested_profile_content UNIQUE (profile_id, content_id)
);

-- 8. PERSONALIZATION PROFILES & SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.personalization_profiles (
  profile_id TEXT PRIMARY KEY REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  settings JSONB DEFAULT '{"enabled": true, "useWatchHistory": true, "useRatings": true, "useFavorites": true, "useImportedImdb": true, "useSearches": true, "useLikesDislikes": true, "timeDecayWeight": 0.7}',
  current_taste JSONB DEFAULT '{}',
  long_term_taste JSONB DEFAULT '{}',
  preference_signals JSONB DEFAULT '[]',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. PERSONALIZATION EVENTS & AUDIT LOG TABLE
CREATE TABLE IF NOT EXISTS public.personalization_events (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  content_id INTEGER,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_p_events_lookup ON public.personalization_events(profile_id, created_at DESC);

-- 10. IMDB IMPORTS TABLE
CREATE TABLE IF NOT EXISTS public.imdb_imports (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  total_items INTEGER DEFAULT 0,
  imported_ratings INTEGER DEFAULT 0,
  imported_watchlist INTEGER DEFAULT 0,
  imported_at TIMESTAMPTZ DEFAULT NOW(),
  raw_summary JSONB DEFAULT '{}'
);

-- 11. WATCH PARTIES TABLE (Aligned with Live Supabase UUID Schema & 2026_watch_party_supabase_integration.sql)
CREATE TABLE IF NOT EXISTS public.watch_parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL,
  title TEXT NOT NULL,
  party_name TEXT,
  description TEXT DEFAULT '',
  host_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  host_participant_id TEXT,
  host_profile_id TEXT,
  host_name TEXT,
  host_avatar TEXT,
  host_is_guest BOOLEAN DEFAULT FALSE,
  media_id TEXT,
  media_type TEXT,
  is_private BOOLEAN DEFAULT TRUE,
  status TEXT DEFAULT 'OPEN',
  max_participants INTEGER DEFAULT 12,
  password_hash TEXT,
  selected_server TEXT DEFAULT 'vidzen',
  effective_max_age_band TEXT,
  content_snapshot JSONB DEFAULT '{}'::jsonb,
  settings JSONB DEFAULT '{}'::jsonb,
  playback_state JSONB DEFAULT '{}'::jsonb,
  queue JSONB DEFAULT '[]'::jsonb,
  activity_log JSONB DEFAULT '[]'::jsonb,
  scheduled_time TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_watch_parties_directory ON public.watch_parties(is_private, status, updated_at DESC);

-- 12. WATCH PARTY MEMBERS TABLE
CREATE TABLE IF NOT EXISTS public.watch_party_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id UUID NOT NULL REFERENCES public.watch_parties(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  participant_id TEXT,
  profile_id TEXT,
  guest_name TEXT,
  display_name TEXT,
  avatar TEXT,
  role TEXT DEFAULT 'participant',
  is_host BOOLEAN DEFAULT FALSE,
  is_co_host BOOLEAN DEFAULT FALSE,
  is_guest BOOLEAN DEFAULT FALSE,
  status TEXT DEFAULT 'connected',
  is_muted BOOLEAN DEFAULT TRUE,
  is_camera_on BOOLEAN DEFAULT FALSE,
  mic_allowed_by_host BOOLEAN DEFAULT TRUE,
  camera_allowed_by_host BOOLEAN DEFAULT TRUE,
  max_age_band TEXT,
  rating_region TEXT,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ DEFAULT NOW(),
  left_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_watch_party_members_party_status ON public.watch_party_members(party_id, status);

-- 13. WATCH PARTY MESSAGES TABLE
CREATE TABLE IF NOT EXISTS public.watch_party_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id UUID NOT NULL REFERENCES public.watch_parties(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  participant_id TEXT,
  profile_id TEXT,
  sender_name TEXT NOT NULL,
  sender_avatar TEXT,
  is_host BOOLEAN DEFAULT FALSE,
  is_co_host BOOLEAN DEFAULT FALSE,
  is_guest BOOLEAN DEFAULT FALSE,
  message TEXT NOT NULL CHECK (char_length(message) <= 500),
  message_type TEXT DEFAULT 'chat',
  is_spoiler BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_watch_party_messages_party_created ON public.watch_party_messages(party_id, created_at ASC);

-- 14. ADMIN AUDIT LOGS TABLE
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id TEXT PRIMARY KEY,
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details TEXT,
  severity TEXT DEFAULT 'low',
  timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- 15. FERO CONVERSATIONS & MESSAGES TABLES (Profile-Scoped Chat History)
CREATE TABLE IF NOT EXISTS public.fero_conversations (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New Conversation',
  is_pinned BOOLEAN DEFAULT FALSE,
  accent TEXT DEFAULT 'amber',
  last_message_preview TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fero_conv_lookup ON public.fero_conversations(user_id, profile_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.fero_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.fero_conversations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('user', 'fero')),
  text TEXT NOT NULL,
  thought TEXT,
  recommendations JSONB DEFAULT '[]',
  watch_plan JSONB DEFAULT '[]',
  discovery_mode TEXT,
  suggested_prompts JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fero_msg_lookup ON public.fero_messages(conversation_id, created_at ASC);

-- ============================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================

-- Enable RLS on all private tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.my_list ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.not_interested ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personalization_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personalization_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imdb_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_party_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_party_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fero_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fero_messages ENABLE ROW LEVEL SECURITY;

-- Profiles: Users can view, create, update, and delete their own profiles
CREATE POLICY "Users read own profiles" ON public.profiles
  FOR SELECT USING (auth.uid() = user_id OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com', 'ultragltichsupport@gmail.com'));
CREATE POLICY "Users insert own profiles" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com', 'ultragltichsupport@gmail.com'));
CREATE POLICY "Users update own profiles" ON public.profiles
  FOR UPDATE USING (auth.uid() = user_id OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com', 'ultragltichsupport@gmail.com'))
  WITH CHECK (auth.uid() = user_id OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com', 'ultragltichsupport@gmail.com'));
CREATE POLICY "Users delete own profiles" ON public.profiles
  FOR DELETE USING (auth.uid() = user_id OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com', 'ultragltichsupport@gmail.com'));

-- User data policies (Only owner or authorized administrator)
CREATE POLICY "Users manage their own my_list" ON public.my_list
  FOR ALL USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

CREATE POLICY "Users manage their own favorites" ON public.favorites
  FOR ALL USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

CREATE POLICY "Users manage their own watch_history" ON public.watch_history
  FOR ALL USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

CREATE POLICY "Users read own watch_progress" ON public.watch_progress
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own watch_progress" ON public.watch_progress
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own watch_progress" ON public.watch_progress
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own watch_progress" ON public.watch_progress
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users manage their own watch_queue" ON public.watch_queue
  FOR ALL USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

CREATE POLICY "Users manage their own ratings" ON public.ratings
  FOR ALL USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

CREATE POLICY "Users manage their own not_interested" ON public.not_interested
  FOR ALL USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

CREATE POLICY "Users manage their own personalization" ON public.personalization_profiles
  FOR ALL USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

CREATE POLICY "Users manage their own personalization_events" ON public.personalization_events
  FOR ALL USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

CREATE POLICY "Users manage their own imdb_imports" ON public.imdb_imports
  FOR ALL USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

CREATE POLICY "Users manage their own fero_conversations" ON public.fero_conversations
  FOR ALL USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'))
  WITH CHECK (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

CREATE POLICY "Users manage their own fero_messages" ON public.fero_messages
  FOR ALL USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'))
  WITH CHECK (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

-- Watch Party: Scoped via non-recursive SECURITY DEFINER helpers in
-- supabase/migrations/2026_watch_party_supabase_integration.sql (covers all 7 Watch Party tables).
-- Never use open USING (true) write/private-read policies on Watch Party tables.

-- ============================================================
-- PROFILE AVATAR STORAGE BUCKET & OWNER-SCOPED RLS POLICIES
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-avatars',
  'profile-avatars',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Public can read profile avatars"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'profile-avatars');

CREATE POLICY "Users upload own profile avatars"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'profile-avatars'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users update own profile avatars"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'profile-avatars'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users delete own profile avatars"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'profile-avatars'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================
-- 16. CINEZO 4K QUALITY, PROVIDER CONFIG & AUTO-FS SETTINGS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.movie_quality_classifications (
  id TEXT PRIMARY KEY,
  tmdb_id INTEGER NOT NULL,
  title TEXT,
  provider_id TEXT NOT NULL DEFAULT 'cinezo',
  status TEXT NOT NULL CHECK (
    status IN ('4k_available', '4k_verified', 'not_4k', 'unverified', 'temporarily_unavailable', 'stale_verification')
  ),
  max_resolution TEXT NOT NULL DEFAULT 'Unknown',
  verification_source TEXT NOT NULL DEFAULT 'user_reported',
  playback_success BOOLEAN NOT NULL DEFAULT TRUE,
  is_user_reported BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  servers JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_movie_quality_tmdb_provider UNIQUE (tmdb_id, provider_id)
);

CREATE TABLE IF NOT EXISTS public.provider_configs (
  provider_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  priority INTEGER NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('primary', 'alternative')),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sandbox_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  base_url TEXT NOT NULL,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_playback_settings (
  id TEXT PRIMARY KEY DEFAULT 'global',
  auto_fs_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  auto_fs_default_for_new_users BOOLEAN NOT NULL DEFAULT TRUE,
  primary_movie_provider TEXT NOT NULL DEFAULT 'cinezo',
  secondary_movie_provider TEXT NOT NULL DEFAULT 'cinesrc',
  default_tv_provider TEXT NOT NULL DEFAULT 'cinesrc',
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.movie_quality_classifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_playback_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read movie quality classifications" ON public.movie_quality_classifications FOR SELECT USING (true);
CREATE POLICY "Public can read provider configs" ON public.provider_configs FOR SELECT USING (true);
CREATE POLICY "Public can read platform playback settings" ON public.platform_playback_settings FOR SELECT USING (true);

-- ============================================================
-- 17. COMMUNITY-POWERED 4K DISCOVERY & MODERATION
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_community_4k_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT
    LOWER(COALESCE(auth.jwt()->>'email', '')) IN (
      'victoradesina418@gmail.com',
      'ultraglitchsupport@gmail.com'
    )
    OR COALESCE(auth.jwt()->'app_metadata'->>'role', '') = 'admin'
    OR COALESCE((auth.jwt()->'app_metadata'->>'admin')::boolean, FALSE) = TRUE;
$$;

CREATE TABLE IF NOT EXISTS public.community_movies (
  tmdb_id INTEGER PRIMARY KEY CHECK (tmdb_id > 0),
  title TEXT NOT NULL,
  release_year INTEGER,
  poster_path TEXT,
  backdrop_path TEXT,
  tmdb_rating NUMERIC(3,1) NOT NULL DEFAULT 0,
  genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.community_4k_reports (
  id TEXT PRIMARY KEY,
  tmdb_id INTEGER NOT NULL CHECK (tmdb_id > 0),
  title TEXT NOT NULL,
  release_year INTEGER,
  poster_path TEXT,
  tmdb_rating NUMERIC(3,1) NOT NULL DEFAULT 0,
  genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  user_id TEXT NOT NULL,
  user_email TEXT NOT NULL,
  user_display_name TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('cinezo', 'cinesrc')),
  server_name TEXT NOT NULL DEFAULT '',
  observed_resolution TEXT NOT NULL DEFAULT 'Unknown',
  status TEXT NOT NULL CHECK (
    status IN ('Not Tested', '4K Available', '4K Playback Verified', 'No 4K Available', 'Playback Error')
  ),
  playback_verified BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT '',
  moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (
    moderation_status IN ('approved', 'flagged', 'removed')
  ),
  admin_override BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_community_4k_user_movie_provider UNIQUE (user_id, tmdb_id, provider)
);

CREATE TABLE IF NOT EXISTS public.community_4k_report_flags (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES public.community_4k_reports(id) ON DELETE CASCADE,
  tmdb_id INTEGER NOT NULL CHECK (tmdb_id > 0),
  flagged_by_user_id TEXT NOT NULL,
  flagged_by_email TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolved_by TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_community_4k_flag_user_report UNIQUE (report_id, flagged_by_user_id)
);

CREATE TABLE IF NOT EXISTS public.community_4k_report_history (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  tmdb_id INTEGER NOT NULL CHECK (tmdb_id > 0),
  provider TEXT NOT NULL CHECK (provider IN ('cinezo', 'cinesrc')),
  actor_user_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL CHECK (
    action IN ('CREATED', 'UPDATED', 'DELETED', 'ADMIN_OVERRIDE', 'ADMIN_REMOVED', 'ADMIN_RESTORED')
  ),
  previous_status TEXT,
  new_status TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.community_4k_suspensions (
  user_id TEXT PRIMARY KEY,
  user_email TEXT NOT NULL,
  reason TEXT NOT NULL,
  suspended_by_email TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.community_4k_moderation_logs (
  id TEXT PRIMARY KEY,
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('report', 'flag', 'user')),
  target_id TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.community_movies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_4k_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_4k_report_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_4k_report_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_4k_suspensions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_4k_moderation_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read community movies" ON public.community_movies FOR SELECT USING (true);
CREATE POLICY "Public can read approved community 4k reports" ON public.community_4k_reports FOR SELECT USING (moderation_status <> 'removed' OR auth.uid()::text = user_id OR public.is_community_4k_admin());
CREATE POLICY "Public reads community 4k report history" ON public.community_4k_report_history FOR SELECT USING (true);

-- ============================================================
-- 18. BACKGROUND APPEARANCE, ONBOARDING & COMMUNITY COMMENTS
-- ============================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS background_appearance TEXT DEFAULT 'charcoal',
  ADD COLUMN IF NOT EXISTS custom_background_gradient JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS onboarding_preferences JSONB DEFAULT NULL;

ALTER TABLE public.watch_history
  ADD COLUMN IF NOT EXISTS duration_seconds NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS watched_seconds NUMERIC DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.content_comments (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_username TEXT,
  author_avatar TEXT,
  content_id INTEGER NOT NULL CHECK (content_id > 0),
  content_type TEXT NOT NULL CHECK (content_type IN ('movie', 'tv')),
  season_number INTEGER,
  episode_number INTEGER,
  parent_id TEXT REFERENCES public.content_comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 2000),
  likes_count INTEGER NOT NULL DEFAULT 0,
  dislikes_count INTEGER NOT NULL DEFAULT 0,
  is_edited BOOLEAN NOT NULL DEFAULT FALSE,
  moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('approved', 'flagged', 'removed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.content_comment_likes (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL REFERENCES public.content_comments(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  vote_type SMALLINT NOT NULL DEFAULT 1 CHECK (vote_type IN (-1, 1)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_content_comment_like_user UNIQUE (comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.content_comment_reports (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL REFERENCES public.content_comments(id) ON DELETE CASCADE,
  reporter_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) BETWEEN 2 AND 120),
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_content_comment_report_user UNIQUE (comment_id, reporter_user_id)
);

ALTER TABLE public.content_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_comment_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_comment_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public reads non-removed comments" ON public.content_comments FOR SELECT USING (moderation_status <> 'removed' OR auth.uid() = user_id);
CREATE POLICY "Users insert own comments" ON public.content_comments FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own comments" ON public.content_comments FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own comments" ON public.content_comments FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY "Public reads comment votes" ON public.content_comment_likes FOR SELECT USING (true);
CREATE POLICY "Users manage own comment votes" ON public.content_comment_likes FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users insert own comment reports" ON public.content_comment_reports FOR INSERT WITH CHECK (auth.uid() = reporter_user_id);
CREATE POLICY "Users read own comment reports" ON public.content_comment_reports FOR SELECT USING (auth.uid() = reporter_user_id);
`;

// In-Memory / LocalStorage Persistence Layer for offline resilience
class LocalStorageFallbackStore {
  private getStorageKey(table: string, profileId: string): string {
    return `ultra_supabase_${table}_${profileId}`;
  }

  getItems<T>(table: string, profileId: string): T[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(this.getStorageKey(table, profileId));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  setItems<T>(table: string, profileId: string, items: T[]): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(this.getStorageKey(table, profileId), JSON.stringify(items));
    } catch {
      // Storage quota or browser privacy mode
    }
  }
}

export const localFallbackStore = new LocalStorageFallbackStore();
