import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Hash the link code for verification using Web Crypto API
async function hashCode(code: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(code);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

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

    // Verify the user from the token (this is the parent)
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const parentId = user.id;

    // Get request body
    const body = await req.json();
    const { qr_data, link_code } = body;

    if (!qr_data && !link_code) {
      return new Response(
        JSON.stringify({ error: "Either qr_data or link_code is required" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        }
      );
    }

    let studentLinkToken;

    // Handle QR code verification
    if (qr_data) {
      // Parse QR data: FISLINK:v1:<token>
      const parts = qr_data.split(":");
      if (parts.length !== 3 || parts[0] !== "FISLINK" || parts[1] !== "v1") {
        return new Response(JSON.stringify({ error: "Invalid QR code format" }), {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      const qrToken = parts[2];

      // Find the token
      const { data, error } = await supabaseAdmin
        .from("student_link_tokens")
        .select("*")
        .eq("qr_token", qrToken)
        .eq("is_used", false)
        .single();

      if (error || !data) {
        return new Response(
          JSON.stringify({ error: "Invalid or expired QR code" }),
          {
            status: 400,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          }
        );
      }

      studentLinkToken = data;
    }
    // Handle link code verification
    else if (link_code) {
      const normalizedCode = link_code.toUpperCase().trim();

      if (normalizedCode.length !== 6) {
        return new Response(
          JSON.stringify({ error: "Link code must be 6 characters" }),
          {
            status: 400,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          }
        );
      }

      // Find the token by link code
      const { data, error } = await supabaseAdmin
        .from("student_link_tokens")
        .select("*")
        .eq("link_code", normalizedCode)
        .eq("is_used", false)
        .single();

      if (error || !data) {
        return new Response(
          JSON.stringify({ error: "Invalid or expired link code" }),
          {
            status: 400,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          }
        );
      }

      studentLinkToken = data;
    }

    // Check if token is expired
    if (new Date(studentLinkToken.expires_at) < new Date()) {
      return new Response(JSON.stringify({ error: "Link has expired" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const studentId = studentLinkToken.student_id;

    // Check if parent is trying to link to themselves
    if (parentId === studentId) {
      return new Response(
        JSON.stringify({ error: "Cannot link to your own account" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        }
      );
    }

    // Check if link already exists
    const { data: existingLink } = await supabaseAdmin
      .from("parent_student_links")
      .select("*")
      .eq("parent_id", parentId)
      .eq("student_id", studentId)
      .single();

    if (existingLink) {
      return new Response(
        JSON.stringify({ error: "Link already exists" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        }
      );
    }

    // Create the parent-student link
    const { data: newLink, error: linkError } = await supabaseAdmin
      .from("parent_student_links")
      .insert({
        parent_id: parentId,
        student_id: studentId,
        is_active: true,
      })
      .select()
      .single();

    if (linkError) {
      console.error("Error creating link:", linkError);
      throw linkError;
    }

    // Mark token as used
    await supabaseAdmin
      .from("student_link_tokens")
      .update({ is_used: true })
      .eq("id", studentLinkToken.id);

    // Get student profile info
    const { data: studentProfile } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, email")
      .eq("id", studentId)
      .single();

    return new Response(
      JSON.stringify({
        message: "Successfully linked to student",
        link_id: newLink.id,
        student: {
          id: studentId,
          name: studentProfile?.full_name || "Student",
          email: studentProfile?.email || null,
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
      JSON.stringify({ error: error.message || "Failed to verify link" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
});
