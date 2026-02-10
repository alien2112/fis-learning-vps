import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Missing environment variables");
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // Get the authorization header
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // Verify the user from the token
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const userId = user.id;

    // Get all links where user is parent
    const { data: asParent, error: parentError } = await supabaseAdmin
      .from("parent_student_links")
      .select(`
        id,
        student_id,
        linked_at,
        is_active,
        student:student_id (
          id,
          full_name,
          email,
          avatar_url
        )
      `)
      .eq("parent_id", userId)
      .eq("is_active", true);

    if (parentError) {
      console.error("Error fetching parent links:", parentError);
    }

    // Get all links where user is student
    const { data: asStudent, error: studentError } = await supabaseAdmin
      .from("parent_student_links")
      .select(`
        id,
        parent_id,
        linked_at,
        is_active,
        parent:parent_id (
          id,
          full_name,
          email,
          avatar_url
        )
      `)
      .eq("student_id", userId)
      .eq("is_active", true);

    if (studentError) {
      console.error("Error fetching student links:", studentError);
    }

    // Format the response
    const linkedStudents = asParent?.map((link: any) => ({
      link_id: link.id,
      user_id: link.student_id,
      name: link.student?.full_name || "Unknown",
      email: link.student?.email || null,
      avatar_url: link.student?.avatar_url || null,
      linked_at: link.linked_at,
      role: "student",
    })) || [];

    const linkedParents = asStudent?.map((link: any) => ({
      link_id: link.id,
      user_id: link.parent_id,
      name: link.parent?.full_name || "Unknown",
      email: link.parent?.email || null,
      avatar_url: link.parent?.avatar_url || null,
      linked_at: link.linked_at,
      role: "parent",
    })) || [];

    return new Response(
      JSON.stringify({
        linked_accounts: {
          students: linkedStudents,
          parents: linkedParents,
          total: linkedStudents.length + linkedParents.length,
        },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  } catch (error: any) {
    console.error("Error:", error.message || JSON.stringify(error));
    return new Response(
      JSON.stringify({ error: error.message || "Failed to get linked accounts" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
});
