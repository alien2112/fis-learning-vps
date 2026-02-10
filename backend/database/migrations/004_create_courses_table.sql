-- =====================================================
-- Courses and Course Materials Migration
-- Description: Store courses created by students with materials
-- =====================================================

-- Create enum for course categories
CREATE TYPE course_category AS ENUM ('high_school', 'university');

-- Create courses table
CREATE TABLE IF NOT EXISTS courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  category course_category NOT NULL DEFAULT 'high_school',
  color VARCHAR(7), -- Hex color for UI (e.g., #FF5733)
  icon VARCHAR(50), -- Icon name for UI
  is_archived BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create course_materials junction table
CREATE TABLE IF NOT EXISTS course_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(course_id, material_id) -- Prevent duplicate associations
);

-- Create indexes for better query performance
CREATE INDEX idx_courses_user_id ON courses(user_id);
CREATE INDEX idx_courses_category ON courses(category);
CREATE INDEX idx_courses_created_at ON courses(created_at DESC);
CREATE INDEX idx_courses_is_archived ON courses(is_archived);
CREATE INDEX idx_course_materials_course_id ON course_materials(course_id);
CREATE INDEX idx_course_materials_material_id ON course_materials(material_id);

-- Enable Row Level Security (RLS)
ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_materials ENABLE ROW LEVEL SECURITY;

-- RLS Policies for courses: Users can only access their own courses
CREATE POLICY "Users can view their own courses"
  ON courses
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own courses"
  ON courses
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own courses"
  ON courses
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own courses"
  ON courses
  FOR DELETE
  USING (auth.uid() = user_id);

-- RLS Policies for course_materials: Users can only manage their own course materials
CREATE POLICY "Users can view their own course materials"
  ON course_materials
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = course_materials.course_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert their own course materials"
  ON course_materials
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = course_materials.course_id
      AND courses.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM materials
      WHERE materials.id = course_materials.material_id
      AND materials.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete their own course materials"
  ON course_materials
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = course_materials.course_id
      AND courses.user_id = auth.uid()
    )
  );

-- Trigger to auto-update updated_at timestamp for courses
CREATE OR REPLACE FUNCTION update_courses_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER courses_updated_at_trigger
  BEFORE UPDATE ON courses
  FOR EACH ROW
  EXECUTE FUNCTION update_courses_updated_at();

-- Comments
COMMENT ON TABLE courses IS 'Stores courses created by students for organizing study materials';
COMMENT ON TABLE course_materials IS 'Junction table linking courses with their associated materials';
COMMENT ON COLUMN courses.user_id IS 'Reference to the user who created the course';
COMMENT ON COLUMN courses.title IS 'Course title (e.g., "Mathematics 101")';
COMMENT ON COLUMN courses.description IS 'Optional course description';
COMMENT ON COLUMN courses.category IS 'Learning path: high_school or university';
COMMENT ON COLUMN courses.color IS 'Hex color code for UI display';
COMMENT ON COLUMN courses.icon IS 'Icon identifier for UI display';
COMMENT ON COLUMN courses.is_archived IS 'Soft delete flag for archived courses';
