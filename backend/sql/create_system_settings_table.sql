-- =====================================================
-- Create system_settings table for admin settings
-- Description: Creates table to store system-wide configuration settings
-- Created: 2026-02-09
-- =====================================================

-- Create system_settings table
CREATE TABLE IF NOT EXISTS system_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category VARCHAR(50) NOT NULL,
  settings JSONB NOT NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_category UNIQUE (category)
);

-- Create index for faster lookups by category
CREATE INDEX IF NOT EXISTS idx_system_settings_category ON system_settings(category);

-- Create index for updated_at for sorting
CREATE INDEX IF NOT EXISTS idx_system_settings_updated_at ON system_settings(updated_at DESC);

-- Add comments for documentation
COMMENT ON TABLE system_settings IS 'Stores system-wide configuration settings organized by category';
COMMENT ON COLUMN system_settings.category IS 'Category of settings (platform, ai, security, notifications, storage)';
COMMENT ON COLUMN system_settings.settings IS 'JSON object containing the settings for this category';
COMMENT ON COLUMN system_settings.updated_by IS 'User who last updated these settings';
COMMENT ON COLUMN system_settings.updated_at IS 'When these settings were last updated';

-- Create trigger to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_system_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_system_settings_updated_at
  BEFORE UPDATE ON system_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_system_settings_updated_at();

-- Insert default settings
INSERT INTO system_settings (category, settings, updated_by) VALUES
('platform', '{
  "name": "FIS Learning",
  "version": "1.0.0",
  "maintenance": false,
  "registration": true,
  "emailVerification": true
}', NULL),
('ai', '{
  "enabled": true,
  "defaultProvider": "openai",
  "maxTokens": 4000,
  "temperature": 0.7,
  "rateLimitPerUser": 100,
  "costLimitPerUser": 10.0
}', NULL),
('security', '{
  "sessionTimeout": 24,
  "maxLoginAttempts": 5,
  "passwordMinLength": 8,
  "require2FA": false,
  "logRetention": 90
}', NULL),
('notifications', '{
  "emailEnabled": true,
  "pushEnabled": true,
  "smsEnabled": false,
  "digestFrequency": "daily"
}', NULL),
('storage', '{
  "maxFileSize": 10,
  "allowedTypes": ["pdf", "doc", "docx", "ppt", "pptx", "jpg", "png"],
  "retentionDays": 365
}', NULL)
ON CONFLICT (category) DO NOTHING;

-- Output confirmation
DO $$
BEGIN
  RAISE NOTICE 'system_settings table created successfully';
  RAISE NOTICE 'Indexes created for performance';
  RAISE NOTICE 'Default settings inserted';
  RAISE NOTICE 'Trigger created for automatic updated_at updates';
END$$;
