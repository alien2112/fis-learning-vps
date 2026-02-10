-- =====================================================
-- Migration 031: Audit Log Archival
-- Description: Archive table + stored procedure for
--   parent_link_audit_logs cold storage.
--   Prevents unbounded growth (3M+ rows/month at 100k users).
--
-- Recommended cron: Daily, 90-day retention
--   SELECT archive_old_audit_logs(90, 5000);
--
-- Run this in Supabase SQL Editor
-- =====================================================

-- STEP 1: Create archive table
CREATE TABLE IF NOT EXISTS parent_link_audit_logs_archive (
  LIKE parent_link_audit_logs INCLUDING ALL
);

COMMENT ON TABLE parent_link_audit_logs_archive IS 'Cold storage for audit logs older than retention period.';

-- STEP 2: Archival stored procedure (batched to avoid long locks)
CREATE OR REPLACE FUNCTION archive_old_audit_logs(
  p_retention_days INTEGER DEFAULT 90,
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
    WITH moved AS (
      DELETE FROM parent_link_audit_logs
      WHERE audit_id IN (
        SELECT audit_id FROM parent_link_audit_logs
        WHERE created_at < v_cutoff
        ORDER BY created_at ASC
        LIMIT p_batch_size
      )
      RETURNING *
    )
    INSERT INTO parent_link_audit_logs_archive
    SELECT * FROM moved;

    GET DIAGNOSTICS v_batch_archived = ROW_COUNT;
    v_total_archived := v_total_archived + v_batch_archived;
    v_batch_count := v_batch_count + 1;

    EXIT WHEN v_batch_archived < p_batch_size;

    PERFORM pg_sleep(0.05);
  END LOOP;

  RETURN QUERY SELECT
    v_total_archived,
    v_batch_count,
    EXTRACT(MILLISECONDS FROM (clock_timestamp() - v_start_time))::NUMERIC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- STEP 3: Composite indexes for audit log query patterns
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'parent_link_audit_logs') THEN
    -- For archival cleanup queries
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_audit_logs_created_asc ON parent_link_audit_logs(created_at ASC)';

    -- For getUserLogs: multi-column OR + order
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_audit_logs_parent_created ON parent_link_audit_logs(parent_user_id, created_at DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_audit_logs_student_created ON parent_link_audit_logs(student_user_id, created_at DESC)';

    -- For getSecurityLogs: action filter + order
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created ON parent_link_audit_logs(action, created_at DESC)';
  END IF;
END $$;

-- STEP 4: Permissions
GRANT EXECUTE ON FUNCTION archive_old_audit_logs TO service_role;

-- =====================================================
-- DONE!
-- Schedule daily: SELECT archive_old_audit_logs(90, 5000);
-- =====================================================
