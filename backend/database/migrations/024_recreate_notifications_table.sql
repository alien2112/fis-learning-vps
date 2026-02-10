-- =====================================================
-- Migration 024: Recreate Notifications Table
-- Description: Drops and recreates notifications system with all required columns
-- Run this in Supabase SQL Editor
-- =====================================================

-- =====================================================
-- STEP 1: DROP EXISTING TABLES AND DEPENDENCIES
-- =====================================================

-- Drop triggers first
DROP TRIGGER IF EXISTS notification_archived_at_trigger ON notifications;
DROP TRIGGER IF EXISTS notification_read_at_trigger ON notifications;
DROP TRIGGER IF EXISTS notifications_updated_at_trigger ON notifications;
DROP TRIGGER IF EXISTS notification_preferences_updated_at_trigger ON notification_preferences;

-- Drop functions
DROP FUNCTION IF EXISTS cleanup_old_notifications(INTEGER, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS mark_all_notifications_read(UUID) CASCADE;
DROP FUNCTION IF EXISTS get_unread_notification_count(UUID) CASCADE;
DROP FUNCTION IF EXISTS set_notification_archived_at() CASCADE;
DROP FUNCTION IF EXISTS set_notification_read_at() CASCADE;
DROP FUNCTION IF EXISTS update_notifications_updated_at() CASCADE;

-- Drop tables (in order)
DROP TABLE IF EXISTS notification_templates CASCADE;
DROP TABLE IF EXISTS notification_preferences CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;

-- Drop enums (if they exist, recreate them)
DROP TYPE IF EXISTS notification_channel CASCADE;
DROP TYPE IF EXISTS notification_priority CASCADE;
DROP TYPE IF EXISTS notification_type CASCADE;

-- =====================================================
-- STEP 2: CREATE ENUMS
-- =====================================================

CREATE TYPE notification_type AS ENUM (
  'parent_link_request',
  'parent_link_approved',
  'parent_link_rejected',
  'quiz_completed',
  'quiz_graded',
  'achievement_unlocked',
  'streak_milestone',
  'study_reminder',
  'daily_goal_reached',
  'level_up',
  'new_material',
  'system_announcement',
  'ai_summary_ready'
);

CREATE TYPE notification_priority AS ENUM ('low', 'normal', 'high', 'urgent');

CREATE TYPE notification_channel AS ENUM ('in_app', 'email', 'push', 'sms');

-- =====================================================
-- STEP 3: CREATE NOTIFICATIONS TABLE
-- =====================================================

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Notification content
  type notification_type NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  priority notification_priority DEFAULT 'normal',

  -- Action/navigation data
  action_url VARCHAR(500),
  action_data JSONB DEFAULT '{}',

  -- Reference to related entity
  reference_type VARCHAR(50),
  reference_id UUID,

  -- Status tracking
  is_read BOOLEAN DEFAULT false,
  read_at TIMESTAMP WITH TIME ZONE,
  is_archived BOOLEAN DEFAULT false,
  archived_at TIMESTAMP WITH TIME ZONE,

  -- Delivery tracking
  channels notification_channel[] DEFAULT ARRAY['in_app']::notification_channel[],
  delivered_channels notification_channel[] DEFAULT ARRAY[]::notification_channel[],

  -- Grouping for batched notifications
  group_key VARCHAR(100),
  group_count INTEGER DEFAULT 1,

  -- Expiration
  expires_at TIMESTAMP WITH TIME ZONE,

  -- Metadata
  metadata JSONB DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- STEP 4: CREATE NOTIFICATION PREFERENCES TABLE
-- =====================================================

CREATE TABLE notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Global settings
  notifications_enabled BOOLEAN DEFAULT true,
  email_enabled BOOLEAN DEFAULT true,
  push_enabled BOOLEAN DEFAULT true,

  -- Quiet hours
  quiet_hours_enabled BOOLEAN DEFAULT false,
  quiet_hours_start TIME DEFAULT '22:00',
  quiet_hours_end TIME DEFAULT '07:00',
  timezone VARCHAR(50) DEFAULT 'UTC',

  -- Per-type settings
  type_settings JSONB DEFAULT '{
    "parent_link_request": {"in_app": true, "email": true, "push": true},
    "parent_link_approved": {"in_app": true, "email": true, "push": true},
    "parent_link_rejected": {"in_app": true, "email": true, "push": false},
    "quiz_completed": {"in_app": true, "email": false, "push": false},
    "quiz_graded": {"in_app": true, "email": true, "push": true},
    "achievement_unlocked": {"in_app": true, "email": false, "push": true},
    "streak_milestone": {"in_app": true, "email": false, "push": true},
    "study_reminder": {"in_app": true, "email": false, "push": true},
    "daily_goal_reached": {"in_app": true, "email": false, "push": false},
    "level_up": {"in_app": true, "email": false, "push": true},
    "new_material": {"in_app": true, "email": false, "push": false},
    "system_announcement": {"in_app": true, "email": true, "push": false},
    "ai_summary_ready": {"in_app": true, "email": false, "push": false}
  }'::jsonb,

  -- Frequency settings
  digest_enabled BOOLEAN DEFAULT false,
  digest_frequency VARCHAR(20) DEFAULT 'daily',

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- STEP 5: CREATE NOTIFICATION TEMPLATES TABLE
-- =====================================================

CREATE TABLE notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type notification_type NOT NULL,
  language VARCHAR(10) DEFAULT 'en',

  -- Template content
  title_template VARCHAR(255) NOT NULL,
  message_template TEXT NOT NULL,

  -- Channel-specific templates
  email_subject_template VARCHAR(255),
  email_body_template TEXT,
  push_title_template VARCHAR(100),
  push_body_template VARCHAR(255),

  -- Status
  is_active BOOLEAN DEFAULT true,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT unique_template_type_lang UNIQUE (type, language)
);

-- =====================================================
-- STEP 6: CREATE INDEXES
-- =====================================================

CREATE INDEX idx_notifications_user_unread
  ON notifications(user_id, created_at DESC)
  WHERE is_read = false AND is_archived = false;

CREATE INDEX idx_notifications_user_created
  ON notifications(user_id, created_at DESC);

CREATE INDEX idx_notifications_user_type
  ON notifications(user_id, type, created_at DESC);

CREATE INDEX idx_notifications_group
  ON notifications(user_id, group_key, created_at DESC)
  WHERE group_key IS NOT NULL;

CREATE INDEX idx_notifications_expires
  ON notifications(expires_at)
  WHERE expires_at IS NOT NULL;

CREATE INDEX idx_notifications_reference
  ON notifications(reference_type, reference_id);

CREATE INDEX idx_notifications_archived
  ON notifications(archived_at)
  WHERE is_archived = true;

-- =====================================================
-- STEP 7: ENABLE ROW LEVEL SECURITY
-- =====================================================

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_templates ENABLE ROW LEVEL SECURITY;

-- Notifications policies
CREATE POLICY notifications_select_own ON notifications
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY notifications_update_own ON notifications
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY notifications_delete_own ON notifications
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY notifications_insert_system ON notifications
  FOR INSERT WITH CHECK (true);

-- Preferences policies
CREATE POLICY preferences_select_own ON notification_preferences
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY preferences_insert_own ON notification_preferences
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY preferences_update_own ON notification_preferences
  FOR UPDATE USING (auth.uid() = user_id);

-- Templates policy
CREATE POLICY templates_select_all ON notification_templates
  FOR SELECT USING (is_active = true);

-- =====================================================
-- STEP 8: CREATE TRIGGERS
-- =====================================================

CREATE OR REPLACE FUNCTION update_notifications_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER notifications_updated_at_trigger
  BEFORE UPDATE ON notifications
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

CREATE TRIGGER notification_preferences_updated_at_trigger
  BEFORE UPDATE ON notification_preferences
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

CREATE OR REPLACE FUNCTION set_notification_read_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_read = true AND OLD.is_read = false THEN
    NEW.read_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER notification_read_at_trigger
  BEFORE UPDATE ON notifications
  FOR EACH ROW
  EXECUTE FUNCTION set_notification_read_at();

CREATE OR REPLACE FUNCTION set_notification_archived_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_archived = true AND OLD.is_archived = false THEN
    NEW.archived_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER notification_archived_at_trigger
  BEFORE UPDATE ON notifications
  FOR EACH ROW
  EXECUTE FUNCTION set_notification_archived_at();

-- =====================================================
-- STEP 9: CREATE HELPER FUNCTIONS
-- =====================================================

CREATE OR REPLACE FUNCTION get_unread_notification_count(p_user_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*)::INTEGER INTO v_count
  FROM notifications
  WHERE user_id = p_user_id
    AND is_read = false
    AND is_archived = false
    AND (expires_at IS NULL OR expires_at > NOW());
  RETURN v_count;
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION mark_all_notifications_read(p_user_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  UPDATE notifications
  SET is_read = true, read_at = NOW(), updated_at = NOW()
  WHERE user_id = p_user_id
    AND is_read = false
    AND is_archived = false;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION cleanup_old_notifications(
  p_retention_days INTEGER DEFAULT 90,
  p_batch_size INTEGER DEFAULT 1000
)
RETURNS INTEGER AS $$
DECLARE
  v_deleted INTEGER := 0;
  v_batch_deleted INTEGER;
BEGIN
  LOOP
    WITH deleted AS (
      DELETE FROM notifications
      WHERE id IN (
        SELECT id FROM notifications
        WHERE (
          (expires_at IS NOT NULL AND expires_at < NOW())
          OR (is_archived = true AND archived_at < NOW() - (p_retention_days || ' days')::INTERVAL)
          OR (is_read = true AND read_at < NOW() - (p_retention_days || ' days')::INTERVAL)
        )
        LIMIT p_batch_size
      )
      RETURNING 1
    )
    SELECT COUNT(*) INTO v_batch_deleted FROM deleted;
    v_deleted := v_deleted + v_batch_deleted;
    EXIT WHEN v_batch_deleted < p_batch_size;
    PERFORM pg_sleep(0.1);
  END LOOP;
  RETURN v_deleted;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- STEP 10: INSERT DEFAULT TEMPLATES
-- =====================================================

INSERT INTO notification_templates (type, language, title_template, message_template, push_title_template, push_body_template) VALUES
  ('parent_link_request', 'en', 'New Parent Link Request', 'A parent has requested to link with your account.', 'Parent Link Request', 'Someone wants to link as your parent'),
  ('parent_link_approved', 'en', 'Link Request Approved', 'Your parent link request has been approved.', 'Link Approved', 'Your parent link was approved'),
  ('parent_link_rejected', 'en', 'Link Request Declined', 'Your parent link request was declined.', 'Link Declined', 'Your parent link was declined'),
  ('quiz_completed', 'en', 'Quiz Completed', 'You completed the quiz. Check your results!', 'Quiz Done!', 'Check your quiz results'),
  ('quiz_graded', 'en', 'Quiz Graded', 'Your quiz has been graded.', 'Quiz Graded', 'Check your score'),
  ('achievement_unlocked', 'en', 'Achievement Unlocked!', 'Congratulations! You earned a new badge!', 'New Badge!', 'Achievement unlocked'),
  ('streak_milestone', 'en', 'Streak Milestone!', 'Amazing streak! Keep it up!', 'Streak!', 'Great streak!'),
  ('study_reminder', 'en', 'Study Reminder', 'Time to study! Your tasks are waiting.', 'Study Time', 'Your tasks are waiting'),
  ('daily_goal_reached', 'en', 'Daily Goal Reached!', 'You reached your daily study goal!', 'Goal Reached!', 'Daily goal completed'),
  ('level_up', 'en', 'Level Up!', 'Congratulations! You leveled up!', 'Level Up!', 'You leveled up!'),
  ('new_material', 'en', 'New Material Added', 'New study material has been added.', 'New Material', 'Check out the new material'),
  ('system_announcement', 'en', 'System Announcement', 'Important announcement from FIS Learning.', 'Announcement', 'New announcement'),
  ('ai_summary_ready', 'en', 'AI Summary Ready', 'Your AI-generated summary is ready.', 'Summary Ready', 'AI summary available')
ON CONFLICT (type, language) DO NOTHING;

-- Arabic templates
INSERT INTO notification_templates (type, language, title_template, message_template, push_title_template, push_body_template) VALUES
  ('parent_link_request', 'ar', 'طلب ربط ولي أمر جديد', 'طلب ولي أمر الارتباط بحسابك.', 'طلب ربط', 'شخص يريد الارتباط كولي أمرك'),
  ('parent_link_approved', 'ar', 'تمت الموافقة على طلب الربط', 'تمت الموافقة على طلب ربط ولي الأمر.', 'تمت الموافقة', 'تمت الموافقة على طلب الربط'),
  ('quiz_completed', 'ar', 'اكتمل الاختبار', 'لقد أكملت الاختبار. تحقق من نتائجك!', 'انتهى الاختبار!', 'تحقق من نتائج اختبارك'),
  ('achievement_unlocked', 'ar', 'إنجاز جديد!', 'تهانينا! لقد حصلت على شارة جديدة!', 'شارة جديدة!', 'تم فتح إنجاز'),
  ('streak_milestone', 'ar', 'إنجاز متتالي!', 'سلسلة رائعة! استمر!', 'سلسلة!', 'سلسلة رائعة!'),
  ('level_up', 'ar', 'ترقية المستوى!', 'تهانينا! لقد ترقيت!', 'ترقية!', 'لقد ترقيت!'),
  ('system_announcement', 'ar', 'إعلان النظام', 'إعلان مهم من FIS Learning.', 'إعلان', 'إعلان جديد')
ON CONFLICT (type, language) DO NOTHING;

-- =====================================================
-- STEP 11: GRANT PERMISSIONS
-- =====================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE ON notification_preferences TO authenticated;
GRANT SELECT ON notification_templates TO authenticated;

-- =====================================================
-- DONE! Notifications table recreated with all columns
-- =====================================================
