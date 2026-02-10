-- FIS Learning Admin Dashboard - Database Schema
-- Run this in Supabase SQL Editor

-- ============================================
-- Drop existing tables (for re-runs)
-- ============================================
DROP TABLE IF EXISTS webhook_deliveries CASCADE;
DROP TABLE IF EXISTS webhooks CASCADE;
DROP TABLE IF EXISTS admin_api_keys CASCADE;
DROP TABLE IF EXISTS alert_rules CASCADE;
DROP TABLE IF EXISTS incidents CASCADE;
DROP TABLE IF EXISTS retention_policies CASCADE;
DROP TABLE IF EXISTS consent_records CASCADE;
DROP TABLE IF EXISTS data_requests CASCADE;
DROP TABLE IF EXISTS generated_reports CASCADE;
DROP TABLE IF EXISTS scheduled_reports CASCADE;
DROP TABLE IF EXISTS content_versions CASCADE;
DROP TABLE IF EXISTS moderation_queue CASCADE;
DROP TABLE IF EXISTS detection_rules CASCADE;
DROP TABLE IF EXISTS rate_limit_configs CASCADE;
DROP TABLE IF EXISTS budget_alerts CASCADE;
DROP TABLE IF EXISTS ai_usage_analytics CASCADE;
DROP TABLE IF EXISTS feature_flags CASCADE;
DROP TABLE IF EXISTS admin_audit_logs CASCADE;
DROP TABLE IF EXISTS admin_user_roles CASCADE;
DROP TABLE IF EXISTS admin_role_permissions CASCADE;
DROP TABLE IF EXISTS admin_permissions CASCADE;
DROP TABLE IF EXISTS admin_roles CASCADE;
DROP TABLE IF EXISTS notification_templates CASCADE;
DROP TABLE IF EXISTS admin_preferences CASCADE;

-- ============================================
-- Phase 1: Foundation - RBAC Tables
-- ============================================

-- Admin Roles (custom roles beyond the basic student/parent/teacher/admin)
CREATE TABLE admin_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) UNIQUE NOT NULL, -- super_admin, admin, support_admin, content_admin, analytics_viewer, teacher
    display_name VARCHAR(100) NOT NULL,
    description TEXT,
    level INT DEFAULT 0, -- Higher number = more permissions (super_admin = 100)
    is_system_role BOOLEAN DEFAULT false, -- Cannot be deleted
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Granular Permissions
CREATE TABLE admin_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key VARCHAR(100) UNIQUE NOT NULL, -- users:read, users:write, users:delete, ai:read, ai:write, etc.
    name VARCHAR(100) NOT NULL,
    description TEXT,
    category VARCHAR(50) NOT NULL, -- users, ai, content, analytics, system, compliance
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Role-Permission Mapping
CREATE TABLE admin_role_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id UUID NOT NULL REFERENCES admin_roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES admin_permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(role_id, permission_id)
);

-- User Admin Role Assignment (extends existing users.role)
CREATE TABLE admin_user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES admin_roles(id) ON DELETE CASCADE,
    assigned_by UUID REFERENCES auth.users(id),
    assigned_at TIMESTAMPTZ DEFAULT now(),
    expires_at TIMESTAMPTZ, -- For temporary admin access
    is_active BOOLEAN DEFAULT true,
    UNIQUE(user_id, role_id)
);

-- ============================================
-- Phase 1: Foundation - Audit Log
-- ============================================

CREATE TABLE admin_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES auth.users(id), -- Who performed the action
    actor_role VARCHAR(50),
    action VARCHAR(50) NOT NULL, -- create, update, delete, suspend, login, etc.
    resource_type VARCHAR(50) NOT NULL, -- user, content, ai_config, system, etc.
    resource_id UUID, -- Target resource ID
    resource_name TEXT, -- Human-readable identifier
    details JSONB, -- Full before/after state, metadata
    ip_address INET,
    user_agent TEXT,
    session_id TEXT,
    severity VARCHAR(20) DEFAULT 'info', -- info, warning, critical
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for audit log queries
DROP INDEX IF EXISTS idx_audit_logs_actor;
DROP INDEX IF EXISTS idx_audit_logs_resource;
DROP INDEX IF EXISTS idx_audit_logs_action;
DROP INDEX IF EXISTS idx_audit_logs_created_at;
CREATE INDEX idx_audit_logs_actor ON admin_audit_logs(actor_id);
CREATE INDEX idx_audit_logs_resource ON admin_audit_logs(resource_type, resource_id);
CREATE INDEX idx_audit_logs_action ON admin_audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON admin_audit_logs(created_at DESC);

-- ============================================
-- Phase 2: AI Governance - Feature Flags
-- ============================================

CREATE TABLE feature_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    is_enabled BOOLEAN DEFAULT true,
    scope VARCHAR(20) DEFAULT 'global', -- global, role, user
    scope_targets JSONB, -- { "roles": ["student"], "users": ["uuid"] } if scoped
    default_value JSONB,
    metadata JSONB, -- Provider-specific settings
    created_by UUID REFERENCES auth.users(id),
    updated_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- AI Usage Tracking (extends existing ai_requests table)
CREATE TABLE ai_usage_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date DATE NOT NULL,
    user_id UUID REFERENCES auth.users(id),
    role VARCHAR(20),
    feature VARCHAR(50) NOT NULL, -- quiz_generate, chat, summarize, study_plan, questions
    provider VARCHAR(50) NOT NULL,
    model VARCHAR(100),
    request_count INT DEFAULT 0,
    token_input INT DEFAULT 0,
    token_output INT DEFAULT 0,
    estimated_cost_usd DECIMAL(10, 6) DEFAULT 0,
    success_count INT DEFAULT 0,
    error_count INT DEFAULT 0,
    avg_latency_ms INT DEFAULT 0,
    UNIQUE(date, user_id, feature, provider)
);

DROP INDEX IF EXISTS idx_ai_usage_date;
DROP INDEX IF EXISTS idx_ai_usage_user;
DROP INDEX IF EXISTS idx_ai_usage_feature;
CREATE INDEX idx_ai_usage_date ON ai_usage_analytics(date DESC);
CREATE INDEX idx_ai_usage_user ON ai_usage_analytics(user_id);
CREATE INDEX idx_ai_usage_feature ON ai_usage_analytics(feature);

-- Budget Alerts
CREATE TABLE budget_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_type VARCHAR(50) NOT NULL, -- daily, monthly, per_user
    threshold_percent INT NOT NULL, -- 50, 75, 90, 100
    is_triggered BOOLEAN DEFAULT false,
    triggered_at TIMESTAMPTZ,
    acknowledged_by UUID REFERENCES auth.users(id),
    acknowledged_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- Phase 2: AI Governance - Rate Limit Config
-- ============================================

CREATE TABLE rate_limit_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    scope VARCHAR(20) NOT NULL, -- global, role, user, ip
    scope_target VARCHAR(100), -- role name, user_id, or 'default'
    limit_type VARCHAR(50) NOT NULL, -- requests_per_hour, daily_cost, monthly_cost
    max_value INT NOT NULL,
    window_ms BIGINT,
    is_active BOOLEAN DEFAULT true,
    created_by UUID REFERENCES auth.users(id),
    updated_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(scope, scope_target, limit_type)
);

-- ============================================
-- Phase 3: Safety & Content - Moderation
-- ============================================

CREATE TABLE detection_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    rule_type VARCHAR(50) NOT NULL, -- keyword, pattern, ai_classification, anomaly
    target VARCHAR(50) NOT NULL, -- chat_prompt, chat_response, quiz_content, user_upload
    conditions JSONB NOT NULL, -- { "keywords": [...], "pattern": "regex", "threshold": 0.8 }
    severity VARCHAR(20) DEFAULT 'medium', -- low, medium, high, critical
    is_active BOOLEAN DEFAULT true,
    auto_action VARCHAR(50), -- flag, block, notify, none
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE moderation_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content_type VARCHAR(50) NOT NULL, -- chat_message, quiz, material, summary
    content_id UUID NOT NULL,
    user_id UUID REFERENCES auth.users(id),
    triggered_by_rule_id UUID REFERENCES detection_rules(id),
    trigger_reason TEXT,
    severity VARCHAR(20) NOT NULL,
    content_preview TEXT, -- Snippet for quick review
    full_content JSONB, -- Complete content
    status VARCHAR(20) DEFAULT 'pending', -- pending, reviewing, resolved, escalated
    assigned_to UUID REFERENCES auth.users(id),
    resolution VARCHAR(50), -- approved, rejected, warning_suspended, escalated
    resolution_notes TEXT,
    resolved_by UUID REFERENCES auth.users(id),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

DROP INDEX IF EXISTS idx_moderation_status;
DROP INDEX IF EXISTS idx_moderation_severity;
DROP INDEX IF EXISTS idx_moderation_assigned;
DROP INDEX IF EXISTS idx_moderation_created;
CREATE INDEX idx_moderation_status ON moderation_queue(status);
CREATE INDEX idx_moderation_severity ON moderation_queue(severity);
CREATE INDEX idx_moderation_assigned ON moderation_queue(assigned_to);
CREATE INDEX idx_moderation_created ON moderation_queue(created_at DESC);

-- ============================================
-- Phase 3: Safety & Content - Content Versions
-- ============================================

CREATE TABLE content_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content_type VARCHAR(50) NOT NULL, -- material, quiz, study_plan
    content_id UUID NOT NULL,
    version_number INT NOT NULL,
    content_data JSONB NOT NULL,
    changed_by UUID REFERENCES auth.users(id),
    change_summary TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(content_type, content_id, version_number)
);

-- ============================================
-- Phase 4: Analytics & Reporting
-- ============================================

CREATE TABLE scheduled_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    report_type VARCHAR(50) NOT NULL, -- user_activity, ai_usage, learning_outcomes, safety
    format VARCHAR(20) DEFAULT 'pdf', -- pdf, csv, xlsx
    frequency VARCHAR(20) NOT NULL, -- daily, weekly, monthly
    schedule_config JSONB, -- { "dayOfWeek": 1, "hour": 9 }
    filters JSONB, -- Report-specific filters
    recipients JSONB, -- ["admin@example.com"]
    created_by UUID REFERENCES auth.users(id),
    is_active BOOLEAN DEFAULT true,
    last_run_at TIMESTAMPTZ,
    next_run_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE generated_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    schedule_id UUID REFERENCES scheduled_reports(id),
    report_type VARCHAR(50) NOT NULL,
    format VARCHAR(20) NOT NULL,
    date_range_start TIMESTAMPTZ,
    date_range_end TIMESTAMPTZ,
    file_url TEXT,
    file_size_bytes INT,
    status VARCHAR(20) DEFAULT 'generating', -- generating, completed, failed
    error_message TEXT,
    generated_by UUID REFERENCES auth.users(id),
    generated_at TIMESTAMPTZ DEFAULT now(),
    expires_at TIMESTAMPTZ -- Auto-delete after retention period
);

-- ============================================
-- Phase 5: Compliance & Data
-- ============================================

CREATE TABLE data_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_type VARCHAR(50) NOT NULL, -- access, erasure, portability
    user_id UUID NOT NULL REFERENCES auth.users(id),
    status VARCHAR(20) DEFAULT 'pending', -- pending, processing, completed, rejected
    requested_at TIMESTAMPTZ DEFAULT now(),
    deadline_at TIMESTAMPTZ, -- 30 days for GDPR
    processed_at TIMESTAMPTZ,
    processed_by UUID REFERENCES auth.users(id),
    result_url TEXT, -- For access/portability
    notes TEXT,
    rejection_reason TEXT
);

CREATE TABLE consent_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id),
    consent_type VARCHAR(50) NOT NULL, -- tos, privacy, marketing, parental, data_processing
    version VARCHAR(20) NOT NULL,
    is_granted BOOLEAN NOT NULL,
    granted_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    ip_address INET,
    user_agent TEXT,
    metadata JSONB, -- { "parent_email": "...", "verification_method": "email" }
    created_at TIMESTAMPTZ DEFAULT now()
);

DROP INDEX IF EXISTS idx_consent_user;
CREATE INDEX idx_consent_user ON consent_records(user_id, consent_type);

-- Data Retention Policies
CREATE TABLE retention_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_type VARCHAR(50) UNIQUE NOT NULL, -- ai_chat, audit_logs, quiz_attempts, notifications
    retention_days INT NOT NULL,
    is_active BOOLEAN DEFAULT true,
    last_purge_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- Phase 5: Incidents & Alerts
-- ============================================

CREATE TABLE incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(200) NOT NULL,
    description TEXT,
    severity VARCHAR(20) NOT NULL, -- low, medium, high, critical
    status VARCHAR(20) DEFAULT 'investigating', -- investigating, identified, monitoring, resolved
    detected_at TIMESTAMPTZ DEFAULT now(),
    acknowledged_by UUID REFERENCES auth.users(id),
    acknowledged_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES auth.users(id),
    root_cause TEXT,
    post_mortem TEXT,
    metadata JSONB
);

CREATE TABLE alert_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    condition_type VARCHAR(50) NOT NULL, -- error_rate, latency, budget, safety_rate
    threshold_value DECIMAL(10, 2) NOT NULL,
    duration_minutes INT DEFAULT 5,
    is_active BOOLEAN DEFAULT true,
    notification_channels JSONB, -- ["push", "email", "webhook"]
    last_triggered_at TIMESTAMPTZ,
    trigger_count INT DEFAULT 0,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- Phase 5: API Keys & Webhooks
-- ============================================

CREATE TABLE admin_api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    key_hash VARCHAR(255) NOT NULL, -- SHA-256 hash of the key
    key_prefix VARCHAR(10), -- First 8 chars for display
    permissions JSONB, -- ["users:read", "analytics:read"]
    created_by UUID REFERENCES auth.users(id),
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    is_active BOOLEAN DEFAULT true,
    revoked_at TIMESTAMPTZ,
    revoked_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE webhooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    url TEXT NOT NULL,
    secret_hash VARCHAR(255), -- For HMAC signature
    events JSONB NOT NULL, -- ["user.created", "ai.limit_reached"]
    is_active BOOLEAN DEFAULT true,
    created_by UUID REFERENCES auth.users(id),
    last_delivery_at TIMESTAMPTZ,
    last_error TEXT,
    retry_count INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    webhook_id UUID REFERENCES webhooks(id) ON DELETE CASCADE,
    event VARCHAR(50) NOT NULL,
    payload JSONB NOT NULL,
    response_status INT,
    response_body TEXT,
    attempt_count INT DEFAULT 1,
    delivered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- Phase 5: Admin Preferences
-- ============================================

CREATE TABLE admin_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    theme VARCHAR(20) DEFAULT 'light', -- light, dark
    language VARCHAR(10) DEFAULT 'en',
    timezone VARCHAR(50) DEFAULT 'UTC',
    default_date_range VARCHAR(20) DEFAULT '7d', -- 7d, 30d, 90d
    notification_settings JSONB DEFAULT '{"email": true, "push": true}'::jsonb,
    dashboard_layout JSONB, -- Widget positions
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- Notification Templates
-- ============================================

CREATE TABLE notification_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    subject TEXT,
    body TEXT NOT NULL, -- With {{variable}} placeholders
    type VARCHAR(20) NOT NULL, -- in_app, push, email
    language VARCHAR(10) DEFAULT 'en',
    variables JSONB, -- ["student_name", "quiz_score"]
    is_active BOOLEAN DEFAULT true,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- Seed Data
-- ============================================

-- Insert default admin roles
INSERT INTO admin_roles (name, display_name, description, level, is_system_role) VALUES
('super_admin', 'Super Administrator', 'Full platform access. Cannot be suspended.', 100, true),
('admin', 'Administrator', 'Full access except super admin management.', 90, true),
('support_admin', 'Support Admin', 'User management and support operations.', 70, true),
('content_admin', 'Content Admin', 'Content moderation and curriculum management.', 60, true),
('analytics_viewer', 'Analytics Viewer', 'Read-only access to analytics and reports.', 40, true),
('teacher', 'Teacher', 'Scoped access to assigned students only.', 30, true);

-- Insert default permissions
INSERT INTO admin_permissions (key, name, description, category) VALUES
-- User Management
('users:read', 'View Users', 'View user directory and profiles', 'users'),
('users:write', 'Edit Users', 'Create, update, and manage users', 'users'),
('users:delete', 'Delete Users', 'Soft and hard delete users', 'users'),
('users:suspend', 'Suspend Users', 'Suspend and reactivate accounts', 'users'),
('roles:manage', 'Manage Roles', 'Assign and manage admin roles', 'users'),
-- AI Management
('ai:read', 'View AI Usage', 'View AI usage and cost data', 'ai'),
('ai:write', 'Configure AI', 'Configure AI limits and providers', 'ai'),
('ai:kill', 'AI Kill Switch', 'Emergency disable AI features', 'ai'),
('ai:review', 'Review AI Content', 'Review AI-generated content', 'ai'),
-- Content Management
('content:read', 'View Content', 'View materials and curriculum', 'content'),
('content:write', 'Edit Content', 'Manage materials and curriculum', 'content'),
('content:moderate', 'Moderate Content', 'Review and moderate content', 'content'),
('banners:manage', 'Manage Banners', 'Create and manage banners', 'content'),
-- Analytics
('analytics:read', 'View Analytics', 'View all analytics dashboards', 'analytics'),
('reports:manage', 'Manage Reports', 'Create and schedule reports', 'analytics'),
-- System
('system:read', 'View System Health', 'View system health and logs', 'system'),
('system:write', 'Configure System', 'Configure system settings', 'system'),
('audit:read', 'View Audit Logs', 'View and export audit logs', 'system'),
-- Compliance
('compliance:read', 'View Compliance', 'View compliance data and DSARs', 'compliance'),
('compliance:write', 'Process DSARs', 'Process data subject requests', 'compliance'),
('compliance:admin', 'Compliance Admin', 'Manage compliance policies', 'compliance');

-- Assign permissions to roles
-- Super Admin gets everything
INSERT INTO admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM admin_roles r, admin_permissions p WHERE r.name = 'super_admin'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Admin gets everything except compliance:admin
INSERT INTO admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM admin_roles r, admin_permissions p 
WHERE r.name = 'admin' AND p.key != 'compliance:admin'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Support Admin: users + audit
INSERT INTO admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM admin_roles r, admin_permissions p 
WHERE r.name = 'support_admin' AND p.category IN ('users', 'system') AND p.key LIKE 'audit:%' OR p.key LIKE 'users:%'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Content Admin: content + ai review
INSERT INTO admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM admin_roles r, admin_permissions p 
WHERE r.name = 'content_admin' AND (p.category = 'content' OR p.key = 'ai:review')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Analytics Viewer: analytics only
INSERT INTO admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM admin_roles r, admin_permissions p 
WHERE r.name = 'analytics_viewer' AND p.category = 'analytics'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Teacher: limited users (their students)
INSERT INTO admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM admin_roles r, admin_permissions p 
WHERE r.name = 'teacher' AND p.key = 'users:read'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Insert default retention policies
INSERT INTO retention_policies (data_type, retention_days, is_active) VALUES
('ai_chat_history', 90, true),
('ai_request_logs', 365, true),
('quiz_attempts', 730, true),
('audit_logs', 1095, true), -- 3 years
('session_logs', 90, true),
('notification_history', 180, true),
('user_accounts_deleted', 30, true)
ON CONFLICT (data_type) DO NOTHING;

-- Insert default feature flags
INSERT INTO feature_flags (key, name, description, is_enabled, scope, default_value) VALUES
('ai_chat', 'AI Chat', 'Enable AI chat feature', true, 'global', '{"enabled": true}'::jsonb),
('ai_quiz_generate', 'AI Quiz Generation', 'Enable AI quiz generation', true, 'global', '{"enabled": true}'::jsonb),
('ai_summarize', 'AI Summarization', 'Enable AI content summarization', true, 'global', '{"enabled": true}'::jsonb),
('ai_study_plan', 'AI Study Plans', 'Enable AI study plan generation', true, 'global', '{"enabled": true}'::jsonb),
('gamification', 'Gamification', 'Enable points, badges, and leaderboards', true, 'global', '{"enabled": true}'::jsonb),
('parent_link_qr', 'Parent Link QR', 'Enable QR code parent linking', true, 'global', '{"enabled": true}'::jsonb),
('parent_link_code', 'Parent Link Code', 'Enable manual code parent linking', true, 'global', '{"enabled": true}'::jsonb),
('self_registration', 'Self Registration', 'Allow users to self-register', true, 'global', '{"enabled": true}'::jsonb),
('google_oauth', 'Google OAuth', 'Enable Google OAuth login', true, 'global', '{"enabled": true}'::jsonb),
('maintenance_mode', 'Maintenance Mode', 'Put platform in maintenance mode', false, 'global', '{"enabled": false, "message": "Under maintenance"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Add RLS policies (admin service role bypasses RLS)
ALTER TABLE admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE moderation_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin tables service role access" ON admin_roles FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Admin tables service role access" ON admin_permissions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Admin tables service role access" ON admin_role_permissions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Admin tables service role access" ON admin_user_roles FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Admin tables service role access" ON admin_audit_logs FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Admin tables service role access" ON feature_flags FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Admin tables service role access" ON moderation_queue FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Admin tables service role access" ON data_requests FOR ALL USING (true) WITH CHECK (true);
