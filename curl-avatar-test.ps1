# Avatar Upload Test with curl
Write-Host "Testing Avatar Upload with curl" -ForegroundColor Green
Write-Host ""

# Step 1: Check if server is running
Write-Host "Step 1: Checking server..." -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/v1/health" -Method GET -ErrorAction Stop
    Write-Host "Server is running" -ForegroundColor Green
} catch {
    Write-Host "Server is not running. Please start: cd backend && npm run dev" -ForegroundColor Red
    exit 1
}

# Step 2: Create test image
Write-Host "Step 2: Creating test image..." -ForegroundColor Yellow
$imagePath = "test-avatar.png"
try {
    $pngData = [byte[]](0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A,0x00,0x00,0x00,0x0D,0x49,0x48,0x44,0x52,0x00,0x00,0x00,0x01,0x00,0x00,0x00,0x01,0x08,0x02,0x00,0x00,0x00,0x90,0x77,0x53,0xDE,0x00,0x00,0x00,0x0C,0x49,0x44,0x41,0x54,0x08,0x99,0x01,0x01,0x01,0x00,0x00,0xFE,0xFF,0x00,0x00,0x00,0x02,0x00,0x01,0x00,0x00,0x00,0x00,0x49,0x45,0x4E,0x44,0xAE,0x42,0x60,0x82)
    [System.IO.File]::WriteAllBytes($imagePath, $pngData)
    Write-Host "Test image created: $imagePath" -ForegroundColor Green
} catch {
    Write-Host "Failed to create test image: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# Step 3: Test avatar upload with curl
Write-Host "Step 3: Testing avatar upload with curl..." -ForegroundColor Yellow
$token = "eyJhbGciOiJIUzI1NiIsImtpZCI6Im5JTnM1eDVlL054WkFjQkYiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJodHRwczovL3lqaGp0YXhldHhud2prdGJvYXB6LnN1cGFiYXNlLmNvL2F1dGgvdjEiLCJzdWIiOiJlM2ZhMjJiYy1mMDIyLTQ2MjYtOWJkZS1jZGEwYmRlZWZmNzIiLCJhdWQiOiJhdXRoZW50aWNhdGVkIiwiZXhwIjoxNzcxMTU3MjAzLCJpYXQiOjE3NzA1NTI0MDMsImVtYWlsIjoic2FsbWFhYmRlbW9oc2VuMTI2QGdtYWlsLmNvbSIsInBhcG5lIjoiIiwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiZW1haWwiLCJwcm92aWRlcnMiOlsiZW1haWwiXX0sInVzZXJfbWV0YWRhdGEiOnsiZW1haWwiOiJzYWxtYWFiZGVsbW9oc2VuMTI2QGdtYWlsLmNvbSIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlLCJncmFkZSI6NCwibmFtZSI6IlNhbG1hIFNhZmkiLCJwaG9uZSI6IjAxMjA2NTE4NDk2IiwicGhvbmVfdmVyaWZpZWQiOmZhbHNlLCJyb2xlIjoic3R1ZGVudCIsInNjaG9vbCI6IklVIiwic3ViIjoiZTNmYTIyYmMtZjAyMi00NjI2LTliZGUtY2RhMGJkZWVmZjcyIiwidXNlcm5hbWUiOiJzYWxtYWFiZGVsbW9oc2VuMTI2In0sInJvbGUiOiJhdXRoZW50aWNhdGVkIiwiYWFsIjoiYWFsMSIsImFtciI6W3sibWV0aG9kIjoicGFzc3dvcmQiLCJ0aW1lc3RhbXAiOjE3NzA1NTI0MDN9XSwic2Vzc2lvbl9pZCI6IjM1ZGM0MDU1NC1hNTEyLTRhMzItYmM5MS05ODY3NDVmZDBiOGYiLCJpc19hbm9ueW1vdXMiOmZhbHNlfQ.iO-MX4rpkXcuCjMlfKNPJmS_Ou1pr-palnKcEDIwYfs"

try {
    $curlCommand = "curl -X POST `"http://localhost:3000/api/v1/profile/debug-upload`" -H `"Authorization: Bearer $token`" -F `"avatar=@$imagePath`" -F `"name=Test User`""
    Write-Host "Running: $curlCommand" -ForegroundColor Cyan
    $result = cmd /c $curlCommand
    Write-Host "Upload result:" -ForegroundColor Green
    Write-Host $result -ForegroundColor White
} catch {
    Write-Host "Upload failed: $($_.Exception.Message)" -ForegroundColor Red
}

# Step 4: Check profile
Write-Host "Step 4: Checking profile..." -ForegroundColor Yellow
try {
    $curlCommand = "curl -X GET `"http://localhost:3000/api/v1/profile`" -H `"Authorization: Bearer $token`" -H `"Content-Type: application/json`""
    Write-Host "Running: $curlCommand" -ForegroundColor Cyan
    $result = cmd /c $curlCommand
    Write-Host "Profile result:" -ForegroundColor Green
    Write-Host $result -ForegroundColor White
} catch {
    Write-Host "Profile check failed: $($_.Exception.Message)" -ForegroundColor Red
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
