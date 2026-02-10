-- =====================================================
-- STEP 2: CREATE TABLE AND POLICIES
-- Run this after STEP1 completes successfully
-- =====================================================

-- 1. Create user_devices table only if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_devices' AND table_schema = 'public') THEN
        CREATE TABLE public.user_devices (
            id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            device_id VARCHAR(255) UNIQUE,
            device_name VARCHAR(255),
            device_type VARCHAR(50),
            platform VARCHAR(50),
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
        RAISE NOTICE 'user_devices table created';
    ELSE
        RAISE NOTICE 'user_devices table already exists';
    END IF;
END $$;

-- 2. Create indexes
CREATE INDEX IF NOT EXISTS idx_user_devices_user_id ON public.user_devices(user_id);
CREATE INDEX IF NOT EXISTS idx_user_devices_device_id ON public.user_devices(device_id);
CREATE INDEX IF NOT EXISTS idx_user_devices_push_token ON public.user_devices(push_token);

-- 3. Enable RLS
ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;

-- 4. Create new policies
CREATE POLICY "Users can view own devices" ON public.user_devices
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own devices" ON public.user_devices
    FOR ALL USING (auth.uid() = user_id);

SELECT 'Step 2 completed: Table and policies created' as status;
