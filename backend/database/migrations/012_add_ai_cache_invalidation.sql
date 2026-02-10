-- =====================================================
-- AI Cache Invalidation Migration
-- Task 8: Implement Conversation Management
-- Description: Add trigger for automatic cache invalidation when material is updated
-- =====================================================

-- Create function to invalidate AI summaries cache when material is updated
CREATE OR REPLACE FUNCTION invalidate_ai_summary_cache()
RETURNS TRIGGER AS $$
BEGIN
  -- Only invalidate if content-related fields are changed
  IF (
    OLD.title IS DISTINCT FROM NEW.title OR
    OLD.description IS DISTINCT FROM NEW.description OR
    OLD.file_path IS DISTINCT FROM NEW.file_path
  ) THEN
    DELETE FROM ai_summaries WHERE material_id = NEW.id;
    RAISE NOTICE 'AI summary cache invalidated for material %', NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger on materials table
DROP TRIGGER IF EXISTS materials_cache_invalidation_trigger ON materials;
CREATE TRIGGER materials_cache_invalidation_trigger
  AFTER UPDATE ON materials
  FOR EACH ROW
  EXECUTE FUNCTION invalidate_ai_summary_cache();

-- Add index for faster cache lookups if not exists
CREATE INDEX IF NOT EXISTS idx_ai_summaries_cache_lookup 
  ON ai_summaries(material_id, length, style);

-- Add index for conversations by material
CREATE INDEX IF NOT EXISTS idx_ai_conversations_material_user 
  ON ai_conversations(material_id, user_id);

-- Add index for message retrieval optimization (last 10 messages)
CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation_created 
  ON ai_conversation_messages(conversation_id, created_at DESC);

-- Function to get the last N messages for a conversation (context window)
CREATE OR REPLACE FUNCTION get_conversation_context(
  p_conversation_id UUID,
  p_limit INTEGER DEFAULT 10
)
RETURNS TABLE (
  role VARCHAR(20),
  content TEXT,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    acm.role,
    acm.content,
    acm.created_at
  FROM ai_conversation_messages acm
  WHERE acm.conversation_id = p_conversation_id
  ORDER BY acm.created_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to get cached summary or null
CREATE OR REPLACE FUNCTION get_cached_summary(
  p_material_id UUID,
  p_length VARCHAR(20) DEFAULT 'medium',
  p_style VARCHAR(20) DEFAULT 'paragraph'
)
RETURNS TABLE (
  id UUID,
  summary TEXT,
  keywords TEXT[],
  model_used VARCHAR(100),
  generated_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ais.id,
    ais.summary,
    ais.keywords,
    ais.model_used,
    ais.generated_at
  FROM ai_summaries ais
  WHERE ais.material_id = p_material_id
    AND ais.length = p_length
    AND ais.style = p_style
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

-- Function to count user conversations
CREATE OR REPLACE FUNCTION count_user_conversations(
  p_user_id UUID,
  p_include_archived BOOLEAN DEFAULT false
)
RETURNS INTEGER AS $$
DECLARE
  conversation_count INTEGER;
BEGIN
  IF p_include_archived THEN
    SELECT COUNT(*) INTO conversation_count
    FROM ai_conversations
    WHERE user_id = p_user_id;
  ELSE
    SELECT COUNT(*) INTO conversation_count
    FROM ai_conversations
    WHERE user_id = p_user_id AND is_archived = false;
  END IF;
  RETURN conversation_count;
END;
$$ LANGUAGE plpgsql;

-- Comments
COMMENT ON FUNCTION invalidate_ai_summary_cache() IS 'Automatically invalidates AI summary cache when material content changes';
COMMENT ON FUNCTION get_conversation_context(UUID, INTEGER) IS 'Returns the last N messages for a conversation (context window)';
COMMENT ON FUNCTION get_cached_summary(UUID, VARCHAR, VARCHAR) IS 'Retrieves cached AI summary for a material if available';
COMMENT ON FUNCTION count_user_conversations(UUID, BOOLEAN) IS 'Counts the number of conversations for a user';
