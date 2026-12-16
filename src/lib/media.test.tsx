import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MEDIA_REFRESH_MS, MEDIA_URL_SECONDS, useMediaUrl } from "./media";

const mocks = vi.hoisted(() => ({
  sign: vi.fn().mockResolvedValue({ data: { signedUrl: "https://example.test/short-lived" }, error: null }),
  shared: vi.fn().mockResolvedValue({ url: "https://example.test/verified-shared" }),
}));
vi.mock("@/lib/auth", () => ({ useSession: () => ({ user: { id: "viewer" } }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: () => ({ createSignedUrl: mocks.sign }) } } }));
vi.mock("./media.functions", () => ({ getSharedMediaUrl: mocks.shared }));

function setup(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rendered = renderHook(() => useMediaUrl(path), { wrapper: ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider> });
  return { qc, ...rendered };
}

describe("short lived private media", () => {
  beforeEach(() => {
    mocks.sign.mockClear();
    mocks.shared.mockClear();
  });

  it("signs owned files for five minutes and refreshes before expiration", async () => {
    const { result, unmount, qc } = setup("viewer/photo.webp");
    await waitFor(() => expect(result.current).toBe("https://example.test/short-lived"));
    expect(mocks.sign).toHaveBeenCalledWith("viewer/photo.webp", 300);
    expect(mocks.shared).not.toHaveBeenCalled();
    expect(MEDIA_URL_SECONDS).toBe(300);
    expect(MEDIA_REFRESH_MS).toBeLessThan(MEDIA_URL_SECONDS * 1000);
    expect(qc.getQueryData(["media-url", "viewer/photo.webp", "viewer"])).toBe(result.current);
    unmount(); qc.clear();
  });

  it("requires the server permission check for another uploader's file", async () => {
    const { result, unmount, qc } = setup("owner/shared.webp");
    await waitFor(() => expect(result.current).toBe("https://example.test/verified-shared"));
    expect(mocks.shared).toHaveBeenCalledWith({ data: { path: "owner/shared.webp" } });
    expect(mocks.sign).not.toHaveBeenCalled();
    unmount(); qc.clear();
  });
});
