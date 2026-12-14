import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MEDIA_REFRESH_MS, MEDIA_URL_SECONDS, useMediaUrl } from "./media";

const mocks = vi.hoisted(() => ({ sign: vi.fn().mockResolvedValue({ data: { signedUrl: "https://example.test/short-lived" }, error: null }) }));
vi.mock("@/lib/auth", () => ({ useSession: () => ({ user: { id: "viewer" } }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: () => ({ createSignedUrl: mocks.sign }) } } }));

describe("short lived private media", () => {
  it("signs for five minutes and refreshes before expiration", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result, unmount } = renderHook(() => useMediaUrl("owner/photo.webp"), { wrapper: ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider> });
    await waitFor(() => expect(result.current).toBe("https://example.test/short-lived"));
    expect(mocks.sign).toHaveBeenCalledWith("owner/photo.webp", 300);
    expect(MEDIA_URL_SECONDS).toBe(300);
    expect(MEDIA_REFRESH_MS).toBeLessThan(MEDIA_URL_SECONDS * 1000);
    expect(qc.getQueryData(["media-url", "owner/photo.webp", "viewer"])).toBe(result.current);
    unmount(); qc.clear();
  });
});