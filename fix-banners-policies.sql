-- Drop existing policies if they exist (to avoid conflicts)
DROP POLICY IF EXISTS "Public Access" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload banners" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own banners" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own banners" ON storage.objects;

-- Grant public access to the banners bucket
CREATE POLICY "Public Access" ON storage.objects
FOR SELECT USING (bucket_id = 'banners');

-- Grant authenticated users access to upload to banners bucket
CREATE POLICY "Authenticated users can upload banners" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'banners' AND 
  auth.role() != 'anon'
);

-- Grant authenticated users access to update their own banner uploads
CREATE POLICY "Users can update own banners" ON storage.objects
FOR UPDATE USING (
  bucket_id = 'banners' AND 
  auth.uid()::text = (storage.foldername(name))[1]
);

-- Grant authenticated users access to delete their own banner uploads
CREATE POLICY "Users can delete own banners" ON storage.objects
FOR DELETE USING (
  bucket_id = 'banners' AND 
  auth.uid()::text = (storage.foldername(name))[1]
);
