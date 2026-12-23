import { FormEvent, useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ApiError, api } from "@/lib/api";
import { loadConfig, type PublicConfig } from "@/lib/config";
import { pathAfterAuth } from "@/lib/destination";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function Entrar() {
  usePageTitle("Entrar");
  const { loading, me, refresh } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [config, setConfig] = useState<PublicConfig | null>(null);

  useEffect(() => {
    loadConfig().then(setConfig).catch(() => setConfig(null));
  }, []);

  if (!loading && me) return <Navigate to={pathAfterAuth(me)} replace />;

  async function submit(nextEmail = email, nextPassword = password) {
    setPending(true);
    try {
      await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email: nextEmail, password: nextPassword }) });
      const session = await refresh();
      const requested = (location.state as { from?: string } | null)?.from;
      navigate(session ? pathAfterAuth(session, requested) : "/entrar");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível entrar");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen bg-casa-paper">
      <SiteHeader />
      <main className="mx-auto max-w-md px-4 py-14">
        <h1 className="font-serif text-4xl">Entrar</h1>
        <p className="mt-2 text-sm text-muted-foreground">A senha fica protegida no servidor. O navegador guarda só a sessão.</p>
        <form
          className="mt-6 space-y-3"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            submit();
          }}
        >
          <Input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="E-mail" aria-label="E-mail" />
          <Input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Senha" aria-label="Senha" />
          <Button type="submit" className="w-full" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</Button>
        </form>
        {config?.demo && (
          <div className="mt-6 rounded-2xl border border-casa-sand bg-white p-4 text-sm">
            <p className="font-medium">Demonstração neste computador</p>
            <p className="mt-1 text-muted-foreground">Corretora: {config.demo.email}</p>
            <p className="text-muted-foreground">Cliente: {config.demo.clientEmail}</p>
            <Button
              type="button"
              variant="outline"
              className="mt-3 w-full"
              onClick={() => {
                setEmail(config.demo!.email);
                setPassword(config.demo!.password);
                submit(config.demo!.email, config.demo!.password);
              }}
            >
              Entrar como Helena
            </Button>
          </div>
        )}
        <p className="mt-4 text-sm">Não tem conta? <Link className="underline" to="/cadastrar">Criar teste grátis</Link></p>
      </main>
    </div>
  );
}
