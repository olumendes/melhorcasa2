import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { propertyPlace } from "@shared/format";
import { formatBRL, parseMoneyToCents } from "@shared/money";
import type { Property, ReactionRecord, SavingsState } from "@shared/types";
import { ApiError, api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";
import { PropertyPhoto } from "@/components/PropertyPhoto";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ENTRADA = 0.3;
const ITBI = 0.05;
const CARTORIO = 0.01;

function upfront(cents: number) {
  return Math.round(cents * (ENTRADA + ITBI + CARTORIO));
}

function monthsUntil(date: string) {
  const target = new Date(`${date}T00:00:00`);
  const now = new Date();
  const months = (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth());
  return Math.max(1, months);
}

export default function Cofrinho() {
  usePageTitle("Cofrinho");
  const { me } = useSession();
  const [savings, setSavings] = useState<SavingsState>({ totalCentavos: 0, goals: [] });
  const [properties, setProperties] = useState<Property[]>([]);
  const [reactions, setReactions] = useState<ReactionRecord[]>([]);
  const [amount, setAmount] = useState("");

  async function load() {
    const [saved, portfolio] = await Promise.all([
      api<SavingsState>("/api/savings"),
      api<{ properties: Property[]; reactions: ReactionRecord[] }>("/api/properties"),
    ]);
    setSavings(saved);
    setProperties(portfolio.properties);
    setReactions(portfolio.reactions);
  }

  useEffect(() => {
    load().catch((error) => toast.error(error instanceof ApiError ? error.message : "Erro ao carregar"));
  }, []);

  const liked = reactions
    .filter((reaction) => reaction.userId === me?.user.id && reaction.kind === "like")
    .map((reaction) => properties.find((property) => property.id === reaction.propertyId))
    .filter(Boolean) as Property[];

  async function onDeposit(event: FormEvent) {
    event.preventDefault();
    try {
      setSavings(await api<SavingsState>("/api/savings/deposit", {
        method: "POST",
        body: JSON.stringify({ amountCentavos: parseMoneyToCents(amount) }),
      }));
      setAmount("");
      toast.success("Valor guardado no cofrinho");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível guardar");
    }
  }

  return (
    <div>
      <h1 className="font-serif text-4xl">Cofrinho</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Estimativa para planejar a compra dos imóveis que você curtiu: 30% de entrada, 5% de ITBI e 1% de cartório. As alíquotas reais mudam por cidade — isto não é orientação fiscal.
      </p>
      <div className="mt-6 rounded-3xl bg-casa-forest p-6 text-white">
        <p className="text-sm text-white/70">Guardado</p>
        <p className="font-serif text-5xl">{formatBRL(savings.totalCentavos)}</p>
        <form onSubmit={onDeposit} className="mt-4 flex max-w-md gap-2">
          <Input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Valor em reais" aria-label="Valor para guardar" className="bg-white text-casa-ink" />
          <Button type="submit" className="bg-white text-casa-forest hover:bg-casa-sand">Guardar</Button>
        </form>
      </div>
      <ul className="mt-6 space-y-3">
        {liked.map((property) => {
          const goal = savings.goals.find((item) => item.propertyId === property.id);
          const total = upfront(property.valorCentavos);
          const missing = Math.max(0, total - savings.totalCentavos);
          const monthly = goal ? Math.round(missing / monthsUntil(goal.targetDate)) : 0;
          return (
            <li key={property.id} className="flex gap-3 rounded-2xl bg-white p-4">
              <PropertyPhoto property={property} className="h-16 w-24 rounded-md" />
              <div>
              <p className="font-medium">{property.nome}</p>
              <p className="text-sm text-muted-foreground">{propertyPlace(property)} · {formatBRL(property.valorCentavos)}</p>
              <p className="mt-2 text-sm">Para entrar: {formatBRL(total)} · Falta {formatBRL(missing)}</p>
              <label className="mt-3 block text-sm">
                Data da meta
                <input
                  type="date"
                  className="mt-1 block h-10 rounded-md border border-input px-3"
                  value={goal?.targetDate || ""}
                  onChange={async (event) => {
                    setSavings(await api<SavingsState>("/api/savings/goals", {
                      method: "PUT",
                      body: JSON.stringify({ propertyId: property.id, targetDate: event.target.value }),
                    }));
                  }}
                />
              </label>
              {goal && <p className="mt-2 text-sm">Cerca de {formatBRL(monthly)} por mês até {new Date(`${goal.targetDate}T00:00:00`).toLocaleDateString("pt-BR")}.</p>}
              </div>
            </li>
          );
        })}
        {liked.length === 0 && <li className="text-sm text-muted-foreground">Curta um imóvel na carteira, no Match ou nos leilões para acompanhar a entrada aqui.</li>}
      </ul>
    </div>
  );
}
