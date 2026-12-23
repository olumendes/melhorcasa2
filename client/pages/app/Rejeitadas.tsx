import { useEffect, useState } from "react";
import { toast } from "sonner";
import { propertyPlace } from "@shared/format";
import { formatBRL } from "@shared/money";
import type { Property, PublicUser, ReactionRecord } from "@shared/types";
import { ApiError, api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";
import { Button } from "@/components/ui/button";

export default function Rejeitadas() {
  usePageTitle("Rejeitadas");
  const { me } = useSession();
  const [properties, setProperties] = useState<Property[]>([]);
  const [reactions, setReactions] = useState<ReactionRecord[]>([]);
  const [clients, setClients] = useState<PublicUser[]>([]);
  const [personId, setPersonId] = useState("");

  async function load() {
    const data = await api<{ properties: Property[]; reactions: ReactionRecord[] }>("/api/properties");
    setProperties(data.properties);
    setReactions(data.reactions);
  }

  useEffect(() => {
    if (!me) return;
    load().catch((error) => toast.error(error instanceof ApiError ? error.message : "Erro ao carregar"));
    if (me.user.role === "owner") {
      api<{ clients: PublicUser[] }>("/api/clients")
        .then((data) => {
          setClients(data.clients);
          setPersonId(data.clients[0]?.id || me.user.id);
        })
        .catch(() => setClients([]));
    } else {
      setPersonId(me.user.id);
    }
  }, [me]);

  const rejected = reactions
    .filter((reaction) => reaction.userId === personId && reaction.kind === "dislike")
    .map((reaction) => properties.find((property) => property.id === reaction.propertyId))
    .filter(Boolean) as Property[];

  return (
    <div>
      <h1 className="font-serif text-4xl">Rejeitadas</h1>
      <p className="mt-2 text-sm text-muted-foreground">Imóveis que essa pessoa descartou. Dá para devolver à fila do Match.</p>
      {me?.user.role === "owner" && (
        <select className="mt-4 h-10 rounded-md border border-input bg-background px-3 text-sm" value={personId} onChange={(event) => setPersonId(event.target.value)} aria-label="Pessoa">
          <option value={me.user.id}>Minhas rejeições</option>
          {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
        </select>
      )}
      <ul className="mt-6 space-y-3">
        {rejected.map((property) => (
          <li key={property.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3">
            <div>
              <p className="font-medium">{property.nome}</p>
              <p className="text-sm text-muted-foreground">{propertyPlace(property)} · {formatBRL(property.valorCentavos)}</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                const query = me?.user.role === "owner" && personId !== me.user.id ? `?clientId=${personId}` : "";
                await api(`/api/properties/${property.id}/reactions${query}`, { method: "DELETE" });
                toast.success("Voltou para a fila");
                await load();
              }}
            >
              Desfazer
            </Button>
          </li>
        ))}
        {rejected.length === 0 && <li className="text-sm text-muted-foreground">Nenhuma rejeição.</li>}
      </ul>
    </div>
  );
}
