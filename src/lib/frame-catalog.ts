import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/auth";
import type { Database } from "@/integrations/supabase/types";
export type CatalogFrame = Database["public"]["Tables"]["frame_catalog"]["Row"];
export const FRAME_RULES = { free: "Gratuita", invite: "Convite / presente do admin", winner: "Vencedor do Mels", followers: "Seguidores", views: "Visualizações", likes: "Curtidas", comments: "Comentários" } as const;
export function frameRequirement(f: CatalogFrame) {
  if (["free", "invite", "winner"].includes(f.rule)) return FRAME_RULES[f.rule as keyof typeof FRAME_RULES];
  return `${f.rule === "followers" ? "Chegue a" : "1 publicação com"} ${f.threshold} ${FRAME_RULES[f.rule as keyof typeof FRAME_RULES].toLowerCase()}`;
}
export function useFrameCatalog(includeInactive = false) {
  const { user } = useSession();
  return useQuery({ queryKey: ["frame-catalog", user?.id, includeInactive], enabled: !!user, staleTime: 30000,
    queryFn: async () => {
      const rows: CatalogFrame[] = [];
      for (;;) {
        let query = supabase.from("frame_catalog").select("*").order("created_at").order("key").range(rows.length, rows.length + 99);
        if (!includeInactive) query = query.eq("active", true);
        const { data, error } = await query;
        if (error) throw error;
        if (!data?.length) break;
        rows.push(...data);
      }
      return rows;
    },
  });
}
