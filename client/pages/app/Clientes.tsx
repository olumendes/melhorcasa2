import { FormEvent, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { toast } from "sonner";
import { parseMoneyToCents } from "@shared/money";
import { formatBRL } from "@shared/money";
import type { PublicUser } from "@shared/types";
import { ApiError, api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function Clientes() {
  usePageTitle("Clientes");
  const { me } = useSession();
  const [clients, setClients] = useState<PublicUser[]>([]);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  async function load() {
    const data = await api<{ clients: PublicUser[] }>("/api/clients");
    setClients(data.clients);
  }

  useEffect(() => {
    if (me?.user.role !== "owner") return;
    load().catch((error) => toast.error(error instanceof ApiError ? error.message : "Erro ao carregar"));
  }, [me]);

  if (me && me.user.role !== "owner") return <Navigate to="/app" replace />;

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    try {
      await api("/api/clients", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          password: form.get("password"),
          prefs: {
            priceMaxCentavos: parseMoneyToCents(form.get("price")),
            m2: Number(form.get("m2")) || null,
            quartos: Number(form.get("quartos")) || null,
            banheiros: Number(form.get("banheiros")) || null,
            vagas: Number(form.get("vagas")) || null,
            distanciaKm: Number(form.get("distancia")) || null,
            bairros: String(form.get("bairros") || ""),
            cidades: String(form.get("cidades") || ""),
          },
        }),
      });
      formEl.reset();
      toast.success("Cliente cadastrado. Passe a senha para ele entrar.");
      await load();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível cadastrar");
    }
  }

  async function onEdit(event: FormEvent<HTMLFormElement>, client: PublicUser) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api(`/api/clients/${client.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: form.get("name"),
          prefs: {
            priceMaxCentavos: parseMoneyToCents(form.get("price")),
            m2: Number(form.get("m2")) || null,
            quartos: Number(form.get("quartos")) || null,
            banheiros: Number(form.get("banheiros")) || null,
            vagas: Number(form.get("vagas")) || null,
            distanciaKm: Number(form.get("distancia")) || null,
            bairros: String(form.get("bairros") || ""),
            cidades: String(form.get("cidades") || ""),
          },
        }),
      });
      setEditing(null);
      toast.success("Perfil atualizado");
      await load();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar");
    }
  }

  return (
    <div>
      <h1 className="font-serif text-4xl">Clientes</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Cada cliente entra com o próprio e-mail, vê a mesma carteira e tem curtidas separadas. O perfil alimenta o ranking, o match e os alertas.</p>
      <form onSubmit={onCreate} className="mt-4 grid gap-2 rounded-2xl border border-casa-sand bg-white p-4 md:grid-cols-3">
        <Input name="name" required placeholder="Nome" aria-label="Nome do cliente" />
        <Input name="email" type="email" required placeholder="E-mail" aria-label="E-mail do cliente" />
        <Input name="password" required minLength={8} placeholder="Senha inicial" aria-label="Senha do cliente" />
        <Input name="price" placeholder="Orçamento máximo (R$)" aria-label="Orçamento" />
        <Input name="m2" placeholder="m² mínimos" aria-label="Metragem mínima" />
        <Input name="quartos" placeholder="Quartos" aria-label="Quartos" />
        <Input name="banheiros" placeholder="Banheiros" aria-label="Banheiros" />
        <Input name="vagas" placeholder="Vagas" aria-label="Vagas" />
        <Input name="distancia" placeholder="Distância máxima (km)" aria-label="Distância" />
        <Input name="bairros" placeholder="Bairros, separados por vírgula" aria-label="Bairros" />
        <Input name="cidades" placeholder="Cidades, separadas por vírgula" aria-label="Cidades" />
        <Button type="submit">Adicionar cliente</Button>
      </form>
      <ul className="mt-6 space-y-3">
        {clients.map((client) => (
          <li key={client.id} className="rounded-2xl bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium">{client.name}</p>
                <p className="text-sm text-muted-foreground">{client.email}</p>
                <p className="mt-1 text-sm">
                  {[
                    client.prefs.priceMaxCentavos ? `até ${formatBRL(client.prefs.priceMaxCentavos)}` : "",
                    client.prefs.quartos ? `${client.prefs.quartos} quartos` : "",
                    client.prefs.bairros.join(", "),
                    client.prefs.cidades.join(", "),
                  ].filter(Boolean).join(" · ") || "Sem filtros no perfil"}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing(editing === client.id ? null : client.id)}>Editar perfil</Button>
                {confirmId === client.id ? (
                  <Button size="sm" variant="destructive" onClick={async () => {
                    await api(`/api/clients/${client.id}`, { method: "DELETE" });
                    setConfirmId(null);
                    await load();
                  }}>Confirmar</Button>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setConfirmId(client.id)}>Remover</Button>
                )}
              </div>
            </div>
            {editing === client.id && (
              <form onSubmit={(event) => onEdit(event, client)} className="mt-3 grid gap-2 md:grid-cols-3">
                <Input name="name" defaultValue={client.name} aria-label="Nome" />
                <Input name="price" defaultValue={client.prefs.priceMaxCentavos ? String(client.prefs.priceMaxCentavos / 100) : ""} placeholder="Orçamento (R$)" aria-label="Orçamento" />
                <Input name="m2" defaultValue={client.prefs.m2 || ""} placeholder="m²" aria-label="Metragem" />
                <Input name="quartos" defaultValue={client.prefs.quartos || ""} placeholder="Quartos" aria-label="Quartos" />
                <Input name="banheiros" defaultValue={client.prefs.banheiros || ""} placeholder="Banheiros" aria-label="Banheiros" />
                <Input name="vagas" defaultValue={client.prefs.vagas || ""} placeholder="Vagas" aria-label="Vagas" />
                <Input name="distancia" defaultValue={client.prefs.distanciaKm || ""} placeholder="Distância km" aria-label="Distância" />
                <Input name="bairros" defaultValue={client.prefs.bairros.join(", ")} placeholder="Bairros" aria-label="Bairros" />
                <Input name="cidades" defaultValue={client.prefs.cidades.join(", ")} placeholder="Cidades" aria-label="Cidades" />
                <Button type="submit">Salvar perfil</Button>
              </form>
            )}
          </li>
        ))}
        {clients.length === 0 && <li className="text-sm text-muted-foreground">Nenhum cliente ainda.</li>}
      </ul>
    </div>
  );
}
