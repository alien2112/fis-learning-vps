-- =====================================================
-- Migration 029: Scalability - Database-Level Broadcast Notification
-- Description: Replaces memory-intensive broadcast with efficient INSERT FROM SELECT
-- This prevents memory exhaustion at 50k+ users
-- Run this in Supabase SQL Editor
-- =====================================================

-- =====================================================
-- STEP 1: Create broadcast notification function
-- This function inserts notifications for all users in a single query
-- instead of loading all users into memory
-- =====================================================

CREATE OR REPLACE FUNCTION broadcast_notification(
  p_type notification_type,
  p_title VARCHAR(255),
  p_message TEXT,
  p_priority notification_priority DEFAULT 'normal',
  p_action_url VARCHAR(500) DEFAULT NULL,
  p_action_data JSONB DEFAULT '{}',
  p_metadata JSONB DEFAULT '{}',
  p_exclude_user_ids UUID[] DEFAULT ARRAY[]::UUID[],
  p_expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
)
RETURNS TABLE (
  total_users BIGINT,
  notifications_created BIGINT,
  execution_time_ms NUMERIC
) AS $$
DECLARE
  v_start_time TIMESTAMP;
  v_total_users BIGINT;
  v_created BIGINT;
BEGIN
  v_start_time := clock_timestamp();

  -- Get count of target users
  SELECT COUNT(*) INTO v_total_users
  FROM auth.users u
  WHERE NOT (u.id = ANY(p_exclude_user_ids));

  -- Insert notifications for all users in a single query
  -- This is O(1) memory vs O(n) memory for loading all users
  WITH inserted AS (
    INSERT INTO notifications (
      user_id,
      type,
      title,
      message,
      priority,
      action_url,
      action_data,
      metadata,
      expires_at,
      channels,
      delivered_channels,
      created_at,
      updated_at
    )
    SELECT
      u.id,
      p_type,
      p_title,
      p_message,
      p_priority,
      p_action_url,
      p_action_data,
      p_metadata,
      p_expires_at,
      ARRAY['in_app']::notification_channel[],
      ARRAY['in_app']::notification_channel[],
      NOW(),
      NOW()
    FROM auth.users u
    WHERE NOT (u.id = ANY(p_exclude_user_ids))
    RETURNING id
  )
  SELECT COUNT(*) INTO v_created FROM inserted;

  -- Return results
  RETURN QUERY SELECT
    v_total_users,
    v_created,
    EXTRACT(MILLISECONDS FROM (clock_timestamp() - v_start_time))::NUMERIC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- STEP 2: Create chunked broadcast for very large user bases
-- Uses batching to prevent long locks and allow progress tracking
-- =====================================================

CREATE OR REPLACE FUNCTION broadcast_notification_chunked(
  p_type notification_type,
  p_title VARCHAR(255),
  p_message TEXT,
  p_priority notification_priority DEFAULT 'normal',
  p_action_url VARCHAR(500) DEFAULT NULL,
  p_action_data JSONB DEFAULT '{}',
  p_metadata JSONB DEFAULT '{}',
  p_exclude_user_ids UUID[] DEFAULT ARRAY[]::UUID[],
  p_expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_chunk_size INTEGER DEFAULT 5000,
  p_delay_ms INTEGER DEFAULT 50
)
RETURNS TABLE (
  total_users BIGINT,
  notifications_created BIGINT,
  chunks_processed INTEGER,
  execution_time_ms NUMERIC
) AS $$
DECLARE
  v_start_time TIMESTAMP;
  v_total_users BIGINT;
  v_total_created BIGINT := 0;
  v_chunk_created BIGINT;
  v_chunks INTEGER := 0;
  v_offset INTEGER := 0;
BEGIN
  v_start_time := clock_timestamp();

  -- Get total count
  SELECT COUNT(*) INTO v_total_users
  FROM auth.users u
  WHERE NOT (u.id = ANY(p_exclude_user_ids));

  -- Process in chunks
  LOOP
    WITH target_users AS (
      SELECT u.id
      FROM auth.users u
      WHERE NOT (u.id = ANY(p_exclude_user_ids))
      ORDER BY u.id
      OFFSET v_offset
      LIMIT p_chunk_size
    ),
    inserted AS (
      INSERT INTO notifications (
        user_id,
        type,
        title,
        message,
        priority,
        action_url,
        action_data,
        metadata,
        expires_at,
        channels,
        delivered_channels,
        created_at,
        updated_at
      )
      SELECT
        tu.id,
        p_type,
        p_title,
        p_message,
        p_priority,
        p_action_url,
        p_action_data,
        p_metadata,
        p_expires_at,
        ARRAY['in_app']::notification_channel[],
        ARRAY['in_app']::notification_channel[],
        NOW(),
        NOW()
      FROM target_users tu
      RETURNING id
    )
    SELECT COUNT(*) INTO v_chunk_created FROM inserted;

    v_total_created := v_total_created + v_chunk_created;
    v_chunks := v_chunks + 1;
    v_offset := v_offset + p_chunk_size;

    -- Exit when no more users
    EXIT WHEN v_chunk_created < p_chunk_size;

    -- Small delay between chunks to prevent lock contention
    IF p_delay_ms > 0 THEN
      PERFORM pg_sleep(p_delay_ms / 1000.0);
    END IF;
  END LOOP;

  -- Return results
  RETURN QUERY SELECT
    v_total_users,
    v_total_created,
    v_chunks,
    EXTRACT(MILLISECONDS FROM (clock_timestamp() - v_start_time))::NUMERIC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- STEP 3: Create targeted broadcast for specific user groups
-- Useful for role-based or segment-based notifications
-- =====================================================

CREATE OR REPLACE FUNCTION broadcast_notification_to_role(
  p_role VARCHAR(50),
  p_type notification_type,
  p_title VARCHAR(255),
  p_message TEXT,
  p_priority notification_priority DEFAULT 'normal',
  p_action_url VARCHAR(500) DEFAULT NULL,
  p_action_data JSONB DEFAULT '{}',
  p_metadata JSONB DEFAULT '{}',
  p_expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
)
RETURNS TABLE (
  total_users BIGINT,
  notifications_created BIGINT,
  execution_time_ms NUMERIC
) AS $$
DECLARE
  v_start_time TIMESTAMP;
  v_total_users BIGINT;
  v_created BIGINT;
BEGIN
  v_start_time := clock_timestamp();

  -- Get count of target users
  SELECT COUNT(*) INTO v_total_users
  FROM users u
  WHERE u.role = p_role;

  -- Insert notifications for users with specific role
  WITH inserted AS (
    INSERT INTO notifications (
      user_id,
      type,
      title,
      message,
      priority,
      action_url,
      action_data,
      metadata,
      expires_at,
      channels,
      delivered_channels,
      created_at,
      updated_at
    )
    SELECT
      u.id,
      p_type,
      p_title,
      p_message,
      p_priority,
      p_action_url,
      p_action_data,
      p_metadata,
      p_expires_at,
      ARRAY['in_app']::notification_channel[],
      ARRAY['in_app']::notification_channel[],
      NOW(),
      NOW()
    FROM users u
    WHERE u.role = p_role
    RETURNING id
  )
  SELECT COUNT(*) INTO v_created FROM inserted;

  RETURN QUERY SELECT
    v_total_users,
    v_created,
    EXTRACT(MILLISECONDS FROM (clock_timestamp() - v_start_time))::NUMERIC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- STEP 4: Grant execute permissions
-- =====================================================

GRANT EXECUTE ON FUNCTION broadcast_notification TO service_role;
GRANT EXECUTE ON FUNCTION broadcast_notification_chunked TO service_role;
GRANT EXECUTE ON FUNCTION broadcast_notification_to_role TO service_role;

-- =====================================================
-- STEP 5: Add index for broadcast performance
-- =====================================================

-- Index for exclude list performance (if not exists)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE indexname = 'idx_notifications_broadcast_created'
  ) THEN
    CREATE INDEX idx_notifications_broadcast_created
    ON notifications(type, created_at DESC)
    WHERE type = 'system_announcement';
  END IF;
END $$;

-- =====================================================
-- DONE! Database-level broadcast notification ready
-- Usage:
--   SELECT * FROM broadcast_notification(
--     'system_announcement',
--     'Title',
--     'Message',
--     'normal',
--     NULL,
--     '{}',
--     '{}',
--     ARRAY[]::UUID[]
--   );
-- =====================================================
