import { describe, expect, it } from "vitest";
import { deezerTrackId, deezerTrackUrl } from "./deezer";

describe("Deezer attachments", () => {
  it("reads the chosen track back from the existing attachment field", () => {
    expect(deezerTrackId(deezerTrackUrl(4159582602))).toBe(4159582602);
    expect(deezerTrackId("https://www.deezer.com/br/track/4159582602")).toBe(4159582602);
  });
  it("does not load removed Spotify or unrelated external URLs", () => {
    expect(deezerTrackId("https://open.spotify.com/track/abc")).toBeNull();
    expect(deezerTrackId("https://evil.test/track/123")).toBeNull();
    expect(deezerTrackId(null)).toBeNull();
  });
});
