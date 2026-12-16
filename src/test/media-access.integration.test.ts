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

  function fixturePath(fixture: string) {
    const path = process.env[fixture];
    if (!path) throw new Error("Supply the media test fixture paths");
    return path;
  }

  async function sign(fixture: string, signedIn: boolean) {
    const path = fixturePath(fixture);
    const { url, key, token } = configuration();
    const response = await fetch(`${url}/storage/v1/object/sign/media/${path.split("/").map(encodeURIComponent).join("/")}`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json", ...(signedIn ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ expiresIn: 300 }),
    });
    const data = await response.json() as { signedURL?: string; error?: string };
    return { allowed: response.ok && typeof data.signedURL === "string" && !data.error };
  }

  async function sharedPermission(fixture: string, signedIn: boolean) {
    const { url, key, token } = configuration();
    const response = await fetch(`${url}/rest/v1/rpc/can_read_shared_media`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json", ...(signedIn ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ _path: fixturePath(fixture) }),
    });
    return response.ok && (await response.json()) === true;
  }

  it("lets the uploader sign an owned file directly", async () => {
    expect((await sign("MEDIA_OWN_PATH", true)).allowed).toBe(true);
  });
  it("denies direct signing of another uploader's shared file", async () => {
    expect((await sign("MEDIA_SHARED_PATH", true)).allowed).toBe(false);
  });
  it("allows server-mediated access to an RLS-visible shared attachment", async () => {
    expect(await sharedPermission("MEDIA_SHARED_PATH", true)).toBe(true);
  });
  it("denies another uploader's unattached file directly and through the permission check", async () => {
    expect((await sign("MEDIA_UNATTACHED_PATH", true)).allowed).toBe(false);
    expect(await sharedPermission("MEDIA_UNATTACHED_PATH", true)).toBe(false);
  });
  it("denies direct and server-mediated shared access without a session", async () => {
    expect((await sign("MEDIA_SHARED_PATH", false)).allowed).toBe(false);
    expect(await sharedPermission("MEDIA_SHARED_PATH", false)).toBe(false);
  });
});
