-- ULTRA+ Watch Party 2.0, Custom Emoji Ecosystem, Community Soundboards & Versioned Onboarding
-- Safe, additive, idempotent Supabase migration (no destructive drops, strict RLS & storage ownership).
-- NOTE: Creating this file does NOT apply it automatically to your live Supabase project.

-- 1. CUSTOM EMOJI ECOSYSTEM
CREATE TABLE IF NOT EXISTS public.emoji_packs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id TEXT,
  owner_name TEXT,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 60),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 300),
  thumbnail_url TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'removed')),
  installs_count INTEGER NOT NULL DEFAULT 0 CHECK (installs_count >= 0),
  favorites_count INTEGER NOT NULL DEFAULT 0 CHECK (favorites_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_emoji_packs_owner ON public.emoji_packs (owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_emoji_packs_public_discovery
  ON public.emoji_packs (visibility, status, installs_count DESC, created_at DESC)
  WHERE visibility = 'public' AND status = 'published';

CREATE TABLE IF NOT EXISTS public.custom_emojis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pack_id UUID NOT NULL REFERENCES public.emoji_packs(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  shortcode TEXT NOT NULL CHECK (shortcode ~ '^[a-z0-9_]{2,32}$'),
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 48),
  storage_path TEXT NOT NULL,
  asset_url TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/png', 'image/webp', 'image/gif')),
  width INTEGER NOT NULL DEFAULT 128 CHECK (width BETWEEN 16 AND 256),
  height INTEGER NOT NULL DEFAULT 128 CHECK (height BETWEEN 16 AND 256),
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes BETWEEN 1 AND 524288),
  is_animated BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (pack_id, shortcode)
);

CREATE INDEX IF NOT EXISTS idx_custom_emojis_pack ON public.custom_emojis (pack_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS public.emoji_pack_installs (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pack_id UUID NOT NULL REFERENCES public.emoji_packs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, pack_id)
);

CREATE TABLE IF NOT EXISTS public.emoji_pack_favorites (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pack_id UUID NOT NULL REFERENCES public.emoji_packs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, pack_id)
);

CREATE TABLE IF NOT EXISTS public.emoji_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pack_id UUID REFERENCES public.emoji_packs(id) ON DELETE CASCADE,
  emoji_id UUID REFERENCES public.custom_emojis(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 160),
  details TEXT CHECK (details IS NULL OR char_length(details) <= 500),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. COMMUNITY SOUNDBOARDS
CREATE TABLE IF NOT EXISTS public.soundboards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id TEXT,
  owner_name TEXT,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 60),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 300),
  artwork_url TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'removed')),
  favorites_count INTEGER NOT NULL DEFAULT 0 CHECK (favorites_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_soundboards_owner ON public.soundboards (owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_soundboards_public_discovery
  ON public.soundboards (visibility, status, favorites_count DESC, created_at DESC)
  WHERE visibility = 'public' AND status = 'published';

CREATE TABLE IF NOT EXISTS public.soundboard_sounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  soundboard_id UUID NOT NULL REFERENCES public.soundboards(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 48),
  category TEXT NOT NULL DEFAULT 'Reactions' CHECK (char_length(trim(category)) BETWEEN 1 AND 32),
  storage_path TEXT NOT NULL,
  audio_url TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm', 'audio/mp4')),
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms BETWEEN 0 AND 15000),
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes BETWEEN 1 AND 2097152),
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_soundboard_sounds_board ON public.soundboard_sounds (soundboard_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS public.soundboard_favorites (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  soundboard_id UUID NOT NULL REFERENCES public.soundboards(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, soundboard_id)
);

CREATE TABLE IF NOT EXISTS public.soundboard_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  soundboard_id UUID REFERENCES public.soundboards(id) ON DELETE CASCADE,
  sound_id UUID REFERENCES public.soundboard_sounds(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 160),
  details TEXT CHECK (details IS NULL OR char_length(details) <= 500),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. SERVER-MAINTAINED COUNTERS (prevent clients from spoofing installs/favorites counts)
CREATE OR REPLACE FUNCTION public.sync_emoji_pack_installs_count()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.emoji_packs SET installs_count = installs_count + 1 WHERE id = NEW.pack_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.emoji_packs SET installs_count = GREATEST(0, installs_count - 1) WHERE id = OLD.pack_id;
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_emoji_pack_installs_count ON public.emoji_pack_installs;
CREATE TRIGGER trg_emoji_pack_installs_count
  AFTER INSERT OR DELETE ON public.emoji_pack_installs
  FOR EACH ROW EXECUTE FUNCTION public.sync_emoji_pack_installs_count();

CREATE OR REPLACE FUNCTION public.sync_emoji_pack_favorites_count()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.emoji_packs SET favorites_count = favorites_count + 1 WHERE id = NEW.pack_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.emoji_packs SET favorites_count = GREATEST(0, favorites_count - 1) WHERE id = OLD.pack_id;
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_emoji_pack_favorites_count ON public.emoji_pack_favorites;
CREATE TRIGGER trg_emoji_pack_favorites_count
  AFTER INSERT OR DELETE ON public.emoji_pack_favorites
  FOR EACH ROW EXECUTE FUNCTION public.sync_emoji_pack_favorites_count();

CREATE OR REPLACE FUNCTION public.sync_soundboard_favorites_count()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.soundboards SET favorites_count = favorites_count + 1 WHERE id = NEW.soundboard_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.soundboards SET favorites_count = GREATEST(0, favorites_count - 1) WHERE id = OLD.soundboard_id;
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_soundboard_favorites_count ON public.soundboard_favorites;
CREATE TRIGGER trg_soundboard_favorites_count
  AFTER INSERT OR DELETE ON public.soundboard_favorites
  FOR EACH ROW EXECUTE FUNCTION public.sync_soundboard_favorites_count();

-- 4. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.emoji_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_emojis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emoji_pack_installs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emoji_pack_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emoji_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soundboards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soundboard_sounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soundboard_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soundboard_reports ENABLE ROW LEVEL SECURITY;

-- Emoji Packs policies
DROP POLICY IF EXISTS emoji_packs_select ON public.emoji_packs;
CREATE POLICY emoji_packs_select ON public.emoji_packs FOR SELECT
  USING (auth.uid() = owner_id OR (visibility = 'public' AND status = 'published'));

DROP POLICY IF EXISTS emoji_packs_insert ON public.emoji_packs;
CREATE POLICY emoji_packs_insert ON public.emoji_packs FOR INSERT
  WITH CHECK (auth.uid() = owner_id AND installs_count = 0 AND favorites_count = 0);

DROP POLICY IF EXISTS emoji_packs_update ON public.emoji_packs;
CREATE POLICY emoji_packs_update ON public.emoji_packs FOR UPDATE
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS emoji_packs_delete ON public.emoji_packs;
CREATE POLICY emoji_packs_delete ON public.emoji_packs FOR DELETE
  USING (auth.uid() = owner_id);

-- Custom Emojis policies
DROP POLICY IF EXISTS custom_emojis_select ON public.custom_emojis;
CREATE POLICY custom_emojis_select ON public.custom_emojis FOR SELECT
  USING (
    auth.uid() = owner_id OR EXISTS (
      SELECT 1 FROM public.emoji_packs p
      WHERE p.id = pack_id AND p.visibility = 'public' AND p.status = 'published'
    )
  );

DROP POLICY IF EXISTS custom_emojis_insert ON public.custom_emojis;
CREATE POLICY custom_emojis_insert ON public.custom_emojis FOR INSERT
  WITH CHECK (
    auth.uid() = owner_id AND EXISTS (
      SELECT 1 FROM public.emoji_packs p WHERE p.id = pack_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS custom_emojis_update ON public.custom_emojis;
CREATE POLICY custom_emojis_update ON public.custom_emojis FOR UPDATE
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS custom_emojis_delete ON public.custom_emojis;
CREATE POLICY custom_emojis_delete ON public.custom_emojis FOR DELETE
  USING (auth.uid() = owner_id);

-- Installs & Favorites policies
DROP POLICY IF EXISTS emoji_installs_all ON public.emoji_pack_installs;
CREATE POLICY emoji_installs_all ON public.emoji_pack_installs FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS emoji_favorites_all ON public.emoji_pack_favorites;
CREATE POLICY emoji_favorites_all ON public.emoji_pack_favorites FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS emoji_reports_insert ON public.emoji_reports;
CREATE POLICY emoji_reports_insert ON public.emoji_reports FOR INSERT
  WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS emoji_reports_select_own ON public.emoji_reports;
CREATE POLICY emoji_reports_select_own ON public.emoji_reports FOR SELECT
  USING (auth.uid() = reporter_id);

-- Soundboards policies
DROP POLICY IF EXISTS soundboards_select ON public.soundboards;
CREATE POLICY soundboards_select ON public.soundboards FOR SELECT
  USING (auth.uid() = owner_id OR (visibility = 'public' AND status = 'published'));

DROP POLICY IF EXISTS soundboards_insert ON public.soundboards;
CREATE POLICY soundboards_insert ON public.soundboards FOR INSERT
  WITH CHECK (auth.uid() = owner_id AND favorites_count = 0);

DROP POLICY IF EXISTS soundboards_update ON public.soundboards;
CREATE POLICY soundboards_update ON public.soundboards FOR UPDATE
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS soundboards_delete ON public.soundboards;
CREATE POLICY soundboards_delete ON public.soundboards FOR DELETE
  USING (auth.uid() = owner_id);

-- Soundboard Sounds policies
DROP POLICY IF EXISTS soundboard_sounds_select ON public.soundboard_sounds;
CREATE POLICY soundboard_sounds_select ON public.soundboard_sounds FOR SELECT
  USING (
    auth.uid() = owner_id OR EXISTS (
      SELECT 1 FROM public.soundboards s
      WHERE s.id = soundboard_id AND s.visibility = 'public' AND s.status = 'published'
    )
  );

DROP POLICY IF EXISTS soundboard_sounds_insert ON public.soundboard_sounds;
CREATE POLICY soundboard_sounds_insert ON public.soundboard_sounds FOR INSERT
  WITH CHECK (
    auth.uid() = owner_id AND EXISTS (
      SELECT 1 FROM public.soundboards s WHERE s.id = soundboard_id AND s.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS soundboard_sounds_update ON public.soundboard_sounds;
CREATE POLICY soundboard_sounds_update ON public.soundboard_sounds FOR UPDATE
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS soundboard_sounds_delete ON public.soundboard_sounds;
CREATE POLICY soundboard_sounds_delete ON public.soundboard_sounds FOR DELETE
  USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS soundboard_favorites_all ON public.soundboard_favorites;
CREATE POLICY soundboard_favorites_all ON public.soundboard_favorites FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS soundboard_reports_insert ON public.soundboard_reports;
CREATE POLICY soundboard_reports_insert ON public.soundboard_reports FOR INSERT
  WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS soundboard_reports_select_own ON public.soundboard_reports;
CREATE POLICY soundboard_reports_select_own ON public.soundboard_reports FOR SELECT
  USING (auth.uid() = reporter_id);

-- 5. SUPABASE STORAGE BUCKETS & POLICIES
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('custom-emojis', 'custom-emojis', TRUE, 524288, ARRAY['image/png', 'image/webp', 'image/gif']),
  ('soundboards', 'soundboards', TRUE, 2097152, ARRAY['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm', 'audio/mp4'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS custom_emojis_storage_read ON storage.objects;
CREATE POLICY custom_emojis_storage_read ON storage.objects FOR SELECT
  USING (bucket_id = 'custom-emojis');

DROP POLICY IF EXISTS custom_emojis_storage_write ON storage.objects;
CREATE POLICY custom_emojis_storage_write ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'custom-emojis'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS custom_emojis_storage_delete ON storage.objects;
CREATE POLICY custom_emojis_storage_delete ON storage.objects FOR DELETE
  USING (
    bucket_id = 'custom-emojis'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS soundboards_storage_read ON storage.objects;
CREATE POLICY soundboards_storage_read ON storage.objects FOR SELECT
  USING (bucket_id = 'soundboards');

DROP POLICY IF EXISTS soundboards_storage_write ON storage.objects;
CREATE POLICY soundboards_storage_write ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'soundboards'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS soundboards_storage_delete ON storage.objects;
CREATE POLICY soundboards_storage_delete ON storage.objects FOR DELETE
  USING (
    bucket_id = 'soundboards'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 6. VERSIONED ONBOARDING METADATA ON EXISTING personalization_profiles (additive only)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'personalization_profiles'
  ) THEN
    ALTER TABLE public.personalization_profiles
      ADD COLUMN IF NOT EXISTS onboarding_version INTEGER NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS onboarding_progress_step INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS onboarding_updated_at TIMESTAMPTZ;
  END IF;
END $$;
