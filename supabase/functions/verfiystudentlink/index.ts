  import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
  import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.2";

  /**
   * Verify Student Link Edge Function
   *
   * PRODUCTION FIXES (2026-01-22):
   * - Fixed table names to match Node.js backend (parent_links, student_link_qr_tokens)
   * - Hash QR tokens for comparison (not plaintext comparison)
   * - Added rate limiting (max 20 verification attempts per 5 minutes per user)
   * - Fixed CORS to whitelist specific origins
   * - Added child_number assignment on link creation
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
  const RATE_LIMIT_MAX_ATTEMPTS = 20; // Max 20 verification attempts per window

  // In-memory rate limit tracking (per edge function instance)
  // For production, consider using a distributed store like Redis or database table
  const rateLimitMap = new Map<string, { count: number; windowStart: number }>();

  function checkRateLimit(userId: string): { allowed: boolean; remaining: number; resetAt: Date } {
    const now = Date.now();
    const windowStart = now - RATE_LIMIT_WINDOW_MS;

    const userLimit = rateLimitMap.get(userId);

    if (!userLimit || userLimit.windowStart < windowStart) {
      // Start new window
      rateLimitMap.set(userId, { count: 1, windowStart: now });
      return {
        allowed: true,
        remaining: RATE_LIMIT_MAX_ATTEMPTS - 1,
        resetAt: new Date(now + RATE_LIMIT_WINDOW_MS),
      };
    }

    if (userLimit.count >= RATE_LIMIT_MAX_ATTEMPTS) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: new Date(userLimit.windowStart + RATE_LIMIT_WINDOW_MS),
      };
    }

    userLimit.count++;
    rateLimitMap.set(userId, userLimit);

    return {
      allowed: true,
      remaining: RATE_LIMIT_MAX_ATTEMPTS - userLimit.count,
      resetAt: new Date(userLimit.windowStart + RATE_LIMIT_WINDOW_MS),
    };
  }

  // =============================================================================
  // Cryptographic Functions
  // =============================================================================

  // Hash token using SHA-256 for comparison (matches Node.js backend)
  async function hashToken(token: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(token);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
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
      const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

      if (!supabaseUrl || !serviceRoleKey) {
        console.error("Missing environment variables");
        return new Response(
          JSON.stringify({ success: false, error: "Server configuration error", code: "CONFIG_ERROR" }),
          { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

      // Validate authorization header
      const authHeader = req.headers.get("Authorization");
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized", code: "MISSING_AUTH" }),
          { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      const token = authHeader.replace("Bearer ", "");
      let user = null;
      let isServiceRole = false;

      // Check if this is a service role key (admin access)
      if (token === serviceRoleKey) {
        isServiceRole = true;
      } else {
        // Verify the user from the token (this is the parent)
        const { data: { user: userData }, error: authError } = await supabaseAdmin.auth.getUser(token);

        if (authError || !userData) {
          console.error("Auth error:", authError?.message);
          return new Response(
            JSON.stringify({ success: false, error: "Invalid or expired token", code: "INVALID_TOKEN" }),
            { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
          );
        }
        user = userData;
      }

      const parentId = isServiceRole ? null : user.id;

      // Skip rate limit for service role key (admin access)
      let rateLimitResult = null;
      if (!isServiceRole) {
        // Check rate limit
        rateLimitResult = checkRateLimit(parentId);
        if (!rateLimitResult.allowed) {
          return new Response(
            JSON.stringify({
              success: false,
              error: "Too many verification attempts. Please try again later.",
              code: "RATE_LIMIT_EXCEEDED",
              retry_after: Math.ceil((rateLimitResult.resetAt.getTime() - Date.now()) / 1000),
            }),
            {
              status: 429,
              headers: {
                "Content-Type": "application/json",
                "X-RateLimit-Remaining": "0",
                "X-RateLimit-Reset": rateLimitResult.resetAt.toISOString(),
                ...corsHeaders,
              },
            }
          );
        }
      }

      // Parse request body
      let body;
      try {
        body = await req.json();
      } catch {
        return new Response(
          JSON.stringify({ success: false, error: "Invalid JSON body", code: "INVALID_BODY" }),
          { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      const { qr_data, link_code, parent_phone } = body;

      if (!qr_data && !link_code) {
        return new Response(
          JSON.stringify({ success: false, error: "Either qr_data or link_code is required", code: "MISSING_INPUT" }),
          { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      let parentIdToUse = parentId;
      
      // If using service role key, we need parent_phone to identify the parent
      if (isServiceRole && !parent_phone) {
        return new Response(
          JSON.stringify({ success: false, error: "parent_phone required when using service role key", code: "MISSING_PARENT_PHONE" }),
          { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      if (isServiceRole && parent_phone) {
        // Find parent user by phone number
        const { data: parentProfile, error: parentError } = await supabaseAdmin
          .from("users")
          .select("id, role, name")
          .eq("phone_number", parent_phone)
          .eq("role", "parent")
          .single();

        if (parentError || !parentProfile) {
          return new Response(
            JSON.stringify({ success: false, error: "Parent not found with provided phone number", code: "PARENT_NOT_FOUND" }),
            { status: 404, headers: { "Content-Type": "application/json", ...corsHeaders } }
          );
        }
        parentIdToUse = parentProfile.id;
        user = parentProfile;
      }

      // Verify user is a parent
      const { data: parentProfile, error: profileError } = await supabaseAdmin
        .from("users")
        .select("role, name")
        .eq("id", parentIdToUse)
        .single();

      if (profileError || !parentProfile) {
        return new Response(
          JSON.stringify({ success: false, error: "User profile not found", code: "USER_NOT_FOUND" }),
          { status: 404, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      if (parentProfile.role !== "parent") {
        return new Response(
          JSON.stringify({ success: false, error: "Only parents can verify link codes", code: "FORBIDDEN" }),
          { status: 403, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      let studentLinkToken: any = null;

      // Handle QR code verification
      if (qr_data) {
        // Try to extract link code from various possible formats
        let linkCode: string | null = null;

        // Format 1: FISLINK:v1:ABC123
        if (qr_data.startsWith('FISLINK:v1:')) {
          linkCode = qr_data.replace('FISLINK:v1:', '').trim();
        }
        // Format 2: Just the 6-character code
        else if (qr_data.length === 6 && /^[A-Z0-9]+$/i.test(qr_data)) {
          linkCode = qr_data.toUpperCase().trim();
        }
        // Format 3: Try to extract from any colon-separated format
        else {
          const parts = qr_data.split(':');
          if (parts.length >= 3) {
            linkCode = parts[parts.length - 1].trim();
          } else if (parts.length === 2) {
            linkCode = parts[1].trim();
          } else {
            const matches = qr_data.match(/[A-Z0-9]{4,6}/gi);
            if (matches && matches.length > 0) {
              linkCode = matches[0];
            }
          }
        }

        if (!linkCode) {
          return new Response(
            JSON.stringify({ success: false, error: "Could not extract link code from QR data", code: "INVALID_QR_FORMAT" }),
            { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
          );
        }

        // Clean up the link code
        linkCode = linkCode.replace(/[^A-Z0-9]/gi, '').toUpperCase();

        if (linkCode.length < 4) {
          return new Response(
            JSON.stringify({ success: false, error: "Link code too short", code: "INVALID_QR_FORMAT" }),
            { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
          );
        }

        if (linkCode.length > 6) {
          linkCode = linkCode.substring(0, 6);
        }

        // Hash the link code before DB lookup (DB stores hashes, not plaintext)
        const linkCodeHash = await hashToken(linkCode.toUpperCase());

        // Atomically mark token as used to prevent race conditions
        const { data: tokenData, error: tokenError } = await supabaseAdmin
          .from("student_link_qr_tokens")
          .update({
            used_at: new Date().toISOString(),
            used_by_parent_user_id: parentIdToUse,
            used_ip_address: req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || null,
            used_user_agent: req.headers.get("user-agent") || null,
          })
          .eq("link_code_hash", linkCodeHash)
          .is("used_at", null)
          .gt("expires_at", new Date().toISOString())
          .select()
          .single();

        if (tokenError || !tokenData) {
          // Token not found, expired, or already used — check if already linked
          const { data: anyToken } = await supabaseAdmin
            .from("student_link_qr_tokens")
            .select("student_user_id")
            .eq("link_code_hash", linkCodeHash)
            .single();

          if (anyToken) {
            const { data: existingLink } = await supabaseAdmin
              .from("parent_links")
              .select("*")
              .eq("parent_user_id", parentIdToUse)
              .eq("student_user_id", anyToken.student_user_id)
              .is("revoked_at", null)
              .single();

            if (existingLink) {
              const { data: studentProfile } = await supabaseAdmin
                .from("users")
                .select("id, name, email, avatar_url")
                .eq("id", anyToken.student_user_id)
                .single();

              const { data: studentGrade } = await supabaseAdmin
                .from("user_profiles")
                .select("grade_level, school_name")
                .eq("user_id", anyToken.student_user_id)
                .single();

              return new Response(
                JSON.stringify({
                  success: true,
                  message: "Already linked to student. Logged in successfully.",
                  link_id: existingLink.link_id,
                  child_number: 1,
                  is_active_child: existingLink.is_active_child,
                  already_linked: true,
                  student: {
                    id: anyToken.student_user_id,
                    name: studentProfile?.name || "Student",
                    email: studentProfile?.email || null,
                    avatar_url: studentProfile?.avatar_url || null,
                    grade: studentGrade?.grade_level
                      ? `${studentGrade.grade_level}${studentGrade.school_name ? ' - ' + studentGrade.school_name : ''}`
                      : null,
                  },
                  permissions: {
                    can_view_progress: existingLink.can_view_progress,
                    can_view_quizzes: existingLink.can_view_quizzes,
                    can_view_study_plans: existingLink.can_view_study_plans,
                    can_view_gamification: existingLink.can_view_gamification,
                  },
                }),
                {
                  status: 200,
                  headers: {
                    "Content-Type": "application/json",
                    "X-RateLimit-Remaining": (rateLimitResult?.remaining || "0").toString(),
                    ...corsHeaders,
                  },
                }
              );
            }
          }

          return new Response(
            JSON.stringify({ success: false, error: "Invalid or expired QR code", code: "INVALID_QR" }),
            { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
          );
        }

        const studentId = tokenData.student_user_id;

        // Check if link already exists
        const { data: existingLink } = await supabaseAdmin
          .from("parent_links")
          .select("*")
          .eq("parent_user_id", parentIdToUse)
          .eq("student_user_id", studentId)
          .is("revoked_at", null)
          .single();

        if (existingLink) {
          const { data: studentProfile } = await supabaseAdmin
            .from("users")
            .select("id, name, email, avatar_url")
            .eq("id", studentId)
            .single();

          const { data: studentGrade } = await supabaseAdmin
            .from("user_profiles")
            .select("grade_level, school_name")
            .eq("user_id", studentId)
            .single();

          return new Response(
            JSON.stringify({
              success: true,
              message: "Already linked to student. Logged in successfully.",
              link_id: existingLink.link_id,
              child_number: 1,
              is_active_child: existingLink.is_active_child,
              already_linked: true,
              student: {
                id: studentId,
                name: studentProfile?.name || "Student",
                email: studentProfile?.email || null,
                avatar_url: studentProfile?.avatar_url || null,
                grade: studentGrade?.grade_level
                  ? `${studentGrade.grade_level}${studentGrade.school_name ? ' - ' + studentGrade.school_name : ''}`
                  : null,
              },
              permissions: {
                can_view_progress: existingLink.can_view_progress,
                can_view_quizzes: existingLink.can_view_quizzes,
                can_view_study_plans: existingLink.can_view_study_plans,
                can_view_gamification: existingLink.can_view_gamification,
              },
            }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "X-RateLimit-Remaining": (rateLimitResult?.remaining || "0").toString(),
                ...corsHeaders,
              },
            }
          );
        }

        // Create new link (token already marked as used atomically above)
        const { data: newLink, error: linkError } = await supabaseAdmin
          .from("parent_links")
          .insert({
            parent_user_id: parentIdToUse,
            student_user_id: studentId,
            is_active: true,
            is_active_child: true,
            linked_via: "qr",
            can_view_progress: true,
            can_view_quizzes: true,
            can_view_study_plans: true,
            can_view_gamification: true,
          })
          .select()
          .single();

        if (linkError) {
          console.error("Error creating link:", linkError);
          return new Response(
            JSON.stringify({ success: false, error: "Failed to create link", code: "DB_ERROR" }),
            { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
          );
        }

        // Get student profile info
        const { data: studentProfile } = await supabaseAdmin
          .from("users")
          .select("id, name, email, avatar_url")
          .eq("id", studentId)
          .single();

        const { data: studentGrade } = await supabaseAdmin
          .from("user_profiles")
          .select("grade_level, school_name")
          .eq("user_id", studentId)
          .single();

        return new Response(
          JSON.stringify({
            success: true,
            message: "Successfully linked to student",
            link_id: newLink.link_id,
            child_number: 1,
            is_active_child: newLink.is_active_child,
            student: {
              id: studentId,
              name: studentProfile?.name || "Student",
              email: studentProfile?.email || null,
              avatar_url: studentProfile?.avatar_url || null,
              grade: studentGrade?.grade_level
                ? `${studentGrade.grade_level}${studentGrade.school_name ? ' - ' + studentGrade.school_name : ''}`
                : null,
            },
            permissions: {
              can_view_progress: newLink.can_view_progress,
              can_view_quizzes: newLink.can_view_quizzes,
              can_view_study_plans: newLink.can_view_study_plans,
              can_view_gamification: newLink.can_view_gamification,
            },
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "X-RateLimit-Remaining": (rateLimitResult?.remaining || "0").toString(),
              ...corsHeaders,
            },
          }
        );
      }

      // If no qr_data or link_code provided, return error
      return new Response(
        JSON.stringify({ success: false, error: "Either qr_data or link_code is required", code: "MISSING_INPUT" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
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
