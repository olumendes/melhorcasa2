import { describe, expect, it } from "vitest";
import { hasAccess } from "./access";
import { csvDelimiter } from "./format";
import { decideHotmartEvent } from "./hotmart";
import { mapImportedRow } from "./import";
import { parseMoneyToCents } from "./money";
import { fitsClient, scoreProperty, emptyPrefs } from "./ranking";
import type { Property } from "./types";

const base = {
  valorCentavos: 40_000_000,
  m2: 80,
  quartos: 2,
  banheiros: 1,
  vagas: 1,
  distanciaKm: 3,
  bairro: "Savassi",
  localizacao: "Rua A",
  cidade: "Belo Horizonte",
  uf: "MG",
} satisfies Partial<Property>;

describe("dinheiro, perfil e importação", () => {
  it("entende preço brasileiro", () => {
    expect(parseMoneyToCents("R$ 520.000,00")).toBe(52_000_000);
    expect(parseMoneyToCents("180.000,00")).toBe(18_000_000);
    expect(parseMoneyToCents(520000)).toBe(52_000_000);
    expect(parseMoneyToCents("1.500")).toBe(150_000);
  });

  it("separa planilha com vírgula ou ponto e vírgula", () => {
    expect(csvDelimiter("Nome;Valor;Cidade")).toBe(";");
    expect(csvDelimiter("Nome,Valor,Cidade")).toBe(",");
  });

  it("mapeia a lista oficial da Caixa e a planilha do corretor", () => {
    const caixa = mapImportedRow(
      {
        "Nº do imóvel": "EXEMPLO-9",
        UF: "MG",
        Cidade: "BETIM",
        Bairro: "INGA",
        Endereço: "RUA A 10",
        Preço: "180.000,00",
        "Valor de avaliação": "200.000,00",
        Descrição: "Apartamento, 2 quartos",
        "Modalidade de venda": "Venda Online",
        "Link de acesso": "https://venda-imoveis.caixa.gov.br/sistema/detalhe-imovel.asp?hdnimovel=1",
      },
      "caixa",
    );
    expect(caixa?.origin).toBe("caixa");
    expect(caixa?.matricula).toBe("EXEMPLO-9");
    expect(caixa?.valorCentavos).toBe(18_000_000);
    expect(caixa?.cidade).toBe("BETIM");
    expect(caixa?.modalidade).toBe("Venda Online");
    expect(caixa?.tipo).toBe("Apartamento");
    expect(caixa?.link.startsWith("https://")).toBe(true);

    const carteira = mapImportedRow(
      { Nome: "Apto Savassi", Valor: "R$ 520.000,00", "M²": "78", Quartos: "2 quartos", Garagem: "1", Bairro: "Savassi", Cidade: "Belo Horizonte", UF: "mg" },
      "planilha",
    );
    expect(carteira?.origin).toBe("planilha");
    expect(carteira?.m2).toBe(78);
    expect(carteira?.vagas).toBe(1);
    expect(carteira?.uf).toBe("MG");
    expect(carteira?.valorCentavos).toBe(52_000_000);
  });

  it("ignora link que não é http", () => {
    const row = mapImportedRow({ Nome: "Casa", Link: "javascript:alert(1)", Valor: "10" }, "planilha");
    expect(row?.link).toBe("");
  });

  it("calcula encaixe e nota", () => {
    const prefs = { ...emptyPrefs(), priceMaxCentavos: 50_000_000, m2: 70, quartos: 2, bairros: ["Savassi"], cidades: ["Belo Horizonte"] };
    expect(fitsClient(base, prefs)).toBe(true);
    expect(fitsClient({ ...base, valorCentavos: 80_000_000 }, prefs)).toBe(false);
    expect(fitsClient(base, emptyPrefs())).toBe(false);
    expect(scoreProperty(base, prefs).score).toBe(100);
    expect(scoreProperty({ ...base, quartos: 1 }, prefs).score).toBeLessThan(100);
  });

  it("libera teste e assinatura ativa, e bloqueia o resto", () => {
    expect(hasAccess("active", null)).toBe(true);
    expect(hasAccess("trial", new Date(Date.now() + 86_400_000).toISOString())).toBe(true);
    expect(hasAccess("trial", "2000-01-01T00:00:00.000Z")).toBe(false);
    expect(hasAccess("pending", null)).toBe(false);
    expect(hasAccess("blocked", null)).toBe(false);
    expect(hasAccess("canceled", null)).toBe(false);
    expect(hasAccess("past_due", null)).toBe(false);
  });

  it("interpreta eventos da Hotmart", () => {
    expect(decideHotmartEvent("PURCHASE_APPROVED", { product: { id: 10 } }, "10")).toBe("active");
    expect(decideHotmartEvent("PURCHASE_APPROVED", { product: { id: 99 } }, "10")).toBe("ignore");
    expect(decideHotmartEvent("SUBSCRIPTION_CANCELLATION", {})).toBe("canceled");
    expect(decideHotmartEvent("PURCHASE_DELAYED", {})).toBe("past_due");
    expect(decideHotmartEvent("PURCHASE_BILLET_PRINTED", {})).toBe("ignore");
  });
});
