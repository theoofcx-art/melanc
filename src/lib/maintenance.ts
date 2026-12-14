import { supabase } from "@/integrations/supabase/client";

export const MAINTENANCE_KEY = ["site-maintenance"] as const;
export const MAINTENANCE_ADMIN_EMAIL = "theoofcx@gmail.com";

export async function readMaintenanceStatus() {
  const { data, error } = await supabase.from("site_settings").select("maintenance_enabled").eq("id", true).single();
  if (error || !data) throw new Error("Não foi possível verificar a disponibilidade da Melan.");
  return data.maintenance_enabled;
}