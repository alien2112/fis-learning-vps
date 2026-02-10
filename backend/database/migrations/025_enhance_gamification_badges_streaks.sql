-- =====================================================
-- Enhanced Gamification: Badges, Streaks, and Levels
-- Description: Adds badges system, enhanced streak tracking, and level progression
-- =====================================================

-- Drop existing tables if they exist (for clean migration)
DROP TABLE IF EXISTS user_badges CASCADE;
DROP TABLE IF EXISTS daily_activity CASCADE;
DROP TABLE IF EXISTS badges CASCADE;

-- Create badges table (separate from achievements for specific UI requirements)
CREATE TABLE badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  description TEXT NOT NULL,
  icon_name VARCHAR(100), -- Icon identifier for frontend
  icon_color VARCHAR(50), -- Color for the badge icon
  category VARCHAR(50) NOT NULL, -- 'streak', 'quiz', 'ai', 'materials', 'general'
  tier VARCHAR(20) DEFAULT 'bronze', -- 'bronze', 'silver', 'gold', 'platinum'
  requirement_type VARCHAR(50) NOT NULL, -- 'streak_days', 'quiz_count', 'ai_questions', 'materials_uploaded', 'perfect_score', 'speed_bonus'
  requirement_value INTEGER NOT NULL,
  points_reward INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_badge_requirement CHECK (requirement_value > 0)
);

-- Create user_badges table (tracks user badge progress and earned status)
CREATE TABLE user_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  badge_id UUID NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  progress INTEGER DEFAULT 0, -- Current progress towards requirement
  is_earned BOOLEAN DEFAULT false,
  earned_at TIMESTAMP WITH TIME ZONE,
  notified BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_user_badge UNIQUE (user_id, badge_id)
);

-- Create daily_activity table (tracks daily study activities for streak/calendar)
CREATE TABLE daily_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_date DATE NOT NULL,
  quiz_completed INTEGER DEFAULT 0,
  ai_summaries_generated INTEGER DEFAULT 0,
  materials_uploaded INTEGER DEFAULT 0,
  study_minutes INTEGER DEFAULT 0,
  points_earned INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_user_daily_activity UNIQUE (user_id, activity_date)
);

-- Add total_study_days to user_streaks if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_streaks' AND column_name = 'total_study_days'
  ) THEN
    ALTER TABLE user_streaks ADD COLUMN total_study_days INTEGER DEFAULT 0;
  END IF;
END $$;

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_badges_category ON badges(category);
CREATE INDEX IF NOT EXISTS idx_badges_tier ON badges(tier);
CREATE INDEX IF NOT EXISTS idx_badges_is_active ON badges(is_active);
CREATE INDEX IF NOT EXISTS idx_badges_requirement_type ON badges(requirement_type);

CREATE INDEX IF NOT EXISTS idx_user_badges_user_id ON user_badges(user_id);
CREATE INDEX IF NOT EXISTS idx_user_badges_badge_id ON user_badges(badge_id);
CREATE INDEX IF NOT EXISTS idx_user_badges_is_earned ON user_badges(is_earned);
CREATE INDEX IF NOT EXISTS idx_user_badges_earned_at ON user_badges(earned_at DESC);

CREATE INDEX IF NOT EXISTS idx_daily_activity_user_id ON daily_activity(user_id);
CREATE INDEX IF NOT EXISTS idx_daily_activity_date ON daily_activity(activity_date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_activity_user_date ON daily_activity(user_id, activity_date);

-- Enable RLS
ALTER TABLE badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_activity ENABLE ROW LEVEL SECURITY;

-- RLS Policies for badges
CREATE POLICY "Anyone can view active badges"
  ON badges FOR SELECT
  USING (is_active = true);

-- RLS Policies for user_badges
CREATE POLICY "Users can view their own badge progress"
  ON user_badges FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can manage user badges"
  ON user_badges FOR ALL
  USING (true);

-- RLS Policies for daily_activity
CREATE POLICY "Users can view their own daily activity"
  ON daily_activity FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can manage daily activity"
  ON daily_activity FOR ALL
  USING (true);

-- Trigger for user_badges updated_at
CREATE OR REPLACE FUNCTION update_user_badges_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS user_badges_updated_at_trigger ON user_badges;
CREATE TRIGGER user_badges_updated_at_trigger
  BEFORE UPDATE ON user_badges
  FOR EACH ROW
  EXECUTE FUNCTION update_user_badges_updated_at();

-- Trigger for daily_activity updated_at
CREATE OR REPLACE FUNCTION update_daily_activity_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS daily_activity_updated_at_trigger ON daily_activity;
CREATE TRIGGER daily_activity_updated_at_trigger
  BEFORE UPDATE ON daily_activity
  FOR EACH ROW
  EXECUTE FUNCTION update_daily_activity_updated_at();

-- Function to record daily activity
CREATE OR REPLACE FUNCTION record_daily_activity(
  p_user_id UUID,
  p_activity_type VARCHAR,
  p_count INTEGER DEFAULT 1,
  p_points INTEGER DEFAULT 0
)
RETURNS void AS $$
DECLARE
  v_today DATE := CURRENT_DATE;
BEGIN
  -- Insert or update daily activity
  INSERT INTO daily_activity (user_id, activity_date)
  VALUES (p_user_id, v_today)
  ON CONFLICT (user_id, activity_date) DO NOTHING;

  -- Update the specific activity type
  CASE p_activity_type
    WHEN 'quiz' THEN
      UPDATE daily_activity 
      SET quiz_completed = quiz_completed + p_count,
          points_earned = points_earned + p_points
      WHERE user_id = p_user_id AND activity_date = v_today;
    WHEN 'ai_summary' THEN
      UPDATE daily_activity 
      SET ai_summaries_generated = ai_summaries_generated + p_count,
          points_earned = points_earned + p_points
      WHERE user_id = p_user_id AND activity_date = v_today;
    WHEN 'material' THEN
      UPDATE daily_activity 
      SET materials_uploaded = materials_uploaded + p_count,
          points_earned = points_earned + p_points
      WHERE user_id = p_user_id AND activity_date = v_today;
    WHEN 'study_time' THEN
      UPDATE daily_activity 
      SET study_minutes = study_minutes + p_count
      WHERE user_id = p_user_id AND activity_date = v_today;
    ELSE
      UPDATE daily_activity 
      SET points_earned = points_earned + p_points
      WHERE user_id = p_user_id AND activity_date = v_today;
  END CASE;

  -- Update total study days in user_streaks
  UPDATE user_streaks
  SET total_study_days = (
    SELECT COUNT(DISTINCT activity_date) 
    FROM daily_activity 
    WHERE user_id = p_user_id
  )
  WHERE user_id = p_user_id;
END;
$$ LANGUAGE plpgsql;

-- Function to update badge progress
CREATE OR REPLACE FUNCTION update_badge_progress(
  p_user_id UUID,
  p_requirement_type VARCHAR,
  p_new_value INTEGER
)
RETURNS TABLE (
  badge_id UUID,
  badge_name VARCHAR,
  is_newly_earned BOOLEAN,
  points_awarded INTEGER
) AS $$
DECLARE
  v_badge RECORD;
  v_is_newly_earned BOOLEAN;
BEGIN
  -- Loop through all badges of this requirement type
  FOR v_badge IN
    SELECT b.* FROM badges b
    WHERE b.requirement_type = p_requirement_type
    AND b.is_active = true
  LOOP
    v_is_newly_earned := false;
    
    -- Insert or update user_badge record
    INSERT INTO user_badges (user_id, badge_id, progress)
    VALUES (p_user_id, v_badge.id, p_new_value)
    ON CONFLICT (user_id, badge_id) 
    DO UPDATE SET 
      progress = p_new_value,
      is_earned = CASE 
        WHEN user_badges.is_earned THEN true
        WHEN p_new_value >= v_badge.requirement_value THEN true
        ELSE false
      END,
      earned_at = CASE
        WHEN user_badges.is_earned THEN user_badges.earned_at
        WHEN p_new_value >= v_badge.requirement_value THEN NOW()
        ELSE NULL
      END;

    -- Check if just earned
    SELECT ub.is_earned AND ub.earned_at >= NOW() - INTERVAL '1 second'
    INTO v_is_newly_earned
    FROM user_badges ub
    WHERE ub.user_id = p_user_id AND ub.badge_id = v_badge.id;

    -- Award points if newly earned
    IF v_is_newly_earned AND v_badge.points_reward > 0 THEN
      PERFORM add_user_points(
        p_user_id,
        'achievement_unlocked',
        v_badge.points_reward,
        'badge',
        v_badge.id,
        'Earned badge: ' || v_badge.name,
        jsonb_build_object('badge_name', v_badge.name, 'tier', v_badge.tier)
      );
    END IF;

    RETURN QUERY SELECT v_badge.id, v_badge.name, v_is_newly_earned, 
      CASE WHEN v_is_newly_earned THEN v_badge.points_reward ELSE 0 END;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function to get user's weekly activity (for streak screen)
CREATE OR REPLACE FUNCTION get_weekly_activity(p_user_id UUID)
RETURNS TABLE (
  activity_date DATE,
  day_name VARCHAR,
  has_activity BOOLEAN,
  quiz_completed INTEGER,
  ai_summaries_generated INTEGER,
  points_earned INTEGER
) AS $$
DECLARE
  v_start_date DATE := date_trunc('week', CURRENT_DATE)::date;
  v_end_date DATE := v_start_date + INTERVAL '6 days';
BEGIN
  RETURN QUERY
  WITH date_series AS (
    SELECT generate_series(v_start_date, v_end_date, '1 day'::interval)::date as day_date
  )
  SELECT 
    ds.day_date as activity_date,
    to_char(ds.day_date, 'Dy')::VARCHAR as day_name,
    COALESCE(da.id IS NOT NULL, false) as has_activity,
    COALESCE(da.quiz_completed, 0) as quiz_completed,
    COALESCE(da.ai_summaries_generated, 0) as ai_summaries_generated,
    COALESCE(da.points_earned, 0) as points_earned
  FROM date_series ds
  LEFT JOIN daily_activity da ON da.activity_date = ds.day_date AND da.user_id = p_user_id
  ORDER BY ds.day_date;
END;
$$ LANGUAGE plpgsql;

-- Function to get points breakdown
CREATE OR REPLACE FUNCTION get_points_breakdown(p_user_id UUID)
RETURNS TABLE (
  point_category VARCHAR,
  point_total BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cat::VARCHAR,
    SUM(pts)::BIGINT
  FROM (
    SELECT 
      CASE 
        WHEN up.transaction_type::text = 'quiz_completed' THEN 'quizzes'
        WHEN up.transaction_type::text = 'streak_bonus' THEN 'study_streak'
        WHEN up.transaction_type::text = 'daily_login' THEN 'bonuses'
        WHEN up.transaction_type::text = 'achievement_unlocked' THEN 'bonuses'
        WHEN up.reference_type = 'ai_summary' THEN 'ai_summaries'
        ELSE 'other'
      END as cat,
      up.points as pts
    FROM user_points up
    WHERE up.user_id = p_user_id
    AND up.points > 0
  ) AS subq
  GROUP BY cat
  ORDER BY 2 DESC;
END;
$$ LANGUAGE plpgsql;

-- Insert default badges
INSERT INTO badges (name, description, icon_name, icon_color, category, tier, requirement_type, requirement_value, points_reward, sort_order) VALUES
  -- Streak badges
  ('Day Streak 7', 'Study 7 days in a row', 'flame', '#FF9500', 'streak', 'bronze', 'streak_days', 7, 50, 1),
  ('Day Streak 14', 'Study 14 days in a row', 'flame', '#C0C0C0', 'streak', 'silver', 'streak_days', 14, 100, 2),
  ('Day Streak 30', 'Study 30 days in a row', 'flame', '#FFD700', 'streak', 'gold', 'streak_days', 30, 200, 3),
  ('Day Streak 60', 'Study 60 days in a row', 'flame', '#E5E4E2', 'streak', 'platinum', 'streak_days', 60, 500, 4),
  
  -- Quiz badges
  ('Quiz Master', 'Complete 10 quizzes', 'trophy', '#4A90D9', 'quiz', 'bronze', 'quiz_count', 10, 50, 5),
  ('Quiz Expert', 'Complete 50 quizzes', 'trophy', '#C0C0C0', 'quiz', 'silver', 'quiz_count', 50, 150, 6),
  ('Quiz Legend', 'Complete 100 quizzes', 'trophy', '#FFD700', 'quiz', 'gold', 'quiz_count', 100, 300, 7),
  
  -- AI badges
  ('AI Explorer', 'Ask AI 20 questions', 'sparkle', '#9B59B6', 'ai', 'bronze', 'ai_questions', 20, 40, 8),
  ('AI Enthusiast', 'Ask AI 100 questions', 'sparkle', '#C0C0C0', 'ai', 'silver', 'ai_questions', 100, 100, 9),
  ('AI Master', 'Ask AI 500 questions', 'sparkle', '#FFD700', 'ai', 'gold', 'ai_questions', 500, 250, 10),
  
  -- Materials badges
  ('Bookworm', 'Upload 5 study materials', 'book', '#E67E22', 'materials', 'bronze', 'materials_uploaded', 5, 30, 11),
  ('Library Builder', 'Upload 20 study materials', 'book', '#C0C0C0', 'materials', 'silver', 'materials_uploaded', 20, 80, 12),
  ('Knowledge Curator', 'Upload 50 study materials', 'book', '#FFD700', 'materials', 'gold', 'materials_uploaded', 50, 200, 13),
  
  -- Perfect score badges
  ('Perfect Score', 'Get a perfect score on a quiz', 'star', '#FFD700', 'quiz', 'bronze', 'perfect_score', 1, 50, 14),
  ('Perfect Streak 5', 'Get 5 perfect scores', 'star', '#C0C0C0', 'quiz', 'silver', 'perfect_score', 5, 150, 15),
  ('Perfect Streak 20', 'Get 20 perfect scores', 'star', '#FFD700', 'quiz', 'gold', 'perfect_score', 20, 400, 16);

-- Comments
COMMENT ON TABLE badges IS 'Predefined badges that users can earn through activities';
COMMENT ON TABLE user_badges IS 'Tracks user progress and earned badges';
COMMENT ON TABLE daily_activity IS 'Daily study activity tracking for streaks and analytics';
COMMENT ON FUNCTION record_daily_activity(UUID, VARCHAR, INTEGER, INTEGER) IS 'Record a daily activity for a user';
COMMENT ON FUNCTION update_badge_progress(UUID, VARCHAR, INTEGER) IS 'Update user progress towards badges';
COMMENT ON FUNCTION get_weekly_activity(UUID) IS 'Get weekly activity for streak screen';
COMMENT ON FUNCTION get_points_breakdown(UUID) IS 'Get points breakdown by category';
