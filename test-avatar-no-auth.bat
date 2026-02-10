@echo off
echo 🧪 Testing Avatar Upload (No Auth Required)
echo.

echo Step 1: Creating test image...
powershell -Command "[System.IO.File]::WriteAllBytes('test-avatar-no-auth.png', [System.Convert]::FromBase64String('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=='))"

echo Step 2: Testing upload without authentication...
curl -X POST "http://localhost:3000/api/v1/profile/test-upload" ^
  -F "avatar=@test-avatar-no-auth.png" ^
  -F "name=Test User No Auth"

echo.
echo Step 3: Cleaning up...
del test-avatar-no-auth.png

echo.
echo Test completed!
echo Check server console for detailed debug messages
pause
