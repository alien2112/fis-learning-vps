#!/bin/bash

# Deploy Parent-Student Linking System
# This script deploys the database migration and edge functions

echo "=========================================="
echo "Deploying Parent-Student Linking System"
echo "=========================================="
echo ""

# Step 1: Apply database migration
echo "Step 1: Applying database migration..."
npx supabase db reset

if [ $? -ne 0 ]; then
    echo "❌ Database migration failed!"
    exit 1
fi

echo "✅ Database migration applied successfully"
echo ""

# Step 2: Deploy edge functions
echo "Step 2: Deploying edge functions..."

echo "  - Deploying generate-student-link..."
npx supabase functions deploy generate-student-link

if [ $? -ne 0 ]; then
    echo "❌ Failed to deploy generate-student-link function!"
    exit 1
fi

echo "  - Deploying verify-student-link..."
npx supabase functions deploy verify-student-link

if [ $? -ne 0 ]; then
    echo "❌ Failed to deploy verify-student-link function!"
    exit 1
fi

echo "  - Deploying get-linked-accounts..."
npx supabase functions deploy get-linked-accounts

if [ $? -ne 0 ]; then
    echo "❌ Failed to deploy get-linked-accounts function!"
    exit 1
fi

echo "✅ All edge functions deployed successfully"
echo ""

# Step 3: Verify deployment
echo "Step 3: Verifying deployment..."
npx supabase functions list

echo ""
echo "=========================================="
echo "✅ Deployment Complete!"
echo "=========================================="
echo ""
echo "Next steps:"
echo "1. Import Postman collection from: postman/Parent-Student-Linking-API.postman_collection.json"
echo "2. Configure environment variables in Postman"
echo "3. Run the test suite"
echo "4. Review documentation: PARENT_STUDENT_LINKING_API.md"
echo ""
echo "API Endpoints:"
echo "  - POST /functions/v1/generate-student-link"
echo "  - POST /functions/v1/verify-student-link"
echo "  - GET  /functions/v1/get-linked-accounts"
echo ""
