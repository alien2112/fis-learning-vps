-- =====================================================
-- Migration 033: Phase 3 Composite Indexes
-- Description: Additional indexes for global budget,
--   cost tracking, and IP-based rate limiting support.
--
-- Run this in Supabase SQL Editor
-- =====================================================

-- =====================================================
-- AI REQUESTS TABLE - Cost Tracking Indexes
-- For efficient cost aggregation queries
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ai_requests' AND table_schema = 'public') THEN
    -- For daily/monthly cost aggregation (Phase 3 budget tracking)
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'user_id')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'created_at')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'cost_usd') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_requests_user_cost_date ON ai_requests(user_id, created_at DESC) WHERE cost_usd IS NOT NULL';
    END IF;

    -- For global cost sum queries (Platform budget)
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'created_at')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'cost_usd') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_requests_date_cost ON ai_requests(created_at DESC, cost_usd) WHERE cost_usd IS NOT NULL';
    END IF;

    -- For rate limit queries (user + type + time)
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'user_id')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'request_type')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'created_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_requests_user_type_date ON ai_requests(user_id, request_type, created_at DESC)';
    END IF;

    -- For provider analytics
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'provider')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'created_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_requests_provider_date ON ai_requests(provider, created_at DESC)';
    END IF;

    -- For model performance tracking
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'model_name')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'created_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_requests_model_date ON ai_requests(model_name, created_at DESC)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- AI PLATFORM BUDGET TABLE - Indexes
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ai_platform_budget' AND table_schema = 'public') THEN
    -- Index for fast budget status queries
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_platform_budget' AND column_name = 'is_paused') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_platform_budget_status ON ai_platform_budget(is_paused)';
    END IF;

    -- Index for reset scheduling
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_platform_budget' AND column_name = 'daily_reset_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_platform_budget_daily_reset ON ai_platform_budget(daily_reset_at)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- NOTIFICATIONS TABLE - Additional Indexes
-- For efficient notification queries
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'notifications' AND table_schema = 'public') THEN
    -- For priority-based queries
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'notifications' AND column_name = 'user_id')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'notifications' AND column_name = 'priority')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'notifications' AND column_name = 'created_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_notifications_user_priority ON notifications(user_id, priority DESC, created_at DESC)';
    END IF;

    -- For expiring notifications cleanup
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'notifications' AND column_name = 'expires_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_notifications_expires ON notifications(expires_at) WHERE expires_at IS NOT NULL';
    END IF;
  END IF;
END $$;

-- =====================================================
-- QUIZ ATTEMPTS TABLE - Performance Indexes
-- For leaderboard and analytics
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'quiz_attempts' AND table_schema = 'public') THEN
    -- For leaderboard queries (score ranking)
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'quiz_id')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'score')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'status') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz_score ON quiz_attempts(quiz_id, score DESC) WHERE status = ''completed''';
    END IF;

    -- For time-based leaderboards
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'quiz_id')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'completed_at')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'score') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz_completed ON quiz_attempts(quiz_id, completed_at DESC, score DESC) WHERE completed_at IS NOT NULL';
    END IF;
  END IF;
END $$;

-- =====================================================
-- USER STREAKS TABLE - Leaderboard Indexes
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_streaks' AND table_schema = 'public') THEN
    -- Composite index for multi-column leaderboard queries
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_streaks' AND column_name = 'total_points_earned')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_streaks' AND column_name = 'level')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_streaks' AND column_name = 'current_streak') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_streaks_leaderboard ON user_streaks(total_points_earned DESC, level DESC, current_streak DESC)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- PARENT LINKS TABLE - Active Link Queries
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'parent_links' AND table_schema = 'public') THEN
    -- For active links queries
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_links' AND column_name = 'parent_user_id')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_links' AND column_name = 'is_active') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_parent_links_parent_active ON parent_links(parent_user_id) WHERE is_active = true';
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_links' AND column_name = 'student_user_id')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_links' AND column_name = 'is_active') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_parent_links_student_active ON parent_links(student_user_id) WHERE is_active = true';
    END IF;
  END IF;
END $$;

-- =====================================================
-- LOGIN ATTEMPTS TABLE - Security Indexes
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'login_attempts' AND table_schema = 'public') THEN
    -- For IP-based rate limiting and security analysis
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'login_attempts' AND column_name = 'ip_address')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'login_attempts' AND column_name = 'created_at')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'login_attempts' AND column_name = 'success') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_time ON login_attempts(ip_address, created_at DESC)';
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_failed ON login_attempts(ip_address, created_at DESC) WHERE success = false';
    END IF;
  END IF;
END $$;

-- =====================================================
-- ANALYZE UPDATED TABLES
-- =====================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public'
    AND table_type = 'BASE TABLE'
    AND table_name IN (
      'ai_requests', 'ai_platform_budget', 'notifications',
      'quiz_attempts', 'user_streaks', 'parent_links', 'login_attempts'
    )
  LOOP
    EXECUTE format('ANALYZE %I', tbl);
  END LOOP;
END $$;

-- =====================================================
-- DONE!
-- Verify with: SELECT tablename, indexname FROM pg_indexes
--              WHERE schemaname = 'public' ORDER BY tablename;
-- =====================================================
