import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MEDIA_URL_SECONDS } from "./media-config";

const sharedMediaSchema = z.object({
  path: z.string().min(1).max(1024).refine(
    (path) => !path.startsWith("/") && !path.includes("..") && !path.includes("\\") && !/^(https?:|data:|blob:)/.test(path),
    "Caminho de mídia inválido",
  ),
});

export const getSharedMediaUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => sharedMediaSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed, error: accessError } = await context.supabase.rpc("can_read_shared_media", { _path: data.path });
    if (accessError || !allowed) throw new Error("Você não tem acesso a esta mídia");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error } = await supabaseAdmin.storage.from("media").createSignedUrl(data.path, MEDIA_URL_SECONDS);
    if (error || !signed.signedUrl) throw new Error("Não foi possível abrir esta mídia");
    return { url: signed.signedUrl };
  });
