-- =====================================================
-- Gamification System Migration
-- Description: Points, streaks, achievements, and rewards system
-- =====================================================

-- Create enum for point transaction types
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

-- Create user_points table (ledger-style for tracking all point changes)
CREATE TABLE IF NOT EXISTS user_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_type point_transaction_type NOT NULL,
  points INTEGER NOT NULL, -- Can be negative for deductions
  balance_after INTEGER NOT NULL, -- Running balance after this transaction
  reference_type VARCHAR(50), -- e.g., 'quiz', 'task', 'achievement'
  reference_id UUID, -- ID of the related entity
  description TEXT, -- Human-readable description
  metadata JSONB, -- Additional data (e.g., quiz score, streak day)
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_points CHECK (points != 0) -- Must be adding or removing points
);

-- Create user_streaks table (tracks current and longest streaks)
CREATE TABLE IF NOT EXISTS user_streaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  current_streak INTEGER DEFAULT 0, -- Current consecutive days
  longest_streak INTEGER DEFAULT 0, -- Longest streak achieved
  last_activity_date DATE, -- Last date user had activity
  streak_started_at DATE, -- When current streak started
  streak_freeze_count INTEGER DEFAULT 0, -- Number of freeze tokens available
  total_points_earned INTEGER DEFAULT 0, -- Cached total points
  level INTEGER DEFAULT 1, -- User level based on points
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

-- Create achievements table (predefined achievements)
CREATE TABLE IF NOT EXISTS achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  description TEXT NOT NULL,
  icon_url TEXT, -- URL to achievement badge/icon
  category VARCHAR(50), -- e.g., 'quiz', 'streak', 'course', 'social'
  points_reward INTEGER DEFAULT 0, -- Points awarded when unlocked
  requirement_type VARCHAR(50) NOT NULL, -- e.g., 'quiz_count', 'streak_days', 'points_total'
  requirement_value INTEGER NOT NULL, -- Threshold to unlock (e.g., 10 quizzes)
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_requirement_value CHECK (requirement_value > 0)
);

-- Create user_achievements table (tracks which achievements users have unlocked)
CREATE TABLE IF NOT EXISTS user_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  notified BOOLEAN DEFAULT false, -- Has user been notified of this achievement
  CONSTRAINT unique_user_achievement UNIQUE (user_id, achievement_id)
);

-- Create leaderboard view (materialized for performance)
CREATE MATERIALIZED VIEW leaderboard AS
SELECT
  us.user_id,
  us.total_points_earned,
  us.level,
  us.current_streak,
  us.longest_streak,
  ROW_NUMBER() OVER (ORDER BY us.total_points_earned DESC, us.longest_streak DESC) as rank,
  COUNT(ua.id) as achievements_count
FROM user_streaks us
LEFT JOIN user_achievements ua ON ua.user_id = us.user_id
GROUP BY us.user_id, us.total_points_earned, us.level, us.current_streak, us.longest_streak
ORDER BY us.total_points_earned DESC;

-- Create indexes for better query performance
CREATE INDEX idx_user_points_user_id ON user_points(user_id);
CREATE INDEX idx_user_points_created_at ON user_points(created_at DESC);
CREATE INDEX idx_user_points_transaction_type ON user_points(transaction_type);
CREATE INDEX idx_user_points_reference ON user_points(reference_type, reference_id);

CREATE INDEX idx_user_streaks_user_id ON user_streaks(user_id);
CREATE INDEX idx_user_streaks_total_points ON user_streaks(total_points_earned DESC);
CREATE INDEX idx_user_streaks_current_streak ON user_streaks(current_streak DESC);

CREATE INDEX idx_achievements_category ON achievements(category);
CREATE INDEX idx_achievements_is_active ON achievements(is_active);

CREATE INDEX idx_user_achievements_user_id ON user_achievements(user_id);
CREATE INDEX idx_user_achievements_achievement_id ON user_achievements(achievement_id);
CREATE INDEX idx_user_achievements_unlocked_at ON user_achievements(unlocked_at DESC);

-- Index for leaderboard materialized view
CREATE UNIQUE INDEX idx_leaderboard_user_id ON leaderboard(user_id);
CREATE INDEX idx_leaderboard_rank ON leaderboard(rank);

-- Enable Row Level Security (RLS)
ALTER TABLE user_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_achievements ENABLE ROW LEVEL SECURITY;

-- RLS Policies for user_points
CREATE POLICY "Users can view their own point transactions"
  ON user_points FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert point transactions"
  ON user_points FOR INSERT
  WITH CHECK (true); -- Backend service handles authorization

-- RLS Policies for user_streaks
CREATE POLICY "Users can view their own streak data"
  ON user_streaks FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view leaderboard (all streaks)"
  ON user_streaks FOR SELECT
  USING (true); -- Public leaderboard

CREATE POLICY "System can manage streak data"
  ON user_streaks FOR ALL
  USING (true); -- Backend service handles authorization

-- RLS Policies for achievements
CREATE POLICY "Anyone can view active achievements"
  ON achievements FOR SELECT
  USING (is_active = true);

-- RLS Policies for user_achievements
CREATE POLICY "Users can view their own achievements"
  ON user_achievements FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view others' achievement counts"
  ON user_achievements FOR SELECT
  USING (true); -- Public achievement counts for leaderboard

-- Trigger to auto-update updated_at timestamp
DROP FUNCTION IF EXISTS update_user_streaks_updated_at();
CREATE OR REPLACE FUNCTION update_user_streaks_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER user_streaks_updated_at_trigger
  BEFORE UPDATE ON user_streaks
  FOR EACH ROW
  EXECUTE FUNCTION update_user_streaks_updated_at();

-- Function to add points to a user
DROP FUNCTION IF EXISTS add_user_points(UUID, point_transaction_type, INTEGER, VARCHAR, UUID, TEXT, JSONB);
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
  v_user_streak_id UUID;
BEGIN
  -- Get current balance from user_streaks or create if doesn't exist
  INSERT INTO user_streaks (user_id, total_points_earned)
  VALUES (p_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT total_points_earned, id INTO v_current_balance, v_user_streak_id
  FROM user_streaks
  WHERE user_id = p_user_id;

  -- Calculate new balance
  v_new_balance := v_current_balance + p_points;

  -- Prevent negative balance
  IF v_new_balance < 0 THEN
    RAISE EXCEPTION 'Insufficient points. Current balance: %, Attempted deduction: %', v_current_balance, p_points;
  END IF;

  -- Insert transaction record
  INSERT INTO user_points (
    user_id,
    transaction_type,
    points,
    balance_after,
    reference_type,
    reference_id,
    description,
    metadata
  ) VALUES (
    p_user_id,
    p_transaction_type,
    p_points,
    v_new_balance,
    p_reference_type,
    p_reference_id,
    p_description,
    p_metadata
  )
  RETURNING id INTO v_transaction_id;

  -- Update user_streaks balance
  UPDATE user_streaks
  SET total_points_earned = v_new_balance
  WHERE user_id = p_user_id;

  RETURN QUERY SELECT v_transaction_id, v_new_balance;
END;
$$ LANGUAGE plpgsql;

-- Function to update user streak
DROP FUNCTION IF EXISTS update_user_streak(UUID);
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
  -- Get or create user streak record
  INSERT INTO user_streaks (user_id, current_streak, longest_streak)
  VALUES (p_user_id, 0, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT last_activity_date, user_streaks.current_streak, user_streaks.longest_streak
  INTO v_last_activity_date, v_current_streak, v_longest_streak
  FROM user_streaks
  WHERE user_id = p_user_id;

  -- Check streak status
  IF v_last_activity_date IS NULL THEN
    -- First activity ever
    v_current_streak := 1;
    v_longest_streak := 1;
    v_streak_continued := true;
  ELSIF v_last_activity_date = v_today THEN
    -- Already active today, no change
    v_streak_continued := false;
  ELSIF v_last_activity_date = v_today - INTERVAL '1 day' THEN
    -- Consecutive day, increment streak
    v_current_streak := v_current_streak + 1;
    v_longest_streak := GREATEST(v_longest_streak, v_current_streak);
    v_streak_continued := true;
  ELSE
    -- Streak broken, reset to 1
    v_current_streak := 1;
    v_streak_reset := true;
  END IF;

  -- Update the record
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

-- Function to check and unlock achievements
DROP FUNCTION IF EXISTS check_and_unlock_achievements(UUID);
CREATE OR REPLACE FUNCTION check_and_unlock_achievements(p_user_id UUID)
RETURNS TABLE (
  achievement_id UUID,
  achievement_name VARCHAR,
  points_awarded INTEGER
) AS $$
DECLARE
  v_achievement RECORD;
  v_user_value INTEGER;
  v_quiz_count INTEGER;
  v_total_points INTEGER;
  v_current_streak INTEGER;
BEGIN
  -- Get user stats
  SELECT us.total_points_earned, us.current_streak
  INTO v_total_points, v_current_streak
  FROM user_streaks us
  WHERE us.user_id = p_user_id;

  -- Get quiz count
  SELECT COUNT(*) INTO v_quiz_count
  FROM quiz_attempts qa
  WHERE qa.user_id = p_user_id
  AND qa.status = 'graded';

  -- Check each active achievement
  FOR v_achievement IN
    SELECT a.* FROM achievements a
    WHERE a.is_active = true
    AND NOT EXISTS (
      SELECT 1 FROM user_achievements ua
      WHERE ua.user_id = p_user_id
      AND ua.achievement_id = a.id
    )
  LOOP
    -- Determine if user meets requirement
    CASE v_achievement.requirement_type
      WHEN 'quiz_count' THEN
        v_user_value := v_quiz_count;
      WHEN 'points_total' THEN
        v_user_value := v_total_points;
      WHEN 'streak_days' THEN
        v_user_value := v_current_streak;
      ELSE
        CONTINUE; -- Unknown requirement type
    END CASE;

    -- If user meets requirement, unlock achievement
    IF v_user_value >= v_achievement.requirement_value THEN
      -- Insert achievement unlock
      INSERT INTO user_achievements (user_id, achievement_id)
      VALUES (p_user_id, v_achievement.id);

      -- Award points if applicable
      IF v_achievement.points_reward > 0 THEN
        PERFORM add_user_points(
          p_user_id,
          'achievement_unlocked',
          v_achievement.points_reward,
          'achievement',
          v_achievement.id,
          'Unlocked: ' || v_achievement.name,
          jsonb_build_object('achievement_name', v_achievement.name)
        );
      END IF;

      -- Return this achievement
      RETURN QUERY SELECT
        v_achievement.id,
        v_achievement.name,
        v_achievement.points_reward;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function to refresh leaderboard (call periodically or after major point changes)
DROP FUNCTION IF EXISTS refresh_leaderboard();
CREATE OR REPLACE FUNCTION refresh_leaderboard()
RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY leaderboard;
END;
$$ LANGUAGE plpgsql;

-- Insert some default achievements
INSERT INTO achievements (name, description, category, points_reward, requirement_type, requirement_value) VALUES
  ('First Steps', 'Complete your first quiz', 'quiz', 10, 'quiz_count', 1),
  ('Quiz Enthusiast', 'Complete 10 quizzes', 'quiz', 50, 'quiz_count', 10),
  ('Quiz Master', 'Complete 50 quizzes', 'quiz', 200, 'quiz_count', 50),
  ('Quiz Legend', 'Complete 100 quizzes', 'quiz', 500, 'quiz_count', 100),
  ('On Fire', 'Maintain a 7-day streak', 'streak', 30, 'streak_days', 7),
  ('Unstoppable', 'Maintain a 30-day streak', 'streak', 150, 'streak_days', 30),
  ('Point Collector', 'Earn 1000 total points', 'points', 100, 'points_total', 1000),
  ('Point Millionaire', 'Earn 10000 total points', 'points', 1000, 'points_total', 10000);

-- Comments
COMMENT ON TABLE user_points IS 'Ledger of all point transactions for users';
COMMENT ON TABLE user_streaks IS 'Current and historical streak data per user';
COMMENT ON TABLE achievements IS 'Predefined achievements that users can unlock';
COMMENT ON TABLE user_achievements IS 'Tracks which achievements users have unlocked';
COMMENT ON MATERIALIZED VIEW leaderboard IS 'Cached leaderboard rankings based on points';

COMMENT ON FUNCTION add_user_points(UUID, point_transaction_type, INTEGER, VARCHAR, UUID, TEXT, JSONB) IS 'Safely add or deduct points from a user account';
COMMENT ON FUNCTION update_user_streak(UUID) IS 'Update user streak based on daily activity';
COMMENT ON FUNCTION check_and_unlock_achievements(UUID) IS 'Check if user has unlocked any new achievements';
COMMENT ON FUNCTION refresh_leaderboard() IS 'Refresh the materialized leaderboard view';
