import { z } from "zod";

// The client can submit a question and reference a real server-generated reply,
// but cannot supply assistant turns or substitute another account's history.
export const wypRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(8000),
  replyId: z.string().uuid().optional(),
}).strict();

export const wypHistorySchema = z.array(z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().max(100000),
}).strict()).max(60);