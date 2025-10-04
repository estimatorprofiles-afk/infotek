import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const { username, password, isAdmin = false, accountDuration, domainIds = [], adminDomainIds = [], createdBy } = await req.json();

    if (!username || !password) {
      return new Response(
        JSON.stringify({ error: "Username and password are required" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    if (password.length < 6) {
      return new Response(
        JSON.stringify({ error: "Password must be at least 6 characters" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const email = `${username}@local.app`;

    const { data: authData, error: signUpError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        username,
      },
    });

    if (signUpError) {
      return new Response(
        JSON.stringify({ error: signUpError.message }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    if (authData.user) {
      await new Promise((resolve) => setTimeout(resolve, 500));

      const calculateExpiration = (duration: string) => {
        const now = new Date();
        switch (duration) {
          case 'trial':
            return new Date(now.getTime() + 60 * 60 * 1000).toISOString();
          case '1month':
            return new Date(now.setMonth(now.getMonth() + 1)).toISOString();
          case '3months':
            return new Date(now.setMonth(now.getMonth() + 3)).toISOString();
          case '6months':
            return new Date(now.setMonth(now.getMonth() + 6)).toISOString();
          case '12months':
            return new Date(now.setMonth(now.getMonth() + 12)).toISOString();
          default:
            return new Date(now.getTime() + 60 * 60 * 1000).toISOString();
        }
      };

      const updateData: any = {
        created_by: createdBy,
      };

      if (isAdmin) {
        updateData.is_admin = true;
        updateData.account_expires_at = null;
      } else {
        updateData.account_expires_at = calculateExpiration(accountDuration || 'trial');
      }

      const { error: updateError } = await supabase
        .from("profiles")
        .update(updateData)
        .eq("id", authData.user.id);

      if (updateError) {
        return new Response(
          JSON.stringify({ error: `User created but failed to update profile: ${updateError.message}` }),
          {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      if (domainIds.length > 0) {
        const domainAssignments = domainIds.map((domainId: string) => ({
          user_id: authData.user.id,
          domain_id: domainId,
        }));

        const { error: domainError } = await supabase
          .from("user_domains")
          .insert(domainAssignments);

        if (domainError) {
          return new Response(
            JSON.stringify({ error: `User created but failed to assign domains: ${domainError.message}` }),
            {
              status: 500,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            }
          );
        }
      }

      if (isAdmin && adminDomainIds.length > 0) {
        const adminDomainAssignments = adminDomainIds.map((domainId: string) => ({
          admin_id: authData.user.id,
          domain_id: domainId,
        }));

        const { error: adminDomainError } = await supabase
          .from("admin_domains")
          .insert(adminDomainAssignments);

        if (adminDomainError) {
          return new Response(
            JSON.stringify({ error: `Admin created but failed to assign admin domains: ${adminDomainError.message}` }),
            {
              status: 500,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            }
          );
        }
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        user: {
          id: authData.user?.id,
          username,
        },
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message || "An unexpected error occurred" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});