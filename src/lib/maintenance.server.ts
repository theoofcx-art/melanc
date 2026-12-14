import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Page HTML stays reachable for the maintenance screen and administrative login.
// Application endpoints and server functions are checked independently of the UI.
export async function maintenanceRequestFailure(request: Request): Promise<Response | null> {
  const { data, error } = await supabaseAdmin.from("site_settings").select("maintenance_enabled").eq("id", true).single();
  if (error || !data) return Response.json({ error: "A Melan está temporariamente indisponível." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!data.maintenance_enabled) return null;
  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    const { data: auth, error: authError } = await supabaseAdmin.auth.getUser(authorization.slice(7));
    const user = auth.user;
    if (!authError && user?.email?.toLowerCase() === "theoofcx@gmail.com" && user.email_confirmed_at) {
      const { data: role, error: roleError } = await supabaseAdmin.from("user_roles").select("user_id").eq("user_id", user.id).eq("role", "admin").maybeSingle();
      if (!roleError && role) return null;
    }
  }
  return Response.json({ error: "A Melan está em manutenção. Voltamos em breve." }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
}