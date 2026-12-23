import { FormEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { formatBRL } from "@shared/money";
import { parseMoneyToCents } from "@shared/money";
import { propertyPlace } from "@shared/format";
import type { MatchRecord, Property, ReactionRecord } from "@shared/types";
import { ApiError, api } from "@/lib/api";
import { downloadPortfolio, readSpreadsheet } from "@/lib/spreadsheet";
import { useSession } from "@/lib/session";
import { usePageTitle } from "@/lib/title";
import { PropertyPhoto } from "@/components/PropertyPhoto";
import { compressImage } from "@/lib/photo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface Portfolio {
  properties: Property[];
  reactions: ReactionRecord[];
  matches: MatchRecord[];
}

const emptyForm = {
  id: "",
  nome: "",
  valor: "",
  m2: "",
  quartos: "",
  banheiros: "",
  vagas: "",
  bairro: "",
  cidade: "Belo Horizonte",
  uf: "MG",
  localizacao: "",
  tipo: "Apartamento",
  notas: "",
  destaque: false,
  imagem: "",
  temFoto: false,
};

export default function Carteira() {
  usePageTitle("Carteira");
  const { me } = useSession();
  const owner = me?.user.role === "owner";
  const [data, setData] = useState<Portfolio | null>(null);
  const [q, setQ] = useState("");
  const [origin, setOrigin] = useState("todas");
  const [form, setForm] = useState(emptyForm);
  const [open, setOpen] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [detail, setDetail] = useState<Property | null>(null);

  async function load() {
    setData(await api<Portfolio>("/api/properties"));
  }

  useEffect(() => {
    load().catch((error) => toast.error(error instanceof ApiError ? error.message : "Erro ao carregar"));
  }, []);

  const visible = useMemo(() => {
    const query = q.trim().toLowerCase();
    return (data?.properties || []).filter((property) => {
      if (origin === "caixa" && property.origin !== "caixa") return false;
      if (origin === "carteira" && property.origin === "caixa") return false;
      if (!query) return true;
      return `${property.nome} ${property.bairro} ${property.cidade} ${property.modalidade}`.toLowerCase().includes(query);
    });
  }, [data, q, origin]);

  function edit(property: Property) {
    setForm({
      id: property.id,
      nome: property.nome,
      valor: String(property.valorCentavos / 100),
      m2: String(property.m2 || ""),
      quartos: String(property.quartos || ""),
      banheiros: String(property.banheiros || ""),
      vagas: String(property.vagas || ""),
      bairro: property.bairro,
      cidade: property.cidade,
      uf: property.uf,
      localizacao: property.localizacao,
      tipo: property.tipo,
      notas: property.notas,
      destaque: property.destaque,
      imagem: property.imagem,
      temFoto: property.temFoto,
    });
    setPhotoFile(null);
    setRemovePhoto(false);
    setOpen(true);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const payload = {
      nome: form.nome,
      valorCentavos: parseMoneyToCents(form.valor),
      m2: Number(form.m2) || 0,
      quartos: Number(form.quartos) || 0,
      banheiros: Number(form.banheiros) || 0,
      vagas: Number(form.vagas) || 0,
      bairro: form.bairro,
      cidade: form.cidade,
      uf: form.uf,
      localizacao: form.localizacao,
      tipo: form.tipo,
      notas: form.notas,
      destaque: form.destaque,
      imagem: form.imagem,
    };
    try {
      let savedId = form.id;
      if (form.id) await api(`/api/properties/${form.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      else {
        const created = await api<{ property: Property }>("/api/properties", { method: "POST", body: JSON.stringify(payload) });
        savedId = created.property.id;
      }
      if (removePhoto) await api(`/api/properties/${savedId}/foto`, { method: "DELETE" });
      if (photoFile) {
        const compressed = await compressImage(photoFile);
        await api(`/api/properties/${savedId}/foto`, { method: "POST", body: JSON.stringify(compressed) });
      }
      toast.success(form.id ? "Imóvel atualizado" : "Imóvel cadastrado");
      setOpen(false);
      setPhotoFile(null);
      setRemovePhoto(false);
      setForm(emptyForm);
      await load();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar");
    }
  }

  async function onImport(file: File) {
    try {
      const rows = await readSpreadsheet(file);
      const result = await api<{ inserted: number; skipped: number }>("/api/properties/import", {
        method: "POST",
        body: JSON.stringify({ rows, origin: "planilha" }),
      });
      toast.success(`${result.inserted} importados, ${result.skipped} ignorados`);
      await load();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível importar");
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl">Carteira</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Imóveis que você cadastra ou importa. A busca de portais saiu do produto: a fonte é a sua carteira e, nos leilões, a lista oficial da Caixa.
          </p>
        </div>
        {owner && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { setForm(emptyForm); setPhotoFile(null); setRemovePhoto(false); setOpen(true); }}>Novo imóvel</Button>
            <Button variant="outline" onClick={() => data && downloadPortfolio(data.properties)}>Exportar Excel</Button>
            <label className="inline-flex h-10 cursor-pointer items-center rounded-md border border-input px-3 text-sm">
              Importar planilha
              <input
                className="hidden"
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) onImport(file);
                }}
              />
            </label>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Buscar por nome, bairro ou cidade" className="max-w-sm" aria-label="Buscar na carteira" />
        <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={origin} onChange={(event) => setOrigin(event.target.value)} aria-label="Origem">
          <option value="todas">Todas as origens</option>
          <option value="carteira">Carteira própria</option>
          <option value="caixa">Caixa</option>
        </select>
        {owner && <a className="self-center text-sm underline" href="/exemplos/carteira-exemplo.csv">Baixar planilha de exemplo</a>}
      </div>

      {open && owner && (
        <form onSubmit={onSubmit} className="mt-4 grid gap-3 rounded-2xl border border-casa-sand bg-white p-4 md:grid-cols-4">
          <Input className="md:col-span-2" required value={form.nome} onChange={(event) => setForm({ ...form, nome: event.target.value })} placeholder="Nome do imóvel" aria-label="Nome do imóvel" />
          <Input value={form.valor} onChange={(event) => setForm({ ...form, valor: event.target.value })} placeholder="Valor (R$)" aria-label="Valor" />
          <Input value={form.tipo} onChange={(event) => setForm({ ...form, tipo: event.target.value })} placeholder="Tipo" aria-label="Tipo" />
          <Input value={form.m2} onChange={(event) => setForm({ ...form, m2: event.target.value })} placeholder="m²" aria-label="Metragem" />
          <Input value={form.quartos} onChange={(event) => setForm({ ...form, quartos: event.target.value })} placeholder="Quartos" aria-label="Quartos" />
          <Input value={form.banheiros} onChange={(event) => setForm({ ...form, banheiros: event.target.value })} placeholder="Banheiros" aria-label="Banheiros" />
          <Input value={form.vagas} onChange={(event) => setForm({ ...form, vagas: event.target.value })} placeholder="Vagas" aria-label="Vagas" />
          <Input value={form.bairro} onChange={(event) => setForm({ ...form, bairro: event.target.value })} placeholder="Bairro" aria-label="Bairro" />
          <Input value={form.cidade} onChange={(event) => setForm({ ...form, cidade: event.target.value })} placeholder="Cidade" aria-label="Cidade" />
          <Input value={form.uf} onChange={(event) => setForm({ ...form, uf: event.target.value })} placeholder="UF" aria-label="UF" />
          <Input className="md:col-span-2" value={form.localizacao} onChange={(event) => setForm({ ...form, localizacao: event.target.value })} placeholder="Endereço" aria-label="Endereço" />
          <Input className="md:col-span-2" value={form.imagem} onChange={(event) => setForm({ ...form, imagem: event.target.value })} placeholder="URL da foto" aria-label="URL da foto" />
          <label className="text-sm md:col-span-2">
            Enviar foto (JPG, PNG ou WebP)
            <input
              className="mt-1 block w-full text-sm"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Enviar foto"
              onChange={(event) => setPhotoFile(event.target.files?.[0] || null)}
            />
          </label>
          {form.temFoto && (
            <label className="flex items-center gap-2 text-sm md:col-span-2">
              <input type="checkbox" checked={removePhoto} onChange={(event) => setRemovePhoto(event.target.checked)} />
              Remover foto enviada
            </label>
          )}
          <Textarea className="md:col-span-4" value={form.notas} onChange={(event) => setForm({ ...form, notas: event.target.value })} placeholder="Notas internas" aria-label="Notas" />
          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <input type="checkbox" checked={form.destaque} onChange={(event) => setForm({ ...form, destaque: event.target.checked })} />
            Em destaque (curtida do cliente vira match)
          </label>
          <div className="flex gap-2 md:col-span-2 md:justify-end">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit">{form.id ? "Salvar" : "Cadastrar"}</Button>
          </div>
        </form>
      )}

      <div className="mt-6 space-y-3 md:hidden">
        {visible.map((property) => (
          <article key={property.id} className="rounded-2xl border border-casa-sand bg-white p-4">
            <div className="flex gap-3">
              <PropertyPhoto property={property} className="h-20 w-24 rounded-lg" />
              <div>
                <p className="font-medium">{property.nome}</p>
                <p className="text-sm text-muted-foreground">{propertyPlace(property)}</p>
                <p className="mt-1">{formatBRL(property.valorCentavos)}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setDetail(property)}>Detalhes</Button>
              {owner && <Button size="sm" variant="outline" onClick={() => edit(property)}>Editar</Button>}
            </div>
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={async () => {
                await api(`/api/properties/${property.id}/reactions`, { method: "POST", body: JSON.stringify({ kind: "like" }) });
                await load();
              }}>Curtir</Button>
              <Button size="sm" variant="outline" onClick={async () => {
                await api(`/api/properties/${property.id}/reactions`, { method: "POST", body: JSON.stringify({ kind: "dislike" }) });
                await load();
              }}>Rejeitar</Button>
            </div>
          </article>
        ))}
      </div>
      <div className="mt-6 hidden overflow-x-auto rounded-2xl border border-casa-sand bg-white md:block">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b text-muted-foreground">
            <tr>
              <th className="px-3 py-3 font-medium">Imóvel</th>
              <th className="px-3 py-3 font-medium">Valor</th>
              <th className="px-3 py-3 font-medium">Detalhes</th>
              <th className="px-3 py-3 font-medium">Sinais</th>
              {owner && <th className="px-3 py-3 font-medium">Ações</th>}
            </tr>
          </thead>
          <tbody>
            {visible.map((property) => {
              const likes = data?.reactions.filter((reaction) => reaction.propertyId === property.id && reaction.kind === "like").length || 0;
              const matched = data?.matches.some((match) => match.propertyId === property.id);
              return (
                <tr key={property.id} className="border-b last:border-0">
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <PropertyPhoto property={property} className="h-14 w-20 rounded-md" />
                      <div>
                        <p className="font-medium">{property.nome}</p>
                        <p className="text-muted-foreground">{propertyPlace(property)}</p>
                        <button type="button" className="text-xs underline" onClick={() => setDetail(property)}>Detalhes</button>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">{formatBRL(property.valorCentavos)}</td>
                  <td className="px-3 py-3">{[property.m2 && `${property.m2} m²`, property.quartos && `${property.quartos} quartos`, property.modalidade].filter(Boolean).join(" · ")}</td>
                  <td className="px-3 py-3">
                    {property.destaque && "Destaque "}
                    {likes > 0 && `${likes} curtida${likes > 1 ? "s" : ""} `}
                    {matched && "Match "}
                    <span className="text-muted-foreground">{property.origin === "caixa" ? "Caixa" : "Carteira"}</span>
                    <div className="mt-2 flex gap-2">
                      <Button
                        size="sm"
                        variant={data?.reactions.some((reaction) => reaction.propertyId === property.id && reaction.userId === me?.user.id && reaction.kind === "like") ? "default" : "outline"}
                        onClick={async () => {
                          await api(`/api/properties/${property.id}/reactions`, { method: "POST", body: JSON.stringify({ kind: "like" }) });
                          await load();
                        }}
                      >
                        Curtir
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await api(`/api/properties/${property.id}/reactions`, { method: "POST", body: JSON.stringify({ kind: "dislike" }) });
                          toast.success("Imóvel rejeitado");
                          await load();
                        }}
                      >
                        Rejeitar
                      </Button>
                    </div>
                  </td>
                  {owner && (
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => edit(property)}>Editar</Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            await api(`/api/properties/${property.id}`, { method: "PATCH", body: JSON.stringify({ destaque: !property.destaque }) });
                            await load();
                          }}
                        >
                          {property.destaque ? "Tirar destaque" : "Destacar"}
                        </Button>
                        {confirmId === property.id ? (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={async () => {
                              await api(`/api/properties/${property.id}`, { method: "DELETE" });
                              setConfirmId(null);
                              await load();
                            }}
                          >
                            Confirmar exclusão
                          </Button>
                        ) : (
                          <Button size="sm" variant="ghost" onClick={() => setConfirmId(property.id)}>Excluir</Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
            {data && visible.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">Nenhum imóvel com esse filtro. Cadastre ou importe uma planilha.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {detail && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-label="Detalhe do imóvel">
          <div className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl bg-white p-4">
            <PropertyPhoto property={detail} large className="rounded-xl" />
            <h2 className="mt-4 font-serif text-3xl">{detail.nome}</h2>
            <p className="mt-1 text-xl">{formatBRL(detail.valorCentavos)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{propertyPlace(detail)}</p>
            <p className="mt-3 text-sm">{[detail.m2 && `${detail.m2} m²`, detail.quartos && `${detail.quartos} quartos`, detail.banheiros && `${detail.banheiros} banheiros`, detail.vagas && `${detail.vagas} vagas`].filter(Boolean).join(" · ")}</p>
            {detail.notas && <p className="mt-3 text-sm">{detail.notas}</p>}
            <Button className="mt-4" variant="outline" onClick={() => setDetail(null)}>Fechar</Button>
          </div>
        </div>
      )}
    </div>
  );
}
