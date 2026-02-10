-- =====================================================
-- Feedback & Support System Migration
-- Description: User feedback, bug reports, feature requests, and support tickets
-- Scalability: Indexed for admin queries, partitioning-ready
-- =====================================================

-- Create enum for feedback types
DO $$
BEGIN
  CREATE TYPE feedback_type AS ENUM (
    'bug_report',
    'feature_request',
    'general_feedback',
    'complaint',
    'praise',
    'question',
    'suggestion'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for feedback status
DO $$
BEGIN
  CREATE TYPE feedback_status AS ENUM (
    'pending',
    'under_review',
    'in_progress',
    'resolved',
    'closed',
    'wont_fix',
    'duplicate'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for feedback priority
DO $$
BEGIN
  CREATE TYPE feedback_priority AS ENUM (
    'low',
    'medium',
    'high',
    'critical'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- Create enum for feedback category
DO $$
BEGIN
  CREATE TYPE feedback_category AS ENUM (
    'ui_ux',
    'performance',
    'content',
    'quiz',
    'ai_tutor',
    'gamification',
    'account',
    'billing',
    'mobile_app',
    'other'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END$$;

-- =====================================================
-- FEEDBACK TABLE (Main table)
-- =====================================================
CREATE TABLE IF NOT EXISTS feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  -- Feedback content
  type feedback_type NOT NULL,
  category feedback_category DEFAULT 'other',
  subject VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,

  -- Status tracking
  status feedback_status DEFAULT 'pending',
  priority feedback_priority DEFAULT 'medium',

  -- Assignment
  assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMP WITH TIME ZONE,

  -- Resolution
  resolution_notes TEXT,
  resolved_at TIMESTAMP WITH TIME ZONE,
  resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  -- User context (for debugging)
  user_agent TEXT,
  app_version VARCHAR(20),
  os_version VARCHAR(50),
  device_info JSONB DEFAULT '{}',
  page_url VARCHAR(500),

  -- Attachments
  attachments JSONB DEFAULT '[]', -- Array of {url, filename, type, size}

  -- Rating (for resolved feedback)
  satisfaction_rating INTEGER CHECK (satisfaction_rating >= 1 AND satisfaction_rating <= 5),
  satisfaction_comment TEXT,

  -- Anonymous submission
  is_anonymous BOOLEAN DEFAULT false,
  contact_email VARCHAR(255), -- For anonymous users who want a response

  -- Internal notes (admin only)
  internal_notes TEXT,
  tags VARCHAR(50)[] DEFAULT '{}',

  -- Metadata
  metadata JSONB DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- FEEDBACK RESPONSES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS feedback_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feedback_id UUID NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Response content
  message TEXT NOT NULL,
  is_internal BOOLEAN DEFAULT false, -- Internal notes vs public response

  -- Attachments
  attachments JSONB DEFAULT '[]',

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- FAQ TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS faq (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Content
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  category feedback_category DEFAULT 'other',

  -- Organization
  display_order INTEGER DEFAULT 0,
  is_featured BOOLEAN DEFAULT false,

  -- Status
  is_active BOOLEAN DEFAULT true,

  -- Analytics
  view_count INTEGER DEFAULT 0,
  helpful_count INTEGER DEFAULT 0,
  not_helpful_count INTEGER DEFAULT 0,

  -- SEO
  slug VARCHAR(255) UNIQUE,
  keywords VARCHAR(255)[],

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- HELP ARTICLES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS help_articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Content
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  summary TEXT,
  content TEXT NOT NULL,
  category feedback_category DEFAULT 'other',

  -- Organization
  parent_id UUID REFERENCES help_articles(id) ON DELETE SET NULL,
  display_order INTEGER DEFAULT 0,

  -- Status
  is_published BOOLEAN DEFAULT false,
  published_at TIMESTAMP WITH TIME ZONE,

  -- Analytics
  view_count INTEGER DEFAULT 0,
  helpful_count INTEGER DEFAULT 0,
  not_helpful_count INTEGER DEFAULT 0,

  -- SEO
  keywords VARCHAR(255)[],
  meta_description VARCHAR(300),

  -- Author
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- APP RATINGS TABLE (App store style ratings)
-- =====================================================
CREATE TABLE IF NOT EXISTS app_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Rating
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  review TEXT,

  -- Context
  platform VARCHAR(20), -- 'ios', 'android', 'web'
  app_version VARCHAR(20),

  -- Status
  is_approved BOOLEAN DEFAULT true,
  is_featured BOOLEAN DEFAULT false,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- One rating per user per platform
  CONSTRAINT unique_user_platform_rating UNIQUE (user_id, platform)
);

-- =====================================================
-- INDEXES
-- =====================================================

-- Feedback queries
CREATE INDEX IF NOT EXISTS idx_feedback_user
  ON feedback(user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_feedback_status
  ON feedback(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feedback_type_category
  ON feedback(type, category, status);

CREATE INDEX IF NOT EXISTS idx_feedback_assigned
  ON feedback(assigned_to, status)
  WHERE assigned_to IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_feedback_priority
  ON feedback(priority, status, created_at DESC)
  WHERE status NOT IN ('resolved', 'closed');

-- Feedback responses
CREATE INDEX IF NOT EXISTS idx_feedback_responses_feedback
  ON feedback_responses(feedback_id, created_at);

-- FAQ
CREATE INDEX IF NOT EXISTS idx_faq_category
  ON faq(category, display_order)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_faq_featured
  ON faq(is_featured, display_order)
  WHERE is_active = true AND is_featured = true;

-- Help articles
CREATE INDEX IF NOT EXISTS idx_help_articles_category
  ON help_articles(category, display_order)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS idx_help_articles_parent
  ON help_articles(parent_id, display_order);

-- App ratings
CREATE INDEX IF NOT EXISTS idx_app_ratings_approved
  ON app_ratings(rating, created_at DESC)
  WHERE is_approved = true;

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE faq ENABLE ROW LEVEL SECURITY;
ALTER TABLE help_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_ratings ENABLE ROW LEVEL SECURITY;

-- Feedback: Users can see their own, admins can see all
CREATE POLICY feedback_select_own ON feedback
  FOR SELECT USING (
    auth.uid() = user_id
    OR is_anonymous = false
    OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY feedback_insert_all ON feedback
  FOR INSERT WITH CHECK (true);

CREATE POLICY feedback_update_own ON feedback
  FOR UPDATE USING (auth.uid() = user_id);

-- Feedback responses: Users can see responses to their feedback
CREATE POLICY feedback_responses_select ON feedback_responses
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM feedback f
      WHERE f.id = feedback_id
      AND (f.user_id = auth.uid() OR is_internal = false)
    )
    OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

-- FAQ: Read-only for all authenticated users
CREATE POLICY faq_select_all ON faq
  FOR SELECT USING (is_active = true);

-- Help articles: Read-only for published articles
CREATE POLICY help_articles_select_published ON help_articles
  FOR SELECT USING (is_published = true);

-- App ratings: Users can manage their own, view approved
CREATE POLICY app_ratings_select ON app_ratings
  FOR SELECT USING (is_approved = true OR auth.uid() = user_id);

CREATE POLICY app_ratings_insert_own ON app_ratings
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY app_ratings_update_own ON app_ratings
  FOR UPDATE USING (auth.uid() = user_id);

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Auto-update updated_at
CREATE TRIGGER feedback_updated_at_trigger
  BEFORE UPDATE ON feedback
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

CREATE TRIGGER feedback_responses_updated_at_trigger
  BEFORE UPDATE ON feedback_responses
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

CREATE TRIGGER faq_updated_at_trigger
  BEFORE UPDATE ON faq
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

CREATE TRIGGER help_articles_updated_at_trigger
  BEFORE UPDATE ON help_articles
  FOR EACH ROW
  EXECUTE FUNCTION update_notifications_updated_at();

-- Auto-set resolved_at when status changes to resolved
CREATE OR REPLACE FUNCTION set_feedback_resolved_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'resolved' AND OLD.status != 'resolved' THEN
    NEW.resolved_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER feedback_resolved_trigger
  BEFORE UPDATE ON feedback
  FOR EACH ROW
  EXECUTE FUNCTION set_feedback_resolved_at();

-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Function to get feedback statistics
CREATE OR REPLACE FUNCTION get_feedback_stats(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL
)
RETURNS TABLE (
  total_feedback BIGINT,
  pending_count BIGINT,
  resolved_count BIGINT,
  avg_resolution_hours NUMERIC,
  by_type JSONB,
  by_category JSONB,
  satisfaction_avg NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  WITH filtered AS (
    SELECT * FROM feedback
    WHERE (p_start_date IS NULL OR DATE(created_at) >= p_start_date)
      AND (p_end_date IS NULL OR DATE(created_at) <= p_end_date)
  )
  SELECT
    COUNT(*)::BIGINT AS total_feedback,
    COUNT(*) FILTER (WHERE status = 'pending')::BIGINT AS pending_count,
    COUNT(*) FILTER (WHERE status = 'resolved')::BIGINT AS resolved_count,
    AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600)
      FILTER (WHERE resolved_at IS NOT NULL)::NUMERIC AS avg_resolution_hours,
    jsonb_object_agg(
      COALESCE(type::text, 'unknown'),
      type_count
    ) AS by_type,
    jsonb_object_agg(
      COALESCE(category::text, 'unknown'),
      cat_count
    ) AS by_category,
    AVG(satisfaction_rating)::NUMERIC AS satisfaction_avg
  FROM filtered,
  LATERAL (
    SELECT type, COUNT(*) AS type_count FROM filtered GROUP BY type
  ) t,
  LATERAL (
    SELECT category, COUNT(*) AS cat_count FROM filtered GROUP BY category
  ) c;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to search FAQ
CREATE OR REPLACE FUNCTION search_faq(
  p_query TEXT,
  p_category feedback_category DEFAULT NULL,
  p_limit INTEGER DEFAULT 10
)
RETURNS TABLE (
  id UUID,
  question TEXT,
  answer TEXT,
  category feedback_category,
  relevance REAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    f.id,
    f.question,
    f.answer,
    f.category,
    ts_rank(
      to_tsvector('english', f.question || ' ' || f.answer),
      plainto_tsquery('english', p_query)
    ) AS relevance
  FROM faq f
  WHERE f.is_active = true
    AND (p_category IS NULL OR f.category = p_category)
    AND (
      to_tsvector('english', f.question || ' ' || f.answer) @@ plainto_tsquery('english', p_query)
      OR f.question ILIKE '%' || p_query || '%'
      OR f.answer ILIKE '%' || p_query || '%'
    )
  ORDER BY relevance DESC, f.display_order
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql STABLE;

-- =====================================================
-- SAMPLE DATA
-- =====================================================

-- Sample FAQ entries
INSERT INTO faq (question, answer, category, display_order, is_featured, slug) VALUES
('How do I reset my password?', 'Go to Settings > Account > Change Password. Enter your current password and then your new password twice to confirm.', 'account', 1, true, 'reset-password'),
('How does the AI Tutor work?', 'Our AI Tutor uses advanced language models to help explain concepts, answer questions, and provide personalized learning assistance. Simply type your question in the AI chat and get instant help!', 'ai_tutor', 2, true, 'ai-tutor-how-it-works'),
('How do I earn points and badges?', 'You earn points by completing quizzes, maintaining study streaks, finishing courses, and achieving learning milestones. Badges are awarded for special achievements like your first quiz, 7-day streak, and more!', 'gamification', 3, true, 'earn-points-badges'),
('Can my parents see my progress?', 'Yes! With parent linking, your parents can view your learning progress, quiz scores, and achievements. You control this by approving or rejecting parent link requests in your settings.', 'account', 4, false, 'parent-progress-viewing'),
('How do I create a study plan?', 'Go to Study Plans > Create New Plan. Set your goals, select courses, and let our system help you create an optimized study schedule.', 'content', 5, false, 'create-study-plan'),
('Why are my quiz scores not showing?', 'Quiz scores appear after you complete and submit the quiz. If scores are still missing, try refreshing the page or check your internet connection.', 'quiz', 6, false, 'quiz-scores-not-showing'),
('How do I upload study materials?', 'Go to Materials > Upload. You can upload PDFs, images, and documents. Our AI will help summarize and extract key information from your materials.', 'content', 7, false, 'upload-materials')
ON CONFLICT (slug) DO NOTHING;

-- =====================================================
-- GRANTS
-- =====================================================

GRANT SELECT, INSERT, UPDATE ON feedback TO authenticated;
GRANT SELECT, INSERT ON feedback_responses TO authenticated;
GRANT SELECT ON faq TO authenticated;
GRANT SELECT ON help_articles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON app_ratings TO authenticated;

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE feedback IS 'User feedback, bug reports, and feature requests';
COMMENT ON TABLE feedback_responses IS 'Admin/support responses to feedback';
COMMENT ON TABLE faq IS 'Frequently asked questions';
COMMENT ON TABLE help_articles IS 'Help documentation and guides';
COMMENT ON TABLE app_ratings IS 'User ratings and reviews of the app';
