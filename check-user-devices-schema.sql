-- Check actual columns in user_devices table
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_name = 'user_devices' 
    AND table_schema = 'public'
ORDER BY ordinal_position;

-- Also check if the table exists
SELECT 
    table_name,
    table_type
FROM information_schema.tables 
WHERE table_name = 'user_devices' 
    AND table_schema = 'public';
