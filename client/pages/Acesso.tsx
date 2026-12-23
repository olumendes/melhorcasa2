import { Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";

export default function Acesso() {
  usePageTitle("Aguardando acesso");
  const { loading, me, refresh, logout } = useSession();
  const navigate = useNavigate();
  if (loading) return <p className="p-8 text-center">Carregando…</p>;
  if (!me) return <Navigate to="/entrar" replace />;
  if (me.account.access) return <Navigate to="/app" replace />;

  const blocked = me.account.status === "blocked";

  return (
    <div className="min-h-screen bg-casa-paper">
      <SiteHeader />
      <main className="mx-auto max-w-lg px-4 py-14">
        <p className="text-sm uppercase tracking-[0.16em] text-casa-clay">{blocked ? "Acesso interrompido" : "Cadastro recebido"}</p>
        <h1 className="mt-2 font-serif text-4xl">{blocked ? "Sua conta está bloqueada" : "Peça a liberação no WhatsApp"}</h1>
        <p className="mt-4 text-muted-foreground">
          {blocked
            ? "O acesso à ferramenta foi interrompido. Se achar que foi um engano, fale com o Luan pelo WhatsApp."
            : "A conta foi criada, mas a ferramenta ainda não está liberada. Peça o acesso no WhatsApp do Luan. O teste de 14 dias começa quando ele liberar."}
        </p>
        <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-sm">
          Cadastro: <strong>{me.user.name}</strong> — {me.user.email}
        </p>
        <WhatsAppButton mode="access" className="mt-6 w-full bg-casa-clay text-white hover:bg-casa-clay/90" size="lg">
          Pedir acesso no WhatsApp
        </WhatsAppButton>
        <div className="mt-4 flex gap-2">
          <Button
            variant="outline"
            className="flex-1"
            onClick={async () => {
              const next = await refresh();
              if (next?.account.access) navigate("/app");
              else toast.info("Ainda sem liberação");
            }}
          >
            Já fui liberado
          </Button>
          <Button
            variant="ghost"
            className="flex-1"
            onClick={async () => {
              await logout();
              navigate("/");
            }}
          >
            Sair
          </Button>
        </div>
      </main>
    </div>
  );
}
