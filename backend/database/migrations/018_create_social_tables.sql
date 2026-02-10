-- =====================================================
-- Social Features Migration
-- Description: Friends, study groups, leaderboards, activity feed
-- Scalability: Optimized for social graph queries, partitioning-ready
-- =====================================================

-- Create enum for friend request status
DO $$
BEGIN
  CREATE TYPE friend_request_status AS ENUM (
    'pending',
    'accepted',
    'rejected',
    'blocked'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for group visibility
DO $$
BEGIN
  CREATE TYPE group_visibility AS ENUM (
    'public',
    'private',
    'invite_only'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for group member role
DO $$
BEGIN
  CREATE TYPE group_member_role AS ENUM (
    'owner',
    'admin',
    'moderator',
    'member'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for activity type
DO $$
BEGIN
  CREATE TYPE social_activity_type AS ENUM (
    'joined',
    'achievement_earned',
    'badge_earned',
    'level_up',
    'streak_milestone',
    'course_completed',
    'quiz_completed',
    'quiz_high_score',
    'challenge_completed',
    'friend_added',
    'group_joined',
    'group_created',
    'leaderboard_rank',
    'milestone_reached'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for leaderboard type
DO $$
BEGIN
  CREATE TYPE leaderboard_type AS ENUM (
    'points_daily',
    'points_weekly',
    'points_monthly',
    'points_all_time',
    'streak_current',
    'streak_longest',
    'quizzes_completed',
    'quiz_accuracy',
    'courses_completed',
    'study_time'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- =====================================================
-- FRIENDSHIPS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Users involved (user_id < friend_id to prevent duplicates)
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  friend_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Status
  status friend_request_status DEFAULT 'pending',

  -- Who initiated
  initiated_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  accepted_at TIMESTAMP WITH TIME ZONE,

  -- Ensure unique pairs (one direction only)
  CONSTRAINT unique_friendship UNIQUE (user_id, friend_id),
  CONSTRAINT no_self_friendship CHECK (user_id != friend_id),
  CONSTRAINT ordered_users CHECK (user_id < friend_id)
);

-- =====================================================
-- USER BLOCKS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS user_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  reason TEXT,

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT unique_block UNIQUE (blocker_id, blocked_id),
  CONSTRAINT no_self_block CHECK (blocker_id != blocked_id)
);

-- =====================================================
-- STUDY GROUPS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS study_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Group info
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  description TEXT,
  avatar_url TEXT,
  banner_url TEXT,

  -- Settings
  visibility group_visibility DEFAULT 'public',
  max_members INTEGER DEFAULT 50,

  -- Focus
  subject VARCHAR(100),
  grade_level VARCHAR(50),
  tags VARCHAR(50)[] DEFAULT '{}',

  -- Owner
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Statistics
  member_count INTEGER DEFAULT 1,
  post_count INTEGER DEFAULT 0,

  -- Status
  is_active BOOLEAN DEFAULT true,
  is_verified BOOLEAN DEFAULT false,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- STUDY GROUP MEMBERS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS study_group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Role
  role group_member_role DEFAULT 'member',

  -- Status
  is_muted BOOLEAN DEFAULT false,
  notifications_enabled BOOLEAN DEFAULT true,

  -- Timestamps
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_active_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT unique_group_member UNIQUE (group_id, user_id)
);

-- =====================================================
-- GROUP INVITATIONS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS group_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,

  -- Invitation details
  inviter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invitee_id UUID REFERENCES auth.users(id) ON DELETE CASCADE, -- NULL for link invites

  -- Invite code (for link invites)
  invite_code VARCHAR(20) UNIQUE,

  -- Status
  status VARCHAR(20) DEFAULT 'pending', -- pending, accepted, rejected, expired

  -- Limits
  max_uses INTEGER,
  use_count INTEGER DEFAULT 0,

  -- Validity
  expires_at TIMESTAMP WITH TIME ZONE,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  responded_at TIMESTAMP WITH TIME ZONE
);

-- =====================================================
-- ACTIVITY FEED TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS social_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Activity details
  activity_type social_activity_type NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,

  -- Reference
  reference_type VARCHAR(50), -- 'achievement', 'quiz', 'course', etc.
  reference_id UUID,

  -- Visibility
  is_public BOOLEAN DEFAULT true,

  -- Engagement
  like_count INTEGER DEFAULT 0,
  comment_count INTEGER DEFAULT 0,
  share_count INTEGER DEFAULT 0,

  -- Metadata
  metadata JSONB DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- ACTIVITY LIKES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS activity_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL REFERENCES social_activities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT unique_activity_like UNIQUE (activity_id, user_id)
);

-- =====================================================
-- ACTIVITY COMMENTS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS activity_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL REFERENCES social_activities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  content TEXT NOT NULL,

  -- For replies
  parent_id UUID REFERENCES activity_comments(id) ON DELETE CASCADE,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- LEADERBOARDS TABLE (Cached/Materialized)
-- =====================================================
CREATE TABLE IF NOT EXISTS leaderboards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Leaderboard info
  type leaderboard_type NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,

  -- Scope
  scope VARCHAR(50) DEFAULT 'global', -- 'global', 'group:{id}', 'grade:{level}'
  scope_id UUID, -- group_id if scoped to group

  -- Status
  is_finalized BOOLEAN DEFAULT false,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT unique_leaderboard UNIQUE (type, period_start, period_end, scope, scope_id)
);

-- =====================================================
-- LEADERBOARD ENTRIES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS leaderboard_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  leaderboard_id UUID NOT NULL REFERENCES leaderboards(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Ranking
  rank INTEGER NOT NULL,
  score NUMERIC NOT NULL,

  -- Change from previous period
  rank_change INTEGER, -- Positive = improved, Negative = dropped

  -- Metadata
  metadata JSONB DEFAULT '{}', -- Additional stats

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT unique_leaderboard_entry UNIQUE (leaderboard_id, user_id)
);

-- =====================================================
-- USER SOCIAL PROFILES TABLE (Extended profile for social)
-- =====================================================
CREATE TABLE IF NOT EXISTS user_social_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Display
  display_name VARCHAR(50),
  bio TEXT,
  avatar_frame VARCHAR(50), -- Equipped avatar frame
  profile_theme VARCHAR(50), -- Equipped profile theme

  -- Privacy
  show_online_status BOOLEAN DEFAULT true,
  show_activity_feed BOOLEAN DEFAULT true,
  allow_friend_requests BOOLEAN DEFAULT true,
  allow_group_invites BOOLEAN DEFAULT true,
  show_leaderboard BOOLEAN DEFAULT true,

  -- Statistics
  friends_count INTEGER DEFAULT 0,
  groups_count INTEGER DEFAULT 0,

  -- Status
  last_online_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  online_status VARCHAR(20) DEFAULT 'offline', -- 'online', 'away', 'busy', 'offline'

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- CHALLENGES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS social_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Challenge info
  title VARCHAR(255) NOT NULL,
  description TEXT,
  challenge_type VARCHAR(50) NOT NULL, -- 'quiz_score', 'streak', 'study_time', etc.

  -- Target
  target_value NUMERIC NOT NULL,

  -- Participants
  creator_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  opponent_id UUID REFERENCES auth.users(id) ON DELETE CASCADE, -- NULL for open challenges

  -- Stakes
  points_wager INTEGER DEFAULT 0,
  reward_id UUID REFERENCES rewards(id) ON DELETE SET NULL,

  -- Status
  status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'active', 'completed', 'cancelled'
  winner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  -- Results
  creator_score NUMERIC DEFAULT 0,
  opponent_score NUMERIC DEFAULT 0,

  -- Timing
  starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
  ends_at TIMESTAMP WITH TIME ZONE NOT NULL,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- INDEXES
-- =====================================================

-- Friendships
CREATE INDEX IF NOT EXISTS idx_friendships_user
  ON friendships(user_id, status);

CREATE INDEX IF NOT EXISTS idx_friendships_friend
  ON friendships(friend_id, status);

CREATE INDEX IF NOT EXISTS idx_friendships_status
  ON friendships(status, created_at DESC)
  WHERE status = 'pending';

-- User blocks
CREATE INDEX IF NOT EXISTS idx_user_blocks_blocker
  ON user_blocks(blocker_id);

CREATE INDEX IF NOT EXISTS idx_user_blocks_blocked
  ON user_blocks(blocked_id);

-- Study groups
CREATE INDEX IF NOT EXISTS idx_study_groups_slug
  ON study_groups(slug)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_study_groups_visibility
  ON study_groups(visibility, member_count DESC)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_study_groups_subject
  ON study_groups(subject, grade_level)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_study_groups_owner
  ON study_groups(owner_id);

-- Group members
CREATE INDEX IF NOT EXISTS idx_group_members_group
  ON study_group_members(group_id, role);

CREATE INDEX IF NOT EXISTS idx_group_members_user
  ON study_group_members(user_id);

-- Group invitations
CREATE INDEX IF NOT EXISTS idx_group_invitations_invitee
  ON group_invitations(invitee_id, status)
  WHERE invitee_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_group_invitations_code
  ON group_invitations(invite_code)
  WHERE invite_code IS NOT NULL AND status = 'pending';

-- Social activities (high volume - consider partitioning by created_at)
CREATE INDEX IF NOT EXISTS idx_social_activities_user
  ON social_activities(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_social_activities_public
  ON social_activities(created_at DESC)
  WHERE is_public = true;

CREATE INDEX IF NOT EXISTS idx_social_activities_type
  ON social_activities(activity_type, created_at DESC);

-- Activity likes
CREATE INDEX IF NOT EXISTS idx_activity_likes_activity
  ON activity_likes(activity_id);

CREATE INDEX IF NOT EXISTS idx_activity_likes_user
  ON activity_likes(user_id);

-- Activity comments
CREATE INDEX IF NOT EXISTS idx_activity_comments_activity
  ON activity_comments(activity_id, created_at);

-- Leaderboards
CREATE INDEX IF NOT EXISTS idx_leaderboards_type_period
  ON leaderboards(type, period_start, period_end);

CREATE INDEX IF NOT EXISTS idx_leaderboards_scope
  ON leaderboards(scope, scope_id, type);

-- Leaderboard entries
CREATE INDEX IF NOT EXISTS idx_leaderboard_entries_leaderboard
  ON leaderboard_entries(leaderboard_id, rank);

CREATE INDEX IF NOT EXISTS idx_leaderboard_entries_user
  ON leaderboard_entries(user_id, leaderboard_id);

-- User social profiles
CREATE INDEX IF NOT EXISTS idx_user_social_profiles_online
  ON user_social_profiles(online_status, last_online_at DESC)
  WHERE show_online_status = true;

-- Challenges
CREATE INDEX IF NOT EXISTS idx_social_challenges_creator
  ON social_challenges(creator_id, status);

CREATE INDEX IF NOT EXISTS idx_social_challenges_opponent
  ON social_challenges(opponent_id, status)
  WHERE opponent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_social_challenges_active
  ON social_challenges(ends_at)
  WHERE status = 'active';

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaderboards ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaderboard_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_social_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_challenges ENABLE ROW LEVEL SECURITY;

-- Friendships: Users see their own friendships
CREATE POLICY friendships_select ON friendships
  FOR SELECT USING (auth.uid() = user_id OR auth.uid() = friend_id);

CREATE POLICY friendships_insert ON friendships
  FOR INSERT WITH CHECK (auth.uid() = initiated_by);

CREATE POLICY friendships_update ON friendships
  FOR UPDATE USING (auth.uid() = user_id OR auth.uid() = friend_id);

-- User blocks: Users see their own blocks
CREATE POLICY user_blocks_select ON user_blocks
  FOR SELECT USING (auth.uid() = blocker_id);

CREATE POLICY user_blocks_insert ON user_blocks
  FOR INSERT WITH CHECK (auth.uid() = blocker_id);

CREATE POLICY user_blocks_delete ON user_blocks
  FOR DELETE USING (auth.uid() = blocker_id);

-- Study groups: Public groups visible to all, private to members
CREATE POLICY study_groups_select ON study_groups
  FOR SELECT USING (
    visibility = 'public'
    OR owner_id = auth.uid()
    OR EXISTS (SELECT 1 FROM study_group_members WHERE group_id = id AND user_id = auth.uid())
  );

CREATE POLICY study_groups_insert ON study_groups
  FOR INSERT WITH CHECK (auth.uid() = owner_id);

CREATE POLICY study_groups_update ON study_groups
  FOR UPDATE USING (
    owner_id = auth.uid()
    OR EXISTS (SELECT 1 FROM study_group_members WHERE group_id = id AND user_id = auth.uid() AND role IN ('admin', 'owner'))
  );

-- Group members: Visible based on group visibility
CREATE POLICY study_group_members_select ON study_group_members
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM study_groups g
      WHERE g.id = group_id
      AND (g.visibility = 'public' OR g.owner_id = auth.uid() OR EXISTS (
        SELECT 1 FROM study_group_members m WHERE m.group_id = g.id AND m.user_id = auth.uid()
      ))
    )
  );

-- Social activities: Public activities visible to all
CREATE POLICY social_activities_select ON social_activities
  FOR SELECT USING (is_public = true OR user_id = auth.uid());

CREATE POLICY social_activities_insert ON social_activities
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Activity likes
CREATE POLICY activity_likes_select ON activity_likes
  FOR SELECT USING (true);

CREATE POLICY activity_likes_insert ON activity_likes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY activity_likes_delete ON activity_likes
  FOR DELETE USING (auth.uid() = user_id);

-- Activity comments
CREATE POLICY activity_comments_select ON activity_comments
  FOR SELECT USING (true);

CREATE POLICY activity_comments_insert ON activity_comments
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY activity_comments_update ON activity_comments
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY activity_comments_delete ON activity_comments
  FOR DELETE USING (auth.uid() = user_id);

-- Leaderboards: Visible to all
CREATE POLICY leaderboards_select ON leaderboards
  FOR SELECT USING (true);

-- Leaderboard entries: Visible based on user privacy settings
CREATE POLICY leaderboard_entries_select ON leaderboard_entries
  FOR SELECT USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM user_social_profiles
      WHERE user_id = leaderboard_entries.user_id AND show_leaderboard = true
    )
  );

-- User social profiles: Public profile visible to all
CREATE POLICY user_social_profiles_select ON user_social_profiles
  FOR SELECT USING (true);

CREATE POLICY user_social_profiles_insert ON user_social_profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY user_social_profiles_update ON user_social_profiles
  FOR UPDATE USING (auth.uid() = user_id);

-- Challenges
CREATE POLICY social_challenges_select ON social_challenges
  FOR SELECT USING (
    auth.uid() = creator_id
    OR auth.uid() = opponent_id
    OR opponent_id IS NULL -- Open challenges
  );

CREATE POLICY social_challenges_insert ON social_challenges
  FOR INSERT WITH CHECK (auth.uid() = creator_id);

CREATE POLICY social_challenges_update ON social_challenges
  FOR UPDATE USING (auth.uid() = creator_id OR auth.uid() = opponent_id);

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Auto-update updated_at
CREATE TRIGGER study_groups_updated_at_trigger
  BEFORE UPDATE ON study_groups
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

CREATE TRIGGER user_social_profiles_updated_at_trigger
  BEFORE UPDATE ON user_social_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

CREATE TRIGGER social_challenges_updated_at_trigger
  BEFORE UPDATE ON social_challenges
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

-- Update group member count
CREATE OR REPLACE FUNCTION update_group_member_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE study_groups SET member_count = member_count + 1 WHERE id = NEW.group_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE study_groups SET member_count = member_count - 1 WHERE id = OLD.group_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER study_group_members_count_trigger
  AFTER INSERT OR DELETE ON study_group_members
  FOR EACH ROW
  EXECUTE FUNCTION update_group_member_count();

-- Update activity like count
CREATE OR REPLACE FUNCTION update_activity_like_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE social_activities SET like_count = like_count + 1 WHERE id = NEW.activity_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE social_activities SET like_count = like_count - 1 WHERE id = OLD.activity_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER activity_likes_count_trigger
  AFTER INSERT OR DELETE ON activity_likes
  FOR EACH ROW
  EXECUTE FUNCTION update_activity_like_count();

-- Update activity comment count
CREATE OR REPLACE FUNCTION update_activity_comment_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE social_activities SET comment_count = comment_count + 1 WHERE id = NEW.activity_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE social_activities SET comment_count = comment_count - 1 WHERE id = OLD.activity_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER activity_comments_count_trigger
  AFTER INSERT OR DELETE ON activity_comments
  FOR EACH ROW
  EXECUTE FUNCTION update_activity_comment_count();

-- Update friend count
CREATE OR REPLACE FUNCTION update_friend_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status = 'accepted' AND OLD.status != 'accepted' THEN
    -- Friendship accepted
    UPDATE user_social_profiles SET friends_count = friends_count + 1 WHERE user_id = NEW.user_id;
    UPDATE user_social_profiles SET friends_count = friends_count + 1 WHERE user_id = NEW.friend_id;
  ELSIF TG_OP = 'DELETE' AND OLD.status = 'accepted' THEN
    -- Friendship removed
    UPDATE user_social_profiles SET friends_count = friends_count - 1 WHERE user_id = OLD.user_id;
    UPDATE user_social_profiles SET friends_count = friends_count - 1 WHERE user_id = OLD.friend_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER friendships_count_trigger
  AFTER UPDATE OR DELETE ON friendships
  FOR EACH ROW
  EXECUTE FUNCTION update_friend_count();

-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Get or create social profile
CREATE OR REPLACE FUNCTION get_or_create_social_profile(p_user_id UUID)
RETURNS user_social_profiles AS $$
DECLARE
  v_profile user_social_profiles;
BEGIN
  SELECT * INTO v_profile FROM user_social_profiles WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    INSERT INTO user_social_profiles (user_id)
    VALUES (p_user_id)
    RETURNING * INTO v_profile;
  END IF;

  RETURN v_profile;
END;
$$ LANGUAGE plpgsql;

-- Check if users are friends
CREATE OR REPLACE FUNCTION are_friends(p_user1 UUID, p_user2 UUID)
RETURNS BOOLEAN AS $$
DECLARE
  v_smaller UUID;
  v_larger UUID;
BEGIN
  IF p_user1 < p_user2 THEN
    v_smaller := p_user1;
    v_larger := p_user2;
  ELSE
    v_smaller := p_user2;
    v_larger := p_user1;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM friendships
    WHERE user_id = v_smaller AND friend_id = v_larger AND status = 'accepted'
  );
END;
$$ LANGUAGE plpgsql STABLE;

-- Check if user is blocked
CREATE OR REPLACE FUNCTION is_blocked(p_blocker UUID, p_blocked UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM user_blocks
    WHERE blocker_id = p_blocker AND blocked_id = p_blocked
  );
END;
$$ LANGUAGE plpgsql STABLE;

-- Send friend request
CREATE OR REPLACE FUNCTION send_friend_request(p_from UUID, p_to UUID)
RETURNS friendships AS $$
DECLARE
  v_smaller UUID;
  v_larger UUID;
  v_friendship friendships;
BEGIN
  -- Check for block
  IF is_blocked(p_to, p_from) THEN
    RAISE EXCEPTION 'Cannot send friend request';
  END IF;

  -- Normalize order
  IF p_from < p_to THEN
    v_smaller := p_from;
    v_larger := p_to;
  ELSE
    v_smaller := p_to;
    v_larger := p_from;
  END IF;

  -- Check existing
  SELECT * INTO v_friendship FROM friendships
  WHERE user_id = v_smaller AND friend_id = v_larger;

  IF FOUND THEN
    IF v_friendship.status = 'accepted' THEN
      RAISE EXCEPTION 'Already friends';
    ELSIF v_friendship.status = 'pending' THEN
      RAISE EXCEPTION 'Friend request already pending';
    ELSIF v_friendship.status = 'blocked' THEN
      RAISE EXCEPTION 'Cannot send friend request';
    END IF;
  END IF;

  -- Create friendship
  INSERT INTO friendships (user_id, friend_id, initiated_by, status)
  VALUES (v_smaller, v_larger, p_from, 'pending')
  ON CONFLICT (user_id, friend_id) DO UPDATE SET
    status = 'pending',
    initiated_by = p_from,
    created_at = NOW()
  RETURNING * INTO v_friendship;

  RETURN v_friendship;
END;
$$ LANGUAGE plpgsql;

-- Accept friend request
CREATE OR REPLACE FUNCTION accept_friend_request(p_user_id UUID, p_request_id UUID)
RETURNS friendships AS $$
DECLARE
  v_friendship friendships;
BEGIN
  SELECT * INTO v_friendship FROM friendships
  WHERE id = p_request_id
    AND status = 'pending'
    AND initiated_by != p_user_id
    AND (user_id = p_user_id OR friend_id = p_user_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Friend request not found';
  END IF;

  UPDATE friendships SET
    status = 'accepted',
    accepted_at = NOW()
  WHERE id = p_request_id
  RETURNING * INTO v_friendship;

  RETURN v_friendship;
END;
$$ LANGUAGE plpgsql;

-- Get leaderboard
CREATE OR REPLACE FUNCTION get_leaderboard(
  p_type leaderboard_type,
  p_scope VARCHAR DEFAULT 'global',
  p_scope_id UUID DEFAULT NULL,
  p_limit INTEGER DEFAULT 100,
  p_user_id UUID DEFAULT NULL
)
RETURNS TABLE (
  rank INTEGER,
  user_id UUID,
  display_name VARCHAR,
  avatar_url TEXT,
  score NUMERIC,
  rank_change INTEGER,
  is_current_user BOOLEAN
) AS $$
DECLARE
  v_period_start DATE;
  v_period_end DATE;
  v_leaderboard_id UUID;
BEGIN
  -- Determine period based on type
  CASE
    WHEN p_type LIKE '%_daily' THEN
      v_period_start := CURRENT_DATE;
      v_period_end := CURRENT_DATE;
    WHEN p_type LIKE '%_weekly' THEN
      v_period_start := DATE_TRUNC('week', CURRENT_DATE)::DATE;
      v_period_end := (DATE_TRUNC('week', CURRENT_DATE) + INTERVAL '6 days')::DATE;
    WHEN p_type LIKE '%_monthly' THEN
      v_period_start := DATE_TRUNC('month', CURRENT_DATE)::DATE;
      v_period_end := (DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month - 1 day')::DATE;
    ELSE
      v_period_start := '2000-01-01'::DATE;
      v_period_end := '2099-12-31'::DATE;
  END CASE;

  -- Get leaderboard ID
  SELECT id INTO v_leaderboard_id FROM leaderboards
  WHERE type = p_type
    AND period_start = v_period_start
    AND period_end = v_period_end
    AND scope = p_scope
    AND (scope_id = p_scope_id OR (scope_id IS NULL AND p_scope_id IS NULL));

  IF v_leaderboard_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    le.rank,
    le.user_id,
    COALESCE(usp.display_name, u.raw_user_meta_data->>'name', 'Anonymous')::VARCHAR AS display_name,
    (u.raw_user_meta_data->>'avatar_url')::TEXT AS avatar_url,
    le.score,
    le.rank_change,
    (le.user_id = p_user_id) AS is_current_user
  FROM leaderboard_entries le
  JOIN auth.users u ON u.id = le.user_id
  LEFT JOIN user_social_profiles usp ON usp.user_id = le.user_id
  WHERE le.leaderboard_id = v_leaderboard_id
    AND (usp.show_leaderboard = true OR le.user_id = p_user_id)
  ORDER BY le.rank
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql STABLE;

-- Create activity post
CREATE OR REPLACE FUNCTION create_activity(
  p_user_id UUID,
  p_type social_activity_type,
  p_title VARCHAR,
  p_description TEXT DEFAULT NULL,
  p_reference_type VARCHAR DEFAULT NULL,
  p_reference_id UUID DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'
)
RETURNS social_activities AS $$
DECLARE
  v_activity social_activities;
  v_profile user_social_profiles;
BEGIN
  -- Get user's social profile for visibility settings
  SELECT * INTO v_profile FROM user_social_profiles WHERE user_id = p_user_id;

  INSERT INTO social_activities (
    user_id, activity_type, title, description,
    reference_type, reference_id, metadata,
    is_public
  ) VALUES (
    p_user_id, p_type, p_title, p_description,
    p_reference_type, p_reference_id, p_metadata,
    COALESCE(v_profile.show_activity_feed, true)
  ) RETURNING * INTO v_activity;

  RETURN v_activity;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- SAMPLE DATA
-- =====================================================

-- Sample study groups
INSERT INTO study_groups (name, slug, description, visibility, subject, owner_id, member_count) VALUES
('Math Masters', 'math-masters', 'A group for math enthusiasts', 'public', 'Mathematics', (SELECT id FROM auth.users LIMIT 1), 1),
('Science Squad', 'science-squad', 'Explore science together', 'public', 'Science', (SELECT id FROM auth.users LIMIT 1), 1),
('Language Learners', 'language-learners', 'Practice languages with friends', 'public', 'Languages', (SELECT id FROM auth.users LIMIT 1), 1)
ON CONFLICT (slug) DO NOTHING;

-- =====================================================
-- GRANTS
-- =====================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON friendships TO authenticated;
GRANT SELECT, INSERT, DELETE ON user_blocks TO authenticated;
GRANT SELECT, INSERT, UPDATE ON study_groups TO authenticated;
GRANT SELECT, INSERT, DELETE ON study_group_members TO authenticated;
GRANT SELECT, INSERT, UPDATE ON group_invitations TO authenticated;
GRANT SELECT, INSERT ON social_activities TO authenticated;
GRANT SELECT, INSERT, DELETE ON activity_likes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON activity_comments TO authenticated;
GRANT SELECT ON leaderboards TO authenticated;
GRANT SELECT ON leaderboard_entries TO authenticated;
GRANT SELECT, INSERT, UPDATE ON user_social_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON social_challenges TO authenticated;

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE friendships IS 'User friendships and friend requests';
COMMENT ON TABLE user_blocks IS 'Blocked users list';
COMMENT ON TABLE study_groups IS 'Study groups for collaborative learning';
COMMENT ON TABLE study_group_members IS 'Members of study groups';
COMMENT ON TABLE social_activities IS 'Activity feed for social features';
COMMENT ON TABLE leaderboards IS 'Cached leaderboard data';
COMMENT ON TABLE leaderboard_entries IS 'Individual entries in leaderboards';
COMMENT ON TABLE user_social_profiles IS 'Extended social profile settings';
COMMENT ON TABLE social_challenges IS 'User-to-user challenges';
