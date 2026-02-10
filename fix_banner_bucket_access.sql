-- =====================================================
-- FIX BANNER BUCKET ACCESS
-- Run this in Supabase SQL Editor with SERVICE ROLE
-- =====================================================

-- 1. Check what buckets exist
SELECT id, name, public FROM storage.buckets ORDER BY created_at DESC;

-- 2. Create banner policies
DROP POLICY IF EXISTS "Public Banner Read" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Banner Upload" ON storage.objects;

CREATE POLICY "Public Banner Read" ON storage.objects
FOR SELECT USING (bucket_id = 'banners');

CREATE POLICY "Authenticated Banner Upload" ON storage.objects
FOR INSERT WITH CHECK (
    bucket_id = 'banners' AND 
    auth.role() = 'authenticated'
);

-- 3. Grant permissions
GRANT ALL ON storage.buckets TO authenticated;
GRANT ALL ON storage.objects TO authenticated;

SELECT 'Banner bucket access fixed!' as status;
