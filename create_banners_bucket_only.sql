-- =====================================================
-- CREATE BANNERS BUCKET ONLY (No Policies)
-- Run this in Supabase SQL Editor (any role)
-- =====================================================

-- 1. Try to create the banners bucket only
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    gen_random_uuid(),
    'banners',
    true, -- Public access
    10485760, -- 10MB limit for banners
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
);

-- 2. Check if bucket was created
SELECT 
    name,
    public,
    file_size_limit,
    allowed_mime_types,
    created_at
FROM storage.buckets 
WHERE name = 'banners';

-- 3. Show current storage policies (for info only)
SELECT 
    policyname,
    permissive,
    roles,
    cmd
FROM pg_policies 
WHERE tablename = 'objects' 
    AND policyname LIKE '%banner%'
ORDER BY policyname;

SELECT '✅ Banners bucket creation attempted. Check above if successful.' as status;
