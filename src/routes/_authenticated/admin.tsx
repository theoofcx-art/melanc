import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BadgeCheck, Flame, KeyRound, Frame, Trash2, Trophy, UserX } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/melan/AppShell";
import { UserAvatar, Verified } from "@/components/melan/Avatar";
import { useMe } from "@/lib/auth";
import { adminBoostPost, adminDeleteUser, adminGiveFrame, adminSetMelsWinner, adminSetPassword, adminSetVerified } from "@/lib/admin.functions";
import { useFrameCatalog } from "@/lib/frame-catalog";
import { FrameCatalogPanel, CatalogImage } from "@/components/melan/FrameCatalogPanel";
import { OldPostsPanel } from "@/components/melan/OldPostsPanel";
import { StoragePanel } from "@/components/melan/StoragePanel";
import { MaintenancePanel } from "@/components/melan/MaintenancePanel";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [
    { title: "Painel administrativo — Melan" },
    { name: "description", content: "Gerencie contas, publicações e armazenamento da Melan." },
    { property: "og:title", content: "Painel administrativo — Melan" },
    { property: "og:description", content: "Administração de contas, publicações e armazenamento da Melan." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: Admin,
});

function Admin() {
  const { user, loading, isAdmin } = useMe();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"users" | "posts">("users");
  const [q, setQ] = useState("");
  const [frameFor, setFrameFor] = useState<{ id: string; username: string } | null>(null);
  const catalog = useFrameCatalog();
  const del = useServerFn(adminDeleteUser);
  const verify = useServerFn(adminSetVerified);
  const boost = useServerFn(adminBoostPost);
  const giveFrame = useServerFn(adminGiveFrame);
  const setWinner = useServerFn(adminSetMelsWinner);
  const setPass = useServerFn(adminSetPassword);
  const roleCheck = useQuery({
    queryKey: ["is-admin-strict", user?.id],
    enabled: !!user,
    queryFn: async () => !!(await supabase.rpc("has_role", { _user_id: user!.id, _role: "admin" })).data,
  });
  const frames = useQuery({
    queryKey: ["admin-frames"],
    enabled: !!roleCheck.data,
    queryFn: async () => (await supabase.from("user_frames").select("user_id,frame")).data ?? [],
  });
  const users = useQuery({
    queryKey: ["admin-users"],
    enabled: !!roleCheck.data,
    queryFn: async () => (await supabase.from("profiles").select("*").order("created_at", { ascending: false })).data ?? [],
  });
  const posts = useQuery({
    queryKey: ["posts", "admin"],
    enabled: !!roleCheck.data && tab === "posts",
    queryFn: async () => (await supabase.from("posts").select("id,content,kind,created_at,boosted_until,author:profiles!posts_author_id_fkey(username)").order("created_at", { ascending: false }).limit(200)).data ?? [],
  });

  if (loading || !user || roleCheck.isPending) return <AppShell><p className="p-10 text-center text-muted-foreground">Verificando acesso…</p></AppShell>;
  if (!roleCheck.data) return <Navigate to="/feed" />;

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); toast.success(msg); qc.invalidateQueries(); } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <AppShell>
      <div className="space-y-3 px-4">
        <h1 className="font-display text-2xl font-bold text-melon">Painel administrativo</h1>
        <MaintenancePanel />
        <StoragePanel />
        <OldPostsPanel />
        <FrameCatalogPanel />
        <div className="grid grid-cols-2 rounded-full bg-secondary p-1 text-sm">
          <button onClick={() => setTab("users")} className={`rounded-full py-2 ${tab === "users" ? "bg-primary" : ""}`}>Contas ({users.data?.length ?? 0})</button>
          <button onClick={() => setTab("posts")} className={`rounded-full py-2 ${tab === "posts" ? "bg-primary" : ""}`}>Publicações</button>
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "users" ? "Pesquisar por nome, @ ou ID" : "Pesquisar por @ ou texto"} className="h-11 w-full rounded-full bg-card px-5 text-sm outline-none" />
        {tab === "users" ? users.data?.filter((u) => { const t = q.trim().toLowerCase().replace(/^@/, ""); return !t || u.username.toLowerCase().includes(t) || u.display_name.toLowerCase().includes(t) || u.id.startsWith(t); }).map((u) => (
          <div key={u.id} className="flex items-center gap-3 rounded-2xl bg-card p-3">
            <UserAvatar path={u.avatar_url} name={u.display_name} />
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{u.display_name} <Verified show={u.is_verified} /></p><p className="text-xs text-muted-foreground">@{u.username}</p></div>
            <button aria-label="Verificar" onClick={() => run(() => verify({ data: { userId: u.id, verified: !u.is_verified } }), u.is_verified ? "Selo removido" : "Selo concedido")} className={`rounded-full p-2 ${u.is_verified ? "bg-verified" : "bg-secondary"}`}><BadgeCheck className="h-4 w-4" /></button>
            <button aria-label="Vencedor do Mels" onClick={() => run(() => setWinner({ data: { userId: u.id, winner: !u.is_mels_winner } }), u.is_mels_winner ? "Vencedor removido" : "Agora é Vencedor do Mels 🏆")} className={`rounded-full p-2 ${u.is_mels_winner ? "bg-melon text-primary-foreground" : "bg-secondary"}`}><Trophy className="h-4 w-4" /></button>
            <button aria-label="Alterar senha" onClick={() => { const v = prompt(`Nova senha para @${u.username} (mínimo 6 caracteres)`); if (!v) return; if (v.length < 6) return toast.error("A senha precisa ter pelo menos 6 caracteres"); run(() => setPass({ data: { userId: u.id, password: v } }), `Senha de @${u.username} alterada`); }} className="rounded-full bg-secondary p-2"><KeyRound className="h-4 w-4" /></button>
            <button aria-label="Molduras" onClick={() => setFrameFor(u)} className="rounded-full bg-secondary p-2"><Frame className="h-4 w-4" /></button>
            {u.id !== user?.id && (
              <button aria-label="Banir" onClick={() => confirm(`Banir e excluir @${u.username} permanentemente?`) && run(() => del({ data: { userId: u.id } }), "Conta excluída")} className="rounded-full bg-destructive p-2"><UserX className="h-4 w-4" /></button>
            )}
          </div>
        )) : posts.data?.filter((p) => { const t = q.trim().toLowerCase().replace(/^@/, ""); return !t || (p.author?.username ?? "").toLowerCase().includes(t) || (p.content ?? "").toLowerCase().includes(t); }).map((p) => (
          <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-card p-3">
            <div className="min-w-0 flex-1"><p className="text-xs text-muted-foreground">@{p.author?.username} · {p.kind}</p><p className="truncate text-sm">{p.content || "(mídia)"}</p>{p.boosted_until && new Date(p.boosted_until) > new Date() && <p className="text-xs text-melon">Turbinado até {new Date(p.boosted_until).toLocaleString("pt-BR")}</p>}</div>
            <button aria-label="Turbinar" onClick={() => { const v = prompt("Turbinar por quantos dias? (0 para parar)", "1"); if (v === null) return; const n = parseInt(v, 10); if (Number.isNaN(n)) return; run(() => boost({ data: { postId: p.id, days: n } }), n ? `Turbinado por ${n} dia(s)` : "Turbo removido"); }} className="rounded-full bg-melon p-2 text-primary-foreground"><Flame className="h-4 w-4" /></button>
            <button aria-label="Remover" onClick={() => confirm("Remover publicação?") && run(async () => { const { error } = await supabase.from("posts").delete().eq("id", p.id); if (error) throw error; }, "Publicação removida")} className="rounded-full bg-destructive p-2"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      <Dialog open={!!frameFor} onOpenChange={(o) => !o && setFrameFor(null)}>
        <DialogContent className="max-h-[85vh] max-w-sm overflow-y-auto rounded-3xl">
          <DialogTitle>Molduras de @{frameFor?.username}</DialogTitle>
          <p className="text-xs text-muted-foreground">Toque para dar ou tirar.</p>
          <div className="grid grid-cols-3 gap-3">
            {catalog.data?.map((f) => {
              const k = f.key;
              const has = frames.data?.some((r) => r.user_id === frameFor?.id && r.frame === k);
              return (
                <button key={k} onClick={() => frameFor && run(() => giveFrame({ data: { userId: frameFor.id, frame: k, give: !has } }), has ? "Moldura retirada" : "Moldura dada")} className={`flex flex-col items-center gap-1 rounded-2xl p-2 ${has ? "bg-melon text-primary-foreground" : "bg-secondary"}`}>
                  <CatalogImage path={f.image_path} />
                  <span className="text-[11px]">{f.name}{has ? " ✓" : ""}</span>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
