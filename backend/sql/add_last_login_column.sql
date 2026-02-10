-- =====================================================
-- Add last_login column to users table
-- Description: Adds last_login tracking for online status
-- Created: 2026-02-09
-- =====================================================

-- Add last_login column to users table
ALTER TABLE users 
ADD COLUMN last_login TIMESTAMP WITH TIME ZONE;

-- Create index for better performance on last_login queries
CREATE INDEX IF NOT EXISTS idx_users_last_login ON users(last_login DESC);

-- Add comment for documentation
COMMENT ON COLUMN users.last_login IS 'Timestamp of user''s last login - used for online status calculation';

-- Create function to update last_login timestamp
CREATE OR REPLACE FUNCTION update_last_login()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE users 
  SET last_login = NOW() 
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger on auth.users table to update last_login when user signs in
-- This trigger will fire when a new session is created in auth.users
DROP TRIGGER IF EXISTS on_user_signin ON auth.users;
CREATE TRIGGER on_user_signin
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION update_last_login();

-- Alternative: Create a manual function to update last_login that can be called from auth service
CREATE OR REPLACE FUNCTION set_user_last_login(user_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE users 
  SET last_login = NOW() 
  WHERE id = user_id;
END;
$$ LANGUAGE plpgsql;

-- Update existing users to have a null last_login (they haven't logged in since this column was added)
-- This is optional - the column will be NULL by default for existing records
UPDATE users 
SET last_login = NULL 
WHERE last_login IS NULL;

-- Output confirmation
DO $$
BEGIN
  RAISE NOTICE 'last_login column added successfully to users table';
  RAISE NOTICE 'Index idx_users_last_login created';
  RAISE NOTICE 'Trigger on_user_signin created for automatic last_login updates';
  RAISE NOTICE 'Function set_user_last_login created for manual updates';
  RAISE NOTICE 'Existing users have NULL last_login values';
END$$;
