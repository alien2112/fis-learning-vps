-- Migration: 027_add_link_code_to_qr_tokens
-- Description: Add 6-character alphanumeric link code support for manual parent linking
-- Task 0: Parent Link Code Fix - Gap Analysis Implementation
-- Created: 2026-01-24

-- ============================================================================
-- Add link_code_hash column to student_link_qr_tokens table
-- This allows parents to manually enter a 6-character code instead of scanning QR
-- ============================================================================

-- Add the link_code_hash column
ALTER TABLE student_link_qr_tokens
ADD COLUMN IF NOT EXISTS link_code_hash VARCHAR(64);

-- Add index for faster lookups by link_code_hash
CREATE INDEX IF NOT EXISTS idx_qr_tokens_link_code_hash 
ON student_link_qr_tokens(link_code_hash) 
WHERE link_code_hash IS NOT NULL;

-- Add comment for documentation
COMMENT ON COLUMN student_link_qr_tokens.link_code_hash IS 
'SHA256 hash of 6-character alphanumeric code for manual parent linking (alternative to QR scan)';

-- ============================================================================
-- Verification query (run to check migration worked)
-- ============================================================================
-- SELECT column_name, data_type, is_nullable 
-- FROM information_schema.columns 
-- WHERE table_name = 'student_link_qr_tokens' 
-- AND column_name = 'link_code_hash';
