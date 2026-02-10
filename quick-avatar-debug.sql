-- Quick Avatar Debug - Check if bucket exists
SELECT 'Avatar Bucket Check' as step;
SELECT name, public, file_size_limit FROM storage.buckets WHERE name = 'avatars';

-- Check if any avatar files exist
SELECT 'Avatar Files Check' as step;
SELECT COUNT(*) as file_count FROM storage.objects WHERE bucket_id = 'avatars';

-- Check user with avatar URLs
SELECT 'User Avatar Check' as step;
SELECT COUNT(*) as users_with_avatar FROM users WHERE avatar_url IS NOT NULL;

-- Show sample user avatar info
SELECT 'Sample User Info' as step;
SELECT id, name, avatar_url, 
       CASE 
         WHEN avatar_url IS NOT NULL AND avatar_url LIKE '%/avatars/%' THEN '✅ Correct format'
         WHEN avatar_url IS NOT NULL THEN '⚠️ Wrong format'
         ELSE '❌ No avatar'
       END as avatar_status
FROM users 
WHERE avatar_url IS NOT NULL
LIMIT 3;
