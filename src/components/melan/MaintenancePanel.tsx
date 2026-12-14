import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Wrench } from "lucide-react";
import { toast } from "sonner";
import { MAINTENANCE_KEY, readMaintenanceStatus } from "@/lib/maintenance";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export function MaintenancePanel() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: MAINTENANCE_KEY, queryFn: readMaintenanceStatus, refetchInterval: 15000 });
  const toggle = useMutation({
    mutationFn: async (enabled: boolean) => {
      const { data, error } = await supabase.rpc("set_site_maintenance", { _enabled: enabled });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: async (enabled) => {
      qc.setQueryData(MAINTENANCE_KEY, enabled);
      await qc.invalidateQueries();
      toast.success(enabled ? "Modo manutenção ativado" : "Melan reaberta para todos");
    },
    onError: (error) => toast.error(error.message),
  });
  const change = () => {
    if (status.data === undefined) return;
    if (!status.data && !confirm("Fechar a Melan para todos, exceto a conta administrativa theoofcx@gmail.com? Você poderá reabrir pelo painel.")) return;
    toggle.mutate(!status.data);
  };
  return (
    <section className="space-y-3 rounded-2xl bg-card p-4">
      <h2 className="flex items-center gap-2 font-semibold"><Wrench className="h-4 w-4" /> Modo manutenção</h2>
      <p className="text-sm text-muted-foreground">{status.data ? "Ativado: o site está fechado para os demais usuários." : "Desativado: o site está aberto normalmente."}</p>
      <p className="text-xs leading-relaxed text-muted-foreground">Durante a manutenção, só a conta administrativa theoofcx@gmail.com pode usar a Melan. A conta precisa estar cadastrada, verificada e autorizada antes de fechar o site.</p>
      {status.isError && <p role="alert" className="text-sm text-destructive">Não foi possível verificar o estado. Tente novamente.</p>}
      <Button variant={status.data ? "default" : "destructive"} disabled={status.isPending || status.isError || toggle.isPending} onClick={change} className="w-full">{toggle.isPending ? "Salvando…" : status.data ? "Desativar manutenção e reabrir" : "Ativar modo manutenção"}</Button>
    </section>
  );
}