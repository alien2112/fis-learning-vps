-- =====================================================
-- Materials Table Migration
-- Description: Store study materials uploaded by students
-- =====================================================

-- Create materials table
CREATE TABLE IF NOT EXISTS materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  file_path VARCHAR(500) NOT NULL,
  file_url TEXT NOT NULL,
  file_type VARCHAR(100) NOT NULL,
  file_size INTEGER NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better query performance
CREATE INDEX idx_materials_user_id ON materials(user_id);
CREATE INDEX idx_materials_created_at ON materials(created_at DESC);
CREATE INDEX idx_materials_file_type ON materials(file_type);

-- Enable Row Level Security (RLS)
ALTER TABLE materials ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Users can only access their own materials
CREATE POLICY "Users can view their own materials"
  ON materials
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own materials"
  ON materials
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own materials"
  ON materials
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own materials"
  ON materials
  FOR DELETE
  USING (auth.uid() = user_id);

-- Trigger to auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_materials_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER materials_updated_at_trigger
  BEFORE UPDATE ON materials
  FOR EACH ROW
  EXECUTE FUNCTION update_materials_updated_at();

-- Comments
COMMENT ON TABLE materials IS 'Stores study materials (PDFs, images, notes) uploaded by students';
COMMENT ON COLUMN materials.user_id IS 'Reference to the user who uploaded the material';
COMMENT ON COLUMN materials.title IS 'User-provided title for the material';
COMMENT ON COLUMN materials.description IS 'Optional description of the material';
COMMENT ON COLUMN materials.file_path IS 'Storage path in Supabase Storage';
COMMENT ON COLUMN materials.file_url IS 'Public URL to access the file';
COMMENT ON COLUMN materials.file_type IS 'MIME type of the file (e.g., application/pdf, image/png)';
COMMENT ON COLUMN materials.file_size IS 'File size in bytes';
COMMENT ON COLUMN materials.original_filename IS 'Original filename uploaded by the user';
