@echo off
REM Deploy Parent-Student Linking System
REM This script deploys the database migration and edge functions

echo ==========================================
echo Deploying Parent-Student Linking System
echo ==========================================
echo.

REM Step 1: Apply database migration
echo Step 1: Applying database migration...
call npx supabase db reset

if %errorlevel% neq 0 (
    echo X Database migration failed!
    exit /b 1
)

echo [OK] Database migration applied successfully
echo.

REM Step 2: Deploy edge functions
echo Step 2: Deploying edge functions...

echo   - Deploying generate-student-link...
call npx supabase functions deploy generate-student-link

if %errorlevel% neq 0 (
    echo X Failed to deploy generate-student-link function!
    exit /b 1
)

echo   - Deploying verify-student-link...
call npx supabase functions deploy verify-student-link

if %errorlevel% neq 0 (
    echo X Failed to deploy verify-student-link function!
    exit /b 1
)

echo   - Deploying get-linked-accounts...
call npx supabase functions deploy get-linked-accounts

if %errorlevel% neq 0 (
    echo X Failed to deploy get-linked-accounts function!
    exit /b 1
)

echo [OK] All edge functions deployed successfully
echo.

REM Step 3: Verify deployment
echo Step 3: Verifying deployment...
call npx supabase functions list

echo.
echo ==========================================
echo [OK] Deployment Complete!
echo ==========================================
echo.
echo Next steps:
echo 1. Import Postman collection from: postman/Parent-Student-Linking-API.postman_collection.json
echo 2. Configure environment variables in Postman
echo 3. Run the test suite
echo 4. Review documentation: PARENT_STUDENT_LINKING_API.md
echo.
echo API Endpoints:
echo   - POST /functions/v1/generate-student-link
echo   - POST /functions/v1/verify-student-link
echo   - GET  /functions/v1/get-linked-accounts
echo.
pause
