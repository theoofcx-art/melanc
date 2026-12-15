import { z } from "zod";
export const frameEditSchema = z.object({
  key: z.string().min(1).max(80).regex(/^[a-z0-9_-]+$/),
  name: z.string().trim().min(1).max(60),
  rule: z.enum(["free", "invite", "winner", "followers", "views", "likes", "comments"]),
  threshold: z.number().int().min(0).max(100000000),
  image_path: z.string().min(1).max(400),
}).superRefine((v, ctx) => {
  if (["followers", "views", "likes", "comments"].includes(v.rule) && v.threshold < 1) ctx.addIssue({ code: "custom", path: ["threshold"], message: "A meta precisa ser pelo menos 1" });
});
export function oldPostsCutoff(now = Date.now()) { return new Date(now - 30 * 86400000).toISOString(); }
