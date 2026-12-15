import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// Opt-in: the caller creates known disposable frame keys and removes them afterwards.
// This suite reads only, checks the signed-in user's goals, and never changes profiles.
describe.runIf(process.env["FRAME_RULES_INTEGRATION"] === "1")("live frame rules", () => {
  async function unlocked() {
    const env = readFileSync(".env", "utf8");
    const setting = (key: string) => { const value = env.match(new RegExp(`^${key}=["']?([^"'\\n]+)`, "m"))?.[1]; if (!value) throw new Error("Missing configuration"); return value; };
    const session = JSON.parse(readFileSync(join(homedir(), ".cache/lovable-auth/session.json"), "utf8"));
    const response = await fetch(`${setting("VITE_SUPABASE_URL")}/rest/v1/rpc/my_unlocked_frames`, { method: "POST", headers: { apikey: setting("VITE_SUPABASE_PUBLISHABLE_KEY"), Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" }, body: "{}" });
    expect(response.status).toBe(200); return await response.json() as string[];
  }
  it.each(["followers", "views", "likes", "comments"])("unlocks %s at the exact goal, but not one above", async rule => {
    const keys = await unlocked();
    const prefix = process.env["FRAME_TEST_PREFIX"];
    if (!prefix) throw new Error("Provide known disposable frame fixture keys");
    expect(keys).toContain(`${prefix}_${rule}_pass`);
    expect(keys).not.toContain(`${prefix}_${rule}_fail`);
  });
});
