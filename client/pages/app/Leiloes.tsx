import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { propertyPlace } from "@shared/format";
import { formatBRL } from "@shared/money";
import type { Property, ReactionRecord } from "@shared/types";
import { ApiError, api } from "@/lib/api";
import { readSpreadsheet } from "@/lib/spreadsheet";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function Leiloes() {
  usePageTitle("Leilões da Caixa");
  const { me } = useSession();
  const [properties, setProperties] = useState<Property[]>([]);
  const [reactions, setReactions] = useState<ReactionRecord[]>([]);
  const [cidade, setCidade] = useState("");
  const [modalidade, setModalidade] = useState("");
  const [teto, setTeto] = useState("");
  const [financiamento, setFinanciamento] = useState(false);

  async function load() {
    const data = await api<{ properties: Property[]; reactions: ReactionRecord[] }>("/api/properties?origin=caixa");
    setProperties(data.properties);
    setReactions(data.reactions);
  }

  useEffect(() => {
    load().catch((error) => toast.error(error instanceof ApiError ? error.message : "Erro ao carregar"));
  }, []);

  const modalities = useMemo(() => Array.from(new Set(properties.map((property) => property.modalidade).filter(Boolean))), [properties]);
  const visible = properties.filter((property) => {
    if (cidade && !`${property.cidade} ${property.bairro}`.toLowerCase().includes(cidade.toLowerCase())) return false;
    if (modalidade && property.modalidade !== modalidade) return false;
    if (financiamento && !property.aceitaFinanciamento) return false;
    const max = Number(String(teto).replace(/\D/g, ""));
    if (max && property.valorCentavos > max * 100) return false;
    return true;
  });

  async function onImport(file: File) {
    try {
      const rows = await readSpreadsheet(file);
      const result = await api<{ inserted: number; skipped: number }>("/api/properties/import", {
        method: "POST",
        body: JSON.stringify({ rows, origin: "caixa" }),
      });
      toast.success(`${result.inserted} imóveis da lista importados, ${result.skipped} ignorados`);
      await load();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível importar");
    }
  }

  return (
    <div>
      <h1 className="font-serif text-4xl">Leilões da Caixa</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Baixe a lista de imóveis no site de venda da Caixa, no seu estado, e importe o CSV ou Excel aqui. O Melhor Casa não entra no site da Caixa por você. Os cartões marcados como exemplo são fictícios, para a tela não começar vazia.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {me?.user.role === "owner" && (
          <label className="inline-flex h-10 cursor-pointer items-center rounded-md bg-casa-forest px-3 text-sm text-white">
            Importar lista oficial
            <input className="hidden" type="file" accept=".xlsx,.xls,.csv" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onImport(file);
            }} />
          </label>
        )}
        <a className="inline-flex h-10 items-center rounded-md border border-input px-3 text-sm" href="/exemplos/lista-caixa-exemplo.csv">Arquivo de exemplo</a>
      </div>
      <div className="mt-4 grid gap-2 md:grid-cols-4">
        <Input value={cidade} onChange={(event) => setCidade(event.target.value)} placeholder="Cidade ou bairro" aria-label="Cidade ou bairro" />
        <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={modalidade} onChange={(event) => setModalidade(event.target.value)} aria-label="Modalidade">
          <option value="">Todas as modalidades</option>
          {modalities.map((item) => <option key={item}>{item}</option>)}
        </select>
        <Input value={teto} onChange={(event) => setTeto(event.target.value)} placeholder="Preço até (R$)" aria-label="Preço máximo" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={financiamento} onChange={(event) => setFinanciamento(event.target.checked)} />
          Aceita financiamento
        </label>
      </div>
      <div className="mt-6 grid gap-3">
        {visible.map((property) => {
          const mine = reactions.find((reaction) => reaction.propertyId === property.id && reaction.userId === me?.user.id);
          return (
            <article key={property.id} className="rounded-2xl border border-casa-sand bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-casa-clay">{property.modalidade || "Caixa"} {property.dataLeilao && `· ${property.dataLeilao}`}</p>
                  <h2 className="font-serif text-2xl">{property.nome}</h2>
                  <p className="text-sm text-muted-foreground">{propertyPlace(property)}</p>
                  <p className="mt-1">{formatBRL(property.valorCentavos)} · {[property.m2 && `${property.m2} m²`, property.quartos && `${property.quartos} quartos`].filter(Boolean).join(" · ")}</p>
                  {property.aceitaFinanciamento && <p className="text-sm">Aceita financiamento</p>}
                  {property.notas && <p className="mt-2 text-sm text-muted-foreground">{property.notas}</p>}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant={mine?.kind === "like" ? "default" : "outline"} onClick={async () => {
                    await api(`/api/properties/${property.id}/reactions`, { method: "POST", body: JSON.stringify({ kind: "like" }) });
                    await load();
                  }}>Curtir</Button>
                  <Button size="sm" variant={mine?.kind === "dislike" ? "default" : "outline"} onClick={async () => {
                    await api(`/api/properties/${property.id}/reactions`, { method: "POST", body: JSON.stringify({ kind: "dislike" }) });
                    await load();
                  }}>Rejeitar</Button>
                </div>
              </div>
            </article>
          );
        })}
        {visible.length === 0 && <p className="text-sm text-muted-foreground">Nenhum imóvel da Caixa com esse filtro.</p>}
      </div>
    </div>
  );
}
