import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Wrench } from "lucide-react";
import { useSession } from "@/lib/auth";
import { MAINTENANCE_ADMIN_EMAIL, MAINTENANCE_KEY, readMaintenanceStatus } from "@/lib/maintenance";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { MelanLogo } from "./Logo";

export function MaintenanceGate({ children }: { children: ReactNode }) {
  const { user, loading } = useSession();
  const qc = useQueryClient();
  const status = useQuery({ queryKey: MAINTENANCE_KEY, queryFn: readMaintenanceStatus, staleTime: 0, refetchInterval: 15000, retry: 1 });
  const access = useQuery({
    queryKey: ["maintenance-admin", user?.id],
    enabled: !!status.data && !!user && !loading,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("maintenance_admin_allowed");
      if (error) throw new Error("Não foi possível verificar seu acesso.");
      return data;
    },
    staleTime: 0,
    refetchInterval: 15000,
  });
  const [loginOpen, setLoginOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const signIn = async () => {
    setBusy(true); setError("");
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: MAINTENANCE_ADMIN_EMAIL, password });
      if (authError) { setError("Não foi possível entrar na conta administrativa. Confira a senha."); return; }
      setPassword("");
      await qc.invalidateQueries();
    } finally { setBusy(false); }
  };

  if (status.isPending || (status.data && loading) || (status.data && user && access.isPending)) {
    return <div className="flex min-h-screen items-center justify-center px-6 text-center text-muted-foreground" role="status">Verificando disponibilidade…</div>;
  }
  if (!status.isError && (!status.data || (access.data === true && !access.isError))) return children;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 px-6 py-12 text-center">
      <MelanLogo size="lg" />
      <div className="mt-4 flex h-16 w-16 items-center justify-center rounded-full bg-secondary text-melon"><Wrench className="h-8 w-8" aria-hidden="true" /></div>
      <div className="space-y-3">
        <h1 className="font-display text-3xl font-bold">{status.isError ? "Melan temporariamente indisponível" : "Melan em manutenção"}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{status.isError ? "Não conseguimos verificar a disponibilidade agora. Tente novamente em instantes." : "Estamos atualizando e cuidando da Melan. O acesso está pausado por enquanto. Voltamos em breve!"}</p>
      </div>
      <Button variant="outline" onClick={() => { void status.refetch(); void access.refetch(); }}>Verificar novamente</Button>
      {!status.isError && <button onClick={() => setLoginOpen((v) => !v)} className="text-xs text-muted-foreground underline">Acesso administrativo</button>}
      {loginOpen && !status.isError && (
        <form className="w-full space-y-3 rounded-2xl bg-card p-4 text-left" onSubmit={(e) => { e.preventDefault(); void signIn(); }}>
          <p className="text-sm font-semibold">Conta administrativa</p>
          <label className="block text-xs text-muted-foreground">E-mail<input aria-label="E-mail administrativo" readOnly value={MAINTENANCE_ADMIN_EMAIL} autoComplete="username" className="mt-1 h-11 w-full rounded-xl bg-secondary px-3 text-sm" /></label>
          <label className="block text-xs text-muted-foreground">Senha<input aria-label="Senha administrativa" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="mt-1 h-11 w-full rounded-xl bg-secondary px-3 text-sm" /></label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Entrando…" : "Entrar como administrador"}</Button>
        </form>
      )}
    </main>
  );
}