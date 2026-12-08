import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import type { DeezerTrack } from "@/lib/deezer";

const track: DeezerTrack = { id: 4159582602, title: "Animal", artist: { name: "KATSEYE" }, preview: "https://cdnt-preview.dzcdn.net/preview.mp3" };
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/deezer.functions", () => ({ searchDeezer: vi.fn(async () => ({ tracks: [track], error: null })), getDeezerTrack: vi.fn(async () => track) }));
import { DeezerPicker, DeezerPlayer, DeezerAttachment } from "./DeezerMusic";
import { searchDeezer } from "@/lib/deezer.functions";

let intersect: IntersectionObserverCallback;
let play: ReturnType<typeof vi.spyOn>;
let pause: ReturnType<typeof vi.spyOn>;
function center(value: boolean) {
  act(() => intersect([{ isIntersecting: value } as IntersectionObserverEntry], {} as IntersectionObserver));
}
beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", class { constructor(callback: IntersectionObserverCallback) { intersect = callback; } observe() {} disconnect() {} });
  play = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement) { Object.defineProperty(this, "paused", { configurable: true, value: false }); this.dispatchEvent(new Event("play")); return Promise.resolve(); });
  pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (this: HTMLMediaElement) { Object.defineProperty(this, "paused", { configurable: true, value: true }); this.dispatchEvent(new Event("pause")); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Deezer music", () => {
  it("plays at screen center and pauses when scrolled out", async () => {
    render(<DeezerPlayer track={track} />);
    center(true);
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    center(false);
    expect(pause).toHaveBeenCalledTimes(1);
  });
  it("respects one-tap pause until leaving and re-entering center", async () => {
    render(<DeezerPlayer track={track} />);
    center(true);
    fireEvent.click(await screen.findByRole("button", { name: "Pausar música" }));
    center(true);
    expect(play).toHaveBeenCalledTimes(1);
    center(false); center(true);
    expect(play).toHaveBeenCalledTimes(2);
  });
  it("pauses on tab hide and unmount", () => {
    const view = render(<DeezerPlayer track={track} />);
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    fireEvent(document, new Event("visibilitychange"));
    expect(pause).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(pause).toHaveBeenCalledTimes(2);
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
  });
  it("retains manual playback when automatic audio is blocked", async () => {
    play.mockRejectedValueOnce(new Error("NotAllowedError"));
    render(<DeezerPlayer track={track} />);
    center(true);
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Tocar música" }));
    expect(play).toHaveBeenCalledTimes(2);
  });
  it("searches, selects and previews a Deezer track", async () => {
    function Picker() { const [selected, setSelected] = useState<DeezerTrack | null>(null); return <DeezerPicker selected={selected} onSelect={setSelected} />; }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><Picker /></QueryClientProvider>);
    fireEvent.change(screen.getByRole("textbox", { name: "Pesquisar música na Deezer" }), { target: { value: "katseye" } });
    fireEvent.click(screen.getByRole("button", { name: "Pesquisar música" }));
    fireEvent.click(await screen.findByRole("button", { name: /Animal KATSEYE/ }));
    expect(searchDeezer).toHaveBeenCalledWith({ data: { query: "katseye" } });
    fireEvent.click(screen.getByRole("button", { name: "Tocar música" }));
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Remover música" }));
    expect(pause).toHaveBeenCalled();
  });
  it("reads a persisted Deezer URL back into the post player", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><DeezerAttachment url="https://www.deezer.com/track/4159582602" /></QueryClientProvider>);
    await screen.findByRole("button", { name: "Tocar música" });
    center(true);
    expect(play).toHaveBeenCalledTimes(1);
  });
});
