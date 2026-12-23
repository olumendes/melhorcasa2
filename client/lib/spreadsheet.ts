import * as XLSX from "xlsx";
import { csvDelimiter } from "@shared/format";
import type { Property } from "@shared/types";

export async function readSpreadsheet(file: File): Promise<Record<string, unknown>[]> {
  const buffer = await file.arrayBuffer();
  const name = file.name.toLowerCase();
  let workbook: XLSX.WorkBook;
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    const bytes = new Uint8Array(buffer);
    let text = new TextDecoder("utf-8").decode(bytes);
    if (text.includes("\uFFFD")) text = new TextDecoder("windows-1252").decode(bytes);
    text = text.replace(/^\uFEFF/, "");
    const header = text.split(/\r?\n/, 1)[0] || "";
    workbook = XLSX.read(text, { type: "string", FS: csvDelimiter(header) });
  } else {
    workbook = XLSX.read(buffer, { type: "array" });
  }
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: false });
}

export function downloadPortfolio(properties: Property[]) {
  const rows = properties.map((property) => ({
    Nome: property.nome,
    Valor: property.valorCentavos / 100,
    M2: property.m2,
    Quartos: property.quartos,
    Banheiros: property.banheiros,
    Vagas: property.vagas,
    Bairro: property.bairro,
    Cidade: property.cidade,
    UF: property.uf,
    Localização: property.localizacao,
    Tipo: property.tipo,
    Link: property.link,
    Imagem: property.imagem,
    Modalidade: property.modalidade,
    Matrícula: property.matricula,
    Edital: property.edital,
    Financiamento: property.aceitaFinanciamento ? "sim" : "",
    Origem: property.origin,
    Tags: property.tags.join(", "),
    Notas: property.notas,
    Destaque: property.destaque ? "sim" : "",
  }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), "Carteira");
  XLSX.writeFile(book, "carteira-melhor-casa.xlsx");
}
