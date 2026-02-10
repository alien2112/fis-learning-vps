-- =====================================================
-- QUICK BANNER BUCKET SETUP
-- Copy and paste this into Supabase SQL Editor
-- =====================================================

-- Create banner bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    gen_random_uuid(),
    'banners',
    true,
    10485760, -- 10MB
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
)
ON CONFLICT (name) DO NOTHING;

-- Enable RLS
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Create policies
DROP POLICY IF EXISTS "Allow public read access to banners" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to upload banners" ON storage.objects;

CREATE POLICY "Allow public read access to banners" ON storage.objects
    FOR SELECT USING (bucket_id = 'banners');

CREATE POLICY "Allow authenticated users to upload banners" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'banners' AND 
        auth.role() != 'anon'
    );

-- Verify setup
SELECT 'Banner bucket setup completed!' as status;
