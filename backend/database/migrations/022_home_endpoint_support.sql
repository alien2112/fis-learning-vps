-- =====================================================
-- Home Endpoint Support Migration
-- Description: Ensures all tables and views needed for the home endpoint exist
-- This migration creates missing tables/views and adds any missing columns
-- =====================================================

-- Check if user_badges table/view exists, if not create it as a view mapping to user_achievements
DO $$
BEGIN
  -- Check if user_badges exists as a table
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'user_badges'
  ) THEN
    -- Create user_badges as a view mapping to user_achievements (only if user_achievements exists)
    IF EXISTS (
      SELECT 1 FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name = 'user_achievements'
    ) THEN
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
      COMMENT ON VIEW user_badges IS 'View mapping user_achievements to user_badges for backward compatibility';
    END IF;
    
    -- Create badges view mapping to achievements (only if achievements exists)
    IF EXISTS (
      SELECT 1 FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name = 'achievements'
    ) THEN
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
      COMMENT ON VIEW badges IS 'View mapping achievements to badges for backward compatibility';
    END IF;
  END IF;
END$$;

-- Ensure user_points table has a level column (if it doesn't exist via user_streaks)
-- The level is stored in user_streaks, but we'll add a computed column or ensure the query works

-- Ensure quiz_attempts has a percentage column (score is already there, but we need percentage)
-- Add percentage column if it doesn't exist (it's the same as score)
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

-- Create function for syncing percentage (outside DO block to avoid nested $$ issue)
CREATE OR REPLACE FUNCTION sync_quiz_attempt_percentage()
RETURNS TRIGGER AS $func$
BEGIN
  IF NEW.score IS NOT NULL AND (NEW.percentage IS NULL OR NEW.percentage != NEW.score) THEN
    NEW.percentage = NEW.score;
  END IF;
  RETURN NEW;
END;
$func$ LANGUAGE plpgsql;

-- Create trigger if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'sync_quiz_attempt_percentage_trigger'
  ) THEN
    CREATE TRIGGER sync_quiz_attempt_percentage_trigger
      BEFORE INSERT OR UPDATE ON quiz_attempts
      FOR EACH ROW
      EXECUTE FUNCTION sync_quiz_attempt_percentage();
  END IF;
END$$;

COMMENT ON COLUMN quiz_attempts.percentage IS 'Percentage score (same as score, kept for API compatibility)';

-- Ensure quiz_attempts has a completed_at column (it has submitted_at and graded_at)
-- Ensure quiz_attempts has a completed_at column (it has submitted_at and graded_at)
DO $$
BEGIN
  -- 1. Ensure completed_at column exists
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'quiz_attempts' 
    AND column_name = 'completed_at'
  ) THEN
    ALTER TABLE quiz_attempts ADD COLUMN completed_at TIMESTAMP WITH TIME ZONE;
  END IF;

  -- 2. Ensure status column exists (needed for backfilling and indexes)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'quiz_attempts' 
    AND column_name = 'status'
  ) THEN
    ALTER TABLE quiz_attempts ADD COLUMN status VARCHAR(20) DEFAULT 'pending';
  END IF;

  -- 3. Backfill completed_at if possible (safely)
  -- Only run if all required columns exist
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'quiz_attempts' 
    AND column_name = 'status'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'quiz_attempts' 
    AND column_name = 'graded_at'
  ) THEN
      UPDATE quiz_attempts SET completed_at = graded_at 
      WHERE status = 'graded' AND graded_at IS NOT NULL AND completed_at IS NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'quiz_attempts' 
    AND column_name = 'status'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'quiz_attempts' 
    AND column_name = 'submitted_at'
  ) THEN
      UPDATE quiz_attempts SET completed_at = submitted_at 
      WHERE status IN ('submitted', 'graded') AND submitted_at IS NOT NULL AND completed_at IS NULL;
  END IF;
END$$;

-- Create function for auto-setting completed_at (outside DO block)
CREATE OR REPLACE FUNCTION set_quiz_attempt_completed_at()
RETURNS TRIGGER AS $func$
BEGIN
  IF NEW.status = 'graded' AND NEW.graded_at IS NOT NULL THEN
    NEW.completed_at = NEW.graded_at;
  ELSIF NEW.status = 'submitted' AND NEW.submitted_at IS NOT NULL AND NEW.completed_at IS NULL THEN
    NEW.completed_at = NEW.submitted_at;
  END IF;
  RETURN NEW;
END;
$func$ LANGUAGE plpgsql;

-- Create trigger if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'set_quiz_attempt_completed_at_trigger'
  ) THEN
    CREATE TRIGGER set_quiz_attempt_completed_at_trigger
      BEFORE INSERT OR UPDATE ON quiz_attempts
      FOR EACH ROW
      EXECUTE FUNCTION set_quiz_attempt_completed_at();
  END IF;
END$$;

COMMENT ON COLUMN quiz_attempts.completed_at IS 'Timestamp when quiz attempt was completed (submitted or graded)';

-- Ensure user_streaks has all required columns (if table exists)
DO $$
BEGIN
  -- Only proceed if user_streaks table exists
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'user_streaks'
  ) THEN
    -- Add level column if it doesn't exist
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_schema = 'public' 
      AND table_name = 'user_streaks' 
      AND column_name = 'level'
    ) THEN
      ALTER TABLE user_streaks ADD COLUMN level INTEGER DEFAULT 1;
      ALTER TABLE user_streaks ADD CONSTRAINT valid_level CHECK (level >= 1);
    END IF;
  END IF;
END$$;

-- Create user_points view for API compatibility
-- The home service queries user_points.total_points and user_points.level
-- But these are stored in user_streaks, so we create a view
DO $$
BEGIN
  -- Only create view if user_streaks table exists
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'user_streaks'
  ) THEN
    -- Drop existing view if it exists (to recreate with correct structure)
    DROP VIEW IF EXISTS user_points CASCADE;
    
    -- Create user_points view that maps to user_streaks
    EXECUTE '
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
      FROM user_streaks us
    ';
    
    GRANT SELECT ON user_points TO authenticated;
    
    COMMENT ON VIEW user_points IS 'View providing user points summary (mapped from user_streaks) for API compatibility';
    
    -- Also create user_points_summary view for other uses
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.views 
      WHERE table_schema = 'public' 
      AND table_name = 'user_points_summary'
    ) THEN
      CREATE VIEW user_points_summary AS
      SELECT * FROM user_points;
      
      GRANT SELECT ON user_points_summary TO authenticated;
      
      COMMENT ON VIEW user_points_summary IS 'Summary view of user points and level for quick access';
    END IF;
  END IF;
END$$;

-- Rename the transaction table to avoid confusion (if user_points table exists as a table)
DO $$
BEGIN
  -- If user_points exists as a table (transaction ledger), rename it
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
    COMMENT ON TABLE user_points_transactions IS 'Transaction ledger for all point changes (renamed from user_points)';
  END IF;
END$$;

-- Create index on quiz_attempts for better performance on home endpoint queries
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_completed 
  ON quiz_attempts(user_id, completed_at DESC) 
  WHERE status IN ('submitted', 'graded') AND completed_at IS NOT NULL;

-- Create index on materials for better performance
CREATE INDEX IF NOT EXISTS idx_materials_user_created 
  ON materials(user_id, created_at DESC);

-- Create index on user_badges (via user_achievements) for better performance
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'user_achievements'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_user_achievements_user_unlocked 
      ON user_achievements(user_id, unlocked_at DESC);
  END IF;
END$$;

-- Create index on study_tasks for today's plan queries
CREATE INDEX IF NOT EXISTS idx_study_tasks_user_date_priority 
  ON study_tasks(user_id, task_date, priority DESC, start_time NULLS LAST);

-- Ensure courses table has all required columns for home endpoint
DO $$
BEGIN
  -- Check if courses table exists (it should from migration 004)
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'courses'
  ) THEN
    -- Ensure color column exists
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_schema = 'public' 
      AND table_name = 'courses' 
      AND column_name = 'color'
    ) THEN
      ALTER TABLE courses ADD COLUMN color VARCHAR(7);
    END IF;
    
    -- Ensure icon column exists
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

-- Comments (safely)
DO $$
BEGIN
  -- Comment on user_badges if it exists and is a view
  IF EXISTS (
    SELECT 1 FROM information_schema.views 
    WHERE table_schema = 'public' 
    AND table_name = 'user_badges'
  ) THEN
    COMMENT ON VIEW user_badges IS 'View providing user badges (mapped from user_achievements)';
  END IF;

  -- Comment on badges if it exists and is a view
  IF EXISTS (
    SELECT 1 FROM information_schema.views 
    WHERE table_schema = 'public' 
    AND table_name = 'badges'
  ) THEN
    COMMENT ON VIEW badges IS 'View providing badges (mapped from achievements)';
  END IF;

  -- Comment on user_points_summary if it exists and is a view
  IF EXISTS (
    SELECT 1 FROM information_schema.views 
    WHERE table_schema = 'public' 
    AND table_name = 'user_points_summary'
  ) THEN
    COMMENT ON VIEW user_points_summary IS 'Summary view of user points, level, and streak data';
  END IF;
END$$;

-- Final verification: Create a function to check if all required tables/views exist
CREATE OR REPLACE FUNCTION verify_home_endpoint_tables()
RETURNS TABLE (
  table_name TEXT,
  table_exists BOOLEAN,
  status TEXT
) AS $func$
BEGIN
  RETURN QUERY
  SELECT 
    'users'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND information_schema.tables.table_name = 'users'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND information_schema.tables.table_name = 'users') 
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'user_streaks'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'user_streaks'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'user_streaks') 
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'user_badges'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.views WHERE table_schema = 'public' AND information_schema.views.table_name = 'user_badges')
    OR EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'user_badges'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.views WHERE table_schema = 'public' AND information_schema.views.table_name = 'user_badges')
         OR EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'user_badges')
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'quiz_attempts'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'quiz_attempts'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'quiz_attempts') 
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'materials'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'materials'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'materials') 
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'study_tasks'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'study_tasks'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'study_tasks') 
         THEN 'OK' ELSE 'MISSING' END;
  
  RETURN QUERY
  SELECT 
    'courses'::TEXT,
    EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'courses'),
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND information_schema.tables.table_name = 'courses') 
         THEN 'OK' ELSE 'MISSING' END;
END;
$func$ LANGUAGE plpgsql;

COMMENT ON FUNCTION verify_home_endpoint_tables IS 'Verifies all tables/views required for home endpoint exist';
