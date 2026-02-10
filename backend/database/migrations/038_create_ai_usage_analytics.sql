-- =====================================================
-- Migration 038: Create AI usage analytics aggregation
-- Purpose: Daily aggregated AI statistics for dashboard
-- =====================================================

-- Create ai_usage_analytics table (for pre-aggregated daily stats)
CREATE TABLE IF NOT EXISTS ai_usage_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date DATE NOT NULL,
  provider VARCHAR(100),
  request_count INT DEFAULT 0,
  success_count INT DEFAULT 0,
  error_count INT DEFAULT 0,
  total_tokens_used INT DEFAULT 0,
  total_cost_usd DECIMAL(10, 4) DEFAULT 0,
  avg_latency_ms INT DEFAULT 0,
  p95_latency_ms INT DEFAULT 0,
  p99_latency_ms INT DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(date, provider)
);

-- Create index
CREATE INDEX IF NOT EXISTS idx_ai_usage_analytics_date
  ON ai_usage_analytics(date DESC, provider);

CREATE INDEX IF NOT EXISTS idx_ai_usage_analytics_provider
  ON ai_usage_analytics(provider, date DESC);

-- Function to aggregate AI stats daily
CREATE OR REPLACE FUNCTION aggregate_ai_usage_stats(p_date DATE DEFAULT CURRENT_DATE)
RETURNS TABLE (
  total_requests BIGINT,
  total_cost DECIMAL,
  error_rate DECIMAL,
  providers JSONB
) AS $$
DECLARE
  v_total_requests BIGINT;
  v_total_cost DECIMAL;
  v_error_count BIGINT;
  v_providers JSONB;
BEGIN
  -- Get total requests for the day
  SELECT COUNT(*) INTO v_total_requests
  FROM ai_requests
  WHERE DATE(created_at) = p_date;

  -- Get total cost
  SELECT COALESCE(SUM(estimated_cost_usd), 0) INTO v_total_cost
  FROM ai_requests
  WHERE DATE(created_at) = p_date;

  -- Get error count
  SELECT COUNT(*) INTO v_error_count
  FROM ai_requests
  WHERE DATE(created_at) = p_date
  AND status IN ('error', 'failed');

  -- Get provider breakdown
  SELECT jsonb_object_agg(
    provider,
    jsonb_build_object(
      'count', COUNT(*),
      'errors', SUM(CASE WHEN status IN ('error', 'failed') THEN 1 ELSE 0 END),
      'cost', COALESCE(SUM(estimated_cost_usd), 0)
    )
  ) INTO v_providers
  FROM ai_requests
  WHERE DATE(created_at) = p_date
  GROUP BY provider;

  RETURN QUERY SELECT
    v_total_requests,
    v_total_cost,
    CASE WHEN v_total_requests > 0 THEN (v_error_count::DECIMAL / v_total_requests) * 100 ELSE 0 END,
    COALESCE(v_providers, '{}'::jsonb);
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to populate ai_usage_analytics table
CREATE OR REPLACE FUNCTION populate_ai_usage_analytics(p_date DATE DEFAULT CURRENT_DATE)
RETURNS void AS $$
DECLARE
  v_provider VARCHAR(100);
  v_request_count BIGINT;
  v_success_count BIGINT;
  v_error_count BIGINT;
  v_total_tokens BIGINT;
  v_total_cost DECIMAL;
  v_avg_latency INT;
BEGIN
  -- Clear old records for this date
  DELETE FROM ai_usage_analytics WHERE date = p_date;

  -- For each provider, calculate stats
  FOR v_provider IN
    SELECT DISTINCT provider FROM ai_requests WHERE DATE(created_at) = p_date
  LOOP
    SELECT
      COUNT(*),
      SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END),
      SUM(CASE WHEN status IN ('error', 'failed') THEN 1 ELSE 0 END),
      COALESCE(SUM(tokens_used), 0),
      COALESCE(SUM(estimated_cost_usd), 0),
      COALESCE(AVG(EXTRACT(EPOCH FROM (created_at - now())) * 1000)::INT, 0)
    INTO
      v_request_count,
      v_success_count,
      v_error_count,
      v_total_tokens,
      v_total_cost,
      v_avg_latency
    FROM ai_requests
    WHERE DATE(created_at) = p_date
    AND provider = v_provider;

    -- Insert aggregated record
    INSERT INTO ai_usage_analytics (date, provider, request_count, success_count, error_count, total_tokens_used, total_cost_usd, avg_latency_ms)
    VALUES (p_date, v_provider, v_request_count, v_success_count, v_error_count, v_total_tokens, v_total_cost, v_avg_latency);
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update analytics daily (or on demand)
CREATE TABLE IF NOT EXISTS analytics_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type VARCHAR(100),
  job_date DATE,
  status VARCHAR(20) DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable job scheduling via cron (requires pg_cron extension)
-- SELECT cron.schedule('aggregate-ai-usage', '0 1 * * *', 'SELECT populate_ai_usage_analytics(CURRENT_DATE - INTERVAL ''1 day'')');

COMMENT ON TABLE ai_usage_analytics IS 'Pre-aggregated daily AI usage statistics for fast dashboard queries';
COMMENT ON FUNCTION aggregate_ai_usage_stats IS 'Aggregate AI stats for a given date';
COMMENT ON FUNCTION populate_ai_usage_analytics IS 'Populate the ai_usage_analytics table for a date';
