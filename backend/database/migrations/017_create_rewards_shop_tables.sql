-- =====================================================
-- Rewards & Shop System Migration
-- Description: Virtual shop, rewards, points transactions, redemptions
-- Scalability: Indexed for high-volume transactions, partitioning-ready
-- =====================================================

-- Create enum for reward types
DO $$
BEGIN
  CREATE TYPE reward_type AS ENUM (
    'avatar',
    'badge',
    'theme',
    'power_up',
    'subscription',
    'discount',
    'certificate',
    'physical_item',
    'donation',
    'experience_boost'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for reward rarity
DO $$
BEGIN
  CREATE TYPE reward_rarity AS ENUM (
    'common',
    'uncommon',
    'rare',
    'epic',
    'legendary'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for transaction type
DO $$
BEGIN
  CREATE TYPE points_transaction_type AS ENUM (
    'earned_quiz',
    'earned_streak',
    'earned_achievement',
    'earned_referral',
    'earned_daily_login',
    'earned_course_completion',
    'earned_challenge',
    'earned_bonus',
    'spent_purchase',
    'spent_unlock',
    'spent_donation',
    'refund',
    'adjustment',
    'expired'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for purchase status
DO $$
BEGIN
  CREATE TYPE purchase_status AS ENUM (
    'pending',
    'completed',
    'refunded',
    'cancelled',
    'expired'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- =====================================================
-- REWARD CATEGORIES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS reward_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Category info
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  description TEXT,
  icon VARCHAR(100),
  color VARCHAR(20),

  -- Organization
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- REWARDS TABLE (Shop Items)
-- =====================================================
CREATE TABLE IF NOT EXISTS rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES reward_categories(id) ON DELETE SET NULL,

  -- Reward info
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  description TEXT,
  type reward_type NOT NULL,
  rarity reward_rarity DEFAULT 'common',

  -- Pricing
  points_cost INTEGER NOT NULL CHECK (points_cost >= 0),
  original_cost INTEGER, -- For showing discounts

  -- Display
  image_url TEXT,
  preview_url TEXT, -- Preview of avatar/theme
  icon VARCHAR(100),
  color VARCHAR(20),

  -- Availability
  is_active BOOLEAN DEFAULT true,
  is_featured BOOLEAN DEFAULT false,
  is_limited BOOLEAN DEFAULT false, -- Limited edition
  stock_quantity INTEGER, -- NULL = unlimited
  max_per_user INTEGER DEFAULT 1, -- Max purchases per user

  -- Time constraints
  available_from TIMESTAMP WITH TIME ZONE,
  available_until TIMESTAMP WITH TIME ZONE,

  -- Requirements
  min_level INTEGER DEFAULT 0,
  required_achievement_id UUID, -- Must have this achievement

  -- Metadata
  metadata JSONB DEFAULT '{}', -- Type-specific data (e.g., boost duration, avatar config)

  -- Statistics
  total_purchases INTEGER DEFAULT 0,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- POINTS TRANSACTIONS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS points_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Transaction details
  type points_transaction_type NOT NULL,
  amount INTEGER NOT NULL, -- Positive = earned, Negative = spent
  balance_after INTEGER NOT NULL, -- Running balance

  -- Reference
  reference_type VARCHAR(50), -- 'quiz', 'achievement', 'purchase', etc.
  reference_id UUID, -- ID of related entity

  -- Description
  description TEXT,

  -- Metadata
  metadata JSONB DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- USER PURCHASES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS user_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reward_id UUID NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,

  -- Purchase details
  points_spent INTEGER NOT NULL,
  status purchase_status DEFAULT 'completed',

  -- For subscription/time-limited rewards
  expires_at TIMESTAMP WITH TIME ZONE,

  -- Redemption
  redeemed_at TIMESTAMP WITH TIME ZONE,
  redemption_code VARCHAR(50),

  -- Refund
  refunded_at TIMESTAMP WITH TIME ZONE,
  refund_reason TEXT,

  -- Metadata
  metadata JSONB DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Prevent duplicate purchases for limited items
  CONSTRAINT unique_user_reward_purchase UNIQUE (user_id, reward_id)
);

-- =====================================================
-- USER INVENTORY TABLE (Active/Equipped Items)
-- =====================================================
CREATE TABLE IF NOT EXISTS user_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reward_id UUID NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,
  purchase_id UUID REFERENCES user_purchases(id) ON DELETE SET NULL,

  -- Status
  is_equipped BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,

  -- For consumables
  uses_remaining INTEGER,

  -- For time-limited items
  expires_at TIMESTAMP WITH TIME ZONE,

  -- Timestamps
  acquired_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  equipped_at TIMESTAMP WITH TIME ZONE,

  -- One item per type per user
  CONSTRAINT unique_user_inventory_item UNIQUE (user_id, reward_id)
);

-- =====================================================
-- REDEMPTION CODES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS redemption_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Code
  code VARCHAR(50) UNIQUE NOT NULL,

  -- What it gives
  reward_id UUID REFERENCES rewards(id) ON DELETE CASCADE,
  points_amount INTEGER, -- OR gives points directly

  -- Limits
  max_redemptions INTEGER, -- NULL = unlimited
  redemptions_count INTEGER DEFAULT 0,
  max_per_user INTEGER DEFAULT 1,

  -- Validity
  is_active BOOLEAN DEFAULT true,
  valid_from TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  valid_until TIMESTAMP WITH TIME ZONE,

  -- Targeting
  allowed_user_ids UUID[], -- NULL = all users
  min_level INTEGER DEFAULT 0,

  -- Metadata
  campaign_name VARCHAR(255),
  metadata JSONB DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- CODE REDEMPTIONS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS code_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_id UUID NOT NULL REFERENCES redemption_codes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- What was received
  reward_id UUID REFERENCES rewards(id) ON DELETE SET NULL,
  points_received INTEGER,

  -- Timestamps
  redeemed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- One redemption per user per code
  CONSTRAINT unique_code_user_redemption UNIQUE (code_id, user_id)
);

-- =====================================================
-- DAILY REWARDS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS daily_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Day configuration
  day_number INTEGER NOT NULL UNIQUE, -- Day 1, 2, 3... 7, etc.

  -- Reward
  points_reward INTEGER NOT NULL,
  bonus_reward_id UUID REFERENCES rewards(id) ON DELETE SET NULL, -- Bonus item on certain days

  -- Display
  icon VARCHAR(100),
  description TEXT,

  -- Multiplier for streaks
  streak_multiplier DECIMAL(3,2) DEFAULT 1.0,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- USER DAILY CLAIMS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS user_daily_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Claim details
  day_number INTEGER NOT NULL,
  points_claimed INTEGER NOT NULL,
  bonus_reward_id UUID REFERENCES rewards(id) ON DELETE SET NULL,

  -- Streak info at time of claim
  current_streak INTEGER DEFAULT 1,

  -- Date for unique constraint (automatically set)
  claim_date DATE NOT NULL DEFAULT CURRENT_DATE,

  -- Timestamps
  claimed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- One claim per user per day
  CONSTRAINT unique_user_daily_claim UNIQUE (user_id, claim_date)
);

-- =====================================================
-- SPECIAL OFFERS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS special_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Offer info
  name VARCHAR(255) NOT NULL,
  description TEXT,
  banner_url TEXT,

  -- Discount
  discount_percentage INTEGER CHECK (discount_percentage >= 0 AND discount_percentage <= 100),
  bonus_points INTEGER, -- Extra points with purchase

  -- Apply to
  reward_ids UUID[], -- Specific rewards
  category_ids UUID[], -- Or entire categories

  -- Validity
  is_active BOOLEAN DEFAULT true,
  starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
  ends_at TIMESTAMP WITH TIME ZONE NOT NULL,

  -- Limits
  max_redemptions INTEGER,
  redemptions_count INTEGER DEFAULT 0,

  -- Targeting
  min_level INTEGER DEFAULT 0,
  target_user_ids UUID[], -- NULL = all users

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- ADD MISSING COLUMNS (for existing tables from older migrations)
-- Must be before indexes that reference these columns
-- =====================================================
DO $$
BEGIN
  -- Add display_order column to rewards if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'rewards' AND column_name = 'display_order'
  ) THEN
    ALTER TABLE rewards ADD COLUMN display_order INTEGER DEFAULT 0;
  END IF;

  -- Add claim_date column to user_daily_claims if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_daily_claims' AND column_name = 'claim_date'
  ) THEN
    ALTER TABLE user_daily_claims ADD COLUMN claim_date DATE DEFAULT CURRENT_DATE;
  END IF;
END$$;

-- =====================================================
-- INDEXES
-- =====================================================

-- Reward queries
CREATE INDEX IF NOT EXISTS idx_rewards_category
  ON rewards(category_id, display_order)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_rewards_type
  ON rewards(type, is_active, points_cost);

CREATE INDEX IF NOT EXISTS idx_rewards_featured
  ON rewards(is_featured, display_order)
  WHERE is_active = true AND is_featured = true;

CREATE INDEX IF NOT EXISTS idx_rewards_availability
  ON rewards(available_from, available_until)
  WHERE is_active = true;

-- Points transactions (high volume - consider partitioning)
CREATE INDEX IF NOT EXISTS idx_points_transactions_user
  ON points_transactions(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_points_transactions_type
  ON points_transactions(type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_points_transactions_reference
  ON points_transactions(reference_type, reference_id)
  WHERE reference_id IS NOT NULL;

-- User purchases
CREATE INDEX IF NOT EXISTS idx_user_purchases_user
  ON user_purchases(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_purchases_reward
  ON user_purchases(reward_id, status);

CREATE INDEX IF NOT EXISTS idx_user_purchases_status
  ON user_purchases(status, created_at DESC);

-- User inventory
CREATE INDEX IF NOT EXISTS idx_user_inventory_user
  ON user_inventory(user_id, is_active);

CREATE INDEX IF NOT EXISTS idx_user_inventory_equipped
  ON user_inventory(user_id, is_equipped)
  WHERE is_equipped = true;

-- Redemption codes
CREATE INDEX IF NOT EXISTS idx_redemption_codes_code
  ON redemption_codes(code)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_redemption_codes_validity
  ON redemption_codes(valid_from, valid_until)
  WHERE is_active = true;

-- Daily claims
CREATE INDEX IF NOT EXISTS idx_user_daily_claims_user
  ON user_daily_claims(user_id, claimed_at DESC);

-- Special offers
CREATE INDEX IF NOT EXISTS idx_special_offers_active
  ON special_offers(starts_at, ends_at)
  WHERE is_active = true;

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

ALTER TABLE reward_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE points_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE redemption_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE code_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_daily_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE special_offers ENABLE ROW LEVEL SECURITY;

-- Reward categories: Read-only for all
CREATE POLICY reward_categories_select ON reward_categories
  FOR SELECT USING (is_active = true);

-- Rewards: Read-only for active rewards
CREATE POLICY rewards_select ON rewards
  FOR SELECT USING (is_active = true);

-- Points transactions: Users see their own
CREATE POLICY points_transactions_select_own ON points_transactions
  FOR SELECT USING (auth.uid() = user_id);

-- User purchases: Users see their own
CREATE POLICY user_purchases_select_own ON user_purchases
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY user_purchases_insert_own ON user_purchases
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- User inventory: Users see their own
CREATE POLICY user_inventory_select_own ON user_inventory
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY user_inventory_update_own ON user_inventory
  FOR UPDATE USING (auth.uid() = user_id);

-- Redemption codes: Read active codes
CREATE POLICY redemption_codes_select ON redemption_codes
  FOR SELECT USING (
    is_active = true
    AND (valid_from IS NULL OR valid_from <= NOW())
    AND (valid_until IS NULL OR valid_until > NOW())
  );

-- Code redemptions: Users see their own
CREATE POLICY code_redemptions_select_own ON code_redemptions
  FOR SELECT USING (auth.uid() = user_id);

-- Daily rewards: Read-only for all
CREATE POLICY daily_rewards_select ON daily_rewards
  FOR SELECT USING (true);

-- User daily claims: Users see their own
CREATE POLICY user_daily_claims_select_own ON user_daily_claims
  FOR SELECT USING (auth.uid() = user_id);

-- Special offers: Read active offers
CREATE POLICY special_offers_select ON special_offers
  FOR SELECT USING (
    is_active = true
    AND starts_at <= NOW()
    AND ends_at > NOW()
  );

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Auto-update updated_at
CREATE TRIGGER reward_categories_updated_at_trigger
  BEFORE UPDATE ON reward_categories
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

CREATE TRIGGER rewards_updated_at_trigger
  BEFORE UPDATE ON rewards
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

CREATE TRIGGER user_purchases_updated_at_trigger
  BEFORE UPDATE ON user_purchases
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

CREATE TRIGGER redemption_codes_updated_at_trigger
  BEFORE UPDATE ON redemption_codes
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

CREATE TRIGGER special_offers_updated_at_trigger
  BEFORE UPDATE ON special_offers
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

-- Update reward purchase count
CREATE OR REPLACE FUNCTION update_reward_purchase_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE rewards SET total_purchases = total_purchases + 1 WHERE id = NEW.reward_id;
  ELSIF TG_OP = 'DELETE' AND OLD.status = 'completed' THEN
    UPDATE rewards SET total_purchases = total_purchases - 1 WHERE id = OLD.reward_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER user_purchases_count_trigger
  AFTER INSERT OR DELETE ON user_purchases
  FOR EACH ROW
  EXECUTE FUNCTION update_reward_purchase_count();

-- Update redemption code count
CREATE OR REPLACE FUNCTION update_redemption_code_count()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE redemption_codes SET redemptions_count = redemptions_count + 1 WHERE id = NEW.code_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER code_redemptions_count_trigger
  AFTER INSERT ON code_redemptions
  FOR EACH ROW
  EXECUTE FUNCTION update_redemption_code_count();

-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Get user's current points balance
CREATE OR REPLACE FUNCTION get_user_points_balance(p_user_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_balance INTEGER;
BEGIN
  SELECT COALESCE(balance_after, 0) INTO v_balance
  FROM points_transactions
  WHERE user_id = p_user_id
  ORDER BY created_at DESC
  LIMIT 1;

  RETURN COALESCE(v_balance, 0);
END;
$$ LANGUAGE plpgsql STABLE;

-- Add points transaction
CREATE OR REPLACE FUNCTION add_points_transaction(
  p_user_id UUID,
  p_type points_transaction_type,
  p_amount INTEGER,
  p_reference_type VARCHAR DEFAULT NULL,
  p_reference_id UUID DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'
)
RETURNS points_transactions AS $$
DECLARE
  v_current_balance INTEGER;
  v_new_balance INTEGER;
  v_transaction points_transactions;
BEGIN
  -- Get current balance
  v_current_balance := get_user_points_balance(p_user_id);
  v_new_balance := v_current_balance + p_amount;

  -- Prevent negative balance for spending
  IF v_new_balance < 0 THEN
    RAISE EXCEPTION 'Insufficient points balance';
  END IF;

  -- Insert transaction
  INSERT INTO points_transactions (
    user_id, type, amount, balance_after,
    reference_type, reference_id, description, metadata
  ) VALUES (
    p_user_id, p_type, p_amount, v_new_balance,
    p_reference_type, p_reference_id, p_description, p_metadata
  ) RETURNING * INTO v_transaction;

  RETURN v_transaction;
END;
$$ LANGUAGE plpgsql;

-- Purchase reward
CREATE OR REPLACE FUNCTION purchase_reward(
  p_user_id UUID,
  p_reward_id UUID
)
RETURNS user_purchases AS $$
DECLARE
  v_reward rewards;
  v_current_balance INTEGER;
  v_purchase user_purchases;
  v_existing_purchases INTEGER;
BEGIN
  -- Get reward details
  SELECT * INTO v_reward FROM rewards WHERE id = p_reward_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reward not found or not available';
  END IF;

  -- Check availability
  IF v_reward.available_from IS NOT NULL AND v_reward.available_from > NOW() THEN
    RAISE EXCEPTION 'Reward not yet available';
  END IF;

  IF v_reward.available_until IS NOT NULL AND v_reward.available_until < NOW() THEN
    RAISE EXCEPTION 'Reward no longer available';
  END IF;

  -- Check stock
  IF v_reward.stock_quantity IS NOT NULL AND v_reward.stock_quantity <= 0 THEN
    RAISE EXCEPTION 'Reward out of stock';
  END IF;

  -- Check max per user
  SELECT COUNT(*) INTO v_existing_purchases
  FROM user_purchases
  WHERE user_id = p_user_id AND reward_id = p_reward_id AND status = 'completed';

  IF v_existing_purchases >= v_reward.max_per_user THEN
    RAISE EXCEPTION 'Maximum purchases reached for this reward';
  END IF;

  -- Check balance
  v_current_balance := get_user_points_balance(p_user_id);
  IF v_current_balance < v_reward.points_cost THEN
    RAISE EXCEPTION 'Insufficient points balance';
  END IF;

  -- Deduct points
  PERFORM add_points_transaction(
    p_user_id,
    'spent_purchase',
    -v_reward.points_cost,
    'reward',
    p_reward_id,
    'Purchased: ' || v_reward.name
  );

  -- Create purchase record
  INSERT INTO user_purchases (user_id, reward_id, points_spent, status)
  VALUES (p_user_id, p_reward_id, v_reward.points_cost, 'completed')
  RETURNING * INTO v_purchase;

  -- Add to inventory
  INSERT INTO user_inventory (user_id, reward_id, purchase_id)
  VALUES (p_user_id, p_reward_id, v_purchase.id)
  ON CONFLICT (user_id, reward_id) DO UPDATE SET is_active = true;

  -- Decrease stock if limited
  IF v_reward.stock_quantity IS NOT NULL THEN
    UPDATE rewards SET stock_quantity = stock_quantity - 1 WHERE id = p_reward_id;
  END IF;

  RETURN v_purchase;
END;
$$ LANGUAGE plpgsql;

-- Claim daily reward
CREATE OR REPLACE FUNCTION claim_daily_reward(p_user_id UUID)
RETURNS user_daily_claims AS $$
DECLARE
  v_last_claim user_daily_claims;
  v_current_streak INTEGER;
  v_next_day INTEGER;
  v_daily_reward daily_rewards;
  v_points_to_award INTEGER;
  v_claim user_daily_claims;
BEGIN
  -- Check if already claimed today
  SELECT * INTO v_last_claim
  FROM user_daily_claims
  WHERE user_id = p_user_id
  ORDER BY claimed_at DESC
  LIMIT 1;

  IF FOUND AND DATE(v_last_claim.claimed_at) = CURRENT_DATE THEN
    RAISE EXCEPTION 'Daily reward already claimed today';
  END IF;

  -- Calculate streak
  IF FOUND AND DATE(v_last_claim.claimed_at) = CURRENT_DATE - 1 THEN
    v_current_streak := v_last_claim.current_streak + 1;
  ELSE
    v_current_streak := 1;
  END IF;

  -- Get next day number (cycle through available days)
  SELECT MAX(day_number) INTO v_next_day FROM daily_rewards;
  v_next_day := ((v_current_streak - 1) % v_next_day) + 1;

  -- Get daily reward config
  SELECT * INTO v_daily_reward FROM daily_rewards WHERE day_number = v_next_day;

  IF NOT FOUND THEN
    -- Default if no config
    v_points_to_award := 10 * v_current_streak;
  ELSE
    v_points_to_award := FLOOR(v_daily_reward.points_reward * v_daily_reward.streak_multiplier);
  END IF;

  -- Award points
  PERFORM add_points_transaction(
    p_user_id,
    'earned_daily_login',
    v_points_to_award,
    'daily_claim',
    NULL,
    'Daily login reward - Day ' || v_next_day || ' (Streak: ' || v_current_streak || ')'
  );

  -- Record claim
  INSERT INTO user_daily_claims (
    user_id, day_number, points_claimed, bonus_reward_id, current_streak
  ) VALUES (
    p_user_id, v_next_day, v_points_to_award,
    v_daily_reward.bonus_reward_id, v_current_streak
  ) RETURNING * INTO v_claim;

  -- Grant bonus reward if applicable
  IF v_daily_reward.bonus_reward_id IS NOT NULL THEN
    INSERT INTO user_inventory (user_id, reward_id)
    VALUES (p_user_id, v_daily_reward.bonus_reward_id)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_claim;
END;
$$ LANGUAGE plpgsql;

-- Redeem code
CREATE OR REPLACE FUNCTION redeem_code(
  p_user_id UUID,
  p_code VARCHAR
)
RETURNS code_redemptions AS $$
DECLARE
  v_code redemption_codes;
  v_redemption code_redemptions;
BEGIN
  -- Get and validate code
  SELECT * INTO v_code
  FROM redemption_codes
  WHERE code = UPPER(TRIM(p_code))
    AND is_active = true
    AND (valid_from IS NULL OR valid_from <= NOW())
    AND (valid_until IS NULL OR valid_until > NOW())
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired code';
  END IF;

  -- Check max redemptions
  IF v_code.max_redemptions IS NOT NULL AND v_code.redemptions_count >= v_code.max_redemptions THEN
    RAISE EXCEPTION 'Code has reached maximum redemptions';
  END IF;

  -- Check if user already redeemed
  IF EXISTS (SELECT 1 FROM code_redemptions WHERE code_id = v_code.id AND user_id = p_user_id) THEN
    RAISE EXCEPTION 'You have already redeemed this code';
  END IF;

  -- Check user targeting
  IF v_code.allowed_user_ids IS NOT NULL AND NOT p_user_id = ANY(v_code.allowed_user_ids) THEN
    RAISE EXCEPTION 'This code is not available for your account';
  END IF;

  -- Award points if applicable
  IF v_code.points_amount IS NOT NULL AND v_code.points_amount > 0 THEN
    PERFORM add_points_transaction(
      p_user_id,
      'earned_bonus',
      v_code.points_amount,
      'redemption_code',
      v_code.id,
      'Redeemed code: ' || v_code.code
    );
  END IF;

  -- Create redemption record
  INSERT INTO code_redemptions (code_id, user_id, reward_id, points_received)
  VALUES (v_code.id, p_user_id, v_code.reward_id, v_code.points_amount)
  RETURNING * INTO v_redemption;

  -- Grant reward if applicable
  IF v_code.reward_id IS NOT NULL THEN
    INSERT INTO user_inventory (user_id, reward_id)
    VALUES (p_user_id, v_code.reward_id)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_redemption;
END;
$$ LANGUAGE plpgsql;

-- Get shop statistics
CREATE OR REPLACE FUNCTION get_shop_stats(p_user_id UUID)
RETURNS TABLE (
  total_points INTEGER,
  total_spent INTEGER,
  total_earned INTEGER,
  items_owned INTEGER,
  current_streak INTEGER,
  last_daily_claim DATE
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    get_user_points_balance(p_user_id) AS total_points,
    COALESCE(ABS(SUM(amount) FILTER (WHERE amount < 0)), 0)::INTEGER AS total_spent,
    COALESCE(SUM(amount) FILTER (WHERE amount > 0), 0)::INTEGER AS total_earned,
    (SELECT COUNT(*)::INTEGER FROM user_inventory WHERE user_id = p_user_id AND is_active = true) AS items_owned,
    COALESCE((SELECT current_streak FROM user_daily_claims WHERE user_id = p_user_id ORDER BY claimed_at DESC LIMIT 1), 0) AS current_streak,
    (SELECT DATE(claimed_at) FROM user_daily_claims WHERE user_id = p_user_id ORDER BY claimed_at DESC LIMIT 1) AS last_daily_claim
  FROM points_transactions
  WHERE user_id = p_user_id;
END;
$$ LANGUAGE plpgsql STABLE;

-- =====================================================
-- SAMPLE DATA
-- =====================================================

-- Reward categories
INSERT INTO reward_categories (name, slug, description, icon, display_order) VALUES
('Avatars', 'avatars', 'Customize your profile with unique avatars', 'user-circle', 1),
('Themes', 'themes', 'Personalize your learning experience with themes', 'palette', 2),
('Badges', 'badges', 'Show off your achievements with exclusive badges', 'award', 3),
('Power-Ups', 'power-ups', 'Boost your learning with special abilities', 'zap', 4),
('Donations', 'donations', 'Support education initiatives', 'heart', 5)
ON CONFLICT (slug) DO NOTHING;

-- Sample rewards
INSERT INTO rewards (name, slug, description, type, rarity, points_cost, category_id, icon, is_featured) VALUES
('Scholar Avatar', 'scholar-avatar', 'A distinguished scholar avatar', 'avatar', 'common', 100, (SELECT id FROM reward_categories WHERE slug = 'avatars'), 'graduation-cap', false),
('Robot Avatar', 'robot-avatar', 'A friendly robot companion avatar', 'avatar', 'uncommon', 250, (SELECT id FROM reward_categories WHERE slug = 'avatars'), 'bot', false),
('Dark Theme', 'dark-theme', 'Easy on the eyes dark mode theme', 'theme', 'common', 150, (SELECT id FROM reward_categories WHERE slug = 'themes'), 'moon', true),
('Ocean Theme', 'ocean-theme', 'Calming ocean-inspired theme', 'theme', 'rare', 500, (SELECT id FROM reward_categories WHERE slug = 'themes'), 'waves', false),
('2x XP Boost', '2x-xp-boost', 'Double your XP for 24 hours', 'power_up', 'uncommon', 200, (SELECT id FROM reward_categories WHERE slug = 'power-ups'), 'trending-up', true),
('Study Streak Shield', 'streak-shield', 'Protect your streak for one day', 'power_up', 'rare', 300, (SELECT id FROM reward_categories WHERE slug = 'power-ups'), 'shield', false),
('Plant a Tree', 'plant-tree', 'Donate to plant a real tree', 'donation', 'common', 500, (SELECT id FROM reward_categories WHERE slug = 'donations'), 'tree-pine', false)
ON CONFLICT (slug) DO NOTHING;

-- Daily rewards
INSERT INTO daily_rewards (day_number, points_reward, icon, description, streak_multiplier) VALUES
(1, 10, 'gift', 'Day 1 - Welcome back!', 1.0),
(2, 15, 'gift', 'Day 2 - Keep it up!', 1.0),
(3, 20, 'gift', 'Day 3 - You''re on a roll!', 1.0),
(4, 25, 'gift', 'Day 4 - Halfway there!', 1.0),
(5, 30, 'gift', 'Day 5 - Almost there!', 1.0),
(6, 40, 'gift', 'Day 6 - One more day!', 1.0),
(7, 100, 'crown', 'Day 7 - Weekly bonus!', 1.5)
ON CONFLICT (day_number) DO NOTHING;

-- =====================================================
-- GRANTS
-- =====================================================

GRANT SELECT ON reward_categories TO authenticated;
GRANT SELECT ON rewards TO authenticated;
GRANT SELECT, INSERT ON points_transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON user_purchases TO authenticated;
GRANT SELECT, INSERT, UPDATE ON user_inventory TO authenticated;
GRANT SELECT ON redemption_codes TO authenticated;
GRANT SELECT, INSERT ON code_redemptions TO authenticated;
GRANT SELECT ON daily_rewards TO authenticated;
GRANT SELECT, INSERT ON user_daily_claims TO authenticated;
GRANT SELECT ON special_offers TO authenticated;

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE reward_categories IS 'Categories for organizing shop rewards';
COMMENT ON TABLE rewards IS 'Shop items available for purchase with points';
COMMENT ON TABLE points_transactions IS 'Ledger of all point earnings and spending';
COMMENT ON TABLE user_purchases IS 'Record of user reward purchases';
COMMENT ON TABLE user_inventory IS 'Items owned/equipped by users';
COMMENT ON TABLE redemption_codes IS 'Promotional codes for rewards or points';
COMMENT ON TABLE daily_rewards IS 'Daily login reward configuration';
COMMENT ON TABLE user_daily_claims IS 'Record of daily reward claims';
COMMENT ON TABLE special_offers IS 'Time-limited special offers and discounts';
