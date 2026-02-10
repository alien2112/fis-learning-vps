-- Migration: Add 'groq' to ai_provider enum
-- Created: 2026-02-03
-- Purpose: Fix "invalid input value for enum ai_provider: 'groq'" error

-- Add 'groq' value to ai_provider enum
ALTER TYPE ai_provider ADD VALUE IF NOT EXISTS 'groq';
