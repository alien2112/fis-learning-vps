-- =====================================================
-- Migration 030: ai_requests Table Archival
-- Description: Adds archive table and stored procedure
--   to move old ai_requests rows to cold storage.
--   Prevents unbounded table growth that degrades
--   cost-tracking queries.
--
-- Recommended cron: Daily, 30-day retention
--   SELECT archive_old_ai_requests(30, 5000);
--
-- Run this in Supabase SQL Editor
-- =====================================================

-- =====================================================
-- STEP 1: Create archive table (same schema as ai_requests)
-- =====================================================

CREATE TABLE IF NOT EXISTS ai_requests_archive (
  LIKE ai_requests INCLUDING ALL
);

-- Add comment for documentation
COMMENT ON TABLE ai_requests_archive IS 'Cold storage for ai_requests older than retention period. Same schema as ai_requests.';

-- =====================================================
-- STEP 2: Create archival stored procedure
-- Moves rows older than p_retention_days to archive
-- in batches of p_batch_size to avoid long locks
-- =====================================================

CREATE OR REPLACE FUNCTION archive_old_ai_requests(
  p_retention_days INTEGER DEFAULT 30,
  p_batch_size INTEGER DEFAULT 5000
)
RETURNS TABLE (
  rows_archived BIGINT,
  batches_processed INTEGER,
  execution_time_ms NUMERIC
) AS $$
DECLARE
  v_start_time TIMESTAMP;
  v_cutoff TIMESTAMP WITH TIME ZONE;
  v_total_archived BIGINT := 0;
  v_batch_count INTEGER := 0;
  v_batch_archived BIGINT;
BEGIN
  v_start_time := clock_timestamp();
  v_cutoff := NOW() - (p_retention_days || ' days')::INTERVAL;

  LOOP
    -- Move a batch of old rows to archive
    WITH moved AS (
      DELETE FROM ai_requests
      WHERE id IN (
        SELECT id FROM ai_requests
        WHERE created_at < v_cutoff
        ORDER BY created_at ASC
        LIMIT p_batch_size
      )
      RETURNING *
    )
    INSERT INTO ai_requests_archive
    SELECT * FROM moved;

    GET DIAGNOSTICS v_batch_archived = ROW_COUNT;

    v_total_archived := v_total_archived + v_batch_archived;
    v_batch_count := v_batch_count + 1;

    -- Exit when no more rows to archive
    EXIT WHEN v_batch_archived < p_batch_size;

    -- Small delay between batches to reduce lock contention
    PERFORM pg_sleep(0.05);
  END LOOP;

  RETURN QUERY SELECT
    v_total_archived,
    v_batch_count,
    EXTRACT(MILLISECONDS FROM (clock_timestamp() - v_start_time))::NUMERIC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- STEP 3: Add index for efficient archival queries
-- =====================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE indexname = 'idx_ai_requests_created_at'
  ) THEN
    CREATE INDEX idx_ai_requests_created_at
    ON ai_requests(created_at ASC);
  END IF;
END $$;

-- Index for cost tracking queries (user + date range)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE indexname = 'idx_ai_requests_user_created_cost'
  ) THEN
    CREATE INDEX idx_ai_requests_user_created_cost
    ON ai_requests(user_id, created_at DESC)
    WHERE cost_usd IS NOT NULL;
  END IF;
END $$;

-- =====================================================
-- STEP 4: Grant permissions
-- =====================================================

GRANT EXECUTE ON FUNCTION archive_old_ai_requests TO service_role;

-- =====================================================
-- DONE!
-- Schedule daily: SELECT archive_old_ai_requests(30, 5000);
-- Monitor: SELECT COUNT(*) FROM ai_requests;
--          SELECT COUNT(*) FROM ai_requests_archive;
-- =====================================================
