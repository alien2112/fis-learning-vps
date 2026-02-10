-- Copy and run this SQL in your Supabase SQL Editor to fix the missing column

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
