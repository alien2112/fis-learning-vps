-- =====================================================
-- CREATE AVATARS BUCKET SPECIFICALLY
-- Run this in Supabase SQL Editor with SERVICE ROLE
-- =====================================================

-- 1. Create the avatars bucket specifically
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    gen_random_uuid(),
    'avatars', -- This is the correct name for avatars
    true, -- Public access
    5242880, -- 5MB limit
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
)
ON CONFLICT (name) DO NOTHING;

-- 2. Enable RLS on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- 3. Drop any existing avatar policies
DROP POLICY IF EXISTS "Public Avatar Read" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Avatar Upload" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Avatar Update" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Avatar Delete" ON storage.objects;

-- 4. Create simple avatar policies
CREATE POLICY "Public Avatar Read" ON storage.objects
FOR SELECT USING (bucket_id = 'avatars');

CREATE POLICY "Authenticated Avatar Upload" ON storage.objects
FOR INSERT WITH CHECK (
    bucket_id = 'avatars' AND 
    auth.role() = 'authenticated'
);

CREATE POLICY "Authenticated Avatar Update" ON storage.objects
FOR UPDATE USING (
    bucket_id = 'avatars' AND 
    auth.role() = 'authenticated'
);

CREATE POLICY "Authenticated Avatar Delete" ON storage.objects
FOR DELETE USING (
    bucket_id = 'avatars' AND 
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
WHERE name = 'avatars';

-- 7. Show the policies
SELECT 
    policyname,
    permissive,
    roles,
    cmd
FROM pg_policies 
WHERE tablename = 'objects' 
    AND policyname LIKE '%Avatar%'
ORDER BY policyname;

SELECT '✅ Avatars bucket and policies created successfully!' as status;
