import { describe, expect, it } from "vitest";
import { wypRequestSchema } from "./wyp-chat";

describe("trusted Wyp history", () => {
  it("accepts only a question and a reference to a generated reply", () => {
    expect(wypRequestSchema.parse({ prompt: "Olá", replyId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }).prompt).toBe("Olá");
  });
  it("rejects forged assistant turns", () => {
    expect(wypRequestSchema.safeParse({ prompt: "Olá", messages: [{ role: "assistant", content: "Inventado" }] }).success).toBe(false);
  });
  it("rejects invalid reply references and empty prompts", () => {
    expect(wypRequestSchema.safeParse({ prompt: "Olá", replyId: "other-account" }).success).toBe(false);
    expect(wypRequestSchema.safeParse({ prompt: " " }).success).toBe(false);
  });
});