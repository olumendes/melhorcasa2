import { FormEvent, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ApiError, api } from "@/lib/api";
import { pathAfterAuth } from "@/lib/destination";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function Cadastrar() {
  usePageTitle("Criar conta");
  const { loading, me, refresh } = useSession();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  if (!loading && me) return <Navigate to={pathAfterAuth(me)} replace />;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      await api("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          accountName: form.get("accountName"),
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const session = await refresh();
      if (session?.account.access) toast.success("Conta liberada");
      else toast.success("Conta criada. Peça a liberação no WhatsApp.");
      navigate(session ? pathAfterAuth(session) : "/acesso");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível criar a conta");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen bg-casa-paper">
      <SiteHeader />
      <main className="mx-auto max-w-md px-4 py-14">
        <h1 className="font-serif text-4xl">Criar conta</h1>
        <p className="mt-2 text-sm text-muted-foreground">A conta nasce sem acesso à ferramenta. Depois do cadastro, peça a liberação no WhatsApp do Luan.</p>
        <form onSubmit={onSubmit} className="mt-6 space-y-3">
          <Input name="name" required minLength={2} placeholder="Seu nome" aria-label="Seu nome" />
          <Input name="accountName" placeholder="Nome da imobiliária (opcional)" aria-label="Nome da imobiliária" />
          <Input name="email" type="email" required placeholder="E-mail" aria-label="E-mail" />
          <Input name="password" type="password" required minLength={8} placeholder="Senha (mínimo 8)" aria-label="Senha" />
          <Button type="submit" className="w-full" disabled={pending}>{pending ? "Criando…" : "Criar conta"}</Button>
        </form>
        <p className="mt-4 text-sm">Já tem conta? <Link className="underline" to="/entrar">Entrar</Link></p>
      </main>
    </div>
  );
}
