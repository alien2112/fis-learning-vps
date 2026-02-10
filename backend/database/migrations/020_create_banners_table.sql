-- =====================================================
-- BANNERS TABLE MIGRATION
-- =====================================================

-- Create banners table
CREATE TABLE IF NOT EXISTS banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  image_url TEXT,
  action_url TEXT,
  action_type VARCHAR(50) DEFAULT 'none' CHECK (action_type IN ('none', 'url', 'deeplink', 'modal')),
  action_data JSONB DEFAULT '{}',
  target_role VARCHAR(20) DEFAULT 'all' CHECK (target_role IN ('all', 'student', 'parent', 'teacher', 'admin')),
  is_active BOOLEAN DEFAULT true,
  display_order INTEGER DEFAULT 0,
  starts_at TIMESTAMP WITH TIME ZONE,
  ends_at TIMESTAMP WITH TIME ZONE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_banners_active ON banners(is_active, display_order);
CREATE INDEX IF NOT EXISTS idx_banners_role ON banners(target_role);
CREATE INDEX IF NOT EXISTS idx_banners_schedule ON banners(starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_banners_created_by ON banners(created_by);

-- Enable Row Level Security
ALTER TABLE banners ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
-- Admins can do everything
CREATE POLICY "Admins full access to banners" ON banners
  FOR ALL USING (
    auth.uid() IS NOT NULL
  );

-- Authenticated users can view active banners
CREATE POLICY "Users can view active banners" ON banners
  FOR SELECT USING (
    is_active = true AND target_role IN ('all', 'student', 'parent', 'teacher', 'admin')
  );

-- Create trigger for updated_at
CREATE OR REPLACE FUNCTION update_banner_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER banner_updated_at_trigger
  BEFORE UPDATE ON banners
  FOR EACH ROW
  EXECUTE FUNCTION update_banner_updated_at();

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON banners TO authenticated;
GRANT SELECT ON banners TO anon;

-- Add table comment
COMMENT ON TABLE banners IS 'Banners for displaying promotional content and announcements to users';
COMMENT ON COLUMN banners.action_type IS 'Type of action when banner is clicked: none, url, deeplink, or modal';
COMMENT ON COLUMN banners.target_role IS 'Target user role: all, student, parent, teacher, or admin';
COMMENT ON COLUMN banners.action_data IS 'Additional data for action (e.g., modal content)';
