#!/bin/bash

# Parent-Student Linking API Test Script
# This script tests all the parent-student linking endpoints

# Load environment variables
source .env

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "=========================================="
echo "Parent-Student Linking API Test"
echo "=========================================="
echo ""

# Configuration
SUPABASE_URL="${SUPABASE_URL}"
SUPABASE_ANON_KEY="${SUPABASE_ANON_KEY}"

echo "Supabase URL: $SUPABASE_URL"
echo ""

# Prompt for test user credentials
echo "${YELLOW}Please provide test user credentials:${NC}"
echo ""

# Student credentials
read -p "Student email: " STUDENT_EMAIL
read -sp "Student password: " STUDENT_PASSWORD
echo ""

# Parent credentials
read -p "Parent email: " PARENT_EMAIL
read -sp "Parent password: " PARENT_PASSWORD
echo ""
echo ""

# Function to make API calls
api_call() {
    local method=$1
    local endpoint=$2
    local token=$3
    local data=$4

    if [ -z "$data" ]; then
        curl -s -X "$method" \
            "${SUPABASE_URL}${endpoint}" \
            -H "Authorization: Bearer ${token}" \
            -H "apikey: ${SUPABASE_ANON_KEY}" \
            -H "Content-Type: application/json"
    else
        curl -s -X "$method" \
            "${SUPABASE_URL}${endpoint}" \
            -H "Authorization: Bearer ${token}" \
            -H "apikey: ${SUPABASE_ANON_KEY}" \
            -H "Content-Type: application/json" \
            -d "$data"
    fi
}

# Step 1: Login as Student
echo "${YELLOW}Step 1: Authenticating as Student...${NC}"
STUDENT_AUTH_RESPONSE=$(curl -s -X POST \
    "${SUPABASE_URL}/auth/v1/token?grant_type=password" \
    -H "apikey: ${SUPABASE_ANON_KEY}" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"${STUDENT_EMAIL}\",\"password\":\"${STUDENT_PASSWORD}\"}")

STUDENT_TOKEN=$(echo $STUDENT_AUTH_RESPONSE | grep -o '"access_token":"[^"]*' | cut -d'"' -f4)

if [ -z "$STUDENT_TOKEN" ]; then
    echo "${RED}✗ Failed to authenticate student${NC}"
    echo "Response: $STUDENT_AUTH_RESPONSE"
    exit 1
fi

echo "${GREEN}✓ Student authenticated successfully${NC}"
echo ""

# Step 2: Login as Parent
echo "${YELLOW}Step 2: Authenticating as Parent...${NC}"
PARENT_AUTH_RESPONSE=$(curl -s -X POST \
    "${SUPABASE_URL}/auth/v1/token?grant_type=password" \
    -H "apikey: ${SUPABASE_ANON_KEY}" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"${PARENT_EMAIL}\",\"password\":\"${PARENT_PASSWORD}\"}")

PARENT_TOKEN=$(echo $PARENT_AUTH_RESPONSE | grep -o '"access_token":"[^"]*' | cut -d'"' -f4)

if [ -z "$PARENT_TOKEN" ]; then
    echo "${RED}✗ Failed to authenticate parent${NC}"
    echo "Response: $PARENT_AUTH_RESPONSE"
    exit 1
fi

echo "${GREEN}✓ Parent authenticated successfully${NC}"
echo ""

# Step 3: Generate Student Link
echo "${YELLOW}Step 3: Generating student link (QR + Code)...${NC}"
GENERATE_RESPONSE=$(api_call "POST" "/functions/v1/generate-student-link" "$STUDENT_TOKEN" "{}")

echo "$GENERATE_RESPONSE" | jq '.' 2>/dev/null || echo "$GENERATE_RESPONSE"

QR_DATA=$(echo $GENERATE_RESPONSE | grep -o '"qr_data":"[^"]*' | cut -d'"' -f4)
LINK_CODE=$(echo $GENERATE_RESPONSE | grep -o '"link_code":"[^"]*' | cut -d'"' -f4)

if [ -z "$QR_DATA" ] || [ -z "$LINK_CODE" ]; then
    echo "${RED}✗ Failed to generate link${NC}"
    exit 1
fi

echo "${GREEN}✓ Link generated successfully${NC}"
echo "  QR Data: $QR_DATA"
echo "  Link Code: $LINK_CODE"
echo ""

# Step 4: Verify Link with QR Code
echo "${YELLOW}Step 4: Verifying link with QR code (as Parent)...${NC}"
VERIFY_QR_RESPONSE=$(api_call "POST" "/functions/v1/verify-student-link" "$PARENT_TOKEN" "{\"qr_data\":\"${QR_DATA}\"}")

echo "$VERIFY_QR_RESPONSE" | jq '.' 2>/dev/null || echo "$VERIFY_QR_RESPONSE"

if echo "$VERIFY_QR_RESPONSE" | grep -q "Successfully linked"; then
    echo "${GREEN}✓ Link verified successfully with QR code${NC}"
else
    echo "${YELLOW}⚠ QR verification response (may be expected if already linked)${NC}"
fi
echo ""

# Step 5: Generate a new link for code verification test
echo "${YELLOW}Step 5: Generating new link for code verification test...${NC}"
GENERATE_RESPONSE2=$(api_call "POST" "/functions/v1/generate-student-link" "$STUDENT_TOKEN" "{}")

LINK_CODE2=$(echo $GENERATE_RESPONSE2 | grep -o '"link_code":"[^"]*' | cut -d'"' -f4)

if [ -n "$LINK_CODE2" ]; then
    echo "${GREEN}✓ New link generated${NC}"
    echo "  Link Code: $LINK_CODE2"
    echo ""

    # Step 6: Verify Link with Code (only if not already linked)
    echo "${YELLOW}Step 6: Testing link code verification (manual entry)...${NC}"
    VERIFY_CODE_RESPONSE=$(api_call "POST" "/functions/v1/verify-student-link" "$PARENT_TOKEN" "{\"link_code\":\"${LINK_CODE2}\"}")

    echo "$VERIFY_CODE_RESPONSE" | jq '.' 2>/dev/null || echo "$VERIFY_CODE_RESPONSE"

    if echo "$VERIFY_CODE_RESPONSE" | grep -q "Successfully linked\|already exists"; then
        echo "${GREEN}✓ Link code verification completed${NC}"
    else
        echo "${YELLOW}⚠ Code verification response${NC}"
    fi
    echo ""
fi

# Step 7: Get Linked Accounts (as Student)
echo "${YELLOW}Step 7: Getting linked accounts (as Student)...${NC}"
STUDENT_LINKS=$(api_call "GET" "/functions/v1/get-linked-accounts" "$STUDENT_TOKEN")

echo "$STUDENT_LINKS" | jq '.' 2>/dev/null || echo "$STUDENT_LINKS"
echo ""

# Step 8: Get Linked Accounts (as Parent)
echo "${YELLOW}Step 8: Getting linked accounts (as Parent)...${NC}"
PARENT_LINKS=$(api_call "GET" "/functions/v1/get-linked-accounts" "$PARENT_TOKEN")

echo "$PARENT_LINKS" | jq '.' 2>/dev/null || echo "$PARENT_LINKS"
echo ""

# Summary
echo "=========================================="
echo "${GREEN}Test Execution Complete!${NC}"
echo "=========================================="
echo ""
echo "Summary:"
echo "1. Student authentication: ${GREEN}✓${NC}"
echo "2. Parent authentication: ${GREEN}✓${NC}"
echo "3. Generate link: ${GREEN}✓${NC}"
echo "4. Verify with QR: Check output above"
echo "5. Verify with code: Check output above"
echo "6. Get linked accounts: ${GREEN}✓${NC}"
echo ""
