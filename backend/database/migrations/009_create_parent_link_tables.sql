-- =====================================================
-- Parent-Student Link System Migration
-- Description: Secure parent-student linking with OTP support, audit logging, and approval flows
-- =====================================================

-- Create enum for link request status
DO $$
BEGIN
  CREATE TYPE link_request_status AS ENUM ('pending', 'approved', 'rejected', 'expired');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for audit action types
DO $$
BEGIN
  CREATE TYPE audit_action_type AS ENUM (
    'request_created',
    'request_approved',
    'request_rejected',
    'request_expired',
    'link_created',
    'link_revoked',
    'otp_generated',
    'otp_verified',
    'otp_failed',
    'active_child_changed'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- =====================================================
-- PARENT LINK REQUESTS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS parent_link_requests (
  request_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- OTP fields (DEPRECATED - OTP flow removed, use QR code linking instead)
  -- These fields are kept for backward compatibility with existing data
  otp_hash VARCHAR(255), -- Hashed OTP using bcrypt (DEPRECATED)
  otp_salt VARCHAR(255), -- Salt for additional security (DEPRECATED)
  otp_expires_at TIMESTAMP WITH TIME ZONE, -- (DEPRECATED)
  otp_attempts INTEGER DEFAULT 0, -- Track failed OTP attempts (DEPRECATED)
  max_otp_attempts INTEGER DEFAULT 3, -- Max OTP verification attempts (DEPRECATED)

  -- Request status and metadata
  status link_request_status DEFAULT 'pending',
  request_message TEXT, -- Optional message from parent
  rejection_reason TEXT, -- Optional reason if rejected by student

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() + INTERVAL '24 hours'), -- Request expires after 24 hours
  approved_at TIMESTAMP WITH TIME ZONE,
  rejected_at TIMESTAMP WITH TIME ZONE,

  -- Metadata
  ip_address VARCHAR(45), -- IPv4 or IPv6
  user_agent TEXT,

  -- Constraints
  CONSTRAINT unique_pending_request UNIQUE (parent_user_id, student_user_id, status),
  CONSTRAINT valid_otp_expiry CHECK (otp_expires_at IS NULL OR otp_expires_at > created_at),
  CONSTRAINT valid_max_attempts CHECK (max_otp_attempts > 0),
  CONSTRAINT different_users CHECK (parent_user_id != student_user_id)
);

-- =====================================================
-- PARENT LINKS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS parent_links (
  link_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Link status
  is_active BOOLEAN DEFAULT true, -- Can be temporarily deactivated without deleting
  is_active_child BOOLEAN DEFAULT false, -- Currently selected child for parent

  -- Permissions (future-proofing for granular permissions)
  can_view_progress BOOLEAN DEFAULT true,
  can_view_quizzes BOOLEAN DEFAULT true,
  can_view_study_plans BOOLEAN DEFAULT true,
  can_view_gamification BOOLEAN DEFAULT true,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  revoked_at TIMESTAMP WITH TIME ZONE,
  revoked_by UUID REFERENCES auth.users(id), -- Who revoked the link (parent or student)

  -- Metadata
  linked_via VARCHAR(50) DEFAULT 'in_app', -- 'in_app', 'qr', or 'otp' (otp deprecated)
  original_request_id UUID REFERENCES parent_link_requests(request_id),

  -- Constraints
  CONSTRAINT unique_parent_student_link UNIQUE (parent_user_id, student_user_id),
  CONSTRAINT different_link_users CHECK (parent_user_id != student_user_id),
  CONSTRAINT revoked_consistency CHECK (
    (revoked_at IS NULL AND revoked_by IS NULL) OR
    (revoked_at IS NOT NULL AND revoked_by IS NOT NULL)
  )
);

-- =====================================================
-- AUDIT LOGS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS parent_link_audit_logs (
  audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Actor information
  actor_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_role VARCHAR(50), -- parent, student, admin

  -- Action details
  action audit_action_type NOT NULL,
  target_type VARCHAR(50), -- 'request' or 'link'
  target_id UUID, -- request_id or link_id

  -- Affected users
  parent_user_id UUID REFERENCES auth.users(id),
  student_user_id UUID REFERENCES auth.users(id),

  -- Additional metadata
  metadata JSONB DEFAULT '{}'::jsonb, -- Additional context (IP, user agent, etc.)
  success BOOLEAN DEFAULT true,
  error_message TEXT,

  -- Timestamp
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Constraints
  CONSTRAINT valid_target CHECK (
    (target_type IN ('request', 'link') AND target_id IS NOT NULL) OR
    (target_type IS NULL AND target_id IS NULL)
  )
);

-- =====================================================
-- STUDENT PREFERENCES TABLE (for opt-out settings)
-- =====================================================
CREATE TABLE IF NOT EXISTS student_link_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Opt-out settings
  allow_parent_requests BOOLEAN DEFAULT true, -- Can parents send link requests
  require_approval BOOLEAN DEFAULT true, -- Always require student approval (even with OTP)
  auto_reject_unknown BOOLEAN DEFAULT false, -- Auto-reject requests from unknown emails

  -- Notification preferences
  notify_on_request BOOLEAN DEFAULT true,
  notify_on_link_created BOOLEAN DEFAULT true,
  notify_on_link_revoked BOOLEAN DEFAULT true,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- OTP RATE LIMITING TABLE (DEPRECATED)
-- Note: This table is deprecated as OTP flow has been removed in favor of QR code linking
-- It is kept for backward compatibility with existing data
-- =====================================================
CREATE TABLE IF NOT EXISTS parent_link_otp_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Rate limiting (DEPRECATED)
  otp_count INTEGER DEFAULT 1,
  window_start TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  window_end TIMESTAMP WITH TIME ZONE DEFAULT (NOW() + INTERVAL '1 hour'),

  -- Metadata (DEPRECATED)
  last_request_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ip_addresses TEXT[], -- Track IPs for abuse detection

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT unique_rate_limit_pair UNIQUE (parent_user_id, student_user_id)
);

-- =====================================================
-- INDEXES FOR PERFORMANCE
-- =====================================================

-- Parent link requests indexes
CREATE INDEX IF NOT EXISTS idx_parent_link_requests_parent ON parent_link_requests(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_parent_link_requests_student ON parent_link_requests(student_user_id);
CREATE INDEX IF NOT EXISTS idx_parent_link_requests_status ON parent_link_requests(status);
CREATE INDEX IF NOT EXISTS idx_parent_link_requests_expires ON parent_link_requests(expires_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_parent_link_requests_created ON parent_link_requests(created_at DESC);

-- Parent links indexes
CREATE INDEX IF NOT EXISTS idx_parent_links_parent ON parent_links(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_parent_links_student ON parent_links(student_user_id);
CREATE INDEX IF NOT EXISTS idx_parent_links_active ON parent_links(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_parent_links_active_child ON parent_links(parent_user_id, is_active_child) WHERE is_active_child = true;
CREATE INDEX IF NOT EXISTS idx_parent_links_created ON parent_links(created_at DESC);

-- Audit logs indexes
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON parent_link_audit_logs(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON parent_link_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON parent_link_audit_logs(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_parent ON parent_link_audit_logs(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_student ON parent_link_audit_logs(student_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON parent_link_audit_logs(created_at DESC);

-- Rate limiting indexes
CREATE INDEX IF NOT EXISTS idx_otp_rate_limits_parent ON parent_link_otp_rate_limits(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_otp_rate_limits_window ON parent_link_otp_rate_limits(window_end);

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Update updated_at timestamp on parent_link_requests
CREATE OR REPLACE FUNCTION update_parent_link_requests_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_parent_link_requests_updated_at
  BEFORE UPDATE ON parent_link_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_parent_link_requests_updated_at();

-- Update updated_at timestamp on parent_links
CREATE OR REPLACE FUNCTION update_parent_links_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_parent_links_updated_at
  BEFORE UPDATE ON parent_links
  FOR EACH ROW
  EXECUTE FUNCTION update_parent_links_updated_at();

-- Ensure only one active child per parent
CREATE OR REPLACE FUNCTION ensure_single_active_child()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_active_child = true THEN
    -- Deactivate all other children for this parent
    UPDATE parent_links
    SET is_active_child = false
    WHERE parent_user_id = NEW.parent_user_id
      AND link_id != NEW.link_id
      AND is_active_child = true;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_ensure_single_active_child
  BEFORE INSERT OR UPDATE ON parent_links
  FOR EACH ROW
  WHEN (NEW.is_active_child = true)
  EXECUTE FUNCTION ensure_single_active_child();

-- Auto-create student preferences when user registers as student
CREATE OR REPLACE FUNCTION create_student_preferences()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role = 'student' THEN
    INSERT INTO student_link_preferences (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Note: This trigger assumes there's a 'users' table. Adjust table name if needed.
CREATE TRIGGER trigger_create_student_preferences
  AFTER INSERT ON users
  FOR EACH ROW
  EXECUTE FUNCTION create_student_preferences();

-- =====================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE parent_link_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_link_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_link_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_link_otp_rate_limits ENABLE ROW LEVEL SECURITY;

-- RLS Policies for parent_link_requests
-- Parents can view their own requests
CREATE POLICY parent_link_requests_parent_select ON parent_link_requests
  FOR SELECT USING (auth.uid() = parent_user_id);

-- Students can view requests sent to them
CREATE POLICY parent_link_requests_student_select ON parent_link_requests
  FOR SELECT USING (auth.uid() = student_user_id);

-- Parents can insert their own requests
CREATE POLICY parent_link_requests_parent_insert ON parent_link_requests
  FOR INSERT WITH CHECK (auth.uid() = parent_user_id);

-- Students can update requests sent to them (approve/reject)
CREATE POLICY parent_link_requests_student_update ON parent_link_requests
  FOR UPDATE USING (auth.uid() = student_user_id);

-- Parents can update their own requests (for OTP confirmation)
CREATE POLICY parent_link_requests_parent_update ON parent_link_requests
  FOR UPDATE USING (auth.uid() = parent_user_id);

-- RLS Policies for parent_links
-- Parents can view their links
CREATE POLICY parent_links_parent_select ON parent_links
  FOR SELECT USING (auth.uid() = parent_user_id);

-- Students can view links to them
CREATE POLICY parent_links_student_select ON parent_links
  FOR SELECT USING (auth.uid() = student_user_id);

-- Both parent and student can update links (for revocation, active child)
CREATE POLICY parent_links_parent_update ON parent_links
  FOR UPDATE USING (auth.uid() = parent_user_id);

CREATE POLICY parent_links_student_update ON parent_links
  FOR UPDATE USING (auth.uid() = student_user_id);

-- RLS Policies for audit logs
-- Users can view audit logs where they are the actor, parent, or student
CREATE POLICY audit_logs_user_select ON parent_link_audit_logs
  FOR SELECT USING (
    auth.uid() = actor_user_id OR
    auth.uid() = parent_user_id OR
    auth.uid() = student_user_id
  );

-- RLS Policies for student preferences
-- Students can view and update their own preferences
CREATE POLICY student_preferences_select ON student_link_preferences
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY student_preferences_update ON student_link_preferences
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY student_preferences_insert ON student_link_preferences
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Function to check if a student allows parent requests
CREATE OR REPLACE FUNCTION student_allows_parent_requests(student_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  allows BOOLEAN;
BEGIN
  SELECT COALESCE(allow_parent_requests, true)
  INTO allows
  FROM student_link_preferences
  WHERE user_id = student_id;

  RETURN COALESCE(allows, true); -- Default to true if no preference set
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get active child for parent
CREATE OR REPLACE FUNCTION get_active_child(parent_id UUID)
RETURNS UUID AS $$
DECLARE
  active_student_id UUID;
BEGIN
  SELECT student_user_id
  INTO active_student_id
  FROM parent_links
  WHERE parent_user_id = parent_id
    AND is_active = true
    AND is_active_child = true
    AND revoked_at IS NULL
  LIMIT 1;

  RETURN active_student_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to count active links for a parent-student pair
CREATE OR REPLACE FUNCTION count_active_links(parent_id UUID, student_id UUID)
RETURNS INTEGER AS $$
DECLARE
  link_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO link_count
  FROM parent_links
  WHERE parent_user_id = parent_id
    AND student_user_id = student_id
    AND is_active = true
    AND revoked_at IS NULL;

  RETURN link_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

-- Grant appropriate permissions (adjust based on your user roles)
GRANT SELECT, INSERT, UPDATE ON parent_link_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE ON parent_links TO authenticated;
GRANT SELECT, INSERT ON parent_link_audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON student_link_preferences TO authenticated;
GRANT SELECT, INSERT, UPDATE ON parent_link_otp_rate_limits TO authenticated;

-- Grant sequence usage
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- =====================================================
-- COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON TABLE parent_link_requests IS 'Stores parent-student link requests (OTP fields deprecated, use QR linking)';
COMMENT ON TABLE parent_links IS 'Stores approved parent-student relationships';
COMMENT ON TABLE parent_link_audit_logs IS 'Audit trail for all parent-link related actions';
COMMENT ON TABLE student_link_preferences IS 'Student preferences for parent linking';
COMMENT ON TABLE parent_link_otp_rate_limits IS '[DEPRECATED] Rate limiting for OTP generation - OTP flow removed';

COMMENT ON COLUMN parent_link_requests.otp_hash IS '[DEPRECATED] Bcrypt hash of the 6-digit OTP - use QR linking instead';
COMMENT ON COLUMN parent_link_requests.otp_salt IS '[DEPRECATED] Salt used for OTP hashing - use QR linking instead';
COMMENT ON COLUMN parent_link_requests.expires_at IS 'Request automatically expires after this timestamp';
COMMENT ON COLUMN parent_links.is_active_child IS 'Indicates the currently selected child for parent view';
COMMENT ON COLUMN parent_links.can_view_progress IS 'Permission flag for viewing student progress';

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================
