import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.2";

/**
 * Get Linked Accounts Edge Function
 *
 * PRODUCTION FIXES (2026-01-22):
 * - Fixed table name to match Node.js backend (parent_links)
 * - Fixed N+1 query problem with batch queries
 * - Added rate limiting
 * - Fixed CORS to whitelist specific origins
 * - Added child_number to response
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
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Max-Age": "86400",
  };
}

// =============================================================================
// Rate Limiting Configuration
// =============================================================================
const RATE_LIMIT_WINDOW_MS = 1 * 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 30; // Max 30 requests per minute

const rateLimitMap = new Map<string, { count: number; windowStart: number }>();

function checkRateLimit(userId: string): { allowed: boolean; remaining: number; resetAt: Date } {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  const userLimit = rateLimitMap.get(userId);

  if (!userLimit || userLimit.windowStart < windowStart) {
    rateLimitMap.set(userId, { count: 1, windowStart: now });
    return {
      allowed: true,
      remaining: RATE_LIMIT_MAX_REQUESTS - 1,
      resetAt: new Date(now + RATE_LIMIT_WINDOW_MS),
    };
  }

  if (userLimit.count >= RATE_LIMIT_MAX_REQUESTS) {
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
    remaining: RATE_LIMIT_MAX_REQUESTS - userLimit.count,
    resetAt: new Date(userLimit.windowStart + RATE_LIMIT_WINDOW_MS),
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

  // Only allow GET
  if (req.method !== "GET") {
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

    // Verify the user from the token
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      console.error("Auth error:", authError?.message);
      return new Response(
        JSON.stringify({ success: false, error: "Invalid or expired token", code: "INVALID_TOKEN" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const userId = user.id;

    // Check rate limit
    const rateLimit = checkRateLimit(userId);
    if (!rateLimit.allowed) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Too many requests. Please try again later.",
          code: "RATE_LIMIT_EXCEEDED",
          retry_after: Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000),
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": rateLimit.resetAt.toISOString(),
            ...corsHeaders,
          },
        }
      );
    }

    // Get user role
    const { data: userProfile, error: profileError } = await supabaseAdmin
      .from("users")
      .select("role, name")
      .eq("id", userId)
      .single();

    if (profileError || !userProfile) {
      return new Response(
        JSON.stringify({ success: false, error: "User profile not found", code: "USER_NOT_FOUND" }),
        { status: 404, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // FIXED: Using correct table name 'parent_links' to match Node.js backend
    // Get all links where user is parent
    const { data: asParent, error: parentError } = await supabaseAdmin
      .from("parent_links")
      .select("link_id, student_user_id, is_active_child, created_at, linked_via, can_view_progress, can_view_quizzes, can_view_study_plans, can_view_gamification")
      .eq("parent_user_id", userId)
      .eq("is_active", true)
      .is("revoked_at", null)
      .order("created_at", { ascending: true });

    if (parentError) {
      console.error("Error fetching parent links:", parentError);
    }

    // FIXED: N+1 Query Problem - Batch fetch all student data
    const linkedStudents: any[] = [];
    const parentLinks = asParent || [];

    if (parentLinks.length > 0) {
      const studentIds = parentLinks.map(link => link.student_user_id);

      // Batch fetch all student profiles
      const { data: studentProfiles } = await supabaseAdmin
        .from("users")
        .select("id, name, email, avatar_url")
        .in("id", studentIds);

      // Batch fetch all grade data
      const { data: gradeData } = await supabaseAdmin
        .from("user_profiles")
        .select("user_id, grade_level, school_name")
        .in("user_id", studentIds);

      // Batch fetch all streak data
      const { data: streakData } = await supabaseAdmin
        .from("user_streaks")
        .select("user_id, last_activity_date, current_streak")
        .in("user_id", studentIds);

      // Create lookup maps
      const profileMap = new Map((studentProfiles || []).map(p => [p.id, p]));
      const gradeMap = new Map((gradeData || []).map(g => [g.user_id, g]));
      const streakMap = new Map((streakData || []).map(s => [s.user_id, s]));

      const today = new Date().toISOString().split('T')[0];

      // Build enriched student list
      let childNumber = 0;
      for (const link of parentLinks) {
        childNumber++;
        const studentId = link.student_user_id;
        const profile = profileMap.get(studentId);
        const grade = gradeMap.get(studentId);
        const streak = streakMap.get(studentId);

        const lastActivity = streak?.last_activity_date;
        const isActiveToday = lastActivity && lastActivity.split('T')[0] === today;

        linkedStudents.push({
          link_id: link.link_id,
          child_number: childNumber,
          user_id: studentId,
          name: profile?.name || "Unknown",
          email: profile?.email || null,
          avatar_url: profile?.avatar_url || null,
          grade: grade?.grade_level
            ? `${grade.grade_level}${grade.school_name ? ' - ' + grade.school_name : ''}`
            : null,
          linked_at: link.created_at,
          linked_via: link.linked_via,
          is_active_child: link.is_active_child,
          is_active_today: isActiveToday,
          last_activity: lastActivity || null,
          current_streak: streak?.current_streak || 0,
          permissions: {
            can_view_progress: link.can_view_progress,
            can_view_quizzes: link.can_view_quizzes,
            can_view_study_plans: link.can_view_study_plans,
            can_view_gamification: link.can_view_gamification,
          },
          role: "student",
        });
      }
    }

    // Get all links where user is student
    const { data: asStudent, error: studentError } = await supabaseAdmin
      .from("parent_links")
      .select("link_id, parent_user_id, created_at, linked_via")
      .eq("student_user_id", userId)
      .eq("is_active", true)
      .is("revoked_at", null);

    if (studentError) {
      console.error("Error fetching student links:", studentError);
    }

    // FIXED: N+1 Query Problem - Batch fetch all parent data
    const linkedParents: any[] = [];
    const studentLinks = asStudent || [];

    if (studentLinks.length > 0) {
      const parentIds = studentLinks.map(link => link.parent_user_id);

      // Batch fetch all parent profiles
      const { data: parentProfiles } = await supabaseAdmin
        .from("users")
        .select("id, name, email, avatar_url")
        .in("id", parentIds);

      const parentProfileMap = new Map((parentProfiles || []).map(p => [p.id, p]));

      for (const link of studentLinks) {
        const parentId = link.parent_user_id;
        const profile = parentProfileMap.get(parentId);

        linkedParents.push({
          link_id: link.link_id,
          user_id: parentId,
          name: profile?.name || "Unknown",
          email: profile?.email || null,
          avatar_url: profile?.avatar_url || null,
          linked_at: link.created_at,
          linked_via: link.linked_via,
          role: "parent",
        });
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        user_role: userProfile.role,
        linked_accounts: {
          students: linkedStudents,
          parents: linkedParents,
          total_children: linkedStudents.length,
          total_parents: linkedParents.length,
          total: linkedStudents.length + linkedParents.length,
          active_child: linkedStudents.find(s => s.is_active_child) || null,
        },
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-RateLimit-Remaining": rateLimit.remaining.toString(),
          // Add cache control for performance
          "Cache-Control": "private, max-age=30",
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
