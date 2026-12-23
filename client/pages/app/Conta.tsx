import { useEffect, useState } from "react";
import { PLAN } from "@shared/plans";
import type { LeadRecord } from "@shared/types";
import { api } from "@/lib/api";
import { loadConfig, type PublicConfig } from "@/lib/config";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { Button } from "@/components/ui/button";

const STATUS: Record<string, string> = {
  pending: "Aguardando liberação",
  blocked: "Bloqueada",
  trial: "Teste grátis",
  active: "Assinatura ativa",
  past_due: "Pagamento em atraso",
  canceled: "Assinatura cancelada",
};

export default function Conta() {
  usePageTitle("Conta");
  const { me, refresh } = useSession();
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [leads, setLeads] = useState<LeadRecord[] | null>(null);

  useEffect(() => {
    loadConfig().then(setConfig).catch(() => setConfig(null));
    refresh().catch(() => undefined);
  }, [refresh]);

  useEffect(() => {
    if (!me?.isAdmin) return;
    api<{ leads: LeadRecord[] }>("/api/admin/leads").then((data) => setLeads(data.leads)).catch(() => setLeads([]));
  }, [me]);

  if (!me) return null;
  const account = me.account;

  return (
    <div>
      <h1 className="font-serif text-4xl">Conta</h1>
      <div className="mt-4 rounded-3xl border border-casa-sand bg-white p-6">
        <p className="text-sm text-muted-foreground">{account.name}</p>
        <p className="mt-1 font-serif text-3xl">{STATUS[account.status] || account.status}</p>
        <p className="mt-2 text-sm">Plano {PLAN.name} · {PLAN.priceLabel}/{PLAN.period}</p>
        {account.status === "trial" && account.trialEndsAt && (
          <p className="mt-1 text-sm">O teste vai até {new Date(account.trialEndsAt).toLocaleDateString("pt-BR")}.</p>
        )}
        {!account.access && (
          <p className="mt-3 rounded-xl bg-casa-sand px-3 py-2 text-sm">A carteira está bloqueada até a assinatura voltar. Os imóveis continuam salvos.</p>
        )}
        {me.user.role === "client" ? (
          <p className="mt-4 text-sm">Você usa a carteira de {account.name}. Quem assina é o corretor.</p>
        ) : (
          <div className="mt-4">
            {config?.checkoutUrl ? (
              <>
                <p className="text-sm text-muted-foreground">
                  O pagamento acontece na Hotmart. Use o mesmo e-mail desta conta ({me.user.email}) para a assinatura liberar sozinha quando o pagamento for aprovado.
                </p>
                <Button asChild className="mt-3"><a href={config.checkoutUrl}>Assinar por {PLAN.priceLabel}/{PLAN.period}</a></Button>
              </>
            ) : (
              <>
                <WhatsAppButton mode="access" className="bg-casa-clay text-white hover:bg-casa-clay/90">
                  Fale com o Luan no WhatsApp para assinar
                </WhatsAppButton>
                {me.isAdmin && <p className="mt-3 text-sm text-muted-foreground">Quando houver o link da Hotmart, defina HOTMART_CHECKOUT_URL no ambiente.</p>}
              </>
            )}
          </div>
        )}
      </div>
      {me.isAdmin && (
        <section className="mt-8">
          <h2 className="font-serif text-2xl">Pedidos de demonstração</h2>
          <ul className="mt-3 space-y-2">
            {(leads || []).map((lead) => (
              <li key={lead.id} className="rounded-xl bg-white px-4 py-3 text-sm">
                <p className="font-medium">{lead.name} · {lead.email}</p>
                <p className="text-muted-foreground">{lead.phone} {lead.message}</p>
              </li>
            ))}
            {leads && leads.length === 0 && <li className="text-sm text-muted-foreground">Nenhum pedido.</li>}
          </ul>
        </section>
      )}
    </div>
  );
}
