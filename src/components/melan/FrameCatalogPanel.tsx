import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useFrameCatalog, FRAME_RULES, frameRequirement, type CatalogFrame } from "@/lib/frame-catalog";
import { adminSaveCatalogFrame, adminRemoveCatalogFrame } from "@/lib/admin-catalog.functions";
import { prepareFrameImage } from "@/lib/frame-image";
import { useMediaUrl } from "@/lib/media";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/lib/auth";
export function CatalogImage({ path, name = "" }: { path: string; name?: string }) {
  const signed = useMediaUrl(path.startsWith("/") ? null : path);
  return <img src={path.startsWith("/") ? path : signed ?? undefined} alt={name} width={80} height={80} loading="lazy" className="h-20 w-20 object-contain" />;
}
export function FrameCatalogPanel() {
  const catalog = useFrameCatalog(true), { user } = useMe(), qc = useQueryClient();
  const saveFn = useServerFn(adminSaveCatalogFrame), removeFn = useServerFn(adminRemoveCatalogFrame);
  const [draft, setDraft] = useState<{ key: string; name: string; rule: keyof typeof FRAME_RULES; threshold: number; image_path: string } | null>(null);
  const [prepared, setPrepared] = useState<Blob | null>(null), [preview, setPreview] = useState(""), [processing, setProcessing] = useState(false);
  const reset = () => { if (preview) URL.revokeObjectURL(preview); setPreview(""); setPrepared(null); setDraft(null); };
  const save = useMutation({ mutationFn: async () => {
    if (!draft || !user) throw new Error("Entre na conta administrativa");
    let path = draft.image_path;
    if (prepared) {
      path = `${user.id}/${crypto.randomUUID()}.png`;
      const { error } = await supabase.storage.from("media").upload(path, prepared, { contentType: "image/png" });
      if (error) throw error;
    }
    try { return await saveFn({ data: { ...draft, image_path: path } }); }
    catch (e) { if (prepared) await supabase.storage.from("media").remove([path]); throw e; }
  }, onSuccess: async () => { toast.success("Moldura salva"); reset(); await qc.invalidateQueries(); }, onError: e => toast.error(e.message) });
  const remove = useMutation({ mutationFn: removeFn, onSuccess: async () => { toast.success("Moldura retirada do catálogo"); await qc.invalidateQueries(); }, onError: e => toast.error(e.message) });
  const edit = (f?: CatalogFrame) => {
    reset(); setDraft(f ? { key: f.key, name: f.name, rule: f.rule as keyof typeof FRAME_RULES, threshold: f.threshold, image_path: f.image_path } : { key: `custom_${crypto.randomUUID()}`, name: "", rule: "free", threshold: 0, image_path: "" });
  };
  const fileChanged = async (file: File) => {
    setProcessing(true);
    try { const blob = await prepareFrameImage(file); if (preview) URL.revokeObjectURL(preview); setPrepared(blob); setPreview(URL.createObjectURL(blob)); }
    catch (e) { toast.error((e as Error).message); }
    finally { setProcessing(false); }
  };
  return <details className="rounded-2xl bg-card p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Catálogo de molduras</summary>
    <p className="my-2 text-muted-foreground">Altere nomes e metas ou crie uma moldura. As mudanças valem para todos. Presentes do admin continuam liberados; molduras retiradas deixam de aparecer nos perfis.</p>
    <Button onClick={() => edit()} disabled={save.isPending || processing}>Criar moldura</Button>
    {draft && <form className="my-3 space-y-3 rounded-2xl bg-secondary p-3" onSubmit={e => { e.preventDefault(); save.mutate(); }}>
      <h3 className="font-semibold">Editar moldura</h3>
      <label className="block">Nome da moldura<input aria-label="Nome da moldura" required maxLength={60} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} className="mt-1 h-11 w-full rounded-xl bg-card px-3" /></label>
      <label className="block">Regra de desbloqueio<select aria-label="Regra de desbloqueio" value={draft.rule} onChange={e => setDraft({ ...draft, rule: e.target.value as keyof typeof FRAME_RULES })} className="mt-1 h-11 w-full rounded-xl bg-card px-3">{Object.entries(FRAME_RULES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      {["followers", "views", "likes", "comments"].includes(draft.rule) && <label className="block">Meta necessária<input aria-label="Meta necessária" type="number" min={1} max={100000000} required value={draft.threshold} onChange={e => setDraft({ ...draft, threshold: Number(e.target.value) })} className="mt-1 h-11 w-full rounded-xl bg-card px-3" /><span className="text-xs text-muted-foreground">{draft.rule === "followers" ? "Quantidade de seguidores da conta." : "Uma publicação deve atingir essa quantidade."}</span></label>}
      <label className="block">Foto da galeria<input aria-label="Foto da galeria" type="file" accept="image/*" disabled={processing || save.isPending} onChange={e => { const file = e.target.files?.[0]; if (file) void fileChanged(file); e.target.value = ""; }} className="mt-1 block w-full text-xs" /></label>
      <p className="text-xs text-muted-foreground">Fundo branco/preto externo e abertura central são removidos, e os detalhes são centralizados. Confira a prévia: imagens com detalhes brancos ou pretos ligados ao fundo podem perder esses detalhes.</p>
      {processing ? <p>Preparando imagem…</p> : (preview || draft.image_path) && <div className="flex items-center justify-center gap-4 rounded-xl bg-card p-4"><span className="relative inline-flex h-20 w-20 items-center justify-center rounded-full bg-primary text-xl">M<span className="pointer-events-none absolute -inset-[14%]"><img src={preview || undefined} hidden={!preview} alt="Prévia da moldura" width={102} height={102} className="h-full w-full object-contain" />{!preview && <CatalogImage path={draft.image_path} />}</span></span></div>}
      <div className="flex gap-2"><Button type="submit" disabled={save.isPending || processing || (!prepared && !draft.image_path)}>{save.isPending ? "Salvando…" : "Salvar moldura"}</Button><Button type="button" variant="outline" disabled={save.isPending} onClick={reset}>Cancelar</Button></div>
    </form>}
    {catalog.isError && <p>Não foi possível carregar. <button onClick={() => catalog.refetch()}>Tentar novamente</button></p>}
    <div className="mt-3 space-y-2">{catalog.data?.map(f => <div key={f.key} data-frame-key={f.key} className="grid grid-cols-[80px_minmax(0,1fr)] items-center gap-2 rounded-2xl bg-secondary p-2">
      <CatalogImage path={f.image_path} name={f.name} />
      <div className="min-w-0"><p className="break-words font-semibold">{f.name}{!f.active && " (retirada)"}</p><p className="text-xs text-muted-foreground">{frameRequirement(f)}</p><div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={save.isPending || remove.isPending || processing} aria-label={`${f.active ? "Editar" : "Restaurar"} ${f.name}`} onClick={() => edit(f)}>{f.active ? "Editar" : "Restaurar"}</Button>{f.active && <Button size="sm" variant="destructive" disabled={remove.isPending || save.isPending} aria-label={`Apagar ${f.name}`} onClick={() => { if (confirm(`Retirar a moldura ${f.name} do catálogo e dos perfis? Você pode restaurá-la depois.`)) remove.mutate({ data: { key: f.key } }); }}>Apagar</Button>}</div></div>
    </div>)}</div>
  </details>;
}
