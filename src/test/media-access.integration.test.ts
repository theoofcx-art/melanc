import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Opt in after `lovable auth-session --json --self`; supply read-only fixtures.
// No accounts, attachments, or storage objects are created or deleted.
describe.runIf(process.env["MEDIA_ACCESS_INTEGRATION"] === "1")("live private media permissions", () => {
  function configuration() {
    const env = readFileSync(".env", "utf8");
    const setting = (key: string) => {
      const value = env.match(new RegExp(`^${key}=["']?([^"'\\n]+)`, "m"))?.[1];
      if (!value) throw new Error("Missing media test configuration");
      return value;
    };
    const session = JSON.parse(readFileSync(join(homedir(), ".cache/lovable-auth/session.json"), "utf8")) as { access_token?: string };
    if (!session.access_token) throw new Error("Obtain a test session before running media integration tests");
    return { url: setting("VITE_SUPABASE_URL"), key: setting("VITE_SUPABASE_PUBLISHABLE_KEY"), token: session.access_token };
  }

  async function sign(fixture: string, signedIn: boolean) {
    const path = process.env[fixture];
    if (!path) throw new Error("Supply the media test fixture paths");
    const { url, key, token } = configuration();
    const response = await fetch(`${url}/storage/v1/object/sign/media/${path.split("/").map(encodeURIComponent).join("/")}`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json", ...(signedIn ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ expiresIn: 300 }),
    });
    const data = await response.json() as { signedURL?: string; error?: string };
    return { allowed: response.ok && typeof data.signedURL === "string" && !data.error };
  }

  it("lets the uploader read an owned file", async () => {
    expect((await sign("MEDIA_OWN_PATH", true)).allowed).toBe(true);
  });
  it("preserves accessible shared profile media", async () => {
    expect((await sign("MEDIA_SHARED_PATH", true)).allowed).toBe(true);
  });
  it("denies another uploader's unattached file", async () => {
    expect((await sign("MEDIA_UNATTACHED_PATH", true)).allowed).toBe(false);
  });
  it("denies signing even shared files without a session", async () => {
    expect((await sign("MEDIA_SHARED_PATH", false)).allowed).toBe(false);
  });
});