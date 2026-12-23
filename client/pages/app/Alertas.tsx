import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { AlertRecord } from "@shared/types";
import { ApiError, api } from "@/lib/api";
import { usePageTitle } from "@/lib/title";
import { Button } from "@/components/ui/button";

export default function Alertas() {
  usePageTitle("Alertas");
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);

  async function load() {
    const data = await api<{ alerts: AlertRecord[] }>("/api/alerts");
    setAlerts(data.alerts);
  }

  useEffect(() => {
    load().catch((error) => toast.error(error instanceof ApiError ? error.message : "Erro ao carregar"));
  }, []);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl">Alertas</h1>
          <p className="mt-2 text-sm text-muted-foreground">Aviso quando um imóvel novo encaixa no perfil de um cliente, e quando uma curtida vira match.</p>
        </div>
        <Button
          variant="outline"
          onClick={async () => {
            await api("/api/alerts/read-all", { method: "POST" });
            await load();
          }}
        >
          Marcar todos como lidos
        </Button>
      </div>
      <ul className="mt-6 space-y-3">
        {alerts.map((alert) => (
          <li key={alert.id} className={`rounded-2xl px-4 py-3 ${alert.readAt ? "bg-white text-muted-foreground" : "bg-white ring-1 ring-casa-clay/40"}`}>
            <p>{alert.message}</p>
            <p className="mt-1 text-xs">{new Date(alert.createdAt).toLocaleString("pt-BR")}</p>
            {!alert.readAt && (
              <Button className="mt-2" size="sm" variant="outline" onClick={async () => {
                await api(`/api/alerts/${alert.id}/read`, { method: "POST" });
                await load();
              }}>Marcar como lido</Button>
            )}
          </li>
        ))}
        {alerts.length === 0 && <li className="text-sm text-muted-foreground">Nenhum alerta ainda.</li>}
      </ul>
    </div>
  );
}
