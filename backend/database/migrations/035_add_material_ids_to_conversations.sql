-- =====================================================
-- Migration 035: Add material_ids column to ai_conversations
-- Supports multiple material contexts per conversation
-- =====================================================

-- Add material_ids JSONB column (array of UUIDs)
ALTER TABLE ai_conversations
  ADD COLUMN IF NOT EXISTS material_ids JSONB DEFAULT '[]';

-- Backfill: copy existing material_id into the new array column
UPDATE ai_conversations
  SET material_ids = jsonb_build_array(material_id)
  WHERE material_id IS NOT NULL
    AND (material_ids IS NULL OR material_ids = '[]'::jsonb);

-- Index for querying conversations by material
CREATE INDEX IF NOT EXISTS idx_ai_conversations_material_ids
  ON ai_conversations USING GIN (material_ids);

COMMENT ON COLUMN ai_conversations.material_ids IS 'Array of material UUIDs providing context for this conversation';
