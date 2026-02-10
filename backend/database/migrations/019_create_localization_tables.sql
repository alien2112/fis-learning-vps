-- Migration: Create Localization Translation Tables
-- Description: Creates translation tables for rewards, categories, FAQ, help articles, calendar events, and daily rewards
-- Supports: English (en) and Arabic (ar) locales with automatic fallback to English

-- ============================================================================
-- 1. REWARD CATEGORY TRANSLATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS reward_category_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES reward_categories(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',

  -- Localized fields
  name VARCHAR(100) NOT NULL,
  description TEXT,

  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Unique constraint: one translation per language per category
  CONSTRAINT unique_category_language UNIQUE (category_id, language)
);

-- Index for fast lookups (category_id, language)
CREATE INDEX idx_reward_category_translations_lookup
  ON reward_category_translations(category_id, language);

-- Index for language-based queries
CREATE INDEX idx_reward_category_translations_language
  ON reward_category_translations(language);

-- ============================================================================
-- 2. REWARD TRANSLATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS reward_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reward_id UUID NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',

  -- Localized fields
  name VARCHAR(255) NOT NULL,
  description TEXT,

  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Unique constraint: one translation per language per reward
  CONSTRAINT unique_reward_language UNIQUE (reward_id, language)
);

-- Index for fast lookups
CREATE INDEX idx_reward_translations_lookup
  ON reward_translations(reward_id, language);

-- Index for language-based queries
CREATE INDEX idx_reward_translations_language
  ON reward_translations(language);

-- ============================================================================
-- 3. DAILY REWARD TRANSLATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS daily_reward_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  daily_reward_id UUID NOT NULL REFERENCES daily_rewards(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',

  -- Localized fields
  description TEXT NOT NULL,

  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Unique constraint
  CONSTRAINT unique_daily_reward_language UNIQUE (daily_reward_id, language)
);

-- Index for fast lookups
CREATE INDEX idx_daily_reward_translations_lookup
  ON daily_reward_translations(daily_reward_id, language);

-- ============================================================================
-- 4. FAQ TRANSLATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS faq_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faq_id UUID NOT NULL REFERENCES faq(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',

  -- Localized fields
  question TEXT NOT NULL,
  answer TEXT NOT NULL,

  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Unique constraint
  CONSTRAINT unique_faq_language UNIQUE (faq_id, language)
);

-- Index for fast lookups
CREATE INDEX idx_faq_translations_lookup
  ON faq_translations(faq_id, language);

-- Index for language-based queries
CREATE INDEX idx_faq_translations_language
  ON faq_translations(language);

-- Index for full-text search on questions
CREATE INDEX idx_faq_translations_question_search
  ON faq_translations USING gin(to_tsvector('english', question));

-- ============================================================================
-- 5. HELP ARTICLE TRANSLATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS help_article_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES help_articles(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',

  -- Localized fields
  title VARCHAR(255) NOT NULL,
  summary TEXT,
  content TEXT NOT NULL,

  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Unique constraint
  CONSTRAINT unique_help_article_language UNIQUE (article_id, language)
);

-- Index for fast lookups
CREATE INDEX idx_help_article_translations_lookup
  ON help_article_translations(article_id, language);

-- Index for language-based queries
CREATE INDEX idx_help_article_translations_language
  ON help_article_translations(language);

-- Index for full-text search on title and content
CREATE INDEX idx_help_article_translations_content_search
  ON help_article_translations USING gin(to_tsvector('english', title || ' ' || content));

-- ============================================================================
-- 6. CALENDAR EVENT TRANSLATIONS (System Events Only)
-- ============================================================================
CREATE TABLE IF NOT EXISTS calendar_event_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
  language VARCHAR(10) NOT NULL DEFAULT 'en',

  -- Localized fields
  title VARCHAR(255) NOT NULL,
  description TEXT,

  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Unique constraint
  CONSTRAINT unique_calendar_event_language UNIQUE (event_id, language)
);

-- Index for fast lookups
CREATE INDEX idx_calendar_event_translations_lookup
  ON calendar_event_translations(event_id, language);

-- Index for language-based queries
CREATE INDEX idx_calendar_event_translations_language
  ON calendar_event_translations(language);

-- ============================================================================
-- TRIGGERS FOR UPDATED_AT
-- ============================================================================

-- Trigger function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_translation_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to all translation tables
CREATE TRIGGER update_reward_category_translations_updated_at
  BEFORE UPDATE ON reward_category_translations
  FOR EACH ROW
  EXECUTE FUNCTION update_translation_updated_at();

CREATE TRIGGER update_reward_translations_updated_at
  BEFORE UPDATE ON reward_translations
  FOR EACH ROW
  EXECUTE FUNCTION update_translation_updated_at();

CREATE TRIGGER update_daily_reward_translations_updated_at
  BEFORE UPDATE ON daily_reward_translations
  FOR EACH ROW
  EXECUTE FUNCTION update_translation_updated_at();

CREATE TRIGGER update_faq_translations_updated_at
  BEFORE UPDATE ON faq_translations
  FOR EACH ROW
  EXECUTE FUNCTION update_translation_updated_at();

CREATE TRIGGER update_help_article_translations_updated_at
  BEFORE UPDATE ON help_article_translations
  FOR EACH ROW
  EXECUTE FUNCTION update_translation_updated_at();

CREATE TRIGGER update_calendar_event_translations_updated_at
  BEFORE UPDATE ON calendar_event_translations
  FOR EACH ROW
  EXECUTE FUNCTION update_translation_updated_at();

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON TABLE reward_category_translations IS 'Stores localized reward category names and descriptions';
COMMENT ON TABLE reward_translations IS 'Stores localized reward names and descriptions';
COMMENT ON TABLE daily_reward_translations IS 'Stores localized daily reward descriptions';
COMMENT ON TABLE faq_translations IS 'Stores localized FAQ questions and answers';
COMMENT ON TABLE help_article_translations IS 'Stores localized help article content';
COMMENT ON TABLE calendar_event_translations IS 'Stores localized calendar event titles and descriptions for system-generated events';

COMMENT ON COLUMN reward_category_translations.language IS 'Language code (en, ar, etc.)';
COMMENT ON COLUMN reward_translations.language IS 'Language code (en, ar, etc.)';
COMMENT ON COLUMN faq_translations.language IS 'Language code (en, ar, etc.)';

-- ============================================================================
-- END OF MIGRATION 019
-- ============================================================================
