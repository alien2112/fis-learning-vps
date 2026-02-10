#!/bin/bash

# Database Migration Script
# Run this script to apply the missing tables and fix field mismatches

echo "🔄 Running database migrations..."

# Check if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set
if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_SERVICE_ROLE_KEY" ]; then
    echo "❌ Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables must be set"
    exit 1
fi

# Run user_devices table migration
echo "📱 Creating user_devices table..."
psql "$SUPABASE_URL" -c "
$(cat backend/src/migrations/create_user_devices_table.sql)
"

if [ $? -eq 0 ]; then
    echo "✅ user_devices table created successfully"
else
    echo "❌ Failed to create user_devices table"
    exit 1
fi

# Run user profile fixes migration
echo "👤 Fixing user profile field mismatches..."
psql "$SUPABASE_URL" -c "
$(cat backend/src/migrations/fix_user_profile_fields.sql)
"

if [ $? -eq 0 ]; then
    echo "✅ User profile fields fixed successfully"
else
    echo "❌ Failed to fix user profile fields"
    exit 1
fi

echo "🎉 All migrations completed successfully!"
