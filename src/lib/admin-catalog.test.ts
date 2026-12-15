import { describe, it, expect, vi } from "vitest";
import { frameEditSchema, oldPostsCutoff } from "./admin-catalog";
import { deleteOldPosts } from "./cleanup.server";
const base = { key: "nuvem", name: "Nuvem", image_path: "owner/frame.png", threshold: 50 };
describe("catalog goals", () => {
  it.each(["followers", "views", "likes", "comments"])("allows an admin's positive %s goal but not a zero goal", rule => {
    expect(frameEditSchema.parse({ ...base, rule }).threshold).toBe(50);
    expect(frameEditSchema.safeParse({ ...base, rule, threshold: 0 }).success).toBe(false);
  });
  it("accepts a free frame without a goal", () => expect(frameEditSchema.parse({ ...base, rule: "free", threshold: 0 }).rule).toBe("free"));
});
describe("separate old post cleanup", () => {
  it("uses a strict 30 day boundary, deletes all post kinds and never accounts", async () => {
    const now = new Date("2026-12-15T01:02:00Z").getTime(), cutoff = "2026-11-15T01:02:00.000Z";
    expect(oldPostsCutoff(now)).toBe(cutoff);
    const limit = vi.fn().mockResolvedValueOnce({ data: [{ id: "text", media_urls: [] }, { id: "poll", media_urls: [] }], error: null }).mockResolvedValueOnce({ data: [], error: null });
    const lt = vi.fn();
    const selectDeleted = vi.fn().mockResolvedValue({ data: [{ id: "text" }, { id: "poll" }], error: null });
    const order2 = { limit }; const order1 = { order: () => order2 };
    lt.mockReturnValue({ order: () => order1, select: selectDeleted });
    const inIds = vi.fn(() => ({ lt }));
    const admin = { from: vi.fn(() => ({ select: () => ({ lt }), delete: () => ({ in: inIds }) })), auth: { admin: { deleteUser: vi.fn() } } };
    expect(await deleteOldPosts(admin, now)).toEqual({ deletedPosts: 2, deletedFiles: 0 });
    expect(lt.mock.calls.every(([field, boundary]) => field === "created_at" && boundary === cutoff)).toBe(true);
    expect(inIds).toHaveBeenCalledWith("id", ["text", "poll"]);
    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled();
  });
  it("stops and reports a read error without deleting anything", async () => {
    const del = vi.fn();
    const admin = { from: () => ({ delete: del, select: () => ({ lt: () => ({ order: () => ({ order: () => ({ limit: async () => ({ data: null, error: { message: "Offline" } }) }) }) }) }) }) };
    await expect(deleteOldPosts(admin)).rejects.toThrow("Offline"); expect(del).not.toHaveBeenCalled();
  });
});
describe("shared attachment cleanup", () => {
  it("preserves an attachment still referenced elsewhere and removes only the unshared one", async () => {
    const limit = vi.fn().mockResolvedValueOnce({ data: [{ id: "old", media_urls: ["owner/shared.png", "owner/unused.png"] }], error: null }).mockResolvedValueOnce({ data: [], error: null });
    const selectDeleted = vi.fn().mockResolvedValue({ data: [{ id: "old" }], error: null });
    const lt = vi.fn(() => ({ order: () => ({ order: () => ({ limit }) }), select: selectDeleted }));
    const remove = vi.fn().mockResolvedValue({ error: null });
    const admin = { from: () => ({ select: () => ({ lt }), delete: () => ({ in: () => ({ lt }) }) }), rpc: vi.fn().mockResolvedValue({ data: ["owner/shared.png"], error: null }), storage: { from: () => ({ remove }) } };
    expect(await deleteOldPosts(admin)).toEqual({ deletedPosts: 1, deletedFiles: 1 });
    expect(remove).toHaveBeenCalledWith(["owner/unused.png"]);
    expect(admin.rpc).toHaveBeenCalledWith("referenced_media_paths", { _paths: ["owner/shared.png", "owner/unused.png"] });
  });
});
