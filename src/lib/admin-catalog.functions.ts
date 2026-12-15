import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { frameEditSchema, oldPostsCutoff } from "./admin-catalog";
async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || !data) throw new Error("Acesso exclusivo do administrador");
}
export const adminSaveCatalogFrame = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => frameEditSchema.parse(v)).handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing, error: readError } = await supabaseAdmin.from("frame_catalog").select("image_path").eq("key", data.key).maybeSingle();
    if (readError) throw readError;
    // Existing bundled artwork is reusable; new paths must be the admin's actual uploaded PNG.
    if (existing?.image_path !== data.image_path) {
      if (!data.image_path.startsWith(`${context.userId}/`) || !data.image_path.endsWith(".png")) throw new Error("Envie a imagem pelo catálogo de molduras");
      const { data: image, error } = await context.supabase.storage.from("media").download(data.image_path);
      if (error || !image || image.type !== "image/png" || image.size > 15 * 1024 * 1024) throw new Error("Imagem da moldura inválida");
    }
    const { error } = await supabaseAdmin.from("frame_catalog").upsert({ ...data, active: true });
    if (error) throw error;
    return { ok: true };
  });
export const adminRemoveCatalogFrame = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ key: z.string().min(1).max(80) }).parse(v)).handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("frame_catalog").update({ active: false }).eq("key", data.key);
    if (error) throw error;
    return { ok: true };
  });
export const adminOldPostsReport = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await assertAdmin(context);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { count, error } = await supabaseAdmin.from("posts").select("id", { count: "exact", head: true }).lt("created_at", oldPostsCutoff());
  if (error) throw error;
  return { count: count ?? 0 };
});
export const adminDeleteOldPosts = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await assertAdmin(context);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { deleteOldPosts } = await import("./cleanup.server");
  return deleteOldPosts(supabaseAdmin);
});
