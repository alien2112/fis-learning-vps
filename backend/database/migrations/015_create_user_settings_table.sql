-- =====================================================
-- User Settings Migration
-- Description: Comprehensive user settings and preferences management
-- Scalability: Optimized for frequent reads with caching support
-- =====================================================

-- =====================================================
-- USER SETTINGS TABLE (Main settings table)
-- =====================================================
CREATE TABLE IF NOT EXISTS user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,

  -- =====================================================
  -- DISPLAY PREFERENCES
  -- =====================================================
  theme VARCHAR(20) DEFAULT 'system', -- 'light', 'dark', 'system'
  accent_color VARCHAR(20) DEFAULT '#6366f1',
  font_size VARCHAR(20) DEFAULT 'medium', -- 'small', 'medium', 'large'
  compact_mode BOOLEAN DEFAULT false,
  animations_enabled BOOLEAN DEFAULT true,
  high_contrast BOOLEAN DEFAULT false,

  -- =====================================================
  -- LOCALIZATION
  -- =====================================================
  language VARCHAR(10) DEFAULT 'en',
  date_format VARCHAR(20) DEFAULT 'MM/DD/YYYY', -- 'MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'
  time_format VARCHAR(10) DEFAULT '12h', -- '12h', '24h'
  timezone VARCHAR(50) DEFAULT 'UTC',
  first_day_of_week INTEGER DEFAULT 0, -- 0=Sunday, 1=Monday

  -- =====================================================
  -- STUDY PREFERENCES
  -- =====================================================
  default_study_duration INTEGER DEFAULT 45, -- minutes
  break_duration INTEGER DEFAULT 10, -- minutes
  daily_study_goal INTEGER DEFAULT 120, -- minutes
  preferred_study_time VARCHAR(20) DEFAULT 'morning', -- 'morning', 'afternoon', 'evening', 'night'
  auto_schedule_tasks BOOLEAN DEFAULT true,
  show_study_tips BOOLEAN DEFAULT true,
  focus_mode_enabled BOOLEAN DEFAULT false,

  -- =====================================================
  -- QUIZ PREFERENCES
  -- =====================================================
  default_quiz_difficulty VARCHAR(20) DEFAULT 'medium',
  show_correct_answers BOOLEAN DEFAULT true,
  enable_quiz_timer BOOLEAN DEFAULT true,
  shuffle_questions BOOLEAN DEFAULT true,
  shuffle_options BOOLEAN DEFAULT true,

  -- =====================================================
  -- AI PREFERENCES
  -- =====================================================
  ai_explanation_level VARCHAR(20) DEFAULT 'detailed', -- 'simple', 'detailed', 'expert'
  ai_response_language VARCHAR(10) DEFAULT 'en',
  ai_auto_suggestions BOOLEAN DEFAULT true,
  ai_voice_enabled BOOLEAN DEFAULT false,

  -- =====================================================
  -- PRIVACY SETTINGS
  -- =====================================================
  profile_visibility VARCHAR(20) DEFAULT 'private', -- 'public', 'friends', 'private'
  show_on_leaderboard BOOLEAN DEFAULT true,
  share_achievements BOOLEAN DEFAULT true,
  allow_parent_view BOOLEAN DEFAULT true,
  anonymous_mode BOOLEAN DEFAULT false,

  -- =====================================================
  -- DATA & STORAGE
  -- =====================================================
  auto_save_enabled BOOLEAN DEFAULT true,
  offline_mode_enabled BOOLEAN DEFAULT false,
  data_sync_wifi_only BOOLEAN DEFAULT false,
  cache_materials BOOLEAN DEFAULT true,

  -- =====================================================
  -- ACCESSIBILITY
  -- =====================================================
  screen_reader_optimized BOOLEAN DEFAULT false,
  reduced_motion BOOLEAN DEFAULT false,
  keyboard_navigation BOOLEAN DEFAULT true,
  text_to_speech_enabled BOOLEAN DEFAULT false,
  dyslexia_friendly_font BOOLEAN DEFAULT false,

  -- =====================================================
  -- CUSTOM SETTINGS (JSON for extensibility)
  -- =====================================================
  custom_settings JSONB DEFAULT '{}',

  -- =====================================================
  -- METADATA
  -- =====================================================
  settings_version INTEGER DEFAULT 1,
  last_synced_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- USER ACTIVITY PREFERENCES (for analytics consent)
-- =====================================================
CREATE TABLE IF NOT EXISTS user_privacy_consent (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Analytics consent
  analytics_consent BOOLEAN DEFAULT true,
  analytics_consent_date TIMESTAMP WITH TIME ZONE,

  -- Marketing consent
  marketing_consent BOOLEAN DEFAULT false,
  marketing_consent_date TIMESTAMP WITH TIME ZONE,

  -- Data sharing consent
  data_sharing_consent BOOLEAN DEFAULT false,
  data_sharing_consent_date TIMESTAMP WITH TIME ZONE,

  -- Third-party integrations consent
  third_party_consent BOOLEAN DEFAULT false,
  third_party_consent_date TIMESTAMP WITH TIME ZONE,

  -- Cookie preferences
  essential_cookies BOOLEAN DEFAULT true,
  performance_cookies BOOLEAN DEFAULT true,
  functional_cookies BOOLEAN DEFAULT true,
  targeting_cookies BOOLEAN DEFAULT false,

  -- GDPR/Privacy
  gdpr_consent BOOLEAN DEFAULT false,
  gdpr_consent_date TIMESTAMP WITH TIME ZONE,
  data_retention_days INTEGER DEFAULT 365,
  right_to_be_forgotten_requested BOOLEAN DEFAULT false,
  right_to_be_forgotten_date TIMESTAMP WITH TIME ZONE,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- USER DEVICES TABLE (for multi-device support)
-- =====================================================
CREATE TABLE IF NOT EXISTS user_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Device identification
  device_id VARCHAR(255) NOT NULL,
  device_name VARCHAR(100),
  device_type VARCHAR(50), -- 'mobile', 'tablet', 'desktop', 'other'
  platform VARCHAR(50), -- 'ios', 'android', 'web', 'windows', 'macos'
  browser VARCHAR(50),
  os_version VARCHAR(50),
  app_version VARCHAR(20),

  -- Push notification token
  push_token TEXT,
  push_token_type VARCHAR(20), -- 'fcm', 'apns', 'web'

  -- Status
  is_active BOOLEAN DEFAULT true,
  is_current BOOLEAN DEFAULT false,
  last_active_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Security
  ip_address INET,
  user_agent TEXT,
  trusted BOOLEAN DEFAULT false,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Unique device per user
  CONSTRAINT unique_user_device UNIQUE (user_id, device_id)
);

-- =====================================================
-- ADD MISSING COLUMNS (for existing tables from older migrations)
-- Must be before indexes that reference these columns
-- =====================================================
DO $$
BEGIN
  -- Add is_active column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_devices' AND column_name = 'is_active'
  ) THEN
    ALTER TABLE user_devices ADD COLUMN is_active BOOLEAN DEFAULT true;
  END IF;

  -- Add is_current column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_devices' AND column_name = 'is_current'
  ) THEN
    ALTER TABLE user_devices ADD COLUMN is_current BOOLEAN DEFAULT false;
  END IF;

  -- Add push_token column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_devices' AND column_name = 'push_token'
  ) THEN
    ALTER TABLE user_devices ADD COLUMN push_token TEXT;
  END IF;

  -- Add push_token_type column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_devices' AND column_name = 'push_token_type'
  ) THEN
    ALTER TABLE user_devices ADD COLUMN push_token_type VARCHAR(20);
  END IF;

  -- Add last_active_at column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_devices' AND column_name = 'last_active_at'
  ) THEN
    ALTER TABLE user_devices ADD COLUMN last_active_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
  END IF;

  -- Add trusted column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_devices' AND column_name = 'trusted'
  ) THEN
    ALTER TABLE user_devices ADD COLUMN trusted BOOLEAN DEFAULT false;
  END IF;
END$$;

-- =====================================================
-- INDEXES
-- =====================================================

-- Primary lookup by user
CREATE INDEX IF NOT EXISTS idx_user_settings_user
  ON user_settings(user_id);

CREATE INDEX IF NOT EXISTS idx_user_privacy_consent_user
  ON user_privacy_consent(user_id);

CREATE INDEX IF NOT EXISTS idx_user_devices_user
  ON user_devices(user_id, is_active);

-- Push token lookup for notifications
CREATE INDEX IF NOT EXISTS idx_user_devices_push
  ON user_devices(push_token)
  WHERE push_token IS NOT NULL AND is_active = true;

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_privacy_consent ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_devices ENABLE ROW LEVEL SECURITY;

-- Settings: Users can manage their own
DROP POLICY IF EXISTS user_settings_all_own ON user_settings;
CREATE POLICY user_settings_all_own ON user_settings
  FOR ALL USING (auth.uid() = user_id);

-- Privacy consent: Users can manage their own
DROP POLICY IF EXISTS user_privacy_consent_all_own ON user_privacy_consent;
CREATE POLICY user_privacy_consent_all_own ON user_privacy_consent
  FOR ALL USING (auth.uid() = user_id);

-- Devices: Users can manage their own
DROP POLICY IF EXISTS user_devices_all_own ON user_devices;
CREATE POLICY user_devices_all_own ON user_devices
  FOR ALL USING (auth.uid() = user_id);

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS user_settings_updated_at_trigger ON user_settings;
CREATE TRIGGER user_settings_updated_at_trigger
  BEFORE UPDATE ON user_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_settings_updated_at();

DROP TRIGGER IF EXISTS user_privacy_consent_updated_at_trigger ON user_privacy_consent;
CREATE TRIGGER user_privacy_consent_updated_at_trigger
  BEFORE UPDATE ON user_privacy_consent
  FOR EACH ROW
  EXECUTE FUNCTION update_settings_updated_at();

DROP TRIGGER IF EXISTS user_devices_updated_at_trigger ON user_devices;
CREATE TRIGGER user_devices_updated_at_trigger
  BEFORE UPDATE ON user_devices
  FOR EACH ROW
  EXECUTE FUNCTION update_settings_updated_at();

-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Function to get or create user settings
CREATE OR REPLACE FUNCTION get_or_create_user_settings(p_user_id UUID)
RETURNS user_settings AS $$
DECLARE
  v_settings user_settings;
BEGIN
  -- Try to get existing settings
  SELECT * INTO v_settings FROM user_settings WHERE user_id = p_user_id;

  -- If not found, create default settings
  IF NOT FOUND THEN
    INSERT INTO user_settings (user_id)
    VALUES (p_user_id)
    RETURNING * INTO v_settings;
  END IF;

  RETURN v_settings;
END;
$$ LANGUAGE plpgsql;

-- Function to reset settings to defaults
CREATE OR REPLACE FUNCTION reset_user_settings_to_default(p_user_id UUID)
RETURNS user_settings AS $$
DECLARE
  v_settings user_settings;
BEGIN
  UPDATE user_settings
  SET
    theme = 'system',
    accent_color = '#6366f1',
    font_size = 'medium',
    compact_mode = false,
    animations_enabled = true,
    high_contrast = false,
    language = 'en',
    date_format = 'MM/DD/YYYY',
    time_format = '12h',
    timezone = 'UTC',
    first_day_of_week = 0,
    default_study_duration = 45,
    break_duration = 10,
    daily_study_goal = 120,
    preferred_study_time = 'morning',
    auto_schedule_tasks = true,
    show_study_tips = true,
    focus_mode_enabled = false,
    default_quiz_difficulty = 'medium',
    show_correct_answers = true,
    enable_quiz_timer = true,
    shuffle_questions = true,
    shuffle_options = true,
    ai_explanation_level = 'detailed',
    ai_response_language = 'en',
    ai_auto_suggestions = true,
    ai_voice_enabled = false,
    profile_visibility = 'private',
    show_on_leaderboard = true,
    share_achievements = true,
    allow_parent_view = true,
    anonymous_mode = false,
    auto_save_enabled = true,
    offline_mode_enabled = false,
    data_sync_wifi_only = false,
    cache_materials = true,
    screen_reader_optimized = false,
    reduced_motion = false,
    keyboard_navigation = true,
    text_to_speech_enabled = false,
    dyslexia_friendly_font = false,
    custom_settings = '{}',
    updated_at = NOW()
  WHERE user_id = p_user_id
  RETURNING * INTO v_settings;

  RETURN v_settings;
END;
$$ LANGUAGE plpgsql;

-- Function to export user settings (for GDPR compliance)
CREATE OR REPLACE FUNCTION export_user_settings(p_user_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'settings', to_jsonb(s),
    'privacy_consent', to_jsonb(p),
    'devices', (
      SELECT jsonb_agg(to_jsonb(d) - 'push_token' - 'ip_address')
      FROM user_devices d
      WHERE d.user_id = p_user_id
    ),
    'exported_at', NOW()
  ) INTO v_result
  FROM user_settings s
  LEFT JOIN user_privacy_consent p ON p.user_id = s.user_id
  WHERE s.user_id = p_user_id;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- DEFAULT DATA
-- =====================================================

-- No default data needed - settings are created on-demand

-- =====================================================
-- GRANTS
-- =====================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON user_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE ON user_privacy_consent TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_devices TO authenticated;

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE user_settings IS 'User preferences and settings for display, study, privacy, etc.';
COMMENT ON TABLE user_privacy_consent IS 'User consent records for GDPR and privacy compliance';
COMMENT ON TABLE user_devices IS 'User devices for multi-device support and push notifications';
COMMENT ON FUNCTION get_or_create_user_settings IS 'Get existing or create default settings for a user';
COMMENT ON FUNCTION reset_user_settings_to_default IS 'Reset all user settings to default values';
COMMENT ON FUNCTION export_user_settings IS 'Export all user settings for GDPR data portability';
