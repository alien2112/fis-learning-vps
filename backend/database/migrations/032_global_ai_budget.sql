-- =====================================================
-- Migration 032: Global AI Cost Budget
-- Description: Platform-wide AI cost budget with
--   daily/monthly limits, usage tracking, and auto-pause.
--
-- Run this in Supabase SQL Editor
-- =====================================================

-- STEP 1: Create platform budget table
CREATE TABLE IF NOT EXISTS ai_platform_budget (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Budget Limits
  daily_budget_usd DECIMAL(10,2) NOT NULL DEFAULT 500.00,
  monthly_budget_usd DECIMAL(10,2) NOT NULL DEFAULT 10000.00,

  -- Current Usage (reset by scheduled function)
  daily_spent_usd DECIMAL(10,6) DEFAULT 0,
  monthly_spent_usd DECIMAL(10,6) DEFAULT 0,
  daily_request_count INTEGER DEFAULT 0,
  monthly_request_count INTEGER DEFAULT 0,

  -- Per-User Limits (override global)
  per_user_daily_limit_usd DECIMAL(10,2) DEFAULT 5.00,
  per_user_monthly_limit_usd DECIMAL(10,2) DEFAULT 50.00,

  -- Warning & Alert Settings
  warning_threshold DECIMAL(3,2) DEFAULT 0.80,  -- Alert at 80%
  critical_threshold DECIMAL(3,2) DEFAULT 0.95, -- Critical at 95%
  alert_emails TEXT[],                          -- Admin emails for alerts

  -- Auto-Pause on Limit
  auto_pause_enabled BOOLEAN DEFAULT true,
  is_paused BOOLEAN DEFAULT false,
  paused_at TIMESTAMP WITH TIME ZONE,
  paused_reason TEXT,
  paused_by UUID,  -- Admin who paused (NULL if auto)

  -- Reset Tracking
  daily_reset_at TIMESTAMP WITH TIME ZONE DEFAULT (CURRENT_DATE + INTERVAL '1 day'),
  monthly_reset_at TIMESTAMP WITH TIME ZONE DEFAULT (DATE_TRUNC('month', NOW()) + INTERVAL '1 month'),
  last_daily_reset TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_monthly_reset TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Singleton constraint: only one row allowed
  CONSTRAINT singleton_budget CHECK (id IS NOT NULL)
);

-- Ensure only one budget row exists
CREATE UNIQUE INDEX IF NOT EXISTS idx_singleton_budget
ON ai_platform_budget ((true));

-- STEP 2: Insert default budget row
INSERT INTO ai_platform_budget (
  daily_budget_usd,
  monthly_budget_usd,
  per_user_daily_limit_usd,
  per_user_monthly_limit_usd
) VALUES (500.00, 10000.00, 5.00, 50.00)
ON CONFLICT DO NOTHING;

-- STEP 3: Function to record AI cost and check budget
CREATE OR REPLACE FUNCTION record_ai_cost(
  p_cost_usd DECIMAL(10,6),
  p_user_id UUID DEFAULT NULL
)
RETURNS TABLE (
  allowed BOOLEAN,
  remaining_daily DECIMAL(10,6),
  remaining_monthly DECIMAL(10,6),
  is_paused BOOLEAN,
  warning_level TEXT
) AS $$
DECLARE
  v_budget ai_platform_budget%ROWTYPE;
  v_daily_remaining DECIMAL(10,6);
  v_monthly_remaining DECIMAL(10,6);
  v_allowed BOOLEAN := true;
  v_warning TEXT := NULL;
BEGIN
  -- Get current budget (singleton)
  SELECT * INTO v_budget FROM ai_platform_budget LIMIT 1;

  -- Check if paused
  IF v_budget.is_paused THEN
    RETURN QUERY SELECT false, 0::DECIMAL(10,6), 0::DECIMAL(10,6), true, 'PAUSED'::TEXT;
    RETURN;
  END IF;

  -- Calculate remaining
  v_daily_remaining := v_budget.daily_budget_usd - v_budget.daily_spent_usd - p_cost_usd;
  v_monthly_remaining := v_budget.monthly_budget_usd - v_budget.monthly_spent_usd - p_cost_usd;

  -- Check limits
  IF v_daily_remaining < 0 OR v_monthly_remaining < 0 THEN
    v_allowed := false;

    -- Auto-pause if enabled
    IF v_budget.auto_pause_enabled THEN
      UPDATE ai_platform_budget SET
        is_paused = true,
        paused_at = NOW(),
        paused_reason = CASE
          WHEN v_daily_remaining < 0 THEN 'Daily budget exceeded'
          ELSE 'Monthly budget exceeded'
        END
      WHERE id = v_budget.id;
    END IF;

    v_warning := 'EXCEEDED';
  ELSE
    -- Record the cost
    UPDATE ai_platform_budget SET
      daily_spent_usd = daily_spent_usd + p_cost_usd,
      monthly_spent_usd = monthly_spent_usd + p_cost_usd,
      daily_request_count = daily_request_count + 1,
      monthly_request_count = monthly_request_count + 1,
      updated_at = NOW()
    WHERE id = v_budget.id;

    -- Check warning thresholds
    IF (v_budget.daily_spent_usd + p_cost_usd) / v_budget.daily_budget_usd >= v_budget.critical_threshold THEN
      v_warning := 'CRITICAL';
    ELSIF (v_budget.daily_spent_usd + p_cost_usd) / v_budget.daily_budget_usd >= v_budget.warning_threshold THEN
      v_warning := 'WARNING';
    END IF;
  END IF;

  RETURN QUERY SELECT
    v_allowed,
    GREATEST(v_daily_remaining, 0::DECIMAL),
    GREATEST(v_monthly_remaining, 0::DECIMAL),
    NOT v_allowed AND v_budget.auto_pause_enabled,
    v_warning;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- STEP 4: Function to check budget status (without recording)
CREATE OR REPLACE FUNCTION check_ai_budget()
RETURNS TABLE (
  daily_budget DECIMAL(10,2),
  daily_spent DECIMAL(10,6),
  daily_remaining DECIMAL(10,6),
  daily_percentage DECIMAL(5,2),
  monthly_budget DECIMAL(10,2),
  monthly_spent DECIMAL(10,6),
  monthly_remaining DECIMAL(10,6),
  monthly_percentage DECIMAL(5,2),
  daily_requests INTEGER,
  monthly_requests INTEGER,
  is_paused BOOLEAN,
  paused_reason TEXT,
  warning_level TEXT
) AS $$
DECLARE
  v_budget ai_platform_budget%ROWTYPE;
  v_warning TEXT := 'OK';
BEGIN
  SELECT * INTO v_budget FROM ai_platform_budget LIMIT 1;

  -- Determine warning level
  IF v_budget.is_paused THEN
    v_warning := 'PAUSED';
  ELSIF v_budget.daily_spent_usd / v_budget.daily_budget_usd >= v_budget.critical_threshold THEN
    v_warning := 'CRITICAL';
  ELSIF v_budget.daily_spent_usd / v_budget.daily_budget_usd >= v_budget.warning_threshold THEN
    v_warning := 'WARNING';
  END IF;

  RETURN QUERY SELECT
    v_budget.daily_budget_usd,
    v_budget.daily_spent_usd,
    GREATEST(v_budget.daily_budget_usd - v_budget.daily_spent_usd, 0::DECIMAL),
    ROUND((v_budget.daily_spent_usd / NULLIF(v_budget.daily_budget_usd, 0)) * 100, 2),
    v_budget.monthly_budget_usd,
    v_budget.monthly_spent_usd,
    GREATEST(v_budget.monthly_budget_usd - v_budget.monthly_spent_usd, 0::DECIMAL),
    ROUND((v_budget.monthly_spent_usd / NULLIF(v_budget.monthly_budget_usd, 0)) * 100, 2),
    v_budget.daily_request_count,
    v_budget.monthly_request_count,
    v_budget.is_paused,
    v_budget.paused_reason,
    v_warning;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- STEP 5: Function to reset daily budget (call at midnight)
CREATE OR REPLACE FUNCTION reset_daily_ai_budget()
RETURNS void AS $$
BEGIN
  UPDATE ai_platform_budget SET
    daily_spent_usd = 0,
    daily_request_count = 0,
    daily_reset_at = CURRENT_DATE + INTERVAL '1 day',
    last_daily_reset = NOW(),
    -- Un-pause if it was auto-paused due to daily limit
    is_paused = CASE
      WHEN paused_reason = 'Daily budget exceeded' THEN false
      ELSE is_paused
    END,
    paused_at = CASE
      WHEN paused_reason = 'Daily budget exceeded' THEN NULL
      ELSE paused_at
    END,
    paused_reason = CASE
      WHEN paused_reason = 'Daily budget exceeded' THEN NULL
      ELSE paused_reason
    END,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- STEP 6: Function to reset monthly budget (call on 1st of month)
CREATE OR REPLACE FUNCTION reset_monthly_ai_budget()
RETURNS void AS $$
BEGIN
  UPDATE ai_platform_budget SET
    monthly_spent_usd = 0,
    monthly_request_count = 0,
    monthly_reset_at = DATE_TRUNC('month', NOW()) + INTERVAL '1 month',
    last_monthly_reset = NOW(),
    -- Un-pause if it was auto-paused due to monthly limit
    is_paused = CASE
      WHEN paused_reason = 'Monthly budget exceeded' THEN false
      ELSE is_paused
    END,
    paused_at = CASE
      WHEN paused_reason = 'Monthly budget exceeded' THEN NULL
      ELSE paused_at
    END,
    paused_reason = CASE
      WHEN paused_reason = 'Monthly budget exceeded' THEN NULL
      ELSE paused_reason
    END,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- STEP 7: Admin functions
CREATE OR REPLACE FUNCTION pause_ai_budget(p_reason TEXT, p_admin_id UUID DEFAULT NULL)
RETURNS void AS $$
BEGIN
  UPDATE ai_platform_budget SET
    is_paused = true,
    paused_at = NOW(),
    paused_reason = p_reason,
    paused_by = p_admin_id,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION resume_ai_budget()
RETURNS void AS $$
BEGIN
  UPDATE ai_platform_budget SET
    is_paused = false,
    paused_at = NULL,
    paused_reason = NULL,
    paused_by = NULL,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION update_ai_budget_limits(
  p_daily_budget DECIMAL(10,2) DEFAULT NULL,
  p_monthly_budget DECIMAL(10,2) DEFAULT NULL,
  p_per_user_daily DECIMAL(10,2) DEFAULT NULL,
  p_per_user_monthly DECIMAL(10,2) DEFAULT NULL,
  p_warning_threshold DECIMAL(3,2) DEFAULT NULL,
  p_critical_threshold DECIMAL(3,2) DEFAULT NULL,
  p_auto_pause BOOLEAN DEFAULT NULL
)
RETURNS void AS $$
BEGIN
  UPDATE ai_platform_budget SET
    daily_budget_usd = COALESCE(p_daily_budget, daily_budget_usd),
    monthly_budget_usd = COALESCE(p_monthly_budget, monthly_budget_usd),
    per_user_daily_limit_usd = COALESCE(p_per_user_daily, per_user_daily_limit_usd),
    per_user_monthly_limit_usd = COALESCE(p_per_user_monthly, per_user_monthly_limit_usd),
    warning_threshold = COALESCE(p_warning_threshold, warning_threshold),
    critical_threshold = COALESCE(p_critical_threshold, critical_threshold),
    auto_pause_enabled = COALESCE(p_auto_pause, auto_pause_enabled),
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- STEP 8: Permissions
GRANT EXECUTE ON FUNCTION record_ai_cost TO service_role;
GRANT EXECUTE ON FUNCTION check_ai_budget TO service_role;
GRANT EXECUTE ON FUNCTION reset_daily_ai_budget TO service_role;
GRANT EXECUTE ON FUNCTION reset_monthly_ai_budget TO service_role;
GRANT EXECUTE ON FUNCTION pause_ai_budget TO service_role;
GRANT EXECUTE ON FUNCTION resume_ai_budget TO service_role;
GRANT EXECUTE ON FUNCTION update_ai_budget_limits TO service_role;

-- =====================================================
-- DONE!
-- Schedule:
--   Daily at midnight: SELECT reset_daily_ai_budget();
--   Monthly on 1st: SELECT reset_monthly_ai_budget();
-- =====================================================
