-- =====================================================
-- Migration 037: Create moderation_queue table
-- Purpose: Track flagged content for admin review
-- =====================================================

-- Create moderation_queue table
CREATE TABLE IF NOT EXISTS moderation_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reported_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resource_type VARCHAR(100) NOT NULL,
  resource_id UUID NOT NULL,
  resource_content TEXT,
  resource_url VARCHAR(500),
  reason VARCHAR(255) NOT NULL,
  description TEXT,
  evidence JSONB DEFAULT '{}',
  severity VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewing', 'approved', 'rejected', 'appealed')),
  assigned_to_admin_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  decision TEXT,
  decision_reason TEXT,
  action_taken VARCHAR(100),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_moderation_queue_status
  ON moderation_queue(status, severity DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_queue_resource
  ON moderation_queue(resource_type, resource_id);

CREATE INDEX IF NOT EXISTS idx_moderation_queue_assigned
  ON moderation_queue(assigned_to_admin_id, status);

CREATE INDEX IF NOT EXISTS idx_moderation_queue_created
  ON moderation_queue(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_queue_severity
  ON moderation_queue(severity DESC, status);

-- Enable RLS
ALTER TABLE moderation_queue ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can report violations"
  ON moderation_queue FOR INSERT
  WITH CHECK (
    reported_by_user_id = auth.uid()
    OR reported_by_user_id IS NULL
  );

CREATE POLICY "Only admins can view moderation queue"
  ON moderation_queue FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid()
      AND role IN ('admin', 'superadmin', 'moderator')
    )
  );

CREATE POLICY "Only assigned admin can update"
  ON moderation_queue FOR UPDATE
  USING (
    (assigned_to_admin_id = auth.uid() OR assigned_to_admin_id IS NULL)
    AND EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid()
      AND role IN ('admin', 'superadmin', 'moderator')
    )
  );

-- Auto-update trigger
CREATE OR REPLACE FUNCTION update_moderation_queue_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER moderation_queue_updated_at_trigger
  BEFORE UPDATE ON moderation_queue
  FOR EACH ROW
  EXECUTE FUNCTION update_moderation_queue_updated_at();

-- Comments
COMMENT ON TABLE moderation_queue IS 'Queue of flagged content awaiting admin review';
COMMENT ON COLUMN moderation_queue.severity IS 'How serious the violation is: low, medium, high, critical';
COMMENT ON COLUMN moderation_queue.status IS 'Current status in moderation workflow';
