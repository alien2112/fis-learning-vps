-- =====================================================
-- USER DEVICES TABLE - Missing from main schema
-- =====================================================

-- User devices table for FCM tokens and device management
CREATE TABLE IF NOT EXISTS public.user_devices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    device_id VARCHAR(255) UNIQUE, -- Unique device identifier from Flutter
    device_name VARCHAR(255),
    device_type VARCHAR(50), -- ios, android, web, desktop
    platform VARCHAR(50), -- Same as device_type for compatibility
    browser VARCHAR(100),
    os_version VARCHAR(100),
    push_token VARCHAR(500),
    push_token_type VARCHAR(50) DEFAULT 'fcm',
    is_active BOOLEAN DEFAULT TRUE,
    is_current BOOLEAN DEFAULT FALSE,
    trusted BOOLEAN DEFAULT FALSE,
    last_active_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_user_devices_user_id ON public.user_devices(user_id);
CREATE INDEX IF NOT EXISTS idx_user_devices_device_id ON public.user_devices(device_id);
CREATE INDEX IF NOT EXISTS idx_user_devices_push_token ON public.user_devices(push_token);
CREATE INDEX IF NOT EXISTS idx_user_devices_active ON public.user_devices(is_active, last_active_at DESC);

-- Enable RLS
ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view own devices" ON public.user_devices
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own devices" ON public.user_devices
    FOR ALL USING (auth.uid() = user_id);

-- Trigger for updated_at
CREATE TRIGGER update_user_devices_updated_at BEFORE UPDATE ON public.user_devices
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
