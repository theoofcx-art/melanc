import { z } from "zod";

export const deezerTrackSchema = z.object({
  id: z.number().int().positive(), title: z.string(),
  artist: z.object({ name: z.string() }), preview: z.string(),
});
export type DeezerTrack = z.infer<typeof deezerTrackSchema>;
export function deezerTrackId(url: string | null | undefined): number | null {
  const match = url?.match(/^https:\/\/(?:www\.)?deezer\.com\/(?:[a-z]{2}\/)?track\/(\d+)\/?$/);
  const id = Number(match?.[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
export function deezerTrackUrl(id: number): string {
  return `https://www.deezer.com/track/${id}`;
}
