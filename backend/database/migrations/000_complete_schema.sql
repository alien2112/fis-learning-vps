-- =====================================================
-- FIS Learning - Complete Database Schema
-- Description: Consolidated migration that drops everything and recreates from scratch
-- Created: 2026-01-18
-- =====================================================

-- =====================================================
-- PART 1: DROP EVERYTHING
-- =====================================================

-- Drop all views first
DROP VIEW IF EXISTS user_points_summary CASCADE;
DROP VIEW IF EXISTS user_points CASCADE;
DROP VIEW IF EXISTS user_badges CASCADE;
DROP VIEW IF EXISTS badges CASCADE;
DROP MATERIALIZED VIEW IF EXISTS leaderboard CASCADE;

-- Drop all functions
DROP FUNCTION IF EXISTS verify_home_endpoint_tables() CASCADE;
DROP FUNCTION IF EXISTS sync_quiz_attempt_percentage() CASCADE;
DROP FUNCTION IF EXISTS set_quiz_attempt_completed_at() CASCADE;
DROP FUNCTION IF EXISTS update_translation_updated_at() CASCADE;
DROP FUNCTION IF EXISTS get_shop_stats(UUID) CASCADE;
DROP FUNCTION IF EXISTS redeem_code(UUID, VARCHAR) CASCADE;
DROP FUNCTION IF EXISTS claim_daily_reward(UUID) CASCADE;
DROP FUNCTION IF EXISTS purchase_reward(UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS add_points_transaction(UUID, points_transaction_type, INTEGER, VARCHAR, UUID, TEXT, JSONB) CASCADE;
DROP FUNCTION IF EXISTS get_user_points_balance(UUID) CASCADE;
DROP FUNCTION IF EXISTS update_redemption_code_count() CASCADE;
DROP FUNCTION IF EXISTS update_reward_purchase_count() CASCADE;
DROP FUNCTION IF EXISTS get_feedback_stats(DATE, DATE) CASCADE;
DROP FUNCTION IF EXISTS search_faq(TEXT, feedback_category, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS set_feedback_resolved_at() CASCADE;
DROP FUNCTION IF EXISTS export_user_settings(UUID) CASCADE;
DROP FUNCTION IF EXISTS reset_user_settings_to_default(UUID) CASCADE;
DROP FUNCTION IF EXISTS get_or_create_user_settings(UUID) CASCADE;
DROP FUNCTION IF EXISTS update_settings_updated_at() CASCADE;
DROP FUNCTION IF EXISTS get_calendar_stats(UUID, DATE, DATE) CASCADE;
DROP FUNCTION IF EXISTS generate_recurring_instances(UUID, DATE) CASCADE;
DROP FUNCTION IF EXISTS get_upcoming_events(UUID, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS get_todays_events(UUID, VARCHAR) CASCADE;
DROP FUNCTION IF EXISTS get_events_in_range(UUID, TIMESTAMP WITH TIME ZONE, TIMESTAMP WITH TIME ZONE, calendar_event_type, BOOLEAN) CASCADE;
DROP FUNCTION IF EXISTS set_event_completed_at() CASCADE;
DROP FUNCTION IF EXISTS update_calendar_updated_at() CASCADE;
DROP FUNCTION IF EXISTS cleanup_old_notifications(INTEGER, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS mark_all_notifications_read(UUID) CASCADE;
DROP FUNCTION IF EXISTS get_unread_notification_count(UUID) CASCADE;
DROP FUNCTION IF EXISTS set_notification_archived_at() CASCADE;
DROP FUNCTION IF EXISTS set_notification_read_at() CASCADE;
DROP FUNCTION IF EXISTS update_notifications_updated_at() CASCADE;
DROP FUNCTION IF EXISTS count_user_conversations(UUID, BOOLEAN) CASCADE;
DROP FUNCTION IF EXISTS get_cached_summary(UUID, VARCHAR, VARCHAR) CASCADE;
DROP FUNCTION IF EXISTS get_conversation_context(UUID, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS invalidate_ai_summary_cache() CASCADE;
DROP FUNCTION IF EXISTS update_ai_chat_tables_updated_at() CASCADE;
DROP FUNCTION IF EXISTS update_conversation_stats() CASCADE;
DROP FUNCTION IF EXISTS student_allows_parent_requests(UUID) CASCADE;
DROP FUNCTION IF EXISTS get_active_child(UUID) CASCADE;
DROP FUNCTION IF EXISTS count_active_links(UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS create_student_preferences() CASCADE;
DROP FUNCTION IF EXISTS ensure_single_active_child() CASCADE;
DROP FUNCTION IF EXISTS update_parent_links_updated_at() CASCADE;
DROP FUNCTION IF EXISTS update_parent_link_requests_updated_at() CASCADE;
DROP FUNCTION IF EXISTS record_ai_request(UUID, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS can_make_ai_request(UUID, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS set_ai_request_completed() CASCADE;
DROP FUNCTION IF EXISTS update_ai_tables_updated_at() CASCADE;
DROP FUNCTION IF EXISTS refresh_leaderboard() CASCADE;
DROP FUNCTION IF EXISTS check_and_unlock_achievements(UUID) CASCADE;
DROP FUNCTION IF EXISTS update_user_streak(UUID) CASCADE;
DROP FUNCTION IF EXISTS add_user_points(UUID, point_transaction_type, INTEGER, VARCHAR, UUID, TEXT, JSONB) CASCADE;
DROP FUNCTION IF EXISTS update_user_streaks_updated_at() CASCADE;
DROP FUNCTION IF EXISTS set_attempt_submitted_at() CASCADE;
DROP FUNCTION IF EXISTS update_quiz_totals() CASCADE;
DROP FUNCTION IF EXISTS set_quiz_published_at() CASCADE;
DROP FUNCTION IF EXISTS update_quizzes_updated_at() CASCADE;
DROP FUNCTION IF EXISTS set_task_completed_at() CASCADE;
DROP FUNCTION IF EXISTS update_study_tasks_updated_at() CASCADE;
DROP FUNCTION IF EXISTS update_study_plans_updated_at() CASCADE;
DROP FUNCTION IF EXISTS update_courses_updated_at() CASCADE;
DROP FUNCTION IF EXISTS update_materials_updated_at() CASCADE;
DROP FUNCTION IF EXISTS create_activity(UUID, social_activity_type, VARCHAR, TEXT, VARCHAR, UUID, JSONB) CASCADE;
DROP FUNCTION IF EXISTS get_leaderboard(leaderboard_type, VARCHAR, UUID, INTEGER, UUID) CASCADE;
DROP FUNCTION IF EXISTS accept_friend_request(UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS send_friend_request(UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS is_blocked(UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS are_friends(UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS get_or_create_social_profile(UUID) CASCADE;
DROP FUNCTION IF EXISTS update_friend_count() CASCADE;
DROP FUNCTION IF EXISTS update_activity_comment_count() CASCADE;
DROP FUNCTION IF EXISTS update_activity_like_count() CASCADE;
DROP FUNCTION IF EXISTS update_group_member_count() CASCADE;

-- Drop all tables (in reverse dependency order)
DROP TABLE IF EXISTS calendar_event_translations CASCADE;
DROP TABLE IF EXISTS help_article_translations CASCADE;
DROP TABLE IF EXISTS faq_translations CASCADE;
DROP TABLE IF EXISTS daily_reward_translations CASCADE;
DROP TABLE IF EXISTS reward_translations CASCADE;
DROP TABLE IF EXISTS reward_category_translations CASCADE;
DROP TABLE IF EXISTS social_challenges CASCADE;
DROP TABLE IF EXISTS leaderboard_entries CASCADE;
DROP TABLE IF EXISTS leaderboards CASCADE;
DROP TABLE IF EXISTS activity_comments CASCADE;
DROP TABLE IF EXISTS activity_likes CASCADE;
DROP TABLE IF EXISTS social_activities CASCADE;
DROP TABLE IF EXISTS group_invitations CASCADE;
DROP TABLE IF EXISTS study_group_members CASCADE;
DROP TABLE IF EXISTS study_groups CASCADE;
DROP TABLE IF EXISTS user_blocks CASCADE;
DROP TABLE IF EXISTS friendships CASCADE;
DROP TABLE IF EXISTS user_social_profiles CASCADE;
DROP TABLE IF EXISTS special_offers CASCADE;
DROP TABLE IF EXISTS user_daily_claims CASCADE;
DROP TABLE IF EXISTS daily_rewards CASCADE;
DROP TABLE IF EXISTS code_redemptions CASCADE;
DROP TABLE IF EXISTS redemption_codes CASCADE;
DROP TABLE IF EXISTS user_inventory CASCADE;
DROP TABLE IF EXISTS user_purchases CASCADE;
DROP TABLE IF EXISTS points_transactions CASCADE;
DROP TABLE IF EXISTS rewards CASCADE;
DROP TABLE IF EXISTS reward_categories CASCADE;
DROP TABLE IF EXISTS app_ratings CASCADE;
DROP TABLE IF EXISTS help_articles CASCADE;
DROP TABLE IF EXISTS faq CASCADE;
DROP TABLE IF EXISTS feedback_responses CASCADE;
DROP TABLE IF EXISTS feedback CASCADE;
DROP TABLE IF EXISTS user_devices CASCADE;
DROP TABLE IF EXISTS user_privacy_consent CASCADE;
DROP TABLE IF EXISTS user_settings CASCADE;
DROP TABLE IF EXISTS event_reminders_log CASCADE;
DROP TABLE IF EXISTS calendar_events CASCADE;
DROP TABLE IF EXISTS recurrence_rules CASCADE;
DROP TABLE IF EXISTS notification_templates CASCADE;
DROP TABLE IF EXISTS notification_preferences CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS ai_summaries CASCADE;
DROP TABLE IF EXISTS ai_conversation_messages CASCADE;
DROP TABLE IF EXISTS ai_conversations CASCADE;
DROP TABLE IF EXISTS student_link_qr_tokens CASCADE;
DROP TABLE IF EXISTS parent_link_otp_rate_limits CASCADE;
DROP TABLE IF EXISTS student_link_preferences CASCADE;
DROP TABLE IF EXISTS parent_link_audit_logs CASCADE;
DROP TABLE IF EXISTS parent_links CASCADE;
DROP TABLE IF EXISTS parent_link_requests CASCADE;
DROP TABLE IF EXISTS ai_quotas CASCADE;
DROP TABLE IF EXISTS ai_rate_limits CASCADE;
DROP TABLE IF EXISTS ai_requests CASCADE;
DROP TABLE IF EXISTS user_achievements CASCADE;
DROP TABLE IF EXISTS achievements CASCADE;
DROP TABLE IF EXISTS user_streaks CASCADE;
DROP TABLE IF EXISTS user_points_transactions CASCADE;
DROP TABLE IF EXISTS quiz_answers CASCADE;
DROP TABLE IF EXISTS quiz_attempts CASCADE;
DROP TABLE IF EXISTS question_options CASCADE;
DROP TABLE IF EXISTS questions CASCADE;
DROP TABLE IF EXISTS quizzes CASCADE;
DROP TABLE IF EXISTS study_tasks CASCADE;
DROP TABLE IF EXISTS study_plans CASCADE;
DROP TABLE IF EXISTS course_materials CASCADE;
DROP TABLE IF EXISTS courses CASCADE;
DROP TABLE IF EXISTS materials CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- Drop all ENUM types
DROP TYPE IF EXISTS leaderboard_type CASCADE;
DROP TYPE IF EXISTS social_activity_type CASCADE;
DROP TYPE IF EXISTS group_member_role CASCADE;
DROP TYPE IF EXISTS group_visibility CASCADE;
DROP TYPE IF EXISTS friend_request_status CASCADE;
DROP TYPE IF EXISTS purchase_status CASCADE;
DROP TYPE IF EXISTS points_transaction_type CASCADE;
DROP TYPE IF EXISTS reward_rarity CASCADE;
DROP TYPE IF EXISTS reward_type CASCADE;
DROP TYPE IF EXISTS feedback_category CASCADE;
DROP TYPE IF EXISTS feedback_priority CASCADE;
DROP TYPE IF EXISTS feedback_status CASCADE;
DROP TYPE IF EXISTS feedback_type CASCADE;
DROP TYPE IF EXISTS calendar_event_status CASCADE;
DROP TYPE IF EXISTS recurrence_frequency CASCADE;
DROP TYPE IF EXISTS calendar_event_type CASCADE;
DROP TYPE IF EXISTS notification_channel CASCADE;
DROP TYPE IF EXISTS notification_priority CASCADE;
DROP TYPE IF EXISTS notification_type CASCADE;
DROP TYPE IF EXISTS audit_action_type CASCADE;
DROP TYPE IF EXISTS link_request_status CASCADE;
DROP TYPE IF EXISTS ai_request_type CASCADE;
DROP TYPE IF EXISTS ai_provider CASCADE;
DROP TYPE IF EXISTS ai_request_status CASCADE;
DROP TYPE IF EXISTS point_transaction_type CASCADE;
DROP TYPE IF EXISTS attempt_status CASCADE;
DROP TYPE IF EXISTS quiz_status CASCADE;
DROP TYPE IF EXISTS question_type CASCADE;
DROP TYPE IF EXISTS task_status CASCADE;
DROP TYPE IF EXISTS task_type CASCADE;
DROP TYPE IF EXISTS course_category CASCADE;

-- =====================================================
-- PART 2: CREATE ENUM TYPES
-- =====================================================

-- Course and Study enums
CREATE TYPE course_category AS ENUM ('high_school', 'university');
CREATE TYPE task_type AS ENUM ('reading', 'homework', 'revision', 'quiz', 'exam');
CREATE TYPE task_status AS ENUM ('pending', 'completed', 'missed');

-- Quiz enums
CREATE TYPE question_type AS ENUM ('mcq', 'true_false', 'short_answer');
CREATE TYPE quiz_status AS ENUM ('draft', 'published', 'archived');
CREATE TYPE attempt_status AS ENUM ('in_progress', 'submitted', 'graded');

-- Gamification enum
CREATE TYPE point_transaction_type AS ENUM (
  'quiz_completed', 'daily_login', 'streak_bonus', 'task_completed',
  'course_completed', 'achievement_unlocked', 'referral_bonus', 'manual_adjustment'
);

-- AI enums
CREATE TYPE ai_request_status AS ENUM ('pending', 'success', 'failed', 'timeout', 'rate_limited');
CREATE TYPE ai_provider AS ENUM ('openai', 'anthropic', 'mock', 'other');
CREATE TYPE ai_request_type AS ENUM (
  'quiz_generation', 'question_generation', 'study_plan_generation',
  'content_summary', 'chat_completion', 'other'
);

-- Parent Link enums
CREATE TYPE link_request_status AS ENUM ('pending', 'approved', 'rejected', 'expired');
CREATE TYPE audit_action_type AS ENUM (
  'request_created', 'request_approved', 'request_rejected', 'request_expired',
  'link_created', 'link_revoked', 'otp_generated', 'otp_verified', 'otp_failed', 'active_child_changed'
);

-- Notification enums
CREATE TYPE notification_type AS ENUM (
  'parent_link_request', 'parent_link_approved', 'parent_link_rejected',
  'quiz_completed', 'quiz_graded', 'achievement_unlocked', 'streak_milestone',
  'study_reminder', 'daily_goal_reached', 'level_up', 'new_material',
  'system_announcement', 'ai_summary_ready'
);
CREATE TYPE notification_priority AS ENUM ('low', 'normal', 'high', 'urgent');
CREATE TYPE notification_channel AS ENUM ('in_app', 'email', 'push', 'sms');

-- Calendar enums
CREATE TYPE calendar_event_type AS ENUM (
  'study_session', 'quiz_scheduled', 'assignment_due', 'revision',
  'break', 'exam', 'meeting', 'reminder', 'custom'
);
CREATE TYPE recurrence_frequency AS ENUM ('daily', 'weekly', 'biweekly', 'monthly', 'yearly');
CREATE TYPE calendar_event_status AS ENUM ('scheduled', 'in_progress', 'completed', 'cancelled', 'missed');

-- Feedback enums
CREATE TYPE feedback_type AS ENUM (
  'bug_report', 'feature_request', 'general_feedback', 'complaint',
  'praise', 'question', 'suggestion'
);
CREATE TYPE feedback_status AS ENUM (
  'pending', 'under_review', 'in_progress', 'resolved', 'closed', 'wont_fix', 'duplicate'
);
CREATE TYPE feedback_priority AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE feedback_category AS ENUM (
  'ui_ux', 'performance', 'content', 'quiz', 'ai_tutor',
  'gamification', 'account', 'billing', 'mobile_app', 'other'
);

-- Rewards enums
CREATE TYPE reward_type AS ENUM (
  'avatar', 'badge', 'theme', 'power_up', 'subscription',
  'discount', 'certificate', 'physical_item', 'donation', 'experience_boost'
);
CREATE TYPE reward_rarity AS ENUM ('common', 'uncommon', 'rare', 'epic', 'legendary');
CREATE TYPE points_transaction_type AS ENUM (
  'earned_quiz', 'earned_streak', 'earned_achievement', 'earned_referral',
  'earned_daily_login', 'earned_course_completion', 'earned_challenge', 'earned_bonus',
  'spent_purchase', 'spent_unlock', 'spent_donation', 'refund', 'adjustment', 'expired'
);
CREATE TYPE purchase_status AS ENUM ('pending', 'completed', 'refunded', 'cancelled', 'expired');

-- Social enums
CREATE TYPE friend_request_status AS ENUM ('pending', 'accepted', 'rejected', 'blocked');
CREATE TYPE group_visibility AS ENUM ('public', 'private', 'invite_only');
CREATE TYPE group_member_role AS ENUM ('owner', 'admin', 'moderator', 'member');
CREATE TYPE social_activity_type AS ENUM (
  'joined', 'achievement_earned', 'badge_earned', 'level_up', 'streak_milestone',
  'course_completed', 'quiz_completed', 'quiz_high_score', 'challenge_completed',
  'friend_added', 'group_joined', 'group_created', 'leaderboard_rank', 'milestone_reached'
);
CREATE TYPE leaderboard_type AS ENUM (
  'points_daily', 'points_weekly', 'points_monthly', 'points_all_time',
  'streak_current', 'streak_longest', 'quizzes_completed', 'quiz_accuracy',
  'courses_completed', 'study_time'
);

-- =====================================================
-- PART 3: CREATE CORE TABLES
-- =====================================================

-- Users table (extends auth.users)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone_number VARCHAR(20) UNIQUE,
  role VARCHAR(20) DEFAULT 'student',
  full_name VARCHAR(255),
  avatar_url TEXT,
  date_of_birth DATE,
  grade_level VARCHAR(50),
  school_name VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Materials table
CREATE TABLE materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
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

-- Courses table
CREATE TABLE courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  category course_category NOT NULL DEFAULT 'high_school',
  color VARCHAR(7),
  icon VARCHAR(50),
  is_archived BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Course materials junction table
CREATE TABLE course_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(course_id, material_id)
);

-- Study plans table
CREATE TABLE study_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_date_range CHECK (end_date >= start_date)
);

-- Study tasks table
CREATE TABLE study_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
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
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_time_range CHECK (end_time IS NULL OR start_time IS NULL OR end_time > start_time)
);

-- Quizzes table
CREATE TABLE quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  subject VARCHAR(100),
  difficulty VARCHAR(50),
  duration_minutes INTEGER,
  passing_score DECIMAL(5,2) DEFAULT 70.00,
  max_attempts INTEGER DEFAULT NULL,
  status quiz_status DEFAULT 'draft',
  is_public BOOLEAN DEFAULT false,
  total_questions INTEGER DEFAULT 0,
  total_points INTEGER DEFAULT 0,
  ai_generated BOOLEAN DEFAULT false,
  ai_prompt TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  published_at TIMESTAMP WITH TIME ZONE,
  CONSTRAINT valid_passing_score CHECK (passing_score >= 0 AND passing_score <= 100),
  CONSTRAINT valid_duration CHECK (duration_minutes IS NULL OR duration_minutes > 0),
  CONSTRAINT valid_max_attempts CHECK (max_attempts IS NULL OR max_attempts > 0)
);

-- Questions table
CREATE TABLE questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  question_type question_type NOT NULL,
  question_text TEXT NOT NULL,
  explanation TEXT,
  points INTEGER DEFAULT 1,
  order_number INTEGER NOT NULL,
  is_required BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_points CHECK (points > 0),
  CONSTRAINT unique_question_order UNIQUE (quiz_id, order_number)
);

-- Question options table
CREATE TABLE question_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_text TEXT NOT NULL,
  is_correct BOOLEAN DEFAULT false,
  order_number INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_option_order UNIQUE (question_id, order_number)
);

-- Quiz attempts table
CREATE TABLE quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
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
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_attempt_number UNIQUE (quiz_id, user_id, attempt_number),
  CONSTRAINT valid_score CHECK (score IS NULL OR (score >= 0 AND score <= 100))
);

-- Quiz answers table
CREATE TABLE quiz_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_id UUID REFERENCES question_options(id) ON DELETE SET NULL,
  answer_text TEXT,
  is_correct BOOLEAN,
  points_earned INTEGER DEFAULT 0,
  answered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_answer_per_attempt UNIQUE (attempt_id, question_id)
);

-- =====================================================
-- PART 4: GAMIFICATION TABLES
-- =====================================================

-- User points transactions table (ledger)
CREATE TABLE user_points_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_type point_transaction_type NOT NULL,
  points INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reference_type VARCHAR(50),
  reference_id UUID,
  description TEXT,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_points CHECK (points != 0)
);

-- User streaks table
CREATE TABLE user_streaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  current_streak INTEGER DEFAULT 0,
  longest_streak INTEGER DEFAULT 0,
  last_activity_date DATE,
  streak_started_at DATE,
  streak_freeze_count INTEGER DEFAULT 0,
  total_points_earned INTEGER DEFAULT 0,
  level INTEGER DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_streaks CHECK (
    current_streak >= 0 AND longest_streak >= current_streak AND
    streak_freeze_count >= 0 AND total_points_earned >= 0 AND level >= 1
  )
);

-- Achievements table
CREATE TABLE achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  description TEXT NOT NULL,
  icon_url TEXT,
  category VARCHAR(50),
  points_reward INTEGER DEFAULT 0,
  requirement_type VARCHAR(50) NOT NULL,
  requirement_value INTEGER NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_requirement_value CHECK (requirement_value > 0)
);

-- User achievements table
CREATE TABLE user_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  notified BOOLEAN DEFAULT false,
  CONSTRAINT unique_user_achievement UNIQUE (user_id, achievement_id)
);

-- =====================================================
-- PART 5: AI TABLES
-- =====================================================

-- AI requests table
CREATE TABLE ai_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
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
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_tokens CHECK (tokens_used IS NULL OR (tokens_used >= 0 AND prompt_tokens >= 0 AND completion_tokens >= 0)),
  CONSTRAINT valid_cost CHECK (cost_usd IS NULL OR cost_usd >= 0),
  CONSTRAINT valid_duration CHECK (duration_ms IS NULL OR duration_ms >= 0)
);

-- AI rate limits table
CREATE TABLE ai_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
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
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_counts CHECK (requests_today >= 0 AND requests_this_hour >= 0 AND tokens_today >= 0 AND tokens_this_hour >= 0)
);

-- AI quotas table
CREATE TABLE ai_quotas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tier_name VARCHAR(50) NOT NULL UNIQUE,
  requests_per_day INTEGER NOT NULL,
  requests_per_hour INTEGER NOT NULL,
  tokens_per_day INTEGER NOT NULL,
  tokens_per_hour INTEGER NOT NULL,
  max_concurrent_requests INTEGER DEFAULT 1,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_quotas CHECK (requests_per_day > 0 AND requests_per_hour > 0 AND tokens_per_day > 0 AND tokens_per_hour > 0 AND max_concurrent_requests > 0)
);

-- AI conversations table
CREATE TABLE ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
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

-- AI conversation messages table
CREATE TABLE ai_conversation_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  tokens_used INTEGER,
  model_used VARCHAR(100),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- AI summaries table
CREATE TABLE ai_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  summary TEXT NOT NULL,
  keywords TEXT[] DEFAULT '{}',
  length VARCHAR(20) DEFAULT 'medium' CHECK (length IN ('short', 'medium', 'long')),
  style VARCHAR(20) DEFAULT 'paragraph' CHECK (style IN ('paragraph', 'bullet')),
  model_used VARCHAR(100),
  tokens_used INTEGER,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_material_summary UNIQUE (material_id, length, style)
);

-- =====================================================
-- PART 6: PARENT LINK TABLES
-- =====================================================

-- Parent link requests table
CREATE TABLE parent_link_requests (
  request_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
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
  CONSTRAINT unique_pending_request UNIQUE (parent_user_id, student_user_id, status),
  CONSTRAINT valid_otp_expiry CHECK (otp_expires_at IS NULL OR otp_expires_at > created_at),
  CONSTRAINT valid_max_attempts CHECK (max_otp_attempts > 0),
  CONSTRAINT different_users CHECK (parent_user_id != student_user_id)
);

-- Parent links table
CREATE TABLE parent_links (
  link_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_active BOOLEAN DEFAULT true,
  is_active_child BOOLEAN DEFAULT false,
  can_view_progress BOOLEAN DEFAULT true,
  can_view_quizzes BOOLEAN DEFAULT true,
  can_view_study_plans BOOLEAN DEFAULT true,
  can_view_gamification BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  revoked_at TIMESTAMP WITH TIME ZONE,
  revoked_by UUID REFERENCES auth.users(id),
  linked_via VARCHAR(50) DEFAULT 'in_app',
  original_request_id UUID REFERENCES parent_link_requests(request_id),
  CONSTRAINT unique_parent_student_link UNIQUE (parent_user_id, student_user_id),
  CONSTRAINT different_link_users CHECK (parent_user_id != student_user_id),
  CONSTRAINT revoked_consistency CHECK ((revoked_at IS NULL AND revoked_by IS NULL) OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL))
);

-- Parent link audit logs table
CREATE TABLE parent_link_audit_logs (
  audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_role VARCHAR(50),
  action audit_action_type NOT NULL,
  target_type VARCHAR(50),
  target_id UUID,
  parent_user_id UUID REFERENCES auth.users(id),
  student_user_id UUID REFERENCES auth.users(id),
  metadata JSONB DEFAULT '{}'::jsonb,
  success BOOLEAN DEFAULT true,
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_target CHECK ((target_type IN ('request', 'link') AND target_id IS NOT NULL) OR (target_type IS NULL AND target_id IS NULL))
);

-- Student link preferences table
CREATE TABLE student_link_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  allow_parent_requests BOOLEAN DEFAULT true,
  require_approval BOOLEAN DEFAULT true,
  auto_reject_unknown BOOLEAN DEFAULT false,
  notify_on_request BOOLEAN DEFAULT true,
  notify_on_link_created BOOLEAN DEFAULT true,
  notify_on_link_revoked BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Student link QR tokens table
CREATE TABLE student_link_qr_tokens (
  token_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  used_at TIMESTAMP WITH TIME ZONE,
  used_by_parent_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_ip_address VARCHAR(45),
  created_user_agent TEXT,
  used_ip_address VARCHAR(45),
  used_user_agent TEXT,
  CONSTRAINT valid_expiry CHECK (expires_at > created_at),
  CONSTRAINT used_consistency CHECK ((used_at IS NULL AND used_by_parent_user_id IS NULL) OR (used_at IS NOT NULL AND used_by_parent_user_id IS NOT NULL))
);

-- Parent link OTP rate limits table (deprecated)
CREATE TABLE parent_link_otp_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  otp_count INTEGER DEFAULT 1,
  window_start TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  window_end TIMESTAMP WITH TIME ZONE DEFAULT (NOW() + INTERVAL '1 hour'),
  last_request_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ip_addresses TEXT[],
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_rate_limit_pair UNIQUE (parent_user_id, student_user_id)
);

-- =====================================================
-- PART 7: NOTIFICATIONS TABLES
-- =====================================================

-- Notifications table
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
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

-- Notification preferences table
CREATE TABLE notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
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

-- Notification templates table
CREATE TABLE notification_templates (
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
  CONSTRAINT unique_template_type_lang UNIQUE (type, language)
);

-- =====================================================
-- PART 8: CALENDAR TABLES
-- =====================================================

-- Recurrence rules table
CREATE TABLE recurrence_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  frequency recurrence_frequency NOT NULL,
  interval_value INTEGER DEFAULT 1,
  days_of_week INTEGER[] DEFAULT NULL,
  day_of_month INTEGER,
  end_type VARCHAR(20) DEFAULT 'never',
  end_date DATE,
  occurrence_count INTEGER,
  occurrences_generated INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_interval CHECK (interval_value > 0),
  CONSTRAINT valid_day_of_month CHECK (day_of_month IS NULL OR (day_of_month >= 1 AND day_of_month <= 31)),
  CONSTRAINT valid_end_config CHECK ((end_type = 'never') OR (end_type = 'date' AND end_date IS NOT NULL) OR (end_type = 'count' AND occurrence_count IS NOT NULL AND occurrence_count > 0))
);

-- Calendar events table
CREATE TABLE calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  event_type calendar_event_type DEFAULT 'custom',
  color VARCHAR(20) DEFAULT '#6366f1',
  start_time TIMESTAMP WITH TIME ZONE NOT NULL,
  end_time TIMESTAMP WITH TIME ZONE NOT NULL,
  all_day BOOLEAN DEFAULT false,
  timezone VARCHAR(50) DEFAULT 'UTC',
  location VARCHAR(255),
  location_url VARCHAR(500),
  status calendar_event_status DEFAULT 'scheduled',
  completed_at TIMESTAMP WITH TIME ZONE,
  course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
  material_id UUID REFERENCES materials(id) ON DELETE SET NULL,
  quiz_id UUID REFERENCES quizzes(id) ON DELETE SET NULL,
  study_plan_id UUID REFERENCES study_plans(id) ON DELETE SET NULL,
  study_task_id UUID REFERENCES study_tasks(id) ON DELETE SET NULL,
  is_recurring BOOLEAN DEFAULT false,
  recurrence_rule_id UUID REFERENCES recurrence_rules(id) ON DELETE SET NULL,
  parent_event_id UUID REFERENCES calendar_events(id) ON DELETE CASCADE,
  occurrence_date DATE,
  reminders JSONB DEFAULT '[{"minutes_before": 30, "type": "notification"}]'::jsonb,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_time_range CHECK (end_time > start_time),
  CONSTRAINT valid_occurrence CHECK (
    (is_recurring = false AND recurrence_rule_id IS NULL AND parent_event_id IS NULL)
    OR (is_recurring = true AND recurrence_rule_id IS NOT NULL)
    OR (parent_event_id IS NOT NULL AND occurrence_date IS NOT NULL)
  )
);

-- Event reminders log table
CREATE TABLE event_reminders_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reminder_time TIMESTAMP WITH TIME ZONE NOT NULL,
  reminder_type VARCHAR(20) DEFAULT 'notification',
  is_sent BOOLEAN DEFAULT false,
  sent_at TIMESTAMP WITH TIME ZONE,
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PART 9: USER SETTINGS TABLES
-- =====================================================

-- User settings table
CREATE TABLE user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  theme VARCHAR(20) DEFAULT 'system',
  accent_color VARCHAR(20) DEFAULT '#6366f1',
  font_size VARCHAR(20) DEFAULT 'medium',
  compact_mode BOOLEAN DEFAULT false,
  animations_enabled BOOLEAN DEFAULT true,
  high_contrast BOOLEAN DEFAULT false,
  language VARCHAR(10) DEFAULT 'en',
  date_format VARCHAR(20) DEFAULT 'MM/DD/YYYY',
  time_format VARCHAR(10) DEFAULT '12h',
  timezone VARCHAR(50) DEFAULT 'UTC',
  first_day_of_week INTEGER DEFAULT 0,
  default_study_duration INTEGER DEFAULT 45,
  break_duration INTEGER DEFAULT 10,
  daily_study_goal INTEGER DEFAULT 120,
  preferred_study_time VARCHAR(20) DEFAULT 'morning',
  auto_schedule_tasks BOOLEAN DEFAULT true,
  show_study_tips BOOLEAN DEFAULT true,
  focus_mode_enabled BOOLEAN DEFAULT false,
  default_quiz_difficulty VARCHAR(20) DEFAULT 'medium',
  show_correct_answers BOOLEAN DEFAULT true,
  enable_quiz_timer BOOLEAN DEFAULT true,
  shuffle_questions BOOLEAN DEFAULT true,
  shuffle_options BOOLEAN DEFAULT true,
  ai_explanation_level VARCHAR(20) DEFAULT 'detailed',
  ai_response_language VARCHAR(10) DEFAULT 'en',
  ai_auto_suggestions BOOLEAN DEFAULT true,
  ai_voice_enabled BOOLEAN DEFAULT false,
  profile_visibility VARCHAR(20) DEFAULT 'private',
  show_on_leaderboard BOOLEAN DEFAULT true,
  share_achievements BOOLEAN DEFAULT true,
  allow_parent_view BOOLEAN DEFAULT true,
  anonymous_mode BOOLEAN DEFAULT false,
  auto_save_enabled BOOLEAN DEFAULT true,
  offline_mode_enabled BOOLEAN DEFAULT false,
  data_sync_wifi_only BOOLEAN DEFAULT false,
  cache_materials BOOLEAN DEFAULT true,
  screen_reader_optimized BOOLEAN DEFAULT false,
  reduced_motion BOOLEAN DEFAULT false,
  keyboard_navigation BOOLEAN DEFAULT true,
  text_to_speech_enabled BOOLEAN DEFAULT false,
  dyslexia_friendly_font BOOLEAN DEFAULT false,
  custom_settings JSONB DEFAULT '{}',
  settings_version INTEGER DEFAULT 1,
  last_synced_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User privacy consent table
CREATE TABLE user_privacy_consent (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  analytics_consent BOOLEAN DEFAULT true,
  analytics_consent_date TIMESTAMP WITH TIME ZONE,
  marketing_consent BOOLEAN DEFAULT false,
  marketing_consent_date TIMESTAMP WITH TIME ZONE,
  data_sharing_consent BOOLEAN DEFAULT false,
  data_sharing_consent_date TIMESTAMP WITH TIME ZONE,
  third_party_consent BOOLEAN DEFAULT false,
  third_party_consent_date TIMESTAMP WITH TIME ZONE,
  essential_cookies BOOLEAN DEFAULT true,
  performance_cookies BOOLEAN DEFAULT true,
  functional_cookies BOOLEAN DEFAULT true,
  targeting_cookies BOOLEAN DEFAULT false,
  gdpr_consent BOOLEAN DEFAULT false,
  gdpr_consent_date TIMESTAMP WITH TIME ZONE,
  data_retention_days INTEGER DEFAULT 365,
  right_to_be_forgotten_requested BOOLEAN DEFAULT false,
  right_to_be_forgotten_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User devices table
CREATE TABLE user_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  device_id VARCHAR(255) NOT NULL,
  device_name VARCHAR(100),
  device_type VARCHAR(50),
  platform VARCHAR(50),
  browser VARCHAR(50),
  os_version VARCHAR(50),
  app_version VARCHAR(20),
  push_token TEXT,
  push_token_type VARCHAR(20),
  is_active BOOLEAN DEFAULT true,
  is_current BOOLEAN DEFAULT false,
  last_active_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ip_address INET,
  user_agent TEXT,
  trusted BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_user_device UNIQUE (user_id, device_id)
);

-- =====================================================
-- PART 10: FEEDBACK TABLES
-- =====================================================

-- Feedback table
CREATE TABLE feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type feedback_type NOT NULL,
  status feedback_status DEFAULT 'pending',
  priority feedback_priority DEFAULT 'medium',
  category feedback_category,
  subject VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  app_version VARCHAR(20),
  device_info JSONB,
  screenshot_urls TEXT[],
  contact_email VARCHAR(255),
  is_anonymous BOOLEAN DEFAULT false,
  is_public BOOLEAN DEFAULT false,
  tags VARCHAR(50)[] DEFAULT '{}',
  upvotes INTEGER DEFAULT 0,
  metadata JSONB DEFAULT '{}',
  assigned_to UUID,
  resolved_at TIMESTAMP WITH TIME ZONE,
  resolution_notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Feedback responses table
CREATE TABLE feedback_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feedback_id UUID NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
  responder_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  is_internal BOOLEAN DEFAULT false,
  attachments TEXT[],
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- FAQ table
CREATE TABLE faq (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category feedback_category,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  slug VARCHAR(255) UNIQUE,
  display_order INTEGER DEFAULT 0,
  view_count INTEGER DEFAULT 0,
  helpful_count INTEGER DEFAULT 0,
  not_helpful_count INTEGER DEFAULT 0,
  is_published BOOLEAN DEFAULT true,
  is_featured BOOLEAN DEFAULT false,
  tags VARCHAR(50)[] DEFAULT '{}',
  related_faq_ids UUID[] DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Help articles table
CREATE TABLE help_articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category VARCHAR(100) NOT NULL,
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  summary TEXT,
  content TEXT NOT NULL,
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  display_order INTEGER DEFAULT 0,
  view_count INTEGER DEFAULT 0,
  helpful_count INTEGER DEFAULT 0,
  not_helpful_count INTEGER DEFAULT 0,
  is_published BOOLEAN DEFAULT true,
  is_featured BOOLEAN DEFAULT false,
  tags VARCHAR(50)[] DEFAULT '{}',
  related_article_ids UUID[] DEFAULT '{}',
  version VARCHAR(20) DEFAULT '1.0',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- App ratings table
CREATE TABLE app_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  review TEXT,
  app_version VARCHAR(20),
  platform VARCHAR(50),
  device_model VARCHAR(100),
  os_version VARCHAR(50),
  is_public BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT one_rating_per_version UNIQUE (user_id, app_version)
);

-- =====================================================
-- PART 11: REWARDS TABLES
-- =====================================================

-- Reward categories table
CREATE TABLE reward_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  description TEXT,
  icon VARCHAR(100),
  color VARCHAR(20),
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Rewards table
CREATE TABLE rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES reward_categories(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  description TEXT,
  type reward_type NOT NULL,
  rarity reward_rarity DEFAULT 'common',
  points_cost INTEGER NOT NULL CHECK (points_cost >= 0),
  original_cost INTEGER,
  image_url TEXT,
  preview_url TEXT,
  icon VARCHAR(100),
  color VARCHAR(20),
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  is_featured BOOLEAN DEFAULT false,
  is_limited BOOLEAN DEFAULT false,
  stock_quantity INTEGER,
  max_per_user INTEGER DEFAULT 1,
  available_from TIMESTAMP WITH TIME ZONE,
  available_until TIMESTAMP WITH TIME ZONE,
  min_level INTEGER DEFAULT 0,
  required_achievement_id UUID,
  metadata JSONB DEFAULT '{}',
  total_purchases INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Points transactions table
CREATE TABLE points_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type points_transaction_type NOT NULL,
  amount INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reference_type VARCHAR(50),
  reference_id UUID,
  description TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User purchases table
CREATE TABLE user_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reward_id UUID NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,
  points_spent INTEGER NOT NULL,
  status purchase_status DEFAULT 'completed',
  expires_at TIMESTAMP WITH TIME ZONE,
  redeemed_at TIMESTAMP WITH TIME ZONE,
  redemption_code VARCHAR(50),
  refunded_at TIMESTAMP WITH TIME ZONE,
  refund_reason TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_user_reward_purchase UNIQUE (user_id, reward_id)
);

-- User inventory table
CREATE TABLE user_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reward_id UUID NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,
  purchase_id UUID REFERENCES user_purchases(id) ON DELETE SET NULL,
  is_equipped BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  uses_remaining INTEGER,
  expires_at TIMESTAMP WITH TIME ZONE,
  acquired_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  equipped_at TIMESTAMP WITH TIME ZONE,
  CONSTRAINT unique_user_inventory_item UNIQUE (user_id, reward_id)
);

-- Redemption codes table
CREATE TABLE redemption_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) UNIQUE NOT NULL,
  reward_id UUID REFERENCES rewards(id) ON DELETE CASCADE,
  points_amount INTEGER,
  max_redemptions INTEGER,
  redemptions_count INTEGER DEFAULT 0,
  max_per_user INTEGER DEFAULT 1,
  is_active BOOLEAN DEFAULT true,
  valid_from TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  valid_until TIMESTAMP WITH TIME ZONE,
  allowed_user_ids UUID[],
  min_level INTEGER DEFAULT 0,
  campaign_name VARCHAR(255),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Code redemptions table
CREATE TABLE code_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_id UUID NOT NULL REFERENCES redemption_codes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reward_id UUID REFERENCES rewards(id) ON DELETE SET NULL,
  points_received INTEGER,
  redeemed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_code_user_redemption UNIQUE (code_id, user_id)
);

-- Daily rewards table
CREATE TABLE daily_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_number INTEGER NOT NULL UNIQUE,
  points_reward INTEGER NOT NULL,
  bonus_reward_id UUID REFERENCES rewards(id) ON DELETE SET NULL,
  icon VARCHAR(100),
  description TEXT,
  streak_multiplier DECIMAL(3,2) DEFAULT 1.0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User daily claims table
CREATE TABLE user_daily_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL,
  points_claimed INTEGER NOT NULL,
  bonus_reward_id UUID REFERENCES rewards(id) ON DELETE SET NULL,
  current_streak INTEGER DEFAULT 1,
  claimed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_user_daily_claim UNIQUE (user_id, DATE(claimed_at))
);

-- Special offers table
CREATE TABLE special_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  banner_url TEXT,
  discount_percentage INTEGER CHECK (discount_percentage >= 0 AND discount_percentage <= 100),
  bonus_points INTEGER,
  reward_ids UUID[],
  category_ids UUID[],
  is_active BOOLEAN DEFAULT true,
  starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
  ends_at TIMESTAMP WITH TIME ZONE NOT NULL,
  max_redemptions INTEGER,
  redemptions_count INTEGER DEFAULT 0,
  min_level INTEGER DEFAULT 0,
  target_user_ids UUID[],
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PART 12: SOCIAL TABLES
-- =====================================================

-- User social profiles table
CREATE TABLE user_social_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name VARCHAR(50),
  bio TEXT,
  avatar_frame VARCHAR(50),
  profile_theme VARCHAR(50),
  show_online_status BOOLEAN DEFAULT true,
  show_activity_feed BOOLEAN DEFAULT true,
  allow_friend_requests BOOLEAN DEFAULT true,
  allow_group_invites BOOLEAN DEFAULT true,
  show_leaderboard BOOLEAN DEFAULT true,
  friends_count INTEGER DEFAULT 0,
  groups_count INTEGER DEFAULT 0,
  last_online_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  online_status VARCHAR(20) DEFAULT 'offline',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Friendships table
CREATE TABLE friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  friend_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status friend_request_status DEFAULT 'pending',
  initiated_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  accepted_at TIMESTAMP WITH TIME ZONE,
  CONSTRAINT unique_friendship UNIQUE (user_id, friend_id),
  CONSTRAINT no_self_friendship CHECK (user_id != friend_id),
  CONSTRAINT ordered_users CHECK (user_id < friend_id)
);

-- User blocks table
CREATE TABLE user_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_block UNIQUE (blocker_id, blocked_id),
  CONSTRAINT no_self_block CHECK (blocker_id != blocked_id)
);

-- Study groups table
CREATE TABLE study_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  description TEXT,
  avatar_url TEXT,
  banner_url TEXT,
  visibility group_visibility DEFAULT 'public',
  max_members INTEGER DEFAULT 50,
  subject VARCHAR(100),
  grade_level VARCHAR(50),
  tags VARCHAR(50)[] DEFAULT '{}',
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  member_count INTEGER DEFAULT 1,
  post_count INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  is_verified BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Study group members table
CREATE TABLE study_group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role group_member_role DEFAULT 'member',
  is_muted BOOLEAN DEFAULT false,
  notifications_enabled BOOLEAN DEFAULT true,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_active_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_group_member UNIQUE (group_id, user_id)
);

-- Group invitations table
CREATE TABLE group_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  inviter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invitee_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  invite_code VARCHAR(20) UNIQUE,
  status VARCHAR(20) DEFAULT 'pending',
  max_uses INTEGER,
  use_count INTEGER DEFAULT 0,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  responded_at TIMESTAMP WITH TIME ZONE
);

-- Social activities table
CREATE TABLE social_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_type social_activity_type NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  reference_type VARCHAR(50),
  reference_id UUID,
  is_public BOOLEAN DEFAULT true,
  like_count INTEGER DEFAULT 0,
  comment_count INTEGER DEFAULT 0,
  share_count INTEGER DEFAULT 0,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Activity likes table
CREATE TABLE activity_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL REFERENCES social_activities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_activity_like UNIQUE (activity_id, user_id)
);

-- Activity comments table
CREATE TABLE activity_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL REFERENCES social_activities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  parent_id UUID REFERENCES activity_comments(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Leaderboards table
CREATE TABLE leaderboards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type leaderboard_type NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  scope VARCHAR(50) DEFAULT 'global',
  scope_id UUID,
  is_finalized BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_leaderboard UNIQUE (type, period_start, period_end, scope, scope_id)
);

-- Leaderboard entries table
CREATE TABLE leaderboard_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  leaderboard_id UUID NOT NULL REFERENCES leaderboards(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rank INTEGER NOT NULL,
  score NUMERIC NOT NULL,
  rank_change INTEGER,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_leaderboard_entry UNIQUE (leaderboard_id, user_id)
);

-- Social challenges table
CREATE TABLE social_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  challenge_type VARCHAR(50) NOT NULL,
  target_value NUMERIC NOT NULL,
  creator_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  opponent_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  points_wager INTEGER DEFAULT 0,
  reward_id UUID REFERENCES rewards(id) ON DELETE SET NULL,
  status VARCHAR(20) DEFAULT 'pending',
  winner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  creator_score NUMERIC DEFAULT 0,
  opponent_score NUMERIC DEFAULT 0,
  starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
  ends_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PART 13: LOCALIZATION TABLES
-- =====================================================

-- Reward category translations table
CREATE TABLE reward_category_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES reward_categories(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',
  name VARCHAR(100) NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_category_language UNIQUE (category_id, language)
);

-- Reward translations table
CREATE TABLE reward_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reward_id UUID NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',
  name VARCHAR(255) NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_reward_language UNIQUE (reward_id, language)
);

-- Daily reward translations table
CREATE TABLE daily_reward_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  daily_reward_id UUID NOT NULL REFERENCES daily_rewards(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',
  description TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_daily_reward_language UNIQUE (daily_reward_id, language)
);

-- FAQ translations table
CREATE TABLE faq_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faq_id UUID NOT NULL REFERENCES faq(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_faq_language UNIQUE (faq_id, language)
);

-- Help article translations table
CREATE TABLE help_article_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES help_articles(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',
  title VARCHAR(255) NOT NULL,
  summary TEXT,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_help_article_language UNIQUE (article_id, language)
);

-- Calendar event translations table
CREATE TABLE calendar_event_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',
  title VARCHAR(255) NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_calendar_event_language UNIQUE (event_id, language)
);
