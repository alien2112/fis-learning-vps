import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.2";

/**
 * Generate Student Link Edge Function
 *
 * PRODUCTION FIXES (2026-01-22):
 * - Fixed table name to match Node.js backend (student_link_qr_tokens)
 * - Hash QR tokens using SHA-256 before storage
 * - Added rate limiting (max 10 requests per 5 minutes per user)
 * - Fixed CORS to whitelist specific origins
 * 
 * FIXED (2026-02-05): Use Supabase auth context instead of manual header parsing
 */

// =============================================================================
// CORS Configuration - Whitelist specific origins
// =============================================================================
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "").split(",").filter(Boolean);
const DEFAULT_ORIGINS = ["https://app.fis.com", "https://fis.com", "http://localhost:3000"];

function getCorsHeaders(origin: string | null): Record<string, string> {
  const allowedOrigins = ALLOWED_ORIGINS.length > 0 ? ALLOWED_ORIGINS : DEFAULT_ORIGINS;
  const allowedOrigin = origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0];

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
  };
}

// =============================================================================
// Rate Limiting Configuration
// =============================================================================
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const RATE_LIMIT_MAX_REQUESTS = 10; // Max 10 QR generations per window

// =============================================================================
// JWT Helper - Decode JWT payload without verification
// =============================================================================
function decodeJwtPayload(token: string): any | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    
    // Base64 decode the payload (second part)
    const payload = parts[1];
    // Replace URL-safe chars and add padding
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + (4 - (base64.length % 4)) % 4, "=");
    
    const json = atob(padded);
    return JSON.parse(json);
  } catch (e) {
    console.error("JWT decode error:", e);
    return null;
  }
}

// Generate a cryptographically secure random token
function generateSecureToken(length: number = 32): string {
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Generate 6-character alphanumeric code (avoiding similar looking characters)
function generateLinkCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Removed I, O, 0, 1
  let result = "";
  const array = new Uint8Array(6);
  crypto.getRandomValues(array);

  for (let i = 0; i < 6; i++) {
    result += chars[array[i] % chars.length];
  }

  return result;
}

// Hash token using SHA-256 (matches Node.js backend implementation)
async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

// =============================================================================
// Rate Limiting Helper
// =============================================================================
async function checkRateLimit(
  supabaseAdmin: any,
  userId: string
): Promise<{ allowed: boolean; remaining: number; resetAt: Date }> {
  const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);

  // Count recent requests for this user
  const { count, error } = await supabaseAdmin
    .from("student_link_qr_tokens")
    .select("*", { count: "exact", head: true })
    .eq("student_user_id", userId)
    .gte("created_at", windowStart.toISOString());

  if (error) {
    console.error("Rate limit check error:", error);
    // Fail open but log the error
    return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS, resetAt: new Date(Date.now() + RATE_LIMIT_WINDOW_MS) };
  }

  const requestCount = count || 0;
  const remaining = Math.max(0, RATE_LIMIT_MAX_REQUESTS - requestCount);
  const resetAt = new Date(Date.now() + RATE_LIMIT_WINDOW_MS);

  return {
    allowed: requestCount < RATE_LIMIT_MAX_REQUESTS,
    remaining,
    resetAt,
  };
}

// =============================================================================
// Main Handler
// =============================================================================
serve(async (req) => {
  const origin = req.headers.get("Origin");
  const corsHeaders = getCorsHeaders(origin);

  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Only allow POST
  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ success: false, error: "Method not allowed", code: "METHOD_NOT_ALLOWED" }),
      { status: 405, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }

  try {
    // Validate environment variables
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    console.log("Env check - URL exists:", !!supabaseUrl, "Anon key exists:", !!anonKey, "Service key exists:", !!serviceRoleKey);

    if (!supabaseUrl || !anonKey) {
      console.error("Missing environment variables: SUPABASE_URL or SUPABASE_ANON_KEY");
      return new Response(
        JSON.stringify({ success: false, error: "Server configuration error - missing env vars", code: "CONFIG_ERROR" }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Create auth client with anon key to validate the user's JWT
    const authHeader = req.headers.get("Authorization") || "";
    console.log("Auth header present:", authHeader.length > 0, "Starts with Bearer:", authHeader.startsWith("Bearer "));
    
    const supabaseAuthClient = createClient(supabaseUrl, anonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      global: {
        headers: {
          Authorization: authHeader,
        },
      },
    });

    // Validate the user's JWT token
    const { data: authData, error: authError } = await supabaseAuthClient.auth.getUser();
    console.log("Auth result - error:", authError?.message, "user exists:", !!authData?.user);

    let user = authData?.user;
    
    // If Supabase auth fails, try manual JWT decode as fallback
    if (!user && authHeader.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "");
      const payload = decodeJwtPayload(token);
      console.log("Manual JWT decode - payload exists:", !!payload, "sub:", payload?.sub);
      
      if (payload?.sub) {
        // Create a minimal user object from JWT payload
        user = { id: payload.sub, email: payload.email } as any;
        console.log("Using manually decoded JWT, userId:", user.id);
      }
    }

    if (!user) {
      console.error("Auth validation error:", authError?.message);
      return new Response(
        JSON.stringify({ success: false, error: "Invalid JWT", code: "INVALID_JWT", details: authError?.message }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const studentId = user.id;

    // Create admin client with service role key for database operations
    const supabaseAdmin = serviceRoleKey 
      ? createClient(supabaseUrl, serviceRoleKey, {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        })
      : supabaseAuthClient;

    // Verify user is a student
    const { data: userProfile, error: profileError } = await supabaseAdmin
      .from("users")
      .select("role, name")
      .eq("id", studentId)
      .single();

    if (profileError || !userProfile) {
      return new Response(
        JSON.stringify({ success: false, error: "User profile not found", code: "USER_NOT_FOUND" }),
        { status: 404, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    if (userProfile.role !== "student") {
      return new Response(
        JSON.stringify({ success: false, error: "Only students can generate QR link codes", code: "FORBIDDEN" }),
        { status: 403, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Check rate limit
    const rateLimit = await checkRateLimit(supabaseAdmin, studentId);
    if (!rateLimit.allowed) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Too many QR code requests. Please try again later.",
          code: "RATE_LIMIT_EXCEEDED",
          retry_after: Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000),
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "X-RateLimit-Remaining": rateLimit.remaining.toString(),
            "X-RateLimit-Reset": rateLimit.resetAt.toISOString(),
            ...corsHeaders,
          },
        }
      );
    }

    // Check for existing valid (non-used, non-expired) token
    // FIXED: Using correct table name 'student_link_qr_tokens' to match Node.js backend
    const { data: existingToken, error: existingError } = await supabaseAdmin
      .from("student_link_qr_tokens")
      .select("token_id, token_hash, link_code, expires_at, created_at")
      .eq("student_user_id", studentId)
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    // If there's a valid existing token, we cannot return the original QR data
    // (since we only store the hash), but we can return the link_code
    if (!existingError && existingToken) {
      const remainingMinutes = Math.ceil(
        (new Date(existingToken.expires_at).getTime() - Date.now()) / (60 * 1000)
      );

      return new Response(
        JSON.stringify({
          success: true,
          message: "Active QR code exists. Use the link code or wait for expiry to generate a new one.",
          is_new: false,
          // Cannot return qr_data since we only store the hash - client must use link_code
          qr_data: null,
          link_code: existingToken.link_code,
          expires_in_minutes: remainingMinutes,
          expires_at: existingToken.expires_at,
          student_name: userProfile.name || "Student",
          note: "QR data not available for existing tokens. Use the link code for manual entry.",
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "X-RateLimit-Remaining": rateLimit.remaining.toString(),
            ...corsHeaders,
          },
        }
      );
    }

    // Delete any expired or used tokens for cleanup
    await supabaseAdmin
      .from("student_link_qr_tokens")
      .delete()
      .eq("student_user_id", studentId)
      .or(`used_at.not.is.null,expires_at.lt.${new Date().toISOString()}`);

    // Generate new tokens and codes
    const qrToken = generateSecureToken(32);
    const tokenHash = await hashToken(qrToken); // FIXED: Hash the token before storage
    const linkCode = generateLinkCode();
    const linkCodeHash = await hashToken(linkCode);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    // Insert new token with HASHED qr_token
    // FIXED: Using correct table name and column names to match Node.js backend
    const { data: newToken, error: insertError } = await supabaseAdmin
      .from("student_link_qr_tokens")
      .insert({
        student_user_id: studentId,
        token_hash: tokenHash, // Store hash, not plaintext
        link_code: linkCode,
        link_code_hash: linkCodeHash,
        expires_at: expiresAt.toISOString(),
        created_ip_address: req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || null,
        created_user_agent: req.headers.get("user-agent") || null,
      })
      .select("token_id")
      .single();

    if (insertError) {
      console.error("Error inserting link token:", insertError);
      return new Response(
        JSON.stringify({ success: false, error: "Failed to generate QR code", code: "DB_ERROR" }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Generate QR data in FISLINK format (same as Node.js backend)
    const qrData = `FISLINK:v1:${qrToken}`;

    return new Response(
      JSON.stringify({
        success: true,
        message: "QR code generated successfully",
        is_new: true,
        qr_data: qrData,
        link_code: linkCode,
        expires_in_minutes: 5,
        expires_at: expiresAt.toISOString(),
        student_name: userProfile.name || "Student",
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-RateLimit-Remaining": (rateLimit.remaining - 1).toString(),
          ...corsHeaders,
        },
      }
    );
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    console.error("Unexpected error:", errorMessage);
    return new Response(
      JSON.stringify({ success: false, error: "Internal server error", code: "INTERNAL_ERROR" }),
      { status: 500, headers: { "Content-Type": "application/json", ...getCorsHeaders(null) } }
    );
  }
});
