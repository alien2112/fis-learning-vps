-- =====================================================
-- Create version tracking table and set version to 2
-- =====================================================

-- Create schema_versions table if it doesn't exist
CREATE TABLE IF NOT EXISTS schema_versions (
    id SERIAL PRIMARY KEY,
    version INTEGER NOT NULL UNIQUE,
    description TEXT,
    executed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    execution_time_ms INTEGER
);

-- Insert version 2 record
INSERT INTO schema_versions (version, description, executed_at)
VALUES (2, 'Current database version set to 2', NOW())
ON CONFLICT (version) DO UPDATE SET
    description = EXCLUDED.description,
    executed_at = EXCLUDED.executed_at;

-- Create a function to get current version
CREATE OR REPLACE FUNCTION get_current_version()
RETURNS INTEGER AS $$
BEGIN
    RETURN COALESCE(
        (SELECT MAX(version) FROM schema_versions),
        0
    );
END;
$$ LANGUAGE plpgsql;

-- Create a view for easy version checking
CREATE OR REPLACE VIEW current_version AS
SELECT 
    version,
    description,
    executed_at
FROM schema_versions 
ORDER BY version DESC 
LIMIT 1;
