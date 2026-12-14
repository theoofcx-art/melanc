import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteInactiveAccounts, INACTIVE_DAYS } from "./cleanup.server";

const now = new Date("2026-12-14T03:40:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86400000).toISOString();

function mockAdmin() {
  const deleteUser = vi.fn().mockResolvedValue({ error: null });
  const remove = vi.fn().mockResolvedValue({ error: null });
  const list = vi.fn().mockResolvedValue({ data: [{ id: "file", name: "photo.webp", metadata: { size: 10 }, created_at: daysAgo(40) }] });
  const roles = vi.fn().mockResolvedValue({ data: [{ user_id: "admin" }], error: null });
  const admin = {
    from: vi.fn(() => ({ select: () => ({ eq: roles }) })),
    storage: { from: vi.fn(() => ({ list, remove })) },
    auth: { admin: {
      deleteUser,
      listUsers: vi.fn().mockResolvedValue({ data: { users: [
        { id: "old", created_at: daysAgo(60), last_sign_in_at: daysAgo(31) },
        { id: "boundary", created_at: daysAgo(60), last_sign_in_at: daysAgo(30) },
        { id: "recent", created_at: daysAgo(60), last_sign_in_at: daysAgo(14) },
        { id: "admin", created_at: daysAgo(100), last_sign_in_at: daysAgo(90) },
      ] }, error: null }),
    } },
  };
  return { admin, deleteUser, remove, roles };
}

afterEach(() => vi.useRealTimers());

describe("inactive account cleanup", () => {
  it("deletes only accounts inactive for more than 30 days, preserving admins", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const { admin, deleteUser, remove } = mockAdmin();
    expect(INACTIVE_DAYS).toBe(30);
    expect(await deleteInactiveAccounts(admin)).toEqual({ deletedUsers: 1 });
    expect(deleteUser.mock.calls).toEqual([["old"]]);
    expect(remove).toHaveBeenCalledWith(["old/photo.webp"]);
    expect(admin.from).toHaveBeenCalledTimes(1);
    expect(admin.from).toHaveBeenCalledWith("user_roles");
  });

  it("does not delete accounts when admin protections cannot be read", async () => {
    const { admin, roles, deleteUser, remove } = mockAdmin();
    roles.mockResolvedValue({ data: null, error: { message: "Unavailable" } });
    await expect(deleteInactiveAccounts(admin)).rejects.toThrow("Unavailable");
    expect(deleteUser).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});