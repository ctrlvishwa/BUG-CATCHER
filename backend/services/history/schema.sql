-- =============================================================================
-- AI BUG CATCHER V2 — SUPABASE POSTGRESQL SCHEMA DEFINITION
-- =============================================================================

-- 1. Users Table
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  phone TEXT,
  name TEXT,
  avatar_url TEXT,
  auth_provider TEXT DEFAULT 'firebase',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Projects Table
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  primary_language TEXT,
  repository_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Analysis Sessions Table
CREATE TABLE IF NOT EXISTS public.analysis_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT,
  user_email TEXT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  project_name TEXT DEFAULT 'Single File Analysis',
  language TEXT NOT NULL,
  snippet TEXT,
  score INTEGER NOT NULL DEFAULT 100,
  summary TEXT,
  metrics JSONB DEFAULT '{}'::jsonb,
  diagnostics JSONB DEFAULT '[]'::jsonb,
  fixed_code TEXT,
  report JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Diagnostics Table (Normalized view for enterprise reporting)
CREATE TABLE IF NOT EXISTS public.diagnostics (
  id TEXT PRIMARY KEY,
  session_id UUID REFERENCES public.analysis_sessions(id) ON DELETE CASCADE,
  file_path TEXT DEFAULT 'source',
  start_line INTEGER NOT NULL,
  start_column INTEGER DEFAULT 1,
  end_line INTEGER NOT NULL,
  end_column INTEGER DEFAULT 1,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  root_cause TEXT,
  confidence NUMERIC(3, 2) DEFAULT 0.85,
  source TEXT DEFAULT 'ai_auditor',
  verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Suggested Fixes Table
CREATE TABLE IF NOT EXISTS public.suggested_fixes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  diagnostic_id TEXT REFERENCES public.diagnostics(id) ON DELETE CASCADE,
  original_snippet TEXT,
  fixed_snippet TEXT NOT NULL,
  explanation TEXT,
  side_effects TEXT,
  verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for high-performance query execution
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON public.analysis_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_created_at ON public.analysis_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_diagnostics_session_id ON public.diagnostics(session_id);
CREATE INDEX IF NOT EXISTS idx_diagnostics_severity ON public.diagnostics(severity);
