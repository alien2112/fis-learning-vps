-- Migration: Fix IP address field length constraint
-- Description: Increase VARCHAR length for IP address fields to accommodate IPv6 and proxy headers
-- Problem: QR code generation fails with "value too long for type character varying(45)" error
-- Solution: Increase IP address fields from VARCHAR(45) to VARCHAR(100)

-- ============================================================================
-- Update IP address columns to support longer addresses (IPv6, proxy headers)
-- ============================================================================

-- Increase created_ip_address column length
ALTER TABLE student_link_qr_tokens
ALTER COLUMN created_ip_address TYPE VARCHAR(100);

-- Increase used_ip_address column length  
ALTER TABLE student_link_qr_tokens
ALTER COLUMN used_ip_address TYPE VARCHAR(100);

-- ============================================================================
-- Verification queries (run to check migration worked)
-- ============================================================================

-- Check column definitions
-- SELECT column_name, data_type, character_maximum_length 
-- FROM information_schema.columns 
-- WHERE table_name = 'student_link_qr_tokens' 
-- AND column_name IN ('created_ip_address', 'used_ip_address')
-- ORDER BY column_name;

-- Add comments for documentation
COMMENT ON COLUMN student_link_qr_tokens.created_ip_address IS 
'IP address of QR token creation (supports IPv6 and proxy headers, up to 100 chars)';

COMMENT ON COLUMN student_link_qr_tokens.used_ip_address IS 
'IP address of QR token usage (supports IPv6 and proxy headers, up to 100 chars)';
