-- =====================================================
-- Create Supabase Storage Buckets for FIS Learning (Safe Version)
-- Description: Creates buckets with conflict handling for existing policies
-- Created: 2026-02-08
-- =====================================================

-- 1. Study Materials Bucket (already exists in code)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'study-materials',
  'study-materials',
  true,
  52428800, -- 50MB
  ARRAY[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/gif',
    'image/webp',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
) ON CONFLICT (id) DO NOTHING;

-- 2. Avatars Bucket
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

-- 3. Course Content Bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'course-content',
  'course-content',
  true,
  104857600, -- 100MB
  ARRAY[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/gif',
    'image/webp',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'audio/mpeg',
    'audio/wav'
  ]
) ON CONFLICT (id) DO NOTHING;

-- 4. User Uploads Bucket (Private)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'user-uploads',
  'user-uploads',
  false, -- Private access
  26214400, -- 25MB
  ARRAY[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/gif',
    'image/webp',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip',
    'application/x-zip-compressed'
  ]
) ON CONFLICT (id) DO NOTHING;

-- 5. Temporary Uploads Bucket (Private)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'temp-uploads',
  'temp-uploads',
  false, -- Private access
  52428800, -- 50MB
  ARRAY[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/gif',
    'image/webp',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/x-zip-compressed'
  ]
) ON CONFLICT (id) DO NOTHING;

-- =====================================================
-- RLS Policies for Buckets (Safe Creation)
-- =====================================================

-- Drop existing policies if they exist, then create new ones
DO $$
BEGIN
    -- Avatars Bucket Policies
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Users can upload their own avatar') THEN
        DROP POLICY IF EXISTS "Users can upload their own avatar" ON storage.objects;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Users can view their own avatar') THEN
        DROP POLICY IF EXISTS "Users can view their own avatar" ON storage.objects;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Avatars are publicly viewable') THEN
        DROP POLICY IF EXISTS "Avatars are publicly viewable" ON storage.objects;
    END IF;

    -- User Uploads Bucket Policies
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Users can upload their own files') THEN
        DROP POLICY IF EXISTS "Users can upload their own files" ON storage.objects;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Users can view their own files') THEN
        DROP POLICY IF EXISTS "Users can view their own files" ON storage.objects;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Users can update their own files') THEN
        DROP POLICY IF EXISTS "Users can update their own files" ON storage.objects;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Users can delete their own files') THEN
        DROP POLICY IF EXISTS "Users can delete their own files" ON storage.objects;
    END IF;

    -- Course Content Bucket Policies
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Users can view course content') THEN
        DROP POLICY IF EXISTS "Users can view course content" ON storage.objects;
    END IF;

    -- Temporary Uploads Bucket Policies
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Users can upload temp files') THEN
        DROP POLICY IF EXISTS "Users can upload temp files" ON storage.objects;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Users can access their temp files') THEN
        DROP POLICY IF EXISTS "Users can access their temp files" ON storage.objects;
    END IF;
END $$;

-- Now create the policies
-- Avatars Bucket - Users can upload to their own folder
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

-- User Uploads Bucket - Private access
CREATE POLICY "Users can upload their own files" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'user-uploads' AND 
  (auth.role() = 'authenticated' AND (storage.foldername(name))[1] = auth.uid()::text)
);

CREATE POLICY "Users can view their own files" ON storage.objects
FOR SELECT USING (
  bucket_id = 'user-uploads' AND 
  (auth.role() = 'authenticated' AND (storage.foldername(name))[1] = auth.uid()::text)
);

CREATE POLICY "Users can update their own files" ON storage.objects
FOR UPDATE USING (
  bucket_id = 'user-uploads' AND 
  (auth.role() = 'authenticated' AND (storage.foldername(name))[1] = auth.uid()::text)
);

CREATE POLICY "Users can delete their own files" ON storage.objects
FOR DELETE USING (
  bucket_id = 'user-uploads' AND 
  (auth.role() = 'authenticated' AND (storage.foldername(name))[1] = auth.uid()::text)
);

-- Course Content Bucket - Course-based access
CREATE POLICY "Users can view course content" ON storage.objects
FOR SELECT USING (
  bucket_id = 'course-content' AND 
  auth.role() = 'authenticated'
);

-- Temporary Uploads Bucket - Short-term access
CREATE POLICY "Users can upload temp files" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'temp-uploads' AND 
  auth.role() = 'authenticated'
);

CREATE POLICY "Users can access their temp files" ON storage.objects
FOR ALL USING (
  bucket_id = 'temp-uploads' AND 
  (auth.role() = 'authenticated' AND (storage.foldername(name))[1] = auth.uid()::text)
);

-- =====================================================
-- Verification Query
-- =====================================================
SELECT 
  schemaname, 
  tablename, 
  policyname, 
  permissive, 
  roles, 
  cmd,
  qual
FROM pg_policies 
WHERE tablename = 'objects' 
ORDER BY policyname;
