# Simple Avatar Upload Test
Write-Host "Testing Avatar Upload" -ForegroundColor Green
Write-Host ""

# Check if server is running
Write-Host "Step 1: Checking server..." -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/v1/health" -Method GET -ErrorAction Stop
    Write-Host "Server is running" -ForegroundColor Green
} catch {
    Write-Host "Server is not running. Please start: cd backend && npm run dev" -ForegroundColor Red
    exit 1
}

# Get current profile
Write-Host "Step 2: Getting current profile..." -ForegroundColor Yellow
$headers = @{
    "Authorization" = "Bearer eyJhbGciOiJIUzI1NiIsImtpZCI6Im5JTnM1eDVlL054WkFjQkYiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJodHRwczovL3lqaGp0YXhldHhud2prdGJvYXB6LnN1cGFiYXNlLmNvL2F1dGgvdjEiLCJzdWIiOiJlM2ZhMjJiYy1mMDIyLTQ2MjYtOWJkZS1jZGEwYmRlZWZmNzIiLCJhdWQiOiJhdXRoZW50aWNhdGVkIiwiZXhwIjoxNzcxMTUzMzUxLCJpYXQiOjE3NzA1NDg1NTEsImVtYWlsIjoic2FsbWFhYmRlbW9oc2VuMTI2QGdtYWlsLmNvbSIsInBhcG5lIjoiIiwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiZW1haWwiLCJwcm92aWRlcnMiOlsiZW1haWwiXX0sInVzZXJfbWV0YWRhdGEiOnsiZW1haWwiOiJzYWxtYWFiZGVsbW9oc2VuMTI2QGdtYWlsLmNvbSIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlLCJncmFkZSI6NCwibmFtZSI6IlNhbG1hIFNhZmkiLCJwaG9uZSI6IjAxMjA2NTE4NDk2IiwicGhvbmVfdmVyaWZpZWQiOmZhbHNlLCJyb2xlIjoic3R1ZGVudCIsInNjaG9vbCI6IklVIiwic3ViIjoiZTNmYTIyYmMtZjAyMi00NjI2LTliZGUtY2RhMGJkZWVmZjcyIiwidXNlcm5hbWUiOiJzYWxtYWFiZGVsbW9oc2VuMTI2In0sInJvbGUiOiJhdXRoZW50aWNhdGVkIiwiYWFsIjoiYWFsMSIsImFtciI6W3sibWV0aG9kIjoicGFzc3dvcmQiLCJ0aW1lc3RhbXAiOjE3NzA1NDg1NTF9XSwic2Vzc2lvbl9pZCI6IjUwMjU4ZDhjLWI2YjYtNGMwNi1iYjQ1LThmNmFlNGJkMTdiYyIsImlzX2Fub255bW91cyI6ZmFsc2V9.cyOeZTzCzB59PBQVTwA2HifyXkRS0m88B9fRT-18t7E"
    "Content-Type" = "application/json"
}

try {
    $profile = Invoke-RestMethod -Uri "http://localhost:3000/api/v1/profile" -Method GET -Headers $headers -ErrorAction Stop
    Write-Host "Current profile:" -ForegroundColor Green
    Write-Host "Name: $($profile.profile.name)" -ForegroundColor Cyan
    Write-Host "Avatar: $(if ($profile.profile.avatar_url) { 'Set' } else { 'Not set' })" -ForegroundColor Cyan
} catch {
    Write-Host "Failed to get profile: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Message -like "*401*") {
        Write-Host "Token may be expired" -ForegroundColor Yellow
    }
}

# Create test image
Write-Host "Step 3: Creating test image..." -ForegroundColor Yellow
$imagePath = "test-avatar.png"
try {
    $pngData = [byte[]](0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A,0x00,0x00,0x00,0x0D,0x49,0x48,0x44,0x52,0x00,0x00,0x00,0x01,0x00,0x00,0x00,0x01,0x08,0x02,0x00,0x00,0x00,0x90,0x77,0x53,0xDE,0x00,0x00,0x00,0x0C,0x49,0x44,0x41,0x54,0x08,0x99,0x01,0x01,0x01,0x00,0x00,0xFE,0xFF,0x00,0x00,0x00,0x02,0x00,0x01,0x00,0x00,0x00,0x00,0x49,0x45,0x4E,0x44,0xAE,0x42,0x60,0x82)
    [System.IO.File]::WriteAllBytes($imagePath, $pngData)
    Write-Host "Test image created: $imagePath" -ForegroundColor Green
} catch {
    Write-Host "Failed to create test image: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# Test avatar upload
Write-Host "Step 4: Testing avatar upload..." -ForegroundColor Yellow
try {
    $form = @{
        avatar = Get-Item $imagePath
        name = "Test User"
    }
    
    $uploadResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/v1/profile/debug-upload" -Method POST -Headers $headers -Form $form -ErrorAction Stop
    Write-Host "Upload successful!" -ForegroundColor Green
    Write-Host "Avatar URL: $($uploadResponse.avatar.url)" -ForegroundColor Cyan
} catch {
    Write-Host "Upload failed: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Check server console for debug messages" -ForegroundColor Yellow
}

# Check profile after upload
Write-Host "Step 5: Checking profile after upload..." -ForegroundColor Yellow
try {
    $updatedProfile = Invoke-RestMethod -Uri "http://localhost:3000/api/v1/profile" -Method GET -Headers $headers -ErrorAction Stop
    Write-Host "Updated profile:" -ForegroundColor Green
    Write-Host "Name: $($updatedProfile.profile.name)" -ForegroundColor Cyan
    Write-Host "Avatar: $(if ($updatedProfile.profile.avatar_url) { 'Set' } else { 'Not set' })" -ForegroundColor Cyan
    if ($updatedProfile.profile.avatar_url) {
        Write-Host "URL: $($updatedProfile.profile.avatar_url)" -ForegroundColor Cyan
    }
} catch {
    Write-Host "Failed to get updated profile: $($_.Exception.Message)" -ForegroundColor Red
}

# Cleanup
Write-Host "Cleaning up..." -ForegroundColor Yellow
if (Test-Path $imagePath) {
    Remove-Item $imagePath
    Write-Host "Test file cleaned up" -ForegroundColor Green
}

Write-Host ""
Write-Host "Test completed!" -ForegroundColor Green
Write-Host "Check server console for debug messages" -ForegroundColor Yellow
Write-Host "Run complete_avatar_debug.sql in Supabase SQL Editor" -ForegroundColor Yellow
