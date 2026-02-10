-- =====================================================
-- FIS Learning - Scalability Indexes Migration
-- Description: Critical indexes for 10x-100x traffic scaling
-- Created: 2026-01-31
--
-- NOTE: This migration is FULLY defensive - checks both
-- table AND column existence before every index creation.
-- =====================================================

-- =====================================================
-- USERS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'users' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'role') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'created_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- MATERIALS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'materials' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_materials_user_id ON materials(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'created_at') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_materials_user_created ON materials(user_id, created_at DESC)';
      END IF;
    END IF;
  END IF;
END $$;

-- =====================================================
-- COURSES TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'courses' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'courses' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_courses_user_id ON courses(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'courses' AND column_name = 'is_archived') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_courses_user_archived ON courses(user_id, is_archived)';
      END IF;
    END IF;
  END IF;
END $$;

-- =====================================================
-- STUDY PLANS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'study_plans' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'study_plans' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_study_plans_user_id ON study_plans(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'study_plans' AND column_name = 'is_active') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_study_plans_user_active ON study_plans(user_id, is_active)';
      END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'study_plans' AND column_name = 'start_date')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'study_plans' AND column_name = 'end_date') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_study_plans_dates ON study_plans(start_date, end_date)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- STUDY TASKS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'study_tasks' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'study_tasks' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_study_tasks_user_id ON study_tasks(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'study_tasks' AND column_name = 'task_date') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_study_tasks_user_date ON study_tasks(user_id, task_date)';
      END IF;
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'study_tasks' AND column_name = 'status') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_study_tasks_user_status ON study_tasks(user_id, status)';
      END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'study_tasks' AND column_name = 'plan_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_study_tasks_plan_id ON study_tasks(plan_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'study_tasks' AND column_name = 'course_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_study_tasks_course_id ON study_tasks(course_id)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- QUIZZES TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'quizzes' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quizzes' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quizzes_user_id ON quizzes(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quizzes' AND column_name = 'status') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quizzes_user_status ON quizzes(user_id, status)';
      END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quizzes' AND column_name = 'course_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quizzes_course_id ON quizzes(course_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quizzes' AND column_name = 'status') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quizzes_status ON quizzes(status)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- QUESTIONS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'questions' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'questions' AND column_name = 'quiz_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_questions_quiz_id ON questions(quiz_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'questions' AND column_name = 'order_number') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_questions_quiz_order ON questions(quiz_id, order_number)';
      END IF;
    END IF;
  END IF;
END $$;

-- =====================================================
-- QUESTION OPTIONS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'question_options' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'question_options' AND column_name = 'question_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_question_options_question_id ON question_options(question_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'question_options' AND column_name = 'order_number') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_question_options_order ON question_options(question_id, order_number)';
      END IF;
    END IF;
  END IF;
END $$;

-- =====================================================
-- QUIZ ATTEMPTS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'quiz_attempts' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_id ON quiz_attempts(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'quiz_id') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_quiz ON quiz_attempts(user_id, quiz_id)';
      END IF;
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'created_at') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_created ON quiz_attempts(user_id, created_at DESC)';
      END IF;
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'status') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_status ON quiz_attempts(user_id, status)';
      END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'quiz_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz_id ON quiz_attempts(quiz_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'created_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quiz_attempts_created_at ON quiz_attempts(created_at DESC)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- QUIZ ANSWERS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'quiz_answers' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_answers' AND column_name = 'attempt_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quiz_answers_attempt_id ON quiz_answers(attempt_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_answers' AND column_name = 'question_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_quiz_answers_question_id ON quiz_answers(question_id)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- USER POINTS TRANSACTIONS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_points_transactions' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_points_transactions' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_points_tx_user_id ON user_points_transactions(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_points_transactions' AND column_name = 'created_at') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_points_tx_user_created ON user_points_transactions(user_id, created_at DESC)';
      END IF;
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_points_transactions' AND column_name = 'transaction_type') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_points_tx_user_type ON user_points_transactions(user_id, transaction_type)';
      END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_points_transactions' AND column_name = 'created_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_points_tx_created ON user_points_transactions(created_at DESC)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- USER STREAKS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_streaks' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_streaks' AND column_name = 'current_streak') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_streaks_current ON user_streaks(current_streak DESC)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_streaks' AND column_name = 'longest_streak') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_streaks_longest ON user_streaks(longest_streak DESC)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_streaks' AND column_name = 'total_points_earned') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_streaks_points ON user_streaks(total_points_earned DESC)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_streaks' AND column_name = 'level') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_streaks_level ON user_streaks(level DESC)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- USER ACHIEVEMENTS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_achievements' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_achievements' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_achievements_user_id ON user_achievements(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_achievements' AND column_name = 'unlocked_at') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_achievements_unlocked ON user_achievements(user_id, unlocked_at DESC)';
      END IF;
    END IF;
  END IF;
END $$;

-- =====================================================
-- AI REQUESTS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ai_requests' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_requests_user_id ON ai_requests(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'request_type') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_requests_user_type ON ai_requests(user_id, request_type)';
      END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'created_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_requests_created ON ai_requests(created_at DESC)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_requests' AND column_name = 'status') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_requests_status ON ai_requests(status)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- AI CONVERSATIONS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ai_conversations' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_conversations' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_id ON ai_conversations(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_conversations' AND column_name = 'updated_at') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_conversations_updated ON ai_conversations(user_id, updated_at DESC)';
      END IF;
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_conversations' AND column_name = 'is_archived') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_archived ON ai_conversations(user_id, is_archived)';
      END IF;
    END IF;
  END IF;
END $$;

-- =====================================================
-- AI CONVERSATION MESSAGES TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ai_conversation_messages' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_conversation_messages' AND column_name = 'conversation_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation ON ai_conversation_messages(conversation_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_conversation_messages' AND column_name = 'created_at') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_messages_conv_created ON ai_conversation_messages(conversation_id, created_at)';
      END IF;
    END IF;
  END IF;
END $$;

-- =====================================================
-- AI SUMMARIES TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ai_summaries' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_summaries' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_summaries_user_id ON ai_summaries(user_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_summaries' AND column_name = 'material_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ai_summaries_material ON ai_summaries(material_id)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- PARENT LINK REQUESTS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'parent_link_requests' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_link_requests' AND column_name = 'parent_user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_parent_requests_parent ON parent_link_requests(parent_user_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_link_requests' AND column_name = 'student_user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_parent_requests_student ON parent_link_requests(student_user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_link_requests' AND column_name = 'status') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_parent_requests_student_status ON parent_link_requests(student_user_id, status)';
      END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_link_requests' AND column_name = 'status') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_parent_requests_status ON parent_link_requests(status)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- PARENT LINKS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'parent_links' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_links' AND column_name = 'parent_user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_parent_links_parent ON parent_links(parent_user_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_links' AND column_name = 'student_user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_parent_links_student ON parent_links(student_user_id)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- PARENT LINK AUDIT LOGS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'parent_link_audit_logs' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_link_audit_logs' AND column_name = 'actor_user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON parent_link_audit_logs(actor_user_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_link_audit_logs' AND column_name = 'created_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON parent_link_audit_logs(created_at DESC)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_link_audit_logs' AND column_name = 'parent_user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_audit_logs_parent ON parent_link_audit_logs(parent_user_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_link_audit_logs' AND column_name = 'student_user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_audit_logs_student ON parent_link_audit_logs(student_user_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'parent_link_audit_logs' AND column_name = 'action') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON parent_link_audit_logs(action)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- STUDENT LINK QR TOKENS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'student_link_qr_tokens' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'student_link_qr_tokens' AND column_name = 'student_user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_qr_tokens_student ON student_link_qr_tokens(student_user_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'student_link_qr_tokens' AND column_name = 'link_code_hash') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_qr_tokens_link_code_hash ON student_link_qr_tokens(link_code_hash) WHERE link_code_hash IS NOT NULL';
    END IF;
  END IF;
END $$;

-- =====================================================
-- NOTIFICATIONS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'notifications' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'notifications' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'notifications' AND column_name = 'created_at') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC)';
      END IF;
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'notifications' AND column_name = 'is_read') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read) WHERE is_read = false';
      END IF;
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'notifications' AND column_name = 'type') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_notifications_user_type ON notifications(user_id, type)';
      END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'notifications' AND column_name = 'type') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- CALENDAR EVENTS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'calendar_events' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'calendar_events' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_calendar_user_id ON calendar_events(user_id)';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'calendar_events' AND column_name = 'start_time') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_calendar_user_start ON calendar_events(user_id, start_time)';
      END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'calendar_events' AND column_name = 'event_type') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_calendar_type ON calendar_events(event_type)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'calendar_events' AND column_name = 'status') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_calendar_status ON calendar_events(status)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- USER SETTINGS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_settings' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_settings' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_settings_user ON user_settings(user_id)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- FEEDBACK TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'feedback' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'feedback' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_feedback_user ON feedback(user_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'feedback' AND column_name = 'status') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback(status)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'feedback' AND column_name = 'type') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_feedback_type ON feedback(type)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- LOGIN ATTEMPTS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'login_attempts' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'login_attempts' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_login_attempts_user ON login_attempts(user_id)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'login_attempts' AND column_name = 'created_at') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_login_attempts_created ON login_attempts(created_at DESC)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'login_attempts' AND column_name = 'ip_address') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON login_attempts(ip_address)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- ACCOUNT LOCKS TABLE
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'account_locks' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'account_locks' AND column_name = 'user_id') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_account_locks_user ON account_locks(user_id)';
    END IF;
  END IF;
END $$;

-- =====================================================
-- ANALYZE EXISTING TABLES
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
      'users', 'materials', 'courses', 'study_plans', 'study_tasks',
      'quizzes', 'questions', 'question_options', 'quiz_attempts', 'quiz_answers',
      'user_points_transactions', 'user_streaks', 'user_achievements',
      'ai_requests', 'ai_conversations', 'ai_conversation_messages', 'ai_summaries',
      'parent_link_requests', 'parent_links', 'parent_link_audit_logs',
      'student_link_qr_tokens', 'notifications', 'calendar_events',
      'user_settings', 'feedback', 'login_attempts', 'account_locks'
    )
  LOOP
    EXECUTE format('ANALYZE %I', tbl);
  END LOOP;
END $$;

-- =====================================================
-- DONE - Run this to verify indexes created:
-- SELECT tablename, indexname FROM pg_indexes
-- WHERE schemaname = 'public' ORDER BY tablename;
-- =====================================================
