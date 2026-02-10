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
  > login_response.json

echo.
echo 📋 Login response saved to login_response.json
echo.

echo 📖 Check the response:
type login_response.json

echo.
echo 🔍 If you see a token in the response, copy it and update curl-avatar-test.ps1
echo 🔄 Then run: .\curl-avatar-test.ps1
pause
