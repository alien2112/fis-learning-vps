-- =====================================================
-- FIS LEARNING PLATFORM - COMPLETE DATABASE SCHEMA
-- Date: 2026-01-18
-- Run this entire file in Supabase SQL Editor
-- =====================================================

-- =====================================================
-- STEP 1: CREATE USERS TABLE (Must be first!)
-- =====================================================

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  full_name VARCHAR(255),
  phone_number VARCHAR(20) UNIQUE,
  role VARCHAR(50) DEFAULT 'student' CHECK (role IN ('student', 'parent', 'admin')),
  grade_level VARCHAR(50),
  school_name VARCHAR(255),
  avatar_url TEXT,
  bio TEXT,
  date_of_birth DATE,
  country VARCHAR(100),
  city VARCHAR(100),
  preferred_language VARCHAR(10) DEFAULT 'en',
  is_active BOOLEAN DEFAULT true,
  email_verified BOOLEAN DEFAULT false,
  onboarding_completed BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Users table indexes
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_users_phone ON public.users(phone_number);

-- Users RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_select_own" ON public.users;
CREATE POLICY "users_select_own" ON public.users FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "users_update_own" ON public.users;
CREATE POLICY "users_update_own" ON public.users FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "users_insert_own" ON public.users;
CREATE POLICY "users_insert_own" ON public.users FOR INSERT WITH CHECK (auth.uid() = id);

-- Auto-create user profile on auth signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, email_verified)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email_confirmed_at IS NOT NULL
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    email_verified = EXCLUDED.email_verified;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =====================================================
-- STEP 2: CREATE ENUM TYPES
-- =====================================================

DO $$ BEGIN CREATE TYPE course_category AS ENUM ('high_school', 'university'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE task_type AS ENUM ('reading', 'homework', 'revision', 'quiz', 'exam'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE task_status AS ENUM ('pending', 'completed', 'missed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE question_type AS ENUM ('mcq', 'true_false', 'short_answer'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE quiz_status AS ENUM ('draft', 'published', 'archived'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE attempt_status AS ENUM ('in_progress', 'submitted', 'graded'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE point_transaction_type AS ENUM ('quiz_completed', 'daily_login', 'streak_bonus', 'task_completed', 'course_completed', 'achievement_unlocked', 'referral_bonus', 'manual_adjustment'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE ai_request_status AS ENUM ('pending', 'success', 'failed', 'timeout', 'rate_limited'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE ai_provider AS ENUM ('openai', 'anthropic', 'mock', 'other'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE ai_request_type AS ENUM ('quiz_generation', 'question_generation', 'study_plan_generation', 'content_summary', 'chat_completion', 'other'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE link_request_status AS ENUM ('pending', 'approved', 'rejected', 'expired'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE audit_action_type AS ENUM ('request_created', 'request_approved', 'request_rejected', 'request_expired', 'link_created', 'link_revoked', 'otp_generated', 'otp_verified', 'otp_failed', 'active_child_changed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE notification_type AS ENUM ('parent_link_request', 'parent_link_approved', 'parent_link_rejected', 'quiz_completed', 'quiz_graded', 'achievement_unlocked', 'streak_milestone', 'study_reminder', 'daily_goal_reached', 'level_up', 'new_material', 'system_announcement', 'ai_summary_ready'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE notification_priority AS ENUM ('low', 'normal', 'high', 'urgent'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE notification_channel AS ENUM ('in_app', 'email', 'push', 'sms'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- =====================================================
-- STEP 3: CREATE MATERIALS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  file_path VARCHAR(500) NOT NULL,
  file_url TEXT NOT NULL,
  file_type VARCHAR(100) NOT NULL,
  file_size INTEGER NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_materials_user_id ON materials(user_id);
CREATE INDEX IF NOT EXISTS idx_materials_created_at ON materials(created_at DESC);

ALTER TABLE materials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "materials_select" ON materials;
CREATE POLICY "materials_select" ON materials FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "materials_insert" ON materials;
CREATE POLICY "materials_insert" ON materials FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "materials_update" ON materials;
CREATE POLICY "materials_update" ON materials FOR UPDATE USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "materials_delete" ON materials;
CREATE POLICY "materials_delete" ON materials FOR DELETE USING (auth.uid() = user_id);

-- =====================================================
-- STEP 4: CREATE COURSES TABLES
-- =====================================================

CREATE TABLE IF NOT EXISTS courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  category course_category NOT NULL DEFAULT 'high_school',
  color VARCHAR(7),
  icon VARCHAR(50),
  is_archived BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_courses_user_id ON courses(user_id);

CREATE TABLE IF NOT EXISTS course_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(course_id, material_id)
);

ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_materials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "courses_select" ON courses;
CREATE POLICY "courses_select" ON courses FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "courses_insert" ON courses;
CREATE POLICY "courses_insert" ON courses FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "courses_update" ON courses;
CREATE POLICY "courses_update" ON courses FOR UPDATE USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "courses_delete" ON courses;
CREATE POLICY "courses_delete" ON courses FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "course_materials_select" ON course_materials;
CREATE POLICY "course_materials_select" ON course_materials FOR SELECT USING (EXISTS (SELECT 1 FROM courses WHERE courses.id = course_materials.course_id AND courses.user_id = auth.uid()));
DROP POLICY IF EXISTS "course_materials_insert" ON course_materials;
CREATE POLICY "course_materials_insert" ON course_materials FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM courses WHERE courses.id = course_materials.course_id AND courses.user_id = auth.uid()));
DROP POLICY IF EXISTS "course_materials_delete" ON course_materials;
CREATE POLICY "course_materials_delete" ON course_materials FOR DELETE USING (EXISTS (SELECT 1 FROM courses WHERE courses.id = course_materials.course_id AND courses.user_id = auth.uid()));

-- =====================================================
-- STEP 5: CREATE STUDY PLANS & TASKS TABLES
-- =====================================================

CREATE TABLE IF NOT EXISTS study_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_date_range CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS study_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES study_plans(id) ON DELETE SET NULL,
  course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
  title VARCHAR(255) NOT NULL,
  subject VARCHAR(100),
  description TEXT,
  task_type task_type NOT NULL DEFAULT 'reading',
  status task_status NOT NULL DEFAULT 'pending',
  task_date DATE NOT NULL,
  start_time TIME,
  end_time TIME,
  duration INTEGER,
  priority INTEGER DEFAULT 0,
  reminder_minutes INTEGER,
  notes TEXT,
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_study_plans_user_id ON study_plans(user_id);
CREATE INDEX IF NOT EXISTS idx_study_tasks_user_id ON study_tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_study_tasks_date ON study_tasks(task_date);
CREATE INDEX IF NOT EXISTS idx_study_tasks_status ON study_tasks(status);

ALTER TABLE study_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "study_plans_all" ON study_plans;
CREATE POLICY "study_plans_all" ON study_plans FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "study_tasks_all" ON study_tasks;
CREATE POLICY "study_tasks_all" ON study_tasks FOR ALL USING (auth.uid() = user_id);

-- =====================================================
-- STEP 6: CREATE QUIZ SYSTEM TABLES
-- =====================================================

CREATE TABLE IF NOT EXISTS quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  subject VARCHAR(100),
  difficulty VARCHAR(50),
  duration_minutes INTEGER,
  passing_score DECIMAL(5,2) DEFAULT 70.00,
  max_attempts INTEGER,
  status quiz_status DEFAULT 'draft',
  is_public BOOLEAN DEFAULT false,
  total_questions INTEGER DEFAULT 0,
  total_points INTEGER DEFAULT 0,
  ai_generated BOOLEAN DEFAULT false,
  ai_prompt TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  published_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  question_type question_type NOT NULL,
  question_text TEXT NOT NULL,
  explanation TEXT,
  points INTEGER DEFAULT 1,
  order_number INTEGER NOT NULL,
  is_required BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS question_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_text TEXT NOT NULL,
  is_correct BOOLEAN DEFAULT false,
  order_number INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL,
  status attempt_status DEFAULT 'in_progress',
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  submitted_at TIMESTAMP WITH TIME ZONE,
  graded_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  score DECIMAL(5,2),
  percentage DECIMAL(5,2),
  points_earned INTEGER DEFAULT 0,
  total_points INTEGER,
  passed BOOLEAN,
  time_spent_seconds INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quiz_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_id UUID REFERENCES question_options(id) ON DELETE SET NULL,
  answer_text TEXT,
  is_correct BOOLEAN,
  points_earned INTEGER DEFAULT 0,
  answered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quizzes_user_id ON quizzes(user_id);
CREATE INDEX IF NOT EXISTS idx_questions_quiz_id ON questions(quiz_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_id ON quiz_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz_id ON quiz_attempts(quiz_id);
CREATE INDEX IF NOT EXISTS idx_quiz_answers_attempt_id ON quiz_answers(attempt_id);

ALTER TABLE quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_answers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "quizzes_select" ON quizzes;
CREATE POLICY "quizzes_select" ON quizzes FOR SELECT USING (auth.uid() = user_id OR is_public = true);
DROP POLICY IF EXISTS "quizzes_all" ON quizzes;
CREATE POLICY "quizzes_all" ON quizzes FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "questions_select" ON questions;
CREATE POLICY "questions_select" ON questions FOR SELECT USING (EXISTS (SELECT 1 FROM quizzes WHERE quizzes.id = questions.quiz_id AND (quizzes.user_id = auth.uid() OR quizzes.is_public = true)));
DROP POLICY IF EXISTS "questions_all" ON questions;
CREATE POLICY "questions_all" ON questions FOR ALL USING (EXISTS (SELECT 1 FROM quizzes WHERE quizzes.id = questions.quiz_id AND quizzes.user_id = auth.uid()));

DROP POLICY IF EXISTS "question_options_select" ON question_options;
CREATE POLICY "question_options_select" ON question_options FOR SELECT USING (EXISTS (SELECT 1 FROM questions JOIN quizzes ON quizzes.id = questions.quiz_id WHERE questions.id = question_options.question_id AND (quizzes.user_id = auth.uid() OR quizzes.is_public = true)));

DROP POLICY IF EXISTS "quiz_attempts_all" ON quiz_attempts;
CREATE POLICY "quiz_attempts_all" ON quiz_attempts FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "quiz_answers_all" ON quiz_answers;
CREATE POLICY "quiz_answers_all" ON quiz_answers FOR ALL USING (EXISTS (SELECT 1 FROM quiz_attempts WHERE quiz_attempts.id = quiz_answers.attempt_id AND quiz_attempts.user_id = auth.uid()));

-- =====================================================
-- STEP 7: CREATE GAMIFICATION TABLES
-- =====================================================

CREATE TABLE IF NOT EXISTS user_points_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  transaction_type point_transaction_type NOT NULL,
  points INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reference_type VARCHAR(50),
  reference_id UUID,
  description TEXT,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_streaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  current_streak INTEGER DEFAULT 0,
  longest_streak INTEGER DEFAULT 0,
  last_activity_date DATE,
  streak_started_at DATE,
  streak_freeze_count INTEGER DEFAULT 0,
  total_points_earned INTEGER DEFAULT 0,
  level INTEGER DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  description TEXT NOT NULL,
  icon_url TEXT,
  category VARCHAR(50),
  points_reward INTEGER DEFAULT 0,
  requirement_type VARCHAR(50) NOT NULL,
  requirement_value INTEGER NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  notified BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, achievement_id)
);

CREATE INDEX IF NOT EXISTS idx_user_points_user_id ON user_points_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_streaks_user_id ON user_streaks(user_id);
CREATE INDEX IF NOT EXISTS idx_user_achievements_user_id ON user_achievements(user_id);

ALTER TABLE user_points_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_achievements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_points_select" ON user_points_transactions;
CREATE POLICY "user_points_select" ON user_points_transactions FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_points_insert" ON user_points_transactions;
CREATE POLICY "user_points_insert" ON user_points_transactions FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "user_streaks_select" ON user_streaks;
CREATE POLICY "user_streaks_select" ON user_streaks FOR SELECT USING (true);
DROP POLICY IF EXISTS "user_streaks_all" ON user_streaks;
CREATE POLICY "user_streaks_all" ON user_streaks FOR ALL USING (true);

DROP POLICY IF EXISTS "achievements_select" ON achievements;
CREATE POLICY "achievements_select" ON achievements FOR SELECT USING (is_active = true);

DROP POLICY IF EXISTS "user_achievements_select" ON user_achievements;
CREATE POLICY "user_achievements_select" ON user_achievements FOR SELECT USING (true);
DROP POLICY IF EXISTS "user_achievements_insert" ON user_achievements;
CREATE POLICY "user_achievements_insert" ON user_achievements FOR INSERT WITH CHECK (true);

-- =====================================================
-- STEP 8: CREATE AI SYSTEM TABLES
-- =====================================================

CREATE TABLE IF NOT EXISTS ai_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  provider ai_provider NOT NULL DEFAULT 'mock',
  request_type ai_request_type NOT NULL,
  status ai_request_status DEFAULT 'pending',
  model_name VARCHAR(100),
  prompt TEXT,
  request_params JSONB,
  response_text TEXT,
  response_data JSONB,
  tokens_used INTEGER,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  cost_usd DECIMAL(10,6),
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE,
  duration_ms INTEGER,
  error_message TEXT,
  error_code VARCHAR(50),
  retry_count INTEGER DEFAULT 0,
  reference_type VARCHAR(50),
  reference_id UUID,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  requests_today INTEGER DEFAULT 0,
  requests_this_hour INTEGER DEFAULT 0,
  tokens_today INTEGER DEFAULT 0,
  tokens_this_hour INTEGER DEFAULT 0,
  last_request_at TIMESTAMP WITH TIME ZONE,
  daily_reset_at TIMESTAMP WITH TIME ZONE DEFAULT (CURRENT_DATE + INTERVAL '1 day'),
  hourly_reset_at TIMESTAMP WITH TIME ZONE DEFAULT (DATE_TRUNC('hour', NOW()) + INTERVAL '1 hour'),
  is_blocked BOOLEAN DEFAULT false,
  blocked_until TIMESTAMP WITH TIME ZONE,
  blocked_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_quotas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tier_name VARCHAR(50) NOT NULL UNIQUE,
  requests_per_day INTEGER NOT NULL,
  requests_per_hour INTEGER NOT NULL,
  tokens_per_day INTEGER NOT NULL,
  tokens_per_hour INTEGER NOT NULL,
  max_concurrent_requests INTEGER DEFAULT 1,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title VARCHAR(255),
  subject VARCHAR(100),
  material_id UUID REFERENCES materials(id) ON DELETE SET NULL,
  model_used VARCHAR(100),
  message_count INTEGER DEFAULT 0,
  last_message_at TIMESTAMP WITH TIME ZONE,
  is_archived BOOLEAN DEFAULT false,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_conversation_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  tokens_used INTEGER,
  model_used VARCHAR(100),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  summary TEXT NOT NULL,
  keywords TEXT[] DEFAULT '{}',
  length VARCHAR(20) DEFAULT 'medium',
  style VARCHAR(20) DEFAULT 'paragraph',
  model_used VARCHAR(100),
  tokens_used INTEGER,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_requests_user_id ON ai_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_id ON ai_conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_summaries_material_id ON ai_summaries(material_id);

ALTER TABLE ai_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_quotas ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_summaries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_requests_select" ON ai_requests;
CREATE POLICY "ai_requests_select" ON ai_requests FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "ai_requests_all" ON ai_requests;
CREATE POLICY "ai_requests_all" ON ai_requests FOR ALL USING (true);

DROP POLICY IF EXISTS "ai_rate_limits_select" ON ai_rate_limits;
CREATE POLICY "ai_rate_limits_select" ON ai_rate_limits FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "ai_rate_limits_all" ON ai_rate_limits;
CREATE POLICY "ai_rate_limits_all" ON ai_rate_limits FOR ALL USING (true);

DROP POLICY IF EXISTS "ai_quotas_select" ON ai_quotas;
CREATE POLICY "ai_quotas_select" ON ai_quotas FOR SELECT USING (is_active = true);

DROP POLICY IF EXISTS "ai_conversations_all" ON ai_conversations;
CREATE POLICY "ai_conversations_all" ON ai_conversations FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "ai_messages_all" ON ai_conversation_messages;
CREATE POLICY "ai_messages_all" ON ai_conversation_messages FOR ALL USING (EXISTS (SELECT 1 FROM ai_conversations WHERE ai_conversations.id = ai_conversation_messages.conversation_id AND ai_conversations.user_id = auth.uid()));

DROP POLICY IF EXISTS "ai_summaries_all" ON ai_summaries;
CREATE POLICY "ai_summaries_all" ON ai_summaries FOR ALL USING (auth.uid() = user_id);

-- =====================================================
-- STEP 9: CREATE PARENT LINKING TABLES
-- =====================================================

CREATE TABLE IF NOT EXISTS parent_link_requests (
  request_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  student_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  otp_hash VARCHAR(255),
  otp_salt VARCHAR(255),
  otp_expires_at TIMESTAMP WITH TIME ZONE,
  otp_attempts INTEGER DEFAULT 0,
  max_otp_attempts INTEGER DEFAULT 3,
  status link_request_status DEFAULT 'pending',
  request_message TEXT,
  rejection_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() + INTERVAL '24 hours'),
  approved_at TIMESTAMP WITH TIME ZONE,
  rejected_at TIMESTAMP WITH TIME ZONE,
  ip_address VARCHAR(45),
  user_agent TEXT,
  CONSTRAINT different_users CHECK (parent_user_id != student_user_id)
);

CREATE TABLE IF NOT EXISTS parent_links (
  link_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  student_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  is_active BOOLEAN DEFAULT true,
  is_active_child BOOLEAN DEFAULT false,
  can_view_progress BOOLEAN DEFAULT true,
  can_view_quizzes BOOLEAN DEFAULT true,
  can_view_study_plans BOOLEAN DEFAULT true,
  can_view_gamification BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  revoked_at TIMESTAMP WITH TIME ZONE,
  revoked_by UUID REFERENCES public.users(id),
  linked_via VARCHAR(50) DEFAULT 'in_app',
  original_request_id UUID REFERENCES parent_link_requests(request_id),
  UNIQUE(parent_user_id, student_user_id),
  CONSTRAINT different_link_users CHECK (parent_user_id != student_user_id)
);

CREATE TABLE IF NOT EXISTS parent_link_audit_logs (
  audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  actor_role VARCHAR(50),
  action audit_action_type NOT NULL,
  target_type VARCHAR(50),
  target_id UUID,
  parent_user_id UUID REFERENCES public.users(id),
  student_user_id UUID REFERENCES public.users(id),
  metadata JSONB DEFAULT '{}',
  success BOOLEAN DEFAULT true,
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_link_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  allow_parent_requests BOOLEAN DEFAULT true,
  require_approval BOOLEAN DEFAULT true,
  auto_reject_unknown BOOLEAN DEFAULT false,
  notify_on_request BOOLEAN DEFAULT true,
  notify_on_link_created BOOLEAN DEFAULT true,
  notify_on_link_revoked BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parent_link_requests_parent ON parent_link_requests(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_parent_link_requests_student ON parent_link_requests(student_user_id);
CREATE INDEX IF NOT EXISTS idx_parent_links_parent ON parent_links(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_parent_links_student ON parent_links(student_user_id);

ALTER TABLE parent_link_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_link_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_link_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "parent_link_requests_select" ON parent_link_requests;
CREATE POLICY "parent_link_requests_select" ON parent_link_requests FOR SELECT USING (auth.uid() = parent_user_id OR auth.uid() = student_user_id);
DROP POLICY IF EXISTS "parent_link_requests_insert" ON parent_link_requests;
CREATE POLICY "parent_link_requests_insert" ON parent_link_requests FOR INSERT WITH CHECK (auth.uid() = parent_user_id);
DROP POLICY IF EXISTS "parent_link_requests_update" ON parent_link_requests;
CREATE POLICY "parent_link_requests_update" ON parent_link_requests FOR UPDATE USING (auth.uid() = parent_user_id OR auth.uid() = student_user_id);

DROP POLICY IF EXISTS "parent_links_select" ON parent_links;
CREATE POLICY "parent_links_select" ON parent_links FOR SELECT USING (auth.uid() = parent_user_id OR auth.uid() = student_user_id);
DROP POLICY IF EXISTS "parent_links_update" ON parent_links;
CREATE POLICY "parent_links_update" ON parent_links FOR UPDATE USING (auth.uid() = parent_user_id OR auth.uid() = student_user_id);

DROP POLICY IF EXISTS "audit_logs_select" ON parent_link_audit_logs;
CREATE POLICY "audit_logs_select" ON parent_link_audit_logs FOR SELECT USING (auth.uid() = actor_user_id OR auth.uid() = parent_user_id OR auth.uid() = student_user_id);
DROP POLICY IF EXISTS "audit_logs_insert" ON parent_link_audit_logs;
CREATE POLICY "audit_logs_insert" ON parent_link_audit_logs FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "student_prefs_all" ON student_link_preferences;
CREATE POLICY "student_prefs_all" ON student_link_preferences FOR ALL USING (auth.uid() = user_id);

-- =====================================================
-- STEP 10: CREATE NOTIFICATION TABLES
-- =====================================================

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type notification_type NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  priority notification_priority DEFAULT 'normal',
  action_url VARCHAR(500),
  action_data JSONB DEFAULT '{}',
  reference_type VARCHAR(50),
  reference_id UUID,
  is_read BOOLEAN DEFAULT false,
  read_at TIMESTAMP WITH TIME ZONE,
  is_archived BOOLEAN DEFAULT false,
  archived_at TIMESTAMP WITH TIME ZONE,
  channels notification_channel[] DEFAULT ARRAY['in_app']::notification_channel[],
  delivered_channels notification_channel[] DEFAULT ARRAY[]::notification_channel[],
  group_key VARCHAR(100),
  group_count INTEGER DEFAULT 1,
  expires_at TIMESTAMP WITH TIME ZONE,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  notifications_enabled BOOLEAN DEFAULT true,
  email_enabled BOOLEAN DEFAULT true,
  push_enabled BOOLEAN DEFAULT true,
  quiet_hours_enabled BOOLEAN DEFAULT false,
  quiet_hours_start TIME DEFAULT '22:00',
  quiet_hours_end TIME DEFAULT '07:00',
  timezone VARCHAR(50) DEFAULT 'UTC',
  type_settings JSONB DEFAULT '{}',
  digest_enabled BOOLEAN DEFAULT false,
  digest_frequency VARCHAR(20) DEFAULT 'daily',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type notification_type NOT NULL,
  language VARCHAR(10) DEFAULT 'en',
  title_template VARCHAR(255) NOT NULL,
  message_template TEXT NOT NULL,
  email_subject_template VARCHAR(255),
  email_body_template TEXT,
  push_title_template VARCHAR(100),
  push_body_template VARCHAR(255),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(type, language)
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(user_id, is_read) WHERE is_read = false;

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_select" ON notifications;
CREATE POLICY "notifications_select" ON notifications FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "notifications_update" ON notifications;
CREATE POLICY "notifications_update" ON notifications FOR UPDATE USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "notifications_insert" ON notifications;
CREATE POLICY "notifications_insert" ON notifications FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "notifications_delete" ON notifications;
CREATE POLICY "notifications_delete" ON notifications FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notification_prefs_all" ON notification_preferences;
CREATE POLICY "notification_prefs_all" ON notification_preferences FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notification_templates_select" ON notification_templates;
CREATE POLICY "notification_templates_select" ON notification_templates FOR SELECT USING (is_active = true);

-- =====================================================
-- STEP 11: CREATE USER SETTINGS TABLES
-- =====================================================

CREATE TABLE IF NOT EXISTS user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  theme VARCHAR(20) DEFAULT 'system',
  language VARCHAR(10) DEFAULT 'en',
  timezone VARCHAR(50) DEFAULT 'UTC',
  date_format VARCHAR(20) DEFAULT 'MM/DD/YYYY',
  time_format VARCHAR(10) DEFAULT '12h',
  custom_settings JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  device_id VARCHAR(255) NOT NULL,
  device_name VARCHAR(100),
  device_type VARCHAR(50),
  platform VARCHAR(50),
  push_token TEXT,
  is_active BOOLEAN DEFAULT true,
  last_active_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, device_id)
);

ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_settings_all" ON user_settings;
CREATE POLICY "user_settings_all" ON user_settings FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_devices_all" ON user_devices;
CREATE POLICY "user_devices_all" ON user_devices FOR ALL USING (auth.uid() = user_id);

-- =====================================================
-- STEP 12: CREATE VIEWS FOR BACKWARD COMPATIBILITY
-- =====================================================

DROP VIEW IF EXISTS user_badges CASCADE;
CREATE VIEW user_badges AS
SELECT
  ua.id,
  ua.user_id,
  ua.achievement_id as badge_id,
  ua.unlocked_at as earned_at,
  ua.notified,
  ua.created_at
FROM user_achievements ua;

DROP VIEW IF EXISTS badges CASCADE;
CREATE VIEW badges AS
SELECT
  a.id,
  a.name,
  a.description,
  a.icon_url as icon,
  a.category,
  a.points_reward as points,
  a.requirement_type,
  a.requirement_value,
  a.is_active,
  a.created_at
FROM achievements a;

DROP VIEW IF EXISTS user_points CASCADE;
CREATE VIEW user_points AS
SELECT
  us.user_id,
  us.total_points_earned as total_points,
  us.level,
  us.current_streak,
  us.longest_streak,
  us.created_at,
  us.updated_at
FROM user_streaks us;

-- =====================================================
-- STEP 13: CREATE LEADERBOARD MATERIALIZED VIEW
-- =====================================================

DROP MATERIALIZED VIEW IF EXISTS leaderboard CASCADE;
CREATE MATERIALIZED VIEW leaderboard AS
SELECT
  us.user_id,
  us.total_points_earned,
  us.level,
  us.current_streak,
  us.longest_streak,
  ROW_NUMBER() OVER (ORDER BY us.total_points_earned DESC, us.longest_streak DESC) as rank,
  COUNT(ua.id) as achievements_count
FROM user_streaks us
LEFT JOIN user_achievements ua ON ua.user_id = us.user_id
GROUP BY us.user_id, us.total_points_earned, us.level, us.current_streak, us.longest_streak
ORDER BY us.total_points_earned DESC;

CREATE UNIQUE INDEX IF NOT EXISTS idx_leaderboard_user_id ON leaderboard(user_id);

-- =====================================================
-- STEP 14: CREATE TRIGGERS
-- =====================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_updated_at ON public.users;
CREATE TRIGGER users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS materials_updated_at ON materials;
CREATE TRIGGER materials_updated_at BEFORE UPDATE ON materials FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS courses_updated_at ON courses;
CREATE TRIGGER courses_updated_at BEFORE UPDATE ON courses FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS study_plans_updated_at ON study_plans;
CREATE TRIGGER study_plans_updated_at BEFORE UPDATE ON study_plans FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS study_tasks_updated_at ON study_tasks;
CREATE TRIGGER study_tasks_updated_at BEFORE UPDATE ON study_tasks FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS quizzes_updated_at ON quizzes;
CREATE TRIGGER quizzes_updated_at BEFORE UPDATE ON quizzes FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS user_streaks_updated_at ON user_streaks;
CREATE TRIGGER user_streaks_updated_at BEFORE UPDATE ON user_streaks FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS notifications_updated_at ON notifications;
CREATE TRIGGER notifications_updated_at BEFORE UPDATE ON notifications FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Ensure single active child per parent
CREATE OR REPLACE FUNCTION ensure_single_active_child()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_active_child = true THEN
    UPDATE parent_links SET is_active_child = false
    WHERE parent_user_id = NEW.parent_user_id AND link_id != NEW.link_id AND is_active_child = true;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ensure_single_active_child_trigger ON parent_links;
CREATE TRIGGER ensure_single_active_child_trigger
  BEFORE INSERT OR UPDATE ON parent_links
  FOR EACH ROW WHEN (NEW.is_active_child = true)
  EXECUTE FUNCTION ensure_single_active_child();

-- Auto-create student preferences
CREATE OR REPLACE FUNCTION create_student_preferences()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role = 'student' THEN
    INSERT INTO student_link_preferences (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS create_student_prefs_trigger ON public.users;
CREATE TRIGGER create_student_prefs_trigger
  AFTER INSERT ON public.users
  FOR EACH ROW EXECUTE FUNCTION create_student_preferences();

-- Refresh leaderboard function
CREATE OR REPLACE FUNCTION refresh_leaderboard()
RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY leaderboard;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- STEP 15: INSERT SEED DATA
-- =====================================================

-- AI Quotas
INSERT INTO ai_quotas (tier_name, requests_per_day, requests_per_hour, tokens_per_day, tokens_per_hour, max_concurrent_requests) VALUES
  ('free', 50, 10, 100000, 20000, 1),
  ('pro', 500, 50, 1000000, 200000, 3),
  ('enterprise', 5000, 500, 10000000, 2000000, 10)
ON CONFLICT (tier_name) DO NOTHING;

-- Achievements
INSERT INTO achievements (name, description, category, points_reward, requirement_type, requirement_value) VALUES
  ('First Steps', 'Complete your first quiz', 'quiz', 10, 'quiz_count', 1),
  ('Quiz Enthusiast', 'Complete 10 quizzes', 'quiz', 50, 'quiz_count', 10),
  ('Quiz Master', 'Complete 50 quizzes', 'quiz', 200, 'quiz_count', 50),
  ('Quiz Legend', 'Complete 100 quizzes', 'quiz', 500, 'quiz_count', 100),
  ('On Fire', 'Maintain a 7-day streak', 'streak', 30, 'streak_days', 7),
  ('Unstoppable', 'Maintain a 30-day streak', 'streak', 150, 'streak_days', 30),
  ('Point Collector', 'Earn 1000 total points', 'points', 100, 'points_total', 1000),
  ('Point Millionaire', 'Earn 10000 total points', 'points', 1000, 'points_total', 10000)
ON CONFLICT (name) DO NOTHING;

-- Notification Templates (English)
INSERT INTO notification_templates (type, language, title_template, message_template, push_title_template, push_body_template) VALUES
  ('parent_link_request', 'en', 'New Parent Link Request', 'A parent has requested to link with your account.', 'Parent Link Request', 'Someone wants to link as your parent'),
  ('parent_link_approved', 'en', 'Link Request Approved', 'Your parent link request has been approved.', 'Link Approved', 'Your parent link was approved'),
  ('parent_link_rejected', 'en', 'Link Request Declined', 'Your parent link request was declined.', 'Link Declined', 'Your parent link was declined'),
  ('quiz_completed', 'en', 'Quiz Completed', 'You completed a quiz. Check your results!', 'Quiz Done!', 'Check your quiz results'),
  ('quiz_graded', 'en', 'Quiz Graded', 'Your quiz has been graded.', 'Quiz Graded', 'Check your score'),
  ('achievement_unlocked', 'en', 'Achievement Unlocked!', 'Congratulations! You earned a new badge!', 'New Badge!', 'Achievement unlocked'),
  ('streak_milestone', 'en', 'Streak Milestone!', 'Amazing! You reached a streak milestone!', 'Streak!', 'Keep it up!'),
  ('study_reminder', 'en', 'Study Reminder', 'Time to study! Your tasks are waiting.', 'Study Time', 'Your tasks are waiting'),
  ('daily_goal_reached', 'en', 'Daily Goal Reached!', 'You reached your daily study goal!', 'Goal Reached!', 'Daily goal completed'),
  ('level_up', 'en', 'Level Up!', 'Congratulations! You leveled up!', 'Level Up!', 'New level reached'),
  ('new_material', 'en', 'New Material Added', 'New material has been added to your course.', 'New Material', 'Check out new material'),
  ('system_announcement', 'en', 'System Announcement', 'Important system announcement.', 'Announcement', 'New announcement'),
  ('ai_summary_ready', 'en', 'AI Summary Ready', 'Your AI-generated summary is ready.', 'Summary Ready', 'AI summary available')
ON CONFLICT (type, language) DO NOTHING;

-- Notification Templates (Arabic)
INSERT INTO notification_templates (type, language, title_template, message_template, push_title_template, push_body_template) VALUES
  ('parent_link_request', 'ar', 'طلب ربط ولي أمر جديد', 'طلب ولي أمر الارتباط بحسابك.', 'طلب ربط', 'شخص يريد الارتباط كولي أمرك'),
  ('parent_link_approved', 'ar', 'تمت الموافقة على طلب الربط', 'تمت الموافقة على طلب ربط ولي الأمر.', 'تمت الموافقة', 'تمت الموافقة على طلب الربط'),
  ('quiz_completed', 'ar', 'اكتمل الاختبار', 'لقد أكملت اختبار. تحقق من نتائجك!', 'انتهى الاختبار!', 'تحقق من نتائج اختبارك'),
  ('achievement_unlocked', 'ar', 'إنجاز جديد!', 'تهانينا! لقد حصلت على شارة جديدة!', 'شارة جديدة!', 'تم فتح إنجاز'),
  ('streak_milestone', 'ar', 'إنجاز متتالي!', 'رائع! لقد وصلت إلى إنجاز متتالي!', 'سلسلة!', 'استمر!'),
  ('level_up', 'ar', 'ترقية المستوى!', 'تهانينا! لقد ترقيت!', 'ترقية!', 'مستوى جديد')
ON CONFLICT (type, language) DO NOTHING;

-- =====================================================
-- STEP 16: GRANTS
-- =====================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;
GRANT SELECT ON user_badges TO anon, authenticated;
GRANT SELECT ON badges TO anon, authenticated;
GRANT SELECT ON user_points TO anon, authenticated;
GRANT SELECT ON leaderboard TO anon, authenticated;

-- =====================================================
-- MIGRATION COMPLETE - 2026-01-18
-- =====================================================
