import { parseStringList, safeHttpUrl, clip } from "./format";
import { parseMoneyToCents } from "./money";
import type { PropertyDraft, PropertyOrigin } from "./types";

function normHeader(header: string): string {
  return header
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[º°]/g, "")
    .replace(/²/g, "2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) out[normHeader(key)] = value;
  return out;
}

function pick(row: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") return value;
  }
  return undefined;
}

function intLoose(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.round(value));
  const match = String(value ?? "").match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function floatLoose(value: unknown): number | null {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const parsed = parseMoneyToCents(value) / 100;
  return parsed > 0 ? parsed : null;
}

function truthy(value: unknown): boolean {
  return /^(sim|s|yes|true|1|aceita)/i.test(String(value ?? "").trim());
}

function guessTipo(explicit: string, description: string): string {
  const source = `${explicit} ${description}`.toLowerCase();
  if (source.includes("apart")) return "Apartamento";
  if (/\bcasa\b/.test(source)) return "Casa";
  if (source.includes("terreno") || source.includes("lote")) return "Terreno";
  if (source.includes("sala") || source.includes("comercial")) return "Comercial";
  return explicit;
}

export function mapImportedRow(input: Record<string, unknown>, fallbackOrigin: "planilha" | "caixa"): PropertyDraft | null {
  const row = normalizeRow(input);
  const descricao = clip(pick(row, ["descricao", "descritivo", "observacao", "observacoes"]), 2000);
  const titulo = clip(pick(row, ["nome", "titulo", "imovel"]), 180);
  const endereco = clip(pick(row, ["endereco", "localizacao", "logradouro"]), 300);
  const bairro = clip(pick(row, ["bairro"]), 120);
  const cidade = clip(pick(row, ["cidade", "municipio"]), 120);
  const tipoInformado = clip(pick(row, ["tipo", "tipo do imovel", "tipo de imovel"]), 40);
  let nome = titulo || descricao || [guessTipo(tipoInformado, descricao) || "Imóvel", bairro || cidade].filter(Boolean).join(" · ");
  nome = clip(nome, 180);
  if (nome.length < 2 && !endereco && !bairro && !cidade) return null;

  const preco = pick(row, ["preco", "valor", "preco de venda", "valor de venda"]);
  const avaliacao = pick(row, ["valor de avaliacao", "avaliacao"]);
  let notas = clip(pick(row, ["notas", "obs"]), 2000);
  let valorCentavos = parseMoneyToCents(preco);
  if (!valorCentavos && avaliacao != null) {
    valorCentavos = parseMoneyToCents(avaliacao);
    const aviso = "Valor importado da avaliação, não do preço de venda.";
    notas = notas ? `${notas} ${aviso}` : aviso;
  }

  const modalidade = clip(pick(row, ["modalidade", "modalidade de venda"]), 120);
  const matricula = clip(pick(row, ["matricula", "n do imovel", "numero do imovel", "numero do imovel caixa"]), 80);
  const edital = clip(pick(row, ["edital"]), 80);
  const origin: PropertyOrigin = fallbackOrigin === "caixa" || modalidade || edital ? "caixa" : "planilha";

  const tipo = guessTipo(tipoInformado, `${nome} ${descricao}`);
  return {
    origin,
    nome: nome || "Imóvel importado",
    tipo,
    valorCentavos,
    m2: intLoose(pick(row, ["m2", "area", "area util", "area privativa", "metragem"])),
    quartos: intLoose(pick(row, ["quartos", "dormitorios", "qtd quartos"])),
    banheiros: intLoose(pick(row, ["banheiros", "banhos"])),
    vagas: intLoose(pick(row, ["vagas", "garagem", "vagas de garagem"])),
    distanciaKm: floatLoose(pick(row, ["distancia", "distancia km"])),
    localizacao: endereco,
    bairro,
    cidade,
    uf: clip(pick(row, ["uf", "estado"]), 2).toUpperCase(),
    link: safeHttpUrl(pick(row, ["link", "link de acesso", "url"])),
    imagem: safeHttpUrl(pick(row, ["imagem", "foto", "url da foto"])),
    descricao: titulo && descricao && titulo !== descricao ? descricao : "",
    modalidade,
    edital,
    matricula,
    aceitaFinanciamento: truthy(pick(row, ["aceita financiamento", "financiamento"])),
    dataLeilao: clip(pick(row, ["data do leilao", "data leilao", "data"]), 40),
    destaque: truthy(pick(row, ["destaque"])),
    tags: parseStringList(pick(row, ["tags"])),
    notas,
  };
}
