-- =====================================================
-- CREATE BANNERS STORAGE BUCKET
-- Run this in Supabase SQL Editor with SERVICE ROLE
-- =====================================================

-- 1. Create the banners bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    gen_random_uuid(),
    'banners',
    true, -- Public access
    10485760, -- 10MB limit for banners
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
)
ON CONFLICT (name) DO NOTHING;

-- 2. Enable RLS on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- 3. Drop any existing banner policies
DROP POLICY IF EXISTS "Public Banner Read" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Banner Upload" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Banner Update" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Banner Delete" ON storage.objects;

-- 4. Create banner policies
CREATE POLICY "Public Banner Read" ON storage.objects
FOR SELECT USING (bucket_id = 'banners');

CREATE POLICY "Authenticated Banner Upload" ON storage.objects
FOR INSERT WITH CHECK (
    bucket_id = 'banners' AND 
    auth.role() = 'authenticated'
);

CREATE POLICY "Authenticated Banner Update" ON storage.objects
FOR UPDATE USING (
    bucket_id = 'banners' AND 
    auth.role() = 'authenticated'
);

CREATE POLICY "Authenticated Banner Delete" ON storage.objects
FOR DELETE USING (
    bucket_id = 'banners' AND 
    auth.role() = 'authenticated'
);

-- 5. Grant permissions
GRANT USAGE ON SCHEMA storage TO authenticated;
GRANT ALL ON storage.buckets TO authenticated;
GRANT ALL ON storage.objects TO authenticated;

-- 6. Verify the bucket was created
SELECT 
    name,
    public,
    file_size_limit,
    allowed_mime_types
FROM storage.buckets 
WHERE name = 'banners';

-- 7. Show the policies
SELECT 
    policyname,
    permissive,
    roles,
    cmd
FROM pg_policies 
WHERE tablename = 'objects' 
    AND policyname LIKE '%Banner%'
ORDER BY policyname;

SELECT '✅ Banners bucket and policies created successfully!' as status;
