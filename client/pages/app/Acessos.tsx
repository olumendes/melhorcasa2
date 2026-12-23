import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { toast } from "sonner";
import type { SubscriptionStatus } from "@shared/types";
import { ApiError, api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";
import { Button } from "@/components/ui/button";

interface AdminAccount {
  id: string;
  accountName: string;
  ownerName: string;
  email: string;
  status: SubscriptionStatus;
  trialEndsAt: string | null;
  createdAt: string;
  access: boolean;
}

const LABEL: Record<string, string> = {
  pending: "Pendente",
  blocked: "Bloqueada",
  trial: "Teste",
  active: "Ativa",
  past_due: "Em atraso",
  canceled: "Cancelada",
};

export default function Acessos() {
  usePageTitle("Acessos");
  const { me } = useSession();
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [busy, setBusy] = useState("");

  async function load() {
    const data = await api<{ accounts: AdminAccount[] }>("/api/admin/accounts");
    setAccounts(data.accounts);
  }

  useEffect(() => {
    if (!me?.isAdmin) return;
    load().catch((error) => toast.error(error instanceof ApiError ? error.message : "Erro ao carregar"));
  }, [me]);

  if (me && !me.isAdmin) return <Navigate to="/app" replace />;

  async function act(id: string, action: "trial" | "active" | "block") {
    setBusy(id + action);
    try {
      await api(`/api/admin/accounts/${id}`, { method: "POST", body: JSON.stringify({ action }) });
      toast.success(action === "block" ? "Conta bloqueada" : action === "active" ? "Plano ativado" : "Teste de 14 dias iniciado");
      await load();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível atualizar");
    } finally {
      setBusy("");
    }
  }

  const pending = accounts.filter((account) => account.status === "pending");

  return (
    <div>
      <h1 className="font-serif text-4xl">Acessos</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Cadastros novos ficam pendentes. Libere o teste de 14 dias, ative o plano ou bloqueie. O pedido de acesso chega pelo WhatsApp.
      </p>
      <p className="mt-4 text-sm">{pending.length} pendente{pending.length === 1 ? "" : "s"}</p>
      <ul className="mt-4 space-y-3">
        {accounts.map((account) => (
          <li key={account.id} className="rounded-2xl bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium">{account.ownerName}</p>
                <p className="text-sm text-muted-foreground">{account.email} · {account.accountName}</p>
                <p className="mt-1 text-sm">
                  {LABEL[account.status] || account.status}
                  {account.status === "trial" && account.trialEndsAt ? ` até ${new Date(account.trialEndsAt).toLocaleDateString("pt-BR")}` : ""}
                </p>
              </div>
              {account.id !== me?.account.id && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy === account.id + "trial"} onClick={() => act(account.id, "trial")}>Teste de 14 dias</Button>
                  <Button size="sm" variant="outline" disabled={busy === account.id + "active"} onClick={() => act(account.id, "active")}>Ativar plano</Button>
                  <Button size="sm" variant="ghost" disabled={busy === account.id + "block" || account.status === "blocked"} onClick={() => act(account.id, "block")}>Bloquear</Button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
