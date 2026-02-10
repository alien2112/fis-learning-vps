-- =====================================================
-- AI Requests Logging Migration
-- Description: Track all AI API calls for monitoring, billing, and debugging
-- =====================================================

-- Create enum for AI request status
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ai_request_status') THEN
        CREATE TYPE ai_request_status AS ENUM ('pending', 'success', 'failed', 'timeout', 'rate_limited');
    END IF;
END$$;

-- Create enum for AI provider
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ai_provider') THEN
        CREATE TYPE ai_provider AS ENUM ('openai', 'anthropic', 'mock', 'other');
    END IF;
END$$;

-- Create enum for AI request type
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ai_request_type') THEN
        CREATE TYPE ai_request_type AS ENUM (
            'quiz_generation',
            'question_generation',
            'study_plan_generation',
            'content_summary',
            'chat_completion',
            'other'
        );
    END IF;
END$$;

-- Create ai_requests table
CREATE TABLE IF NOT EXISTS ai_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL, -- NULL if system-initiated
  provider ai_provider NOT NULL DEFAULT 'mock',
  request_type ai_request_type NOT NULL,
  status ai_request_status DEFAULT 'pending',

  -- Request details
  model_name VARCHAR(100), -- e.g., 'gpt-4', 'claude-3-opus'
  prompt TEXT, -- The prompt sent to AI (for debugging/auditing)
  request_params JSONB, -- Additional parameters (temperature, max_tokens, etc.)

  -- Response details
  response_text TEXT, -- The AI's response
  response_data JSONB, -- Structured response data if applicable

  -- Metadata
  tokens_used INTEGER, -- Total tokens consumed
  prompt_tokens INTEGER, -- Tokens in prompt
  completion_tokens INTEGER, -- Tokens in completion
  cost_usd DECIMAL(10,6), -- Estimated cost in USD

  -- Timing
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE,
  duration_ms INTEGER, -- Request duration in milliseconds

  -- Error handling
  error_message TEXT,
  error_code VARCHAR(50),
  retry_count INTEGER DEFAULT 0,

  -- Reference to related entity
  reference_type VARCHAR(50), -- e.g., 'quiz', 'study_plan', 'chat'
  reference_id UUID, -- ID of the related entity

  -- IP and user agent for rate limiting
  ip_address INET,
  user_agent TEXT,

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT valid_tokens CHECK (
    tokens_used IS NULL OR
    (tokens_used >= 0 AND
     prompt_tokens >= 0 AND
     completion_tokens >= 0)
  ),
  CONSTRAINT valid_cost CHECK (cost_usd IS NULL OR cost_usd >= 0),
  CONSTRAINT valid_duration CHECK (duration_ms IS NULL OR duration_ms >= 0)
);

-- Ensure columns exist (for migration updates)
DO $$
BEGIN
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS provider ai_provider NOT NULL DEFAULT 'mock';
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS request_type ai_request_type NOT NULL DEFAULT 'other';
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS status ai_request_status DEFAULT 'pending';
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS model_name VARCHAR(100);
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS prompt TEXT;
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS request_params JSONB;
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS response_text TEXT;
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS response_data JSONB;
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS tokens_used INTEGER;
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS prompt_tokens INTEGER;
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS completion_tokens INTEGER;
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS cost_usd DECIMAL(10,6);
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS error_message TEXT;
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS error_code VARCHAR(50);
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS retry_count INTEGER DEFAULT 0;
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS reference_type VARCHAR(50);
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS reference_id UUID;
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS ip_address INET;
    ALTER TABLE ai_requests ADD COLUMN IF NOT EXISTS user_agent TEXT;
EXCEPTION
    WHEN duplicate_column THEN RAISE NOTICE 'Column already exists';
END$$;

-- Create ai_rate_limits table (track user usage for rate limiting)
CREATE TABLE IF NOT EXISTS ai_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  requests_today INTEGER DEFAULT 0,
  requests_this_hour INTEGER DEFAULT 0,
  tokens_today INTEGER DEFAULT 0,
  tokens_this_hour INTEGER DEFAULT 0,
  last_request_at TIMESTAMP WITH TIME ZONE,
  daily_reset_at TIMESTAMP WITH TIME ZONE DEFAULT (CURRENT_DATE + INTERVAL '1 day'),
  hourly_reset_at TIMESTAMP WITH TIME ZONE DEFAULT (DATE_TRUNC('hour', NOW()) + INTERVAL '1 hour'),
  is_blocked BOOLEAN DEFAULT false,
  blocked_until TIMESTAMP WITH TIME ZONE,
  blocked_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT valid_counts CHECK (
    requests_today >= 0 AND
    requests_this_hour >= 0 AND
    tokens_today >= 0 AND
    tokens_this_hour >= 0
  )
);

-- Create ai_quotas table (define quotas per user tier)
CREATE TABLE IF NOT EXISTS ai_quotas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tier_name VARCHAR(50) NOT NULL UNIQUE, -- 'free', 'pro', 'enterprise'
  requests_per_day INTEGER NOT NULL,
  requests_per_hour INTEGER NOT NULL,
  tokens_per_day INTEGER NOT NULL,
  tokens_per_hour INTEGER NOT NULL,
  max_concurrent_requests INTEGER DEFAULT 1,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT valid_quotas CHECK (
    requests_per_day > 0 AND
    requests_per_hour > 0 AND
    tokens_per_day > 0 AND
    tokens_per_hour > 0 AND
    max_concurrent_requests > 0
  )
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_ai_requests_user_id ON ai_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_requests_provider ON ai_requests(provider);
CREATE INDEX IF NOT EXISTS idx_ai_requests_request_type ON ai_requests(request_type);
CREATE INDEX IF NOT EXISTS idx_ai_requests_status ON ai_requests(status);
CREATE INDEX IF NOT EXISTS idx_ai_requests_created_at ON ai_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_requests_reference ON ai_requests(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_ai_requests_user_created ON ai_requests(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_rate_limits_user_id ON ai_rate_limits(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_rate_limits_last_request ON ai_rate_limits(last_request_at);

CREATE INDEX IF NOT EXISTS idx_ai_quotas_tier_name ON ai_quotas(tier_name);
CREATE INDEX IF NOT EXISTS idx_ai_quotas_is_active ON ai_quotas(is_active);

-- Enable Row Level Security (RLS)
ALTER TABLE ai_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_quotas ENABLE ROW LEVEL SECURITY;

-- RLS Policies for ai_requests
DROP POLICY IF EXISTS "Users can view their own AI requests" ON ai_requests;
CREATE POLICY "Users can view their own AI requests"
  ON ai_requests FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "System can manage AI requests" ON ai_requests;
CREATE POLICY "System can manage AI requests"
  ON ai_requests FOR ALL
  USING (true); -- Backend service handles authorization

-- RLS Policies for ai_rate_limits
DROP POLICY IF EXISTS "Users can view their own rate limits" ON ai_rate_limits;
CREATE POLICY "Users can view their own rate limits"
  ON ai_rate_limits FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "System can manage rate limits" ON ai_rate_limits;
CREATE POLICY "System can manage rate limits"
  ON ai_rate_limits FOR ALL
  USING (true); -- Backend service handles authorization

-- RLS Policies for ai_quotas
DROP POLICY IF EXISTS "Anyone can view active quotas" ON ai_quotas;
CREATE POLICY "Anyone can view active quotas"
  ON ai_quotas FOR SELECT
  USING (is_active = true);

-- Trigger to auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_ai_tables_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ai_requests_updated_at_trigger ON ai_requests;
CREATE TRIGGER ai_requests_updated_at_trigger
  BEFORE UPDATE ON ai_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_ai_tables_updated_at();

DROP TRIGGER IF EXISTS ai_rate_limits_updated_at_trigger ON ai_rate_limits;
CREATE TRIGGER ai_rate_limits_updated_at_trigger
  BEFORE UPDATE ON ai_rate_limits
  FOR EACH ROW
  EXECUTE FUNCTION update_ai_tables_updated_at();

DROP TRIGGER IF EXISTS ai_quotas_updated_at_trigger ON ai_quotas;
CREATE TRIGGER ai_quotas_updated_at_trigger
  BEFORE UPDATE ON ai_quotas
  FOR EACH ROW
  EXECUTE FUNCTION update_ai_tables_updated_at();

-- Trigger to set completed_at and calculate duration when status changes
CREATE OR REPLACE FUNCTION set_ai_request_completed()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status != 'pending' AND OLD.status = 'pending' THEN
    NEW.completed_at = NOW();
    IF NEW.started_at IS NOT NULL THEN
      NEW.duration_ms = EXTRACT(EPOCH FROM (NOW() - NEW.started_at))::INTEGER * 1000;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ai_request_status_change_trigger ON ai_requests;
CREATE TRIGGER ai_request_status_change_trigger
  BEFORE UPDATE ON ai_requests
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION set_ai_request_completed();

-- Function to check if user can make AI request
CREATE OR REPLACE FUNCTION can_make_ai_request(
  p_user_id UUID,
  p_estimated_tokens INTEGER DEFAULT 1000
)
RETURNS TABLE (
  can_proceed BOOLEAN,
  reason TEXT,
  requests_remaining_hour INTEGER,
  requests_remaining_day INTEGER,
  tokens_remaining_hour INTEGER,
  tokens_remaining_day INTEGER
) AS $$
DECLARE
  v_rate_limit RECORD;
  v_quota RECORD;
  v_now TIMESTAMP WITH TIME ZONE := NOW();
BEGIN
  -- Get or create rate limit record
  INSERT INTO ai_rate_limits (user_id)
  VALUES (p_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_rate_limit
  FROM ai_rate_limits
  WHERE user_id = p_user_id;

  -- Reset counters if needed
  IF v_rate_limit.daily_reset_at <= v_now THEN
    UPDATE ai_rate_limits
    SET
      requests_today = 0,
      tokens_today = 0,
      daily_reset_at = CURRENT_DATE + INTERVAL '1 day'
    WHERE user_id = p_user_id;

    v_rate_limit.requests_today := 0;
    v_rate_limit.tokens_today := 0;
  END IF;

  IF v_rate_limit.hourly_reset_at <= v_now THEN
    UPDATE ai_rate_limits
    SET
      requests_this_hour = 0,
      tokens_this_hour = 0,
      hourly_reset_at = DATE_TRUNC('hour', v_now) + INTERVAL '1 hour'
    WHERE user_id = p_user_id;

    v_rate_limit.requests_this_hour := 0;
    v_rate_limit.tokens_this_hour := 0;
  END IF;

  -- Check if blocked
  IF v_rate_limit.is_blocked AND (v_rate_limit.blocked_until IS NULL OR v_rate_limit.blocked_until > v_now) THEN
    RETURN QUERY SELECT
      false,
      'User is blocked: ' || COALESCE(v_rate_limit.blocked_reason, 'No reason provided'),
      0, 0, 0, 0;
    RETURN;
  END IF;

  -- Get quota for user tier (default to 'free')
  SELECT * INTO v_quota
  FROM ai_quotas
  WHERE tier_name = 'free' -- TODO: Get actual user tier
  AND is_active = true
  LIMIT 1;

  IF v_quota IS NULL THEN
    RETURN QUERY SELECT false, 'No quota configured', 0, 0, 0, 0;
    RETURN;
  END IF;

  -- Check hourly limits
  IF v_rate_limit.requests_this_hour >= v_quota.requests_per_hour THEN
    RETURN QUERY SELECT
      false,
      'Hourly request limit exceeded',
      0,
      v_quota.requests_per_day - v_rate_limit.requests_today,
      v_quota.tokens_per_hour - v_rate_limit.tokens_this_hour,
      v_quota.tokens_per_day - v_rate_limit.tokens_today;
    RETURN;
  END IF;

  IF v_rate_limit.tokens_this_hour + p_estimated_tokens > v_quota.tokens_per_hour THEN
    RETURN QUERY SELECT
      false,
      'Hourly token limit exceeded',
      v_quota.requests_per_hour - v_rate_limit.requests_this_hour,
      v_quota.requests_per_day - v_rate_limit.requests_today,
      0,
      v_quota.tokens_per_day - v_rate_limit.tokens_today;
    RETURN;
  END IF;

  -- Check daily limits
  IF v_rate_limit.requests_today >= v_quota.requests_per_day THEN
    RETURN QUERY SELECT
      false,
      'Daily request limit exceeded',
      v_quota.requests_per_hour - v_rate_limit.requests_this_hour,
      0,
      v_quota.tokens_per_hour - v_rate_limit.tokens_this_hour,
      0;
    RETURN;
  END IF;

  IF v_rate_limit.tokens_today + p_estimated_tokens > v_quota.tokens_per_day THEN
    RETURN QUERY SELECT
      false,
      'Daily token limit exceeded',
      v_quota.requests_per_hour - v_rate_limit.requests_this_hour,
      v_quota.requests_per_day - v_rate_limit.requests_today,
      v_quota.tokens_per_hour - v_rate_limit.tokens_this_hour,
      0;
    RETURN;
  END IF;

  -- All checks passed
  RETURN QUERY SELECT
    true,
    'OK',
    v_quota.requests_per_hour - v_rate_limit.requests_this_hour - 1,
    v_quota.requests_per_day - v_rate_limit.requests_today - 1,
    v_quota.tokens_per_hour - v_rate_limit.tokens_this_hour - p_estimated_tokens,
    v_quota.tokens_per_day - v_rate_limit.tokens_today - p_estimated_tokens;
END;
$$ LANGUAGE plpgsql;

-- Function to record AI request and update rate limits
CREATE OR REPLACE FUNCTION record_ai_request(
  p_user_id UUID,
  p_tokens_used INTEGER
)
RETURNS void AS $$
BEGIN
  UPDATE ai_rate_limits
  SET
    requests_today = requests_today + 1,
    requests_this_hour = requests_this_hour + 1,
    tokens_today = tokens_today + p_tokens_used,
    tokens_this_hour = tokens_this_hour + p_tokens_used,
    last_request_at = NOW()
  WHERE user_id = p_user_id;

  -- Create record if doesn't exist
  IF NOT FOUND THEN
    INSERT INTO ai_rate_limits (
      user_id,
      requests_today,
      requests_this_hour,
      tokens_today,
      tokens_this_hour,
      last_request_at
    ) VALUES (
      p_user_id,
      1,
      1,
      p_tokens_used,
      p_tokens_used,
      NOW()
    );
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Insert default quotas
INSERT INTO ai_quotas (tier_name, requests_per_day, requests_per_hour, tokens_per_day, tokens_per_hour, max_concurrent_requests) VALUES
  ('free', 50, 10, 100000, 20000, 1),
  ('pro', 500, 50, 1000000, 200000, 3),
  ('enterprise', 5000, 500, 10000000, 2000000, 10);

-- Comments
COMMENT ON TABLE ai_requests IS 'Log of all AI API requests for monitoring and debugging';
COMMENT ON TABLE ai_rate_limits IS 'Track user AI usage for rate limiting';
COMMENT ON TABLE ai_quotas IS 'Define AI usage quotas per user tier';

COMMENT ON COLUMN ai_requests.provider IS 'AI provider used (openai, anthropic, mock, etc.)';
COMMENT ON COLUMN ai_requests.status IS 'Request status (pending, success, failed, timeout, rate_limited)';
COMMENT ON COLUMN ai_requests.tokens_used IS 'Total tokens consumed in this request';
COMMENT ON COLUMN ai_requests.cost_usd IS 'Estimated cost in USD based on provider pricing';

COMMENT ON FUNCTION can_make_ai_request IS 'Check if user has remaining quota to make AI request';
COMMENT ON FUNCTION record_ai_request IS 'Update rate limit counters after successful AI request';
