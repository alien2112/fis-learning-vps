-- =====================================================
-- CREATE BANNERS BUCKET WITH CORRECT NAME
-- Run this in Supabase SQL Editor
-- =====================================================

-- 1. Create the banners bucket with explicit ID and name
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'banners', -- Use 'banners' as both ID and name
    'banners', -- Explicit name
    true, -- Public access
    10485760, -- 10MB limit for banners
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

-- 2. Check if bucket was created with correct name
SELECT 
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types,
    created_at
FROM storage.buckets 
WHERE name = 'banners' OR id = 'banners';

-- 3. Show all buckets to verify
SELECT 
    id,
    name,
    public,
    file_size_limit,
    created_at
FROM storage.buckets 
ORDER BY created_at DESC;

SELECT '✅ Banners bucket creation attempted with fixed naming.' as status;
