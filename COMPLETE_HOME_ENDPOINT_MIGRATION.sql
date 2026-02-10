-- =====================================================
-- COMPLETE HOME ENDPOINT MIGRATION
-- Description: Single consolidated migration for home endpoint
-- Run this file once in Supabase SQL Editor
-- =====================================================

-- =====================================================
-- PART 1: Materials Table
-- =====================================================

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

CREATE INDEX IF NOT EXISTS idx_materials_user_id ON materials(user_id);
CREATE INDEX IF NOT EXISTS idx_materials_created_at ON materials(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_materials_file_type ON materials(file_type);

ALTER TABLE materials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own materials" ON materials;
CREATE POLICY "Users can view their own materials" ON materials FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own materials" ON materials;
CREATE POLICY "Users can insert their own materials" ON materials FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own materials" ON materials;
CREATE POLICY "Users can update their own materials" ON materials FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own materials" ON materials;
CREATE POLICY "Users can delete their own materials" ON materials FOR DELETE USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION update_materials_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS materials_updated_at_trigger ON materials;
CREATE TRIGGER materials_updated_at_trigger
  BEFORE UPDATE ON materials
  FOR EACH ROW
  EXECUTE FUNCTION update_materials_updated_at();

-- =====================================================
-- PART 2: Courses Table
-- =====================================================

DO $$
BEGIN
  CREATE TYPE course_category AS ENUM ('high_school', 'university');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

CREATE TABLE IF NOT EXISTS courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  category course_category NOT NULL DEFAULT 'high_school',
  color VARCHAR(7),
  icon VARCHAR(50),
  is_archived BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS course_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(course_id, material_id)
);

CREATE INDEX IF NOT EXISTS idx_courses_user_id ON courses(user_id);
CREATE INDEX IF NOT EXISTS idx_courses_category ON courses(category);
CREATE INDEX IF NOT EXISTS idx_courses_created_at ON courses(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_courses_is_archived ON courses(is_archived);
CREATE INDEX IF NOT EXISTS idx_course_materials_course_id ON course_materials(course_id);
CREATE INDEX IF NOT EXISTS idx_course_materials_material_id ON course_materials(material_id);

ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_materials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own courses" ON courses;
CREATE POLICY "Users can view their own courses" ON courses FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own courses" ON courses;
CREATE POLICY "Users can insert their own courses" ON courses FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own courses" ON courses;
CREATE POLICY "Users can update their own courses" ON courses FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own courses" ON courses;
CREATE POLICY "Users can delete their own courses" ON courses FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view their own course materials" ON course_materials;
CREATE POLICY "Users can view their own course materials" ON course_materials FOR SELECT
  USING (EXISTS (SELECT 1 FROM courses WHERE courses.id = course_materials.course_id AND courses.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can insert their own course materials" ON course_materials;
CREATE POLICY "Users can insert their own course materials" ON course_materials FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM courses WHERE courses.id = course_materials.course_id AND courses.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM materials WHERE materials.id = course_materials.material_id AND materials.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete their own course materials" ON course_materials;
CREATE POLICY "Users can delete their own course materials" ON course_materials FOR DELETE
  USING (EXISTS (SELECT 1 FROM courses WHERE courses.id = course_materials.course_id AND courses.user_id = auth.uid()));

CREATE OR REPLACE FUNCTION update_courses_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS courses_updated_at_trigger ON courses;
CREATE TRIGGER courses_updated_at_trigger
  BEFORE UPDATE ON courses
  FOR EACH ROW
  EXECUTE FUNCTION update_courses_updated_at();

-- =====================================================
-- PART 3: Study Plans and Tasks
-- =====================================================

DO $$
BEGIN
  CREATE TYPE task_type AS ENUM ('reading', 'homework', 'revision', 'quiz', 'exam');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

DO $$
BEGIN
  CREATE TYPE task_status AS ENUM ('pending', 'completed', 'missed');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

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

CREATE TABLE IF NOT EXISTS study_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES study_plans(id) ON DELETE SET NULL,
  course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
  title VARCHAR(255) NOT NULL,
  subject VARCHAR(100),
  description TEXT,
  task_type task_type NOT NULL DEFAULT 'reading',
  status task_status NOT NULL DEFAULT 'pending',
  task_date DATE NOT NULL,
  start_time TIME,
  end_time TIME,
  duration INTEGER,
  priority INTEGER DEFAULT 0,
  reminder_minutes INTEGER,
  notes TEXT,
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_time_range CHECK (end_time IS NULL OR start_time IS NULL OR end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_study_plans_user_id ON study_plans(user_id);
CREATE INDEX IF NOT EXISTS idx_study_plans_date_range ON study_plans(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_study_plans_is_active ON study_plans(is_active);
CREATE INDEX IF NOT EXISTS idx_study_tasks_user_id ON study_tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_study_tasks_plan_id ON study_tasks(plan_id);
CREATE INDEX IF NOT EXISTS idx_study_tasks_course_id ON study_tasks(course_id);
CREATE INDEX IF NOT EXISTS idx_study_tasks_task_date ON study_tasks(task_date);
CREATE INDEX IF NOT EXISTS idx_study_tasks_status ON study_tasks(status);
CREATE INDEX IF NOT EXISTS idx_study_tasks_task_type ON study_tasks(task_type);
CREATE INDEX IF NOT EXISTS idx_study_tasks_date_status ON study_tasks(task_date, status);

ALTER TABLE study_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own study plans" ON study_plans;
CREATE POLICY "Users can view their own study plans" ON study_plans FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own study plans" ON study_plans;
CREATE POLICY "Users can insert their own study plans" ON study_plans FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own study plans" ON study_plans;
CREATE POLICY "Users can update their own study plans" ON study_plans FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own study plans" ON study_plans;
CREATE POLICY "Users can delete their own study plans" ON study_plans FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view their own study tasks" ON study_tasks;
CREATE POLICY "Users can view their own study tasks" ON study_tasks FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own study tasks" ON study_tasks;
CREATE POLICY "Users can insert their own study tasks" ON study_tasks FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own study tasks" ON study_tasks;
CREATE POLICY "Users can update their own study tasks" ON study_tasks FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own study tasks" ON study_tasks;
CREATE POLICY "Users can delete their own study tasks" ON study_tasks FOR DELETE USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION update_study_plans_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS study_plans_updated_at_trigger ON study_plans;
CREATE TRIGGER study_plans_updated_at_trigger
  BEFORE UPDATE ON study_plans
  FOR EACH ROW
  EXECUTE FUNCTION update_study_plans_updated_at();

CREATE OR REPLACE FUNCTION update_study_tasks_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS study_tasks_updated_at_trigger ON study_tasks;
CREATE TRIGGER study_tasks_updated_at_trigger
  BEFORE UPDATE ON study_tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_study_tasks_updated_at();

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

DROP TRIGGER IF EXISTS task_status_completed_trigger ON study_tasks;
CREATE TRIGGER task_status_completed_trigger
  BEFORE UPDATE ON study_tasks
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION set_task_completed_at();

-- =====================================================
-- PART 4: Quizzes and Attempts
-- =====================================================

DO $$
BEGIN
  CREATE TYPE question_type AS ENUM ('mcq', 'true_false', 'short_answer');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

DO $$
BEGIN
  CREATE TYPE quiz_status AS ENUM ('draft', 'published', 'archived');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

DO $$
BEGIN
  CREATE TYPE attempt_status AS ENUM ('in_progress', 'submitted', 'graded');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

CREATE TABLE IF NOT EXISTS quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  subject VARCHAR(100),
  difficulty VARCHAR(50),
  duration_minutes INTEGER,
  passing_score DECIMAL(5,2) DEFAULT 70.00,
  max_attempts INTEGER DEFAULT NULL,
  status quiz_status DEFAULT 'draft',
  is_public BOOLEAN DEFAULT false,
  total_questions INTEGER DEFAULT 0,
  total_points INTEGER DEFAULT 0,
  ai_generated BOOLEAN DEFAULT false,
  ai_prompt TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  published_at TIMESTAMP WITH TIME ZONE,
  CONSTRAINT valid_passing_score CHECK (passing_score >= 0 AND passing_score <= 100),
  CONSTRAINT valid_duration CHECK (duration_minutes IS NULL OR duration_minutes > 0),
  CONSTRAINT valid_max_attempts CHECK (max_attempts IS NULL OR max_attempts > 0)
);

CREATE TABLE IF NOT EXISTS questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  question_type question_type NOT NULL,
  question_text TEXT NOT NULL,
  explanation TEXT,
  points INTEGER DEFAULT 1,
  order_number INTEGER NOT NULL,
  is_required BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_points CHECK (points > 0),
  CONSTRAINT unique_question_order UNIQUE (quiz_id, order_number)
);

CREATE TABLE IF NOT EXISTS question_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_text TEXT NOT NULL,
  is_correct BOOLEAN DEFAULT false,
  order_number INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_option_order UNIQUE (question_id, order_number)
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL,
  status attempt_status DEFAULT 'in_progress',
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  submitted_at TIMESTAMP WITH TIME ZONE,
  graded_at TIMESTAMP WITH TIME ZONE,
  score DECIMAL(5,2),
  points_earned INTEGER DEFAULT 0,
  total_points INTEGER,
  passed BOOLEAN,
  time_spent_seconds INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_attempt_number UNIQUE (quiz_id, user_id, attempt_number),
  CONSTRAINT valid_score CHECK (score IS NULL OR (score >= 0 AND score <= 100))
);

CREATE TABLE IF NOT EXISTS quiz_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_id UUID REFERENCES question_options(id) ON DELETE SET NULL,
  answer_text TEXT,
  is_correct BOOLEAN,
  points_earned INTEGER DEFAULT 0,
  answered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_answer_per_attempt UNIQUE (attempt_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_quizzes_user_id ON quizzes(user_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_course_id ON quizzes(course_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_status ON quizzes(status);
CREATE INDEX IF NOT EXISTS idx_quizzes_is_public ON quizzes(is_public);
CREATE INDEX IF NOT EXISTS idx_quizzes_difficulty ON quizzes(difficulty);
CREATE INDEX IF NOT EXISTS idx_quizzes_created_at ON quizzes(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_questions_quiz_id ON questions(quiz_id);
CREATE INDEX IF NOT EXISTS idx_questions_order ON questions(quiz_id, order_number);
CREATE INDEX IF NOT EXISTS idx_question_options_question_id ON question_options(question_id);
CREATE INDEX IF NOT EXISTS idx_question_options_order ON question_options(question_id, order_number);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz_id ON quiz_attempts(quiz_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_id ON quiz_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_status ON quiz_attempts(status);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_quiz ON quiz_attempts(user_id, quiz_id, attempt_number);
CREATE INDEX IF NOT EXISTS idx_quiz_answers_attempt_id ON quiz_answers(attempt_id);
CREATE INDEX IF NOT EXISTS idx_quiz_answers_question_id ON quiz_answers(question_id);

ALTER TABLE quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_answers ENABLE ROW LEVEL SECURITY;

-- RLS Policies for quizzes
DROP POLICY IF EXISTS "Users can view their own quizzes" ON quizzes;
CREATE POLICY "Users can view their own quizzes" ON quizzes FOR SELECT USING (auth.uid() = user_id OR is_public = true);

DROP POLICY IF EXISTS "Users can insert their own quizzes" ON quizzes;
CREATE POLICY "Users can insert their own quizzes" ON quizzes FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own quizzes" ON quizzes;
CREATE POLICY "Users can update their own quizzes" ON quizzes FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own quizzes" ON quizzes;
CREATE POLICY "Users can delete their own quizzes" ON quizzes FOR DELETE USING (auth.uid() = user_id);

-- RLS Policies for questions
DROP POLICY IF EXISTS "Users can view questions of accessible quizzes" ON questions;
CREATE POLICY "Users can view questions of accessible quizzes" ON questions FOR SELECT
  USING (EXISTS (SELECT 1 FROM quizzes WHERE quizzes.id = questions.quiz_id AND (quizzes.user_id = auth.uid() OR quizzes.is_public = true)));

DROP POLICY IF EXISTS "Users can insert questions to their own quizzes" ON questions;
CREATE POLICY "Users can insert questions to their own quizzes" ON questions FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM quizzes WHERE quizzes.id = questions.quiz_id AND quizzes.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can update questions of their own quizzes" ON questions;
CREATE POLICY "Users can update questions of their own quizzes" ON questions FOR UPDATE
  USING (EXISTS (SELECT 1 FROM quizzes WHERE quizzes.id = questions.quiz_id AND quizzes.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can delete questions from their own quizzes" ON questions;
CREATE POLICY "Users can delete questions from their own quizzes" ON questions FOR DELETE
  USING (EXISTS (SELECT 1 FROM quizzes WHERE quizzes.id = questions.quiz_id AND quizzes.user_id = auth.uid()));

-- RLS Policies for question_options
DROP POLICY IF EXISTS "Users can view options of accessible questions" ON question_options;
CREATE POLICY "Users can view options of accessible questions" ON question_options FOR SELECT
  USING (EXISTS (SELECT 1 FROM questions JOIN quizzes ON quizzes.id = questions.quiz_id WHERE questions.id = question_options.question_id AND (quizzes.user_id = auth.uid() OR quizzes.is_public = true)));

DROP POLICY IF EXISTS "Users can insert options to their own questions" ON question_options;
CREATE POLICY "Users can insert options to their own questions" ON question_options FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM questions JOIN quizzes ON quizzes.id = questions.quiz_id WHERE questions.id = question_options.question_id AND quizzes.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can update options of their own questions" ON question_options;
CREATE POLICY "Users can update options of their own questions" ON question_options FOR UPDATE
  USING (EXISTS (SELECT 1 FROM questions JOIN quizzes ON quizzes.id = questions.quiz_id WHERE questions.id = question_options.question_id AND quizzes.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can delete options from their own questions" ON question_options;
CREATE POLICY "Users can delete options from their own questions" ON question_options FOR DELETE
  USING (EXISTS (SELECT 1 FROM questions JOIN quizzes ON quizzes.id = questions.quiz_id WHERE questions.id = question_options.question_id AND quizzes.user_id = auth.uid()));

-- RLS Policies for quiz_attempts
DROP POLICY IF EXISTS "Users can view their own quiz attempts" ON quiz_attempts;
CREATE POLICY "Users can view their own quiz attempts" ON quiz_attempts FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Quiz creators can view all attempts on their quizzes" ON quiz_attempts;
CREATE POLICY "Quiz creators can view all attempts on their quizzes" ON quiz_attempts FOR SELECT
  USING (EXISTS (SELECT 1 FROM quizzes WHERE quizzes.id = quiz_attempts.quiz_id AND quizzes.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can insert their own quiz attempts" ON quiz_attempts;
CREATE POLICY "Users can insert their own quiz attempts" ON quiz_attempts FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own quiz attempts" ON quiz_attempts;
CREATE POLICY "Users can update their own quiz attempts" ON quiz_attempts FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- RLS Policies for quiz_answers
DROP POLICY IF EXISTS "Users can view their own quiz answers" ON quiz_answers;
CREATE POLICY "Users can view their own quiz answers" ON quiz_answers FOR SELECT
  USING (EXISTS (SELECT 1 FROM quiz_attempts WHERE quiz_attempts.id = quiz_answers.attempt_id AND quiz_attempts.user_id = auth.uid()));

DROP POLICY IF EXISTS "Quiz creators can view answers to their quizzes" ON quiz_answers;
CREATE POLICY "Quiz creators can view answers to their quizzes" ON quiz_answers FOR SELECT
  USING (EXISTS (SELECT 1 FROM quiz_attempts JOIN quizzes ON quizzes.id = quiz_attempts.quiz_id WHERE quiz_attempts.id = quiz_answers.attempt_id AND quizzes.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can insert their own quiz answers" ON quiz_answers;
CREATE POLICY "Users can insert their own quiz answers" ON quiz_answers FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM quiz_attempts WHERE quiz_attempts.id = quiz_answers.attempt_id AND quiz_attempts.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can update their own quiz answers while in progress" ON quiz_answers;
CREATE POLICY "Users can update their own quiz answers while in progress" ON quiz_answers FOR UPDATE
  USING (EXISTS (SELECT 1 FROM quiz_attempts WHERE quiz_attempts.id = quiz_answers.attempt_id AND quiz_attempts.user_id = auth.uid() AND quiz_attempts.status = 'in_progress'));

CREATE OR REPLACE FUNCTION update_quizzes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS quizzes_updated_at_trigger ON quizzes;
CREATE TRIGGER quizzes_updated_at_trigger BEFORE UPDATE ON quizzes FOR EACH ROW EXECUTE FUNCTION update_quizzes_updated_at();

DROP TRIGGER IF EXISTS questions_updated_at_trigger ON questions;
CREATE TRIGGER questions_updated_at_trigger BEFORE UPDATE ON questions FOR EACH ROW EXECUTE FUNCTION update_quizzes_updated_at();

DROP TRIGGER IF EXISTS quiz_attempts_updated_at_trigger ON quiz_attempts;
CREATE TRIGGER quiz_attempts_updated_at_trigger BEFORE UPDATE ON quiz_attempts FOR EACH ROW EXECUTE FUNCTION update_quizzes_updated_at();

CREATE OR REPLACE FUNCTION set_quiz_published_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'published' AND OLD.status != 'published' THEN
    NEW.published_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS quiz_published_trigger ON quizzes;
CREATE TRIGGER quiz_published_trigger BEFORE UPDATE ON quizzes FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION set_quiz_published_at();

CREATE OR REPLACE FUNCTION update_quiz_totals()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE quizzes
  SET
    total_questions = (SELECT COUNT(*) FROM questions WHERE quiz_id = COALESCE(NEW.quiz_id, OLD.quiz_id)),
    total_points = (SELECT COALESCE(SUM(points), 0) FROM questions WHERE quiz_id = COALESCE(NEW.quiz_id, OLD.quiz_id))
  WHERE id = COALESCE(NEW.quiz_id, OLD.quiz_id);
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_quiz_totals_on_question_insert ON questions;
CREATE TRIGGER update_quiz_totals_on_question_insert AFTER INSERT ON questions FOR EACH ROW EXECUTE FUNCTION update_quiz_totals();

DROP TRIGGER IF EXISTS update_quiz_totals_on_question_update ON questions;
CREATE TRIGGER update_quiz_totals_on_question_update AFTER UPDATE ON questions FOR EACH ROW WHEN (OLD.points IS DISTINCT FROM NEW.points) EXECUTE FUNCTION update_quiz_totals();

DROP TRIGGER IF EXISTS update_quiz_totals_on_question_delete ON questions;
CREATE TRIGGER update_quiz_totals_on_question_delete AFTER DELETE ON questions FOR EACH ROW EXECUTE FUNCTION update_quiz_totals();

CREATE OR REPLACE FUNCTION set_attempt_submitted_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'submitted' AND OLD.status != 'submitted' THEN
    NEW.submitted_at = NOW();
    IF NEW.started_at IS NOT NULL THEN
      NEW.time_spent_seconds = EXTRACT(EPOCH FROM (NOW() - NEW.started_at))::INTEGER;
    END IF;
  END IF;
  IF NEW.status = 'graded' AND OLD.status != 'graded' THEN
    NEW.graded_at = NOW();
    NEW.passed = (NEW.score >= (SELECT passing_score FROM quizzes WHERE id = NEW.quiz_id));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS attempt_status_change_trigger ON quiz_attempts;
CREATE TRIGGER attempt_status_change_trigger BEFORE UPDATE ON quiz_attempts FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION set_attempt_submitted_at();

-- =====================================================
-- PART 5: Gamification System (Points, Streaks, Achievements)
-- =====================================================

DO $$
BEGIN
  CREATE TYPE point_transaction_type AS ENUM (
    'quiz_completed',
    'daily_login',
    'streak_bonus',
    'task_completed',
    'course_completed',
    'achievement_unlocked',
    'referral_bonus',
    'manual_adjustment'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Rename user_points table to user_points_transactions if it exists as a table
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'user_points' 
    AND table_type = 'BASE TABLE'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'user_points_transactions'
  ) THEN
    ALTER TABLE user_points RENAME TO user_points_transactions;
  END IF;
END$$;

CREATE TABLE IF NOT EXISTS user_points_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_type point_transaction_type NOT NULL,
  points INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reference_type VARCHAR(50),
  reference_id UUID,
  description TEXT,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_points CHECK (points != 0)
);

CREATE TABLE IF NOT EXISTS user_streaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  current_streak INTEGER DEFAULT 0,
  longest_streak INTEGER DEFAULT 0,
  last_activity_date DATE,
  streak_started_at DATE,
  streak_freeze_count INTEGER DEFAULT 0,
  total_points_earned INTEGER DEFAULT 0,
  level INTEGER DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_streaks CHECK (
    current_streak >= 0 AND
    longest_streak >= current_streak AND
    streak_freeze_count >= 0 AND
    total_points_earned >= 0 AND
    level >= 1
  )
);

CREATE TABLE IF NOT EXISTS achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  description TEXT NOT NULL,
  icon_url TEXT,
  category VARCHAR(50),
  points_reward INTEGER DEFAULT 0,
  requirement_type VARCHAR(50) NOT NULL,
  requirement_value INTEGER NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_requirement_value CHECK (requirement_value > 0)
);

CREATE TABLE IF NOT EXISTS user_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  notified BOOLEAN DEFAULT false,
  CONSTRAINT unique_user_achievement UNIQUE (user_id, achievement_id)
);

CREATE INDEX IF NOT EXISTS idx_user_points_transactions_user_id ON user_points_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_points_transactions_created_at ON user_points_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_points_transactions_transaction_type ON user_points_transactions(transaction_type);
CREATE INDEX IF NOT EXISTS idx_user_points_transactions_reference ON user_points_transactions(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_user_streaks_user_id ON user_streaks(user_id);
CREATE INDEX IF NOT EXISTS idx_user_streaks_total_points ON user_streaks(total_points_earned DESC);
CREATE INDEX IF NOT EXISTS idx_user_streaks_current_streak ON user_streaks(current_streak DESC);
CREATE INDEX IF NOT EXISTS idx_achievements_category ON achievements(category);
CREATE INDEX IF NOT EXISTS idx_achievements_is_active ON achievements(is_active);
CREATE INDEX IF NOT EXISTS idx_user_achievements_user_id ON user_achievements(user_id);
CREATE INDEX IF NOT EXISTS idx_user_achievements_achievement_id ON user_achievements(achievement_id);
CREATE INDEX IF NOT EXISTS idx_user_achievements_unlocked_at ON user_achievements(unlocked_at DESC);

ALTER TABLE user_points_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_achievements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own point transactions" ON user_points_transactions;
CREATE POLICY "Users can view their own point transactions" ON user_points_transactions FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "System can insert point transactions" ON user_points_transactions;
CREATE POLICY "System can insert point transactions" ON user_points_transactions FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Users can view their own streak data" ON user_streaks;
CREATE POLICY "Users can view their own streak data" ON user_streaks FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view leaderboard (all streaks)" ON user_streaks;
CREATE POLICY "Users can view leaderboard (all streaks)" ON user_streaks FOR SELECT USING (true);

DROP POLICY IF EXISTS "System can manage streak data" ON user_streaks;
CREATE POLICY "System can manage streak data" ON user_streaks FOR ALL USING (true);

DROP POLICY IF EXISTS "Anyone can view active achievements" ON achievements;
CREATE POLICY "Anyone can view active achievements" ON achievements FOR SELECT USING (is_active = true);

DROP POLICY IF EXISTS "Users can view their own achievements" ON user_achievements;
CREATE POLICY "Users can view their own achievements" ON user_achievements FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view others' achievement counts" ON user_achievements;
CREATE POLICY "Users can view others' achievement counts" ON user_achievements FOR SELECT USING (true);

CREATE OR REPLACE FUNCTION update_user_streaks_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS user_streaks_updated_at_trigger ON user_streaks;
CREATE TRIGGER user_streaks_updated_at_trigger
  BEFORE UPDATE ON user_streaks
  FOR EACH ROW
  EXECUTE FUNCTION update_user_streaks_updated_at();

CREATE OR REPLACE FUNCTION add_user_points(
  p_user_id UUID,
  p_transaction_type point_transaction_type,
  p_points INTEGER,
  p_reference_type VARCHAR DEFAULT NULL,
  p_reference_id UUID DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT NULL
)
RETURNS TABLE (
  transaction_id UUID,
  new_balance INTEGER
) AS $$
DECLARE
  v_current_balance INTEGER;
  v_new_balance INTEGER;
  v_transaction_id UUID;
BEGIN
  INSERT INTO user_streaks (user_id, total_points_earned)
  VALUES (p_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT total_points_earned INTO v_current_balance
  FROM user_streaks
  WHERE user_id = p_user_id;

  v_new_balance := v_current_balance + p_points;

  IF v_new_balance < 0 THEN
    RAISE EXCEPTION 'Insufficient points. Current balance: %, Attempted deduction: %', v_current_balance, p_points;
  END IF;

  INSERT INTO user_points_transactions (
    user_id, transaction_type, points, balance_after,
    reference_type, reference_id, description, metadata
  ) VALUES (
    p_user_id, p_transaction_type, p_points, v_new_balance,
    p_reference_type, p_reference_id, p_description, p_metadata
  )
  RETURNING id INTO v_transaction_id;

  UPDATE user_streaks
  SET total_points_earned = v_new_balance
  WHERE user_id = p_user_id;

  RETURN QUERY SELECT v_transaction_id, v_new_balance;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION update_user_streak(p_user_id UUID)
RETURNS TABLE (
  current_streak INTEGER,
  longest_streak INTEGER,
  streak_continued BOOLEAN,
  streak_reset BOOLEAN
) AS $$
DECLARE
  v_last_activity_date DATE;
  v_current_streak INTEGER;
  v_longest_streak INTEGER;
  v_today DATE := CURRENT_DATE;
  v_streak_continued BOOLEAN := false;
  v_streak_reset BOOLEAN := false;
BEGIN
  INSERT INTO user_streaks (user_id, current_streak, longest_streak)
  VALUES (p_user_id, 0, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT last_activity_date, user_streaks.current_streak, user_streaks.longest_streak
  INTO v_last_activity_date, v_current_streak, v_longest_streak
  FROM user_streaks
  WHERE user_id = p_user_id;

  IF v_last_activity_date IS NULL THEN
    v_current_streak := 1;
    v_longest_streak := 1;
    v_streak_continued := true;
  ELSIF v_last_activity_date = v_today THEN
    v_streak_continued := false;
  ELSIF v_last_activity_date = v_today - INTERVAL '1 day' THEN
    v_current_streak := v_current_streak + 1;
    v_longest_streak := GREATEST(v_longest_streak, v_current_streak);
    v_streak_continued := true;
  ELSE
    v_current_streak := 1;
    v_streak_reset := true;
  END IF;

  UPDATE user_streaks
  SET
    current_streak = v_current_streak,
    longest_streak = v_longest_streak,
    last_activity_date = v_today,
    streak_started_at = CASE
      WHEN v_streak_reset THEN v_today
      WHEN streak_started_at IS NULL THEN v_today
      ELSE streak_started_at
    END
  WHERE user_id = p_user_id;

  RETURN QUERY SELECT v_current_streak, v_longest_streak, v_streak_continued, v_streak_reset;
END;
$$ LANGUAGE plpgsql;

-- Insert default achievements (only if they don't exist)
INSERT INTO achievements (name, description, category, points_reward, requirement_type, requirement_value)
SELECT * FROM (VALUES
  ('First Steps', 'Complete your first quiz', 'quiz', 10, 'quiz_count', 1),
  ('Quiz Enthusiast', 'Complete 10 quizzes', 'quiz', 50, 'quiz_count', 10),
  ('Quiz Master', 'Complete 50 quizzes', 'quiz', 200, 'quiz_count', 50),
  ('Quiz Legend', 'Complete 100 quizzes', 'quiz', 500, 'quiz_count', 100),
  ('On Fire', 'Maintain a 7-day streak', 'streak', 30, 'streak_days', 7),
  ('Unstoppable', 'Maintain a 30-day streak', 'streak', 150, 'streak_days', 30),
  ('Point Collector', 'Earn 1000 total points', 'points', 100, 'points_total', 1000),
  ('Point Millionaire', 'Earn 10000 total points', 'points', 1000, 'points_total', 10000)
) AS v(name, description, category, points_reward, requirement_type, requirement_value)
WHERE NOT EXISTS (SELECT 1 FROM achievements WHERE achievements.name = v.name);

-- =====================================================
-- PART 6: Home Endpoint Support (Views, Missing Columns, Indexes)
-- =====================================================

-- Create user_badges view (maps to user_achievements)
DROP VIEW IF EXISTS user_badges CASCADE;
CREATE VIEW user_badges AS
SELECT 
  ua.id,
  ua.user_id,
  ua.achievement_id as badge_id,
  ua.unlocked_at as earned_at,
  ua.notified,
  ua.created_at
FROM user_achievements ua;

GRANT SELECT ON user_badges TO authenticated;

-- Create badges view (maps to achievements)
DROP VIEW IF EXISTS badges CASCADE;
CREATE VIEW badges AS
SELECT 
  a.id,
  a.name,
  a.description,
  a.icon_url as icon,
  a.category,
  a.points_reward as points,
  a.requirement_type,
  a.requirement_value,
  a.is_active,
  a.created_at
FROM achievements a;

GRANT SELECT ON badges TO authenticated;

-- Create user_points view (for API compatibility - provides total_points and level)
DROP VIEW IF EXISTS user_points CASCADE;
CREATE VIEW user_points AS
SELECT 
  us.user_id,
  us.total_points_earned as total_points,
  us.level,
  us.current_streak,
  us.longest_streak,
  COALESCE(
    (SELECT SUM(points) FROM user_points_transactions WHERE user_id = us.user_id AND points > 0),
    0
  ) as current_level_points,
  CASE 
    WHEN us.level = 1 THEN GREATEST(0, 100 - us.total_points_earned)
    ELSE GREATEST(0, (POWER(us.level, 2) * 100) - us.total_points_earned)
  END as points_to_next_level,
  us.created_at,
  us.updated_at
FROM user_streaks us;

GRANT SELECT ON user_points TO authenticated;

-- Add percentage column to quiz_attempts (if missing)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'quiz_attempts' 
    AND column_name = 'percentage'
  ) THEN
    ALTER TABLE quiz_attempts ADD COLUMN percentage DECIMAL(5,2);
    UPDATE quiz_attempts SET percentage = score WHERE percentage IS NULL AND score IS NOT NULL;
  END IF;
END$$;

-- Sync percentage with score via trigger
CREATE OR REPLACE FUNCTION sync_quiz_attempt_percentage()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.score IS NOT NULL AND (NEW.percentage IS NULL OR NEW.percentage != NEW.score) THEN
    NEW.percentage = NEW.score;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS sync_quiz_attempt_percentage_trigger ON quiz_attempts;
CREATE TRIGGER sync_quiz_attempt_percentage_trigger
  BEFORE INSERT OR UPDATE ON quiz_attempts
  FOR EACH ROW
  WHEN (NEW.score IS NOT NULL)
  EXECUTE FUNCTION sync_quiz_attempt_percentage();

-- Add completed_at column to quiz_attempts (if missing)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'quiz_attempts' 
    AND column_name = 'completed_at'
  ) THEN
    ALTER TABLE quiz_attempts ADD COLUMN completed_at TIMESTAMP WITH TIME ZONE;
    UPDATE quiz_attempts SET completed_at = graded_at WHERE status = 'graded' AND graded_at IS NOT NULL AND completed_at IS NULL;
    UPDATE quiz_attempts SET completed_at = submitted_at WHERE status IN ('submitted', 'graded') AND submitted_at IS NOT NULL AND completed_at IS NULL;
  END IF;
END$$;

-- Auto-set completed_at via trigger
CREATE OR REPLACE FUNCTION set_quiz_attempt_completed_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'graded' AND NEW.graded_at IS NOT NULL THEN
    NEW.completed_at = NEW.graded_at;
  ELSIF NEW.status = 'submitted' AND NEW.submitted_at IS NOT NULL AND NEW.completed_at IS NULL THEN
    NEW.completed_at = NEW.submitted_at;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_quiz_attempt_completed_at_trigger ON quiz_attempts;
CREATE TRIGGER set_quiz_attempt_completed_at_trigger
  BEFORE INSERT OR UPDATE ON quiz_attempts
  FOR EACH ROW
  WHEN (NEW.status IN ('submitted', 'graded'))
  EXECUTE FUNCTION set_quiz_attempt_completed_at();

-- Ensure courses table has color and icon columns
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'courses'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_schema = 'public' 
      AND table_name = 'courses' 
      AND column_name = 'color'
    ) THEN
      ALTER TABLE courses ADD COLUMN color VARCHAR(7);
    END IF;
    
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_schema = 'public' 
      AND table_name = 'courses' 
      AND column_name = 'icon'
    ) THEN
      ALTER TABLE courses ADD COLUMN icon VARCHAR(50);
    END IF;
  END IF;
END$$;

-- Performance indexes for home endpoint
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_completed 
  ON quiz_attempts(user_id, completed_at DESC) 
  WHERE status IN ('submitted', 'graded') AND completed_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_materials_user_created 
  ON materials(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_achievements_user_unlocked 
  ON user_achievements(user_id, unlocked_at DESC);

CREATE INDEX IF NOT EXISTS idx_study_tasks_user_date_priority 
  ON study_tasks(user_id, task_date, priority DESC, start_time NULLS LAST);

-- =====================================================
-- VERIFICATION FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION verify_home_endpoint_tables()
RETURNS TABLE (
  table_name TEXT,
  "exists" BOOLEAN,
  status TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    'users'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users') 
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'user_streaks'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_streaks'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_streaks') 
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'user_points'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.views WHERE table_schema = 'public' AND table_name = 'user_points')
    OR EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_points'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.views WHERE table_schema = 'public' AND table_name = 'user_points')
         OR EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_points')
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'user_badges'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.views WHERE table_schema = 'public' AND table_name = 'user_badges')
    OR EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_badges'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.views WHERE table_schema = 'public' AND table_name = 'user_badges')
         OR EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_badges')
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'quiz_attempts'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'quiz_attempts'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'quiz_attempts') 
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'materials'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'materials'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'materials') 
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'study_tasks'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'study_tasks'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'study_tasks') 
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'courses'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'courses'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'courses') 
         THEN 'OK' ELSE 'MISSING' END;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- COMPLETION MESSAGE
-- =====================================================

DO $$
BEGIN
  RAISE NOTICE '✅ Migration completed successfully!';
  RAISE NOTICE 'Run: SELECT * FROM verify_home_endpoint_tables(); to verify all tables exist';
END$$;
