import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Music, Pause, Play, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deezerTrackId, type DeezerTrack } from "@/lib/deezer";
import { getDeezerTrack, searchDeezer } from "@/lib/deezer.functions";

export function DeezerPlayer({ track, autoplay = true }: { track: DeezerTrack; autoplay?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const userPaused = useRef(false);
  const centered = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = box.current;
    const player = audio.current;
    if (!element || !player) return;
    const play = () => {
      if (document.hidden) return;
      player.play().then(() => {
        // An autoplay promise may resolve after scrolling out of view.
        if (autoplay && !centered.current) player.pause();
      }).catch(() => {});
    };
    const observer = new IntersectionObserver(([entry]) => {
      centered.current = !!entry?.isIntersecting;
      if (centered.current && autoplay && !userPaused.current) play();
      if (!centered.current) { player.pause(); userPaused.current = false; }
    }, { rootMargin: "-45% 0px -45% 0px" });
    observer.observe(element);
    const visibility = () => {
      if (document.hidden) player.pause();
      else if (centered.current && autoplay && !userPaused.current) play();
    };
    const otherPlaying = (event: Event) => {
      if (event.target !== player) player.pause();
    };
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("play", otherPlaying, true);
    return () => {
      observer.disconnect(); player.pause();
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("play", otherPlaying, true);
    };
  }, [track.preview, autoplay]);
  const toggle = () => {
    const player = audio.current;
    if (!player) return;
    if (player.paused) {
      userPaused.current = false;
      if (player.ended) player.currentTime = 0;
      player.play().catch(() => setFailed(true));
    } else { userPaused.current = true; player.pause(); }
  };
  return (
    <div ref={box} className="flex min-h-20 w-full items-center gap-3 rounded-lg border border-border bg-secondary p-3">
      <Music className="h-6 w-6 shrink-0 text-melon" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{track.title}</p>
        <p className="truncate text-xs text-muted-foreground">{track.artist.name} · Deezer</p>
        <p className="text-xs text-muted-foreground">{failed ? "Prévia indisponível" : `Prévia · ${Math.floor(elapsed)} / 30 s`}</p>
      </div>
      <audio ref={audio} src={track.preview || undefined} preload="none" onPlay={() => { setPlaying(true); setFailed(false); }} onPause={() => setPlaying(false)} onTimeUpdate={(event) => setElapsed(event.currentTarget.currentTime)} onEnded={() => { userPaused.current = true; setPlaying(false); }} onError={() => { setFailed(true); setPlaying(false); }} />
      <Button type="button" variant="secondary" size="icon" aria-label={playing ? "Pausar música" : "Tocar música"} title={playing ? "Pausar música" : "Tocar música"} onClick={toggle} disabled={!track.preview || failed} className="glass shrink-0 rounded-full">
        {playing ? <Pause /> : <Play />}
      </Button>
    </div>
  );
}

export function DeezerAttachment({ url }: { url: string | null }) {
  const id = deezerTrackId(url);
  const getTrack = useServerFn(getDeezerTrack);
  const query = useQuery({ queryKey: ["deezer-track", id], enabled: id !== null, staleTime: 300000, queryFn: () => id === null ? null : getTrack({ data: { id } }) });
  if (id === null) return null;
  if (query.isPending) return <p className="text-xs text-muted-foreground">Carregando música…</p>;
  if (!query.data) return <p className="text-xs text-muted-foreground">Música indisponível no momento.</p>;
  return <DeezerPlayer track={query.data} />;
}

export function DeezerPicker({ selected, onSelect }: { selected: DeezerTrack | null; onSelect: (track: DeezerTrack | null) => void }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const search = useServerFn(searchDeezer);
  const results = useQuery({ queryKey: ["deezer-search", query], enabled: query.length >= 2, staleTime: 60000, queryFn: () => search({ data: { query } }) });
  return (
    <div className="space-y-3">
      <form onSubmit={(event) => { event.preventDefault(); setQuery(text.trim()); }} className="flex gap-2">
        <input aria-label="Pesquisar música na Deezer" placeholder="Música ou artista" value={text} maxLength={120} onChange={(event) => setText(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg bg-secondary px-3 text-sm outline-none" />
        <Button type="submit" variant="secondary" size="icon" disabled={text.trim().length < 2} aria-label="Pesquisar música" title="Pesquisar música"><Search /></Button>
      </form>
      {selected && <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><DeezerPlayer key={selected.id} track={selected} autoplay={false} /></div><Button type="button" variant="ghost" size="icon" aria-label="Remover música" title="Remover música" onClick={() => onSelect(null)}><X /></Button></div>}
      {query.length >= 2 && results.isFetching && <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Buscando…</div>}
      {(results.isError || results.data?.error) && <p role="alert" className="text-sm text-destructive">{results.data?.error ?? "Não foi possível buscar músicas. Tente novamente."}</p>}
      {results.data && !results.data.error && !results.data.tracks.length && <p className="text-sm text-muted-foreground">Nenhuma música encontrada.</p>}
      <div className="max-h-64 overflow-y-auto divide-y divide-border">
        {results.data?.tracks.map((track) => <Button key={track.id} type="button" variant="ghost" disabled={!track.preview} onClick={() => onSelect(track)} className="h-auto min-h-14 w-full justify-start rounded-none py-3 text-left"><Music /><span className="min-w-0 flex-1 whitespace-normal"><span className="block break-words">{track.title}</span><span className="block text-xs text-muted-foreground">{track.artist.name}{!track.preview ? " · Sem prévia" : ""}</span></span>{selected?.id === track.id && <Check className="text-melon" />}</Button>)}
      </div>
    </div>
  );
}
