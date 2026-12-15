import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { adminDeleteOldPosts, adminOldPostsReport } from "@/lib/admin-catalog.functions";
export function OldPostsPanel() {
  const [open, setOpen] = useState(false);
  const report = useServerFn(adminOldPostsReport), remove = useServerFn(adminDeleteOldPosts), qc = useQueryClient();
  const count = useQuery({ queryKey: ["admin-old-posts"], enabled: open, queryFn: () => report() });
  const deletion = useMutation({ mutationFn: remove, onSuccess: async r => { toast.success(`${r.deletedPosts} publicações e ${r.deletedFiles} arquivos apagados`); await qc.invalidateQueries(); }, onError: e => toast.error(e.message) });
  return <details className="rounded-2xl bg-card p-3 text-sm" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">Publicações antigas</summary>
    <p className="my-2 text-muted-foreground">Apaga textos, fotos, vídeos e enquetes com mais de 30 dias. Não exclui contas nem publicações mais recentes. Arquivos ainda usados em outro lugar são preservados.</p>
    {count.isPending ? <p>Contando publicações…</p> : count.isError ? <p>Não foi possível contar. <button onClick={() => count.refetch()}>Tentar novamente</button></p> : <p>{count.data.count} publicações com mais de 30 dias</p>}
    <Button variant="destructive" className="mt-3 h-auto min-h-10 w-full whitespace-normal" disabled={!count.data?.count || deletion.isPending || count.isFetching} onClick={() => {
      if (confirm(`Apagar TODAS as publicações com mais de 30 dias (${count.data?.count} atualmente), incluindo comentários, votos e mídia sem outros usos? Não dá para desfazer.`)) deletion.mutate({});
    }}>{deletion.isPending ? "Apagando…" : "Apagar publicações (+30 dias)"}</Button>
  </details>;
}
