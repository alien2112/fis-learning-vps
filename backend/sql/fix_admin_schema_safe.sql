-- Fixed Admin Schema - Run this in Supabase SQL Editor
-- This version handles missing columns properly

-- Add missing columns if they don't exist (safe approach)
DO $$
BEGIN
    -- Fix generated_reports table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'generated_reports' AND column_name = 'created_at') THEN
        ALTER TABLE generated_reports ADD COLUMN created_at TIMESTAMPTZ DEFAULT now();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'generated_reports' AND column_name = 'generated_at') THEN
        ALTER TABLE generated_reports ADD COLUMN generated_at TIMESTAMPTZ DEFAULT now();
    END IF;

    -- Fix admin_audit_logs table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'admin_audit_logs' AND column_name = 'created_at') THEN
        ALTER TABLE admin_audit_logs ADD COLUMN created_at TIMESTAMPTZ DEFAULT now();
    END IF;

    -- Fix moderation_queue table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'moderation_queue' AND column_name = 'created_at') THEN
        ALTER TABLE moderation_queue ADD COLUMN created_at TIMESTAMPTZ DEFAULT now();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'moderation_queue' AND column_name = 'updated_at') THEN
        ALTER TABLE moderation_queue ADD COLUMN updated_at TIMESTAMPTZ DEFAULT now();
    END IF;

    -- Fix webhook_deliveries table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'webhook_deliveries' AND column_name = 'created_at') THEN
        ALTER TABLE webhook_deliveries ADD COLUMN created_at TIMESTAMPTZ DEFAULT now();
    END IF;

    -- Fix data_requests table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'data_requests' AND column_name = 'requested_at') THEN
        ALTER TABLE data_requests ADD COLUMN requested_at TIMESTAMPTZ DEFAULT now();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'data_requests' AND column_name = 'deadline_at') THEN
        ALTER TABLE data_requests ADD COLUMN deadline_at TIMESTAMPTZ;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'data_requests' AND column_name = 'processed_at') THEN
        ALTER TABLE data_requests ADD COLUMN processed_at TIMESTAMPTZ;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'data_requests' AND column_name = 'processed_by') THEN
        ALTER TABLE data_requests ADD COLUMN processed_by UUID REFERENCES auth.users(id);
    END IF;

    -- Fix consent_records table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'consent_records' AND column_name = 'created_at') THEN
        ALTER TABLE consent_records ADD COLUMN created_at TIMESTAMPTZ DEFAULT now();
    END IF;

    -- Fix admin_user_roles table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'admin_user_roles' AND column_name = 'is_active') THEN
        ALTER TABLE admin_user_roles ADD COLUMN is_active BOOLEAN DEFAULT true;
    END IF;

    -- Fix admin_permissions table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'admin_permissions' AND column_name = 'is_active') THEN
        ALTER TABLE admin_permissions ADD COLUMN is_active BOOLEAN DEFAULT true;
    END IF;

    -- Fix admin_roles table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'admin_roles' AND column_name = 'is_system_role') THEN
        ALTER TABLE admin_roles ADD COLUMN is_system_role BOOLEAN DEFAULT false;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'admin_roles' AND column_name = 'level') THEN
        ALTER TABLE admin_roles ADD COLUMN level INT DEFAULT 0;
    END IF;

END $$;

-- Update existing records to have proper defaults
UPDATE admin_permissions SET is_active = true WHERE is_active IS NULL;
UPDATE admin_roles SET is_system_role = false WHERE is_system_role IS NULL;
UPDATE admin_roles SET level = 0 WHERE level IS NULL;
UPDATE admin_user_roles SET is_active = true WHERE is_active IS NULL;

-- Create indexes only if columns exist
DO $$
BEGIN
    -- Check if column exists before creating index
    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'generated_reports' AND column_name = 'status') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_generated_reports_status ON generated_reports(status)';
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'generated_reports' AND column_name = 'created_at') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_generated_reports_created_at ON generated_reports(created_at DESC)';
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'moderation_queue' AND column_name = 'status') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_moderation_queue_status ON moderation_queue(status)';
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'moderation_queue' AND column_name = 'created_at') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_moderation_queue_created_at ON moderation_queue(created_at DESC)';
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'data_requests' AND column_name = 'status') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_data_requests_status ON data_requests(status)';
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'data_requests' AND column_name = 'deadline_at') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_data_requests_deadline ON data_requests(deadline_at)';
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'consent_records' AND column_name = 'user_id' AND column_name = 'consent_type') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_consent_records_user_type ON consent_records(user_id, consent_type)';
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'webhook_deliveries' AND column_name = 'status') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status ON webhook_deliveries(status)';
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'webhook_deliveries' AND column_name = 'created_at') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_created_at ON webhook_deliveries(created_at DESC)';
    END IF;
END $$;

-- Insert sample data if tables are empty
INSERT INTO admin_roles (name, display_name, description, level, is_system_role) VALUES
('super_admin', 'Super Administrator', 'Full platform access', 100, true),
('admin', 'Administrator', 'Full access except super admin management', 90, true),
('support_admin', 'Support Admin', 'User management and support operations', 70, true),
('content_admin', 'Content Admin', 'Content moderation and curriculum management', 60, true),
('analytics_viewer', 'Analytics Viewer', 'Read-only access to analytics and reports', 40, true)
ON CONFLICT (name) DO NOTHING;

-- Insert permissions
INSERT INTO admin_permissions (key, name, description, category, is_active) VALUES
('users:read', 'View Users', 'View user directory and profiles', 'users', true),
('users:write', 'Edit Users', 'Create, update, and manage users', 'users', true),
('users:delete', 'Delete Users', 'Soft and hard delete users', 'users', true),
('users:suspend', 'Suspend Users', 'Suspend and reactivate accounts', 'users', true),
('ai:read', 'View AI Usage', 'View AI usage and cost data', 'ai', true),
('ai:write', 'Configure AI', 'Configure AI limits and providers', 'ai', true),
('ai:kill', 'AI Kill Switch', 'Emergency disable AI features', 'ai', true),
('content:read', 'View Content', 'View materials and curriculum', 'content', true),
('content:write', 'Edit Content', 'Manage materials and curriculum', 'content', true),
('content:moderate', 'Moderate Content', 'Review and moderate content', 'content', true),
('analytics:read', 'View Analytics', 'View all analytics dashboards', 'analytics', true),
('reports:manage', 'Manage Reports', 'Create and schedule reports', 'analytics', true),
('system:read', 'View System Health', 'View system health and logs', 'system', true),
('system:write', 'Configure System', 'Configure system settings', 'system', true),
('audit:read', 'View Audit Logs', 'View and export audit logs', 'system', true),
('compliance:read', 'View Compliance', 'View compliance data and DSARs', 'compliance', true),
('compliance:write', 'Process DSARs', 'Process data subject requests', 'compliance', true)
ON CONFLICT (key) DO NOTHING;

-- Assign permissions to super_admin
INSERT INTO admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM admin_roles r, admin_permissions p 
WHERE r.name = 'super_admin'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Assign permissions to admin (except compliance admin)
INSERT INTO admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM admin_roles r, admin_permissions p 
WHERE r.name = 'admin' AND p.key != 'compliance:write'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Insert sample feature flags
INSERT INTO feature_flags (key, name, description, is_enabled, scope, default_value) VALUES
('ai_chat', 'AI Chat', 'Enable AI chat feature', true, 'global', '{"enabled": true}'::jsonb),
('ai_quiz_generate', 'AI Quiz Generation', 'Enable AI quiz generation', true, 'global', '{"enabled": true}'::jsonb),
('ai_summarize', 'AI Summarization', 'Enable AI content summarization', true, 'global', '{"enabled": true}'::jsonb),
('ai_study_plan', 'AI Study Plans', 'Enable AI study plan generation', true, 'global', '{"enabled": true}'::jsonb),
('ai_questions', 'AI Question Generation', 'Enable AI question generation', true, 'global', '{"enabled": true}'::jsonb),
('gamification', 'Gamification', 'Enable points, badges, and leaderboards', true, 'global', '{"enabled": true}'::jsonb),
('parent_link_qr', 'Parent Link QR', 'Enable QR code parent linking', true, 'global', '{"enabled": true}'::jsonb),
('parent_link_code', 'Parent Link Code', 'Enable manual code parent linking', true, 'global', '{"enabled": true}'::jsonb),
('self_registration', 'Self Registration', 'Allow users to self-register', true, 'global', '{"enabled": true}'::jsonb),
('google_oauth', 'Google OAuth', 'Enable Google OAuth login', true, 'global', '{"enabled": true}'::jsonb),
('maintenance_mode', 'Maintenance Mode', 'Put platform in maintenance mode', false, 'global', '{"enabled": false, "message": "Under maintenance"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Insert sample retention policies
INSERT INTO retention_policies (data_type, retention_days, is_active) VALUES
('ai_chat_history', 90, true),
('ai_request_logs', 365, true),
('quiz_attempts', 730, true),
('audit_logs', 1095, true),
('session_logs', 90, true),
('notification_history', 180, true),
('user_accounts_deleted', 30, true),
('moderation_queue', 365, true),
('webhook_deliveries', 90, true)
ON CONFLICT (data_type) DO NOTHING;

-- Create sample admin user if exists
DO $$
DECLARE
    admin_user_id UUID;
BEGIN
    -- Get the first admin user from users table
    SELECT id INTO admin_user_id FROM users WHERE role = 'admin' LIMIT 1;
    
    IF admin_user_id IS NOT NULL THEN
        -- Assign super_admin role to first admin user
        INSERT INTO admin_user_roles (user_id, role_id, assigned_by, is_active)
        SELECT admin_user_id, r.id, admin_user_id, true 
        FROM admin_roles r WHERE r.name = 'super_admin'
        ON CONFLICT (user_id, role_id) DO NOTHING;
        
        RAISE NOTICE 'Assigned super_admin role to user %', admin_user_id;
    END IF;
END $$;
