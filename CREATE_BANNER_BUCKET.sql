-- =====================================================
-- CREATE BANNER STORAGE BUCKET
-- Run this in Supabase SQL Editor first
-- =====================================================

-- 1. Check if banner bucket exists, create if not
DO $$
DECLARE
    bucket_exists BOOLEAN := FALSE;
    bucket_record RECORD;
BEGIN
    -- Check if bucket already exists
    SELECT EXISTS (
        SELECT 1 FROM storage.buckets 
        WHERE name = 'banners'
    ) INTO bucket_exists;
    
    IF bucket_exists THEN
        RAISE NOTICE 'Banner bucket already exists';
    ELSE
        -- Create the banner bucket
        INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
        VALUES (
            gen_random_uuid(),
            'banners',
            true, -- Public access
            10485760, -- 10MB limit
            ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
        );
        
        RAISE NOTICE 'Banner bucket created successfully';
    END IF;
END $$;

-- 2. Set up RLS policies for banner bucket
DO $$
BEGIN
    -- Enable RLS on storage.objects if not already enabled
    BEGIN
        ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'RLS already enabled on storage.objects';
    END;
    
    -- Drop existing policies if they exist
    DROP POLICY IF EXISTS "Allow public read access to banners" ON storage.objects;
    DROP POLICY IF EXISTS "Allow authenticated users to upload banners" ON storage.objects;
    DROP POLICY IF EXISTS "Allow authenticated users to update banners" ON storage.objects;
    DROP POLICY IF EXISTS "Allow authenticated users to delete banners" ON storage.objects;
    
    -- Create new policies for banner bucket
    CREATE POLICY "Allow public read access to banners" ON storage.objects
        FOR SELECT USING (bucket_id = 'banners');
    
    CREATE POLICY "Allow authenticated users to upload banners" ON storage.objects
        FOR INSERT WITH CHECK (
            bucket_id = 'banners' AND 
            auth.role() != 'anon'
        );
    
    CREATE POLICY "Allow authenticated users to update banners" ON storage.objects
        FOR UPDATE USING (
            bucket_id = 'banners' AND 
            auth.role() != 'anon'
        );
    
    CREATE POLICY "Allow authenticated users to delete banners" ON storage.objects
        FOR DELETE USING (
            bucket_id = 'banners' AND 
            auth.role() != 'anon'
        );
    
    RAISE NOTICE 'Banner bucket policies created successfully';
END $$;

-- 3. Verify bucket creation
SELECT 
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
FROM storage.buckets 
WHERE name = 'banners';

-- 4. Show final status
SELECT 'Banner bucket setup completed!' as status;
