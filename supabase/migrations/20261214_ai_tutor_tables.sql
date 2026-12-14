-- Migration: Create ai_tutor_flags and ai_tutor_usage tables
-- Supports faculty audit queue for flagged AI Tutor responses and per-user daily rate limiting.

CREATE TABLE IF NOT EXISTS public.ai_tutor_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  question_id UUID REFERENCES public.questions(id) ON DELETE CASCADE NOT NULL,
  action_type TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'tier1' CHECK (tier IN ('tier1', 'tier2')),
  user_prompt TEXT,
  ai_response TEXT NOT NULL,
  citations JSONB NOT NULL DEFAULT '[]'::jsonb,
  resident_note TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved', 'dismissed')),
  admin_notes TEXT,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_tutor_flags_status_created
  ON public.ai_tutor_flags(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_tutor_flags_question_id
  ON public.ai_tutor_flags(question_id);

ALTER TABLE public.ai_tutor_flags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Residents can insert their own AI tutor flags" ON public.ai_tutor_flags;
CREATE POLICY "Residents can insert their own AI tutor flags"
  ON public.ai_tutor_flags
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Residents can view their own AI tutor flags" ON public.ai_tutor_flags;
CREATE POLICY "Residents can view their own AI tutor flags"
  ON public.ai_tutor_flags
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.ai_tutor_usage (
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  usage_date DATE NOT NULL,
  request_count INT NOT NULL DEFAULT 1,
  tier2_count INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  PRIMARY KEY (user_id, usage_date)
);

ALTER TABLE public.ai_tutor_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own AI tutor usage" ON public.ai_tutor_usage;
CREATE POLICY "Users can view their own AI tutor usage"
  ON public.ai_tutor_usage
  FOR SELECT
  USING (auth.uid() = user_id);
