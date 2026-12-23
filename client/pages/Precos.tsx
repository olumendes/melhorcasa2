import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PLAN } from "@shared/plans";
import { loadConfig, type PublicConfig } from "@/lib/config";
import { usePageTitle } from "@/lib/title";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { Button } from "@/components/ui/button";

export default function Precos() {
  usePageTitle("Preços");
  const [config, setConfig] = useState<PublicConfig | null>(null);
  useEffect(() => {
    loadConfig().then(setConfig).catch(() => setConfig(null));
  }, []);

  return (
    <div className="min-h-screen bg-casa-paper text-casa-ink">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-14">
        <p className="text-sm uppercase tracking-[0.16em] text-casa-clay">Um plano só</p>
        <h1 className="mt-2 font-serif text-5xl">Profissional</h1>
        <p className="mt-4 text-lg text-muted-foreground">{PLAN.summary} Feito para quem vende como pessoa física, com pagamento por link.</p>
        <div className="mt-8 rounded-3xl border border-casa-sand bg-white p-8">
          <p className="font-serif text-6xl">{PLAN.priceLabel}<span className="text-2xl text-muted-foreground">/{PLAN.period}</span></p>
          <p className="mt-2 text-sm text-muted-foreground">O cadastro fica pendente. Os {PLAN.trialDays} dias de teste começam quando o acesso é liberado. Sem cobrança dentro do Melhor Casa.</p>
          <ul className="mt-6 space-y-2 text-sm">
            {PLAN.features.map((feature) => <li key={feature}>· {feature}</li>)}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild><Link to="/cadastrar">Criar conta</Link></Button>
            {config?.checkoutUrl ? (
              <Button asChild variant="outline"><a href={config.checkoutUrl}>Assinar na Hotmart</a></Button>
            ) : (
              <Button variant="outline" disabled>Checkout em configuração</Button>
            )}
            <WhatsAppButton mode="demo" className="bg-casa-clay text-white hover:bg-casa-clay/90">
              Peça uma demonstração
            </WhatsAppButton>
          </div>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">
          A Hotmart recebe o pagamento e avisa o Melhor Casa pelo webhook. A assinatura libera quando o e-mail do comprador é o mesmo da conta. Cancelamento e atraso também chegam por esse aviso.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
