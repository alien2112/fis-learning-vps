-- Create the banners bucket for banner image storage
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'banners',
  'banners', 
  true,
  10485760, -- 10MB in bytes
  ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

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
