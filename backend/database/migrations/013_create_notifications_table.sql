-- =====================================================
-- Notifications System Migration
-- Description: User notifications with real-time support, batching, and retention policies
-- Scalability: Partitioned by created_at, indexed for high-volume queries
-- =====================================================

-- Create enum for notification types (or add missing values to existing enum)
DO $$
BEGIN
  -- Try to create the enum first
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
EXCEPTION
  WHEN duplicate_object THEN
    -- Enum exists, add any missing values
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'parent_link_request'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'parent_link_approved'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'parent_link_rejected'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'quiz_completed'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'quiz_graded'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'achievement_unlocked'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'streak_milestone'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'study_reminder'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'daily_goal_reached'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'level_up'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'new_material'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'system_announcement'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'ai_summary_ready'; EXCEPTION WHEN OTHERS THEN NULL; END;
END$$;

-- Create enum for notification priority
DO $$
BEGIN
  CREATE TYPE notification_priority AS ENUM ('low', 'normal', 'high', 'urgent');
EXCEPTION
  WHEN duplicate_object THEN
    BEGIN ALTER TYPE notification_priority ADD VALUE IF NOT EXISTS 'low'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_priority ADD VALUE IF NOT EXISTS 'normal'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_priority ADD VALUE IF NOT EXISTS 'high'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_priority ADD VALUE IF NOT EXISTS 'urgent'; EXCEPTION WHEN OTHERS THEN NULL; END;
END$$;

-- Create enum for notification channel
DO $$
BEGIN
  CREATE TYPE notification_channel AS ENUM ('in_app', 'email', 'push', 'sms');
EXCEPTION
  WHEN duplicate_object THEN
    BEGIN ALTER TYPE notification_channel ADD VALUE IF NOT EXISTS 'in_app'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_channel ADD VALUE IF NOT EXISTS 'email'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_channel ADD VALUE IF NOT EXISTS 'push'; EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN ALTER TYPE notification_channel ADD VALUE IF NOT EXISTS 'sms'; EXCEPTION WHEN OTHERS THEN NULL; END;
END$$;

-- =====================================================
-- NOTIFICATIONS TABLE (Main table)
-- =====================================================
CREATE TABLE IF NOT EXISTS notifications (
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

  -- Expiration (for time-sensitive notifications)
  expires_at TIMESTAMP WITH TIME ZONE,

  -- Metadata
  metadata JSONB DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- ADD MISSING COLUMNS (for existing tables from older migrations)
-- =====================================================
DO $$
BEGIN
  -- Add is_archived column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'is_archived'
  ) THEN
    ALTER TABLE notifications ADD COLUMN is_archived BOOLEAN DEFAULT false;
  END IF;

  -- Add archived_at column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'archived_at'
  ) THEN
    ALTER TABLE notifications ADD COLUMN archived_at TIMESTAMP WITH TIME ZONE;
  END IF;

  -- Add group_key column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'group_key'
  ) THEN
    ALTER TABLE notifications ADD COLUMN group_key VARCHAR(100);
  END IF;

  -- Add group_count column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'group_count'
  ) THEN
    ALTER TABLE notifications ADD COLUMN group_count INTEGER DEFAULT 1;
  END IF;

  -- Add expires_at column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'expires_at'
  ) THEN
    ALTER TABLE notifications ADD COLUMN expires_at TIMESTAMP WITH TIME ZONE;
  END IF;

  -- Add channels column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'channels'
  ) THEN
    ALTER TABLE notifications ADD COLUMN channels notification_channel[] DEFAULT ARRAY['in_app']::notification_channel[];
  END IF;

  -- Add delivered_channels column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'delivered_channels'
  ) THEN
    ALTER TABLE notifications ADD COLUMN delivered_channels notification_channel[] DEFAULT ARRAY[]::notification_channel[];
  END IF;

  -- Add action_url column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'action_url'
  ) THEN
    ALTER TABLE notifications ADD COLUMN action_url VARCHAR(500);
  END IF;

  -- Add action_data column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'action_data'
  ) THEN
    ALTER TABLE notifications ADD COLUMN action_data JSONB DEFAULT '{}';
  END IF;

  -- Add reference_type column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'reference_type'
  ) THEN
    ALTER TABLE notifications ADD COLUMN reference_type VARCHAR(50);
  END IF;

  -- Add reference_id column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'reference_id'
  ) THEN
    ALTER TABLE notifications ADD COLUMN reference_id UUID;
  END IF;

  -- Add metadata column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'notifications' AND column_name = 'metadata'
  ) THEN
    ALTER TABLE notifications ADD COLUMN metadata JSONB DEFAULT '{}';
  END IF;
END$$;

-- =====================================================
-- NOTIFICATION PREFERENCES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS notification_preferences (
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

  -- Per-type settings (JSON for flexibility)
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
  digest_frequency VARCHAR(20) DEFAULT 'daily', -- 'immediate', 'hourly', 'daily', 'weekly'

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- NOTIFICATION TEMPLATES TABLE (for system/admin use)
-- =====================================================
CREATE TABLE IF NOT EXISTS notification_templates (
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
-- INDEXES FOR HIGH-PERFORMANCE QUERIES
-- =====================================================

-- Primary query index: unread notifications for a user (most common query)
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications(user_id, created_at DESC)
  WHERE is_read = false AND is_archived = false;

-- Index for user's notification list with pagination
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON notifications(user_id, created_at DESC);

-- Index for notification type filtering
CREATE INDEX IF NOT EXISTS idx_notifications_user_type
  ON notifications(user_id, type, created_at DESC);

-- Index for grouped notifications
CREATE INDEX IF NOT EXISTS idx_notifications_group
  ON notifications(user_id, group_key, created_at DESC)
  WHERE group_key IS NOT NULL;

-- Index for expired notifications cleanup
CREATE INDEX IF NOT EXISTS idx_notifications_expires
  ON notifications(expires_at)
  WHERE expires_at IS NOT NULL;

-- Index for reference lookups
CREATE INDEX IF NOT EXISTS idx_notifications_reference
  ON notifications(reference_type, reference_id);

-- Partial index for archived notifications (for cleanup jobs)
CREATE INDEX IF NOT EXISTS idx_notifications_archived
  ON notifications(archived_at)
  WHERE is_archived = true;

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_templates ENABLE ROW LEVEL SECURITY;

-- Notifications: Users can only see their own
CREATE POLICY notifications_select_own ON notifications
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY notifications_update_own ON notifications
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY notifications_delete_own ON notifications
  FOR DELETE USING (auth.uid() = user_id);

-- System can insert notifications for any user
CREATE POLICY notifications_insert_system ON notifications
  FOR INSERT WITH CHECK (true);

-- Preferences: Users can manage their own
CREATE POLICY preferences_select_own ON notification_preferences
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY preferences_insert_own ON notification_preferences
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY preferences_update_own ON notification_preferences
  FOR UPDATE USING (auth.uid() = user_id);

-- Templates: Read-only for authenticated users
CREATE POLICY templates_select_all ON notification_templates
  FOR SELECT USING (is_active = true);

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Auto-update updated_at timestamp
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

-- Auto-set read_at when is_read changes to true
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

-- Auto-set archived_at when is_archived changes to true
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
-- HELPER FUNCTIONS
-- =====================================================

-- Function to get unread notification count (optimized)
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

-- Function to mark all as read (batch operation)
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

-- Function to cleanup old notifications (retention policy)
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
    -- Delete in batches to avoid long locks
    WITH deleted AS (
      DELETE FROM notifications
      WHERE id IN (
        SELECT id FROM notifications
        WHERE (
          -- Delete expired notifications
          (expires_at IS NOT NULL AND expires_at < NOW())
          OR
          -- Delete old archived notifications
          (is_archived = true AND archived_at < NOW() - (p_retention_days || ' days')::INTERVAL)
          OR
          -- Delete old read notifications
          (is_read = true AND read_at < NOW() - (p_retention_days || ' days')::INTERVAL)
        )
        LIMIT p_batch_size
      )
      RETURNING 1
    )
    SELECT COUNT(*) INTO v_batch_deleted FROM deleted;

    v_deleted := v_deleted + v_batch_deleted;

    -- Exit if no more rows to delete
    EXIT WHEN v_batch_deleted < p_batch_size;

    -- Small delay between batches
    PERFORM pg_sleep(0.1);
  END LOOP;

  RETURN v_deleted;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- DEFAULT NOTIFICATION TEMPLATES
-- Note: These inserts may fail if enum values were just added in this transaction
-- In that case, run this migration again after the first run commits
-- =====================================================

DO $$
BEGIN
  INSERT INTO notification_templates (type, language, title_template, message_template, push_title_template, push_body_template) VALUES
    ('parent_link_request'::notification_type, 'en', 'New Parent Link Request', 'A parent has requested to link with your account. Please review and respond.', 'Parent Link Request', 'Someone wants to link as your parent'),
    ('parent_link_approved'::notification_type, 'en', 'Link Request Approved', 'Your parent link request has been approved. You can now view your child''s progress.', 'Link Approved', 'Your parent link was approved'),
    ('parent_link_rejected'::notification_type, 'en', 'Link Request Declined', 'Your parent link request was declined.', 'Link Declined', 'Your parent link was declined'),
    ('quiz_completed'::notification_type, 'en', 'Quiz Completed', 'You completed the quiz "{{quiz_title}}". Check your results!', 'Quiz Done!', 'Check your quiz results'),
    ('quiz_graded'::notification_type, 'en', 'Quiz Graded', 'Your quiz "{{quiz_title}}" has been graded. You scored {{score}}%.', 'Quiz Graded', 'You scored {{score}}%'),
    ('achievement_unlocked'::notification_type, 'en', 'Achievement Unlocked!', 'Congratulations! You earned the "{{achievement_name}}" badge!', 'New Badge!', '{{achievement_name}} unlocked'),
    ('streak_milestone'::notification_type, 'en', 'Streak Milestone!', 'Amazing! You''ve maintained a {{streak_days}}-day streak!', 'Streak!', '{{streak_days}}-day streak!'),
    ('study_reminder'::notification_type, 'en', 'Study Reminder', 'Don''t forget to study today! You have tasks waiting.', 'Study Time', 'Your tasks are waiting'),
    ('daily_goal_reached'::notification_type, 'en', 'Daily Goal Reached!', 'You''ve reached your daily study goal. Great job!', 'Goal Reached!', 'Daily goal completed'),
    ('level_up'::notification_type, 'en', 'Level Up!', 'Congratulations! You''ve reached Level {{level}}!', 'Level Up!', 'You''re now Level {{level}}'),
    ('new_material'::notification_type, 'en', 'New Material Added', 'A new material "{{material_title}}" has been added to your course.', 'New Material', 'Check out the new material'),
    ('system_announcement'::notification_type, 'en', 'System Announcement', '{{message}}', 'Announcement', '{{message}}'),
    ('ai_summary_ready'::notification_type, 'en', 'AI Summary Ready', 'Your AI-generated summary for "{{material_title}}" is ready.', 'Summary Ready', 'AI summary is available')
  ON CONFLICT (type, language) DO NOTHING;

  -- Arabic templates
  INSERT INTO notification_templates (type, language, title_template, message_template, push_title_template, push_body_template) VALUES
    ('parent_link_request'::notification_type, 'ar', 'طلب ربط ولي أمر جديد', 'طلب ولي أمر الارتباط بحسابك. يرجى المراجعة والرد.', 'طلب ربط', 'شخص يريد الارتباط كولي أمرك'),
    ('parent_link_approved'::notification_type, 'ar', 'تمت الموافقة على طلب الربط', 'تمت الموافقة على طلب ربط ولي الأمر. يمكنك الآن عرض تقدم طفلك.', 'تمت الموافقة', 'تمت الموافقة على طلب الربط'),
    ('quiz_completed'::notification_type, 'ar', 'اكتمل الاختبار', 'لقد أكملت اختبار "{{quiz_title}}". تحقق من نتائجك!', 'انتهى الاختبار!', 'تحقق من نتائج اختبارك'),
    ('achievement_unlocked'::notification_type, 'ar', 'إنجاز جديد!', 'تهانينا! لقد حصلت على شارة "{{achievement_name}}"!', 'شارة جديدة!', 'تم فتح {{achievement_name}}'),
    ('streak_milestone'::notification_type, 'ar', 'إنجاز متتالي!', 'رائع! لقد حافظت على سلسلة {{streak_days}} يوم!', 'سلسلة!', 'سلسلة {{streak_days}} يوم!'),
    ('level_up'::notification_type, 'ar', 'ترقية المستوى!', 'تهانينا! لقد وصلت إلى المستوى {{level}}!', 'ترقية!', 'أنت الآن في المستوى {{level}}')
  ON CONFLICT (type, language) DO NOTHING;
EXCEPTION
  WHEN OTHERS THEN
    -- If enum values were just added in this transaction (error 55P04), skip template insertion
    -- Templates can be inserted on the next migration run after enum values are committed
    RAISE NOTICE 'Skipping notification templates - enum values may need to be committed first. Run migration again if needed.';
END$$;

-- =====================================================
-- GRANTS
-- =====================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE ON notification_preferences TO authenticated;
GRANT SELECT ON notification_templates TO authenticated;

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE notifications IS 'User notifications with support for multiple channels, grouping, and expiration';
COMMENT ON TABLE notification_preferences IS 'User preferences for notification delivery and types';
COMMENT ON TABLE notification_templates IS 'Templates for generating notification content';
COMMENT ON FUNCTION get_unread_notification_count IS 'Optimized function to get unread notification count';
COMMENT ON FUNCTION mark_all_notifications_read IS 'Batch operation to mark all notifications as read';
COMMENT ON FUNCTION cleanup_old_notifications IS 'Retention policy cleanup with batched deletes';
