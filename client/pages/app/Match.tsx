import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { propertyPlace } from "@shared/format";
import { formatBRL } from "@shared/money";
import type { MatchRecord, Property, PublicUser, ReactionRecord } from "@shared/types";
import { ApiError, api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";
import { PropertyPhoto } from "@/components/PropertyPhoto";
import { Button } from "@/components/ui/button";

interface Portfolio {
  properties: Property[];
  reactions: ReactionRecord[];
  matches: MatchRecord[];
}

export default function Match() {
  usePageTitle("Modo Match");
  const { me } = useSession();
  const [data, setData] = useState<Portfolio | null>(null);
  const [clients, setClients] = useState<PublicUser[]>([]);
  const [clientId, setClientId] = useState("");
  const [pending, setPending] = useState(false);

  async function load() {
    const portfolio = await api<Portfolio>("/api/properties");
    setData(portfolio);
    if (me?.user.role === "owner") {
      const response = await api<{ clients: PublicUser[] }>("/api/clients");
      setClients(response.clients);
      setClientId((current) => current || response.clients[0]?.id || "");
    } else if (me) {
      setClientId(me.user.id);
    }
  }

  useEffect(() => {
    if (!me) return;
    load().catch((error) => toast.error(error instanceof ApiError ? error.message : "Erro ao carregar"));
  }, [me]);

  const personId = me?.user.role === "client" ? me.user.id : clientId;
  const deck = useMemo(() => {
    if (!data || !personId) return [];
    const reacted = new Set(data.reactions.filter((reaction) => reaction.userId === personId).map((reaction) => reaction.propertyId));
    return data.properties.filter((property) => !reacted.has(property.id));
  }, [data, personId]);
  const current = deck[0];
  const matches = (data?.matches || []).filter((match) => match.clientId === personId);
  const likes = (data?.reactions || []).filter((reaction) => reaction.userId === personId && reaction.kind === "like");

  async function react(kind: "like" | "dislike") {
    if (!current || !personId) return;
    setPending(true);
    try {
      const result = await api<{ matched: boolean }>(`/api/properties/${current.id}/reactions`, {
        method: "POST",
        body: JSON.stringify({ kind, clientId: me?.user.role === "owner" ? personId : undefined }),
      });
      if (result.matched) toast.success(`Deu match em ${current.nome}`);
      else toast.success(kind === "like" ? "Curtida registrada" : "Imóvel rejeitado");
      await load();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível registrar");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <h1 className="font-serif text-4xl">Modo Match</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        O match acontece entre o corretor e o cliente: o imóvel precisa estar em destaque e o cliente precisa curtir. Curtida sem destaque fica guardada; rejeitada sai do caminho.
      </p>
      {me?.user.role === "owner" && (
        clients.length === 0 ? (
          <p className="mt-4 rounded-xl bg-casa-sand px-4 py-3 text-sm">Cadastre um cliente para rodar o Match. <Link className="underline" to="/app/clientes">Ir para clientes</Link></p>
        ) : (
          <label className="mt-4 block max-w-sm text-sm">
            Cliente
            <select className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={clientId} onChange={(event) => setClientId(event.target.value)} aria-label="Cliente">
              {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
            </select>
          </label>
        )
      )}

      {current ? (
        <article className="mt-6 max-w-xl overflow-hidden rounded-3xl border border-casa-sand bg-white">
          <PropertyPhoto property={current} large />
          <div className="p-6">
          <p className="text-sm uppercase tracking-wide text-casa-clay">{current.destaque ? "Em destaque — curtida vira match" : "Sem destaque"}</p>
          <h2 className="mt-2 font-serif text-3xl">{current.nome}</h2>
          <p className="mt-2 text-2xl">{formatBRL(current.valorCentavos)}</p>
          <p className="mt-1 text-sm text-muted-foreground">{propertyPlace(current)}</p>
          <p className="mt-3 text-sm">{[current.m2 && `${current.m2} m²`, current.quartos && `${current.quartos} quartos`, current.banheiros && `${current.banheiros} banheiros`, current.vagas && `${current.vagas} vagas`].filter(Boolean).join(" · ")}</p>
          <div className="mt-6 flex gap-3">
            <Button variant="outline" disabled={pending} onClick={() => react("dislike")}>Rejeitar</Button>
            <Button disabled={pending} onClick={() => react("like")}>Curtir</Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{deck.length} imóvel(is) ainda sem opinião deste cliente.</p>
          </div>
        </article>
      ) : (
        <p className="mt-6 text-sm text-muted-foreground">Nenhum imóvel novo para este cliente. As opiniões já dadas estão abaixo.</p>
      )}

      <section className="mt-8">
        <h2 className="font-serif text-2xl">Matches</h2>
        <ul className="mt-3 space-y-2">
          {matches.map((match) => {
            const property = data?.properties.find((item) => item.id === match.propertyId);
            return <li key={match.propertyId} className="flex items-center gap-3 rounded-xl bg-white px-4 py-3">{property && <PropertyPhoto property={property} className="h-12 w-16 rounded-md" />} <span>{property?.nome || "Imóvel"} · {property ? formatBRL(property.valorCentavos) : ""}</span></li>;
          })}
          {matches.length === 0 && <li className="text-sm text-muted-foreground">Ainda não há match.</li>}
        </ul>
      </section>
      <section className="mt-6">
        <h2 className="font-serif text-2xl">Curtidas</h2>
        <ul className="mt-3 space-y-2">
          {likes.map((like) => {
            const property = data?.properties.find((item) => item.id === like.propertyId);
            const matched = matches.some((match) => match.propertyId === like.propertyId);
            return <li key={like.propertyId} className="rounded-xl bg-white px-4 py-3">{property?.nome} {matched ? "· match" : "· ainda sem destaque"}</li>;
          })}
          {likes.length === 0 && <li className="text-sm text-muted-foreground">Nenhuma curtida.</li>}
        </ul>
      </section>
    </div>
  );
}
