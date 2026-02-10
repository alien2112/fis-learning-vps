-- =====================================================
-- Study Plans and Tasks Migration
-- Description: Weekly study schedules and task management
-- =====================================================

-- Create enum for task types
CREATE TYPE task_type AS ENUM ('reading', 'homework', 'revision', 'quiz', 'exam');

-- Create enum for task status
CREATE TYPE task_status AS ENUM ('pending', 'completed', 'missed');

-- Create study_plans table
CREATE TABLE IF NOT EXISTS study_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_date_range CHECK (end_date >= start_date)
);

-- Create study_tasks table
CREATE TABLE IF NOT EXISTS study_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES study_plans(id) ON DELETE SET NULL, -- Optional: task can exist without a plan
  course_id UUID REFERENCES courses(id) ON DELETE SET NULL, -- Optional: link to course
  title VARCHAR(255) NOT NULL,
  subject VARCHAR(100),
  description TEXT,
  task_type task_type NOT NULL DEFAULT 'reading',
  status task_status NOT NULL DEFAULT 'pending',
  task_date DATE NOT NULL,
  start_time TIME,
  end_time TIME,
  duration INTEGER, -- Duration in minutes
  priority INTEGER DEFAULT 0, -- Priority level (0=normal, 1=high, 2=urgent)
  reminder_minutes INTEGER, -- Minutes before task to send reminder
  notes TEXT,
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_time_range CHECK (end_time IS NULL OR start_time IS NULL OR end_time > start_time)
);

-- Create indexes for better query performance
CREATE INDEX idx_study_plans_user_id ON study_plans(user_id);
CREATE INDEX idx_study_plans_date_range ON study_plans(start_date, end_date);
CREATE INDEX idx_study_plans_is_active ON study_plans(is_active);
CREATE INDEX idx_study_tasks_user_id ON study_tasks(user_id);
CREATE INDEX idx_study_tasks_plan_id ON study_tasks(plan_id);
CREATE INDEX idx_study_tasks_course_id ON study_tasks(course_id);
CREATE INDEX idx_study_tasks_task_date ON study_tasks(task_date);
CREATE INDEX idx_study_tasks_status ON study_tasks(status);
CREATE INDEX idx_study_tasks_task_type ON study_tasks(task_type);
CREATE INDEX idx_study_tasks_date_status ON study_tasks(task_date, status); -- Composite for common queries

-- Enable Row Level Security (RLS)
ALTER TABLE study_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_tasks ENABLE ROW LEVEL SECURITY;

-- RLS Policies for study_plans: Users can only access their own plans
CREATE POLICY "Users can view their own study plans"
  ON study_plans
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own study plans"
  ON study_plans
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own study plans"
  ON study_plans
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own study plans"
  ON study_plans
  FOR DELETE
  USING (auth.uid() = user_id);

-- RLS Policies for study_tasks: Users can only access their own tasks
CREATE POLICY "Users can view their own study tasks"
  ON study_tasks
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own study tasks"
  ON study_tasks
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own study tasks"
  ON study_tasks
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own study tasks"
  ON study_tasks
  FOR DELETE
  USING (auth.uid() = user_id);

-- Trigger to auto-update updated_at timestamp for study_plans
CREATE OR REPLACE FUNCTION update_study_plans_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER study_plans_updated_at_trigger
  BEFORE UPDATE ON study_plans
  FOR EACH ROW
  EXECUTE FUNCTION update_study_plans_updated_at();

-- Trigger to auto-update updated_at timestamp for study_tasks
CREATE OR REPLACE FUNCTION update_study_tasks_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER study_tasks_updated_at_trigger
  BEFORE UPDATE ON study_tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_study_tasks_updated_at();

-- Trigger to automatically set completed_at when status changes to completed
CREATE OR REPLACE FUNCTION set_task_completed_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    NEW.completed_at = NOW();
  ELSIF NEW.status != 'completed' THEN
    NEW.completed_at = NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER task_status_completed_trigger
  BEFORE UPDATE ON study_tasks
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION set_task_completed_at();

-- Comments
COMMENT ON TABLE study_plans IS 'Study plans with date ranges for organizing study schedules';
COMMENT ON TABLE study_tasks IS 'Individual study tasks with scheduling and status tracking';
COMMENT ON COLUMN study_plans.user_id IS 'Reference to the user who created the plan';
COMMENT ON COLUMN study_plans.start_date IS 'Plan start date';
COMMENT ON COLUMN study_plans.end_date IS 'Plan end date (must be >= start_date)';
COMMENT ON COLUMN study_plans.is_active IS 'Whether the plan is currently active';
COMMENT ON COLUMN study_tasks.user_id IS 'Reference to the user who created the task';
COMMENT ON COLUMN study_tasks.plan_id IS 'Optional reference to associated study plan';
COMMENT ON COLUMN study_tasks.course_id IS 'Optional reference to associated course';
COMMENT ON COLUMN study_tasks.task_type IS 'Type of task: reading, homework, revision, quiz, exam';
COMMENT ON COLUMN study_tasks.status IS 'Task status: pending, completed, missed';
COMMENT ON COLUMN study_tasks.task_date IS 'Date when task is scheduled';
COMMENT ON COLUMN study_tasks.start_time IS 'Optional start time for the task';
COMMENT ON COLUMN study_tasks.end_time IS 'Optional end time for the task';
COMMENT ON COLUMN study_tasks.duration IS 'Task duration in minutes';
COMMENT ON COLUMN study_tasks.priority IS 'Priority level: 0=normal, 1=high, 2=urgent';
COMMENT ON COLUMN study_tasks.completed_at IS 'Automatically set when status changes to completed';
