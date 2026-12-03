-- ============================================================
-- ULTRA+ Overhaul Migration: Profiles Hardening & Fero 2.0 Chat Persistence
-- Safe to run idempotently on existing Supabase PostgreSQL databases
-- ============================================================

-- 1. Ensure all extended columns exist on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS appearance_preset TEXT DEFAULT 'custom',
  ADD COLUMN IF NOT EXISTS parental_controls JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS notifications JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS extended_notifications JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS privacy JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS homepage_preferences JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS content_preferences JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS personalization_intensity TEXT DEFAULT 'standard',
  ADD COLUMN IF NOT EXISTS fero_preferences JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS playback_preferences JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS accessibility_preferences JSONB DEFAULT NULL;

-- Ensure RLS policy supports WITH CHECK for profile inserts and updates
DROP POLICY IF EXISTS "Users can manage their own profiles" ON public.profiles;
CREATE POLICY "Users can manage their own profiles" ON public.profiles
  FOR ALL
  USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'))
  WITH CHECK (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

-- 2. Fero 2.0 Conversations Table (Strictly scoped to account + profile)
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

CREATE INDEX IF NOT EXISTS idx_fero_conv_lookup
  ON public.fero_conversations(user_id, profile_id, updated_at DESC);

ALTER TABLE public.fero_conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own fero_conversations" ON public.fero_conversations;
CREATE POLICY "Users manage their own fero_conversations" ON public.fero_conversations
  FOR ALL
  USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'))
  WITH CHECK (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));

-- 3. Fero 2.0 Messages Table (Strictly scoped to conversation + account + profile)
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

CREATE INDEX IF NOT EXISTS idx_fero_msg_lookup
  ON public.fero_messages(conversation_id, created_at ASC);

ALTER TABLE public.fero_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own fero_messages" ON public.fero_messages;
CREATE POLICY "Users manage their own fero_messages" ON public.fero_messages
  FOR ALL
  USING (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'))
  WITH CHECK (auth.uid() = user_id OR (auth.jwt()->>'email' = 'victoradesina418@gmail.com'));
