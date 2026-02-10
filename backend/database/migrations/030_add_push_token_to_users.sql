-- =====================================================
-- Migration: Add push_token to users table
-- Purpose: Store latest FCM push token directly on users table
--          for efficient access when sending notifications
-- =====================================================

-- Add push_token column to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS push_token TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS push_token_updated_at TIMESTAMP WITH TIME ZONE;

-- Index for quickly finding users with active push tokens
CREATE INDEX IF NOT EXISTS idx_users_push_token
  ON users(push_token)
  WHERE push_token IS NOT NULL;

-- Function to get all users with active push tokens (for broadcast)
CREATE OR REPLACE FUNCTION get_users_with_push_tokens(
  p_role VARCHAR DEFAULT NULL,
  p_exclude_user_ids UUID[] DEFAULT '{}'
)
RETURNS TABLE(user_id UUID, push_token TEXT, role VARCHAR) AS $$
BEGIN
  RETURN QUERY
  SELECT u.id, u.push_token, u.role::VARCHAR
  FROM users u
  WHERE u.push_token IS NOT NULL
    AND (p_role IS NULL OR u.role = p_role)
    AND u.id != ALL(p_exclude_user_ids);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get students with exams today (for exam reminder notifications)
CREATE OR REPLACE FUNCTION get_students_with_exams_today(
  p_timezone VARCHAR DEFAULT 'Africa/Cairo'
)
RETURNS TABLE(
  user_id UUID,
  push_token TEXT,
  event_title VARCHAR,
  event_start TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    ce.user_id,
    u.push_token,
    ce.title,
    ce.start_time
  FROM calendar_events ce
  JOIN users u ON u.id = ce.user_id
  WHERE ce.event_type = 'exam'
    AND ce.status = 'scheduled'
    AND u.push_token IS NOT NULL
    AND DATE(ce.start_time AT TIME ZONE p_timezone) = DATE(NOW() AT TIME ZONE p_timezone);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
