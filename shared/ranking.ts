import type { Prefs, Property } from "./types";

export interface ScoreResult {
  score: number;
  reasons: string[];
}

type Scoreable = Pick<Property, "valorCentavos" | "m2" | "quartos" | "banheiros" | "vagas" | "distanciaKm" | "bairro" | "localizacao" | "cidade" | "uf">;

function ratioAtLeast(actual: number, desired: number): number {
  if (actual >= desired) return 1;
  if (actual <= 0 || desired <= 0) return 0;
  return actual / desired;
}

export function emptyPrefs(): Prefs {
  return {
    priceMaxCentavos: null,
    m2: null,
    quartos: null,
    banheiros: null,
    vagas: null,
    distanciaKm: null,
    bairros: [],
    cidades: [],
  };
}

export function hasAnyPref(prefs: Prefs): boolean {
  return Boolean(
    prefs.priceMaxCentavos ||
      prefs.m2 ||
      prefs.quartos ||
      prefs.banheiros ||
      prefs.vagas ||
      prefs.distanciaKm ||
      prefs.bairros.length ||
      prefs.cidades.length,
  );
}

export function fitsClient(property: Scoreable, prefs: Prefs): boolean {
  if (!hasAnyPref(prefs)) return false;
  if (prefs.priceMaxCentavos && property.valorCentavos > prefs.priceMaxCentavos) return false;
  if (prefs.m2 && property.m2 > 0 && property.m2 < prefs.m2) return false;
  if (prefs.quartos && property.quartos < prefs.quartos) return false;
  if (prefs.banheiros && property.banheiros < prefs.banheiros) return false;
  if (prefs.vagas && property.vagas < prefs.vagas) return false;
  if (prefs.distanciaKm && property.distanciaKm != null && property.distanciaKm > prefs.distanciaKm) return false;
  if (prefs.bairros.length) {
    const blob = `${property.bairro} ${property.localizacao} ${property.cidade}`.toLowerCase();
    if (!prefs.bairros.some((item) => item && blob.includes(item.toLowerCase()))) return false;
  }
  if (prefs.cidades.length) {
    const blob = `${property.cidade} ${property.uf}`.toLowerCase();
    if (!prefs.cidades.some((item) => item && blob.includes(item.toLowerCase()))) return false;
  }
  return true;
}

export function scoreProperty(property: Scoreable, prefs: Prefs): ScoreResult {
  const parts: { value: number; reason: string }[] = [];
  if (prefs.priceMaxCentavos) {
    const inside = property.valorCentavos <= prefs.priceMaxCentavos;
    const value = inside
      ? 1
      : Math.max(0, 1 - (property.valorCentavos - prefs.priceMaxCentavos) / prefs.priceMaxCentavos);
    parts.push({ value, reason: inside ? "Dentro do orçamento" : "Acima do orçamento" });
  }
  if (prefs.m2) {
    const value = property.m2 > 0 ? ratioAtLeast(property.m2, prefs.m2) : 0;
    parts.push({ value, reason: value >= 1 ? "Metragem suficiente" : "Abaixo da metragem" });
  }
  if (prefs.quartos) {
    const value = ratioAtLeast(property.quartos, prefs.quartos);
    parts.push({ value, reason: value >= 1 ? "Quartos suficientes" : "Menos quartos que o perfil" });
  }
  if (prefs.banheiros) {
    const value = ratioAtLeast(property.banheiros, prefs.banheiros);
    parts.push({ value, reason: value >= 1 ? "Banheiros suficientes" : "Menos banheiros que o perfil" });
  }
  if (prefs.vagas) {
    const value = ratioAtLeast(property.vagas, prefs.vagas);
    parts.push({ value, reason: value >= 1 ? "Vagas suficientes" : "Menos vagas que o perfil" });
  }
  if (prefs.distanciaKm && property.distanciaKm != null) {
    const value = property.distanciaKm <= prefs.distanciaKm ? 1 : Math.max(0, 1 - (property.distanciaKm - prefs.distanciaKm) / prefs.distanciaKm);
    parts.push({ value, reason: value >= 1 ? "Dentro da distância" : "Mais longe que o perfil" });
  }
  if (prefs.bairros.length) {
    const blob = `${property.bairro} ${property.localizacao} ${property.cidade}`.toLowerCase();
    const hit = prefs.bairros.some((item) => item && blob.includes(item.toLowerCase()));
    parts.push({ value: hit ? 1 : 0, reason: hit ? "Bairro do perfil" : "Fora dos bairros do perfil" });
  }
  if (prefs.cidades.length) {
    const blob = `${property.cidade} ${property.uf}`.toLowerCase();
    const hit = prefs.cidades.some((item) => item && blob.includes(item.toLowerCase()));
    parts.push({ value: hit ? 1 : 0, reason: hit ? "Cidade do perfil" : "Fora das cidades do perfil" });
  }
  if (!parts.length) return { score: 0, reasons: ["Sem perfil para comparar"] };
  const score = Math.round((100 * parts.reduce((sum, part) => sum + part.value, 0)) / parts.length);
  return { score, reasons: parts.map((part) => part.reason) };
}
