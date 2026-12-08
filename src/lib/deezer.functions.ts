import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { deezerTrackSchema } from "./deezer";

export const searchDeezer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ query: z.string().trim().min(2).max(120) }).parse(input))
  .handler(async ({ data }) => {
    try {
      const response = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(data.query)}&limit=12`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("Deezer unavailable");
      const result = z.object({ data: z.array(deezerTrackSchema) }).parse(await response.json());
      return { tracks: result.data, error: null };
    } catch {
      return { tracks: [], error: "A Deezer está indisponível. Tente novamente." };
    }
  });

export const getDeezerTrack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.number().int().positive() }).parse(input))
  .handler(async ({ data }) => {
    try {
      const response = await fetch(`https://api.deezer.com/track/${data.id}`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) return null;
      return deezerTrackSchema.parse(await response.json());
    } catch { return null; }
  });
