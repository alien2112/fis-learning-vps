-- Fix missing relationship between users and user_badges
-- PostgREST requires a foreign key between tables in the exposed schema (public) for embedding to work.
-- Currently user_badges references auth.users, so we add a reference to public.users.

DO $$
BEGIN
  -- Check if the constraint already exists to avoid errors
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'user_badges_public_users_fk' 
    AND table_name = 'user_badges'
  ) THEN
    ALTER TABLE user_badges 
    ADD CONSTRAINT user_badges_public_users_fk 
    FOREIGN KEY (user_id) 
    REFERENCES public.users(id) 
    ON DELETE CASCADE;
  END IF;
END $$;
