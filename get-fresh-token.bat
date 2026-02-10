@echo off
echo 🔑 Getting Fresh Authentication Token
echo.

echo 📧 Logging in with: salmaabdelmohsen126@gmail.com
echo.

set /p password="Enter your password: "

echo.
echo 🔐 Attempting login...
curl -X POST "http://localhost:3000/api/v1/auth/login" ^
  -H "Content-Type: application/json" ^
  -d "{\"email\": \"salmaabdelmohsen126@gmail.com\", \"password\": \"%password%\"}" ^
  | jq -r '.data.session.access_token' > fresh_token.txt

if %errorlevel% equ 0 (
    echo ✅ Login successful!
    echo.
    echo 🎫 Fresh Token saved to fresh_token.txt
    echo.
    echo 📋 Token content:
    type fresh_token.txt
    echo.
    echo 🔄 To test avatar upload:
    echo 1. Copy the token above
    echo 2. Update curl-avatar-test.ps1 with the new token
    echo 3. Run: .\curl-avatar-test.ps1
) else (
    echo ❌ Login failed. Please check your password.
)

echo.
pause
