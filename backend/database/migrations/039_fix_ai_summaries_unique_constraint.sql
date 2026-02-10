-- Migration 039: Fix ai_summaries unique constraint to include user_id
-- Prevents cross-user cache leakage by scoping summaries per user
-- The old constraint (material_id, length, style) meant User A's summary
-- could be served to User B for the same material.

-- Drop old constraint
ALTER TABLE ai_summaries DROP CONSTRAINT IF EXISTS unique_material_summary;

-- Add new constraint scoped to user_id
ALTER TABLE ai_summaries ADD CONSTRAINT unique_user_material_summary
  UNIQUE (user_id, material_id, length, style);

-- Drop old index that matches the old constraint pattern
DROP INDEX IF EXISTS idx_ai_summaries_lookup;

-- Add new lookup index matching the new constraint
CREATE INDEX IF NOT EXISTS idx_ai_summaries_user_lookup
  ON ai_summaries(user_id, material_id, length, style);
