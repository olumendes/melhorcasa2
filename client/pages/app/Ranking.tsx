import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { propertyPlace } from "@shared/format";
import { formatBRL } from "@shared/money";
import { scoreProperty } from "@shared/ranking";
import type { Property, PublicUser, ReactionRecord } from "@shared/types";
import { ApiError, api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";
import { PropertyPhoto } from "@/components/PropertyPhoto";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export default function Ranking() {
  usePageTitle("Ranking");
  const { me } = useSession();
  const [properties, setProperties] = useState<Property[]>([]);
  const [reactions, setReactions] = useState<ReactionRecord[]>([]);
  const [clients, setClients] = useState<PublicUser[]>([]);
  const [clientId, setClientId] = useState("");
  const [onlyLikes, setOnlyLikes] = useState(true);
  const [dragging, setDragging] = useState<string | null>(null);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!me) return;
    api<{ properties: Property[]; reactions: ReactionRecord[] }>("/api/properties")
      .then((data) => {
        setProperties(data.properties);
        setReactions(data.reactions);
      })
      .catch((error) => toast.error(error instanceof ApiError ? error.message : "Erro ao carregar"));
    if (me.user.role === "owner") {
      api<{ clients: PublicUser[] }>("/api/clients").then((data) => {
        setClients(data.clients);
        setClientId((current) => current || data.clients[0]?.id || "");
      }).catch(() => setClients([]));
    }
  }, [me]);

  const selected = me?.user.role === "client" ? me.user : clients.find((client) => client.id === clientId);
  const ranked = useMemo(() => {
    const prefs = selected?.prefs;
    const liked = new Set(reactions.filter((reaction) => reaction.userId === selected?.id && reaction.kind === "like").map((reaction) => reaction.propertyId));
    const source = onlyLikes && selected ? properties.filter((property) => liked.has(property.id)) : properties;
    const list = (source.length ? source : properties).map((property) => ({
      property,
      score: prefs ? scoreProperty(property, prefs) : { score: 0, reasons: ["Sem perfil"] },
    }));
    return list.sort((a, b) => {
      const priorityA = a.property.prioridade || 9999;
      const priorityB = b.property.prioridade || 9999;
      if (priorityA !== priorityB) return priorityA - priorityB;
      return b.score.score - a.score.score;
    });
  }, [properties, reactions, selected, onlyLikes]);

  async function persist(next: typeof ranked) {
    const ids = [
      ...next.map((item) => item.property.id),
      ...properties.map((property) => property.id).filter((id) => !next.some((item) => item.property.id === id)),
    ];
    setProperties((current) => {
      const order = new Map(ids.map((id, index) => [id, index + 1]));
      return current.map((property) => ({ ...property, prioridade: order.get(property.id) || property.prioridade }));
    });
    try {
      await api("/api/properties/reorder", { method: "POST", body: JSON.stringify({ ids }) });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar a ordem");
    }
  }

  return (
    <div>
      <h1 className="font-serif text-4xl">Ranking</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">A ordem é a prioridade do corretor. A nota mostra o quanto o imóvel encaixa no perfil do cliente escolhido.</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        {me?.user.role === "owner" && (
          <label className="text-sm">
            Perfil
            <select className="mt-1 block h-10 rounded-md border border-input bg-background px-3" value={clientId} onChange={(event) => setClientId(event.target.value)} aria-label="Perfil do cliente">
              {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
            </select>
          </label>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyLikes} onChange={(event) => setOnlyLikes(event.target.checked)} />
          Só curtidas
        </label>
      </div>
      <ol className="mt-6 space-y-3">
        {ranked.map((item, index) => (
          <li
            key={item.property.id}
            draggable={me?.user.role === "owner"}
            onDragStart={() => setDragging(item.property.id)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (!dragging || dragging === item.property.id || me?.user.role !== "owner") return;
              const next = [...ranked];
              const from = next.findIndex((entry) => entry.property.id === dragging);
              const to = index;
              const [moved] = next.splice(from, 1);
              next.splice(to, 0, moved);
              setDragging(null);
              persist(next);
            }}
            className="rounded-2xl border border-casa-sand bg-white p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex gap-3">
                <PropertyPhoto property={item.property} className="h-16 w-24 rounded-md" />
              <div>
                <p className="text-sm text-muted-foreground">{me?.user.role === "owner" ? "Arraste · " : ""}Prioridade {index + 1}</p>
                <h2 className="font-serif text-2xl">{item.property.nome}</h2>
                <p className="text-sm text-muted-foreground">{propertyPlace(item.property)} · {formatBRL(item.property.valorCentavos)}</p>
              </div>
              </div>
              <p className="font-serif text-4xl text-casa-forest">{item.score.score}</p>
            </div>
            <p className="mt-2 text-sm">{item.score.reasons.join(" · ")}</p>
            {me?.user.role === "owner" && (
              noteId === item.property.id ? (
                <div className="mt-3 space-y-2">
                  <Textarea value={note} onChange={(event) => setNote(event.target.value)} aria-label="Nota do imóvel" />
                  <Button
                    size="sm"
                    onClick={async () => {
                      await api(`/api/properties/${item.property.id}`, { method: "PATCH", body: JSON.stringify({ notas: note }) });
                      setProperties((current) => current.map((property) => property.id === item.property.id ? { ...property, notas: note } : property));
                      setNoteId(null);
                      toast.success("Nota salva");
                    }}
                  >
                    Salvar nota
                  </Button>
                </div>
              ) : (
                <button
                  className="mt-2 text-left text-sm text-muted-foreground underline"
                  onClick={() => { setNoteId(item.property.id); setNote(item.property.notas); }}
                >
                  {item.property.notas || "Escrever nota"}
                </button>
              )
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
