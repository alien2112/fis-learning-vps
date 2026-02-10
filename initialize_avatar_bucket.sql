-- =====================================================
-- Initialize Avatar Bucket and Test Setup
-- Description: Creates avatars bucket and sets up proper policies
-- Created: 2026-02-08
-- =====================================================

-- Create avatars bucket if it doesn't exist
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  5242880, -- 5MB
  ARRAY[
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif'
  ]
) ON CONFLICT (id) DO NOTHING;

-- Drop existing avatar policies if they exist
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Users can upload their own avatar') THEN
        DROP POLICY IF EXISTS "Users can upload their own avatar" ON storage.objects;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Users can view their own avatar') THEN
        DROP POLICY IF EXISTS "Users can view their own avatar" ON storage.objects;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Avatars are publicly viewable') THEN
        DROP POLICY IF EXISTS "Avatars are publicly viewable" ON storage.objects;
    END IF;
END $$;

-- Create RLS policies for avatars bucket
CREATE POLICY "Users can upload their own avatar" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'avatars' AND 
  (auth.role() = 'authenticated' AND (storage.foldername(name))[1] = auth.uid()::text)
);

CREATE POLICY "Users can view their own avatar" ON storage.objects
FOR SELECT USING (
  bucket_id = 'avatars' AND 
  (auth.role() = 'authenticated' AND (storage.foldername(name))[1] = auth.uid()::text)
);

CREATE POLICY "Avatars are publicly viewable" ON storage.objects
FOR SELECT USING (
  bucket_id = 'avatars'
);

-- Verify the setup
SELECT 
  schemaname, 
  tablename, 
  policyname, 
  permissive, 
  roles, 
  cmd,
  qual
FROM pg_policies 
WHERE tablename = 'objects' AND policyname LIKE '%avatar%'
ORDER BY policyname;

-- Check bucket exists
SELECT * FROM storage.buckets WHERE name = 'avatars';
